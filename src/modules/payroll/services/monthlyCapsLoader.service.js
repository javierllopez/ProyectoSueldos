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

    // Se considera previo si tiene número de liquidación menor, o igual número creada antes
    const isPrior =
      sibNum < currentSettlementNum ||
      (sibNum === currentSettlementNum && sibCreatedAtMs < currentCreatedAtMs);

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
  await queryMonthlyPluriempleoByEmp(tenantPrisma, {
    year: period.year,
    month: period.month,
    employeeIds: empIds,
    targetMap: pluriempleoByEmp,
  });

  return {
    priorSlipsByEmp,
    pluriempleoByEmp,
    subsequentPeriodsByEmp,
    subsequentPeriodNames: Array.from(globalSubsequentNames),
  };
}

async function queryMonthlyPluriempleoByEmp(
  tenantPrisma,
  { year, month, employeeIds = [], targetMap = new Map() }
) {
  const empIds = Array.from(new Set((employeeIds || []).filter(Boolean)));
  if (!year || !month || empIds.length === 0) return targetMap;

  if (typeof tenantPrisma?.employeeOtherIncome?.groupBy !== 'function') {
    return targetMap;
  }

  await ensureTenantIncomeTaxSchema(tenantPrisma);
  try {
    const grouped = await tenantPrisma.employeeOtherIncome.groupBy({
      by: ['employeeId'],
      where: {
        employeeId: { in: empIds },
        fiscalYear: Number(year),
        month: Number(month),
        applySocialSecurityCap: true,
      },
      _sum: { grossIncome: true },
    });
    for (const row of grouped || []) {
      const tot = Number(row?._sum?.grossIncome || 0);
      if (row?.employeeId && tot > 0) {
        targetMap.set(row.employeeId, Math.round(tot * 100) / 100);
      }
    }
  } catch (err) {
    if (err?.code === 'P2021') {
      return targetMap;
    }
    throw err;
  }
  return targetMap;
}

/**
 * Carga en lote únicamente los montos de pluriempleo con opt-in formal para LSD mensual consolidado.
 */
export async function loadMonthlyPluriempleoMap(tenantPrisma, { year, month, employeeIds = [] }) {
  return queryMonthlyPluriempleoByEmp(tenantPrisma, {
    year,
    month,
    employeeIds,
    targetMap: new Map(),
  });
}
