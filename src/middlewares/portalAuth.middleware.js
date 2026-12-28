import prismaMaster from '../config/prisma.js';
import { verifyAccessToken } from '../utils/jwt.js';
import tenantConnectionManager from '../services/tenantConnectionManager.js';
import { ensureTenantPortalSchema } from '../services/provisioner/portal.ensurer.js';

/**
 * Middleware exclusivo del Portal del Personal (empleados).
 * Exige JWT con claim tokenType === 'EMPLOYEE_PORTAL', valida estado en MASTER y TENANT,
 * determina modo solo lectura para empleados egresados dentro de la ventana legal y resuelve req.tenantPrisma.
 */
export async function authenticatePortal(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    const err = new Error('Acceso no autorizado: sesión del portal no proporcionada');
    err.status = 401;
    return next(err);
  }

  const token = authHeader.split(' ')[1];
  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (err) {
    return next(err);
  }

  if (payload?.tokenType !== 'EMPLOYEE_PORTAL' || !payload?.portalAccountId) {
    const err = new Error('Acceso no autorizado: credencial inválida para el Portal del Personal');
    err.status = 401;
    return next(err);
  }

  const portalAccount = await prismaMaster.employeePortalAccount.findUnique({
    where: { id: payload.portalAccountId },
  });

  if (!portalAccount || portalAccount.status === 'REVOKED' || portalAccount.status === 'SUSPENDED') {
    const err = new Error('Tu acceso al Portal del Personal se encuentra suspendido o revocado.');
    err.status = 403;
    return next(err);
  }

  if (portalAccount.status !== 'ACTIVE') {
    const err = new Error('Tu cuenta aún no fue activada. Revisá el correo de bienvenida para crear tu contraseña.');
    err.status = 403;
    return next(err);
  }

  if ((payload.tv ?? 0) !== (portalAccount.tokenVersion ?? 0)) {
    const err = new Error('Tu sesión fue invalidada. Iniciá sesión nuevamente.');
    err.status = 401;
    return next(err);
  }

  const company = await prismaMaster.companyRegistry.findUnique({
    where: { id: portalAccount.companyId },
    include: {
      account: { select: { id: true, name: true, status: true, deletedAt: true } },
    },
  });

  if (
    !company ||
    company.deletedAt ||
    company.status !== 'ACTIVE' ||
    !company.account ||
    company.account.deletedAt ||
    ['SUSPENDED', 'CANCELLED'].includes(company.account.status)
  ) {
    const err = new Error('La empresa asociada no se encuentra habilitada actualmente.');
    err.status = 403;
    return next(err);
  }

  let tenantPrisma;
  try {
    tenantPrisma = await tenantConnectionManager.getTenantClient(company);
  } catch (err) {
    return next(err);
  }

  let released = false;
  const releaseLease = () => {
    if (!released) {
      released = true;
      tenantConnectionManager.releaseClient(company.dbName, tenantPrisma);
    }
  };
  res.once('finish', releaseLease);
  res.once('close', releaseLease);

  await ensureTenantPortalSchema(tenantPrisma);

  const employee = await tenantPrisma.employee.findFirst({
    where: { id: portalAccount.employeeId, deletedAt: null },
    select: {
      id: true,
      fileNumber: true,
      firstName: true,
      lastName: true,
      cuil: true,
      email: true,
      status: true,
      terminationDate: true,
      hireDate: true,
      departmentId: true,
      jobPositionId: true,
      unionId: true,
      department: { select: { id: true, name: true } },
      jobPosition: { select: { id: true, name: true } },
    },
  });

  if (!employee) {
    const err = new Error('El legajo vinculado no se encuentra disponible.');
    err.status = 403;
    return next(err);
  }

  let readOnlyMode = false;
  if (employee.status === 'INACTIVE') {
    const until = portalAccount.postTerminationAccessUntil;
    if (until && new Date(until).getTime() < Date.now()) {
      const err = new Error('Finalizó la ventana de consulta histórica posterior al egreso. Comunicate con Recursos Humanos.');
      err.status = 403;
      return next(err);
    }
    readOnlyMode = true;
  }

  req.portalUser = {
    portalAccountId: portalAccount.id,
    accountId: portalAccount.accountId,
    companyId: portalAccount.companyId,
    companyName: company.name,
    companyCuit: company.cuit,
    employeeId: employee.id,
    cuil: portalAccount.cuil,
    email: portalAccount.email,
    firstName: employee.firstName,
    lastName: employee.lastName,
    fileNumber: employee.fileNumber,
    employeeStatus: employee.status,
    department: employee.department?.name || null,
    jobPosition: employee.jobPosition?.name || null,
    readOnlyMode,
    postTerminationAccessUntil: portalAccount.postTerminationAccessUntil,
  };
  req.company = company;
  req.tenantPrisma = tenantPrisma;

  return next();
}

export function requireWritablePortal(req, res, next) {
  if (req.portalUser?.readOnlyMode) {
    const err = new Error('Tu acceso se encuentra en modo solo lectura posterior al egreso laboral.');
    err.status = 403;
    return next(err);
  }
  return next();
}
