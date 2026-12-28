import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { authenticatePortal, requireWritablePortal } from '../../middlewares/portalAuth.middleware.js';
import { validate } from '../../middlewares/validate.js';
import { MAX_PORTAL_FILES_PER_SUBMISSION, MAX_PORTAL_FILE_SIZE_BYTES } from '../../services/portalStorage.service.js';
import * as controller from './portalMe.controller.js';
import {
  portalChangePasswordSchema,
  portalSignPayslipSchema,
  portalSwitchCompanySchema,
} from './portal.validation.js';

const router = Router();

const portalPasswordActionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      message: 'Demasiados intentos de verificación de contraseña. Esperá unos minutos antes de reintentar.',
      status: 429,
    },
  },
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PORTAL_FILE_SIZE_BYTES,
    files: MAX_PORTAL_FILES_PER_SUBMISSION,
  },
});

router.use(authenticatePortal);

router.get('/profile', controller.profile);
router.get('/branding/logo', controller.getBrandingLogo);
router.post('/switch-company', validate(portalSwitchCompanySchema), controller.switchCompany);
router.post('/change-password', requireWritablePortal, portalPasswordActionLimiter, validate(portalChangePasswordSchema), controller.changePassword);

router.get('/payslips', controller.listPayslips);
router.get('/payslips/:id', controller.getPayslip);
router.get('/payslips/:id/pdf', controller.downloadPayslipPdf);
router.post('/payslips/:id/sign', portalPasswordActionLimiter, validate(portalSignPayslipSchema), controller.signPayslip);

router.get('/notifications', controller.listNotifications);
router.get('/notifications/media/:mediaId', controller.getNotificationMedia);
router.post('/notifications/:id/read', controller.markRead);
router.post('/notifications/:id/ack', controller.ackNotification);

router.get('/documents', controller.listDocuments);
router.post(
  '/documents',
  requireWritablePortal,
  (req, res, next) => {
    upload.array('files', MAX_PORTAL_FILES_PER_SUBMISSION)(req, res, (err) => {
      if (err) {
        err.status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
        if (err.code === 'LIMIT_FILE_SIZE') err.message = 'Cada archivo debe pesar como máximo 10 MB.';
        if (err.code === 'LIMIT_FILE_COUNT') err.message = `Máximo ${MAX_PORTAL_FILES_PER_SUBMISSION} archivos por envío.`;
        return next(err);
      }
      return next();
    });
  },
  controller.createDocument
);
router.get('/documents/:id/receipt-pdf', controller.downloadDocumentReceipt);
router.get('/documents/:id/files/:fileId', controller.downloadDocumentFile);

// Documentación Requerida por Puesto de Trabajo (Autogestión + Alertas)
router.get('/required-documents', controller.listRequiredDocuments);
router.post(
  '/required-documents/:docTypeId/submit',
  requireWritablePortal,
  (req, res, next) => {
    upload.single('file')(req, res, (err) => {
      if (err) {
        err.status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
        if (err.code === 'LIMIT_FILE_SIZE') err.message = 'El archivo debe pesar como máximo 10 MB.';
        return next(err);
      }
      return next();
    });
  },
  controller.submitRequiredDocument
);

export default router;
