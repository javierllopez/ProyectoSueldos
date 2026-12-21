import * as portalAuthService from './portalAuth.service.js';
import {
  PORTAL_REFRESH_COOKIE_NAME,
  clearPortalRefreshTokenCookie,
  parseCookies,
  setPortalRefreshTokenCookie,
} from '../../utils/cookies.js';

export async function login(req, res) {
  const { identifier, password, portalAccountId } = req.body;
  const result = await portalAuthService.portalLogin({
    identifier,
    password,
    portalAccountId,
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
  });

  if (result.requiresCompanySelection) {
    return res.status(200).json({ data: result });
  }

  const { refreshToken, refreshMaxAgeMs, ...publicData } = result;
  setPortalRefreshTokenCookie(res, refreshToken, refreshMaxAgeMs);
  return res.status(200).json({ data: publicData, message: 'Sesión iniciada correctamente' });
}

export async function refresh(req, res) {
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[PORTAL_REFRESH_COOKIE_NAME];
  const result = await portalAuthService.portalRefreshSession(rawToken, {
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
  });

  const { refreshToken, refreshMaxAgeMs, ...publicData } = result;
  setPortalRefreshTokenCookie(res, refreshToken, refreshMaxAgeMs);
  return res.status(200).json({ data: publicData });
}

export async function logout(req, res) {
  const cookies = parseCookies(req.headers.cookie);
  await portalAuthService.portalLogout(cookies[PORTAL_REFRESH_COOKIE_NAME]);
  clearPortalRefreshTokenCookie(res);
  return res.status(200).json({ message: 'Sesión cerrada correctamente' });
}

export async function validateToken(req, res) {
  const { token, purpose } = req.query;
  const result = await portalAuthService.validatePortalActionToken(token, purpose || null);
  return res.status(result.valid ? 200 : 400).json({ data: result });
}

export async function activate(req, res) {
  const { token, password } = req.body;
  const result = await portalAuthService.activatePortalAccount(token, password, {
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
  });
  const { refreshToken, refreshMaxAgeMs, ...publicData } = result;
  setPortalRefreshTokenCookie(res, refreshToken, refreshMaxAgeMs);
  return res.status(200).json({
    data: publicData,
    message: 'Cuenta activada correctamente. ¡Bienvenido/a al Portal del Personal!',
  });
}

export async function forgotPassword(req, res) {
  const result = await portalAuthService.requestPortalPasswordReset(req.body.identifier, req);
  return res.status(200).json({ message: result.message });
}

export async function resetPassword(req, res) {
  const result = await portalAuthService.resetPortalPassword(req.body.token, req.body.password, {
    ipAddress: req.ip,
  });
  return res.status(200).json({ message: result.message });
}

export async function getPublicBranding(req, res) {
  const data = await portalAuthService.getPublicPortalBranding(req.query.c);
  res.setHeader('Cache-Control', 'public, max-age=120');
  return res.status(200).json({ data });
}

export async function getPublicBrandingLogo(req, res) {
  const file = await portalAuthService.getPublicPortalBrandingLogo(req.query.c);
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=300');
  return res.status(200).send(file.buffer);
}
