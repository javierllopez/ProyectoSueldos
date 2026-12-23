import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { validate } from '../../middlewares/validate.js';
import { demoRequestSchema } from './demoRequest.validation.js';
import { createDemoRequest } from './demoRequest.controller.js';

const router = Router();

const demoRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      message: 'Recibimos demasiadas solicitudes seguidas. Esperá unos minutos o escribinos a demo@nominaactiva.com.ar.',
      status: 429,
    },
  },
});

router.post('/', demoRequestLimiter, validate(demoRequestSchema), createDemoRequest);

export default router;
