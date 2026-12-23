import { z } from 'zod';

export const demoRequestSchema = z.object({
  fullName: z
    .string({ error: 'Ingresá tu nombre y apellido.' })
    .trim()
    .min(2, { error: 'Ingresá tu nombre y apellido.' })
    .max(120, { error: 'El nombre no puede superar los 120 caracteres.' }),
  email: z
    .string({ error: 'Ingresá tu email laboral.' })
    .trim()
    .email({ error: 'Ingresá una dirección de email válida.' })
    .max(180, { error: 'El email no puede superar los 180 caracteres.' }),
  organization: z
    .string({ error: 'Indicá el nombre de tu empresa o estudio.' })
    .trim()
    .min(2, { error: 'Indicá el nombre de tu empresa o estudio.' })
    .max(150, { error: 'El nombre de la organización no puede superar los 150 caracteres.' }),
  profile: z.enum(['PYME_RRHH', 'ESTUDIO_CONTABLE'], {
    error: 'Seleccioná si representás a una PyME / RR. HH. o a un estudio contable.',
  }),
  phone: z
    .string()
    .trim()
    .max(40, { error: 'El teléfono no puede superar los 40 caracteres.' })
    .optional()
    .default(''),
  message: z
    .string()
    .trim()
    .max(600, { error: 'El mensaje no puede superar los 600 caracteres.' })
    .optional()
    .default(''),
  // Campo honeypot anti-bot: debe permanecer vacío en usuarios reales.
  website: z.string().max(200).optional().default(''),
});
