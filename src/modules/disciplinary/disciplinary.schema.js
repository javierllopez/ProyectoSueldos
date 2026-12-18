import { z } from 'zod';

const ALLOWED_ATTACHMENT_MIMES = new Set([
  'application/pdf',
  'text/plain',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

const isoDateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha inválido (debe ser YYYY-MM-DD)')
  .refine((val) => {
    const d = new Date(`${val}T00:00:00.000Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === val;
  }, 'La fecha calendario ingresada no es válida');

const attachmentItemSchema = z.object({
  id: z.string().optional(),
  fileName: z.string().max(255).optional(),
  name: z.string().max(255).optional(),
  mimeType: z
    .string()
    .min(1, 'El tipo MIME es obligatorio')
    .max(120)
    .refine((m) => ALLOWED_ATTACHMENT_MIMES.has(m.toLowerCase()), 'Tipo de archivo adjunto no permitido'),
  sizeBytes: z.coerce.number().int().nonnegative().max(10 * 1024 * 1024).optional(),
  size: z.coerce.number().int().nonnegative().max(10 * 1024 * 1024).optional(),
  dataUrl: z.string().min(1, 'El contenido del archivo es obligatorio').max(14 * 1024 * 1024, 'Adjunto excede 10 MB'),
  uploadedAt: z.string().optional(),
});

export const incidentTypeSchema = z.object({
  code: z.string().trim().max(50).optional().nullable(),
  name: z.string().trim().min(2, 'La denominación del tipo de incidente es obligatoria').max(190),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional().default('MEDIUM'),
  description: z.string().trim().max(2000).optional().nullable(),
  isActive: z.boolean().optional().default(true),
});

export const updateIncidentTypeSchema = incidentTypeSchema.partial();

export const sanctionTypeSchema = z.object({
  code: z.string().trim().max(50).optional().nullable(),
  name: z.string().trim().min(2, 'La denominación del tipo de sanción es obligatoria').max(190),
  requiresSuspensionDays: z.boolean().optional().default(false),
  description: z.string().trim().max(2000).optional().nullable(),
  isActive: z.boolean().optional().default(true),
});

export const updateSanctionTypeSchema = sanctionTypeSchema.partial();

export const employeeIncidentSchema = z.object({
  employeeId: z.string().uuid('Debe seleccionar un colaborador válido'),
  incidentTypeId: z.string().uuid('Debe seleccionar un tipo de incidente válido'),
  incidentDate: isoDateStringSchema,
  observations: z.string().trim().max(5000).optional().nullable(),
  attachments: z.array(attachmentItemSchema).max(10, 'Máximo 10 adjuntos por registro').optional().default([]),
});

export const updateEmployeeIncidentSchema = employeeIncidentSchema.partial();

export const employeeSanctionSchema = z.object({
  employeeId: z.string().uuid('Debe seleccionar un colaborador válido'),
  sanctionTypeId: z.string().uuid('Debe seleccionar un tipo de sanción válido'),
  sanctionDate: isoDateStringSchema,
  suspensionDays: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
    z.number().int().min(0).max(365).nullable().optional()
  ),
  observations: z.string().trim().max(5000).optional().nullable(),
  incidentIds: z.array(z.string().uuid()).optional().default([]),
  attachments: z.array(attachmentItemSchema).max(10, 'Máximo 10 adjuntos por registro').optional().default([]),
});

export const updateEmployeeSanctionSchema = employeeSanctionSchema.partial();

export const disciplinaryReportParamsSchema = z
  .object({
    reportType: z.enum([
      'INCIDENTS_DETAIL',
      'INCIDENTS_STATS',
      'SANCTIONS_DETAIL',
      'SANCTIONS_STATS',
    ]),
    dateFrom: isoDateStringSchema,
    dateTo: isoDateStringSchema,
    employeeId: z.string().optional().nullable(),
    typeId: z.string().optional().nullable(),
  })
  .refine((d) => d.dateFrom <= d.dateTo, {
    message: 'La fecha desde no puede ser posterior a la fecha hasta',
    path: ['dateTo'],
  })
  .refine(
    (d) => {
      const diffDays = (new Date(`${d.dateTo}T00:00:00Z`) - new Date(`${d.dateFrom}T00:00:00Z`)) / 86400000;
      return diffDays <= 1827;
    },
    {
      message: 'El rango máximo para informes disciplinarios es de 5 años',
      path: ['dateTo'],
    }
  );
