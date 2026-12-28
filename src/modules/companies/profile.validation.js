import { z } from 'zod';
import { validateCbu } from '../../utils/argentinaValidators.js';

export const updateCompanyProfileSchema = z.object({
  legalName: z.string().trim().min(2, 'La razón social debe tener al menos 2 caracteres').optional(),
  tradeName: z.string().trim().optional().nullable(),
  taxCondition: z
    .enum(['RESPONSABLE_INSCRIPTO', 'MONOTRIBUTO', 'EXENTO'], {
      message: 'Condición de IVA inválida',
    })
    .optional(),
  grossIncomeNumber: z.string().trim().optional().nullable(),
  address: z.string().trim().optional().nullable(),
  city: z.string().trim().optional().nullable(),
  province: z.string().trim().optional().nullable(),
  postalCode: z.string().trim().optional().nullable(),
  phone: z.string().trim().optional().nullable(),
  email: z.preprocess(
    (v) => (v === '' ? null : v),
    z.string().trim().email('Formato de correo electrónico inválido').nullable().optional()
  ),
  activityStart: z.coerce.date().optional().nullable(),
  activityCode: z.string().trim().optional().nullable(),
  activityDescription: z.string().trim().optional().nullable(),
  artName: z.string().trim().optional().nullable(),
  bankName: z.string().trim().optional().nullable(),
  bankAccountNumber: z.string().trim().max(30, 'El número de cuenta no puede superar 30 caracteres').optional().nullable(),
  bankBranchCode: z.string().trim().max(15, 'El código de sucursal no puede superar 15 caracteres').optional().nullable(),
  bankAgreementCode: z.string().trim().max(30, 'El código de convenio no puede superar 30 caracteres').optional().nullable(),
  bankCbu: z
    .string()
    .trim()
    .optional()
    .or(z.literal(''))
    .nullable()
    .superRefine((val, ctx) => {
      if (!val) return;
      const digits = String(val).replace(/\D/g, '');
      if (!digits) return;
      const res = validateCbu(digits);
      if (!res.valid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: res.errorMessage || 'El CBU bancario no es válido según el algoritmo Módulo 10 del B.C.R.A.',
        });
      }
    })
    .transform((val) => {
      if (val === undefined) return undefined;
      const digits = String(val || '').replace(/\D/g, '');
      return digits || null;
    }),
});
