import env from '../config/env.js';

// Firebase Hosting solo reenvía la cookie `__session` hacia Cloud Run.
// El aislamiento Backoffice vs Portal se mantiene mediante paths disjuntos (/api/v1/auth vs /api/v1/portal/auth).
export const REFRESH_COOKIE_NAME = '__session';
export const PORTAL_REFRESH_COOKIE_NAME = '__session';

/**
 * Parsea el header Cookie en un diccionario clave-valor sin dependencias externas.
 * @param {string|undefined} cookieHeader
 * @returns {Record<string, string>}
 */
export function parseCookies(cookieHeader) {
  const result = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return result;

  const pairs = cookieHeader.split(';');
  for (const part of pairs) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

/**
 * Convierte una expresión de duración ('7d', '12h', '30m', '60s' o ms numéricos) a milisegundos.
 */
export function parseDurationMs(expr, fallbackMs = 7 * 24 * 60 * 60 * 1000) {
  if (typeof expr === 'number' && Number.isFinite(expr) && expr > 0) return expr;
  const str = String(expr || '').trim();
  const match = str.match(/^(\d+)\s*(d|h|m|s|ms)?$/i);
  if (!match) return fallbackMs;
  const val = Number(match[1]);
  const unit = (match[2] || 's').toLowerCase();
  const multipliers = {
    ms: 1,
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return val * (multipliers[unit] || 1000);
}

/**
 * Establece la cookie HttpOnly de Refresh Token en la respuesta HTTP.
 */
export function setRefreshTokenCookie(res, rawToken, maxAgeMs) {
  res.cookie(REFRESH_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api/v1/auth',
    maxAge: maxAgeMs,
  });
}

/**
 * Limpia la cookie HttpOnly de Refresh Token en logout o revocación.
 */
export function clearRefreshTokenCookie(res) {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api/v1/auth',
  });
}

/**
 * Establece la cookie HttpOnly dedicada del Portal del Personal (aislada del backoffice).
 */
export function setPortalRefreshTokenCookie(res, rawToken, maxAgeMs) {
  res.cookie(PORTAL_REFRESH_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api/v1/portal/auth',
    maxAge: maxAgeMs,
  });
}

/**
 * Limpia la cookie HttpOnly dedicada del Portal del Personal.
 */
export function clearPortalRefreshTokenCookie(res) {
  res.clearCookie(PORTAL_REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api/v1/portal/auth',
  });
}
