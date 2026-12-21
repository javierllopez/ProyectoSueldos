const TYPE_PRIORITY = {
  REMUNERATIVE: 1,
  NON_REMUNERATIVE: 2,
  DEDUCTION: 3,
};

/**
 * Ordenamiento canónico oficial del recibo de haberes (idéntico al módulo de Haberes).
 * Filtra conceptos auxiliares y contribuciones patronales, ordena por bloque
 * REMUNERATIVE -> NON_REMUNERATIVE -> DEDUCTION y luego por conceptCode numérico creciente.
 */
export function sortOfficialPayslipItems(items) {
  return (Array.isArray(items) ? items : [])
    .filter((it) => it && it.type !== 'AUXILIARY' && it.type !== 'EMPLOYER_CONTRIBUTION')
    .slice()
    .sort((a, b) => {
      const pA = TYPE_PRIORITY[a.type] || 99;
      const pB = TYPE_PRIORITY[b.type] || 99;
      if (pA !== pB) return pA - pB;
      return String(a.conceptCode || '').localeCompare(String(b.conceptCode || ''), undefined, { numeric: true });
    });
}

function round1(val) {
  return Math.round((Number(val || 0) + Number.EPSILON) * 10) / 10;
}

/**
 * Obtiene la distribución porcentual del Costo Laboral Total (= 100%) desde snapshot v1.1
 * o la calcula en memoria para snapshots legacy v1.0 sin alterar el registro almacenado.
 */
export function resolveCostDistribution(snapshot) {
  const existing = snapshot?.costDistribution;
  if (existing && typeof existing === 'object') {
    const sum =
      Number(existing.pctNetSalary || 0) +
      Number(existing.pctEmployeeDeductions || 0) +
      Number(existing.pctSocialSecurityContrib || 0) +
      Number(existing.pctHealthContrib || 0) +
      Number(existing.pctArtAndInsurance || 0);
    if (sum > 0) {
      return {
        pctNetSalary: round1(existing.pctNetSalary),
        pctEmployeeDeductions: round1(existing.pctEmployeeDeductions),
        pctSocialSecurityContrib: round1(existing.pctSocialSecurityContrib),
        pctHealthContrib: round1(existing.pctHealthContrib),
        pctArtAndInsurance: round1(existing.pctArtAndInsurance),
      };
    }
  }

  const totals = snapshot?.totals || {};
  const c = snapshot?.employerContributions || {};
  const net = Math.max(0, Number(totals.netSalary || 0));
  const ded = Math.max(0, Number(totals.totalDeductions || 0));
  const ss =
    Math.max(0, Number(c.sipaContrib || 0)) +
    Math.max(0, Number(c.inssjypContrib || 0)) +
    Math.max(0, Number(c.fneContrib || 0)) +
    Math.max(0, Number(c.aaffContrib || 0));
  const os = Math.max(0, Number(c.osContrib || 0));
  const art = Math.max(0, Number(c.artContrib || 0)) + Math.max(0, Number(c.scvoContrib || 0));
  const denom = Number(c.totalLaborCost || 0) || net + ded + ss + os + art;

  if (denom <= 0) {
    return {
      pctNetSalary: 0,
      pctEmployeeDeductions: 0,
      pctSocialSecurityContrib: 0,
      pctHealthContrib: 0,
      pctArtAndInsurance: 0,
    };
  }

  return {
    pctNetSalary: round1((net / denom) * 100),
    pctEmployeeDeductions: round1((ded / denom) * 100),
    pctSocialSecurityContrib: round1((ss / denom) * 100),
    pctHealthContrib: round1((os / denom) * 100),
    pctArtAndInsurance: round1((art / denom) * 100),
  };
}
