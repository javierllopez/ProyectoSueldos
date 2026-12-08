import { z } from 'zod';
import { isValidCuit } from '../../utils/argentinaValidators.js';

export { isValidCuit };

export const createCompanySchema = z.object({
  name: z.string().trim().min(2, 'La razón social debe tener al menos 2 caracteres'),
  tradeName: z.string().trim().optional().nullable(),
  cuit: z
    .string()
    .trim()
    .refine((val) => isValidCuit(val), {
      message: 'El CUIT ingresado no es válido según el algoritmo de AFIP/ARCA',
    }),
  activityCode: z.string().trim().optional().nullable(),
});

export const updateCompanySchema = z.object({
  name: z.string().trim().min(2, 'La razón social debe tener al menos 2 caracteres').optional(),
  tradeName: z.string().trim().optional().nullable(),
  activityCode: z.string().trim().optional().nullable(),
});

export const assignUserSchema = z.object({
  userId: z.string().min(1, 'El ID de usuario es obligatorio'),
  role: z.enum(['ADMIN', 'OPERATOR', 'VIEWER'], {
    message: 'El rol debe ser ADMIN, OPERATOR o VIEWER',
  }),
});
