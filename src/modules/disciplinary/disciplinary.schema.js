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

function validateAttachmentMagicBytes(mimeType, dataUrl) {
  const cleanMime = String(mimeType || '').trim().toLowerCase();
  const prefixRe = new RegExp(`^data:${cleanMime.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')};base64,([A-Za-z0-9+/=\\s]+)$`, 'i');
  const m = prefixRe.exec(String(dataUrl || ''));
  if (!m) {
    return { ok: false, message: `El contenido del adjunto no coincide con el tipo declarado (${cleanMime}).` };
  }
  const b64 = m[1].replace(/\s+/g, '');
  if (!b64) {
    return { ok: false, message: 'El contenido base64 del adjunto está vacío.' };
  }
  // Decodificar solo la cabecera (primeros ~2048 chars b64 => ~1536 bytes) para validar magic bytes sin overhead RAM
  const head = Buffer.from(b64.slice(0, 2048), 'base64');
  if (head.length < 4) {
    return { ok: false, message: 'El archivo adjunto es demasiado pequeño o está corrupto.' };
  }
  switch (cleanMime) {
    case 'application/pdf':
      return head.slice(0, 5).toString('ascii') === '%PDF-'
        ? { ok: true }
        : { ok: false, message: 'El archivo no posee firma PDF válida (%PDF-).' };
    case 'image/png':
      return head.length >= 8 && head.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
        ? { ok: true }
        : { ok: false, message: 'El archivo no posee firma PNG válida.' };
    case 'image/jpeg':
      return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff
        ? { ok: true }
        : { ok: false, message: 'El archivo no posee firma JPEG válida.' };
    case 'image/webp':
      return head.length >= 12 && head.slice(0, 4).toString('ascii') === 'RIFF' && head.slice(8, 12).toString('ascii') === 'WEBP'
        ? { ok: true }
        : { ok: false, message: 'El archivo no posee firma WebP válida.' };
    case 'image/gif': {
      const sig = head.slice(0, 6).toString('ascii');
      return sig === 'GIF87a' || sig === 'GIF89a'
        ? { ok: true }
        : { ok: false, message: 'El archivo no posee firma GIF válida.' };
    }
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    case 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':
      return head.slice(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))
        ? { ok: true }
        : { ok: false, message: 'El archivo Office (.docx/.xlsx) no posee firma ZIP/OOXML válida.' };
    case 'application/msword':
    case 'application/vnd.ms-excel':
      return head.length >= 8 && head.slice(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))
        ? { ok: true }
        : { ok: false, message: 'El archivo Office (.doc/.xls) no posee firma OLE2 válida.' };
    case 'text/plain': {
      if (head.includes(0x00)) {
        return { ok: false, message: 'El archivo de texto contiene datos binarios no permitidos.' };
      }
      const preview = head.toString('utf8').toLowerCase();
      if (/<\s*(script|iframe|object|embed|svg|!doctype\s+html|html)\b/.test(preview)) {
        return { ok: false, message: 'El archivo de texto contiene etiquetas HTML/script no permitidas.' };
      }
      return { ok: true };
    }
    default:
      return { ok: false, message: 'Tipo MIME de adjunto no soportado.' };
  }
}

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
}).superRefine((att, ctx) => {
  const check = validateAttachmentMagicBytes(att.mimeType, att.dataUrl);
  if (!check.ok) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['dataUrl'],
      message: check.message,
    });
  }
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
