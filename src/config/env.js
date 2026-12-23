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
  TRUST_PROXY: z.string().trim().optional().default('false'),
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
  PORTAL_STORAGE_DIR: z.string().trim().optional().default('./storage/portal'),
  DEMO_REQUEST_EMAIL: z
    .string()
    .trim()
    .email()
    .optional()
    .default('demo@nominaactiva.com.ar'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Error en las variables de entorno:');
  console.error(JSON.stringify(parsed.error.format(), null, 2));
  process.exit(1);
}

const env = parsed.data;

export default env;
