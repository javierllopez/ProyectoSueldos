import { ensureTenantPayrollSchema } from '../../../services/tenantProvisioner.service.js';
import {
  calculateEmployeePayroll,
  buildPayrollIndices,
  evaluateMatrix,
  buildEmployerContributionAuditItems,
} from '../payroll.calculator.js';
import { traceFormulaEvaluation } from '../formulaEvaluator.js';
import { validateConceptFormula } from '../formulaValidator.js';
import {
  getPayrollSettings,
  resolveSettlementTypeConfig,
} from './conceptsAndRules.service.js';
import { loadSameMonthCapsAndPluriempleo } from './monthlyCapsLoader.service.js';

function createHttpError(message, status = 400) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function extractNumericOrderFromCode(code) {
  if (!code) return null;
  const match = String(code).trim().match(/(\d{4})/);
  if (match) return parseInt(match[1], 10);
  const parsed = parseInt(String(code).replace(/\D/g, ''), 10);
  return Number.isNaN(parsed) ? null : parsed;
}

function getEffectiveOrderRank(concept) {
  if (concept.calculationOrder !== undefined && concept.calculationOrder !== null) {
    return Number(concept.calculationOrder);
  }
  const codeNum = extractNumericOrderFromCode(concept.code);
  if (codeNum !== null) return codeNum;
  if (concept.type === 'AUXILIARY') return 50;
  if (concept.type === 'DEDUCTION') return 200;
  return 100;
}

function buildVirtualPeriod() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  return {
    id: null,
    year,
    month,
    periodType: 'MONTHLY',
    settlementName: `Simulación Virtual ${String(month).padStart(2, '0')}/${year}`,
    settlementNumber: 1,
    status: 'DRAFT',
    startDate: new Date(year, month - 1, 1),
    endDate: new Date(year, month, 0),
    liquidationDate: new Date(year, month, 0),
    fiscalPeriod: null,
  };
}

/**
 * Carga el contexto completo de un colaborador y una liquidación únicamente mediante lectura
 * en base de datos (sin ninguna mutación ni transacción de escritura).
 */
export async function loadEmployeeSimulationContext(
  tenantPrisma,
  { periodId = null, employeeId, draftNovelties = [] }
) {
  await ensureTenantPayrollSchema(tenantPrisma);

  if (!employeeId) {
    throw createHttpError('Debe seleccionar un colaborador para simular o depurar', 400);
  }

  const employee = await tenantPrisma.employee.findFirst({
    where: { id: employeeId, deletedAt: null },
    include: {
      department: true,
      jobPosition: true,
      healthInsurance: true,
      union: true,
      mutual: true,
      salaryScale: {
        include: {
          periods: {
            orderBy: { validFrom: 'asc' },
          },
        },
      },
      workShift: true,
      relatives: {
        where: { deletedAt: null },
        include: { kinship: true },
      },
      assignedConcepts: {
        where: {
          isActive: true,
          concept: { deletedAt: null, isActive: true },
        },
        include: { concept: true },
      },
    },
  });

  if (!employee) {
    throw createHttpError('Colaborador no encontrado en la empresa activa', 404);
  }

  let period = null;
  if (periodId) {
    period = await tenantPrisma.payrollPeriod.findUnique({
      where: { id: periodId },
      include: { fiscalPeriod: true },
    });
    if (!period) {
      throw createHttpError('Liquidación no encontrada', 404);
    }
  } else {
    period = await tenantPrisma.payrollPeriod.findFirst({
      where: { status: { in: ['OPEN', 'DRAFT', 'CALCULATED'] } },
      include: { fiscalPeriod: true },
      orderBy: [{ year: 'desc' }, { month: 'desc' }, { settlementNumber: 'desc' }],
    });
    if (!period) {
      period = await tenantPrisma.payrollPeriod.findFirst({
        include: { fiscalPeriod: true },
        orderBy: [{ year: 'desc' }, { month: 'desc' }, { settlementNumber: 'desc' }],
      });
    }
    if (!period) {
      period = buildVirtualPeriod();
    }
  }

  const [payrollSettings, settlementTypeConfig, allConcepts, allMatrices, allFixedValues, allSalaryScales] = await Promise.all([
    getPayrollSettings(tenantPrisma),
    resolveSettlementTypeConfig(tenantPrisma, period.periodType),
    tenantPrisma.concept.findMany({
      where: { isActive: true, deletedAt: null },
      include: { matrix: true },
    }),
    tenantPrisma.payrollMatrix.findMany({
      where: { isActive: true, deletedAt: null },
    }),
    tenantPrisma.payrollFixedValue.findMany({
      where: { isActive: true, deletedAt: null },
    }),
    tenantPrisma.salaryScale.findMany({
      where: { deletedAt: null },
      include: {
        periods: {
          orderBy: { validFrom: 'asc' },
        },
      },
    }),
  ]);

  const dbNovelties = period.id
    ? await tenantPrisma.periodNovelty.findMany({
        where: { payrollPeriodId: period.id, employeeId },
        include: { concept: true },
      })
    : [];

  let dbWorkedDaysOverride = null;
  const conceptsByCode = new Map(allConcepts.map((c) => [String(c.code).trim().toUpperCase(), c]));
  const itemsByCode = new Map();

  for (const dn of dbNovelties) {
    const code = String(dn.concept?.code || '').trim().toUpperCase();
    if (!code) continue;
    itemsByCode.set(code, {
      conceptCode: code,
      conceptName: dn.concept?.name || code,
      type: dn.concept?.type || 'REMUNERATIVE',
      units: dn.units !== null && dn.units !== undefined ? Number(dn.units) : undefined,
      amount: dn.amount !== null && dn.amount !== undefined ? Number(dn.amount) : undefined,
      adjustmentPeriod: dn.adjustmentPeriod || null,
      notes: dn.notes || null,
      source: 'DB',
    });
    if (code === 'DIAS_TRABAJADOS' && dn.units !== null && dn.units !== undefined) {
      dbWorkedDaysOverride = Number(dn.units);
    }
  }

  if (period.id && tenantPrisma.finalSettlementWorksheet?.findFirst) {
    try {
      const ws = await tenantPrisma.finalSettlementWorksheet.findFirst({
        where: { payrollPeriodId: period.id, employeeId },
        select: { workedDaysForLsd: true },
      });
      if (dbWorkedDaysOverride === null && ws?.workedDaysForLsd !== null && ws?.workedDaysForLsd !== undefined) {
        dbWorkedDaysOverride = Number(ws.workedDaysForLsd);
      }
    } catch (_) {
      // Tolerancia en entornos sin hoja de liquidación final
    }
  }

  // Fusión What-If 100% en memoria
  const removedNoveltyCodes = [];
  for (const draft of draftNovelties || []) {
    const code = String(draft?.conceptCode || '').trim().toUpperCase();
    if (!code) continue;

    if (draft.remove === true) {
      if (itemsByCode.has(code)) {
        itemsByCode.delete(code);
      }
      removedNoveltyCodes.push(code);
      continue;
    }

    const catalogConcept = conceptsByCode.get(code);
    const existed = itemsByCode.has(code);
    itemsByCode.set(code, {
      conceptCode: code,
      conceptName: catalogConcept?.name || itemsByCode.get(code)?.conceptName || code,
      type: catalogConcept?.type || itemsByCode.get(code)?.type || 'REMUNERATIVE',
      units: draft.units !== undefined && draft.units !== null ? Number(draft.units) : undefined,
      amount: draft.amount !== undefined && draft.amount !== null ? Number(draft.amount) : undefined,
      adjustmentPeriod: null,
      notes: draft.notes || 'Simulación What-If en memoria',
      source: existed ? 'WHAT_IF_OVERRIDE' : 'WHAT_IF_NEW',
    });
  }

  const activeNovelties = Array.from(itemsByCode.values());
  const inputItems = activeNovelties.map((n) => ({
    conceptCode: n.conceptCode,
    units: n.units,
    amount: n.amount,
    adjustmentPeriod: n.adjustmentPeriod,
    notes: n.notes,
  }));

  const historicalSlips = await tenantPrisma.paySlip.findMany({
    where: {
      employeeId,
      ...(period.id ? { payrollPeriodId: { not: period.id } } : {}),
      deletedAt: null,
      payrollPeriod: {
        OR: [
          { year: { lt: period.year } },
          { year: period.year, month: { lte: period.month } },
        ],
      },
    },
    include: {
      payrollPeriod: true,
      items: true,
    },
    orderBy: [
      { payrollPeriod: { year: 'desc' } },
      { payrollPeriod: { month: 'desc' } },
      { payrollPeriod: { settlementNumber: 'desc' } },
    ],
  });

  const activeEmbargoesList = await tenantPrisma.employeeEmbargo.findMany({
    where: {
      employeeId,
      status: 'ACTIVE',
    },
    include: {
      concepts: {
        include: {
          concept: {
            select: { id: true, code: true, name: true, periodType: true },
          },
        },
      },
    },
    orderBy: [{ priorityOrder: 'asc' }, { createdAt: 'asc' }],
  });

  const allEmbargoConceptIds = [...new Set(
    activeEmbargoesList.flatMap((e) => (e.concepts || []).map((c) => c.conceptId))
  )];

  let priorEmbargoDeductions = [];
  if (allEmbargoConceptIds.length > 0) {
    priorEmbargoDeductions = await tenantPrisma.paySlipItem.findMany({
      where: {
        conceptId: { in: allEmbargoConceptIds },
        paySlip: {
          employeeId,
          ...(period.id ? { payrollPeriodId: { not: period.id } } : {}),
          deletedAt: null,
        },
      },
      select: {
        conceptId: true,
        amount: true,
      },
    });
  }

  const priorMap = new Map();
  for (const it of priorEmbargoDeductions) {
    priorMap.set(it.conceptId, (priorMap.get(it.conceptId) || 0) + Number(it.amount || 0));
  }

  const appliesStatutoryDeductions = settlementTypeConfig
    ? settlementTypeConfig.appliesStatutoryDeductions !== false
    : true;

  const empEmbargoes = appliesStatutoryDeductions
    ? activeEmbargoesList.map((emb) => {
        let priorAccumulated = 0;
        const conceptIds = new Set();
        const conceptCodes = new Set();
        for (const c of emb.concepts || []) {
          conceptIds.add(c.conceptId);
          if (c.concept?.code) conceptCodes.add(c.concept.code);
          if (priorMap.has(c.conceptId)) {
            priorAccumulated += priorMap.get(c.conceptId);
          }
        }
        const totalAmount = emb.hasCap && emb.totalAmount !== null ? Number(emb.totalAmount) : null;
        const remainingBalance = emb.hasCap && totalAmount !== null
          ? Math.max(0, Number((totalAmount - priorAccumulated).toFixed(2)))
          : null;
        return {
          id: emb.id,
          employeeId: emb.employeeId,
          caseTitle: emb.caseTitle,
          court: emb.court,
          hasCap: emb.hasCap,
          totalAmount,
          priorAccumulated,
          remainingBalance,
          currentDeducted: 0,
          conceptIds,
          conceptCodes,
        };
      })
    : [];

  const payrollIndices = buildPayrollIndices({
    allConcepts,
    allMatrices,
    allFixedValues,
    allSalaryScales,
    period,
  });

  let monthlyCapInput = null;
  if (appliesStatutoryDeductions) {
    const capBatch = await loadSameMonthCapsAndPluriempleo(tenantPrisma, {
      period,
      employeeIds: [employeeId],
    });
    const subNames = capBatch.subsequentPeriodsByEmp.get(employeeId) || [];
    monthlyCapInput = {
      priorSlips: capBatch.priorSlipsByEmp.get(employeeId) || [],
      pluriempleoGross: capBatch.pluriempleoByEmp.get(employeeId) || 0,
      hasSubsequentPeriods: subNames.length > 0,
      subsequentPeriodNames: subNames,
    };
  }

  return {
    employee,
    period,
    payrollSettings,
    settlementTypeConfig,
    allConcepts,
    allMatrices,
    allFixedValues,
    allSalaryScales,
    payrollIndices,
    inputItems,
    activeNovelties,
    removedNoveltyCodes,
    dbWorkedDaysOverride,
    historicalSlips,
    empEmbargoes,
    appliesStatutoryDeductions,
    monthlyCapInput,
  };
}

/**
 * Simula el recibo de sueldo completo de un colaborador 100% en memoria (zero-write),
 * incluyendo Sección 2 (contribuciones patronales Art. 140 inc. j LCT) y escenarios What-If.
 */
export async function simulateEmployeePaySlipInMemory(
  tenantPrisma,
  periodId,
  employeeId,
  { draftNovelties = [], workedDaysOverride = null } = {}
) {
  const ctx = await loadEmployeeSimulationContext(tenantPrisma, {
    periodId,
    employeeId,
    draftNovelties,
  });

  const effectiveWorkedDaysOverride =
    workedDaysOverride !== undefined && workedDaysOverride !== null && String(workedDaysOverride).trim() !== ''
      ? Number(workedDaysOverride)
      : ctx.dbWorkedDaysOverride;

  const calculation = calculateEmployeePayroll({
    employee: ctx.employee,
    period: ctx.period,
    settlementTypeConfig: ctx.settlementTypeConfig,
    payrollSettings: ctx.payrollSettings,
    inputItems: ctx.inputItems,
    allConcepts: ctx.allConcepts,
    allMatrices: ctx.allMatrices,
    allFixedValues: ctx.allFixedValues,
    allSalaryScales: ctx.allSalaryScales,
    indices: ctx.payrollIndices,
    historicalData: { slips: ctx.historicalSlips },
    activeEmbargoes: ctx.empEmbargoes,
    workedDaysOverride: effectiveWorkedDaysOverride,
    isRetroactiveOnlyInactive: Boolean(
      ctx.employee.status !== 'ACTIVE' &&
      ctx.settlementTypeConfig?.allowsRetroactives === true &&
      String(ctx.period?.periodType || '').toUpperCase() !== 'FINAL'
    ),
    monthlyCapInput: ctx.monthlyCapInput,
    returnDebugContext: false,
  });

  const employerContribItems = buildEmployerContributionAuditItems(
    {
      ...calculation.totals,
      f931Basis: calculation.basis,
    },
    ctx.payrollSettings
  );

  const isClosed =
    ctx.period.status === 'CLOSED' || ctx.period.fiscalPeriod?.status === 'CLOSED';
  const hasWhatIf =
    (Array.isArray(draftNovelties) && draftNovelties.length > 0) ||
    (workedDaysOverride !== undefined && workedDaysOverride !== null && String(workedDaysOverride).trim() !== '');

  const warnings = [];
  if (isClosed) {
    warnings.push({
      level: 'info',
      code: 'PERIOD_CLOSED_READONLY',
      message: 'Liquidación cerrada: simulación provisoria de solo lectura (no permite guardar ni modificar recibos oficiales).',
    });
  }
  if (hasWhatIf) {
    warnings.push({
      level: 'warning',
      code: 'WHAT_IF_ACTIVE',
      message: 'Simulación con novedades temporales What-If en memoria: los cambios todavía no fueron guardados en la base de datos.',
    });
  }
  if (Number(calculation.totals.netSalary || 0) < 0) {
    warnings.push({
      level: 'danger',
      code: 'NEGATIVE_NET_SALARY',
      message: 'Neto provisorio negativo (< $0,00): el Libro de Sueldos Digital (ARCA) bloqueará el cierre si se liquida con saldo negativo.',
    });
  } else if (Number(calculation.totals.netSalary || 0) === 0 && Number(calculation.totals.grossSalary || 0) > 0) {
    warnings.push({
      level: 'warning',
      code: 'ZERO_NET_SALARY',
      message: 'Neto provisorio en $0,00 con haberes devengados.',
    });
  }
  if (
    Number(calculation.totals.grossSalary || 0) > 0 &&
    Number(calculation.totals.totalDeductions || 0) / Number(calculation.totals.grossSalary || 1) > 0.35
  ) {
    warnings.push({
      level: 'warning',
      code: 'HIGH_DEDUCTION_RATIO',
      message: 'Las retenciones superan el 35% del bruto total (verificar tope de descuentos Art. 133 LCT y embargos).',
    });
  }
  if (ctx.monthlyCapInput?.hasSubsequentPeriods) {
    warnings.push({
      level: 'warning',
      code: 'SUBSEQUENT_PERIOD_OUTDATED',
      message: `Existen liquidaciones posteriores en el mismo mes (${(ctx.monthlyCapInput.subsequentPeriodNames || []).join(', ')}). Si modificás esta liquidación deberás recalcular las posteriores.`,
    });
  }

  return {
    isSimulation: true,
    persisted: false,
    canPersist: Boolean(ctx.period.id && !isClosed),
    legalDisclaimer:
      'SIMULACIÓN PROVISORIA EN MEMORIA — SIN EFECTO LIBERATORIO NI VALIDEZ PROBATORIA DE PAGO (ARTS. 138–142 y 260 LCT)',
    simulatedAt: new Date().toISOString(),
    period: {
      id: ctx.period.id,
      year: ctx.period.year,
      month: ctx.period.month,
      periodType: ctx.period.periodType,
      settlementName: ctx.period.settlementName,
      settlementNumber: ctx.period.settlementNumber,
      status: ctx.period.status,
      fiscalStatus: ctx.period.fiscalPeriod?.status || null,
    },
    employee: {
      id: ctx.employee.id,
      fileNumber: ctx.employee.fileNumber,
      firstName: ctx.employee.firstName,
      lastName: ctx.employee.lastName,
      cuil: ctx.employee.cuil,
      status: ctx.employee.status,
      hireDate: ctx.employee.hireDate,
      departmentName: ctx.employee.department?.name || null,
      jobPositionName: ctx.employee.jobPosition?.name || null,
      basicSalary: Number(ctx.employee.basicSalary || 0),
    },
    summary: {
      remunerativeSalary: calculation.totals.totalRemunerative,
      nonRemunerative: calculation.totals.totalNonRemunerative,
      grossSalary: calculation.totals.grossSalary,
      totalDeductions: calculation.totals.totalDeductions,
      netSalary: calculation.totals.netSalary,
      netSalaryWords: calculation.totals.netSalaryWords,
      totalEmployerContrib: calculation.totals.totalEmployerContrib,
      totalLaborCost: calculation.totals.totalLaborCost,
    },
    employerContributions: calculation.employerContributions,
    employerContribItems,
    basis: calculation.basis,
    percentages: calculation.percentages,
    workedDays: calculation.workedDays,
    workedHours: calculation.workedHours,
    capAudit: calculation.capAudit || null,
    items: calculation.items,
    activeNovelties: ctx.activeNovelties,
    removedNoveltyCodes: ctx.removedNoveltyCodes,
    warnings,
  };
}

function buildFormulaLegalHints(formulaText, calculationType) {
  const hints = [];
  const f = String(formulaText || '').toUpperCase();

  if (f.includes('MEJOR_SEMESTRE') || f.includes('MEJOR_6M')) {
    hints.push('Art. 122 LCT (SAC): 50% de la mayor remuneración mensual devengada por todo concepto dentro del semestre correspondiente.');
  }
  if (f.includes('PROM_6M') || f.includes('PROM_12M') || f.includes('VACACIONES') || f.includes('155')) {
    hints.push('Art. 155 LCT (Vacaciones): Las remuneraciones variables deben promediarse sobre los últimos 6 o 12 meses a opción del trabajador.');
  }
  if (f.includes('HORAS') || f.includes('ES_JORNADA_PARCIAL') || f.includes('COEFICIENTE_JORNADA')) {
    hints.push('Arts. 92 ter y 201 LCT: Recargo 50% días comunes / 100% sábados después 13hs, domingos y feriados; jornada parcial sujeta a proporcionalidad.');
  }
  if (f.includes('TOPE_MAX') || f.includes('TOPE_ANSES') || f.includes('BASE_OBRA_SOCIAL')) {
    hints.push('Art. 9 Ley 24.241 y Ley 23.660: Verificar topes mínimo/máximo previsionales ANSES y base jornada completa en Obra Social.');
  }
  if (f.includes('DIF_ANIOS') || f.includes('ANTIGUEDAD')) {
    hints.push('Art. 18 y 245 LCT: Tener presente el cómputo de antigüedad efectiva y fechas de ingreso/egreso del legajo.');
  }
  if (calculationType === 'MATRIX') {
    hints.push('Evaluación por Matriz: Verificar que el rango o clave exacta coincida con la escala convencional vigente.');
  }

  return hints;
}

/**
 * Depura una fórmula (o matriz) en el Editor de Conceptos utilizando un Colaborador Real
 * y un Período Real, pre-calculando en memoria los conceptos previos según calculationOrder.
 */
export async function debugConceptFormulaWithEmployee(tenantPrisma, payload = {}) {
  const {
    formula = '',
    conceptCode = '',
    conceptName = '',
    type = 'REMUNERATIVE',
    calculationType = 'FORMULA',
    calculationOrder = null,
    matrixId = null,
    employeeId,
    periodId = null,
    testUnits = null,
    testAmount = null,
  } = payload;

  const ctx = await loadEmployeeSimulationContext(tenantPrisma, {
    periodId,
    employeeId,
    draftNovelties: [],
  });

  const cleanCode = String(conceptCode || '').trim().toUpperCase();
  const targetOrder =
    calculationOrder !== undefined && calculationOrder !== null && String(calculationOrder).trim() !== ''
      ? Number(calculationOrder)
      : getEffectiveOrderRank({ code: cleanCode, type });

  const validation = calculationType === 'FORMULA'
    ? validateConceptFormula({
        formula,
        conceptCode: cleanCode,
        type,
        calculationOrder: targetOrder,
        allConcepts: ctx.allConcepts,
        fixedValues: ctx.allFixedValues,
        matrices: ctx.allMatrices,
        salaryScales: ctx.allSalaryScales,
      })
    : { isValid: true, errors: [], warnings: [], referencedConcepts: [] };

  // Pre-cálculo contextual de conceptos previos según calculationOrder (Opción 2A)
  const targetIsDeduction = String(type || '').toUpperCase() === 'DEDUCTION';
  const targetCodeNum = extractNumericOrderFromCode(cleanCode) ?? targetOrder;

  const priorConcepts = ctx.allConcepts.filter((c) => {
    const cCode = String(c.code || '').trim().toUpperCase();
    if (cleanCode && cCode === cleanCode) return false;

    const cIsDeduction = String(c.type || '').toUpperCase() === 'DEDUCTION';
    if (!targetIsDeduction && cIsDeduction) return false;
    if (targetIsDeduction && !cIsDeduction) return true;

    const cOrder = getEffectiveOrderRank(c);
    if (cOrder !== targetOrder) return cOrder < targetOrder;

    const cNum = extractNumericOrderFromCode(cCode) ?? cOrder;
    if (cNum !== targetCodeNum) return cNum < targetCodeNum;

    return cleanCode ? cCode.localeCompare(cleanCode) < 0 : true;
  });

  const priorResult = calculateEmployeePayroll({
    employee: ctx.employee,
    period: ctx.period,
    settlementTypeConfig: ctx.settlementTypeConfig,
    payrollSettings: ctx.payrollSettings,
    inputItems: ctx.inputItems,
    allConcepts: priorConcepts,
    allMatrices: ctx.allMatrices,
    allFixedValues: ctx.allFixedValues,
    allSalaryScales: ctx.allSalaryScales,
    indices: ctx.payrollIndices,
    historicalData: { slips: ctx.historicalSlips },
    activeEmbargoes: ctx.empEmbargoes,
    workedDaysOverride: ctx.dbWorkedDaysOverride,
    monthlyCapInput: ctx.monthlyCapInput,
    returnDebugContext: true,
  });

  const evalContext = {
    ...(priorResult.debugContext || {}),
    CURRENT_CONCEPT_CODE: cleanCode || 'PREVIEW',
    CURRENT_PERIOD: ctx.period,
    TOPE_ANSES_MAX: priorResult.debugContext?.TOPE_ANSES_MAX ?? Number(ctx.payrollSettings?.ansesMaxCap || 2674292.72),
    TOPE_ANSES_MIN: priorResult.debugContext?.TOPE_ANSES_MIN ?? Number(ctx.payrollSettings?.ansesMinCap || 82287.12),
    conceptUnitsMap: new Map(priorResult.debugContext?.conceptUnitsMap || []),
  };

  // Inyectar novedad de prueba opcional (testUnits / testAmount)
  if (testUnits !== undefined && testUnits !== null && String(testUnits).trim() !== '') {
    const uVal = Number(testUnits);
    evalContext.CANTIDAD = uVal;
    evalContext.UNIDADES = uVal;
    evalContext.HORAS = uVal;
    evalContext.PROPIO_VALOR = uVal;
    evalContext.PORCENTAJE = uVal / 100;
    evalContext.PORCENTAJE_ENTERO = uVal;
    if (cleanCode) {
      evalContext.conceptUnitsMap.set(cleanCode, uVal);
      evalContext[`${cleanCode}_CANTIDAD`] = uVal;
      evalContext[`${cleanCode}_UNIDADES`] = uVal;
    }
  }
  if (testAmount !== undefined && testAmount !== null && String(testAmount).trim() !== '') {
    const aVal = Number(testAmount);
    evalContext.IMPORTE = aVal;
    evalContext.MONTO = aVal;
    evalContext.VALOR_NOVEDAD = aVal;
    evalContext.VALOR_BASE = aVal;
    evalContext.VALOR_DEFECTO = aVal;
    evalContext.DEFECTO = aVal;
  }

  let trace = {
    rawFormula: String(formula || '').trim(),
    substitutedExpression: '0',
    result: 0,
    tokensTrace: [],
    functionSteps: [],
  };

  if (calculationType === 'MATRIX' && matrixId) {
    const targetMatrix =
      ctx.payrollIndices.matricesMap.get(matrixId) ||
      ctx.allMatrices.find((m) => m.id === matrixId) ||
      null;
    if (targetMatrix) {
      const matRes = evaluateMatrix(targetMatrix, evalContext);
      const inputVar = targetMatrix.inputConceptCode || targetMatrix.keyVariable || 'DRIVER';
      const driverVal = evalContext[inputVar] !== undefined ? evalContext[inputVar] : 0;
      const numericVal = Number(matRes?.value !== undefined ? matRes.value : matRes) || 0;
      let finalResult = numericVal;
      let expr = `${numericVal}`;
      if (matRes?.isPercentage) {
        const baseVal = Number(evalContext[inputVar]) || Number(evalContext.BASICO) || 0;
        finalResult = Math.round(baseVal * (numericVal / 100) * 100) / 100;
        expr = `${baseVal} * ${numericVal}%`;
      }
      trace = {
        rawFormula: `[MATRIZ:${targetMatrix.code}]`,
        substitutedExpression: expr,
        result: finalResult,
        tokensTrace: [
          {
            token: inputVar,
            category: 'MATRIX_DRIVER',
            value: driverVal,
            detail: `Variable de entrada de matriz "${targetMatrix.name}"`,
            occurrences: 1,
          },
        ],
        functionSteps: [
          {
            step: 1,
            fn: 'MATRIZ',
            rawCall: `MATRIZ(${targetMatrix.code}, ${inputVar}=${driverVal})`,
            detail: matRes?.isPercentage ? `Tramo porcentual ${numericVal}% sobre base` : `Valor directo de matriz`,
            result: finalResult,
          },
        ],
      };
    }
  } else if (formula && String(formula).trim()) {
    try {
      trace = traceFormulaEvaluation(
        formula,
        evalContext,
        { slips: ctx.historicalSlips },
        (matrixKey, mCtx) => {
          const mat = ctx.payrollIndices.findMatrix(matrixKey);
          if (!mat) return 0;
          const matRes = evaluateMatrix(mat, mCtx);
          return Number(matRes?.value !== undefined ? matRes.value : matRes) || 0;
        },
        (fixedKey) => ctx.payrollIndices.findFixedValue(fixedKey),
        (scaleKey) => {
          const s = ctx.payrollIndices.findSalaryScale(scaleKey);
          return s !== null && s !== undefined ? s : 0;
        }
      );
    } catch (evalErr) {
      validation.isValid = false;
      validation.errors = [...(validation.errors || []), evalErr.message || 'Error evaluando la expresión'];
    }
  }

  return {
    isValid: validation.isValid,
    validation,
    concept: {
      code: cleanCode || null,
      name: conceptName || null,
      type,
      calculationType,
      calculationOrder: targetOrder,
    },
    employee: {
      id: ctx.employee.id,
      fileNumber: ctx.employee.fileNumber,
      fullName: `${ctx.employee.lastName}, ${ctx.employee.firstName}`,
      cuil: ctx.employee.cuil,
      basicSalary: Number(ctx.employee.basicSalary || 0),
    },
    period: {
      id: ctx.period.id,
      settlementName: ctx.period.settlementName,
      year: ctx.period.year,
      month: ctx.period.month,
      status: ctx.period.status,
    },
    precalculatedCount: priorResult.items.length,
    precalculatedSummary: {
      totalRemunerative: priorResult.totals.totalRemunerative,
      totalNonRemunerative: priorResult.totals.totalNonRemunerative,
      totalDeductions: priorResult.totals.totalDeductions,
    },
    rawFormula: trace.rawFormula,
    substitutedExpression: trace.substitutedExpression,
    result: trace.result,
    tokensTrace: trace.tokensTrace,
    functionSteps: trace.functionSteps,
    legalHints: buildFormulaLegalHints(formula, calculationType),
    legalDisclaimer: 'DEPURACIÓN EN MEMORIA — NO MODIFICA CONCEPTOS NI PERSISTE RECIBOS.',
  };
}
