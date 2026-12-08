import { ensureTenantIncomeTaxSchema } from '../../../services/provisioner/incomeTax.ensurer.js';
import { getSettlementTypeMap } from './conceptsAndRules.service.js';

/**
 * Carga en lote (sin queries N+1) para un conjunto de colaboradores:
 * 1) Recibos previos válidos del mismo mes fiscal (excluyendo tipos fuera de LSD o sin aportes legales).
 * 2) Detección de liquidaciones posteriores del mismo mes que ya posean recibos calculados.
 * 3) Remuneraciones de pluriempleo con opt-in formal (`apply_social_security_cap = 1`) del mismo año/mes.
 */
export async function loadSameMonthCapsAndPluriempleo(
  tenantPrisma,
  {
    period,
    employeeIds = [],
    settlementTypeMap = null,
  }
) {
  const empIds = Array.from(new Set((employeeIds || []).filter(Boolean)));
  const priorSlipsByEmp = new Map();
  const pluriempleoByEmp = new Map();
  const subsequentPeriodsByEmp = new Map();
  const globalSubsequentNames = new Set();

  if (!period || !period.year || !period.month || empIds.length === 0) {
    return {
      priorSlipsByEmp,
      pluriempleoByEmp,
      subsequentPeriodsByEmp,
      subsequentPeriodNames: [],
    };
  }

  const stMap = settlementTypeMap || (await getSettlementTypeMap(tenantPrisma));

  const isCapEligiblePeriodType = (pType) => {
    const key = String(pType || 'MONTHLY').trim().toUpperCase();
    const cfg = stMap.get(key);
    if (!cfg) return true;
    return cfg.includeInLsd !== false && cfg.appliesStatutoryDeductions !== false;
  };

  // Cargar recibos hermanos del mismo (year, month) excluyendo la liquidación actual
  const siblingSlips = await tenantPrisma.paySlip.findMany({
    where: {
      employeeId: { in: empIds },
      deletedAt: null,
      ...(period.id ? { payrollPeriodId: { not: period.id } } : {}),
      payrollPeriod: {
        year: Number(period.year),
        month: Number(period.month),
      },
    },
    include: {
      payrollPeriod: true,
      basis: true,
      items: {
        select: {
          conceptCode: true,
          conceptName: true,
          arcaConceptCode: true,
          type: true,
          units: true,
          amount: true,
        },
      },
    },
    orderBy: [
      { payrollPeriod: { settlementNumber: 'asc' } },
      { createdAt: 'asc' },
    ],
  });

  const currentSettlementNum = Number(period.settlementNumber || 999999);
  const currentCreatedAtMs = period.createdAt ? new Date(period.createdAt).getTime() : Number.MAX_SAFE_INTEGER;

  for (const slip of siblingSlips) {
    const sibPeriod = slip.payrollPeriod;
    if (!sibPeriod || !isCapEligiblePeriodType(sibPeriod.periodType)) {
      continue;
    }

    const sibNum = Number(sibPeriod.settlementNumber || 0);
    const sibCreatedAtMs = sibPeriod.createdAt ? new Date(sibPeriod.createdAt).getTime() : 0;

    // Se considera previo si tiene número de liquidación menor, o igual número creada antes, o ya está CLOSED
    const isPrior =
      sibNum < currentSettlementNum ||
      (sibNum === currentSettlementNum && sibCreatedAtMs < currentCreatedAtMs) ||
      sibPeriod.status === 'CLOSED';

    if (isPrior) {
      if (!priorSlipsByEmp.has(slip.employeeId)) {
        priorSlipsByEmp.set(slip.employeeId, []);
      }
      priorSlipsByEmp.get(slip.employeeId).push(slip);
    } else {
      const pName = sibPeriod.settlementName || `Liquidación #${sibNum}`;
      globalSubsequentNames.add(pName);
      if (!subsequentPeriodsByEmp.has(slip.employeeId)) {
        subsequentPeriodsByEmp.set(slip.employeeId, []);
      }
      const list = subsequentPeriodsByEmp.get(slip.employeeId);
      if (!list.includes(pName)) list.push(pName);
    }
  }

  // Cargar pluriempleo con opt-in formal para el mismo año y mes
  await ensureTenantIncomeTaxSchema(tenantPrisma);
  try {
    const placeholders = empIds.map(() => '?').join(', ');
    const rows = await tenantPrisma.$queryRawUnsafe(
      `SELECT employee_id AS employeeId, SUM(gross_income) AS totalGross
       FROM employee_other_incomes
       WHERE employee_id IN (${placeholders})
         AND fiscal_year = ?
         AND month = ?
         AND apply_social_security_cap = 1
       GROUP BY employee_id`,
      ...empIds,
      Number(period.year),
      Number(period.month)
    );
    for (const r of rows || []) {
      const eId = r.employeeId || r.employee_id;
      const tot = Number(r.totalGross || r.totalgross || 0);
      if (eId && tot > 0) {
        pluriempleoByEmp.set(eId, Math.round(tot * 100) / 100);
      }
    }
  } catch {
    // Fallback tolerante si el motor mock no implementa $queryRawUnsafe
  }

  return {
    priorSlipsByEmp,
    pluriempleoByEmp,
    subsequentPeriodsByEmp,
    subsequentPeriodNames: Array.from(globalSubsequentNames),
  };
}

/**
 * Carga en lote únicamente los montos de pluriempleo con opt-in formal para LSD mensual consolidado.
 */
export async function loadMonthlyPluriempleoMap(tenantPrisma, { year, month, employeeIds = [] }) {
  const empIds = Array.from(new Set((employeeIds || []).filter(Boolean)));
  const pluriempleoByEmp = new Map();
  if (!year || !month || empIds.length === 0) return pluriempleoByEmp;

  await ensureTenantIncomeTaxSchema(tenantPrisma);
  try {
    const placeholders = empIds.map(() => '?').join(', ');
    const rows = await tenantPrisma.$queryRawUnsafe(
      `SELECT employee_id AS employeeId, SUM(gross_income) AS totalGross
       FROM employee_other_incomes
       WHERE employee_id IN (${placeholders})
         AND fiscal_year = ?
         AND month = ?
         AND apply_social_security_cap = 1
       GROUP BY employee_id`,
      ...empIds,
      Number(year),
      Number(month)
    );
    for (const r of rows || []) {
      const eId = r.employeeId || r.employee_id;
      const tot = Number(r.totalGross || r.totalgross || 0);
      if (eId && tot > 0) {
        pluriempleoByEmp.set(eId, Math.round(tot * 100) / 100);
      }
    }
  } catch {
    // Tolerancia entornos mock
  }
  return pluriempleoByEmp;
}
