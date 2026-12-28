/**
 * Motor de cálculo acumulativo del Impuesto a las Ganancias Cuarta Categoría
 * Conforme a Ley 27.743 y RG AFIP/ARCA 4003/2017
 */

/**
 * Calcula la liquidación mensual acumulativa de Impuesto a las Ganancias para un empleado.
 * 
 * @param {object} params
 * @param {object} params.employee - Datos del empleado con sus familiares
 * @param {number} params.fiscalYear - Año fiscal
 * @param {number} params.month - Mes a liquidar (1..12)
 * @param {number} params.currentMonthGross - Haberes remunerativos del mes actual
 * @param {number} params.priorMonthsGross - Haberes remunerativos acumulados de meses anteriores
 * @param {number} params.currentMonthLegalDeductions - Deducciones de ley del mes actual
 * @param {number} params.priorMonthsLegalDeductions - Deducciones de ley acumuladas de meses anteriores
 * @param {number} params.actualSacAmount - SAC real liquidado en el mes (si es mes 6 o 12)
 * @param {number} params.priorSacProjectedAccumulated - 1/12 acumulada en meses anteriores
 * @param {Array}  params.otherIncomes - Otros empleos del período fiscal hasta el mes actual
 * @param {Array}  params.generalDeductions - Deducciones generales del período hasta el mes actual
 * @param {Array}  params.paymentsOnAccount - Pagos a cuenta del período hasta el mes actual
 * @param {object} params.taxTable - Tabla oficial Art. 30 para (fiscalYear, month)
 * @param {Array}  params.taxScales - Escala oficial Art. 94 para (fiscalYear, month)
 * @param {Array}  params.generalLimits - Límites de deducciones generales del año
 * @param {number} params.priorMonthsWithheldTax - Retenciones ya practicadas en meses anteriores del año
 */
export function calculateEmployeeIncomeTax({
  employee,
  fiscalYear,
  month,
  currentMonthGross = 0,
  priorMonthsGross = 0,
  currentMonthLegalDeductions = 0,
  priorMonthsLegalDeductions = 0,
  actualSacAmount = 0,
  priorSacProjectedAccumulated = 0,
  nonHabitualGrossMonth = 0,
  nonHabitualProratedAccumulated = 0,
  nonHabitualDeferredBalance = 0,
  exemptGrossAccumulated = 0,
  actualSacFirstSemester = 0,
  actualSacSecondSemester = 0,
  actualSacAccumulated = null,
  sacProjectedMonthOverride = null,
  sacProjectedAccumulatedOverride = null,
  sacProjectedLegalDeductionsOverride = null,
  applySpecialDeductionTwelfth = true,
  otherIncomes = [],
  generalDeductions = [],
  paymentsOnAccount = [],
  taxTable,
  taxScales = [],
  generalLimits = [],
  priorMonthsWithheldTax = 0,
}) {
  const isSacMonth = month === 6 || month === 12;

  // 1. Ganancia Bruta del Empleo Principal (Habitual + No Habitual Imputado)
  const accumulatedGrossPrincipal = Math.round((priorMonthsGross + currentMonthGross) * 100) / 100;

  // Prorrateo doceava parte de SAC vs SAC Real sin doble cómputo (RG 4003 Anexo II Ap. C)
  let sacProjectedMonth = 0;
  let sacProjectedAccumulated = 0;

  if (sacProjectedAccumulatedOverride !== null && sacProjectedAccumulatedOverride !== undefined) {
    sacProjectedAccumulated = Math.round(Number(sacProjectedAccumulatedOverride || 0) * 100) / 100;
    sacProjectedMonth =
      sacProjectedMonthOverride !== null && sacProjectedMonthOverride !== undefined
        ? Math.round(Number(sacProjectedMonthOverride || 0) * 100) / 100
        : Math.round((currentMonthGross / 12) * 100) / 100;
  } else if (isSacMonth) {
    // En mes de SAC real, sustituye la proyección 1/12 del semestre correspondiente
    sacProjectedMonth = actualSacAmount;
    sacProjectedAccumulated =
      actualSacAmount > 0 && month === 6
        ? actualSacAmount
        : priorSacProjectedAccumulated + actualSacAmount;
  } else {
    // En meses normales, se adiciona la doceava parte del mes
    sacProjectedMonth = Math.round((currentMonthGross / 12) * 100) / 100;
    sacProjectedAccumulated = priorSacProjectedAccumulated + sacProjectedMonth;
  }

  // 2. Otros Empleos (Pluriempleo)
  let otherEmployersGross = 0;
  let otherEmployersLegalDeductions = 0;
  let otherEmployersPriorWithholding = 0;

  for (const oi of otherIncomes) {
    if (oi.month <= month) {
      otherEmployersGross += Number(oi.grossIncome || 0);
      otherEmployersLegalDeductions +=
        Number(oi.pensionContrib || 0) +
        Number(oi.healthInsuranceContrib || 0) +
        Number(oi.unionContrib || 0);
      otherEmployersPriorWithholding += Number(oi.withheldTax || 0);
    }
  }

  // Total Bruto Acumulado Gravado
  const totalGrossAccumulated =
    accumulatedGrossPrincipal + sacProjectedAccumulated + otherEmployersGross;

  // 3. Deducciones de Ley (Seguridad Social depuradas)
  const principalLegalDeductions = priorMonthsLegalDeductions + currentMonthLegalDeductions;
  // Prorrateo 1/12 de aportes sobre SAC proyectado (solo para semestres sin SAC real abonado)
  const sacProjectedLegalDeductions =
    sacProjectedLegalDeductionsOverride !== null && sacProjectedLegalDeductionsOverride !== undefined
      ? Math.round(Number(sacProjectedLegalDeductionsOverride || 0) * 100) / 100
      : (!isSacMonth ? Math.round((currentMonthLegalDeductions / 12) * 100) / 100 : 0);

  const totalLegalDeductions =
    principalLegalDeductions +
    sacProjectedLegalDeductions +
    otherEmployersLegalDeductions;

  // Ganancia Neta antes de Deducciones Generales y Art. 30
  const netIncomeBeforeDeductions = Math.max(0, totalGrossAccumulated - totalLegalDeductions);

  // 4. Deducciones Generales con Topes
  const mniAccumulated = Number(taxTable?.nonTaxableMinimum || 0);
  let totalGeneralDeductions = 0;
  const appliedGeneralDeductions = [];

  // Mapear límites
  const limitsMap = {};
  for (const lim of generalLimits) {
    limitsMap[lim.code] = lim;
  }

  // Agrupar deducciones generales por deductionType antes de aplicar el tope acumulado (RG 4003 Anexo II)
  const groupedGeneral = new Map();
  for (const d of generalDeductions) {
    if (d.month && Number(d.month) > month) continue; // Si es de un mes posterior, no aplica aún
    const type = d.deductionType;
    const amount = Number(d.amount || 0);
    if (!groupedGeneral.has(type)) {
      groupedGeneral.set(type, { totalDeclared: 0, items: [] });
    }
    const bucket = groupedGeneral.get(type);
    bucket.totalDeclared += amount;
    bucket.items.push({ d, amount });
  }

  // MED-12 (RG 4003 Anexo II Ap. D incs. c y g / Art. 85 LIG / F.1359 V.2.0):
  // Evaluar en 2 pasadas: primero todas las deducciones generales NO sujetas al 5%;
  // luego aplicar el tope del 5% sobre la ganancia neta acumulada restante (antes de Art. 30 y de los propios conceptos del 5%).
  const FIVE_PERCENT_TYPES = new Set(['HONORARIOS_MEDICOS', 'PREPAGA', 'DONACIONES']);
  const firstPassEntries = [];
  const secondPassEntries = [];
  for (const entry of groupedGeneral.entries()) {
    if (FIVE_PERCENT_TYPES.has(entry[0])) {
      secondPassEntries.push(entry);
    } else {
      firstPassEntries.push(entry);
    }
  }

  const pushProratedDeduction = (type, bucket, declaredTotal, allowedTotal) => {
    totalGeneralDeductions += allowedTotal;
    let distributed = 0;
    bucket.items.forEach(({ d, amount }, idx) => {
      let itemAllowed = 0;
      if (idx === bucket.items.length - 1) {
        itemAllowed = Math.max(0, Math.round((allowedTotal - distributed) * 100) / 100);
      } else if (declaredTotal > 0) {
        itemAllowed = Math.round((allowedTotal * (amount / declaredTotal)) * 100) / 100;
        distributed += itemAllowed;
      }
      appliedGeneralDeductions.push({
        deductionType: type,
        declaredAmount: amount,
        allowedAmount: itemAllowed,
        providerName: d.providerName,
        notes: d.notes,
      });
    });
  };

  for (const [type, bucket] of firstPassEntries) {
    const declaredTotal = Math.round(bucket.totalDeclared * 100) / 100;
    let allowedTotal = declaredTotal;

    if (type === 'CAJA_PREVISIONAL' || type === 'INDUMENTARIA') {
      allowedTotal = declaredTotal;
    } else if (type === 'VIATICOS' || type === 'GASTOS_EDUCATIVOS') {
      const cap = Math.round(mniAccumulated * 0.40 * 100) / 100;
      allowedTotal = Math.min(declaredTotal, cap);
    } else if (type === 'ALQUILER_INQUILINO') {
      const tenPercent = Math.round(declaredTotal * 0.10 * 100) / 100;
      allowedTotal = Math.min(tenPercent, mniAccumulated);
    } else if (type === 'ALQUILER_DUENO') {
      allowedTotal = Math.round(declaredTotal * 0.10 * 100) / 100;
    } else if (type === 'DOMESTICO') {
      allowedTotal = Math.min(declaredTotal, mniAccumulated);
    } else if (type === 'SEGURO_VIDA' || type === 'SEGURO_RETIRO') {
      const annualCap = Number(limitsMap[type]?.limitValue || 198049.94);
      const monthlyCap = Math.round(((annualCap * month) / 12) * 100) / 100;
      allowedTotal = Math.min(declaredTotal, monthlyCap);
    } else if (type === 'HIPOTECARIO') {
      const annualCap = Number(limitsMap[type]?.limitValue || 20000.00);
      const monthlyCap = Math.round(((annualCap * month) / 12) * 100) / 100;
      allowedTotal = Math.min(declaredTotal, monthlyCap);
    } else if (type === 'SEPELIO') {
      const annualCap = Number(limitsMap[type]?.limitValue || 996.23);
      const monthlyCap = Math.round(((annualCap * month) / 12) * 100) / 100;
      allowedTotal = Math.min(declaredTotal, monthlyCap);
    }

    pushProratedDeduction(type, bucket, declaredTotal, allowedTotal);
  }

  const netBaseFor5Pct = Math.max(0, netIncomeBeforeDeductions - totalGeneralDeductions);
  const fivePercentCap = Math.round(netBaseFor5Pct * 0.05 * 100) / 100;

  for (const [type, bucket] of secondPassEntries) {
    const declaredTotal = Math.round(bucket.totalDeclared * 100) / 100;
    let allowedTotal = declaredTotal;
    if (type === 'HONORARIOS_MEDICOS') {
      const baseComputable = Math.round(declaredTotal * 0.40 * 100) / 100;
      allowedTotal = Math.min(baseComputable, fivePercentCap);
    } else if (type === 'PREPAGA' || type === 'DONACIONES') {
      allowedTotal = Math.min(declaredTotal, fivePercentCap);
    }
    pushProratedDeduction(type, bucket, declaredTotal, allowedTotal);
  }

  // 5. Cargas de Familia y Deducciones Personales del Art. 30
  let spouseDeductionAmount = 0;
  let childDeductionAmount = 0;
  let disabledChildDeductionAmount = 0;
  const familyDeductionDetails = [];

  const relatives = employee.relatives || [];
  for (const r of relatives) {
    if (r.deletedAt) continue;
    if (!r.appliesIncomeTax) continue;

    // Verificar vigencia mensual acumulada (prorrateo sobre 1..month)
    const fromM = Math.max(1, Number(r.validFromMonth || 1));
    const toM = Math.min(12, Number(r.validToMonth || 12));
    if (fromM > month || toM < 1) continue;

    const pct = (Number(r.deductionPercentage) || 100) / 100;
    const birthDate = r.birthDate ? new Date(r.birthDate) : null;
    const birthYear = birthDate && !Number.isNaN(birthDate.getTime()) ? birthDate.getUTCFullYear() : null;
    const birthMonth = birthDate && !Number.isNaN(birthDate.getTime()) ? birthDate.getUTCMonth() + 1 : null;

    if (r.incomeTaxDeductionType === 'SPOUSE') {
      if (r.hasNoIncomeOrBelowMni !== false) {
        const activeMonths = Math.max(0, Math.min(month, toM) - fromM + 1);
        const ratio = month > 0 ? activeMonths / month : 0;
        if (ratio > 0) {
          const val = Math.round(Number(taxTable?.spouseDeduction || 0) * pct * ratio * 100) / 100;
          spouseDeductionAmount += val;
          familyDeductionDetails.push({
            relativeId: r.id,
            name: `${r.lastName}, ${r.firstName}`,
            type: 'SPOUSE',
            amount: val,
          });
        }
      }
    } else if (r.incomeTaxDeductionType === 'DISABLED_CHILD' || r.isDisability) {
      let effectiveStart = fromM;
      if (birthYear !== null) {
        if (birthYear > fiscalYear || (birthYear === fiscalYear && birthMonth > month)) continue;
        if (birthYear === fiscalYear) effectiveStart = Math.max(effectiveStart, birthMonth);
      }
      const activeMonths = Math.max(0, Math.min(month, toM) - effectiveStart + 1);
      const ratio = month > 0 ? activeMonths / month : 0;
      if (ratio > 0) {
        const val = Math.round(Number(taxTable?.disabledChildDeduction || 0) * pct * ratio * 100) / 100;
        disabledChildDeductionAmount += val;
        familyDeductionDetails.push({
          relativeId: r.id,
          name: `${r.lastName}, ${r.firstName}`,
          type: 'DISABLED_CHILD',
          amount: val,
        });
      }
    } else if (r.incomeTaxDeductionType === 'CHILD') {
      // Art. 30 inc. b LIG & RG 4003 Anexo II: computable desde el mes de nacimiento inclusive hasta el mes inclusive en que cumple 18 años
      let effectiveStart = fromM;
      let effectiveEnd = Math.min(month, toM);
      if (birthYear !== null && birthMonth !== null) {
        const turns18Year = birthYear + 18;
        if (birthYear > fiscalYear || (birthYear === fiscalYear && birthMonth > month)) continue;
        if (turns18Year < fiscalYear) continue;
        if (birthYear === fiscalYear) effectiveStart = Math.max(effectiveStart, birthMonth);
        if (turns18Year === fiscalYear) effectiveEnd = Math.min(effectiveEnd, birthMonth);
      }
      const activeMonths = Math.max(0, effectiveEnd - effectiveStart + 1);
      const ratio = month > 0 ? activeMonths / month : 0;
      if (ratio > 0) {
        const val = Math.round(Number(taxTable?.childDeduction || 0) * pct * ratio * 100) / 100;
        childDeductionAmount += val;
        familyDeductionDetails.push({
          relativeId: r.id,
          name: `${r.lastName}, ${r.firstName}`,
          type: 'CHILD',
          amount: val,
        });
      }
    }
  }

  const specialDeductionAmount = Number(taxTable?.specialDeduction || 0);
  // Deducción Especial Adicional Doceava Parte (Art. 30 LIG reformado por Ley 27.743)
  const specialDeductionTwelfth =
    applySpecialDeductionTwelfth && specialDeductionAmount > 0
      ? Math.round(
          ((mniAccumulated +
            specialDeductionAmount +
            spouseDeductionAmount +
            childDeductionAmount +
            disabledChildDeductionAmount) /
            12) *
            100
        ) / 100
      : 0;
  const totalPersonalDeductions =
    mniAccumulated +
    specialDeductionAmount +
    spouseDeductionAmount +
    childDeductionAmount +
    disabledChildDeductionAmount +
    specialDeductionTwelfth;

  // 6. Base Imponible Acumulada
  const netTaxableIncomeAccumulated = Math.max(
    0,
    totalGrossAccumulated - totalLegalDeductions - totalGeneralDeductions - totalPersonalDeductions
  );

  // 7. Impuesto Determinado Acumulado (Escala Art. 94)
  let determinedTaxAccumulated = 0;
  let appliedStep = null;

  if (netTaxableIncomeAccumulated > 0 && taxScales.length > 0) {
    const scalesSorted = [...taxScales].sort((a, b) => a.step - b.step);

    for (const scale of scalesSorted) {
      const from = Number(scale.fromAmount);
      const to = scale.toAmount !== null ? Number(scale.toAmount) : Infinity;

      if (netTaxableIncomeAccumulated > from) {
        if (netTaxableIncomeAccumulated <= to || to === Infinity) {
          const excess = netTaxableIncomeAccumulated - from;
          const rate = Number(scale.ratePercentage) / 100;
          const fixed = Number(scale.fixedAmount);
          determinedTaxAccumulated = Math.round((fixed + excess * rate) * 100) / 100;
          appliedStep = scale.step;
          break;
        }
      }
    }
  }

  // 8. Pagos a Cuenta Acumulados
  let paymentsOnAccountAccumulated = 0;
  for (const p of paymentsOnAccount) {
    if (p.month <= month) {
      paymentsOnAccountAccumulated += Number(p.amount);
    }
  }

  const taxAfterPayments = Math.max(
    0,
    determinedTaxAccumulated - paymentsOnAccountAccumulated
  );

  // 9. Retenciones de meses previos
  const totalPriorWithheld = priorMonthsWithheldTax + otherEmployersPriorWithholding;

  // 10. Saldo a Retener o Reintegrar en el Mes
  const netMonthlyWithholding = Math.round((taxAfterPayments - totalPriorWithheld) * 100) / 100;

  return {
    employeeId: employee.id,
    fiscalYear,
    month,
    currentMonthGross,
    accumulatedGross: Math.round(accumulatedGrossPrincipal * 100) / 100,
    sacProjectedMonth,
    sacProjectedAccumulated: Math.round(sacProjectedAccumulated * 100) / 100,
    nonHabitualGrossMonth: Math.round(Number(nonHabitualGrossMonth || 0) * 100) / 100,
    nonHabitualProratedAccumulated: Math.round(Number(nonHabitualProratedAccumulated || 0) * 100) / 100,
    nonHabitualDeferredBalance: Math.round(Number(nonHabitualDeferredBalance || 0) * 100) / 100,
    exemptGrossAccumulated: Math.round(Number(exemptGrossAccumulated || 0) * 100) / 100,
    actualSacFirstSemester: Math.round(Number(actualSacFirstSemester || 0) * 100) / 100,
    actualSacSecondSemester: Math.round(Number(actualSacSecondSemester || 0) * 100) / 100,
    actualSacAccumulated:
      actualSacAccumulated !== null && actualSacAccumulated !== undefined
        ? Math.round(Number(actualSacAccumulated || 0) * 100) / 100
        : Math.round((Number(actualSacFirstSemester || 0) + Number(actualSacSecondSemester || 0)) * 100) / 100,
    specialDeductionTwelfth,
    otherEmployersGross: Math.round(otherEmployersGross * 100) / 100,
    totalGrossAccumulated: Math.round(totalGrossAccumulated * 100) / 100,
    legalDeductionsAccumulated: Math.round(totalLegalDeductions * 100) / 100,
    generalDeductionsAccumulated: Math.round(totalGeneralDeductions * 100) / 100,
    appliedGeneralDeductions,
    personalDeductionsAccumulated: Math.round(totalPersonalDeductions * 100) / 100,
    familyDeductionDetails,
    netTaxableIncomeAccumulated: Math.round(netTaxableIncomeAccumulated * 100) / 100,
    appliedScaleStep: appliedStep,
    determinedTaxAccumulated,
    paymentsOnAccountAccumulated,
    priorMonthsWithheldTax: Math.round(totalPriorWithheld * 100) / 100,
    netMonthlyWithholding,
    isWithholding: netMonthlyWithholding > 0,
    isRefund: netMonthlyWithholding < 0,
    refundAmount: netMonthlyWithholding < 0 ? Math.abs(netMonthlyWithholding) : 0,
    withholdingAmount: netMonthlyWithholding > 0 ? netMonthlyWithholding : 0,
  };
}
