const REDACTED_KEYS = new Set([
  'password',
  'passwordHash',
  'password_hash',
  'currentPassword',
  'newPassword',
  'token',
  'refreshToken',
  'accessToken',
  'secret',
]);

function sanitizeAuditDetails(details) {
  if (details === undefined || details === null) return null;
  if (typeof details === 'string') return details;
  try {
    const clean = (val) => {
      if (val === null || val === undefined) return val;
      if (Array.isArray(val)) return val.map(clean);
      if (typeof val === 'object') {
        const out = {};
        for (const [k, v] of Object.entries(val)) {
          if (REDACTED_KEYS.has(k)) {
            out[k] = '[REDACTED]';
          } else {
            out[k] = clean(v);
          }
        }
        return out;
      }
      return val;
    };
    return JSON.stringify(clean(details));
  } catch {
    return null;
  }
}

/**
 * Registra una entrada en `audit_logs` sanitizando claves sensibles.
 */
export async function recordAuditLog(
  prismaClient,
  {
    accountId = null,
    userId = null,
    action,
    entity,
    entityId = null,
    details = null,
    ipAddress = null,
    userAgent = null,
  },
  { throwOnError = false } = {}
) {
  try {
    if (!prismaClient?.auditLog?.create) return null;
    return await prismaClient.auditLog.create({
      data: {
        accountId: accountId ? String(accountId) : null,
        userId: userId ? String(userId) : null,
        action: String(action),
        entity: String(entity),
        entityId: entityId ? String(entityId) : null,
        details: sanitizeAuditDetails(details),
        ipAddress: ipAddress ? String(ipAddress).slice(0, 64) : null,
        userAgent: userAgent ? String(userAgent).slice(0, 500) : null,
      },
    });
  } catch (err) {
    if (throwOnError) throw err;
    console.warn('No se pudo registrar AuditLog:', err?.message || err);
    return null;
  }
}
