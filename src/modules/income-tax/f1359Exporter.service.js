import { ensureTenantIncomeTaxSchema } from '../../services/tenantProvisioner.service.js';
import { calculateMonthlyIncomeTax } from './incomeTax.service.js';

/**
 * Genera la liquidación anual consolidada de Impuesto a las Ganancias Cuarta Categoría (Mes 12).
 */
export async function calculateAnnualSettlement(tenantPrisma, { fiscalYear }) {
  await ensureTenantIncomeTaxSchema(tenantPrisma);
  const year = parseInt(fiscalYear, 10);

  // Ejecuta la liquidación de diciembre (mes 12) con tipo ANNUAL
  return calculateMonthlyIncomeTax(tenantPrisma, {
    fiscalYear: year,
    month: 12,
    settlementType: 'ANNUAL',
    description: `Liquidación Anual Impuesto a las Ganancias F.1359 - Período Fiscal ${year}`,
  });
}

/**
 * Genera el archivo oficial de texto F. 1359 para presentación ante ARCA (ex-AFIP).
 * Formato oficial de registros:
 * 01: Cabecera Agente de Retención
 * 02: Datos del Trabajador
 * 03: Ganancias Brutas del Período
 * 04: Deducciones de Ley y Generales
 * 05: Cargas de Familia y Deducciones Art. 30
 * 06: Determinación del Impuesto y Saldos
 */
export async function generateF1359File(tenantPrisma, { fiscalYear, settlementType = '1' }) {
  await ensureTenantIncomeTaxSchema(tenantPrisma);
  const year = parseInt(fiscalYear, 10);

  // 1. Obtener perfil de la empresa (Agente de retención)
  const companyProfile = await tenantPrisma.companyProfile.findFirst();
  const agentCuit = (companyProfile?.cuit || '30000000007').replace(/\D/g, '').padStart(11, '0');
  const agentName = (companyProfile?.legalName || 'EMPRESA SA').padEnd(50, ' ').substring(0, 50);

  // 2. Buscar liquidación anual/final determinista (CRIT-10)
  const preferredType = String(settlementType) === '2' ? 'FINAL' : 'ANNUAL';
  let settlement = await tenantPrisma.incomeTaxSettlement.findFirst({
    where: {
      fiscalYear: year,
      month: 12,
      settlementType: preferredType,
    },
    orderBy: { updatedAt: 'desc' },
    include: {
      details: {
        include: {
          employee: {
            include: {
              jobPosition: true,
              relatives: { where: { deletedAt: null } },
            },
          },
        },
      },
    },
  });

  // Si no se calculó aún, ejecutarla automáticamente
  if (!settlement) {
    const annualRun = await calculateAnnualSettlement(tenantPrisma, { fiscalYear: year });
    settlement = await tenantPrisma.incomeTaxSettlement.findUnique({
      where: { id: annualRun.settlement.id },
      include: {
        details: {
          include: {
            employee: {
              include: {
                jobPosition: true,
                relatives: { where: { deletedAt: null } },
              },
            },
          },
        },
      },
    });
  }

  const lines = [];

  // REGISTRO 01: Cabecera
  // Formato: 01 + CUIT (11) + PERIODO (4) + TIPO_LIQ (1) + SECUENCIA (2) + VERSION (5) + RAZON_SOCIAL (50)
  const headerRecord = [
    '01',
    agentCuit,
    year.toString().padStart(4, '0'),
    settlementType.toString().substring(0, 1),
    '00',
    '02000', // Versión 2.0 F.1359
    agentName,
  ].join('');
  lines.push(headerRecord);

  // Helper para formatear importes numéricos a 12 enteros + 2 decimales sin punto ni coma
  const formatAmount = (num) => {
    const val = Math.round((Number(num) || 0) * 100);
    const sign = val < 0 ? '-' : '+';
    const absVal = Math.abs(val).toString().padStart(14, '0');
    return `${sign}${absVal}`;
  };

  // Recorrer cada empleado liquidado
  for (const detail of settlement.details) {
    const emp = detail.employee;
    const cleanCuil = (emp.cuil || '20000000001').replace(/\D/g, '').padStart(11, '0');
    const empName = `${emp.lastName} ${emp.firstName}`.padEnd(40, ' ').substring(0, 40);

    // Calcular meses reales trabajados dentro del año fiscal (Registro 2 Campo 5 F.1359 V.2.0)
    const hireDate = emp.hireDate ? new Date(emp.hireDate) : null;
    const termDate = emp.terminationDate ? new Date(emp.terminationDate) : null;
    let startMonth = 1;
    let endMonth = 12;
    if (hireDate && !Number.isNaN(hireDate.getTime())) {
      const hy = hireDate.getUTCFullYear();
      if (hy > year) {
        startMonth = 13;
      } else if (hy === year) {
        startMonth = hireDate.getUTCMonth() + 1;
      }
    }
    if (termDate && !Number.isNaN(termDate.getTime())) {
      const ty = termDate.getUTCFullYear();
      if (ty < year) {
        endMonth = 0;
      } else if (ty === year) {
        endMonth = termDate.getUTCMonth() + 1;
      }
    }
    const workedMonths = Math.max(0, Math.min(12, endMonth - startMonth + 1));

    // REGISTRO 02: Datos del Empleado
    // Formato: 02 + CUIL (11) + APELLIDO_NOMBRE (40) + MESES_TRABAJADOS (2)
    const empRecord = [
      '02',
      cleanCuil,
      empName,
      String(workedMonths).padStart(2, '0'),
    ].join('');
    lines.push(empRecord);

    // REGISTRO 03: Ganancias Brutas Gravadas (Habitual + No Habitual + SAC 1ª/2ª cuota + Otros Empleos)
    // 03 + CUIL (11) + BRUTO_HABITUAL (15) + NO_HABITUAL (15) + SAC_1 (15) + SAC_2 (15) + OTROS_EMPLEOS (15) + TOTAL_GRAVADO (15)
    const breakdown = detail.conceptBreakdown && typeof detail.conceptBreakdown === 'object'
      ? detail.conceptBreakdown
      : {};
    const summaryBd = breakdown.summary || {};
    const exemptBuckets = breakdown.exemptBuckets || {};

    const brutoHabitual = Number(summaryBd.accumulatedHabitualGross ?? detail.accumulatedGross ?? 0);
    const brutoNoHabitual = Number(detail.nonHabitualProratedAccumulated || 0);
    const sac1 = Number(summaryBd.actualSacFirstSemester || 0);
    const sac2 = Number(summaryBd.actualSacSecondSemester || 0);
    const totalSacF1359 =
      sac1 + sac2 > 0
        ? sac1 + sac2
        : Number(detail.actualSacAccumulated || detail.sacProjectedAccumulated || 0);
    const hasRealBreakdown = sac1 > 0 || sac2 > 0;
    const sac1Out = hasRealBreakdown ? sac1 : Math.round((totalSacF1359 / 2) * 100) / 100;
    const sac2Out = hasRealBreakdown ? sac2 : Math.round((totalSacF1359 - sac1Out) * 100) / 100;
    const otrosEmpleos = Number(detail.otherEmployersGross || 0);
    const totalGravadoF1359 =
      Math.round((brutoHabitual + brutoNoHabitual + totalSacF1359 + otrosEmpleos) * 100) / 100;

    const grossRecord = [
      '03',
      cleanCuil,
      formatAmount(brutoHabitual),
      formatAmount(brutoNoHabitual),
      formatAmount(sac1Out),
      formatAmount(sac2Out),
      formatAmount(otrosEmpleos),
      formatAmount(totalGravadoF1359),
    ].join('');
    lines.push(grossRecord);

    // REGISTRO 04: Remuneraciones Exentas o No Alcanzadas (Art. 26 LIG / RG 4003)
    // 04 + CUIL (11) + INDEMNIZACIONES_245 (15) + ASIG_FAMILIARES (15) + INDUMENTARIA_CAP (15) + OTROS_EXENTOS (15) + TOTAL_EXENTO (15)
    const totalExento = Number(detail.exemptGrossAccumulated || 0);
    const exIndemnizaciones = Number(exemptBuckets.INDEMNIZACIONES || 0);
    const exAsigFam = Number(exemptBuckets.ASIGNACIONES_FAMILIARES || 0);
    const exIndumentaria = Number(exemptBuckets.INDUMENTARIA_Y_CAPACITACION || 0);
    const exOtros =
      exemptBuckets.OTROS_EXENTOS !== undefined
        ? Number(exemptBuckets.OTROS_EXENTOS || 0)
        : Math.max(0, Math.round((totalExento - exIndemnizaciones - exAsigFam - exIndumentaria) * 100) / 100);

    const exemptRecord = [
      '04',
      cleanCuil,
      formatAmount(exIndemnizaciones),
      formatAmount(exAsigFam),
      formatAmount(exIndumentaria),
      formatAmount(exOtros),
      formatAmount(totalExento),
    ].join('');
    lines.push(exemptRecord);

    // REGISTRO 05: Deducciones Generales y de Ley Depuradas
    // 05 + CUIL (11) + DEDUC_LEY (15) + DEDUC_GENERALES (15)
    const deductionsRecord = [
      '05',
      cleanCuil,
      formatAmount(detail.legalDeductionsAccumulated),
      formatAmount(detail.generalDeductionsAccumulated),
    ].join('');
    lines.push(deductionsRecord);

    // REGISTRO 06: Deducciones Personales Art. 30 (incluyendo Deducción Especial 1/12 Ley 27.743)
    // 06 + CUIL (11) + TOTAL_ART30 (15) + DEDUCCION_ESPECIAL_12AVA (15)
    const personalRecord = [
      '06',
      cleanCuil,
      formatAmount(detail.personalDeductionsAccumulated),
      formatAmount(detail.specialDeductionTwelfth || 0),
    ].join('');
    lines.push(personalRecord);

    // REGISTRO 08: Determinación del Impuesto y Saldos
    // 08 + CUIL (11) + BASE_IMPONIBLE (15) + IMPUESTO_DETERMINADO (15) + PAGOS_CUENTA (15) + RETENCIONES_PREVIAS (15) + SALDO_FINAL (15)
    const taxRecord = [
      '08',
      cleanCuil,
      formatAmount(detail.netTaxableIncomeAccumulated),
      formatAmount(detail.determinedTaxAccumulated),
      formatAmount(detail.paymentsOnAccountAccumulated),
      formatAmount(detail.priorMonthsWithheldTax),
      formatAmount(detail.netMonthlyWithholding),
    ].join('');
    lines.push(taxRecord);
  }

  const fileContent = lines.join('\r\n') + '\r\n';
  const filename = `F1359_${agentCuit}_${year}_${settlementType}.txt`;

  return {
    filename,
    fiscalYear: year,
    totalRecords: lines.length,
    employeesCount: settlement.details.length,
    totalWithheldAmount: settlement.totalWithheldAmount,
    totalRefundAmount: settlement.totalRefundAmount,
    fileContent,
  };
}
