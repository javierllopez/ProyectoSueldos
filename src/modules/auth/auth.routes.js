import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import * as authController from './auth.controller.js';
import env from '../../config/env.js';
import { validate } from '../../middlewares/validate.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import {
  registerSchema,
  loginSchema,
  refreshTokenSchema,
} from './auth.validation.js';

const router = Router();

function requirePublicRegistrationEnabled(_req, res, next) {
  if (!env.ALLOW_PUBLIC_REGISTRATION) {
    return res.status(403).json({
      error: {
        message: 'El auto-registro público está deshabilitado. Solicitá una demo en /#solicitar-demo para activar tu cuenta.',
        status: 403,
      },
    });
  }
  return next();
}

const createAuthLimiter = ({ windowMs, limit, skipSuccessfulRequests = false }) =>
  rateLimit({
    windowMs,
    limit,
    skipSuccessfulRequests,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: {
        message: 'Demasiados intentos de autenticación desde esta IP. Por favor, reintentá en unos minutos.',
        status: 429,
      },
    },
  });

const registerLimiter = createAuthLimiter({ windowMs: 60 * 60 * 1000, limit: 15 });
const loginLimiter = createAuthLimiter({ windowMs: 15 * 60 * 1000, limit: 20, skipSuccessfulRequests: true });
const refreshLimiter = createAuthLimiter({ windowMs: 15 * 60 * 1000, limit: 60 });
const logoutLimiter = createAuthLimiter({ windowMs: 15 * 60 * 1000, limit: 60 });

router.get('/registration-status', authController.registrationStatus);
router.post('/register', registerLimiter, requirePublicRegistrationEnabled, validate(registerSchema), authController.register);
router.post('/login', loginLimiter, validate(loginSchema), authController.login);
router.post('/refresh', refreshLimiter, validate(refreshTokenSchema), authController.refresh);
router.post('/logout', logoutLimiter, validate(refreshTokenSchema), authController.logout);
router.get('/me', authenticate, authController.me);

export default router;
