/**
 * monthlyCaps.calculator.js
 * Módulo puro (Single Source of Truth) para el Control Unificado de Topes Previsionales Mensuales
 * (Art. 9° Ley 24.241, Decreto 491/2004, Ley 23.660, Art. 22 Ley 27.541 / Dec. 99/2019 y ARCA LSD Guía N° 15).
 *
 * No realiza operaciones de base de datos. Es consumido por:
 * - payroll.calculator.js (cálculo unitario / masivo)
 * - payrollSimulator.service.js (simulador en memoria PROP-10)
 * - lsdExporter.service.js (exportación y validación mensual F.931)
 */

import {
  round2,
  isInternWithOsEmployee,
  isInternEmployee,
  isDirectorEmployee,
} from './payrollDomain.utils.js';

export { round2 };

export function computeMaxAllowedDetraction({
  detractionBase = 7003.68,
  isPartTime = false,
  partTimePercentage = 100,
  contractModality = '001',
  workedDays = 30,
  isVacationPeriod = false,
  isRetroactivePeriod = false,
  hasFullSac = false,
  sacPropDays = 0,
  bi2 = Infinity,
  minFloor = 0,
} = {}) {
  if (isRetroactivePeriod || isInternEmployee(contractModality) || isDirectorEmployee(contractModality)) {
    return 0;
  }
  const base = Number(detractionBase) || 7003.68;
  const ptRatio = resolvePartTimeDetractionRatio({
    isPartTime,
    partTimePercentage,
    contractModality,
  });
  const baseDetrFull = round2(base * ptRatio);
  const days = Math.max(0, Math.round(Number(workedDays) || 0));

  let ordinaryDetr = 0;
  if (isVacationPeriod || days >= 30) {
    ordinaryDetr = baseDetrFull;
  } else if (days > 0) {
    ordinaryDetr = round2(baseDetrFull * (days / 30));
  }

  const normalizedSacDays = hasFullSac ? 180 : Math.max(0, Math.min(180, Math.round(Number(sacPropDays) || 0)));
  const sacDetr = hasFullSac
    ? round2(baseDetrFull * 0.5)
    : (normalizedSacDays > 0 ? round2(baseDetrFull * 0.5 * (normalizedSacDays / 180)) : 0);

  let detraction = round2(ordinaryDetr + sacDetr);

  if (bi2 !== undefined && bi2 !== null && bi2 !== Infinity) {
    const bi2Val = Math.max(0, Number(bi2) || 0);
    detraction = Math.min(detraction, bi2Val);
    if (Number(minFloor) > 0) {
      detraction = Math.min(detraction, Math.max(0, round2(bi2Val - Number(minFloor))));
    }
  }

  return Math.max(0, round2(detraction));
}

export function isArcaSacCode(arcaConceptCode) {
  const code = String(arcaConceptCode || '').trim();
  return /^12\d{4}$/.test(code);
}

/**
 * Clasifica un concepto de deducción legal para aplicación de topes SIPA/INSSJyP/Obra Social.
 * @returns {'SIPA'|'INSSJYP'|'OS_TITULAR'|'OS_ADHERENTE'|null}
 */
export function classifyStatutoryDeductionConcept(concept) {
  if (!concept || String(concept.type || '').toUpperCase() !== 'DEDUCTION') {
    return null;
  }
  const arca = String(concept.arcaConceptCode || '').trim();
  const code = String(concept.code || '').trim().toUpperCase();
  const name = String(concept.name || '').trim().toLowerCase();

  if (
    arca === '810000' ||
    /^(SU|QU|SA|VA|FI|RT|GE)?(6001|8000)$/.test(code) ||
    (/jubilac|sipa/i.test(name) && !/adherente/i.test(name))
  ) {
    return 'SIPA';
  }
  if (
    arca === '810001' ||
    /^(SU|QU|SA|VA|FI|RT|GE)?(6002|8001)$/.test(code) ||
    /inssj?yp|pami|19\.?032/i.test(name)
  ) {
    return 'INSSJYP';
  }
  if (
    arca === '810009' ||
    /^(SU|QU|SA|VA|FI|RT|GE)?6009$/.test(code) ||
    (/obra\s*social/i.test(name) && /adherente/i.test(name))
  ) {
    return 'OS_ADHERENTE';
  }
  if (
    arca === '810002' ||
    /^(SU|QU|SA|VA|FI|RT|GE)?(6003|8002)$/.test(code) ||
    (/obra\s*social/i.test(name) && !/adherente/i.test(name))
  ) {
    return 'OS_TITULAR';
  }
  return null;
}

/**
 * Extrae información normativa de SAC (120000..129999 / 120003) y Adelanto Vacacional (150000)
 * a partir de los ítems de un recibo (o cálculo en curso) según especificaciones del Libro de Sueldos Digital ARCA.
 */
export function extractSacAndVacationInfo(items = [], period = null, fallbackWorkedDays = 0, fallbackRemunerative = 0) {
  let hasFullSac = false;
  let sacPropDays = 0;
  let sacRemunerative = 0;
  let vacationDays = 0;
  let vacationRemunerative = 0;
  let itemsRemunerativeTotal = 0;

  const pType = String(period?.periodType || '').trim().toUpperCase();
  const isSacPeriod = pType === 'SAC_1' || pType === 'SAC_2' || pType === 'SAC' || pType === 'AGUINALDO';
  const isVacPeriod = pType === 'VACATIONS' || pType === 'VACACIONES';

  for (const item of items || []) {
    const itemType = String(item?.type || '').toUpperCase();
    if (itemType !== 'REMUNERATIVE') continue;

    const amt = Number(item?.amount || 0);
    itemsRemunerativeTotal += amt;

    const arca = String(item?.arcaConceptCode || '').trim();
    const code = String(item?.conceptCode || '').trim().toUpperCase();
    const cName = String(item?.conceptName || '').trim();
    const units = Number(item?.units || 0);
    const sign = amt < 0 ? -1 : 1;

    if (arca === '120003') {
      sacPropDays += sign * Math.abs(units);
      sacRemunerative += amt;
    } else if (isArcaSacCode(arca)) {
      hasFullSac = true;
      sacRemunerative += amt;
    } else if (arca === '150000') {
      vacationDays += sign * Math.abs(units);
      vacationRemunerative += amt;
    } else if (isSacPeriod && (code.startsWith('SA') || /sac|aguinaldo/i.test(cName))) {
      hasFullSac = true;
      sacRemunerative += amt;
    } else if (isVacPeriod && (code.startsWith('VA') || /vacacion/i.test(cName)) && units > 0) {
      vacationDays += sign * Math.abs(units);
      vacationRemunerative += amt;
    }
  }

  // Fallback para períodos SAC puros sin código ARCA explícito 120xxx
  if (isSacPeriod && !hasFullSac && sacPropDays === 0 && (itemsRemunerativeTotal > 0 || fallbackRemunerative > 0)) {
    hasFullSac = true;
    sacRemunerative = itemsRemunerativeTotal > 0 ? itemsRemunerativeTotal : Number(fallbackRemunerative || 0);
  }

  // Fallback para vacaciones históricas sin units cargados en 150000 pero con workedDays > 0
  if (isVacPeriod && vacationDays <= 0 && Number(fallbackWorkedDays || 0) > 0) {
    vacationDays = Number(fallbackWorkedDays);
  }

  sacPropDays = hasFullSac ? 180 : Math.max(0, Math.min(180, Math.round(sacPropDays)));
  vacationDays = Math.max(0, Math.min(30, Math.round(vacationDays)));
  const totalRemRef = itemsRemunerativeTotal > 0 ? itemsRemunerativeTotal : Number(fallbackRemunerative || 0);
  const ordinaryRemunerative = Math.max(0, round2(totalRemRef - sacRemunerative - vacationRemunerative));

  return {
    hasFullSac,
    sacPropDays,
    sacRemunerative: round2(sacRemunerative),
    vacationDays,
    vacationRemunerative: round2(vacationRemunerative),
    ordinaryRemunerative,
  };
}

/**
 * Resuelve el coeficiente proporcional por jornada reducida (Art. 92 ter LCT / Modalidad 002 / Dec. 99/2019).
 */
export function resolvePartTimeDetractionRatio({
  isPartTime = false,
  partTimePercentage = 100,
  contractModality = '001',
}) {
  const modStr = String(contractModality || '').trim();
  const isPartTimeModality = modStr === '002' || modStr === '2';
  const rawPct =
    partTimePercentage !== undefined &&
    partTimePercentage !== null &&
    String(partTimePercentage).trim() !== ''
      ? Number(partTimePercentage)
      : 100;
  const isPt = Boolean(isPartTime || isPartTimeModality || (rawPct > 0 && rawPct < 100));

  if (!isPt) return 1.0;
  if (rawPct > 0 && rawPct < 100) return rawPct / 100;
  if (isPartTimeModality) return 0.67; // 2/3 de jornada máxima LCT Art. 92 TER
  return 1.0;
}

/**
 * Calcula el estado unificado de topes previsionales (SIPA/INSSJyP/OS) y detracción mensual (Art. 22 Ley 27.541)
 * descontando consumos previos del mismo período fiscal mensual y pluriempleo opt-in (Art. 9° Ley 24.241).
 */
export function computeMonthlyCapContext({
  employee = {},
  period = {},
  payrollSettings = {},
  priorSlips = [],
  currentWorkedDays = 0,
  currentItems = [],
  currentTotalRemunerative = 0,
  currentBaseOs = 0,
  pluriempleoGross = 0,
  isPartTimeWorker = false,
  effectivePartTimePct = 100,
  jornadaCoef = 1,
  isRetroactiveOnlyInactive = false,
  hasSubsequentPeriods = false,
  subsequentPeriodNames = [],
}) {
  const minCap = Number(payrollSettings.ansesMinCap || 82287.12);
  const maxCap = Number(payrollSettings.ansesMaxCap || 2674292.72);
  const detractionBase = Number(payrollSettings.detractionBase || 7003.68);
  const pType = String(period?.periodType || 'MONTHLY').trim().toUpperCase();
  const isRetroactivePeriod = pType === 'RETROACTIVE' || pType === 'RETROACTIVO' || Boolean(isRetroactiveOnlyInactive);

  // 1. Acumulados de liquidaciones previas del mismo mes
  let priorWorkedDaysRaw = 0;
  let priorBi1 = 0;
  let priorBi2 = 0;
  let priorBi4Total = 0;
  let priorDetraction = 0;
  let priorRemunerative = 0;
  let priorHasFullSac = false;
  let priorSacPropDays = 0;
  let priorVacationDays = 0;
  const priorSettlementNames = [];

  for (const s of priorSlips || []) {
    if (!s || s.deletedAt) continue;
    const b = s.basis || {};
    const sWorked = Number(s.workedDays || 0);
    priorWorkedDaysRaw += sWorked;
    priorBi1 += Number(b.baseImponible1 || 0);
    priorBi2 += Number(b.baseImponible2 || 0);
    priorBi4Total += Number(b.baseImponible4 || 0) + Number(b.baseDifAporteOs || 0);
    priorDetraction += Number(b.detractionAmount || 0);
    priorRemunerative += Number(s.remunerativeSalary || 0);

    const pInfo = extractSacAndVacationInfo(s.items || [], s.payrollPeriod || {}, sWorked, Number(s.remunerativeSalary || 0));
    if (pInfo.hasFullSac) priorHasFullSac = true;
    priorSacPropDays += pInfo.sacPropDays;
    priorVacationDays += pInfo.vacationDays;

    const pName = s.payrollPeriod?.settlementName || `${s.payrollPeriod?.month}/${s.payrollPeriod?.year}`;
    if (pName && !priorSettlementNames.includes(pName)) {
      priorSettlementNames.push(pName);
    }
  }

  priorWorkedDaysRaw = Math.min(30, Math.max(0, Math.round(priorWorkedDaysRaw)));
  priorBi1 = round2(priorBi1);
  priorBi2 = round2(priorBi2);
  priorBi4Total = round2(priorBi4Total);
  priorDetraction = round2(priorDetraction);
  priorRemunerative = round2(priorRemunerative);

  // 2. Información de SAC y Vacaciones del recibo en curso
  const currInfo = extractSacAndVacationInfo(
    currentItems,
    period,
    currentWorkedDays,
    currentTotalRemunerative
  );

  // 3. Días acumulados y esquemas independientes del mes (Ordinario + SAC + Vacaciones)
  const effectiveCurrDays = isRetroactivePeriod ? 0 : Math.max(0, Math.min(30, Math.round(Number(currentWorkedDays || 0))));
  const totalWorkedDays = Math.min(30, priorWorkedDaysRaw + effectiveCurrDays);
  const hasFullSacMonth = priorHasFullSac || currInfo.hasFullSac;
  const totalSacPropDays = hasFullSacMonth ? 180 : Math.min(180, priorSacPropDays + currInfo.sacPropDays);
  const totalVacationDays = Math.min(30, priorVacationDays + currInfo.vacationDays);

  const ordinaryMaxCap = maxCap;
  const sacMaxCap = hasFullSacMonth
    ? round2(maxCap * 0.5)
    : (totalSacPropDays > 0 ? round2((maxCap / 360) * totalSacPropDays) : 0);
  const vacationMaxCap = totalVacationDays > 0 ? round2((maxCap / 30) * totalVacationDays) : 0;
  const totalMonthlyMaxCap = round2(ordinaryMaxCap + sacMaxCap + vacationMaxCap);

  // Piso mínimo mensual proporcional
  let ordinaryMinCap = 0;
  if (totalWorkedDays >= 30) {
    ordinaryMinCap = minCap;
  } else if (totalWorkedDays > 0) {
    ordinaryMinCap = round2(minCap * (totalWorkedDays / 30));
  }
  const sacMinCap = hasFullSacMonth
    ? round2(minCap * 0.5)
    : (totalSacPropDays > 0 ? round2((minCap / 360) * totalSacPropDays) : 0);
  const vacationMinCap = totalVacationDays > 0 ? round2((minCap / 30) * totalVacationDays) : 0;
  const effectiveMonthlyMinCap = round2(
    totalWorkedDays === 0 && (hasFullSacMonth || totalSacPropDays > 0 || totalVacationDays > 0)
      ? sacMinCap + vacationMinCap
      : Math.max(ordinaryMinCap + sacMinCap + vacationMinCap, ordinaryMinCap)
  );

  // 4. Pluriempleo opt-in (Art. 9° Ley 24.241: impacta SOLO aportes personales, nunca patronales ni detracción)
  const pluriempleoCapUsed = Math.max(0, round2(pluriempleoGross));

  const remainingMaxCapSipa = Math.max(0, round2(totalMonthlyMaxCap - priorBi1 - pluriempleoCapUsed));
  const remainingMaxCapOs = Math.max(0, round2(totalMonthlyMaxCap - priorBi4Total - pluriempleoCapUsed));

  const rawRemainingMinSipa = Math.max(0, round2(effectiveMonthlyMinCap - priorBi1));
  const rawRemainingMinOs = Math.max(0, round2(effectiveMonthlyMinCap - priorBi4Total));
  const remainingMinCapSipa = Math.min(rawRemainingMinSipa, remainingMaxCapSipa);
  const remainingMinCapOs = Math.min(rawRemainingMinOs, remainingMaxCapOs);

  const curRem = Math.max(0, round2(currentTotalRemunerative));
  const cappedBaseSipa = curRem > 0
    ? round2(Math.min(Math.max(curRem, remainingMinCapSipa), remainingMaxCapSipa))
    : 0;

  const curBaseOs = Math.max(0, round2(currentBaseOs));
  const effectiveJornadaCoef = Number(jornadaCoef || 1);
  const osFullTimeTarget =
    isPartTimeWorker && effectiveJornadaCoef > 0 && effectiveJornadaCoef < 1 && curBaseOs > 0
      ? round2(curBaseOs / effectiveJornadaCoef)
      : curBaseOs;

  const cappedBaseOsReal = curBaseOs > 0
    ? round2(Math.min(Math.max(curBaseOs, remainingMinCapOs), remainingMaxCapOs))
    : 0;
  const cappedBaseOsTotal = osFullTimeTarget > 0
    ? round2(Math.min(Math.max(osFullTimeTarget, remainingMinCapOs), remainingMaxCapOs))
    : 0;

  // 5. Detracción Art. 22 Ley 27.541 / Dec. 99/2019 (+50% SAC proporcional, con piso BI 10 >= minCap)
  const contractMod = String(employee.contractModalityCode || '001').padStart(3, '0');
  const ptRatio = resolvePartTimeDetractionRatio({
    isPartTime: isPartTimeWorker || employee.isPartTime,
    partTimePercentage: effectivePartTimePct,
    contractModality: contractMod,
  });
  const baseDetrFull = round2(detractionBase * ptRatio);

  let ordinaryDetrCap = 0;
  if (totalWorkedDays >= 30) {
    ordinaryDetrCap = baseDetrFull;
  } else if (totalWorkedDays > 0) {
    ordinaryDetrCap = round2(baseDetrFull * (totalWorkedDays / 30));
  }
  const sacDetrCap = hasFullSacMonth
    ? round2(baseDetrFull * 0.5)
    : (totalSacPropDays > 0 ? round2(baseDetrFull * 0.5 * (totalSacPropDays / 180)) : 0);
  const totalMonthlyDetractionCap = round2(ordinaryDetrCap + sacDetrCap);

  const remainingDetractionCap = isRetroactivePeriod
    ? 0
    : Math.max(0, round2(totalMonthlyDetractionCap - priorDetraction));

  // Base contribuciones SIPA actual (sin tope máximo, respetando piso acumulado)
  const minFloorForContrib = Math.max(0, round2(effectiveMonthlyMinCap - priorBi2));
  const currentBi2 = curRem > 0 ? round2(Math.max(curRem, minFloorForContrib)) : 0;

  // Respetar piso mínimo en BI 10 acumulada (Art. 4° Dec. 814/01 t.o. Ley 27.430)
  const totalBi2Accum = round2(priorBi2 + currentBi2);
  const maxDetractionAllowedByFloor = Math.max(
    0,
    round2(totalBi2Accum - effectiveMonthlyMinCap - priorDetraction)
  );
  // Si el salario actual >= minFloor, asegurar que nunca supera currentBi2 ni deja BI10 bajo piso
  const appliedDetraction = curRem > 0 && !isRetroactivePeriod
    ? Math.max(0, round2(Math.min(remainingDetractionCap, currentBi2, maxDetractionAllowedByFloor)))
    : 0;
  const currentBi10 = Math.max(0, round2(currentBi2 - appliedDetraction));

  return {
    settings: { minCap, maxCap, detractionBase },
    caps: {
      ordinaryMaxCap,
      sacMaxCap,
      vacationMaxCap,
      totalMonthlyMaxCap,
      effectiveMonthlyMinCap,
      ordinaryDetrCap,
      sacDetrCap,
      totalMonthlyDetractionCap,
      ptRatio,
    },
    prior: {
      slipsCount: (priorSlips || []).length,
      settlementNames: priorSettlementNames,
      workedDays: priorWorkedDaysRaw,
      bi1: priorBi1,
      bi2: priorBi2,
      bi4Total: priorBi4Total,
      detraction: priorDetraction,
      remunerative: priorRemunerative,
      hasFullSac: priorHasFullSac,
      sacPropDays: priorSacPropDays,
      vacationDays: priorVacationDays,
    },
    pluriempleo: {
      grossUsedForCap: pluriempleoCapUsed,
    },
    current: {
      workedDays: effectiveCurrDays,
      totalRemunerative: curRem,
      sacInfo: currInfo,
      remainingMinCapSipa,
      remainingMaxCapSipa,
      remainingMinCapOs,
      remainingMaxCapOs,
      cappedBaseSipa,
      cappedBaseOsReal,
      cappedBaseOsTotal,
      currentBi2,
      remainingDetractionCap,
      appliedDetraction,
      currentBi10,
    },
    remainingAfterCurrent: {
      maxCapSipa: Math.max(0, round2(remainingMaxCapSipa - cappedBaseSipa)),
      maxCapOs: Math.max(0, round2(remainingMaxCapOs - cappedBaseOsTotal)),
      detraction: Math.max(0, round2(remainingDetractionCap - appliedDetraction)),
    },
    warnings: {
      hasSubsequentPeriods: Boolean(hasSubsequentPeriods),
      subsequentPeriodNames: subsequentPeriodNames || [],
    },
    auditSummary: {
      totalMonthlyMaxCap,
      ordinaryMaxCap,
      sacMaxCap,
      vacationMaxCap,
      effectiveMonthlyMinCap,
      totalMonthlyDetractionCap,
      ordinaryDetrCap,
      sacDetrCap,
      priorSlipsCount: (priorSlips || []).length,
      priorSettlementNames,
      priorBi1Consumed: priorBi1,
      priorBi4Consumed: priorBi4Total,
      priorDetractionConsumed: priorDetraction,
      pluriempleoGrossUsed: pluriempleoCapUsed,
      currentBaseSipa: cappedBaseSipa,
      currentBaseOs: cappedBaseOsTotal,
      currentDetractionApplied: appliedDetraction,
      remainingMaxCapSipaAfter: Math.max(0, round2(remainingMaxCapSipa - cappedBaseSipa)),
      remainingDetractionAfter: Math.max(0, round2(remainingDetractionCap - appliedDetraction)),
      hasSubsequentPeriods: Boolean(hasSubsequentPeriods),
      subsequentPeriodNames: subsequentPeriodNames || [],
    },
  };
}

/**
 * Consolida los topes mensuales y bases F.931 para un trabajador a partir de todos sus recibos del mes
 * (Libro de Sueldos Digital Unificado Mensual ARCA).
 * Corrige: Tope SAC +50% / 120003, Tope Vacaciones 150000 por units, BI 8 SIN tope máximo y Detracción +50% SAC.
 */
export function consolidateMonthlyLsdCaps({
  employee = {},
  empSlips = [],
  payrollSettings = {},
  pluriempleoGross = 0,
}) {
  const minCap = Number(payrollSettings.ansesMinCap || 82287.12);
  const maxCap = Number(payrollSettings.ansesMaxCap || 2674292.72);
  const detractionBase = Number(payrollSettings.detractionBase || 7003.68);

  const validSlips = (empSlips || []).filter((s) => !s.deletedAt);
  const latestBasis = validSlips[validSlips.length - 1]?.basis || {};

  const isInternWithOs = Boolean(
    isInternWithOsEmployee(employee) ||
      (employee.salaryScale?.isInternOnly && (!employee.contractModalityCode || isInternWithOsEmployee(employee)))
  );
  const isIntern = Boolean(employee.salaryScale?.isInternOnly || isInternEmployee(employee));
  const isDirector = Boolean(employee.salaryScale?.isDirectorOnly || isDirectorEmployee(employee));

  const cumulativeWorkedDays = validSlips.reduce((sum, s) => sum + (Number(s.workedDays) || 0), 0);
  const consolidatedDays = Math.min(30, Math.max(0, Math.round(cumulativeWorkedDays)));

  const monthlyRemunerative = round2(
    validSlips.reduce((sum, s) => sum + Number(s.remunerativeSalary || 0), 0)
  );

  // Acumular ítems de SAC y Vacaciones desde los Registro 03 de todas las liquidaciones del mes
  let hasFullSac = false;
  let sacPropDays = 0;
  let vacationDays = 0;
  let reportedDetractionSum = 0;

  for (const s of validSlips) {
    reportedDetractionSum += Number(s.basis?.detractionAmount || 0);
    const info = extractSacAndVacationInfo(
      s.items || [],
      s.payrollPeriod || {},
      Number(s.workedDays || 0),
      Number(s.remunerativeSalary || 0)
    );
    if (info.hasFullSac) hasFullSac = true;
    sacPropDays += info.sacPropDays;
    vacationDays += info.vacationDays;
  }

  sacPropDays = hasFullSac ? 180 : Math.min(180, sacPropDays);
  vacationDays = Math.min(30, vacationDays);
  reportedDetractionSum = round2(reportedDetractionSum);

  const ordinaryMaxCap = maxCap;
  const sacMaxCap = hasFullSac
    ? round2(maxCap * 0.5)
    : (sacPropDays > 0 ? round2((maxCap / 360) * sacPropDays) : 0);
  const vacationMaxCap = vacationDays > 0 ? round2((maxCap / 30) * vacationDays) : 0;
  const effectiveMaxCap = round2(ordinaryMaxCap + sacMaxCap + vacationMaxCap);

  // Piso mínimo mensual efectivo
  let ordinaryMinCap = 0;
  if (consolidatedDays >= 30) ordinaryMinCap = minCap;
  else if (consolidatedDays > 0) ordinaryMinCap = round2(minCap * (consolidatedDays / 30));
  const sacMinCap = hasFullSac
    ? round2(minCap * 0.5)
    : (sacPropDays > 0 ? round2((minCap / 360) * sacPropDays) : 0);
  const vacMinCap = vacationDays > 0 ? round2((minCap / 30) * vacationDays) : 0;
  const effectiveMinCap = round2(
    consolidatedDays === 0 && (hasFullSac || sacPropDays > 0 || vacationDays > 0)
      ? sacMinCap + vacMinCap
      : Math.max(ordinaryMinCap + sacMinCap + vacMinCap, ordinaryMinCap)
  );

  // Pluriempleo opt-in solo reduce tope máximo de aportes personales (BI 1, BI 4, BI 5)
  const pluriempleoUsed = Math.max(0, round2(pluriempleoGross));
  const maxCapAfterPluriempleo = Math.max(0, round2(effectiveMaxCap - pluriempleoUsed));
  const effectiveFloorForPersonal = Math.min(effectiveMinCap, maxCapAfterPluriempleo);

  // Detracción máxima permitida en el mes (incluyendo +50% SAC proporcional)
  const contractMod = latestBasis.contractModality || employee.contractModalityCode || (isDirector ? '099' : (isIntern ? '027' : '001'));
  const ptRatio = resolvePartTimeDetractionRatio({
    isPartTime: employee.isPartTime,
    partTimePercentage: employee.partTimePercentage,
    contractModality: contractMod,
  });
  const baseDetrFull = round2(detractionBase * ptRatio);
  const ordinaryDetrCap =
    consolidatedDays >= 30
      ? baseDetrFull
      : (consolidatedDays > 0 ? round2(baseDetrFull * (consolidatedDays / 30)) : 0);
  const sacDetrCap = hasFullSac
    ? round2(baseDetrFull * 0.5)
    : (sacPropDays > 0 ? round2(baseDetrFull * 0.5 * (sacPropDays / 180)) : 0);
  const maxAllowedMonthlyDetraction =
    isIntern || isDirector
      ? 0
      : round2(ordinaryDetrCap + sacDetrCap);

  const bi2 = (!isIntern && !isDirector && monthlyRemunerative > 0)
    ? round2(Math.max(monthlyRemunerative, effectiveMinCap))
    : 0;
  const maxDetrByFloor = Math.max(0, round2(bi2 - effectiveMinCap));
  const maxConsolidatedDetraction = round2(Math.min(maxAllowedMonthlyDetraction, bi2, maxDetrByFloor));

  const hasExplicitBi4 = validSlips.some((s) => s.basis?.baseImponible4 !== undefined && s.basis?.baseImponible4 !== null);
  const hasExplicitBi8 = validSlips.some((s) => s.basis?.baseImponible8 !== undefined && s.basis?.baseImponible8 !== null);
  const rawMonthlyBi4 = hasExplicitBi4
    ? round2(validSlips.reduce((sum, s) => sum + Number(s.basis?.baseImponible4 ?? s.remunerativeSalary ?? 0), 0))
    : monthlyRemunerative;
  const rawMonthlyBi8 = hasExplicitBi8
    ? round2(validSlips.reduce((sum, s) => sum + Number(s.basis?.baseImponible8 ?? s.basis?.baseImponible4 ?? s.remunerativeSalary ?? 0), 0))
    : monthlyRemunerative;

  const bi1 = (!isIntern && !isDirector && monthlyRemunerative > 0)
    ? round2(Math.min(Math.max(monthlyRemunerative, effectiveFloorForPersonal), maxCapAfterPluriempleo))
    : 0;

  let bi4 = 0;
  let bi8 = 0;
  if (isIntern) {
    if (isInternWithOs && rawMonthlyBi4 > 0) {
      bi4 = round2(Math.min(Math.max(rawMonthlyBi4, effectiveFloorForPersonal), maxCapAfterPluriempleo));
      bi8 = round2(Math.max(rawMonthlyBi8, effectiveMinCap));
    }
  } else if (!isDirector && (monthlyRemunerative > 0 || rawMonthlyBi4 > 0)) {
    bi4 = rawMonthlyBi4 > 0
      ? round2(Math.min(Math.max(rawMonthlyBi4, effectiveFloorForPersonal), maxCapAfterPluriempleo))
      : 0;
    // BI 8 (Contribuciones Obra Social y FSR) SIN tope máximo (Decreto 491/2004 / Art. 16 Ley 23.660)
    bi8 = rawMonthlyBi8 > 0 ? round2(Math.max(rawMonthlyBi8, effectiveMinCap)) : 0;
  }

  return {
    isIntern,
    isInternWithOs,
    isDirector,
    cumulativeWorkedDays,
    consolidatedDays,
    monthlyRemunerative,
    hasFullSac,
    sacPropDays,
    vacationDays,
    ordinaryMaxCap,
    sacMaxCap,
    vacationMaxCap,
    effectiveMaxCap,
    maxCapAfterPluriempleo,
    effectiveMinCap,
    pluriempleoUsed,
    maxAllowedMonthlyDetraction,
    maxConsolidatedDetraction,
    reportedDetractionSum,
    bi1,
    bi2,
    bi4,
    bi8,
  };
}
