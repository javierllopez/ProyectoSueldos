const DAY_MS = 24 * 60 * 60 * 1000;
const RETENTION_MS = 30 * DAY_MS;
const MIN_PRUNE_INTERVAL_MS = 60 * 1000;
const PRUNE_PROBABILITY = 0.02;

let lastPruneRunAt = 0;

/**
 * Elimina tokens vencidos o revocados/usados hace más de 30 días en MASTER DB.
 * Seguro de invocar periódicamente o desde tests QA.
 */
export async function pruneExpiredAuthTokens(prismaMaster, { now = new Date() } = {}) {
  const cutoff = new Date(now.getTime() - RETENTION_MS);

  const [refreshTokens, portalRefreshTokens, portalActionTokens] = await Promise.all([
    prismaMaster.refreshToken.deleteMany({
      where: {
        OR: [{ expiresAt: { lt: now } }, { revokedAt: { lt: cutoff } }],
      },
    }),
    prismaMaster.employeePortalRefreshToken.deleteMany({
      where: {
        OR: [{ expiresAt: { lt: now } }, { revokedAt: { lt: cutoff } }],
      },
    }),
    prismaMaster.employeePortalToken.deleteMany({
      where: {
        OR: [{ expiresAt: { lt: now } }, { usedAt: { lt: cutoff } }],
      },
    }),
  ]);

  return {
    refreshTokens: refreshTokens?.count ?? 0,
    portalRefreshTokens: portalRefreshTokens?.count ?? 0,
    portalActionTokens: portalActionTokens?.count ?? 0,
  };
}

/**
 * Disparo probabilístico y throttled (máximo 1 vez/minuto por instancia) en segundo plano.
 */
export function maybePruneAuthTokens(prismaMaster) {
  const nowMs = Date.now();
  if (nowMs - lastPruneRunAt < MIN_PRUNE_INTERVAL_MS) return;
  if (Math.random() > PRUNE_PROBABILITY) return;
  lastPruneRunAt = nowMs;
  pruneExpiredAuthTokens(prismaMaster, { now: new Date(nowMs) }).catch((err) => {
    console.warn('No se pudo podar tokens expirados:', err?.message || err);
  });
}
