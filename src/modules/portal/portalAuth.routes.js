import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { validate } from '../../middlewares/validate.js';
import * as controller from './portalAuth.controller.js';
import {
  portalActivateSchema,
  portalForgotPasswordSchema,
  portalLoginSchema,
  portalResetPasswordSchema,
  portalValidateTokenSchema,
} from './portal.validation.js';

const router = Router();

const authStrictLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      message: 'Demasiados intentos en el Portal del Personal. Esperá unos minutos antes de reintentar.',
      status: 429,
    },
  },
});

const forgotLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      message: 'Demasiadas solicitudes de recuperación. Intentá nuevamente en unos minutos.',
      status: 429,
    },
  },
});

const brandingPublicLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
});

const portalRefreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      message: 'Demasiadas solicitudes de sesión. Esperá unos minutos antes de reintentar.',
      status: 429,
    },
  },
});

router.get('/branding', brandingPublicLimiter, controller.getPublicBranding);
router.get('/branding/logo', brandingPublicLimiter, controller.getPublicBrandingLogo);
router.post('/login', authStrictLimiter, validate(portalLoginSchema), controller.login);
router.post('/refresh', portalRefreshLimiter, controller.refresh);
router.post('/logout', portalRefreshLimiter, controller.logout);
router.get('/validate-token', authStrictLimiter, validate(portalValidateTokenSchema), controller.validateToken);
router.post('/activate', authStrictLimiter, validate(portalActivateSchema), controller.activate);
router.post('/forgot-password', forgotLimiter, validate(portalForgotPasswordSchema), controller.forgotPassword);
router.post('/reset-password', authStrictLimiter, validate(portalResetPasswordSchema), controller.resetPassword);

export default router;
