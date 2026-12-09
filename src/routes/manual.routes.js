import fs from 'fs';
import path from 'path';
import express from 'express';
import env from '../config/env.js';

const router = express.Router();
const manualDistDir = path.resolve(import.meta.dirname, '../../Docs/ManualUsuario/.vitepress/dist');

export function getManualStatus() {
  const indexFile = path.join(manualDistDir, 'index.html');
  return {
    exists: fs.existsSync(indexFile),
    distDir: manualDistDir,
    externalUrl: env.MANUAL_BASE_URL || '',
  };
}

// Encabezados transversales de privacidad/indexación y redirección externa opcional
router.use((req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');

  if (env.MANUAL_BASE_URL) {
    const base = env.MANUAL_BASE_URL.replace(/\/+$/, '');
    const suffix = req.url === '/' ? '/' : req.url;
    return res.redirect(302, `${base}${suffix}`);
  }
  return next();
});

// Enlace "Volver a la App" dentro de la navbar de VitePress
router.get('/volver-app', (req, res) => {
  return res.redirect(302, '/app.html');
});

// Garantizar barra final en /manual -> /manual/ para resolución relativa correcta en VitePress
router.use((req, res, next) => {
  if (/^\/manual(?:\?|$)/.test(req.originalUrl)) {
    const qIdx = req.originalUrl.indexOf('?');
    const query = qIdx >= 0 ? req.originalUrl.slice(qIdx) : '';
    return res.redirect(302, `/manual/${query}`);
  }
  return next();
});

// Verificar existencia de compilación estática
router.use((req, res, next) => {
  const { exists } = getManualStatus();
  if (!exists) {
    return res
      .status(503)
      .type('text/html; charset=utf-8')
      .send(`<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>Manual en mantenimiento</title></head>
        <body style="font-family:system-ui,sans-serif;max-width:620px;margin:60px auto;padding:20px;color:#1e293b;">
          <h2 style="color:#0f766e;">Manual de Usuario no compilado</h2>
          <p>La carpeta estática del manual aún no se generó en este entorno.</p>
          <p>Ejecutá <code>npm run docs:build</code> en la raíz del proyecto para compilar VitePress.</p>
          <p><a href="/app.html" style="color:#2563eb;">Volver a ProyectoSueldos</a></p>
        </body></html>`);
  }
  return next();
});

// Servir archivos compilados de VitePress exclusivamente desde .vitepress/dist
router.use(
  express.static(manualDistDir, {
    extensions: ['html'],
    index: 'index.html',
    dotfiles: 'deny',
    redirect: true,
    setHeaders: (res, filePath) => {
      if (filePath.includes(`${path.sep}assets${path.sep}`)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else if (filePath.endsWith('.html')) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    },
  })
);

// Fallback 404 propio del manual (HTML de VitePress en lugar de JSON API)
router.use((req, res) => {
  const notFoundPath = path.join(manualDistDir, '404.html');
  res.setHeader('Cache-Control', 'no-cache');
  if (fs.existsSync(notFoundPath)) {
    return res.status(404).sendFile('404.html', { root: manualDistDir });
  }
  return res.status(404).type('text/html; charset=utf-8').send('<h1>404 - Página no encontrada en el Manual</h1>');
});

export default router;
