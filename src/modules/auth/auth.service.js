import prisma from '../../config/prisma.js';
import env from '../../config/env.js';
import { hashPassword, comparePassword, generateRandomToken, hashToken } from '../../utils/crypto.js';
import { generateAccessToken } from '../../utils/jwt.js';
import { parseDurationMs } from '../../utils/cookies.js';
import { maybePruneAuthTokens } from '../../utils/tokenPruner.js';

const LOGIN_LOCKOUT_THRESHOLD = 5;
const LOGIN_LOCKOUT_MS = 15 * 60 * 1000;
const DUMMY_BCRYPT_HASH = '$2b$10$CwTycUXWue0Thq9StjUM0uJ8uY1kA0pG9z1nR5l8b0gN4V3Z2x1y.';

async function recordFailedLoginAttempt(user) {
  const now = Date.now();
  const lockExpired = user.lockedUntil && new Date(user.lockedUntil).getTime() <= now;
  const nextAttempts = lockExpired ? 1 : (user.failedLoginAttempts || 0) + 1;
  await prisma.user.update({
    where: { id: user.id },
    data: {
      failedLoginAttempts: lockExpired ? 1 : { increment: 1 },
      lockedUntil: nextAttempts >= LOGIN_LOCKOUT_THRESHOLD ? new Date(now + LOGIN_LOCKOUT_MS) : null,
    },
  });
}

function getRefreshExpiresAt() {
  const ms = parseDurationMs(env.JWT_REFRESH_EXPIRES_IN, 7 * 24 * 60 * 60 * 1000);
  return { expiresAt: new Date(Date.now() + ms), maxAgeMs: ms };
}

/**
 * Registra una nueva cuenta de cliente junto a su usuario Administrador / Propietario (OWNER).
 */
export async function register({ accountName, email, password, firstName, lastName }) {
  const existingUser = await prisma.user.findUnique({
    where: { email },
  });

  if (existingUser) {
    const error = new Error('El correo electrónico ya se encuentra registrado');
    error.status = 409;
    throw error;
  }

  const passwordHash = await hashPassword(password);

  const result = await prisma.$transaction(async (tx) => {
    const account = await tx.account.create({
      data: {
        name: accountName,
        status: 'TRIAL',
        maxCompanies: 1,
      },
    });

    const user = await tx.user.create({
      data: {
        accountId: account.id,
        email,
        passwordHash,
        firstName,
        lastName,
        role: 'OWNER',
        isActive: true,
      },
    });

    const refreshTokenString = generateRandomToken(40);
    const { expiresAt } = getRefreshExpiresAt();

    await tx.refreshToken.create({
      data: {
        userId: user.id,
        token: hashToken(refreshTokenString),
        expiresAt,
      },
    });

    await tx.auditLog.create({
      data: {
        accountId: account.id,
        userId: user.id,
        action: 'ACCOUNT_REGISTERED',
        entity: 'Account',
        entityId: account.id,
        details: JSON.stringify({ email, accountName }),
      },
    });

    return { account, user, refreshTokenString };
  });

  const accessToken = generateAccessToken({
    userId: result.user.id,
    accountId: result.account.id,
    role: result.user.role,
    tv: result.user.tokenVersion ?? 0,
  });

  const { passwordHash: _, ...safeUser } = result.user;

  return {
    account: result.account,
    user: safeUser,
    accessToken,
    refreshToken: result.refreshTokenString,
  };
}

/**
 * Autentica un usuario, valida credenciales y genera sesión de tokens.
 */
export async function login({ email, password, ipAddress, userAgent }) {
  const user = await prisma.user.findUnique({
    where: { email },
    include: {
      account: true,
      companyAccesses: {
        include: {
          company: {
              select: {
              id: true,
              name: true,
              tradeName: true,
              cuit: true,
              status: true,
              deletedAt: true,
            },
          },
        },
      },
    },
  });

  if (!user || user.deletedAt) {
    await comparePassword(password, DUMMY_BCRYPT_HASH);
    const error = new Error('Credenciales inválidas');
    error.status = 401;
    throw error;
  }

  if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
    const error = new Error('Cuenta bloqueada temporalmente por múltiples intentos fallidos. Intentá nuevamente en unos minutos.');
    error.status = 423;
    throw error;
  }

  const isValidPassword = await comparePassword(password, user.passwordHash);
  if (!isValidPassword) {
    await recordFailedLoginAttempt(user);
    const error = new Error('Credenciales inválidas');
    error.status = 401;
    throw error;
  }

  if (!user.isActive) {
    const error = new Error('Tu usuario se encuentra deshabilitado. Contacta al administrador.');
    error.status = 403;
    throw error;
  }

  if (!user.account || user.account.deletedAt || user.account.status === 'SUSPENDED' || user.account.status === 'CANCELLED') {
    const statusLabel = user.account?.status ? user.account.status.toLowerCase() : 'inactiva';
    const error = new Error(`La cuenta del cliente se encuentra ${statusLabel}`);
    error.status = 403;
    throw error;
  }

  // Generar tokens
  const accessToken = generateAccessToken({
    userId: user.id,
    accountId: user.accountId,
    role: user.role,
    tv: user.tokenVersion ?? 0,
  });

  const refreshTokenString = generateRandomToken(40);
  const { expiresAt } = getRefreshExpiresAt();

  await prisma.$transaction([
    prisma.refreshToken.create({
      data: {
        userId: user.id,
        token: hashToken(refreshTokenString),
        expiresAt,
      },
    }),
    prisma.user.update({
      where: { id: user.id },
      data: {
        lastLoginAt: new Date(),
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    }),
    prisma.auditLog.create({
      data: {
        accountId: user.accountId,
        userId: user.id,
        action: 'USER_LOGIN',
        entity: 'User',
        entityId: user.id,
        ipAddress,
        userAgent,
      },
    }),
  ]);

  maybePruneAuthTokens(prisma);

  // Si el usuario es OWNER, puede ver todas las empresas de la cuenta
  let companies = [];
  if (user.role === 'OWNER') {
    const allAccountCompanies = await prisma.companyRegistry.findMany({
      where: { accountId: user.accountId, deletedAt: null },
      select: {
        id: true,
        name: true,
        tradeName: true,
        cuit: true,
        status: true,
      },
    });
    companies = allAccountCompanies.map((c) => ({
      ...c,
      roleInCompany: 'ADMIN',
    }));
  } else {
    companies = user.companyAccesses
      .filter((ca) => !ca.company.deletedAt && ca.company.status === 'ACTIVE')
      .map(({ company: { deletedAt: _d, ...comp }, role }) => ({
        ...comp,
        roleInCompany: role,
      }));
  }

  const { passwordHash: _, companyAccesses, ...safeUser } = user;

  return {
    user: safeUser,
    account: user.account,
    companies,
    accessToken,
    refreshToken: refreshTokenString,
  };
}

/**
 * Renueva el token de acceso utilizando un Refresh Token válido con rotación atómica y detección de replay.
 */
export async function refreshAccessToken({ refreshTokenString }) {
  if (!refreshTokenString) {
    const error = new Error('Refresh token no proporcionado');
    error.status = 401;
    throw error;
  }

  const hashedToken = hashToken(refreshTokenString);
  const now = new Date();
  const newRefreshTokenString = generateRandomToken(40);
  const { expiresAt: newExpiresAt } = getRefreshExpiresAt();

  const txResult = await prisma.$transaction(async (tx) => {
    const tokenRecord = await tx.refreshToken.findUnique({
      where: { token: hashedToken },
      include: {
        user: {
          include: { account: true },
        },
      },
    });

    if (!tokenRecord) {
      const error = new Error('Refresh token inválido o expirado');
      error.status = 401;
      throw error;
    }

    if (tokenRecord.revokedAt) {
      // Detección de replay/reuso: revocar toda la familia de tokens activos y los JWTs emitidos
      await tx.refreshToken.updateMany({
        where: { userId: tokenRecord.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.user.update({
        where: { id: tokenRecord.userId },
        data: { tokenVersion: { increment: 1 } },
      });
      return {
        replayRevoked: true,
        message: 'Sesión revocada por reuso de token. Iniciá sesión nuevamente.',
      };
    }

    if (tokenRecord.expiresAt < now) {
      const error = new Error('Refresh token expirado');
      error.status = 401;
      throw error;
    }

    const { user } = tokenRecord;

    if (!user.isActive || user.deletedAt) {
      const error = new Error('Usuario inactivo');
      error.status = 401;
      throw error;
    }

    if (!user.account || user.account.deletedAt || user.account.status === 'SUSPENDED' || user.account.status === 'CANCELLED') {
      const error = new Error('La cuenta se encuentra suspendida o inactiva');
      error.status = 403;
      throw error;
    }

    // Revocación atómica (previene race condition TOCTOU entre dos refresh concurrentes)
    const revoked = await tx.refreshToken.updateMany({
      where: { id: tokenRecord.id, revokedAt: null },
      data: { revokedAt: now },
    });

    if (revoked.count === 0) {
      await tx.refreshToken.updateMany({
        where: { userId: tokenRecord.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.user.update({
        where: { id: tokenRecord.userId },
        data: { tokenVersion: { increment: 1 } },
      });
      return {
        replayRevoked: true,
        message: 'Sesión revocada por rotación concurrente. Iniciá sesión nuevamente.',
      };
    }

    await tx.refreshToken.create({
      data: {
        userId: user.id,
        token: hashToken(newRefreshTokenString),
        expiresAt: newExpiresAt,
      },
    });

    return { user };
  });

  if (txResult.replayRevoked) {
    const error = new Error(txResult.message);
    error.status = 401;
    throw error;
  }

  const { passwordHash: _, ...safeUser } = txResult.user;
  const newAccessToken = generateAccessToken({
    userId: safeUser.id,
    accountId: safeUser.accountId,
    role: safeUser.role,
    tv: safeUser.tokenVersion ?? 0,
  });

  maybePruneAuthTokens(prisma);

  return {
    user: safeUser,
    accessToken: newAccessToken,
    refreshToken: newRefreshTokenString,
  };
}

/**
 * Revoca un refresh token para cerrar sesión.
 */
export async function logout({ refreshTokenString }) {
  if (!refreshTokenString) return;

  await prisma.refreshToken.updateMany({
    where: { token: hashToken(refreshTokenString), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
