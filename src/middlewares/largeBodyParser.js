import express from 'express';

/**
 * Parsers JSON con límites acotados (Opción 3A Sprint 1):
 * - 10mb para importaciones masivas CSV/Excel, XML SiRADIG y lotes de novedades
 * - 15mb para adjuntos Base64 del módulo Disciplinario
 * Siempre deben montarse DESPUÉS de `authenticate`, `resolveTenant` y control RBAC.
 */
export const importJsonParser = express.json({ limit: '10mb' });
export const disciplinaryJsonParser = express.json({ limit: '15mb' });
export const largeJsonParser = importJsonParser;
