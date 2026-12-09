/**
 * Clasificador impositivo puro de conceptos y agregador acumulativo anual para
 * Impuesto a las Ganancias 4ta Categoría (Ley 27.743 / Decreto 652/2024 / RG 4003-E / RG 5531/2024).
 */

export const HABERES_TREATMENTS = new Set([
  'GRAVADO_HABITUAL',
  'GRAVADO_NO_HABITUAL',
  'SAC_REAL',
  'EXENTO_O_NO_ALCANZADO',
]);

export const DEDUCTION_TREATMENTS = new Set([
  'DEDUCCION_LEY_OBLIGATORIA',
  'NO_COMPUTABLE_GANANCIAS',
]);

export const ALL_INCOME_TAX_TREATMENTS = new Set([
  ...HABERES_TREATMENTS,
  ...DEDUCTION_TREATMENTS,
]);

export function round2(val) {
  const num = Number(val || 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function isValidIncomeTaxTreatmentForType(type, treatment) {
  const normType = String(type || '').trim().toUpperCase();
  const normTreat = String(treatment || '').trim().toUpperCase();
  if (!normTreat) return false;
  if (normType === 'REMUNERATIVE' || normType === 'NON_REMUNERATIVE') {
    return HABERES_TREATMENTS.has(normTreat);
  }
  if (normType === 'DEDUCTION') {
    return DEDUCTION_TREATMENTS.has(normTreat);
  }
  if (normType === 'AUXILIARY') {
    return normTreat === 'NO_COMPUTABLE_GANANCIAS';
  }
  return false;
}

/**
 * Resuelve la tipificación impositiva por defecto para un concepto según su tipo,
 * código ARCA LSD, tipo de liquidación y flag de embargo judicial.
 */
export function resolveDefaultIncomeTaxTreatment(concept = {}) {
  const explicit = String(concept.incomeTaxTreatment || '').trim().toUpperCase();
  if (explicit && isValidIncomeTaxTreatmentForType(concept.type, explicit)) {
    return explicit;
  }

  const type = String(concept.type || '').trim().toUpperCase();
  const arca = String(concept.arcaConceptCode || '').trim();
  const code = String(concept.code || '').trim().toUpperCase();
  const periodType = String(concept.periodType || '').trim().toUpperCase();

  if (type === 'AUXILIARY') {
    return 'NO_COMPUTABLE_GANANCIAS';
  }

  if (type === 'DEDUCTION') {
    if (concept.isEmbargo || arca === '810012' || arca === '820000') {
      return 'NO_COMPUTABLE_GANANCIAS';
    }
    const statutoryArca = new Set(['810000', '810001', '810002', '810004', '810009']);
    if (statutoryArca.has(arca) || /(6001|6002|6003|6004|6009)$/.test(code)) {
      return 'DEDUCCION_LEY_OBLIGATORIA';
    }
    return 'NO_COMPUTABLE_GANANCIAS';
  }

  if (type === 'REMUNERATIVE') {
    if (
      ['120000', '120001', '120002', '120003'].includes(arca) ||
      ['SAC', 'SAC_1', 'SAC_2'].includes(periodType)
    ) {
      return 'SAC_REAL';
    }
    return 'GRAVADO_HABITUAL';
  }

  if (type === 'NON_REMUNERATIVE') {
    if (
      ['520011', '520014', '550000', '551000', '520002', '820000'].includes(arca) ||
      ['FI4010', 'FI4011', 'FI5014', 'FI5011', 'AN4001', 'SU5200', 'SU1001', 'SU4002'].includes(code)
    ) {
      return 'EXENTO_O_NO_ALCANZADO';
    }
    return 'GRAVADO_NO_HABITUAL';
  }

  return 'GRAVADO_HABITUAL';
}

function classifyExemptF1359Bucket(item = {}, concept = null) {
  const arca = String(item.arcaConceptCode || concept?.arcaConceptCode || '').trim();
  const code = String(item.conceptCode || concept?.code || '').trim().toUpperCase();
  const name = String(item.conceptName || concept?.name || '').toUpperCase();

  if (
    ['520011', '520014'].includes(arca) ||
    ['FI4010', 'FI4011', 'FI5014', 'FI5011'].includes(code) ||
    /245|247|248|ANTIG[UÜ]EDAD|INDEMNIZ/.test(name)
  ) {
    return 'INDEMNIZACIONES';
  }
  if (/ASIGNACI[OÓ]N\s+FAMILIAR|PRENATAL|MATERNIDAD/.test(name) || arca.startsWith('7')) {
    return 'ASIGNACIONES_FAMILIARES';
  }
  if (arca === '551000' || code === 'SU4002' || /UNIFORME|INDUMENTARIA|EQUIPAMIENTO|CAPACITACI/.test(name)) {
    return 'INDUMENTARIA_Y_CAPACITACION';
  }
  return 'OTROS_EXENTOS';
}

/**
 * Consolida los recibos (`PaySlip` + `PaySlipItem`) de un trabajador desde enero hasta `targetMonth`
 * aplicando las reglas de Habitual, No Habitual prorrateable (>= 20% o por opción), SAC real vs 1/12
 * sin doble cómputo, Exentos/No Alcanzados (F.1359 Reg. 04) y depuración de Deducciones de Ley.
 */
export function aggregateEmployeeYearSlipsForIncomeTax({
  paySlips = [],
  targetMonth,
  conceptsById = new Map(),
  conceptsByCode = new Map(),
  settlementTypeMap = new Map(),
  nonHabitualThresholdPct = 0.20,
  prorateNonHabitualUnder20 = false,
  isFinalTermination = false,
}) {
  const mTarget = Math.max(1, Math.min(12, Number(targetMonth || 1)));

  const habitualByMonth = new Array(13).fill(0);
  const nonHabitualRawByMonth = new Array(13).fill(0);
  const sacRealByMonth = new Array(13).fill(0);
  const exemptByMonth = new Array(13).fill(0);
  const legalDedRegularByMonth = new Array(13).fill(0);
  const legalDedSacByMonth = new Array(13).fill(0);

  const nonHabitualItemsByMonth = Array.from({ length: 13 }, () => []);
  const exemptBuckets = {
    INDEMNIZACIONES: 0,
    ASIGNACIONES_FAMILIARES: 0,
    INDUMENTARIA_Y_CAPACITACION: 0,
    OTROS_EXENTOS: 0,
  };
  const conceptAggMap = new Map();
  let hasFinalSlipInTargetMonth = false;
  let eligibleSlipsCount = 0;

  const touchConceptEntry = ({ concept, item, treatment, month }) => {
    const code = String(item.conceptCode || concept?.code || 'SIN_COD').trim().toUpperCase();
    const key = `${code}::${treatment}`;
    if (!conceptAggMap.has(key)) {
      conceptAggMap.set(key, {
        conceptId: item.conceptId || concept?.id || null,
        code,
        name: item.conceptName || concept?.name || code,
        type: item.type || concept?.type || 'REMUNERATIVE',
        arcaConceptCode: item.arcaConceptCode || concept?.arcaConceptCode || null,
        treatment,
        totalPaid: 0,
        imputedToTarget: 0,
        deferredBalance: 0,
        firstSemesterAmount: 0,
        secondSemesterAmount: 0,
        months: new Set(),
      });
    }
    const entry = conceptAggMap.get(key);
    entry.months.add(month);
    return entry;
  };

  for (const slip of paySlips || []) {
    if (!slip || slip.deletedAt) continue;
    const pMonth = Number(slip.payrollPeriod?.month || 0);
    if (!pMonth || pMonth < 1 || pMonth > mTarget) continue;

    const pTypeCode = String(slip.payrollPeriod?.periodType || 'MONTHLY').trim().toUpperCase();
    const stCfg = settlementTypeMap?.get(pTypeCode);
    if (stCfg && stCfg.appliesStatutoryDeductions === false) {
      continue;
    }

    eligibleSlipsCount += 1;
    const isFinalSlip = pTypeCode === 'FINAL' || pTypeCode === 'LIQUIDACION_FINAL' || Boolean(stCfg?.triggersEmployeeTermination);
    if (pMonth === mTarget && isFinalSlip) {
      hasFinalSlipInTargetMonth = true;
    }
    const isSacPeriod = pTypeCode.startsWith('SAC');

    const items = Array.isArray(slip.items) ? slip.items : [];
    if (items.length > 0) {
      for (const item of items) {
        if (!item) continue;
        const itemType = String(item.type || '').toUpperCase();
        if (itemType === 'AUXILIARY' || itemType === 'EMPLOYER_CONTRIBUTION') continue;

        const amt = round2(Number(item.amount || 0));
        if (amt === 0) continue;

        const concept =
          (item.conceptId && conceptsById.get(item.conceptId)) ||
          (item.conceptCode && conceptsByCode.get(String(item.conceptCode).trim().toUpperCase())) ||
          null;

        const treatment = concept
          ? resolveDefaultIncomeTaxTreatment(concept)
          : resolveDefaultIncomeTaxTreatment({
              code: item.conceptCode,
              name: item.conceptName,
              type: itemType,
              arcaConceptCode: item.arcaConceptCode,
              periodType: pTypeCode,
            });

        const entry = touchConceptEntry({ concept, item, treatment, month: pMonth });
        entry.totalPaid = round2(entry.totalPaid + amt);
        if (pMonth <= 6) entry.firstSemesterAmount = round2(entry.firstSemesterAmount + amt);
        else entry.secondSemesterAmount = round2(entry.secondSemesterAmount + amt);

        if (itemType === 'DEDUCTION') {
          if (treatment === 'DEDUCCION_LEY_OBLIGATORIA') {
            if (isSacPeriod) {
              legalDedSacByMonth[pMonth] = round2(legalDedSacByMonth[pMonth] + amt);
            } else {
              legalDedRegularByMonth[pMonth] = round2(legalDedRegularByMonth[pMonth] + amt);
            }
            entry.imputedToTarget = round2(entry.imputedToTarget + amt);
          }
          continue;
        }

        if (treatment === 'GRAVADO_HABITUAL') {
          habitualByMonth[pMonth] = round2(habitualByMonth[pMonth] + amt);
          entry.imputedToTarget = round2(entry.imputedToTarget + amt);
        } else if (treatment === 'GRAVADO_NO_HABITUAL') {
          nonHabitualRawByMonth[pMonth] = round2(nonHabitualRawByMonth[pMonth] + amt);
          nonHabitualItemsByMonth[pMonth].push({ entry, amt });
        } else if (treatment === 'SAC_REAL') {
          sacRealByMonth[pMonth] = round2(sacRealByMonth[pMonth] + amt);
          entry.imputedToTarget = round2(entry.imputedToTarget + amt);
        } else {
          // EXENTO_O_NO_ALCANZADO
          exemptByMonth[pMonth] = round2(exemptByMonth[pMonth] + amt);
          entry.imputedToTarget = round2(entry.imputedToTarget + amt);
          const bucket = classifyExemptF1359Bucket(item, concept);
          exemptBuckets[bucket] = round2(exemptBuckets[bucket] + amt);
        }
      }
    } else {
      // Fallback controlado para recibos históricos sin pay_slip_items
      const rem = round2(Number(slip.remunerativeSalary || 0));
      const ded = round2(Number(slip.totalDeductions || 0));
      if (isSacPeriod) {
        sacRealByMonth[pMonth] = round2(sacRealByMonth[pMonth] + rem);
        legalDedSacByMonth[pMonth] = round2(legalDedSacByMonth[pMonth] + ded);
      } else {
        habitualByMonth[pMonth] = round2(habitualByMonth[pMonth] + rem);
        legalDedRegularByMonth[pMonth] = round2(legalDedRegularByMonth[pMonth] + ded);
      }
    }
  }

  const effectiveFinal = Boolean(isFinalTermination || hasFinalSlipInTargetMonth);

  // Prorrateo de No Habituales mes por mes (RG 4003 Anexo II Ap. B)
  // nhImputedPerCalendarMonth[k] = suma de cuotas no habituales que inciden en el mes k (para 1/12 SAC)
  const nhImputedPerCalendarMonth = new Array(13).fill(0);
  let nonHabitualProratedAccumulated = 0;
  let nonHabitualDeferredBalance = 0;
  const nonHabitualGrossMonth = round2(nonHabitualRawByMonth[mTarget]);
  let nonHabitualImputedMonth = 0;

  for (let m = 1; m <= mTarget; m++) {
    const hab = round2(habitualByMonth[m]);
    const rawNH = round2(nonHabitualRawByMonth[m]);
    if (rawNH === 0) continue;

    const belowThreshold = hab > 0 && Math.abs(rawNH) < hab * nonHabitualThresholdPct;
    const bypassProration =
      m === 12 || effectiveFinal || (belowThreshold && !prorateNonHabitualUnder20);

    let imputedToTarget = 0;
    let deferred = 0;
    let imputedInTarget = 0;

    if (bypassProration) {
      imputedToTarget = rawNH;
      deferred = 0;
      nhImputedPerCalendarMonth[m] = round2(nhImputedPerCalendarMonth[m] + rawNH);
      imputedInTarget = m === mTarget ? rawNH : 0;
    } else {
      const totalInstallments = 13 - m;
      const perInstallment = round2(rawNH / totalInstallments);

      if (mTarget === 12 || effectiveFinal) {
        const priorElapsed = Math.max(0, mTarget - m);
        const priorImputed = round2(perInstallment * priorElapsed);
        for (let k = m; k < mTarget; k++) {
          nhImputedPerCalendarMonth[k] = round2(nhImputedPerCalendarMonth[k] + perInstallment);
        }
        const accelerated = round2(rawNH - priorImputed);
        nhImputedPerCalendarMonth[mTarget] = round2(nhImputedPerCalendarMonth[mTarget] + accelerated);
        imputedToTarget = rawNH;
        deferred = 0;
        imputedInTarget = accelerated;
      } else {
        const elapsed = mTarget - m + 1;
        imputedToTarget = round2(Math.min(Math.abs(rawNH), Math.abs(perInstallment * elapsed)) * Math.sign(rawNH));
        deferred = round2(rawNH - imputedToTarget);
        for (let k = m; k <= mTarget; k++) {
          nhImputedPerCalendarMonth[k] = round2(nhImputedPerCalendarMonth[k] + perInstallment);
        }
        imputedInTarget = perInstallment;
      }
    }

    nonHabitualProratedAccumulated = round2(nonHabitualProratedAccumulated + imputedToTarget);
    nonHabitualDeferredBalance = round2(nonHabitualDeferredBalance + deferred);
    nonHabitualImputedMonth = round2(nonHabitualImputedMonth + imputedInTarget);

    // Distribuir proporcionalmente imputedToTarget y deferred sobre los conceptos no habituales de ese mes
    const monthItems = nonHabitualItemsByMonth[m];
    let allocatedImp = 0;
    let allocatedDef = 0;
    for (let i = 0; i < monthItems.length; i++) {
      const { entry, amt } = monthItems[i];
      const isLast = i === monthItems.length - 1;
      const ratio = rawNH !== 0 ? amt / rawNH : 0;
      const partImp = isLast ? round2(imputedToTarget - allocatedImp) : round2(imputedToTarget * ratio);
      const partDef = isLast ? round2(deferred - allocatedDef) : round2(deferred * ratio);
      allocatedImp = round2(allocatedImp + partImp);
      allocatedDef = round2(allocatedDef + partDef);
      entry.imputedToTarget = round2(entry.imputedToTarget + partImp);
      entry.deferredBalance = round2(entry.deferredBalance + partDef);
    }
  }

  // Totales habituales y no habituales hasta targetMonth
  let priorMonthsHabitual = 0;
  let priorMonthsNhImputed = 0;
  for (let m = 1; m < mTarget; m++) {
    priorMonthsHabitual = round2(priorMonthsHabitual + habitualByMonth[m]);
    priorMonthsNhImputed = round2(priorMonthsNhImputed + nhImputedPerCalendarMonth[m]);
  }
  const currentMonthHabitual = round2(habitualByMonth[mTarget]);
  const currentMonthGross = round2(currentMonthHabitual + nonHabitualImputedMonth);
  const priorMonthsGross = round2(priorMonthsHabitual + priorMonthsNhImputed);
  const accumulatedHabitualGross = round2(priorMonthsHabitual + currentMonthHabitual);

  // Deducciones de ley depuradas (1..targetMonth)
  let priorMonthsLegalDeductions = 0;
  for (let m = 1; m < mTarget; m++) {
    priorMonthsLegalDeductions = round2(
      priorMonthsLegalDeductions + legalDedRegularByMonth[m] + legalDedSacByMonth[m]
    );
  }
  const currentMonthLegalDeductions = round2(
    legalDedRegularByMonth[mTarget] + legalDedSacByMonth[mTarget]
  );
  const accumulatedLegalDeductions = round2(
    priorMonthsLegalDeductions + currentMonthLegalDeductions
  );

  // SAC Semestre 1 (m=1..6) y Semestre 2 (m=7..12): el SAC real sustituye el 1/12 acumulado del semestre
  let gravadoSem1 = 0;
  let dedRegSem1 = 0;
  let actualSacFirstSemester = 0;
  for (let m = 1; m <= Math.min(6, mTarget); m++) {
    gravadoSem1 = round2(gravadoSem1 + habitualByMonth[m] + nhImputedPerCalendarMonth[m]);
    dedRegSem1 = round2(dedRegSem1 + legalDedRegularByMonth[m]);
    actualSacFirstSemester = round2(actualSacFirstSemester + sacRealByMonth[m]);
  }

  let gravadoSem2 = 0;
  let dedRegSem2 = 0;
  let actualSacSecondSemester = 0;
  for (let m = 7; m <= mTarget; m++) {
    gravadoSem2 = round2(gravadoSem2 + habitualByMonth[m] + nhImputedPerCalendarMonth[m]);
    dedRegSem2 = round2(dedRegSem2 + legalDedRegularByMonth[m]);
    actualSacSecondSemester = round2(actualSacSecondSemester + sacRealByMonth[m]);
  }

  const hasRealSacSem1 = actualSacFirstSemester > 0;
  const hasRealSacSem2 = actualSacSecondSemester > 0;

  const sacEffectiveSem1 = hasRealSacSem1 ? actualSacFirstSemester : round2(gravadoSem1 / 12);
  const dedSacEffectiveSem1 = hasRealSacSem1 ? 0 : round2(dedRegSem1 / 12);

  const sacEffectiveSem2 = mTarget >= 7
    ? (hasRealSacSem2 ? actualSacSecondSemester : round2(gravadoSem2 / 12))
    : 0;
  const dedSacEffectiveSem2 = mTarget >= 7
    ? (hasRealSacSem2 ? 0 : round2(dedRegSem2 / 12))
    : 0;

  const actualSacAccumulated = round2(actualSacFirstSemester + actualSacSecondSemester);
  const sacProjectedAccumulated = round2(sacEffectiveSem1 + sacEffectiveSem2);
  const sacProjectedLegalDeductions = round2(dedSacEffectiveSem1 + dedSacEffectiveSem2);

  const sacProjectedMonth = mTarget <= 6
    ? (hasRealSacSem1 ? round2(sacRealByMonth[mTarget] || actualSacFirstSemester) : round2(currentMonthGross / 12))
    : (hasRealSacSem2 ? round2(sacRealByMonth[mTarget] || actualSacSecondSemester) : round2(currentMonthGross / 12));

  let exemptGrossAccumulated = 0;
  for (let m = 1; m <= mTarget; m++) {
    exemptGrossAccumulated = round2(exemptGrossAccumulated + exemptByMonth[m]);
  }

  const itemsBreakdown = Array.from(conceptAggMap.values()).map((entry) => ({
    conceptId: entry.conceptId,
    code: entry.code,
    name: entry.name,
    type: entry.type,
    arcaConceptCode: entry.arcaConceptCode,
    treatment: entry.treatment,
    totalPaid: entry.totalPaid,
    imputedToTarget: entry.imputedToTarget,
    deferredBalance: entry.deferredBalance,
    firstSemesterAmount: entry.firstSemesterAmount,
    secondSemesterAmount: entry.secondSemesterAmount,
    months: Array.from(entry.months).sort((a, b) => a - b),
  }));

  return {
    eligibleSlipsCount,
    hasFinalSlipInTargetMonth,
    effectiveFinal,
    currentMonthGross,
    priorMonthsGross,
    accumulatedHabitualGross,
    nonHabitualGrossMonth,
    nonHabitualImputedMonth,
    nonHabitualProratedAccumulated,
    nonHabitualDeferredBalance,
    exemptGrossAccumulated,
    exemptBuckets,
    actualSacFirstSemester,
    actualSacSecondSemester,
    actualSacAccumulated,
    sacProjectedMonth,
    sacProjectedAccumulated,
    sacProjectedLegalDeductions,
    currentMonthLegalDeductions,
    priorMonthsLegalDeductions,
    accumulatedLegalDeductions,
    conceptBreakdown: {
      version: 1,
      targetMonth: mTarget,
      prorateNonHabitualUnder20: Boolean(prorateNonHabitualUnder20),
      effectiveFinal,
      summary: {
        accumulatedHabitualGross,
        nonHabitualGrossMonth,
        nonHabitualProratedAccumulated,
        nonHabitualDeferredBalance,
        actualSacFirstSemester,
        actualSacSecondSemester,
        actualSacAccumulated,
        sacProjectedAccumulated,
        exemptGrossAccumulated,
        accumulatedLegalDeductions,
      },
      exemptBuckets,
      items: itemsBreakdown,
    },
  };
}
