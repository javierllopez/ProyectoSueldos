import prisma from '../../config/prisma.js';
import { hashPassword } from '../../utils/crypto.js';
import { invalidateUserTenantCache } from '../../middlewares/tenant.middleware.js';
import { recordAuditLog } from '../../utils/auditLog.js';

const USER_SELECT_FIELDS = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  cuil: true,
  phone: true,
  position: true,
  role: true,
  isActive: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
  companyAccesses: {
    select: {
      companyId: true,
      role: true,
      company: {
        select: { id: true, name: true, cuit: true, tradeName: true },
      },
    },
  },
};

/**
 * Lista los usuarios pertenecientes a la cuenta con sus datos y empresas asignadas.
 */
export async function listUsers(accountId, { page = 1, limit = 50, actor = null } = {}) {
  const skip = (page - 1) * limit;
  const managedCompanyIds = actor && actor.role !== 'OWNER'
    ? await getActorManagedCompanyIds(accountId, actor)
    : null;

  const where = {
    accountId,
    deletedAt: null,
    ...(managedCompanyIds !== null
      ? {
          OR: [
            { id: actor.id },
            { role: 'MEMBER', companyAccesses: { some: { companyId: { in: [...managedCompanyIds] } } } },
            { role: 'MEMBER', companyAccesses: { none: {} } },
          ],
        }
      : {}),
  };

  const selectFields = managedCompanyIds !== null
    ? {
        ...USER_SELECT_FIELDS,
        companyAccesses: {
          where: { companyId: { in: [...managedCompanyIds] } },
          select: USER_SELECT_FIELDS.companyAccesses.select,
        },
      }
    : USER_SELECT_FIELDS;

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'asc' },
      select: selectFields,
    }),
    prisma.user.count({ where }),
  ]);

  return {
    data: users,
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

/**
 * Obtiene un usuario específico por ID dentro de la cuenta.
 */
export async function getUserById(accountId, userId, actor = null) {
  const managedCompanyIds = actor && actor.role !== 'OWNER'
    ? await getActorManagedCompanyIds(accountId, actor)
    : null;

  const user = await prisma.user.findFirst({
    where: { id: userId, accountId, deletedAt: null },
    select: USER_SELECT_FIELDS,
  });

  if (!user) {
    const error = new Error('Usuario no encontrado');
    error.status = 404;
    throw error;
  }

  if (managedCompanyIds !== null && user.id !== actor.id) {
    const sharesCompany = user.companyAccesses.some((acc) => managedCompanyIds.has(acc.companyId));
    const hasNoCompanies = user.companyAccesses.length === 0;
    if (user.role !== 'MEMBER' || (!sharesCompany && !hasNoCompanies)) {
      const error = new Error('No tenés permisos para ver este usuario');
      error.status = 403;
      throw error;
    }
    user.companyAccesses = user.companyAccesses.filter((acc) => managedCompanyIds.has(acc.companyId));
  }

  return user;
}

async function getActorManagedCompanyIds(accountId, actor) {
  if (!actor) {
    const error = new Error('No autenticado');
    error.status = 401;
    throw error;
  }
  if (actor.role === 'OWNER') {
    return null; // Acceso irrestricto dentro de la cuenta
  }
  if (actor.role === 'ADMIN') {
    const rows = await prisma.userCompanyAccess.findMany({
      where: {
        userId: actor.id,
        role: 'ADMIN',
        company: { accountId, deletedAt: null },
      },
      select: { companyId: true },
    });
    return new Set(rows.map((r) => r.companyId));
  }
  const error = new Error('No posees los permisos necesarios para gestionar usuarios');
  error.status = 403;
  throw error;
}

/**
 * Registra un nuevo colaborador dentro de la cuenta y opcionalmente asigna empresas.
 */
export async function createUser({
  accountId,
  actor = null,
  email,
  password,
  firstName,
  lastName,
  cuil,
  phone,
  position,
  role = 'MEMBER',
  companyAccesses = [],
}) {
  const managedCompanyIds = await getActorManagedCompanyIds(accountId, actor);

  if (actor?.role !== 'OWNER' && (role === 'OWNER' || role === 'ADMIN')) {
    const error = new Error('Solo el Propietario (OWNER) puede crear o asignar los roles OWNER o ADMIN');
    error.status = 403;
    throw error;
  }

  const existing = await prisma.user.findUnique({
    where: { email },
  });

  if (existing) {
    const error = new Error('El correo electrónico ya se encuentra registrado');
    error.status = 409;
    throw error;
  }

  const uniqueAccesses = Array.isArray(companyAccesses)
    ? [...new Map(companyAccesses.map((a) => [a.companyId, a])).values()]
    : [];

  // Si se pasaron empresas asignadas, validar que pertenezcan a la cuenta y al alcance del actor
  if (uniqueAccesses.length > 0) {
    const companyIds = uniqueAccesses.map((a) => a.companyId);
    const validCount = await prisma.companyRegistry.count({
      where: {
        id: { in: companyIds },
        accountId,
        deletedAt: null,
      },
    });

    if (validCount !== companyIds.length) {
      const error = new Error('Una o más empresas seleccionadas no pertenecen a tu cuenta');
      error.status = 400;
      throw error;
    }

    if (managedCompanyIds !== null) {
      const unauthorized = companyIds.some((id) => !managedCompanyIds.has(id));
      if (unauthorized) {
        const error = new Error('Solo podés asignar empresas donde tenés rol ADMIN');
        error.status = 403;
        throw error;
      }
    }
  }

  const passwordHash = await hashPassword(password);
  const resolvedRole = role || 'MEMBER';

  // Crear usuario y sus accesos (tanto para MEMBER como para ADMIN)
  const newUser = await prisma.user.create({
    data: {
      accountId,
      email,
      passwordHash,
      firstName,
      lastName,
      cuil: cuil || null,
      phone: phone || null,
      position: position || null,
      role: resolvedRole,
      isActive: true,
      ...(uniqueAccesses.length > 0 && resolvedRole !== 'OWNER'
        ? {
            companyAccesses: {
              create: uniqueAccesses.map((a) => ({
                companyId: a.companyId,
                role: a.role,
              })),
            },
          }
        : {}),
    },
    select: USER_SELECT_FIELDS,
  });

  await recordAuditLog(prisma, {
    accountId,
    userId: actor?.id || null,
    action: 'USER_CREATED',
    entity: 'User',
    entityId: newUser.id,
    details: { email: newUser.email, role: newUser.role, companyAccesses: uniqueAccesses },
  });

  return newUser;
}

/**
 * Actualiza los datos de un usuario de la cuenta (personales, clave, rol y empresas).
 */
export async function updateUser(accountId, targetUserId, data, actor = null) {
  const managedCompanyIds = await getActorManagedCompanyIds(accountId, actor);

  const user = await prisma.user.findFirst({
    where: { id: targetUserId, accountId, deletedAt: null },
    include: {
      companyAccesses: { select: { companyId: true, role: true } },
    },
  });

  if (!user) {
    const error = new Error('Usuario no encontrado');
    error.status = 404;
    throw error;
  }

  // Protección estricta del OWNER: ningún ADMIN u otro usuario puede alterar cuenta, email, clave ni estado del OWNER
  if (user.role === 'OWNER' && actor?.id !== user.id) {
    const error = new Error('Solo el Propietario de la cuenta puede modificar su propio usuario');
    error.status = 403;
    throw error;
  }

  if (user.role === 'OWNER' && (data.isActive === false || (data.role && data.role !== 'OWNER'))) {
    const error = new Error('No es posible desactivar ni degradar al Propietario de la cuenta');
    error.status = 400;
    throw error;
  }

  if (actor?.role !== 'OWNER') {
    const isSelf = actor?.id === user.id;
    if (user.role === 'ADMIN' && !isSelf) {
      const error = new Error('Solo el Propietario (OWNER) puede modificar a otros usuarios ADMIN');
      error.status = 403;
      throw error;
    }
    if (isSelf && (data.role !== undefined || data.companyAccesses !== undefined || data.isActive === false)) {
      const error = new Error('No podés modificar tu propio rol, estado ni tus permisos de empresa');
      error.status = 403;
      throw error;
    }
    if (data.role === 'OWNER' || data.role === 'ADMIN') {
      const error = new Error('Solo el Propietario (OWNER) puede asignar los roles OWNER o ADMIN');
      error.status = 403;
      throw error;
    }
    if (!isSelf) {
      const hasUnmanagedAccess = user.companyAccesses.some(
        (acc) => !managedCompanyIds.has(acc.companyId)
      );
      const mutatesIdentityOrStatus =
        data.email !== undefined ||
        data.password !== undefined ||
        data.isActive !== undefined ||
        data.firstName !== undefined ||
        data.lastName !== undefined ||
        data.cuil !== undefined ||
        data.phone !== undefined ||
        data.position !== undefined ||
        data.role !== undefined;
      if (hasUnmanagedAccess && mutatesIdentityOrStatus) {
        const error = new Error(
          'No podés modificar credenciales, estado ni datos personales de un usuario con acceso a empresas que no administrás'
        );
        error.status = 403;
        throw error;
      }
    }
  }

  // Si se modifica el email, verificar disponibilidad
  if (data.email && data.email !== user.email) {
    const existing = await prisma.user.findUnique({
      where: { email: data.email },
    });
    if (existing) {
      const error = new Error('El correo electrónico ya está en uso por otro usuario');
      error.status = 409;
      throw error;
    }
  }

  const updatePayload = {};
  if (data.firstName !== undefined) updatePayload.firstName = data.firstName;
  if (data.lastName !== undefined) updatePayload.lastName = data.lastName;
  if (data.email !== undefined) updatePayload.email = data.email;
  if (data.cuil !== undefined) updatePayload.cuil = data.cuil || null;
  if (data.phone !== undefined) updatePayload.phone = data.phone || null;
  if (data.position !== undefined) updatePayload.position = data.position || null;
  if (data.role !== undefined) updatePayload.role = data.role;
  if (data.isActive !== undefined) updatePayload.isActive = data.isActive;

  let shouldRevokeTokens = data.isActive === false || (data.role !== undefined && data.role !== user.role);

  // Si se suministró una nueva contraseña
  if (data.password && data.password.trim().length >= 8) {
    updatePayload.passwordHash = await hashPassword(data.password.trim());
    shouldRevokeTokens = true;
  }

  let uniqueAccesses = null;
  if (Array.isArray(data.companyAccesses)) {
    uniqueAccesses = [...new Map(data.companyAccesses.map((a) => [a.companyId, a])).values()];
    const companyIds = uniqueAccesses.map((a) => a.companyId);
    if (companyIds.length > 0) {
      const validCount = await prisma.companyRegistry.count({
        where: {
          id: { in: companyIds },
          accountId,
          deletedAt: null,
        },
      });

      if (validCount !== companyIds.length) {
        const error = new Error('Una o más empresas seleccionadas no pertenecen a tu cuenta');
        error.status = 400;
        throw error;
      }
    }

    if (managedCompanyIds !== null) {
      // Un ADMIN solo puede modificar accesos sobre las empresas donde es ADMIN (preservando empresas ajenas)
      const unmanagedExisting = user.companyAccesses.filter(
        (acc) => !managedCompanyIds.has(acc.companyId)
      );
      const unmanagedIncoming = uniqueAccesses.filter((a) => !managedCompanyIds.has(a.companyId));
      const managedIncoming = uniqueAccesses.filter((a) => managedCompanyIds.has(a.companyId));

      if (unmanagedIncoming.length > 0) {
        const unmanagedMatchesExisting =
          unmanagedIncoming.length === unmanagedExisting.length &&
          unmanagedIncoming.every((inc) => {
            const prev = unmanagedExisting.find((p) => p.companyId === inc.companyId);
            return prev && prev.role === inc.role;
          });
        if (!unmanagedMatchesExisting) {
          const error = new Error('Solo podés modificar permisos en empresas donde tenés rol ADMIN');
          error.status = 403;
          throw error;
        }
      }
      if (managedIncoming.some((a) => a.role === 'ADMIN')) {
        const error = new Error('Solo el Propietario (OWNER) puede otorgar rol ADMIN sobre una empresa');
        error.status = 403;
        throw error;
      }
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (uniqueAccesses !== null) {
      if (managedCompanyIds !== null) {
        const managedIncoming = uniqueAccesses.filter((a) => managedCompanyIds.has(a.companyId));
        await tx.userCompanyAccess.deleteMany({
          where: { userId: targetUserId, companyId: { in: [...managedCompanyIds] } },
        });
        if (managedIncoming.length > 0) {
          await tx.userCompanyAccess.createMany({
            data: managedIncoming.map((a) => ({
              userId: targetUserId,
              companyId: a.companyId,
              role: a.role,
            })),
          });
        }
      } else {
        await tx.userCompanyAccess.deleteMany({
          where: { userId: targetUserId },
        });
        if (uniqueAccesses.length > 0) {
          await tx.userCompanyAccess.createMany({
            data: uniqueAccesses.map((a) => ({
              userId: targetUserId,
              companyId: a.companyId,
              role: a.role,
            })),
          });
        }
      }
    }

    if (shouldRevokeTokens) {
      updatePayload.tokenVersion = { increment: 1 };
      await tx.refreshToken.updateMany({
        where: { userId: targetUserId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    const saved = await tx.user.update({
      where: { id: targetUserId },
      data: updatePayload,
      select: USER_SELECT_FIELDS,
    });

    await recordAuditLog(tx, {
      accountId,
      userId: actor?.id || null,
      action: 'USER_UPDATED',
      entity: 'User',
      entityId: targetUserId,
      details: {
        changedFields: Object.keys(updatePayload).filter((k) => k !== 'passwordHash'),
        passwordChanged: Boolean(updatePayload.passwordHash),
        revokedTokens: shouldRevokeTokens,
        updatedCompanyAccesses: uniqueAccesses !== null,
      },
    });

    return saved;
  });

  invalidateUserTenantCache(targetUserId);
  return updated;
}

/**
 * Deshabilita y borra lógicamente a un usuario.
 */
export async function deleteUser(accountId, targetUserId, actor) {
  if (!actor || typeof actor !== 'object' || !actor.id || !actor.role) {
    const error = new Error('No autenticado');
    error.status = 401;
    throw error;
  }
  const actorId = actor.id;
  if (targetUserId === actorId) {
    const error = new Error('No puedes eliminar tu propia cuenta de usuario');
    error.status = 400;
    throw error;
  }

  const managedCompanyIds = await getActorManagedCompanyIds(accountId, actor);

  const user = await prisma.user.findFirst({
    where: { id: targetUserId, accountId, deletedAt: null },
    include: {
      companyAccesses: { select: { companyId: true } },
    },
  });

  if (!user) {
    const error = new Error('Usuario no encontrado');
    error.status = 404;
    throw error;
  }

  if (user.role === 'OWNER') {
    const error = new Error('No es posible eliminar al Propietario de la cuenta');
    error.status = 400;
    throw error;
  }

  if (actor && actor.role !== 'OWNER') {
    if (user.role === 'ADMIN') {
      const error = new Error('Solo el Propietario (OWNER) puede eliminar usuarios ADMIN');
      error.status = 403;
      throw error;
    }
    if (managedCompanyIds !== null) {
      const hasUnmanagedAccess = user.companyAccesses.some(
        (acc) => !managedCompanyIds.has(acc.companyId)
      );
      if (hasUnmanagedAccess) {
        const error = new Error('No podés eliminar usuarios con acceso a empresas que no administrás');
        error.status = 403;
        throw error;
      }
    }
  }

  await prisma.$transaction([
    prisma.user.update({
      where: { id: targetUserId },
      data: {
        deletedAt: new Date(),
        isActive: false,
        tokenVersion: { increment: 1 },
      },
    }),
    prisma.refreshToken.updateMany({
      where: { userId: targetUserId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);

  await recordAuditLog(prisma, {
    accountId,
    userId: actorId,
    action: 'USER_DELETED',
    entity: 'User',
    entityId: targetUserId,
    details: { email: user.email, role: user.role },
  });

  invalidateUserTenantCache(targetUserId);
}
