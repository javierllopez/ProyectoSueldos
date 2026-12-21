import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import prismaMaster from '../../config/prisma.js';
import env from '../../config/env.js';
import { hashToken } from '../../utils/crypto.js';
import { generateAccessToken } from '../../utils/jwt.js';
import { parseDurationMs } from '../../utils/cookies.js';
import tenantConnectionManager from '../../services/tenantConnectionManager.js';
import { ensureTenantPortalSchema } from '../../services/provisioner/portal.ensurer.js';
import { readPortalStoredFile } from '../../services/portalStorage.service.js';
import { DEFAULT_PORTAL_BRANDING, formatBrandingResponse } from './portalBranding.utils.js';
import {
  buildOnboardingEmail,
  buildPasswordResetEmail,
  recordPortalEmailLog,
  resolvePublicBaseUrl,
  sendMail,
} from '../../services/mailer.service.js';

const LOCKOUT_THRESHOLD = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const ONBOARDING_EXPIRES_MS = 72 * 60 * 60 * 1000;
const RESET_EXPIRES_MS = 60 * 60 * 1000;

function generateRawToken() {
  return crypto.randomBytes(32).toString('hex');
}

function normalizeIdentifier(identifier) {
  const raw = String(identifier || '').trim();
  const digitsOnly = raw.replace(/\D/g, '');
  if (!raw.includes('@') && digitsOnly.length === 11) {
    return { isCuil: true, value: digitsOnly };
  }
  return { isCuil: false, value: raw.toLowerCase() };
}

function buildPortalJwt(portalAccount) {
  return generateAccessToken({
    tokenType: 'EMPLOYEE_PORTAL',
    portalAccountId: portalAccount.id,
    accountId: portalAccount.accountId,
    companyId: portalAccount.companyId,
    employeeId: portalAccount.employeeId,
  });
}

async function issuePortalRefreshToken(portalAccountId, { ipAddress = null, userAgent = null } = {}) {
  const rawToken = generateRawToken();
  const tokenHash = hashToken(rawToken);
  const maxAgeMs = parseDurationMs(env.JWT_REFRESH_EXPIRES_IN);
  const expiresAt = new Date(Date.now() + maxAgeMs);

  await prismaMaster.employeePortalRefreshToken.create({
    data: {
      portalAccountId,
      tokenHash,
      expiresAt,
      ipAddress: ipAddress ? String(ipAddress).slice(0, 64) : null,
      userAgent: userAgent ? String(userAgent).slice(0, 500) : null,
    },
  });

  return { rawToken, maxAgeMs };
}

/**
 * Crea o actualiza EmployeePortalAccount (PENDING_INVITE/mantiene ACTIVE si ya lo está),
 * emite un token ONBOARDING SHA-256 (72h) y envía el correo de bienvenida.
 * Nunca lanza si SMTP falla: devuelve el estado exacto del correo.
 */
export async function issuePortalOnboardingInvite({
  tenantPrisma,
  accountId,
  companyId,
  companyName,
  employee,
  actorUserId = null,
  req = null,
  welcomeNote = '',
  replyTo = null,
}) {
  const cleanEmail = String(employee?.email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { skipped: true, reason: 'Sin correo electrónico válido en el legajo' };
  }

  const cleanCuil = String(employee.cuil || '').replace(/\D/g, '');
  let portalAccount = await prismaMaster.employeePortalAccount.findUnique({
    where: { companyId_employeeId: { companyId, employeeId: employee.id } },
  });

  if (portalAccount) {
    if (portalAccount.status === 'ACTIVE') {
      return { skipped: true, reason: 'La cuenta ya se encuentra activa' };
    }
    portalAccount = await prismaMaster.employeePortalAccount.update({
      where: { id: portalAccount.id },
      data: {
        email: cleanEmail,
        cuil: cleanCuil,
        status: 'PENDING_INVITE',
        invitedAt: new Date(),
      },
    });
  } else {
    portalAccount = await prismaMaster.employeePortalAccount.create({
      data: {
        accountId,
        companyId,
        employeeId: employee.id,
        cuil: cleanCuil,
        email: cleanEmail,
        status: 'PENDING_INVITE',
        invitedAt: new Date(),
      },
    });
  }

  // Invalidar invitaciones previas sin usar
  await prismaMaster.employeePortalToken.updateMany({
    where: {
      portalAccountId: portalAccount.id,
      purpose: 'ONBOARDING',
      usedAt: null,
    },
    data: { usedAt: new Date() },
  });

  const rawToken = generateRawToken();
  await prismaMaster.employeePortalToken.create({
    data: {
      portalAccountId: portalAccount.id,
      purpose: 'ONBOARDING',
      tokenHash: hashToken(rawToken),
      expiresAt: new Date(Date.now() + ONBOARDING_EXPIRES_MS),
      createdByUserId: actorUserId,
    },
  });

  const baseUrl = resolvePublicBaseUrl(req);
  const activateUrl = `${baseUrl}/portal.html?mode=activate&token=${rawToken}&c=${encodeURIComponent(companyId)}`;
  const mailPayload = buildOnboardingEmail({
    companyName: companyName || 'Tu Empresa',
    employeeName: `${employee.firstName} ${employee.lastName}`.trim(),
    activateUrl,
    expiresHours: 72,
    welcomeNote,
  });

  const mailResult = await sendMail({
    to: cleanEmail,
    subject: mailPayload.subject,
    html: mailPayload.html,
    text: mailPayload.text,
    replyTo,
  });

  await recordPortalEmailLog(tenantPrisma, {
    employeeId: employee.id,
    recipientEmail: cleanEmail,
    template: 'ONBOARDING',
    subject: mailPayload.subject,
    status: mailResult.status,
    errorMessage: mailResult.errorMessage,
  });

  return {
    skipped: false,
    portalAccountId: portalAccount.id,
    emailStatus: mailResult.status,
    emailError: mailResult.errorMessage,
    // En desarrollo / DEV_LOGGED exponemos el enlace solo al backoffice (jamás en producción)
    ...(env.NODE_ENV !== 'production' && mailResult.status !== 'SENT' ? { devActivationUrl: activateUrl } : {}),
  };
}

/**
 * Emite token PASSWORD_RESET (1h) y envía correo de recuperación.
 */
export async function issuePortalPasswordReset({ portalAccount, companyName, employeeName, tenantPrisma, req = null, actorUserId = null, replyTo = null }) {
  await prismaMaster.employeePortalToken.updateMany({
    where: {
      portalAccountId: portalAccount.id,
      purpose: 'PASSWORD_RESET',
      usedAt: null,
    },
    data: { usedAt: new Date() },
  });

  const rawToken = generateRawToken();
  await prismaMaster.employeePortalToken.create({
    data: {
      portalAccountId: portalAccount.id,
      purpose: 'PASSWORD_RESET',
      tokenHash: hashToken(rawToken),
      expiresAt: new Date(Date.now() + RESET_EXPIRES_MS),
      createdByUserId: actorUserId,
    },
  });

  const baseUrl = resolvePublicBaseUrl(req);
  const resetUrl = `${baseUrl}/portal.html?mode=reset&token=${rawToken}&c=${encodeURIComponent(portalAccount.companyId)}`;
  const mailPayload = buildPasswordResetEmail({
    companyName: companyName || 'Tu Empresa',
    employeeName: employeeName || portalAccount.email,
    resetUrl,
    expiresMinutes: 60,
  });

  const mailResult = await sendMail({
    to: portalAccount.email,
    subject: mailPayload.subject,
    html: mailPayload.html,
    text: mailPayload.text,
    replyTo,
  });

  await recordPortalEmailLog(tenantPrisma, {
    employeeId: portalAccount.employeeId,
    recipientEmail: portalAccount.email,
    template: 'PASSWORD_RESET',
    subject: mailPayload.subject,
    status: mailResult.status,
    errorMessage: mailResult.errorMessage,
  });

  return {
    emailStatus: mailResult.status,
    emailError: mailResult.errorMessage,
    ...(env.NODE_ENV !== 'production' && mailResult.status !== 'SENT' ? { devResetUrl: resetUrl } : {}),
  };
}

export async function portalLogin({ identifier, password, portalAccountId = null, ipAddress = null, userAgent = null }) {
  const norm = normalizeIdentifier(identifier);
  const where = norm.isCuil
    ? { cuil: norm.value, status: { not: 'REVOKED' } }
    : { email: norm.value, status: { not: 'REVOKED' } };

  const candidates = await prismaMaster.employeePortalAccount.findMany({
    where,
    orderBy: { createdAt: 'asc' },
  });

  if (candidates.length === 0) {
    const err = new Error('Credenciales inválidas.');
    err.status = 401;
    throw err;
  }

  let selected = portalAccountId
    ? candidates.find((c) => c.id === portalAccountId)
    : candidates.length === 1
      ? candidates[0]
      : null;

  // Si existen múltiples empresas para el mismo email/CUIL, verificar password y devolver selector seguro
  if (!selected) {
    const matching = [];
    for (const cand of candidates) {
      if (cand.status !== 'ACTIVE' || !cand.passwordHash) continue;
      if (cand.lockedUntil && cand.lockedUntil.getTime() > Date.now()) continue;
      const ok = await bcrypt.compare(password, cand.passwordHash);
      if (ok) matching.push(cand);
    }
    if (matching.length === 0) {
      const err = new Error('Credenciales inválidas.');
      err.status = 401;
      throw err;
    }
    if (matching.length > 1) {
      const companies = await prismaMaster.companyRegistry.findMany({
        where: { id: { in: matching.map((m) => m.companyId) }, deletedAt: null, status: 'ACTIVE' },
        select: { id: true, name: true, cuit: true },
      });
      const companyMap = new Map(companies.map((c) => [c.id, c]));
      return {
        requiresCompanySelection: true,
        companies: matching
          .filter((m) => companyMap.has(m.companyId))
          .map((m) => ({
            portalAccountId: m.id,
            companyId: m.companyId,
            companyName: companyMap.get(m.companyId).name,
            companyCuit: companyMap.get(m.companyId).cuit,
          })),
      };
    }
    selected = matching[0];
  }

  if (selected.lockedUntil && selected.lockedUntil.getTime() > Date.now()) {
    const err = new Error('La cuenta está bloqueada temporalmente por múltiples intentos fallidos. Intentá nuevamente en 15 minutos.');
    err.status = 423;
    throw err;
  }

  if (selected.status === 'PENDING_INVITE' || !selected.passwordHash) {
    const err = new Error('Tu cuenta aún no fue activada. Usá el enlace del correo de bienvenida o solicitá un reenvío a RR.HH.');
    err.status = 403;
    throw err;
  }

  if (selected.status !== 'ACTIVE') {
    const err = new Error('Tu cuenta del Portal del Personal se encuentra suspendida o revocada.');
    err.status = 403;
    throw err;
  }

  const valid = await bcrypt.compare(password, selected.passwordHash);
  if (!valid) {
    const attempts = (selected.failedLoginAttempts || 0) + 1;
    await prismaMaster.employeePortalAccount.update({
      where: { id: selected.id },
      data: {
        failedLoginAttempts: attempts,
        lockedUntil: attempts >= LOCKOUT_THRESHOLD ? new Date(Date.now() + LOCKOUT_MS) : null,
      },
    });
    const err = new Error('Credenciales inválidas.');
    err.status = 401;
    throw err;
  }

  await prismaMaster.employeePortalAccount.update({
    where: { id: selected.id },
    data: {
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: new Date(),
    },
  });

  const company = await prismaMaster.companyRegistry.findUnique({
    where: { id: selected.companyId },
    select: { id: true, name: true, cuit: true, status: true, deletedAt: true },
  });
  if (!company || company.deletedAt || company.status !== 'ACTIVE') {
    const err = new Error('La empresa asociada no se encuentra habilitada actualmente.');
    err.status = 403;
    throw err;
  }

  const accessToken = buildPortalJwt(selected);
  const { rawToken, maxAgeMs } = await issuePortalRefreshToken(selected.id, { ipAddress, userAgent });

  return {
    accessToken,
    refreshToken: rawToken,
    refreshMaxAgeMs: maxAgeMs,
    company: { id: company.id, name: company.name, cuit: company.cuit },
  };
}

export async function portalRefreshSession(rawRefreshToken, { ipAddress = null, userAgent = null } = {}) {
  if (!rawRefreshToken) {
    const err = new Error('Sesión no encontrada.');
    err.status = 401;
    throw err;
  }

  const hashed = hashToken(rawRefreshToken);
  const stored = await prismaMaster.employeePortalRefreshToken.findUnique({
    where: { tokenHash: hashed },
    include: { portalAccount: true },
  });

  if (!stored) {
    const err = new Error('Sesión inválida o expirada.');
    err.status = 401;
    throw err;
  }

  const maxAgeMs = parseDurationMs(env.JWT_REFRESH_EXPIRES_IN);
  const newRawToken = generateRawToken();
  const newTokenHash = hashToken(newRawToken);

  const txResult = await prismaMaster.$transaction(async (tx) => {
    // Detección de replay: commit de revocación y throw fuera de la transacción
    if (stored.revokedAt) {
      await tx.employeePortalRefreshToken.updateMany({
        where: { portalAccountId: stored.portalAccountId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return { replayRevoked: true, message: 'Sesión revocada por actividad sospechosa. Iniciá sesión nuevamente.' };
    }

    if (stored.expiresAt.getTime() < Date.now()) {
      return { expired: true, message: 'Tu sesión venció. Iniciá sesión nuevamente.' };
    }

    const acc = stored.portalAccount;
    if (!acc || acc.status !== 'ACTIVE') {
      return { inactive: true, message: 'Tu cuenta del Portal no se encuentra activa.' };
    }

    const revoked = await tx.employeePortalRefreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    if (revoked.count === 0) {
      await tx.employeePortalRefreshToken.updateMany({
        where: { portalAccountId: stored.portalAccountId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return { replayRevoked: true, message: 'Sesión revocada por actividad concurrente. Iniciá sesión nuevamente.' };
    }

    await tx.employeePortalRefreshToken.create({
      data: {
        portalAccountId: acc.id,
        tokenHash: newTokenHash,
        expiresAt: new Date(Date.now() + maxAgeMs),
        ipAddress: ipAddress ? String(ipAddress).slice(0, 64) : null,
        userAgent: userAgent ? String(userAgent).slice(0, 500) : null,
      },
    });

    return { ok: true, portalAccount: acc };
  });

  if (txResult.replayRevoked || txResult.expired) {
    const err = new Error(txResult.message);
    err.status = 401;
    throw err;
  }
  if (txResult.inactive) {
    const err = new Error(txResult.message);
    err.status = 403;
    throw err;
  }

  return {
    accessToken: buildPortalJwt(txResult.portalAccount),
    refreshToken: newRawToken,
    refreshMaxAgeMs: maxAgeMs,
  };
}

export async function portalLogout(rawRefreshToken) {
  if (!rawRefreshToken) return;
  const hashed = hashToken(rawRefreshToken);
  await prismaMaster.employeePortalRefreshToken.updateMany({
    where: { tokenHash: hashed, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function validatePortalActionToken(rawToken, purpose = null) {
  const tokenHash = hashToken(rawToken);
  const record = await prismaMaster.employeePortalToken.findUnique({
    where: { tokenHash },
    include: { portalAccount: true },
  });

  if (!record || record.usedAt || record.expiresAt.getTime() < Date.now()) {
    return { valid: false, reason: 'El enlace es inválido o ya expiró.' };
  }
  if (purpose && record.purpose !== purpose) {
    return { valid: false, reason: 'El enlace no corresponde a esta operación.' };
  }
  const company = await prismaMaster.companyRegistry.findUnique({
    where: { id: record.portalAccount.companyId },
    select: { name: true },
  });
  return {
    valid: true,
    purpose: record.purpose,
    companyName: company?.name || 'Tu Empresa',
    expiresAt: record.expiresAt,
  };
}

export async function activatePortalAccount(rawToken, newPassword, { ipAddress = null, userAgent = null } = {}) {
  const tokenHash = hashToken(rawToken);
  const passwordHash = await bcrypt.hash(newPassword, 12);

  const txResult = await prismaMaster.$transaction(async (tx) => {
    const record = await tx.employeePortalToken.findUnique({
      where: { tokenHash },
      include: { portalAccount: true },
    });
    if (!record || record.purpose !== 'ONBOARDING' || record.usedAt || record.expiresAt.getTime() < Date.now()) {
      return { invalid: true };
    }
    const consumed = await tx.employeePortalToken.updateMany({
      where: { id: record.id, usedAt: null },
      data: { usedAt: new Date(), ipAddress: ipAddress ? String(ipAddress).slice(0, 64) : null },
    });
    if (consumed.count === 0) return { invalid: true };

    const updatedAccount = await tx.employeePortalAccount.update({
      where: { id: record.portalAccountId },
      data: {
        passwordHash,
        status: 'ACTIVE',
        activatedAt: new Date(),
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    });
    return { ok: true, portalAccount: updatedAccount };
  });

  if (txResult.invalid) {
    const err = new Error('El enlace de activación no es válido, ya fue utilizado o expiró. Solicitá uno nuevo a RR.HH.');
    err.status = 400;
    throw err;
  }

  const accessToken = buildPortalJwt(txResult.portalAccount);
  const { rawToken: refreshToken, maxAgeMs } = await issuePortalRefreshToken(txResult.portalAccount.id, {
    ipAddress,
    userAgent,
  });

  return {
    accessToken,
    refreshToken,
    refreshMaxAgeMs: maxAgeMs,
  };
}

export async function requestPortalPasswordReset(identifier, req = null) {
  const norm = normalizeIdentifier(identifier);
  const where = norm.isCuil
    ? { cuil: norm.value, status: 'ACTIVE' }
    : { email: norm.value, status: 'ACTIVE' };

  const accounts = await prismaMaster.employeePortalAccount.findMany({ where });
  // Respuesta genérica anti-enumeración: si no hay cuentas, no revela nada
  for (const acc of accounts) {
    try {
      const company = await prismaMaster.companyRegistry.findUnique({ where: { id: acc.companyId } });
      if (!company || company.deletedAt || company.status !== 'ACTIVE') continue;
      await tenantConnectionManager.withTenantClient(
        { dbName: company.dbName, dbHost: company.dbHost, dbPort: company.dbPort },
        async (tenantPrisma) => {
          await ensureTenantPortalSchema(tenantPrisma);
          const emp = await tenantPrisma.employee.findFirst({
            where: { id: acc.employeeId, deletedAt: null },
            select: { firstName: true, lastName: true },
          });
          const cfg = await tenantPrisma.portalConfig.findFirst();
          await issuePortalPasswordReset({
            portalAccount: acc,
            companyName: company.name,
            employeeName: emp ? `${emp.firstName} ${emp.lastName}` : acc.email,
            tenantPrisma,
            req,
            replyTo: cfg?.replyToEmail || null,
          });
        }
      );
    } catch (err) {
      console.warn('Error no fatal en forgot-password del portal:', err.message);
    }
  }
  return {
    message: 'Si los datos coinciden con una cuenta activa, enviamos instrucciones a tu correo electrónico.',
  };
}

export async function resetPortalPassword(rawToken, newPassword, { ipAddress = null } = {}) {
  const tokenHash = hashToken(rawToken);
  const passwordHash = await bcrypt.hash(newPassword, 12);

  const txResult = await prismaMaster.$transaction(async (tx) => {
    const record = await tx.employeePortalToken.findUnique({ where: { tokenHash } });
    if (!record || record.purpose !== 'PASSWORD_RESET' || record.usedAt || record.expiresAt.getTime() < Date.now()) {
      return { invalid: true };
    }
    const consumed = await tx.employeePortalToken.updateMany({
      where: { id: record.id, usedAt: null },
      data: { usedAt: new Date(), ipAddress: ipAddress ? String(ipAddress).slice(0, 64) : null },
    });
    if (consumed.count === 0) return { invalid: true };

    await tx.employeePortalAccount.update({
      where: { id: record.portalAccountId },
      data: {
        passwordHash,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });
    await tx.employeePortalRefreshToken.updateMany({
      where: { portalAccountId: record.portalAccountId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { ok: true };
  });

  if (txResult.invalid) {
    const err = new Error('El enlace de recuperación no es válido, ya fue utilizado o expiró.');
    err.status = 400;
    throw err;
  }

  return { message: 'Contraseña actualizada correctamente. Ya podés ingresar al Portal del Personal.' };
}

export async function issuePortalSessionForAccount(portalAccount, { ipAddress = null, userAgent = null } = {}) {
  const accessToken = buildPortalJwt(portalAccount);
  const { rawToken, maxAgeMs } = await issuePortalRefreshToken(portalAccount.id, { ipAddress, userAgent });
  return { accessToken, refreshToken: rawToken, refreshMaxAgeMs: maxAgeMs };
}

/**
 * Hook no bloqueante llamado tras crear un empleado en Personal.
 */
export async function triggerOnboardingOnEmployeeHire({ tenantPrisma, company, employee, actorUserId = null, req = null }) {
  try {
    if (!company?.id || !company?.accountId || !employee?.email) {
      return { skipped: true, reason: 'Sin contexto de empresa o email' };
    }
    await ensureTenantPortalSchema(tenantPrisma);
    const cfg = await tenantPrisma.portalConfig.findFirst();
    if (cfg && cfg.autoInviteOnHire === false) {
      return { skipped: true, reason: 'Invitación automática deshabilitada en la empresa' };
    }
    return await issuePortalOnboardingInvite({
      tenantPrisma,
      accountId: company.accountId,
      companyId: company.id,
      companyName: company.name,
      employee,
      actorUserId,
      req,
      welcomeNote: cfg?.portalWelcomeNote || '',
      replyTo: cfg?.replyToEmail || null,
    });
  } catch (err) {
    console.warn('Error no fatal en onboarding automático de portal:', err.message);
    return { skipped: false, emailStatus: 'FAILED', emailError: err.message };
  }
}

/**
 * Actualiza la ventana post-egreso cuando un empleado pasa a INACTIVE (o la limpia si se reactiva).
 */
export async function getPublicPortalBranding(companyId) {
  const cleanId = String(companyId || '').trim();
  const neutral = {
    matched: false,
    companyName: null,
    branding: {
      ...DEFAULT_PORTAL_BRANDING,
      hasLogo: false,
      logoMimeType: null,
      logoHashSha256: null,
      companyName: null,
    },
  };
  if (!cleanId || cleanId.length > 64 || !/^[0-9a-fA-F-]{8,64}$/.test(cleanId)) {
    return neutral;
  }
  const company = await prismaMaster.companyRegistry.findFirst({
    where: { id: cleanId, deletedAt: null, status: 'ACTIVE' },
    select: { id: true, name: true, dbName: true, dbHost: true, dbPort: true },
  });
  if (!company) return neutral;

  const branding = await tenantConnectionManager.withTenantClient(
    { dbName: company.dbName, dbHost: company.dbHost, dbPort: company.dbPort },
    async (tenantPrisma) => {
      await ensureTenantPortalSchema(tenantPrisma);
      const cfg = await tenantPrisma.portalConfig.findFirst({
        select: { brandingJson: true, logoStoredPath: true, logoMimeType: true, logoHashSha256: true },
      });
      return formatBrandingResponse(cfg, company.name);
    }
  );
  return { matched: true, companyName: company.name, branding };
}

export async function getPublicPortalBrandingLogo(companyId) {
  const cleanId = String(companyId || '').trim();
  if (!cleanId || cleanId.length > 64 || !/^[0-9a-fA-F-]{8,64}$/.test(cleanId)) {
    const err = new Error('Logo no disponible.');
    err.status = 404;
    throw err;
  }
  const company = await prismaMaster.companyRegistry.findFirst({
    where: { id: cleanId, deletedAt: null, status: 'ACTIVE' },
    select: { dbName: true, dbHost: true, dbPort: true },
  });
  if (!company) {
    const err = new Error('Logo no disponible.');
    err.status = 404;
    throw err;
  }
  return tenantConnectionManager.withTenantClient(
    { dbName: company.dbName, dbHost: company.dbHost, dbPort: company.dbPort },
    async (tenantPrisma) => {
      await ensureTenantPortalSchema(tenantPrisma);
      const cfg = await tenantPrisma.portalConfig.findFirst({
        select: { logoStoredPath: true, logoMimeType: true },
      });
      if (!cfg?.logoStoredPath) {
        const err = new Error('Logo no disponible.');
        err.status = 404;
        throw err;
      }
      const buffer = await readPortalStoredFile(cfg.logoStoredPath);
      return { buffer, mimeType: cfg.logoMimeType || 'image/png' };
    }
  );
}

export async function syncPortalAccessOnEmployeeStatusChange({ tenantPrisma, companyId, employeeId, newStatus }) {
  if (!companyId || !employeeId) return;
  try {
    const portalAccount = await prismaMaster.employeePortalAccount.findUnique({
      where: { companyId_employeeId: { companyId, employeeId } },
    });
    if (!portalAccount) return;

    if (newStatus === 'INACTIVE') {
      await ensureTenantPortalSchema(tenantPrisma);
      const cfg = await tenantPrisma.portalConfig.findFirst();
      const days = Math.max(0, Number(cfg?.postTerminationDays ?? 90));
      const until = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
      await prismaMaster.employeePortalAccount.update({
        where: { id: portalAccount.id },
        data: { postTerminationAccessUntil: until },
      });
    } else if (newStatus === 'ACTIVE' && portalAccount.postTerminationAccessUntil) {
      await prismaMaster.employeePortalAccount.update({
        where: { id: portalAccount.id },
        data: { postTerminationAccessUntil: null },
      });
    }
  } catch (err) {
    console.warn('No se pudo sincronizar ventana post-egreso en portal:', err.message);
  }
}
