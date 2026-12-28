import * as authService from './auth.service.js';
import env from '../../config/env.js';
import {
  REFRESH_COOKIE_NAME,
  parseCookies,
  parseDurationMs,
  setRefreshTokenCookie,
  clearRefreshTokenCookie,
} from '../../utils/cookies.js';

function getRefreshCookieMaxAgeMs() {
  return parseDurationMs(env.JWT_REFRESH_EXPIRES_IN, 7 * 24 * 60 * 60 * 1000);
}

export async function registrationStatus(_req, res) {
  return res.status(200).json({
    data: {
      publicRegistrationEnabled: Boolean(env.ALLOW_PUBLIC_REGISTRATION),
    },
  });
}

export async function register(req, res) {
  const result = await authService.register(req.body);
  const { refreshToken, ...publicData } = result;
  setRefreshTokenCookie(res, refreshToken, getRefreshCookieMaxAgeMs());
  return res.status(201).json({
    data: publicData,
    message: 'Cuenta creada con éxito',
  });
}

export async function login(req, res) {
  const ipAddress = req.ip || req.socket.remoteAddress;
  const userAgent = req.headers['user-agent'];

  const result = await authService.login({
    ...req.body,
    ipAddress,
    userAgent,
  });

  const { refreshToken, ...publicData } = result;
  setRefreshTokenCookie(res, refreshToken, getRefreshCookieMaxAgeMs());

  return res.status(200).json({
    data: publicData,
    message: 'Autenticación exitosa',
  });
}

export async function refresh(req, res) {
  const cookies = parseCookies(req.headers.cookie);
  const refreshTokenString = cookies[REFRESH_COOKIE_NAME] || req.body?.refreshToken;

  if (!refreshTokenString) {
    return res.status(401).json({
      error: {
        message: 'Refresh token no proporcionado',
        status: 401,
      },
    });
  }

  try {
    const result = await authService.refreshAccessToken({ refreshTokenString });
    const { refreshToken, ...publicData } = result;
    setRefreshTokenCookie(res, refreshToken, getRefreshCookieMaxAgeMs());

    return res.status(200).json({
      data: publicData,
      message: 'Token renovado con éxito',
    });
  } catch (err) {
    if (err.status === 401 || err.status === 403) {
      clearRefreshTokenCookie(res);
    }
    throw err;
  }
}

export async function logout(req, res) {
  const cookies = parseCookies(req.headers.cookie);
  const refreshTokenString = cookies[REFRESH_COOKIE_NAME] || req.body?.refreshToken;

  await authService.logout({ refreshTokenString });
  clearRefreshTokenCookie(res);

  return res.status(200).json({
    message: 'Sesión cerrada correctamente',
  });
}

export async function me(req, res) {
  return res.status(200).json({
    data: {
      user: req.user,
    },
  });
}
