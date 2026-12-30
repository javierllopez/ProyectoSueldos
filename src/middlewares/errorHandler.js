import { ZodError } from 'zod';
import env from '../config/env.js';

/**
 * Middleware central de manejo de errores para Express 5.
 */
export default function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  // Errores de validación de Zod
  if (err instanceof ZodError) {
    const formattedErrors = err.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));

    return res.status(400).json({
      error: {
        message: 'Error de validación en los datos enviados',
        status: 400,
        details: formattedErrors,
      },
    });
  }

  // Errores de Prisma
  if (err.code === 'P2002') {
    const rawTarget = Array.isArray(err.meta?.target)
      ? err.meta.target.join(', ')
      : String(err.meta?.target || err.message || '');
    const lowerTarget = rawTarget.toLowerCase();
    let duplicateMsg = 'Ya existe un registro con los datos únicos proporcionados.';
    if (lowerTarget.includes('cuil') || lowerTarget.includes('file_number') || lowerTarget.includes('employees')) {
      duplicateMsg = 'Ya existe un registro con los datos únicos proporcionados (Legajo o CUIL duplicado)';
    } else if (lowerTarget.includes('payroll_periods')) {
      duplicateMsg = 'Ya existe una liquidación con ese mismo número correlativo en el período seleccionado.';
    } else if (lowerTarget.includes('code')) {
      duplicateMsg = 'Ya existe un registro con el mismo código único.';
    }

    return res.status(409).json({
      error: {
        message: duplicateMsg,
        status: 409,
      },
    });
  }

  if (err.code === 'P2025') {
    return res.status(404).json({
      error: {
        message: 'El registro solicitado no fue encontrado',
        status: 404,
      },
    });
  }

  if (err.code === 'P2003') {
    const fieldName = err.meta?.field_name ? ` (${err.meta.field_name})` : '';
    return res.status(400).json({
      error: {
        message: `Error de relación de datos: una de las referencias seleccionadas no existe o es inválida${fieldName}.`,
        status: 400,
      },
    });
  }

  if (err.code === 'P2024') {
    return res.status(503).json({
      error: {
        message: 'El servidor está experimentando alta demanda temporal. Intentá nuevamente en unos segundos.',
        status: 503,
      },
    });
  }

  // Errores de autenticación JWT
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({
      error: {
        message: 'Token de autenticación inválido o malformado',
        status: 401,
      },
    });
  }

  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({
      error: {
        message: 'El token de autenticación ha expirado',
        status: 401,
      },
    });
  }

  // Error de payload excesivo (413)
  if (err.type === 'entity.too.large' || err.status === 413) {
    return res.status(413).json({
      error: {
        message: 'El tamaño de los datos enviados excede el límite permitido por el servidor.',
        status: 413,
      },
    });
  }

  // Errores de negocio personalizados (con status explícito < 500 o expose=true) o internos
  const status = err.status || (res.statusCode >= 400 ? res.statusCode : 500);
  const message =
    status >= 500 && env.NODE_ENV !== 'development' && !err.expose
      ? 'Error interno del servidor'
      : (err.message || 'Error interno del servidor');

  if (status >= 500 && env.NODE_ENV !== 'test') {
    console.error('💥 Error no manejado:', err);
  }

  return res.status(status).json({
    error: {
      message,
      status,
      ...(err.status && status < 500 && err.details !== undefined ? { details: err.details } : {}),
      ...(env.NODE_ENV === 'development' && status >= 500 ? { stack: err.stack } : {}),
    },
  });
}
