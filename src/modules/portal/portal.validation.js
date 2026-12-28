import { z } from 'zod';

const strongPasswordSchema = z
  .string({ required_error: 'La contraseña es obligatoria' })
  .min(8, 'La contraseña debe tener al menos 8 caracteres')
  .max(128, 'La contraseña no puede superar los 128 caracteres')
  .regex(/[a-z]/, 'La contraseña debe incluir al menos una letra minúscula')
  .regex(/[A-Z]/, 'La contraseña debe incluir al menos una letra mayúscula')
  .regex(/\d/, 'La contraseña debe incluir al menos un número');

export const portalLoginSchema = {
  body: z.object({
    identifier: z.string({ required_error: 'Ingresá tu email o CUIL' }).trim().min(3, 'Ingresá tu email o CUIL').max(191),
    password: z.string({ required_error: 'Ingresá tu contraseña' }).min(1, 'Ingresá tu contraseña').max(128),
    portalAccountId: z.string().uuid().optional(),
  }),
};

export const portalValidateTokenSchema = {
  query: z.object({
    token: z.string().trim().min(16, 'Token inválido').max(256),
    purpose: z.enum(['ONBOARDING', 'PASSWORD_RESET']).optional(),
  }),
};

export const portalActivateSchema = {
  body: z.object({
    token: z.string().trim().min(16, 'Token inválido').max(256),
    password: strongPasswordSchema,
  }),
};

export const portalForgotPasswordSchema = {
  body: z.object({
    identifier: z.string({ required_error: 'Ingresá tu email o CUIL' }).trim().min(3, 'Ingresá tu email o CUIL').max(191),
  }),
};

export const portalResetPasswordSchema = {
  body: z.object({
    token: z.string().trim().min(16, 'Token inválido').max(256),
    password: strongPasswordSchema,
  }),
};

export const portalSwitchCompanySchema = {
  body: z.object({
    portalAccountId: z.string().uuid('Cuenta de empresa inválida'),
  }),
};

export const portalChangePasswordSchema = {
  body: z.object({
    currentPassword: z.string().min(1, 'Ingresá tu contraseña actual').max(128),
    newPassword: strongPasswordSchema,
  }),
};

export const portalSignPayslipSchema = {
  body: z
    .object({
      conformity: z.boolean({ required_error: 'Debe indicar si firma en conformidad o disconformidad' }),
      observation: z.string().trim().max(1000, 'La observación no puede superar 1000 caracteres').optional().default(''),
      password: z.string().min(1, 'Debés confirmar tu contraseña actual para firmar').max(128),
    })
    .superRefine((data, ctx) => {
      if (!data.conformity && (!data.observation || data.observation.trim().length < 5)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['observation'],
          message: 'Al firmar en disconformidad debés detallar el motivo (mínimo 5 caracteres).',
        });
      }
    }),
};

export const portalAccountStatusSchema = {
  body: z.object({
    status: z.enum(['ACTIVE', 'SUSPENDED', 'REVOKED']),
  }),
};

export const portalPublishPayslipsSchema = {
  body: z.object({
    payrollPeriodId: z.string().uuid('Liquidación inválida'),
    paySlipIds: z.array(z.string().uuid()).optional(),
    notifyByEmail: z.boolean().optional().default(true),
  }),
};

export const portalRemindPayslipsSchema = {
  body: z.object({
    payrollPeriodId: z.string().uuid('Liquidación inválida'),
  }),
};

const safeHttpUrlSchema = z
  .string()
  .trim()
  .max(500, 'La URL no puede superar 500 caracteres')
  .refine((val) => !val || /^https?:\/\//i.test(val), {
    message: 'El enlace debe comenzar con http:// o https://',
  });

export const portalCreateNotificationSchema = {
  body: z
    .object({
      title: z.string().trim().min(3, 'El título debe tener al menos 3 caracteres').max(200),
      contentMode: z.enum(['PLAIN_TEXT', 'RICH_TEXT', 'BANNER_IMAGE']).default('RICH_TEXT'),
      body: z.string().trim().max(5000).optional().default(''),
      bodyHtml: z.string().max(100000).optional().nullable(),
      bannerMediaId: z.string().uuid('Imagen banner inválida').optional().nullable().or(z.literal('')),
      bannerAltText: z.string().trim().max(300).optional().nullable().or(z.literal('')),
      ctaLabel: z.string().trim().max(80).optional().nullable().or(z.literal('')),
      ctaUrl: safeHttpUrlSchema.optional().nullable().or(z.literal('')),
      category: z.enum(['GENERAL', 'PAYROLL', 'LEGAL_SIRADIG', 'POLICY', 'PERSONAL']).default('GENERAL'),
      priority: z.enum(['INFO', 'IMPORTANT', 'URGENT']).default('INFO'),
      targetScope: z.enum(['ALL_ACTIVE', 'DEPARTMENT', 'JOB_POSITION', 'UNION', 'INDIVIDUAL']).default('ALL_ACTIVE'),
      targetRefIds: z.array(z.string().min(1)).max(500).optional().default([]),
      requiresAcknowledgement: z.boolean().optional().default(false),
      expiresAt: z
        .string()
        .trim()
        .nullable()
        .optional()
        .refine((val) => !val || !Number.isNaN(Date.parse(val)), {
          message: 'La fecha de vencimiento de la notificación no es válida.',
        }),
      notifyByEmail: z.boolean().optional().default(false),
    })
    .superRefine((data, ctx) => {
      if (data.contentMode === 'BANNER_IMAGE') {
        if (!data.bannerMediaId) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['bannerMediaId'],
            message: 'Subí una imagen banner (PNG, JPG o WebP) para este tipo de notificación.',
          });
        }
      } else if (data.contentMode === 'PLAIN_TEXT') {
        if (!data.body || data.body.trim().length < 5) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['body'],
            message: 'El contenido es obligatorio (mínimo 5 caracteres).',
          });
        }
      } else if (data.contentMode === 'RICH_TEXT') {
        const hasHtml = Boolean(data.bodyHtml && data.bodyHtml.trim().length > 0);
        const hasText = Boolean(data.body && data.body.trim().length >= 3);
        if (!hasHtml && !hasText) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['bodyHtml'],
            message: 'Redactá el comunicado o agregá al menos una imagen.',
          });
        }
      }
      if (data.ctaLabel && !data.ctaUrl) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['ctaUrl'],
          message: 'Si indicás un texto de botón, debés ingresar la URL de destino.',
        });
      }
    }),
};

const isoDateOpt = z
  .union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha inválido (AAAA-MM-DD)'), z.literal(''), z.null()])
  .optional()
  .transform((v) => (v && String(v).trim() ? String(v).trim() : null));

export const portalReviewDocumentSchema = {
  body: z
    .object({
      status: z.enum(['IN_REVIEW', 'APPROVED', 'OBSERVED', 'REJECTED']),
      reviewNotes: z.string().trim().max(1500).optional().default(''),
      issueDate: isoDateOpt,
      expirationDate: isoDateOpt,
      documentNumber: z.string().trim().max(100).optional().nullable().or(z.literal('')),
    })
    .superRefine((data, ctx) => {
      if ((data.status === 'REJECTED' || data.status === 'OBSERVED') && (!data.reviewNotes || data.reviewNotes.trim().length < 5)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['reviewNotes'],
          message: 'Al rechazar u observar un trámite debés indicar el motivo (mínimo 5 caracteres).',
        });
      }
      if (data.issueDate && data.expirationDate && data.expirationDate < data.issueDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['expirationDate'],
          message: 'La fecha de vencimiento no puede ser anterior a la fecha de emisión.',
        });
      }
    }),
};

export const portalUpdateConfigSchema = {
  body: z.object({
    autoInviteOnHire: z.boolean().optional(),
    autoPublishOnClose: z.boolean().optional(),
    postTerminationDays: z.coerce.number().int().min(0).max(3650).optional(),
    legalNoticeText: z.string().trim().max(2000).nullable().optional(),
    replyToEmail: z.string().trim().email('Email de respuesta inválido').nullable().optional().or(z.literal('')),
    portalWelcomeNote: z.string().trim().max(1000).nullable().optional(),
  }),
};

export const portalTestEmailSchema = {
  body: z.object({
    to: z.string().trim().email('Ingresá un correo destinatario válido'),
  }),
};

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export const portalUpdateBrandingSchema = {
  body: z.object({
    presetKey: z.enum(['copper_slate', 'corporate_blue', 'emerald_health', 'slate_noir', 'burgundy_classic', 'custom']),
    primaryColor: z.string().trim().regex(HEX_COLOR_REGEX, 'Color principal inválido (usar formato #RRGGBB)'),
    headerBgColor: z.string().trim().regex(HEX_COLOR_REGEX, 'Color de encabezado inválido (usar formato #RRGGBB)'),
    headerStyle: z.enum(['gradient', 'solid']),
    surfaceBgColor: z.string().trim().regex(HEX_COLOR_REGEX, 'Color de fondo inválido (usar formato #RRGGBB)'),
    fontPreset: z.enum(['modern_jakarta', 'geometric_dm', 'classic_serif', 'system_native']),
    borderRadius: z.enum(['sm', 'md', 'lg']),
    portalTitle: z.string().trim().min(2, 'Ingresá un título de al menos 2 caracteres').max(60, 'El título no puede superar 60 caracteres'),
    portalSubtitle: z.string().trim().max(120, 'El subtítulo no puede superar 120 caracteres').optional().default(''),
    showCompanyNameWithLogo: z.boolean().optional().default(true),
  }),
};

export const portalResetBrandingSchema = {
  body: z
    .object({
      removeLogo: z.boolean().optional().default(false),
    })
    .optional()
    .default({ removeLogo: false }),
};

export const PORTAL_DOC_TYPES = [
  'MEDICAL_CERTIFICATE',
  'FAMILY_CERTIFICATE',
  'ADDRESS_PROOF',
  'BANK_CBU',
  'SIRADIG_SUPPORT',
  'UNION_AFFILIATION',
  'JOB_REQUIRED_DOCUMENT',
  'OTHER',
];
