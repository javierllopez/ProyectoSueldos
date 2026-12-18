/**
 * Utilidades de dominio compartidas para el Motor de Liquidación, Topes Mensuales y LSD.
 * Única fuente de verdad para redondeo monetario, modalidades contractuales y tipos de período.
 */

export function round2(value) {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
}

export function normalizeModalityCode(code) {
  const digits = String(code || '').replace(/\D/g, '');
  if (!digits) return String(code || '').trim().padStart(3, '0');
  return digits.padStart(3, '0');
}

/**
 * Pasantes Ley 26.427 con Obra Social (modalidades 027 y 051).
 * Nota: modalidad 010 (pasantías sin obra social) queda excluida de OS según normativa ARCA.
 */
export function isInternWithOsEmployee(employeeOrCode) {
  const raw = typeof employeeOrCode === 'string'
    ? employeeOrCode
    : employeeOrCode?.contractModalityCode;
  const code = normalizeModalityCode(raw);
  return code === '027' || code === '051';
}

export function isInternEmployee(employeeOrCode) {
  const raw = typeof employeeOrCode === 'string'
    ? employeeOrCode
    : employeeOrCode?.contractModalityCode;
  const code = normalizeModalityCode(raw);
  return code === '027' || code === '051' || code === '010';
}

export function isDirectorEmployee(employeeOrCode) {
  const raw = typeof employeeOrCode === 'string'
    ? employeeOrCode
    : employeeOrCode?.contractModalityCode;
  return normalizeModalityCode(raw) === '099';
}

export function resolveCanonicalPeriodFamily(periodType, settlementTypeConfig = null) {
  const prefix = String(settlementTypeConfig?.conceptPrefix || '').toUpperCase();
  if (prefix === 'SU') return 'MONTHLY';
  if (prefix === 'SA') return 'SAC';
  if (prefix === 'VA') return 'VACATION';
  if (prefix === 'FI') return 'FINAL';
  if (prefix === 'AN') return 'ADVANCE';

  const raw = String(periodType || 'MONTHLY').toUpperCase().trim();
  if (raw === 'SAC' || raw === 'SAC_1' || raw === 'SAC_2' || raw.includes('AGUINALDO')) return 'SAC';
  if (raw === 'VACACIONES' || raw === 'VACATION') return 'VACATION';
  if (raw === 'LIQUIDACION_FINAL' || raw === 'FINAL') return 'FINAL';
  if (raw === 'ADELANTO' || raw === 'ADVANCE') return 'ADVANCE';
  if (raw === 'QUINCE_1' || raw === 'QUINCE_2') return 'FORTNIGHTLY';
  return 'MONTHLY';
}
