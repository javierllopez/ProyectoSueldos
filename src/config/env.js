import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL es obligatoria'),
  TENANT_DB_USER: z.string().default('root'),
  TENANT_DB_PASSWORD: z.string().default(''),
  TENANT_DB_HOST: z.string().trim().optional().default(''),
  TENANT_DB_PORT: z.coerce.number().int().positive().optional(),
  TENANT_POOL_MAX_CLIENTS: z.coerce.number().int().min(1).max(100).optional(),
  TENANT_DB_CONNECTION_LIMIT: z.coerce.number().int().min(1).max(20).optional(),
  TRUST_PROXY: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v === undefined || v === '' ? undefined : v.toLowerCase()))
    .refine(
      (v) =>
        v === undefined ||
        ['true', 'false', 'loopback', 'linklocal', 'uniquelocal'].includes(v) ||
        (/^\d+$/.test(v) && Number(v) >= 0 && Number(v) <= 10),
      { message: 'TRUST_PROXY debe ser boolean, entero 0-10 o loopback/linklocal/uniquelocal' }
    ),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET debe tener al menos 32 caracteres'),
  JWT_EXPIRES_IN: z.string().default('8h'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  CORS_ORIGIN: z.string().default('*'),
  MANUAL_BASE_URL: z.string().trim().optional().default(''),
  // Correo electrónico SMTP y Portal del Personal
  SMTP_HOST: z.string().trim().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z
    .preprocess((v) => v === true || v === 'true' || v === '1', z.boolean())
    .default(false),
  SMTP_USER: z.string().trim().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM: z
    .string()
    .trim()
    .optional()
    .default('Nómina Activa <no-reply@nominaactiva.local>'),
  APP_PUBLIC_URL: z.string().trim().optional().default(''),
  ALLOW_PUBLIC_REGISTRATION: z
    .preprocess((v) => {
      if (v === undefined || v === null || String(v).trim() === '') return undefined;
      const normalized = String(v).trim().toLowerCase();
      return normalized === 'true' || normalized === '1';
    }, z.boolean().optional()),
  PORTAL_STORAGE_DIR: z.string().trim().optional().default('./storage/portal'),
  DEMO_REQUEST_EMAIL: z
    .string()
    .trim()
    .email()
    .optional()
    .default('demo@nominaactiva.com.ar'),
}).superRefine((data, ctx) => {
  if (data.NODE_ENV === 'production') {
    if (!data.APP_PUBLIC_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['APP_PUBLIC_URL'],
        message: 'APP_PUBLIC_URL es obligatoria en NODE_ENV=production para evitar host header injection.',
      });
    } else {
      try {
        const u = new URL(data.APP_PUBLIC_URL);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') {
          throw new Error('Protocolo inválido');
        }
      } catch {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['APP_PUBLIC_URL'],
          message: 'APP_PUBLIC_URL debe ser una URL http(s) válida en producción.',
        });
      }
    }
  }
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Error en las variables de entorno:');
  console.error(JSON.stringify(parsed.error.format(), null, 2));
  process.exit(1);
}

const env = {
  ...parsed.data,
  TENANT_POOL_MAX_CLIENTS:
    parsed.data.TENANT_POOL_MAX_CLIENTS ?? (parsed.data.NODE_ENV === 'production' ? 8 : 10),
  TENANT_DB_CONNECTION_LIMIT:
    parsed.data.TENANT_DB_CONNECTION_LIMIT ?? (parsed.data.NODE_ENV === 'production' ? 3 : 5),
  ALLOW_PUBLIC_REGISTRATION:
    parsed.data.ALLOW_PUBLIC_REGISTRATION !== undefined
      ? parsed.data.ALLOW_PUBLIC_REGISTRATION
      : parsed.data.NODE_ENV !== 'production',
};

export default env;
