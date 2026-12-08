import { ensureTenantPayrollSchema } from '../../../services/tenantProvisioner.service.js';
import { resolveSettlementTypeLookupCode } from './conceptsAndRules.service.js';

export const EXTRAORDINARY_PERIOD_TYPES = new Set([
  'SAC_1',
  'SAC_2',
  'FINAL',
  'LIQUIDACION_FINAL',
  'VACATIONS',
  'VACATION',
  'RETROACTIVE',
]);

const STATUTORY_ARCA_CODES = new Set(['810000', '810001', '810002', '810003', '810004', '810009']);
const INCOME_TAX_ARCA_CODES = new Set(['810005', '810010']);
const UNION_ARCA_CODES = new Set(['810008']);

const MONTH_NAMES_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function formatPeriodMonthLabel(year, month) {
  const mIdx = Number(month) - 1;
  const name = MONTH_NAMES_ES[mIdx] || String(month).padStart(2, '0');
  return `${name} ${year}`;
}

function calcDeltaPct(prevVal, currVal) {
  const p = Number(prevVal) || 0;
  const c = Number(currVal) || 0;
  if (Math.abs(p) <= 0.009) return null;
  return round2(((c - p) / Math.abs(p)) * 100);
}

/**
 * Clasifica los ítems de deducción de uno o varios recibos del empleado en:
 * - Obligatorios de ley (SIPA, INSSJyP, Obra Social, RENATRE)
 * - Impuesto a las Ganancias 4ta Cat. (RG 4003 / Res. MTESS 436/2004)
 * - Embargos Judiciales (Decreto 484/87)
 * - Sindicales / Gremiales
 * - Otras deducciones no obligatorias sujetas al tope del 20% (Art. 133 LCT)
 */
export function classifySlipDeductions(items = [], grossSalary = 0, embargoConceptIds = new Set()) {
  let statutoryAmount = 0;
  let incomeTaxAmount = 0;
  let embargoAmount = 0;
  let unionAmount = 0;
  let otherNonStatutoryAmount = 0;

  for (const it of items) {
    if (!it || (it.type !== 'DEDUCTION' && it.type !== 'DISCOUNT')) continue;
    const amt = Number(it.amount || 0);
    if (!Number.isFinite(amt) || Math.abs(amt) <= 0.0001) continue;

    const arca = String(it.arcaConceptCode || '').trim();
    const code = String(it.conceptCode || '').trim();
    const name = String(it.conceptName || '');

    if (
      STATUTORY_ARCA_CODES.has(arca) ||
      /jubilaci[oó]n|sipa|inssjyp|pami|ley\s*19\.?032|obra\s*social|adherente|renatre|seguridad\s*social/i.test(name) ||
      ['6001', '6002', '6003', '8000', '8001', '8002', 'SU6001', 'SU6002', 'SU6003'].includes(code)
    ) {
      statutoryAmount += amt;
    } else if (
      INCOME_TAX_ARCA_CODES.has(arca) ||
      /ganancias|4ta\s*cat|rg\s*4003|impuesto\s*a\s*las\s*gan/i.test(name)
    ) {
      incomeTaxAmount += amt;
    } else if (
      (it.conceptId && embargoConceptIds.has(it.conceptId)) ||
      /embargo|cuota\s*alimentaria|litis\s*expensa/i.test(name)
    ) {
      embargoAmount += amt;
    } else if (
      UNION_ARCA_CODES.has(arca) ||
      /sindicat|gremio|cuota\s*sindical|aporte\s*solidar/i.test(name)
    ) {
      unionAmount += amt;
    } else {
      otherNonStatutoryAmount += amt;
    }
  }

  statutoryAmount = round2(statutoryAmount);
  incomeTaxAmount = round2(incomeTaxAmount);
  embargoAmount = round2(embargoAmount);
  unionAmount = round2(unionAmount);
  otherNonStatutoryAmount = round2(otherNonStatutoryAmount);

  const itemsTotal = round2(statutoryAmount + incomeTaxAmount + embargoAmount + unionAmount + otherNonStatutoryAmount);
  const gross = Number(grossSalary) || 0;

  return {
    statutoryAmount,
    incomeTaxAmount,
    embargoAmount,
    unionAmount,
    otherNonStatutoryAmount,
    itemsTotal,
    nonStatutoryPct: gross > 0.009 ? round2((otherNonStatutoryAmount / gross) * 100) : null,
    totalRatioPct: gross > 0.009 ? round2((itemsTotal / gross) * 100) : null,
  };
}

function isSettlementExtraordinary(settlement, settlementTypeMap) {
  const code = String(settlement?.periodType || '').toUpperCase().trim();
  if (EXTRAORDINARY_PERIOD_TYPES.has(code)) return true;
  const lookup = resolveSettlementTypeLookupCode(code);
  const cfg = settlementTypeMap.get(lookup);
  if (cfg?.triggersEmployeeTermination) return true;
  return false;
}

function buildSettlementLabel(p) {
  const mm = String(p.month).padStart(2, '0');
  return `${mm}/${p.year} · ${p.settlementName || p.periodType || 'Liquidación'}`;
}

async function resolveFiscalScope(tenantPrisma, fiscalPeriodIdOrKey, {
  compareToFiscalPeriodId = null,
  excludeExtraordinary = true,
  settlementTypeMap = new Map(),
} = {}) {
  const rawKey = String(fiscalPeriodIdOrKey || '').trim();
  const ymMatch = rawKey.match(/^(\d{4})-(\d{1,2})$/);

  let fiscalPeriod = null;
  if (ymMatch) {
    fiscalPeriod = await tenantPrisma.payrollFiscalPeriod.findUnique({
      where: { year_month: { year: Number(ymMatch[1]), month: Number(ymMatch[2]) } },
    });
  } else if (rawKey) {
    fiscalPeriod = await tenantPrisma.payrollFiscalPeriod.findUnique({
      where: { id: rawKey },
    });
  }

  if (!fiscalPeriod) {
    const err = new Error('El período fiscal solicitado no existe');
    err.status = 404;
    throw err;
  }

  const curYM = Number(fiscalPeriod.year) * 100 + Number(fiscalPeriod.month);

  const allFiscalPeriods = await tenantPrisma.payrollFiscalPeriod.findMany({
    include: {
      settlements: {
        include: {
          _count: { select: { paySlips: { where: { deletedAt: null } } } },
        },
        orderBy: [{ settlementNumber: 'asc' }],
      },
    },
    orderBy: [{ year: 'desc' }, { month: 'desc' }],
  });

  const currentFpRow = allFiscalPeriods.find((fp) => fp.id === fiscalPeriod.id) || {
    ...fiscalPeriod,
    settlements: await tenantPrisma.payrollPeriod.findMany({
      where: { OR: [{ fiscalPeriodId: fiscalPeriod.id }, { year: fiscalPeriod.year, month: fiscalPeriod.month }] },
      include: { _count: { select: { paySlips: { where: { deletedAt: null } } } } },
      orderBy: [{ settlementNumber: 'asc' }],
    }),
  };

  let curSettlements = (currentFpRow.settlements || []).filter((s) => (s._count?.paySlips || 0) > 0);
  let extraordinaryFallbackApplied = false;

  if (excludeExtraordinary && curSettlements.length > 0) {
    const ordinaries = curSettlements.filter((s) => !isSettlementExtraordinary(s, settlementTypeMap));
    if (ordinaries.length > 0) {
      curSettlements = ordinaries;
    } else {
      extraordinaryFallbackApplied = true;
    }
  }

  const priorFiscalCandidates = allFiscalPeriods
    .filter((fp) => Number(fp.year) * 100 + Number(fp.month) < curYM)
    .map((fp) => {
      const withSlips = (fp.settlements || []).filter((s) => (s._count?.paySlips || 0) > 0);
      const ordinaries = excludeExtraordinary
        ? withSlips.filter((s) => !isSettlementExtraordinary(s, settlementTypeMap))
        : withSlips;
      const effectiveSettlements = ordinaries.length > 0 ? ordinaries : withSlips;
      return {
        fp,
        withSlips,
        effectiveSettlements,
        hasOrdinarySlips: ordinaries.length > 0,
      };
    })
    .filter((entry) => entry.withSlips.length > 0);

  let selectedPrev = null;
  if (compareToFiscalPeriodId && compareToFiscalPeriodId !== 'NONE') {
    const explicit = allFiscalPeriods.find((fp) => fp.id === compareToFiscalPeriodId);
    if (explicit) {
      const withSlips = (explicit.settlements || []).filter((s) => (s._count?.paySlips || 0) > 0);
      const ordinaries = excludeExtraordinary
        ? withSlips.filter((s) => !isSettlementExtraordinary(s, settlementTypeMap))
        : withSlips;
      selectedPrev = {
        fp: explicit,
        effectiveSettlements: ordinaries.length > 0 ? ordinaries : withSlips,
      };
    }
  } else if (compareToFiscalPeriodId !== 'NONE') {
    selectedPrev =
      priorFiscalCandidates.find((c) => !excludeExtraordinary || c.hasOrdinarySlips) ||
      priorFiscalCandidates[0] ||
      null;
  }

  const comparableOptions = priorFiscalCandidates.map((c) => ({
    id: c.fp.id,
    year: c.fp.year,
    month: c.fp.month,
    label: formatPeriodMonthLabel(c.fp.year, c.fp.month),
    slipsCount: c.effectiveSettlements.reduce((s, x) => s + (x._count?.paySlips || 0), 0),
  }));

  return {
    scope: 'FISCAL_PERIOD',
    currentId: fiscalPeriod.id,
    currentLabel: formatPeriodMonthLabel(fiscalPeriod.year, fiscalPeriod.month),
    currentYear: fiscalPeriod.year,
    currentMonth: fiscalPeriod.month,
    currentPeriodIds: curSettlements.map((s) => s.id),
    comparableId: selectedPrev?.fp?.id || null,
    comparableLabel: selectedPrev ? formatPeriodMonthLabel(selectedPrev.fp.year, selectedPrev.fp.month) : null,
    comparablePeriodIds: selectedPrev ? selectedPrev.effectiveSettlements.map((s) => s.id) : [],
    comparableOptions,
    extraordinaryFallbackApplied,
    includeInLsd: curSettlements.some((s) => {
      const cfg = settlementTypeMap.get(resolveSettlementTypeLookupCode(s.periodType));
      return cfg ? cfg.includeInLsd !== false : true;
    }),
  };
}

async function resolveSinglePeriodScope(tenantPrisma, periodId, {
  compareToPeriodId = null,
  settlementTypeMap = new Map(),
} = {}) {
  const target = await tenantPrisma.payrollPeriod.findUnique({
    where: { id: periodId },
    include: { fiscalPeriod: true },
  });

  if (!target) {
    const err = new Error('La liquidación solicitada no existe');
    err.status = 404;
    throw err;
  }

  const curYM = Number(target.year) * 100 + Number(target.month);
  const allPeriods = await tenantPrisma.payrollPeriod.findMany({
    include: {
      _count: { select: { paySlips: { where: { deletedAt: null } } } },
    },
    orderBy: [{ year: 'desc' }, { month: 'desc' }, { settlementNumber: 'desc' }],
  });

  const priorCandidates = allPeriods.filter((p) => {
    if (p.id === target.id || (p._count?.paySlips || 0) === 0) return false;
    const pYM = Number(p.year) * 100 + Number(p.month);
    if (pYM < curYM) return true;
    if (pYM === curYM && Number(p.settlementNumber || 0) < Number(target.settlementNumber || 0)) return true;
    return false;
  });

  const targetTypeLookup = resolveSettlementTypeLookupCode(target.periodType);
  let selectedPrev = null;

  if (compareToPeriodId && compareToPeriodId !== 'NONE') {
    selectedPrev = allPeriods.find((p) => p.id === compareToPeriodId && p.id !== target.id) || null;
  } else if (compareToPeriodId !== 'NONE') {
    selectedPrev =
      priorCandidates.find(
        (p) => resolveSettlementTypeLookupCode(p.periodType) === targetTypeLookup
      ) ||
      priorCandidates[0] ||
      null;
  }

  const comparableOptions = priorCandidates.map((p) => ({
    id: p.id,
    year: p.year,
    month: p.month,
    periodType: p.periodType,
    sameType: resolveSettlementTypeLookupCode(p.periodType) === targetTypeLookup,
    label: buildSettlementLabel(p),
    slipsCount: p._count?.paySlips || 0,
  }));

  const cfg = settlementTypeMap.get(targetTypeLookup);

  return {
    scope: 'PAYROLL_PERIOD',
    currentId: target.id,
    currentLabel: buildSettlementLabel(target),
    currentYear: target.year,
    currentMonth: target.month,
    currentPeriodIds: [target.id],
    comparableId: selectedPrev?.id || null,
    comparableLabel: selectedPrev ? buildSettlementLabel(selectedPrev) : null,
    comparablePeriodIds: selectedPrev ? [selectedPrev.id] : [],
    comparableOptions,
    extraordinaryFallbackApplied: false,
    includeInLsd: cfg ? cfg.includeInLsd !== false : true,
  };
}

function aggregateSlipsByEmployee(slips = [], embargoConceptIds = new Set()) {
  const byEmp = new Map();

  for (const s of slips) {
    const empId = s.employeeId;
    if (!empId) continue;

    if (!byEmp.has(empId)) {
      byEmp.set(empId, {
        employeeId: empId,
        employee: s.employee || null,
        slipsCount: 0,
        grossSalary: 0,
        remunerativeSalary: 0,
        nonRemunerative: 0,
        totalDeductions: 0,
        netSalary: 0,
        items: [],
        negativeSlipFound: false,
        zeroSlipFound: false,
      });
    }

    const acc = byEmp.get(empId);
    const slipNet = Number(s.netSalary || 0);
    acc.slipsCount += 1;
    acc.grossSalary += Number(s.grossSalary || 0);
    acc.remunerativeSalary += Number(s.remunerativeSalary || 0);
    acc.nonRemunerative += Number(s.nonRemunerative || 0);
    acc.totalDeductions += Number(s.totalDeductions || 0);
    acc.netSalary += slipNet;
    if (slipNet < -0.009) acc.negativeSlipFound = true;
    if (Math.abs(slipNet) <= 0.009) acc.zeroSlipFound = true;
    if (Array.isArray(s.items)) {
      acc.items.push(...s.items);
    }
  }

  for (const acc of byEmp.values()) {
    acc.grossSalary = round2(acc.grossSalary);
    acc.remunerativeSalary = round2(acc.remunerativeSalary);
    acc.nonRemunerative = round2(acc.nonRemunerative);
    acc.totalDeductions = round2(acc.totalDeductions);
    acc.netSalary = round2(acc.netSalary);
    acc.deductionBreakdown = classifySlipDeductions(acc.items, acc.grossSalary, embargoConceptIds);
  }

  return byEmp;
}

function explainEmployeeConceptDelta(prevItems = [], currItems = []) {
  const byCode = new Map();

  const touch = (it, targetField) => {
    const code = String(it.conceptCode || 'SIN_COD');
    if (!byCode.has(code)) {
      byCode.set(code, {
        conceptCode: code,
        conceptName: it.conceptName || 'Concepto',
        type: it.type || 'REMUNERATIVE',
        prevAmount: 0,
        currAmount: 0,
      });
    }
    const row = byCode.get(code);
    row[targetField] += Number(it.amount || 0);
  };

  for (const it of prevItems) {
    if (it.type === 'AUXILIARY' || it.type === 'EMPLOYER_CONTRIBUTION') continue;
    touch(it, 'prevAmount');
  }
  for (const it of currItems) {
    if (it.type === 'AUXILIARY' || it.type === 'EMPLOYER_CONTRIBUTION') continue;
    touch(it, 'currAmount');
  }

  const diffs = [];
  for (const row of byCode.values()) {
    const prevAmount = round2(row.prevAmount);
    const currAmount = round2(row.currAmount);
    const deltaAmount = round2(currAmount - prevAmount);
    if (Math.abs(deltaAmount) <= 0.009) continue;
    diffs.push({
      conceptCode: row.conceptCode,
      conceptName: row.conceptName,
      type: row.type,
      prevAmount,
      currAmount,
      deltaAmount,
      deltaPct: calcDeltaPct(prevAmount, currAmount),
    });
  }

  diffs.sort((a, b) => Math.abs(b.deltaAmount) - Math.abs(a.deltaAmount));
  return diffs;
}

function buildConceptComparison(prevSlips = [], currSlips = []) {
  const byCode = new Map();

  const accumulate = (slips, isCurrent) => {
    for (const s of slips) {
      const empId = s.employeeId;
      for (const it of s.items || []) {
        if (!it || it.type === 'AUXILIARY' || it.type === 'EMPLOYER_CONTRIBUTION') continue;
        const code = String(it.conceptCode || 'SIN_COD');
        if (!byCode.has(code)) {
          byCode.set(code, {
            conceptCode: code,
            conceptName: it.conceptName || 'Concepto',
            type: it.type || 'REMUNERATIVE',
            prevEmpSet: new Set(),
            currEmpSet: new Set(),
            prevTotal: 0,
            currTotal: 0,
          });
        }
        const entry = byCode.get(code);
        if (isCurrent) {
          if (empId) entry.currEmpSet.add(empId);
          entry.currTotal += Number(it.amount || 0);
        } else {
          if (empId) entry.prevEmpSet.add(empId);
          entry.prevTotal += Number(it.amount || 0);
        }
      }
    }
  };

  accumulate(prevSlips, false);
  accumulate(currSlips, true);

  const list = Array.from(byCode.values()).map((c) => {
    const prevEmployeesCount = c.prevEmpSet.size;
    const currEmployeesCount = c.currEmpSet.size;
    const prevTotal = round2(c.prevTotal);
    const currTotal = round2(c.currTotal);
    const deltaAmount = round2(currTotal - prevTotal);
    return {
      conceptCode: c.conceptCode,
      conceptName: c.conceptName,
      type: c.type,
      prevEmployeesCount,
      currEmployeesCount,
      deltaEmployeesCount: currEmployeesCount - prevEmployeesCount,
      prevTotal,
      currTotal,
      deltaAmount,
      deltaPct: calcDeltaPct(prevTotal, currTotal),
    };
  });

  list.sort((a, b) => {
    const dCmp = Math.abs(b.deltaAmount) - Math.abs(a.deltaAmount);
    if (Math.abs(dCmp) > 0.009) return dCmp;
    return String(a.conceptCode).localeCompare(String(b.conceptCode), 'es', { numeric: true });
  });

  return list;
}

/**
 * Ejecuta la auditoría integral de variaciones intermensuales y anomalías normativas
 * para un Período Fiscal o Liquidación Individual sin N+1 queries.
 */
export async function evaluateVarianceAudit(
  tenantPrisma,
  {
    scope = 'FISCAL_PERIOD',
    fiscalPeriodId = null,
    periodId = null,
    thresholdPct = 15,
    minDeltaAmount = 10000,
    deductionRatioPct = 35,
    excludeExtraordinary = true,
    compareToFiscalPeriodId = null,
    compareToPeriodId = null,
  } = {}
) {
  await ensureTenantPayrollSchema(tenantPrisma);

  let settlementTypesList = [];
  if (tenantPrisma.payrollSettlementType?.findMany) {
    try {
      settlementTypesList = await tenantPrisma.payrollSettlementType.findMany();
    } catch (_) {
      settlementTypesList = [];
    }
  }
  const settlementTypeMap = new Map(settlementTypesList.map((st) => [st.code, st]));

  const resolvedScope =
    scope === 'FISCAL_PERIOD'
      ? await resolveFiscalScope(tenantPrisma, fiscalPeriodId, {
          compareToFiscalPeriodId,
          excludeExtraordinary,
          settlementTypeMap,
        })
      : await resolveSinglePeriodScope(tenantPrisma, periodId, {
          compareToPeriodId,
          settlementTypeMap,
        });

  const slipSelectAndInclude = {
    id: true,
    payrollPeriodId: true,
    employeeId: true,
    grossSalary: true,
    remunerativeSalary: true,
    nonRemunerative: true,
    totalDeductions: true,
    netSalary: true,
    employee: {
      select: {
        id: true,
        fileNumber: true,
        firstName: true,
        lastName: true,
        cuil: true,
        status: true,
        hireDate: true,
        terminationDate: true,
        department: { select: { name: true } },
      },
    },
    items: {
      select: {
        conceptId: true,
        conceptCode: true,
        conceptName: true,
        type: true,
        amount: true,
        arcaConceptCode: true,
      },
    },
  };

  const [currSlips, prevSlips, nonInactiveEmployees, embargoConceptRows] = await Promise.all([
    resolvedScope.currentPeriodIds.length > 0
      ? tenantPrisma.paySlip.findMany({
          where: { payrollPeriodId: { in: resolvedScope.currentPeriodIds }, deletedAt: null },
          select: slipSelectAndInclude,
        })
      : Promise.resolve([]),
    resolvedScope.comparablePeriodIds.length > 0
      ? tenantPrisma.paySlip.findMany({
          where: { payrollPeriodId: { in: resolvedScope.comparablePeriodIds }, deletedAt: null },
          select: slipSelectAndInclude,
        })
      : Promise.resolve([]),
    tenantPrisma.employee.findMany({
      where: { deletedAt: null, status: { in: ['ACTIVE', 'ON_LEAVE'] } },
      select: {
        id: true,
        fileNumber: true,
        firstName: true,
        lastName: true,
        cuil: true,
        status: true,
        hireDate: true,
        department: { select: { name: true } },
      },
    }),
    tenantPrisma.employeeEmbargoConcept?.findMany
      ? tenantPrisma.employeeEmbargoConcept.findMany({
          select: { conceptId: true },
        })
      : Promise.resolve([]),
  ]);

  const embargoConceptIds = new Set((embargoConceptRows || []).map((r) => r.conceptId).filter(Boolean));
  const currByEmp = aggregateSlipsByEmployee(currSlips, embargoConceptIds);
  const prevByEmp = aggregateSlipsByEmployee(prevSlips, embargoConceptIds);
  const hasComparablePeriod = resolvedScope.comparablePeriodIds.length > 0;

  // 1. Anomalías Críticas y Normativas del período actual
  const criticalAnomalies = [];
  for (const cur of currByEmp.values()) {
    const emp = cur.employee;
    const empBase = {
      employeeId: cur.employeeId,
      fileNumber: emp?.fileNumber || '-',
      fullName: emp ? `${emp.lastName}, ${emp.firstName}` : '-',
      departmentName: emp?.department?.name || '—',
      grossSalary: cur.grossSalary,
      totalDeductions: cur.totalDeductions,
      netSalary: cur.netSalary,
      deductionBreakdown: cur.deductionBreakdown,
    };

    if (cur.netSalary < -0.009 || cur.negativeSlipFound) {
      criticalAnomalies.push({
        ...empBase,
        code: 'NET_NEGATIVE',
        severity: 'CRITICAL',
        title: 'Neto a pagar negativo',
        legalNote:
          'Bloqueante ARCA LSD: las liquidaciones ordinarias no admiten netos ni importes negativos (solo rectificativas por anulación).',
      });
    } else if (Math.abs(cur.netSalary) <= 0.009 || cur.zeroSlipFound) {
      criticalAnomalies.push({
        ...empBase,
        code: 'NET_ZERO',
        severity: 'HIGH',
        title: 'Recibo con neto $0,00',
        legalNote:
          'Verificar licencia sin goce o error de novedades. Si no percibe haberes debe informarse en Registro 04 del F.931 con bases en 0 (Art. 117 / 146 LCT).',
      });
    }

    if (
      cur.grossSalary > 0.009 &&
      cur.deductionBreakdown.nonStatutoryPct !== null &&
      cur.deductionBreakdown.nonStatutoryPct > 20.009
    ) {
      criticalAnomalies.push({
        ...empBase,
        code: 'ART_133_EXCEEDED',
        severity: 'HIGH',
        title: `Deducciones no obligatorias ${cur.deductionBreakdown.nonStatutoryPct}% (> 20% Art. 133 LCT)`,
        legalNote:
          'Art. 133 LCT: adelantos, préstamos, mutuales o retenciones voluntarias exceden el tope legal del 20% sobre la remuneración.',
      });
    }

    const totalDedPct =
      cur.grossSalary > 0.009 ? round2((cur.totalDeductions / cur.grossSalary) * 100) : null;
    if (totalDedPct !== null && totalDedPct > Number(deductionRatioPct || 35) + 0.009) {
      criticalAnomalies.push({
        ...empBase,
        code: 'DEDUCTIONS_RATIO_HIGH',
        severity: 'MEDIUM',
        title: `Retenciones totales ${totalDedPct}% (> ${deductionRatioPct}%)`,
        legalNote:
          cur.deductionBreakdown.incomeTaxAmount > 0
            ? 'Incluye retención de Ganancias 4ta Cat. (RG 4003 / Res. MTESS 436/2004: resguardo operativo mensual 35%). Verificar tope aplicable.'
            : 'Ratio elevado de retenciones totales respecto del bruto. Controlar aportes, embargos (Dto. 484/87) y descuentos aplicados.',
      });
    }
  }

  criticalAnomalies.sort((a, b) => {
    const rank = { CRITICAL: 0, HIGH: 1, MEDIUM: 2 };
    const rDiff = (rank[a.severity] ?? 9) - (rank[b.severity] ?? 9);
    if (rDiff !== 0) return rDiff;
    return String(a.fileNumber).localeCompare(String(b.fileNumber), 'es', { numeric: true });
  });

  // 2. Desvíos Intermensuales por Legajo (si existe período comparable)
  const employeeDeviations = [];
  if (hasComparablePeriod) {
    const allEmpIds = new Set([...currByEmp.keys(), ...prevByEmp.keys()]);
    const thPct = Number(thresholdPct ?? 15);
    const minAmt = Number(minDeltaAmount ?? 10000);

    for (const empId of allEmpIds) {
      const cur = currByEmp.get(empId) || null;
      const prev = prevByEmp.get(empId) || null;
      const emp = cur?.employee || prev?.employee || null;

      if (cur && !prev) {
        if (Math.abs(cur.grossSalary) >= minAmt || Math.abs(cur.netSalary) >= minAmt) {
          const diffs = explainEmployeeConceptDelta([], cur.items);
          employeeDeviations.push({
            employeeId: empId,
            fileNumber: emp?.fileNumber || '-',
            fullName: emp ? `${emp.lastName}, ${emp.firstName}` : '-',
            departmentName: emp?.department?.name || '—',
            employeeStatus: emp?.status || 'ACTIVE',
            deviationType: 'ALTA_NUEVA',
            prevGross: 0,
            currGross: cur.grossSalary,
            grossDelta: cur.grossSalary,
            grossDeltaPct: null,
            prevNet: 0,
            currNet: cur.netSalary,
            netDelta: cur.netSalary,
            netDeltaPct: null,
            isSalaryDrop: false,
            topDrivers: diffs.slice(0, 3),
            allConceptDiffs: diffs,
          });
        }
        continue;
      }

      if (!cur && prev) {
        if (Math.abs(prev.grossSalary) >= minAmt || Math.abs(prev.netSalary) >= minAmt) {
          const diffs = explainEmployeeConceptDelta(prev.items, []);
          const devType =
            emp?.status === 'INACTIVE'
              ? 'EGRESO_O_BAJA'
              : emp?.status === 'ON_LEAVE'
                ? 'LICENCIA_SIN_RECIBO'
                : 'OMITIDO_EN_ACTUAL';
          employeeDeviations.push({
            employeeId: empId,
            fileNumber: emp?.fileNumber || '-',
            fullName: emp ? `${emp.lastName}, ${emp.firstName}` : '-',
            departmentName: emp?.department?.name || '—',
            employeeStatus: emp?.status || 'UNKNOWN',
            deviationType: devType,
            prevGross: prev.grossSalary,
            currGross: 0,
            grossDelta: round2(-prev.grossSalary),
            grossDeltaPct: -100,
            prevNet: prev.netSalary,
            currNet: 0,
            netDelta: round2(-prev.netSalary),
            netDeltaPct: -100,
            isSalaryDrop: true,
            topDrivers: diffs.slice(0, 3),
            allConceptDiffs: diffs,
          });
        }
        continue;
      }

      const grossDelta = round2(cur.grossSalary - prev.grossSalary);
      const netDelta = round2(cur.netSalary - prev.netSalary);
      const grossDeltaPct = calcDeltaPct(prev.grossSalary, cur.grossSalary);
      const netDeltaPct = calcDeltaPct(prev.netSalary, cur.netSalary);

      const grossTriggered =
        (grossDeltaPct === null ? Math.abs(grossDelta) >= minAmt : Math.abs(grossDeltaPct) >= thPct && Math.abs(grossDelta) >= minAmt);
      const netTriggered =
        (netDeltaPct === null ? Math.abs(netDelta) >= minAmt : Math.abs(netDeltaPct) >= thPct && Math.abs(netDelta) >= minAmt);

      if (grossTriggered || netTriggered) {
        const diffs = explainEmployeeConceptDelta(prev.items, cur.items);
        employeeDeviations.push({
          employeeId: empId,
          fileNumber: emp?.fileNumber || '-',
          fullName: emp ? `${emp.lastName}, ${emp.firstName}` : '-',
          departmentName: emp?.department?.name || '—',
          employeeStatus: emp?.status || 'ACTIVE',
          deviationType: 'VARIACION_UMBRAL',
          prevGross: prev.grossSalary,
          currGross: cur.grossSalary,
          grossDelta,
          grossDeltaPct,
          prevNet: prev.netSalary,
          currNet: cur.netSalary,
          netDelta,
          netDeltaPct,
          isSalaryDrop: grossDelta < -minAmt || netDelta < -minAmt,
          topDrivers: diffs.slice(0, 3),
          allConceptDiffs: diffs,
        });
      }
    }

    employeeDeviations.sort(
      (a, b) => Math.max(Math.abs(b.grossDelta), Math.abs(b.netDelta)) - Math.max(Math.abs(a.grossDelta), Math.abs(a.netDelta))
    );
  }

  // 3. Activos Omitidos vs Licencias sin recibo (ON_LEAVE)
  const omittedActive = [];
  const onLeaveWithoutSlip = [];

  for (const emp of nonInactiveEmployees) {
    if (currByEmp.has(emp.id)) continue;
    const prev = prevByEmp.get(emp.id) || null;
    const entry = {
      employeeId: emp.id,
      fileNumber: emp.fileNumber,
      fullName: `${emp.lastName}, ${emp.firstName}`,
      cuil: emp.cuil,
      status: emp.status,
      departmentName: emp.department?.name || '—',
      hireDate: emp.hireDate,
      hadPreviousSlip: Boolean(prev),
      prevNetSalary: prev ? prev.netSalary : null,
      note:
        emp.status === 'ON_LEAVE'
          ? 'Licencia sin goce / Maternidad: sin recibo, informar en Registro 04 del F.931 ARCA con remuneración 0.'
          : 'Colaborador ACTIVO sin recibo generado en el período/liquidación actual.',
    };
    if (emp.status === 'ON_LEAVE') {
      onLeaveWithoutSlip.push(entry);
    } else {
      omittedActive.push(entry);
    }
  }

  const sortByLegajo = (a, b) =>
    String(a.fileNumber || '').localeCompare(String(b.fileNumber || ''), 'es', { numeric: true });
  omittedActive.sort(sortByLegajo);
  onLeaveWithoutSlip.sort(sortByLegajo);

  // 4. Comparativa agrupada por concepto
  const conceptComparison = buildConceptComparison(prevSlips, currSlips);

  // 5. KPIs consolidados
  const totalCurrGross = round2(Array.from(currByEmp.values()).reduce((s, e) => s + e.grossSalary, 0));
  const totalPrevGross = round2(Array.from(prevByEmp.values()).reduce((s, e) => s + e.grossSalary, 0));
  const totalCurrNet = round2(Array.from(currByEmp.values()).reduce((s, e) => s + e.netSalary, 0));
  const totalPrevNet = round2(Array.from(prevByEmp.values()).reduce((s, e) => s + e.netSalary, 0));

  const negativeNetCount = criticalAnomalies.filter((a) => a.code === 'NET_NEGATIVE').length;
  const zeroNetCount = criticalAnomalies.filter((a) => a.code === 'NET_ZERO').length;
  const art133ExceededCount = criticalAnomalies.filter((a) => a.code === 'ART_133_EXCEEDED').length;
  const excessiveDeductionCount = criticalAnomalies.filter((a) => a.code === 'DEDUCTIONS_RATIO_HIGH').length;

  return {
    meta: {
      scope: resolvedScope.scope,
      currentId: resolvedScope.currentId,
      currentLabel: resolvedScope.currentLabel,
      currentYear: resolvedScope.currentYear,
      currentMonth: resolvedScope.currentMonth,
      hasComparablePeriod,
      comparableId: resolvedScope.comparableId,
      comparableLabel: resolvedScope.comparableLabel,
      extraordinaryFallbackApplied: resolvedScope.extraordinaryFallbackApplied,
      includeInLsd: resolvedScope.includeInLsd,
      params: {
        thresholdPct: Number(thresholdPct ?? 15),
        minDeltaAmount: Number(minDeltaAmount ?? 10000),
        deductionRatioPct: Number(deductionRatioPct ?? 35),
        excludeExtraordinary: Boolean(excludeExtraordinary),
      },
    },
    comparableOptions: resolvedScope.comparableOptions,
    kpis: {
      currEmployeesCount: currByEmp.size,
      prevEmployeesCount: prevByEmp.size,
      currTotalGross: totalCurrGross,
      prevTotalGross: totalPrevGross,
      grossDelta: round2(totalCurrGross - totalPrevGross),
      grossDeltaPct: hasComparablePeriod ? calcDeltaPct(totalPrevGross, totalCurrGross) : null,
      currTotalNet: totalCurrNet,
      prevTotalNet: totalPrevNet,
      netDelta: round2(totalCurrNet - totalPrevNet),
      netDeltaPct: hasComparablePeriod ? calcDeltaPct(totalPrevNet, totalCurrNet) : null,
      criticalAnomaliesCount: criticalAnomalies.length,
      negativeNetCount,
      zeroNetCount,
      art133ExceededCount,
      excessiveDeductionCount,
      deviationsCount: employeeDeviations.length,
      omittedActiveCount: omittedActive.length,
      onLeaveWithoutSlipCount: onLeaveWithoutSlip.length,
    },
    criticalAnomalies,
    employeeDeviations,
    omittedAndLeaves: {
      omittedActive,
      onLeaveWithoutSlip,
    },
    conceptComparison,
  };
}

/**
 * Versión resumida liviana para adjuntar al modal de Pre-Cierre (Opción 1A).
 */
export async function getVarianceAuditSummary(tenantPrisma, opts = {}) {
  const full = await evaluateVarianceAudit(tenantPrisma, opts);
  return {
    scope: full.meta.scope,
    currentId: full.meta.currentId,
    currentLabel: full.meta.currentLabel,
    hasComparablePeriod: full.meta.hasComparablePeriod,
    comparableLabel: full.meta.comparableLabel,
    ...full.kpis,
  };
}
