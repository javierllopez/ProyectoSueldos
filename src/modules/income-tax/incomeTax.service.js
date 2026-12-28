import crypto from 'crypto';
import { ensureTenantIncomeTaxSchema } from '../../services/tenantProvisioner.service.js';
import { calculateEmployeeIncomeTax } from './incomeTax.calculator.js';
import {
  aggregateEmployeeYearSlipsForIncomeTax,
  round2,
} from './incomeTaxClassification.calculator.js';
import {
  seedIncomeTaxDefaultsForYear,
  getIncomeTaxTableByPeriod,
  listIncomeTaxScales,
  listGeneralDeductionLimits,
} from './incomeTaxTable.service.js';
import {
  getSettlementTypeMap,
  resolveSettlementTypeConfig,
} from '../payroll/services/conceptsAndRules.service.js';

/**
 * Ejecuta la liquidación mensual acumulativa de Impuesto a las Ganancias Cuarta Categoría.
 */
export async function calculateMonthlyIncomeTax(
  tenantPrisma,
  {
    fiscalYear,
    month,
    settlementType = 'MONTHLY',
    employeeIds = null,
    description = null,
    prorateNonHabitualUnder20 = false,
  }
) {
  await ensureTenantIncomeTaxSchema(tenantPrisma);

  const year = parseInt(fiscalYear, 10);
  const targetMonth = parseInt(month, 10);

  // 0. Rechazar recálculo inmediato si la liquidación impositiva o el período fiscal del mes ya fueron cerrados
  const [fiscalPeriod, existingSettlement] = await Promise.all([
    tenantPrisma.payrollFiscalPeriod?.findUnique
      ? tenantPrisma.payrollFiscalPeriod.findUnique({
          where: { year_month: { year, month: targetMonth } },
        })
      : Promise.resolve(null),
    tenantPrisma.incomeTaxSettlement.findUnique({
      where: {
        fiscalYear_month_settlementType: {
          fiscalYear: year,
          month: targetMonth,
          settlementType,
        },
      },
    }),
  ]);
  let settlement = existingSettlement;
  if (fiscalPeriod?.status === 'CLOSED' || settlement?.status === 'CLOSED') {
    const error = new Error(`La liquidación de Ganancias ${targetMonth}/${year} (${settlementType}) pertenece a un período cerrado y no puede recalcularse`);
    error.status = 400;
    throw error;
  }

  // 1. Asegurar tablas impositivas
  await seedIncomeTaxDefaultsForYear(tenantPrisma, year);
  const taxTable = await getIncomeTaxTableByPeriod(tenantPrisma, year, targetMonth);
  if (!taxTable) {
    const error = new Error(`No se encontró la tabla de deducciones del Art. 30 para ${targetMonth}/${year}`);
    error.status = 400;
    throw error;
  }

  const taxScales = await listIncomeTaxScales(tenantPrisma, { year, month: targetMonth });
  const generalLimits = await listGeneralDeductionLimits(tenantPrisma, { year });

  // 2. Obtener empleados a evaluar
  const whereEmp = { deletedAt: null };
  if (employeeIds && Array.isArray(employeeIds) && employeeIds.length > 0) {
    whereEmp.id = { in: employeeIds };
  }

  const employees = await tenantPrisma.employee.findMany({
    where: whereEmp,
    include: {
      salaryScale: true,
      relatives: {
        where: { deletedAt: null },
        include: { kinship: true },
      },
    },
  });

  // 3. Resolver o preparar ID de IncomeTaxSettlement (las mutaciones se ejecutan dentro de $transaction al finalizar el cálculo)
  const settlementId = settlement ? settlement.id : crypto.randomUUID();
  const isNewSettlement = !settlement;

  const settlementTypeMap = await getSettlementTypeMap(tenantPrisma);

  // Carga Batch O(1) de recibos con ítems, catálogo de conceptos, detalles previos, pluriempleo, deducciones y pagos a cuenta
  const empIds = employees.map((e) => e.id);
  const [
    allConcepts,
    allPaySlips,
    allPriorDetails,
    allOtherIncomes,
    allEmployeeDeductions,
    allPaymentsOnAccount,
  ] = empIds.length > 0
    ? await Promise.all([
        tenantPrisma.concept.findMany({
          select: {
            id: true,
            code: true,
            name: true,
            type: true,
            periodType: true,
            arcaConceptCode: true,
            isEmbargo: true,
            incomeTaxTreatment: true,
          },
        }),
        tenantPrisma.paySlip.findMany({
          where: {
            employeeId: { in: empIds },
            deletedAt: null,
            payrollPeriod: {
              year,
              month: { lte: targetMonth },
            },
          },
          include: {
            payrollPeriod: true,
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
          },
          orderBy: [
            { payrollPeriod: { month: 'asc' } },
            { payrollPeriod: { settlementNumber: 'asc' } },
          ],
        }),
        tenantPrisma.incomeTaxSettlementDetail.findMany({
          where: {
            employeeId: { in: empIds },
            isExportedToPayroll: true,
            settlementId: { not: settlementId },
            settlement:
              settlementType === 'ANNUAL'
                ? {
                    fiscalYear: year,
                    month: { lte: targetMonth },
                    settlementType: 'MONTHLY',
                  }
                : {
                    fiscalYear: year,
                    month: { lt: targetMonth },
                  },
          },
          include: { settlement: { select: { month: true, settlementType: true } } },
          orderBy: { settlement: { month: 'asc' } },
        }),
        tenantPrisma.employeeOtherIncome.findMany({
          where: {
            employeeId: { in: empIds },
            fiscalYear: year,
          },
        }),
        tenantPrisma.employeeIncomeTaxDeduction.findMany({
          where: {
            employeeId: { in: empIds },
            fiscalYear: year,
          },
        }),
        tenantPrisma.employeeIncomeTaxPaymentOnAccount.findMany({
          where: {
            employeeId: { in: empIds },
            fiscalYear: year,
          },
        }),
      ])
    : [[], [], [], [], [], []];

  const conceptsById = new Map();
  const conceptsByCode = new Map();
  for (const c of allConcepts) {
    conceptsById.set(c.id, c);
    if (c.code) conceptsByCode.set(String(c.code).trim().toUpperCase(), c);
  }

  const groupByEmp = (list) => {
    const map = new Map();
    for (const row of list || []) {
      if (!map.has(row.employeeId)) map.set(row.employeeId, []);
      map.get(row.employeeId).push(row);
    }
    return map;
  };

  const slipsByEmp = groupByEmp(allPaySlips);
  const priorDetailsByEmp = groupByEmp(allPriorDetails);
  const otherIncomesByEmp = groupByEmp(allOtherIncomes);
  const deductionsByEmp = groupByEmp(allEmployeeDeductions);
  const paymentsByEmp = groupByEmp(allPaymentsOnAccount);

  let totalWithheldAmount = 0;
  let totalRefundAmount = 0;
  let totalEmployeesWithheld = 0;
  const calculatedDetails = [];
  const detailsToCreate = [];

  for (const emp of employees) {
    const paySlips = slipsByEmp.get(emp.id) || [];
    const termDate = emp.terminationDate ? new Date(emp.terminationDate) : null;
    const terminatedInMonth = Boolean(
      termDate &&
      !isNaN(termDate.getTime()) &&
      termDate.getUTCFullYear() === year &&
      termDate.getUTCMonth() + 1 === targetMonth
    );
    const isFinalContext = settlementType === 'FINAL' || terminatedInMonth;

    const agg = aggregateEmployeeYearSlipsForIncomeTax({
      paySlips,
      targetMonth,
      conceptsById,
      conceptsByCode,
      settlementTypeMap,
      prorateNonHabitualUnder20: Boolean(prorateNonHabitualUnder20),
      isFinalTermination: isFinalContext,
    });

    let currentMonthGross = agg.currentMonthGross;
    const priorMonthsGross = agg.priorMonthsGross;
    let currentMonthLegalDeductions = agg.currentMonthLegalDeductions;
    const priorMonthsLegalDeductions = agg.priorMonthsLegalDeductions;
    let sacProjectedMonthOverride = agg.sacProjectedMonth;
    let sacProjectedAccumulatedOverride = agg.sacProjectedAccumulated;
    let sacProjectedLegalDeductionsOverride = agg.sacProjectedLegalDeductions;

    // ALT-17 (RG 4003 Anexo II y Art. 21 inc. b): excluir ex-empleados INACTIVE sin pagos ni egreso en el año fiscal
    const terminatedThisYear = Boolean(termDate && !isNaN(termDate.getTime()) && termDate.getUTCFullYear() === year);
    const hasYearActivity =
      agg.eligibleSlipsCount > 0 ||
      (otherIncomesByEmp.get(emp.id)?.length || 0) > 0 ||
      (priorDetailsByEmp.get(emp.id)?.length || 0) > 0 ||
      terminatedThisYear;
    if (emp.status === 'INACTIVE' && !hasYearActivity) {
      continue;
    }

    // Si aún no se corrió ningún recibo en el año, estimar con el sueldo básico SOLO para empleados ACTIVOS
    if (currentMonthGross === 0 && agg.eligibleSlipsCount === 0 && emp.status === 'ACTIVE') {
      const basic = Number(emp.basicSalary || emp.salaryScale?.amount || 0);
      currentMonthGross = basic;
      currentMonthLegalDeductions = Math.round(basic * 0.17 * 100) / 100;
      sacProjectedMonthOverride = Math.round((basic / 12) * 100) / 100;
      sacProjectedAccumulatedOverride = sacProjectedMonthOverride;
      sacProjectedLegalDeductionsOverride = Math.round((currentMonthLegalDeductions / 12) * 100) / 100;
    }

    // B. Retenciones ya practicadas en meses previos (priorizando MONTHLY para no duplicar si existieran corridas paralelas)
    const priorDetails = priorDetailsByEmp.get(emp.id) || [];
    let priorMonthsWithheldTax = 0;
    for (const pd of priorDetails) {
      const sType = String(pd.settlement?.settlementType || 'MONTHLY').toUpperCase();
      if (sType === 'MONTHLY' || sType === String(settlementType).toUpperCase()) {
        priorMonthsWithheldTax += Number(pd.netMonthlyWithholding || 0);
      }
    }

    // C. Otros ingresos (pluriempleo)
    const otherIncomes = otherIncomesByEmp.get(emp.id) || [];

    // D. Deducciones Generales y Cargas Familiares del Ejercicio Fiscal
    const allDeductions = deductionsByEmp.get(emp.id) || [];

    const generalDeductions = [];
    const empRelatives = [...(emp.relatives || [])];
    // CRIT-09: Deduplicar cargas de familia Art. 30 por DNI/CUIL entre Personal y SiRADIG
    const seenFamilyDocs = new Set(
      empRelatives
        .filter((r) => !r.deletedAt && r.appliesIncomeTax)
        .map((r) => String(r.documentNumber || r.cuil || '').replace(/\D/g, ''))
        .filter(Boolean)
    );

    for (const d of allDeductions) {
      if (d.deductionType && d.deductionType.startsWith('CARGA_FAMILIA_')) {
        let meta = {};
        try {
          meta = JSON.parse(d.notes || '{}');
        } catch (e) {}

        const cleanDoc = String(d.voucherNumber || meta.documentNumber || '').replace(/\D/g, '');
        if (cleanDoc && seenFamilyDocs.has(cleanDoc)) continue;
        if (cleanDoc) seenFamilyDocs.add(cleanDoc);

        const rawTaxType = d.deductionType.replace('CARGA_FAMILIA_', '');
        empRelatives.push({
          id: d.id,
          lastName: meta.lastName || d.providerName || 'Familiar Declarado SiRADIG',
          firstName: meta.firstName || '',
          documentNumber: cleanDoc,
          // NO fabricar edad ficticia si falta birthDate (Art. 31 LIG)
          birthDate: meta.birthDate ? new Date(meta.birthDate) : null,
          appliesIncomeTax: true,
          incomeTaxDeductionType: rawTaxType,
          deductionPercentage: Number(meta.deductionPercentage || 100),
          isDisability: Boolean(meta.isDisability),
          hasNoIncomeOrBelowMni: true,
          validFromMonth: meta.fromMonth || 1,
          validToMonth: meta.toMonth || 12,
          isFiscalOnly: true,
        });
      } else {
        generalDeductions.push(d);
      }
    }

    // E. Pagos a Cuenta
    const paymentsOnAccount = paymentsByEmp.get(emp.id) || [];

    // Ejecutar cálculo del motor
    const calcResult = calculateEmployeeIncomeTax({
      employee: { ...emp, relatives: empRelatives },
      fiscalYear: year,
      month: targetMonth,
      currentMonthGross,
      priorMonthsGross,
      currentMonthLegalDeductions,
      priorMonthsLegalDeductions,
      actualSacAmount: agg.actualSacAccumulated,
      priorSacProjectedAccumulated: 0,
      nonHabitualGrossMonth: agg.nonHabitualGrossMonth,
      nonHabitualProratedAccumulated: agg.nonHabitualProratedAccumulated,
      nonHabitualDeferredBalance: agg.nonHabitualDeferredBalance,
      exemptGrossAccumulated: agg.exemptGrossAccumulated,
      actualSacFirstSemester: agg.actualSacFirstSemester,
      actualSacSecondSemester: agg.actualSacSecondSemester,
      actualSacAccumulated: agg.actualSacAccumulated,
      sacProjectedMonthOverride,
      sacProjectedAccumulatedOverride,
      sacProjectedLegalDeductionsOverride,
      applySpecialDeductionTwelfth: true,
      otherIncomes,
      generalDeductions,
      paymentsOnAccount,
      taxTable,
      taxScales,
      generalLimits,
      priorMonthsWithheldTax,
    });

    const detailId = crypto.randomUUID();
    const persistedAccumulatedHabitual =
      agg.eligibleSlipsCount > 0 ? agg.accumulatedHabitualGross : calcResult.accumulatedGross;

    detailsToCreate.push({
      id: detailId,
      settlementId,
      employeeId: emp.id,
      currentMonthGross: calcResult.currentMonthGross,
      accumulatedGross: persistedAccumulatedHabitual,
      sacProjectedMonth: calcResult.sacProjectedMonth,
      sacProjectedAccumulated: calcResult.sacProjectedAccumulated,
      otherEmployersGross: calcResult.otherEmployersGross,
      nonHabitualGrossMonth: calcResult.nonHabitualGrossMonth,
      nonHabitualProratedAccumulated: calcResult.nonHabitualProratedAccumulated,
      nonHabitualDeferredBalance: calcResult.nonHabitualDeferredBalance,
      exemptGrossAccumulated: calcResult.exemptGrossAccumulated,
      actualSacAccumulated: calcResult.actualSacAccumulated,
      specialDeductionTwelfth: calcResult.specialDeductionTwelfth,
      conceptBreakdown: agg.conceptBreakdown,
      legalDeductionsAccumulated: calcResult.legalDeductionsAccumulated,
      generalDeductionsAccumulated: calcResult.generalDeductionsAccumulated,
      personalDeductionsAccumulated: calcResult.personalDeductionsAccumulated,
      familyDeductionDetails: calcResult.familyDeductionDetails,
      netTaxableIncomeAccumulated: calcResult.netTaxableIncomeAccumulated,
      determinedTaxAccumulated: calcResult.determinedTaxAccumulated,
      paymentsOnAccountAccumulated: calcResult.paymentsOnAccountAccumulated,
      priorMonthsWithheldTax: calcResult.priorMonthsWithheldTax,
      netMonthlyWithholding: calcResult.netMonthlyWithholding,
      isExportedToPayroll: false,
      notes: calcResult.isWithholding
        ? `Retención del período: $${calcResult.withholdingAmount}`
        : calcResult.isRefund
        ? `Saldo a favor del contribuyente (reintegro): $${calcResult.refundAmount}`
        : 'Sin saldo a retener ni reintegrar',
    });

    if (calcResult.isWithholding) {
      totalWithheldAmount += calcResult.withholdingAmount;
      totalEmployeesWithheld++;
    } else if (calcResult.isRefund) {
      totalRefundAmount += calcResult.refundAmount;
    }

    calculatedDetails.push({
      ...calcResult,
      accumulatedHabitualGross: persistedAccumulatedHabitual,
      detailId,
      conceptBreakdown: agg.conceptBreakdown,
      employeeName: `${emp.lastName}, ${emp.firstName}`,
      employeeCuil: emp.cuil,
    });
  }

  const roundedWithheld = Math.round(totalWithheldAmount * 100) / 100;
  const roundedRefund = Math.round(totalRefundAmount * 100) / 100;

  const isPartialRecalc = Array.isArray(employeeIds) && employeeIds.length > 0;

  // 4. Persistir cabecera y detalles atómicamente dentro de una única transacción (CRIT-08)
  const updatedSettlement = await tenantPrisma.$transaction(async (tx) => {
    if (isNewSettlement) {
      await tx.incomeTaxSettlement.create({
        data: {
          id: settlementId,
          fiscalYear: year,
          month: targetMonth,
          settlementType,
          status: 'CALCULATED',
          description: description || `Liquidación Ganancias 4ta Cat. ${targetMonth}/${year}`,
        },
      });
    } else {
      if (typeof tx.$queryRaw === 'function') {
        const lockedRows = await tx.$queryRaw`
          SELECT status FROM income_tax_settlements WHERE id = ${settlementId} FOR UPDATE
        `;
        const locked = Array.isArray(lockedRows) ? lockedRows[0] : null;
        if (locked?.status === 'CLOSED') {
          const err = new Error('La liquidación de Ganancias fue cerrada concurrentemente.');
          err.status = 409;
          throw err;
        }
      }
      await tx.incomeTaxSettlementDetail.deleteMany({
        where: isPartialRecalc
          ? { settlementId, employeeId: { in: empIds } }
          : { settlementId },
      });
    }

    for (let i = 0; i < detailsToCreate.length; i += 500) {
      await tx.incomeTaxSettlementDetail.createMany({
        data: detailsToCreate.slice(i, i + 500),
      });
    }

    // Recalcular totales de cabecera sobre TODOS los detalles persistidos del settlement
    const allPersistedDetails = await tx.incomeTaxSettlementDetail.findMany({
      where: { settlementId },
      select: { netMonthlyWithholding: true },
    });
    let sumWithheld = 0;
    let sumRefund = 0;
    let countWithheld = 0;
    for (const d of allPersistedDetails) {
      const val = Number(d.netMonthlyWithholding || 0);
      if (val > 0) {
        sumWithheld += val;
        countWithheld += 1;
      } else if (val < 0) {
        sumRefund += Math.abs(val);
      }
    }

    return tx.incomeTaxSettlement.update({
      where: { id: settlementId },
      data: {
        totalEmployeesEvaluated: allPersistedDetails.length,
        totalEmployeesWithheld: countWithheld,
        totalWithheldAmount: Math.round(sumWithheld * 100) / 100,
        totalRefundAmount: Math.round(sumRefund * 100) / 100,
        status: 'CALCULATED',
        exportedPayrollPeriodId: null,
        exportedAt: null,
      },
    });
  });

  return {
    settlement: updatedSettlement,
    evaluatedEmployeesCount: employees.length,
    employeesWithheldCount: totalEmployeesWithheld,
    totalWithheldAmount: roundedWithheld,
    totalRefundAmount: roundedRefund,
    details: calculatedDetails,
  };
}

async function attachExportedPayrollPeriods(tenantPrisma, settlements) {
  const periodIds = [...new Set(settlements.map((s) => s.exportedPayrollPeriodId).filter(Boolean))];
  if (periodIds.length === 0) return settlements;

  const periods = await tenantPrisma.payrollPeriod.findMany({
    where: { id: { in: periodIds } },
    select: { id: true, settlementName: true, month: true, year: true, status: true },
  });
  const byId = new Map(periods.map((p) => [p.id, p]));
  return settlements.map((s) => ({
    ...s,
    exportedPayrollPeriod: s.exportedPayrollPeriodId ? byId.get(s.exportedPayrollPeriodId) || null : null,
  }));
}

/**
 * Obtiene el listado de liquidaciones de Ganancias.
 */
export async function listSettlements(tenantPrisma, { fiscalYear } = {}) {
  await ensureTenantIncomeTaxSchema(tenantPrisma);
  const where = {};
  if (fiscalYear) where.fiscalYear = parseInt(fiscalYear, 10);

  const settlements = await tenantPrisma.incomeTaxSettlement.findMany({
    where,
    orderBy: [{ fiscalYear: 'desc' }, { month: 'desc' }],
  });
  return attachExportedPayrollPeriods(tenantPrisma, settlements);
}

/**
 * Obtiene el detalle completo de una liquidación de Ganancias.
 */
export async function getSettlementById(tenantPrisma, settlementId) {
  await ensureTenantIncomeTaxSchema(tenantPrisma);

  const settlement = await tenantPrisma.incomeTaxSettlement.findUnique({
    where: { id: settlementId },
    include: {
      details: {
        include: {
          employee: {
            select: {
              id: true,
              fileNumber: true,
              firstName: true,
              lastName: true,
              cuil: true,
            },
          },
        },
        orderBy: {
          employee: {
            lastName: 'asc',
          },
        },
      },
    },
  });

  if (!settlement) {
    const error = new Error('Liquidación de Ganancias no encontrada');
    error.status = 404;
    throw error;
  }

  const [enriched] = await attachExportedPayrollPeriods(tenantPrisma, [settlement]);
  return enriched;
}

/**
 * Exporta los saldos calculados (retenciones y reintegros) a la nómina de sueldos como Novedades del Período.
 * Valida los códigos oficiales de ARCA: 820000 para retención y 520002 para devolución.
 */
export async function exportSettlementToPayroll(
  tenantPrisma,
  settlementId,
  { payrollPeriodId, periodId, withholdingConceptId, refundConceptId }
) {
  await ensureTenantIncomeTaxSchema(tenantPrisma);

  const targetPeriodId = payrollPeriodId || periodId;

  const settlement = await tenantPrisma.incomeTaxSettlement.findUnique({
    where: { id: settlementId },
    include: {
      details: true,
    },
  });

  if (!settlement) {
    const error = new Error('Liquidación de Ganancias no encontrada');
    error.status = 404;
    throw error;
  }

  // 1. Validar período de liquidación destino
  const payrollPeriod = await tenantPrisma.payrollPeriod.findUnique({
    where: { id: targetPeriodId },
    include: { fiscalPeriod: true, paySlips: { where: { deletedAt: null } } },
  });

  if (!payrollPeriod) {
    const error = new Error('El período de liquidación de haberes seleccionado no existe');
    error.status = 400;
    throw error;
  }

  if (payrollPeriod.status === 'CLOSED' || payrollPeriod.fiscalPeriod?.status === 'CLOSED') {
    const error = new Error('No se pueden exportar novedades a un período de sueldos cerrado');
    error.status = 400;
    throw error;
  }

  if (
    Number(settlement.fiscalYear) !== Number(payrollPeriod.year) ||
    Number(settlement.month) !== Number(payrollPeriod.month)
  ) {
    const srcPeriod = `${String(settlement.month).padStart(2, '0')}/${settlement.fiscalYear}`;
    const dstPeriod = `${String(payrollPeriod.month).padStart(2, '0')}/${payrollPeriod.year}`;
    const error = new Error(
      `La liquidación de Ganancias corresponde a ${srcPeriod} y el período de sueldos destino es ${dstPeriod} ("${payrollPeriod.settlementName || dstPeriod}"). Solo se permite exportar al mismo año y mes fiscal.`
    );
    error.status = 400;
    throw error;
  }

  const targetSettlementType = await resolveSettlementTypeConfig(tenantPrisma, payrollPeriod.periodType);
  if (targetSettlementType && targetSettlementType.appliesStatutoryDeductions === false) {
    const error = new Error(
      `No se puede exportar Impuesto a las Ganancias a "${payrollPeriod.settlementName || payrollPeriod.periodType}" porque el tipo "${targetSettlementType.name}" está configurado sin retenciones ni cargas sociales.`
    );
    error.status = 400;
    throw error;
  }

  // 2. Validar concepto de retención seleccionado (debe tener código ARCA 820000)
  let withholdingConcept = null;
  if (withholdingConceptId) {
    withholdingConcept = await tenantPrisma.concept.findUnique({
      where: { id: withholdingConceptId },
    });
  } else {
    // Si no lo envió, buscar concepto predeterminado SU8200 o con código ARCA 820000
    withholdingConcept = await tenantPrisma.concept.findFirst({
      where: { arcaConceptCode: '820000', deletedAt: null },
    });
  }

  if (!withholdingConcept) {
    const error = new Error('No se encontró un concepto de retención válido con codificación ARCA 820000');
    error.status = 400;
    throw error;
  }

  if (withholdingConcept.arcaConceptCode !== '820000') {
    const error = new Error(
      `El concepto seleccionado "${withholdingConcept.name}" (${withholdingConcept.code}) tiene código ARCA "${withholdingConcept.arcaConceptCode}". Para retenciones de Ganancias 4ta Categoría es mandatorio el código ARCA 820000.`
    );
    error.status = 400;
    throw error;
  }

  // 3. Validar concepto de reintegro seleccionado (debe tener código ARCA 520002)
  let refundConcept = null;
  if (refundConceptId) {
    refundConcept = await tenantPrisma.concept.findUnique({
      where: { id: refundConceptId },
    });
  } else {
    // Buscar concepto predeterminado SU5200 o con código ARCA 520002
    refundConcept = await tenantPrisma.concept.findFirst({
      where: { arcaConceptCode: '520002', deletedAt: null },
    });
  }

  if (!refundConcept) {
    const error = new Error('No se encontró un concepto de reintegro válido con codificación ARCA 520002');
    error.status = 400;
    throw error;
  }

  if (refundConcept.arcaConceptCode !== '520002') {
    const error = new Error(
      `El concepto de reintegro seleccionado "${refundConcept.name}" (${refundConcept.code}) tiene código ARCA "${refundConcept.arcaConceptCode}". Para reintegros de Ganancias es mandatorio el código ARCA 520002.`
    );
    error.status = 400;
    throw error;
  }

  // 4. Crear o reemplazar las novedades del período (PeriodNovelty) de forma atómica en lote
  //    Garantiza eliminar novedades previas tanto de retención como de reintegro (evita retención + devolución simultáneas tras recálculo)
  const conceptsToReset = [
    withholdingConcept.id,
    refundConcept.id,
    settlement.withholdingConceptId,
    settlement.refundConceptId,
  ].filter(Boolean);
  const uniqueResetConceptIds = [...new Set(conceptsToReset)];
  const detailEmpIds = [...new Set(settlement.details.map((d) => d.employeeId).filter(Boolean))];

  const noveltiesToCreate = [];
  const exportedDetailIds = [];
  let exportedWithholdingsCount = 0;
  let exportedRefundsCount = 0;

  for (const detail of settlement.details) {
    const net = Number(detail.netMonthlyWithholding);
    if (net > 0) {
      noveltiesToCreate.push({
        id: crypto.randomUUID(),
        payrollPeriodId: targetPeriodId,
        employeeId: detail.employeeId,
        conceptId: withholdingConcept.id,
        amount: net,
        units: 1,
        notes: `Retención Ganancias 4ta Cat. Mes ${settlement.month}/${settlement.fiscalYear}`,
      });
      exportedDetailIds.push(detail.id);
      exportedWithholdingsCount++;
    } else if (net < 0) {
      noveltiesToCreate.push({
        id: crypto.randomUUID(),
        payrollPeriodId: targetPeriodId,
        employeeId: detail.employeeId,
        conceptId: refundConcept.id,
        amount: Math.abs(net),
        units: 1,
        notes: `Devolución Saldo a Favor Ganancias 4ta Cat. Mes ${settlement.month}/${settlement.fiscalYear}`,
      });
      exportedDetailIds.push(detail.id);
      exportedRefundsCount++;
    }
  }

  await tenantPrisma.$transaction(async (tx) => {
    if (detailEmpIds.length > 0 && uniqueResetConceptIds.length > 0) {
      await tx.periodNovelty.deleteMany({
        where: {
          payrollPeriodId: targetPeriodId,
          employeeId: { in: detailEmpIds },
          conceptId: { in: uniqueResetConceptIds },
        },
      });
    }

    for (let i = 0; i < noveltiesToCreate.length; i += 500) {
      await tx.periodNovelty.createMany({
        data: noveltiesToCreate.slice(i, i + 500),
      });
    }

    await tx.incomeTaxSettlementDetail.updateMany({
      where: { settlementId },
      data: { isExportedToPayroll: false },
    });

    if (exportedDetailIds.length > 0) {
      await tx.incomeTaxSettlementDetail.updateMany({
        where: { id: { in: exportedDetailIds } },
        data: { isExportedToPayroll: true },
      });
    }

    await tx.incomeTaxSettlement.update({
      where: { id: settlementId },
      data: {
        status: 'EXPORTED_TO_PAYROLL',
        withholdingConceptId: withholdingConcept.id,
        refundConceptId: refundConcept.id,
        exportedPayrollPeriodId: targetPeriodId,
        exportedAt: new Date(),
      },
    });
  });

  const requiresRecalculation = payrollPeriod.paySlips.length > 0;

  return {
    settlementId,
    payrollPeriodId: targetPeriodId,
    payrollPeriodName: payrollPeriod.settlementName || `Período ${payrollPeriod.month}/${payrollPeriod.year}`,
    withholdingConcept: {
      id: withholdingConcept.id,
      code: withholdingConcept.code,
      name: withholdingConcept.name,
      arcaConceptCode: withholdingConcept.arcaConceptCode,
    },
    refundConcept: {
      id: refundConcept.id,
      code: refundConcept.code,
      name: refundConcept.name,
      arcaConceptCode: refundConcept.arcaConceptCode,
    },
    exportedWithholdingsCount,
    exportedRefundsCount,
    totalNoveltiesGenerated: exportedWithholdingsCount + exportedRefundsCount,
    requiresRecalculation,
    message: `Se exportaron ${exportedWithholdingsCount} retenciones y ${exportedRefundsCount} reintegros al período "${payrollPeriod.settlementName || `${payrollPeriod.month}/${payrollPeriod.year}`}". ${
      requiresRecalculation
        ? 'El período de sueldos ya poseía recibos calculados; se recomienda recalcular la nómina para aplicar las novedades.'
        : 'Las novedades quedaron registradas para la próxima liquidación del período.'
    }`,
  };
}
