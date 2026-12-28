import prisma from '../../config/prisma.js';
import { provisionTenantDatabase, ensureTenantProfileSchema } from '../../services/tenantProvisioner.service.js';
import tenantConnectionManager from '../../services/tenantConnectionManager.js';
import { invalidateTenantCache, invalidateUserTenantCache } from '../../middlewares/tenant.middleware.js';
import { recordAuditLog } from '../../utils/auditLog.js';
import crypto from 'crypto';

/**
 * Verifica que la empresa exista, no esté eliminada y pertenezca a la cuenta indicada.
 */
async function assertCompanyInAccount(accountId, companyId) {
  const company = await prisma.companyRegistry.findFirst({
    where: { id: companyId, accountId, deletedAt: null },
  });

  if (!company) {
    const error = new Error('Empresa no encontrada');
    error.status = 404;
    throw error;
  }

  return company;
}

/**
 * Verifica que el usuario objetivo pertenezca a la misma cuenta.
 */
async function assertUserInAccount(accountId, targetUserId) {
  const targetUser = await prisma.user.findFirst({
    where: { id: targetUserId, accountId, deletedAt: null },
  });

  if (!targetUser) {
    const error = new Error('El usuario no pertenece a tu cuenta');
    error.status = 404;
    throw error;
  }

  return targetUser;
}

/**
 * Lista las empresas pertenecientes a la cuenta del usuario autenticado con paginación.
 */
export async function listCompanies(user, { page = 1, limit = 20 } = {}) {
  const skip = (page - 1) * limit;
  const where = {
    accountId: user.accountId,
    deletedAt: null,
    ...(user.role !== 'OWNER' ? { userAccesses: { some: { userId: user.id } } } : {}),
  };

  const [companies, total] = await Promise.all([
    prisma.companyRegistry.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        tradeName: true,
        cuit: true,
        activityCode: true,
        activity: {
          select: {
            code: true,
            description: true,
          },
        },
        status: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: { userAccesses: true },
        },
      },
    }),
    prisma.companyRegistry.count({
      where,
    }),
  ]);

  return {
    data: companies,
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

/**
 * Obtiene los detalles de una empresa por ID verificando pertenencia a la cuenta.
 */
export async function getCompanyById(accountId, companyId, actor = null) {
  if (actor && actor.role !== 'OWNER') {
    const access = await prisma.userCompanyAccess.findUnique({
      where: {
        userId_companyId: {
          userId: actor.id,
          companyId,
        },
      },
    });
    if (!access) {
      const error = new Error('No tienes acceso asignado a esta empresa');
      error.status = 403;
      throw error;
    }
  }

  const company = await prisma.companyRegistry.findFirst({
    where: { id: companyId, accountId, deletedAt: null },
    select: {
      id: true,
      name: true,
      tradeName: true,
      cuit: true,
      activityCode: true,
      activity: {
        select: {
          code: true,
          description: true,
          sectionDesc: true,
        },
      },
      status: true,
      createdAt: true,
      updatedAt: true,
      userAccesses: {
        select: {
          userId: true,
          role: true,
          user: {
            select: {
              firstName: true,
              lastName: true,
              email: true,
            },
          },
        },
      },
    },
  });

  if (!company) {
    const error = new Error('Empresa no encontrada');
    error.status = 404;
    throw error;
  }

  return company;
}

/**
 * Registra una nueva empresa y aprovisiona automáticamente su base de datos física.
 */
export async function createCompany({ accountId, userId, name, tradeName, cuit, activityCode = null }) {
  const cleanCuit = cuit.replace(/\D/g, '');

  // 1. Validar activityCode si fue provisto ANTES de crear base física
  let activityDescription = null;
  if (activityCode) {
    const clae = await prisma.claeActivity.findUnique({ where: { code: activityCode } });
    if (!clae) {
      const error = new Error(`El código de actividad CLAE '${activityCode}' no existe en el catálogo.`);
      error.status = 400;
      throw error;
    }
    activityDescription = clae.description;
  }

  // 2. Limpiar registros PROVISIONING huérfanos (> 5 min) y verificar CUIT en la cuenta
  const staleCutoff = new Date(Date.now() - 5 * 60 * 1000);
  const existing = await prisma.companyRegistry.findUnique({
    where: {
      accountId_cuit: {
        accountId,
        cuit: cleanCuit,
      },
    },
  });

  if (existing && !existing.deletedAt && existing.status === 'PROVISIONING' && new Date(existing.updatedAt) < staleCutoff) {
    await prisma.companyRegistry.delete({ where: { id: existing.id } }).catch(() => {});
    await recordAuditLog(prisma, {
      accountId,
      userId,
      action: 'COMPANY_STALE_PROVISIONING_CLEANED',
      entity: 'CompanyRegistry',
      entityId: existing.id,
      details: { cuit: cleanCuit, dbName: existing.dbName },
    });
  } else if (existing && !existing.deletedAt) {
    const error = new Error(`Ya existe una empresa registrada con el CUIT ${cleanCuit} en tu cuenta`);
    error.status = 409;
    throw error;
  } else if (existing && existing.deletedAt) {
    const error = new Error(
      `Ya existía una empresa archivada con el CUIT ${cleanCuit} en tu cuenta. Contactá soporte para reactivarla.`
    );
    error.status = 409;
    throw error;
  }

  // 3. Reservar cupo y registro en MASTER de forma atómica con lock sobre Account (evita TOCTOU en maxCompanies)
  const tempDbName = `sueldos_pending_${cleanCuit}_${crypto.randomBytes(4).toString('hex')}`;
  const reservedCompany = await prisma.$transaction(async (tx) => {
    const [lockedAccount] = await tx.$queryRaw`
      SELECT id, max_companies AS maxCompanies, deleted_at AS deletedAt
      FROM accounts
      WHERE id = ${accountId}
      FOR UPDATE
    `;
    if (!lockedAccount || lockedAccount.deletedAt) {
      const error = new Error('Cuenta no encontrada');
      error.status = 404;
      throw error;
    }

    const staleRows = await tx.companyRegistry.deleteMany({
      where: {
        accountId,
        status: 'PROVISIONING',
        deletedAt: null,
        updatedAt: { lt: staleCutoff },
      },
    });
    if (staleRows.count > 0) {
      await recordAuditLog(tx, {
        accountId,
        userId,
        action: 'COMPANY_STALE_PROVISIONING_CLEANED',
        entity: 'CompanyRegistry',
        details: { cleanedCount: staleRows.count },
      });
    }

    const currentCount = await tx.companyRegistry.count({
      where: { accountId, deletedAt: null },
    });

    if (currentCount >= Number(lockedAccount.maxCompanies || 1)) {
      const error = new Error(
        `Has alcanzado el límite de ${lockedAccount.maxCompanies} empresa(s) permitido por tu plan actual. Contacta soporte para ampliar tu suscripción.`
      );
      error.status = 403;
      throw error;
    }

    return tx.companyRegistry.create({
      data: {
        accountId,
        name,
        tradeName: tradeName || null,
        cuit: cleanCuit,
        activityCode: activityCode || null,
        dbName: tempDbName,
        status: 'PROVISIONING',
      },
    });
  });

  // 4. Aprovisionar físicamente la base de datos de la empresa en MySQL
  let provisioned = null;
  try {
    provisioned = await provisionTenantDatabase({
      cuit: cleanCuit,
      name,
      activityCode: activityCode || null,
      activityDescription,
    });

    // 5. Activar la empresa en la base MASTER y asignar permisos al creador
    const company = await prisma.$transaction(async (tx) => {
      const activeCompany = await tx.companyRegistry.update({
        where: { id: reservedCompany.id },
        data: {
          dbName: provisioned.dbName,
          dbHost: provisioned.dbHost,
          dbPort: provisioned.dbPort,
          status: 'ACTIVE',
        },
      });

      await tx.userCompanyAccess.create({
        data: {
          userId,
          companyId: activeCompany.id,
          role: 'ADMIN',
        },
      });

      await tx.auditLog.create({
        data: {
          accountId,
          userId,
          action: 'COMPANY_CREATED',
          entity: 'CompanyRegistry',
          entityId: activeCompany.id,
          details: JSON.stringify({ name, cuit: cleanCuit, dbName: provisioned.dbName, activityCode }),
        },
      });

      return activeCompany;
    });

    return company;
  } catch (err) {
    // Compensación estricta: limpiar reserva MASTER y eliminar BD física huérfana si alcanzó a crearse
    if (provisioned?.dbName) {
      await tenantConnectionManager.disposeClient(provisioned.dbName).catch(() => {});
      await prisma.$executeRawUnsafe(`DROP DATABASE IF EXISTS \`${provisioned.dbName}\`;`).catch(() => {});
    }
    await prisma.companyRegistry.delete({ where: { id: reservedCompany.id } }).catch(() => {});
    throw err;
  }
}

/**
 * Actualiza la información básica de una empresa.
 */
export async function updateCompany(accountId, companyId, { name, tradeName, activityCode }, actorUserId = null) {
  const company = await assertCompanyInAccount(accountId, companyId);

  let resolvedClaeDescription = undefined;
  if (activityCode !== undefined) {
    if (activityCode) {
      const clae = await prisma.claeActivity.findUnique({ where: { code: activityCode } });
      if (!clae) {
        const error = new Error(`El código de actividad CLAE '${activityCode}' no existe en el catálogo.`);
        error.status = 400;
        throw error;
      }
      resolvedClaeDescription = clae.description;
    } else {
      resolvedClaeDescription = null;
    }
  }

  const updated = await prisma.companyRegistry.update({
    where: { id: companyId },
    data: {
      ...(name ? { name } : {}),
      ...(tradeName !== undefined ? { tradeName } : {}),
      ...(activityCode !== undefined ? { activityCode: activityCode || null } : {}),
    },
  });

  // Sincronizar en la base de datos física de la empresa liberando la conexión del pool
  try {
    await tenantConnectionManager.withTenantClient(company, async (tenantClient) => {
      await ensureTenantProfileSchema(tenantClient);

      const updateData = {};
      if (name) updateData.legalName = name;
      if (tradeName !== undefined) updateData.tradeName = tradeName;

      if (activityCode !== undefined) {
        updateData.activityCode = activityCode || null;
        updateData.activityDescription = resolvedClaeDescription ?? null;
      }

      if (Object.keys(updateData).length > 0) {
        await tenantClient.companyProfile.updateMany({
          data: updateData,
        });
      }
    });
  } catch (err) {
    console.warn(`No se pudo sincronizar los datos en la base física de ${company.dbName}:`, err.message);
  }

  await recordAuditLog(prisma, {
    accountId,
    userId: actorUserId,
    action: 'COMPANY_UPDATED',
    entity: 'CompanyRegistry',
    entityId: companyId,
    details: { name, tradeName, activityCode },
  });

  invalidateTenantCache(companyId);
  return updated;
}

/**
 * Realiza un borrado lógico de una empresa.
 */
export async function deleteCompany(accountId, companyId, userId) {
  const company = await assertCompanyInAccount(accountId, companyId);

  await prisma.$transaction([
    prisma.companyRegistry.update({
      where: { id: companyId },
      data: {
        deletedAt: new Date(),
        status: 'ARCHIVED',
      },
    }),
    prisma.auditLog.create({
      data: {
        accountId,
        userId,
        action: 'COMPANY_DELETED',
        entity: 'CompanyRegistry',
        entityId: companyId,
      },
    }),
  ]);

  invalidateTenantCache(companyId);
  await tenantConnectionManager.disposeClient(company);
}

async function assertCanManageCompanyAccess(actor, companyId) {
  if (!actor) {
    const error = new Error('No autenticado');
    error.status = 401;
    throw error;
  }
  if (actor.role === 'OWNER') return;
  const actorAccess = await prisma.userCompanyAccess.findUnique({
    where: {
      userId_companyId: {
        userId: actor.id,
        companyId,
      },
    },
  });
  if (!actorAccess || actorAccess.role !== 'ADMIN') {
    const error = new Error('No tenés permisos de Administrador asignados sobre esta empresa.');
    error.status = 403;
    throw error;
  }
}

function assertTargetUserMutableByActor(actor, targetUser, requestedCompanyRole = null) {
  if (actor.role === 'OWNER') return;
  if (targetUser.role === 'OWNER' || targetUser.role === 'ADMIN') {
    const error = new Error('Solo el Propietario (OWNER) puede modificar accesos de usuarios OWNER o ADMIN');
    error.status = 403;
    throw error;
  }
  if (targetUser.id === actor.id) {
    const error = new Error('No podés modificar ni revocar tu propio acceso a esta empresa');
    error.status = 403;
    throw error;
  }
  if (requestedCompanyRole === 'ADMIN') {
    const error = new Error('Solo el Propietario (OWNER) puede otorgar rol ADMIN sobre una empresa');
    error.status = 403;
    throw error;
  }
}

/**
 * Asigna o actualiza el rol de un usuario en una empresa.
 */
export async function assignUserToCompany({ accountId, actor = null, companyId, targetUserId, role }) {
  await assertCanManageCompanyAccess(actor, companyId);
  const [, targetUser] = await Promise.all([
    assertCompanyInAccount(accountId, companyId),
    assertUserInAccount(accountId, targetUserId),
  ]);
  assertTargetUserMutableByActor(actor, targetUser, role);

  const access = await prisma.userCompanyAccess.upsert({
    where: {
      userId_companyId: {
        userId: targetUserId,
        companyId,
      },
    },
    create: {
      userId: targetUserId,
      companyId,
      role,
    },
    update: {
      role,
    },
  });

  await recordAuditLog(prisma, {
    accountId,
    userId: actor?.id || null,
    action: 'COMPANY_USER_ACCESS_ASSIGNED',
    entity: 'UserCompanyAccess',
    entityId: `${targetUserId}:${companyId}`,
    details: { targetUserId, companyId, role },
  });

  invalidateTenantCache(companyId);
  invalidateUserTenantCache(targetUserId);
  return access;
}

/**
 * Quita el acceso de un usuario a una empresa.
 */
export async function removeUserFromCompany({ accountId, actor = null, companyId, targetUserId }) {
  await assertCanManageCompanyAccess(actor, companyId);
  const [, targetUser] = await Promise.all([
    assertCompanyInAccount(accountId, companyId),
    assertUserInAccount(accountId, targetUserId),
  ]);
  assertTargetUserMutableByActor(actor, targetUser);

  await prisma.userCompanyAccess.deleteMany({
    where: {
      userId: targetUserId,
      companyId,
    },
  });

  await recordAuditLog(prisma, {
    accountId,
    userId: actor?.id || null,
    action: 'COMPANY_USER_ACCESS_REMOVED',
    entity: 'UserCompanyAccess',
    entityId: `${targetUserId}:${companyId}`,
    details: { targetUserId, companyId },
  });

  invalidateTenantCache(companyId);
  invalidateUserTenantCache(targetUserId);
}

/**
 * Obtiene la ficha de datos completa de la empresa activa desde su base de datos física.
 */
export async function getCompanyProfile(tenantPrisma, company) {
  // Asegurar que la tabla tenga las columnas necesarias
  await ensureTenantProfileSchema(tenantPrisma);

  let profile = await tenantPrisma.companyProfile.findFirst({
    where: { deletedAt: null },
  });

  if (!profile) {
    profile = await tenantPrisma.companyProfile.create({
      data: {
        id: crypto.randomUUID(),
        legalName: company.name,
        tradeName: company.tradeName || null,
        cuit: company.cuit,
      },
    });
  }

  return {
    ...profile,
    masterCompanyId: company.id,
    cuit: company.cuit,
  };
}

/**
 * Actualiza los datos fiscales, de domicilio y laborales de la empresa en su base de datos física.
 */
export async function updateCompanyProfile(tenantPrisma, accountId, company, data, actorUserId = null) {
  await ensureTenantProfileSchema(tenantPrisma);

  let profile = await tenantPrisma.companyProfile.findFirst({
    where: { deletedAt: null },
  });

  if (!profile) {
    profile = await tenantPrisma.companyProfile.create({
      data: {
        id: crypto.randomUUID(),
        legalName: company.name,
        tradeName: company.tradeName || null,
        cuit: company.cuit,
        activityCode: company.activityCode || null,
      },
    });
  }

  // Validar activityCode en MASTER ANTES de mutar tenantPrisma para evitar divergencia entre bases
  let activityDescription = data.activityDescription;
  if (data.activityCode !== undefined && data.activityCode !== null && data.activityCode !== '') {
    const clae = await prisma.claeActivity.findUnique({ where: { code: data.activityCode } });
    if (!clae) {
      const err = new Error(`Código de actividad CLAE/ARCA inválido: ${data.activityCode}`);
      err.status = 400;
      throw err;
    }
    if (activityDescription === undefined) {
      activityDescription = clae.description;
    }
  } else if (data.activityCode === null || data.activityCode === '') {
    activityDescription = null;
  }

  const updatedProfile = await tenantPrisma.companyProfile.update({
    where: { id: profile.id },
    data: {
      ...data,
      cuit: company.cuit, // El CUIT no se modifica desde este endpoint
      ...(activityDescription !== undefined ? { activityDescription } : {}),
    },
  });

  // Sincronizar en la base MASTER si se modificó razón social, nombre de fantasía o código CLAE
  const masterUpdateData = {};
  if (data.legalName) masterUpdateData.name = data.legalName;
  if (data.tradeName !== undefined) masterUpdateData.tradeName = data.tradeName;
  if (data.activityCode !== undefined) masterUpdateData.activityCode = data.activityCode || null;

  if (Object.keys(masterUpdateData).length > 0) {
    await prisma.companyRegistry.update({
      where: { id: company.id },
      data: masterUpdateData,
    });
    invalidateTenantCache(company.id);
  }

  await recordAuditLog(prisma, {
    accountId,
    userId: actorUserId,
    action: 'COMPANY_PROFILE_UPDATED',
    entity: 'CompanyProfile',
    entityId: company.id,
    details: { changedFields: Object.keys(data || {}) },
  });

  return updatedProfile;
}
