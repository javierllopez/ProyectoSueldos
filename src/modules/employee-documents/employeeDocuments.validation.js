import { z } from 'zod';

const isoDateOptional = z
  .union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha inválido (usar AAAA-MM-DD).'), z.literal(''), z.null()])
  .optional()
  .transform((v) => (v && String(v).trim() ? String(v).trim() : null));

export const createDocumentTypeSchema = {
  body: z.object({
    code: z.string().trim().max(30, 'El código no puede superar 30 caracteres.').optional().nullable().or(z.literal('')),
    name: z
      .string({ error: 'La denominación es obligatoria.' })
      .trim()
      .min(2, 'La denominación debe tener al menos 2 caracteres.')
      .max(150, 'La denominación no puede superar 150 caracteres.'),
    description: z.string().trim().max(2000, 'La descripción es demasiado larga.').optional().nullable().or(z.literal('')),
    isMandatory: z.boolean().optional().default(true),
    appliesToAllPositions: z.boolean().optional().default(false),
    requiresIssueDate: z.boolean().optional().default(true),
    hasExpiration: z.boolean().optional().default(false),
    requiresDigitalCopy: z.boolean().optional().default(false),
    isSensitiveHealthData: z.boolean().optional().default(false),
    applyToExistingPositions: z.boolean().optional().default(false),
  }),
};

export const updateDocumentTypeSchema = {
  params: z.object({
    id: z.string().uuid('ID de tipo de documentación inválido.'),
  }),
  body: z.object({
    code: z.string().trim().max(30).optional().nullable().or(z.literal('')),
    name: z.string().trim().min(2, 'La denominación debe tener al menos 2 caracteres.').max(150).optional(),
    description: z.string().trim().max(2000).optional().nullable().or(z.literal('')),
    isMandatory: z.boolean().optional(),
    appliesToAllPositions: z.boolean().optional(),
    requiresIssueDate: z.boolean().optional(),
    hasExpiration: z.boolean().optional(),
    requiresDigitalCopy: z.boolean().optional(),
    isSensitiveHealthData: z.boolean().optional(),
    applyToExistingPositions: z.boolean().optional().default(false),
  }),
};

export const documentTypeIdParamSchema = {
  params: z.object({
    id: z.string().uuid('ID de tipo de documentación inválido.'),
  }),
};

export const complianceReportQuerySchema = {
  query: z.object({
    documentTypeId: z.string().optional().default('ALL'),
    statusFilter: z
      .enum(['ACTION_REQUIRED', 'EXPIRED', 'MISSING', 'EXPIRED_OR_MISSING', 'EXPIRING_SOON', 'VALID', 'ALL'])
      .optional()
      .default('EXPIRED_OR_MISSING'),
    departmentId: z.string().optional().default('ALL'),
    jobPositionId: z.string().optional().default('ALL'),
    employeeStatus: z.enum(['ACTIVE', 'ON_LEAVE', 'INACTIVE', 'ALL']).optional().default('ACTIVE'),
    expiringDays: z.coerce.number().int().min(1).max(365).optional().default(30),
  }),
};

export const notifyDocumentsSchema = {
  body: z.object({
    employeeIds: z
      .array(z.string().uuid('ID de colaborador inválido.'))
      .min(1, 'Seleccioná al menos un colaborador.')
      .max(200, 'Máximo 200 colaboradores por lote.'),
    documentTypeId: z.string().optional().default('ALL'),
    expiringDays: z.coerce.number().int().min(1).max(365).optional().default(30),
    force: z.boolean().optional().default(false),
  }),
};

export const employeeDocMetadataSchema = z.object({
  documentTypeId: z.string({ error: 'Debe seleccionar el tipo de documentación.' }).uuid('Tipo de documentación inválido.'),
  issueDate: isoDateOptional,
  expirationDate: isoDateOptional,
  documentNumber: z.string().trim().max(100, 'El número no puede superar 100 caracteres.').optional().nullable().or(z.literal('')),
  notes: z.string().trim().max(1500, 'Las observaciones no pueden superar 1500 caracteres.').optional().nullable().or(z.literal('')),
});
