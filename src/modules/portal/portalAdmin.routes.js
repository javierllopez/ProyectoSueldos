import { Router } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { MAX_BRANDING_LOGO_BYTES, MAX_NOTIFICATION_IMAGE_BYTES } from '../../services/portalStorage.service.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { resolveTenant } from '../../middlewares/tenant.middleware.js';
import { requireCompanyRole } from '../../middlewares/rbac.middleware.js';
import { validate } from '../../middlewares/validate.js';
import * as controller from './portalAdmin.controller.js';
import {
  portalAccountStatusSchema,
  portalCreateNotificationSchema,
  portalPublishPayslipsSchema,
  portalRemindPayslipsSchema,
  portalResetBrandingSchema,
  portalReviewDocumentSchema,
  portalTestEmailSchema,
  portalUpdateBrandingSchema,
  portalUpdateConfigSchema,
} from './portal.validation.js';

const router = Router();

const mailActionLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      message: 'Demasiadas operaciones de correo en un minuto. Esperá unos segundos.',
      status: 429,
    },
  },
});

router.use(authenticate, resolveTenant);

const canView = requireCompanyRole('ADMIN', 'OPERATOR', 'VIEWER');
const canOperate = requireCompanyRole('ADMIN', 'OPERATOR');
const canAdmin = requireCompanyRole('ADMIN');

router.get('/dashboard', canView, controller.dashboard);

// Cuentas y Onboarding
router.get('/accounts', canView, controller.listAccounts);
router.post('/accounts/:employeeId/invite', canOperate, mailActionLimiter, controller.inviteAccount);
router.post('/accounts/bulk-invite', canOperate, mailActionLimiter, controller.bulkInvite);
router.patch('/accounts/:employeeId/status', canAdmin, validate(portalAccountStatusSchema), controller.updateAccountStatus);
router.post('/accounts/:employeeId/send-reset', canOperate, mailActionLimiter, controller.sendReset);

// Recibos y Firmas
router.get('/payslips', canView, controller.listPayslips);
router.post('/payslips/publish', canOperate, validate(portalPublishPayslipsSchema), controller.publishPayslips);
router.get('/payslips/:publicationId/pdf', canView, controller.downloadPayslipPdf);
router.post('/payslips/remind', canOperate, mailActionLimiter, validate(portalRemindPayslipsSchema), controller.remindPayslips);

// Notificaciones
const uploadNotificationImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_NOTIFICATION_IMAGE_BYTES, files: 1 },
});

router.get('/notifications', canView, controller.listNotifications);
router.post(
  '/notifications/media',
  canOperate,
  (req, res, next) => {
    uploadNotificationImage.single('image')(req, res, (err) => {
      if (err) {
        err.status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
        if (err.code === 'LIMIT_FILE_SIZE') err.message = 'La imagen supera el máximo de 8 MB.';
        return next(err);
      }
      return next();
    });
  },
  controller.uploadNotificationMedia
);
router.get('/notifications/media/:mediaId', canView, controller.getNotificationMedia);
router.post('/notifications', canOperate, validate(portalCreateNotificationSchema), controller.createNotification);
router.get('/notifications/:id/recipients', canView, controller.listNotificationRecipients);
router.delete('/notifications/:id', canAdmin, controller.deleteNotification);

// Documentación Fehaciente
router.get('/documents', canView, controller.listDocuments);
router.get('/documents/:id', canView, controller.getDocument);
router.patch('/documents/:id/review', canOperate, validate(portalReviewDocumentSchema), controller.reviewDocument);
router.get('/documents/:id/files/:fileId', canView, controller.downloadDocumentFile);
router.get('/documents/:id/receipt-pdf', canView, controller.downloadDocumentReceipt);

// Configuración, Diseño/Marca y Logs SMTP
const uploadBrandingLogoMulter = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BRANDING_LOGO_BYTES, files: 1 },
});

router.get('/config', canView, controller.getConfig);
router.put('/config', canAdmin, validate(portalUpdateConfigSchema), controller.updateConfig);
router.put('/branding', canAdmin, validate(portalUpdateBrandingSchema), controller.updateBranding);
router.post(
  '/branding/logo',
  canAdmin,
  (req, res, next) => {
    uploadBrandingLogoMulter.single('logo')(req, res, (err) => {
      if (err) {
        err.status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
        if (err.code === 'LIMIT_FILE_SIZE') err.message = 'El logo supera el máximo permitido de 2 MB.';
        return next(err);
      }
      return next();
    });
  },
  controller.uploadBrandingLogo
);
router.get('/branding/logo', canView, controller.getBrandingLogo);
router.delete('/branding/logo', canAdmin, controller.deleteBrandingLogo);
router.post('/branding/reset', canAdmin, validate(portalResetBrandingSchema), controller.resetBranding);
router.post('/config/test-email', canAdmin, mailActionLimiter, validate(portalTestEmailSchema), controller.testEmail);
router.get('/email-logs', canView, controller.listEmailLogs);

export default router;
