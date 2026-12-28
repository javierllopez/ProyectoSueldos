import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import routes from './routes/index.js';
import manualRoutes from './routes/manual.routes.js';
import errorHandler from './middlewares/errorHandler.js';
import env from './config/env.js';

import path from 'path';

const app = express();

// Trust proxy normalizado para rate limiting y req.ip detrás de reverse proxy / Cloud Run
const rawTrustProxy = env.TRUST_PROXY ?? (env.NODE_ENV === 'production' ? '1' : 'false');
if (rawTrustProxy === 'true') {
  app.set('trust proxy', 1);
} else if (rawTrustProxy !== 'false' && rawTrustProxy !== '0') {
  app.set('trust proxy', /^\d+$/.test(rawTrustProxy) ? Number(rawTrustProxy) : rawTrustProxy);
}

// Seguridad con Helmet (permitiendo assets locales, estilos del tema y bloqueando orígenes externos de scripts/objetos)
// Nota: HSTS, COOP, Origin-Agent-Cluster y upgrade-insecure-requests se emiten solo bajo HTTPS en producción
// para no romper el acceso por HTTP plano en red local / desarrollo (ERR_SSL_PROTOCOL_ERROR en CSS/JS).
const cspBaseDirectives = {
  defaultSrc: ["'self'"],
  scriptSrc: ["'self'"],
  styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
  imgSrc: ["'self'", 'data:', 'blob:'],
  fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
  connectSrc: ["'self'"],
  frameSrc: [
    "'self'",
    'blob:',
    'data:',
    'https://maps.google.com',
    'https://www.google.com',
    'https://maps.google.com.ar',
    'https://www.google.com.ar',
  ],
  objectSrc: ["'none'"],
  baseUri: ["'self'"],
  frameAncestors: ["'self'"],
};

const helmetHttpMiddleware = helmet({
  hsts: false,
  crossOriginOpenerPolicy: false,
  originAgentCluster: false,
  contentSecurityPolicy: {
    directives: {
      ...cspBaseDirectives,
      upgradeInsecureRequests: null,
    },
  },
});

const helmetHttpsMiddleware = helmet({
  contentSecurityPolicy: {
    directives: {
      ...cspBaseDirectives,
      upgradeInsecureRequests: [],
    },
  },
});

app.use((req, res, next) => {
  const useHttpsHeaders = env.NODE_ENV === 'production' && req.secure;
  return (useHttpsHeaders ? helmetHttpsMiddleware : helmetHttpMiddleware)(req, res, next);
});

// CORS explícito (prohibido reflejar cualquier Origin con credentials: true)
const rawCors = String(env.CORS_ORIGIN || '').trim();
let corsOriginOption;
if (!rawCors || rawCors === '*') {
  if (env.NODE_ENV === 'production') {
    corsOriginOption = false; // Solo same-origin en producción si no se declaran orígenes explícitos
  } else {
    const devOrigins = new Set([`http://localhost:${env.PORT}`, `http://127.0.0.1:${env.PORT}`]);
    corsOriginOption = (origin, callback) => {
      if (!origin || devOrigins.has(origin)) return callback(null, true);
      return callback(null, false);
    };
  }
} else {
  const allowedOrigins = rawCors.split(',').map((s) => s.trim()).filter(Boolean);
  corsOriginOption = allowedOrigins;
}

app.use(
  cors({
    origin: corsOriginOption,
    credentials: true,
  })
);

// Evitar caché en CDN/Firebase Hosting para respuestas de API
app.use('/api/v1', (req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate');
  next();
});

// Rate limiter global para /api/v1 (ejecutado ANTES de parsear el body para mitigar DoS)
const apiGlobalLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 600,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === '/health',
  message: {
    error: {
      message: 'Demasiadas solicitudes a la API. Por favor, reintentá en unos segundos.',
      status: 429,
    },
  },
});
app.use('/api/v1', apiGlobalLimiter);

// Límites diferenciados de body:
// - 64KB en auth y portal/auth
// - 2MB global por defecto (incluye solicitudes sin JWT hacia cualquier ruta)
// - 50MB diferido exclusivamente a routers autenticados/autorizados (largeJsonParser)
const authJsonParser = express.json({ limit: '64kb' });
const authUrlencodedParser = express.urlencoded({ extended: true, limit: '64kb' });
app.use(['/api/v1/auth', '/api/v1/portal/auth'], authJsonParser, authUrlencodedParser);

const LARGE_JSON_PATH_PATTERNS = [
  /^\/api\/v1\/employees\/import\/?$/i,
  /^\/api\/v1\/employees\/by-concept\/[^/]+\/batch-import-novelties\/?$/i,
  /^\/api\/v1\/departments\/import\/?$/i,
  /^\/api\/v1\/job-positions\/import\/?$/i,
  /^\/api\/v1\/income-tax\/siradig\/(preview|import)\/?$/i,
  /^\/api\/v1\/disciplinary\/(incidents|sanctions)(\/[^/]+)?\/?$/i,
  /^\/api\/v1\/payroll\/periods\/[^/]+\/novelties\/batch\/?$/i,
];

const defaultJsonParser = express.json({ limit: '2mb' });
const defaultUrlencodedParser = express.urlencoded({ extended: true, limit: '2mb' });

const shouldDeferLargeParser = (req) => {
  const hasBearer =
    typeof req.headers.authorization === 'string' && req.headers.authorization.startsWith('Bearer ');
  if (!hasBearer) return false;
  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  if (!contentType.includes('json')) return false;
  return LARGE_JSON_PATH_PATTERNS.some((re) => re.test(req.path));
};

app.use((req, res, next) => (shouldDeferLargeParser(req) ? next() : defaultJsonParser(req, res, next)));
app.use(defaultUrlencodedParser);

// Servir archivos estáticos del frontend y dependencias de Tabler y utilidades
app.use(express.static('public'));
app.use('/vendor/tabler', express.static(path.join(import.meta.dirname, '../node_modules/@tabler/core/dist')));
app.use('/vendor/tabler-icons', express.static(path.join(import.meta.dirname, '../node_modules/@tabler/icons-webfont/dist')));
app.use('/vendor/xlsx', express.static(path.join(import.meta.dirname, '../node_modules/xlsx/dist')));
app.use('/vendor/quill', express.static(path.join(import.meta.dirname, '../node_modules/quill/dist')));

// Montaje de rutas con prefijo versionado
app.use('/api/v1', routes);

// Manual de Usuario (VitePress compilado same-origin)
app.use('/manual', manualRoutes);

// Manejo de 404 para rutas inexistentes
app.use((req, res) => {
  res.status(404).json({
    error: {
      message: `Ruta no encontrada: ${req.method} ${req.originalUrl}`,
      status: 404,
    },
  });
});

// Middleware centralizado de errores (Express 5)
app.use(errorHandler);

export default app;
