import { verifyAccessToken } from '../utils/jwt.js';
import prisma from '../config/prisma.js';

/**
 * Middleware de autenticación JWT.
 * Valida el token del header Authorization, busca al usuario en la base MASTER y lo inyecta en req.user.
 */
export async function authenticate(req, res, next) {
  if (req.user) {
    return next();
  }

  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    const error = new Error('Acceso no autorizado: token no proporcionado o formato inválido');
    error.status = 401;
    return next(error);
  }

  const token = authHeader.split(' ')[1];

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (err) {
    return next(err); // Capturado por errorHandler (JsonWebTokenError o TokenExpiredError)
  }

  // Aislamiento criptográfico: impedir que un JWT del Portal del Personal acceda al backoffice
  if (payload?.tokenType === 'EMPLOYEE_PORTAL' || !payload?.userId) {
    const error = new Error('Acceso no autorizado: tipo de credencial inválido para este recurso');
    error.status = 401;
    return next(error);
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    include: {
      account: {
        select: {
          id: true,
          name: true,
          status: true,
          maxCompanies: true,
          deletedAt: true,
        },
      },
    },
  });

  if (!user || user.deletedAt) {
    const error = new Error('Usuario no encontrado o inactivo');
    error.status = 401;
    return next(error);
  }

  if ((payload.tv ?? 0) !== (user.tokenVersion ?? 0)) {
    const error = new Error('Tu sesión fue invalidada. Iniciá sesión nuevamente.');
    error.status = 401;
    return next(error);
  }

  if (!user.isActive) {
    const error = new Error('La cuenta de usuario se encuentra deshabilitada');
    error.status = 403;
    return next(error);
  }

  if (!user.account || user.account.deletedAt || user.account.status === 'SUSPENDED' || user.account.status === 'CANCELLED') {
    const statusLabel = user.account?.status ? user.account.status.toLowerCase() : 'inactiva';
    const error = new Error(`La cuenta del cliente se encuentra ${statusLabel}`);
    error.status = 403;
    return next(error);
  }

  // Eliminar el hash de la contraseña antes de inyectar en req
  const { passwordHash, ...safeUser } = user;
  req.user = safeUser;

  return next();
}
