/**
 * Control centralizado fail-closed para acceso a datos sensibles de salud (Ley N° 25.326 Arts. 2 y 7).
 */

export function resolveEffectiveCompanyRole(req) {
  if (req?.user?.role === 'OWNER') return 'OWNER';
  return req?.companyRole || 'VIEWER';
}

export function canAccessSensitiveHealthData(role) {
  const normalized = String(role || '').trim().toUpperCase();
  return normalized === 'OWNER' || normalized === 'ADMIN' || normalized === 'OPERATOR';
}

export const PORTAL_SENSITIVE_EXCLUSION_WHERE = {
  documentType: { not: 'MEDICAL_CERTIFICATE' },
  OR: [
    { requiredDocumentTypeId: null },
    { requiredDocumentType: { isSensitiveHealthData: false } },
  ],
};
