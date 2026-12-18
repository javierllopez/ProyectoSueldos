import { ensureTenantPayrollSchema, ensureTenantProfileSchema } from '../../../services/tenantProvisioner.service.js';
import { validateCbu, BCRA_BANK_CODES, getCbuBankName } from '../../../utils/argentinaValidators.js';
import {
  BANK_CHANNELS,
  buildBankAccreditationFile,
  calculateFourthBusinessDay,
  digitsOnly,
  toCents,
} from '../bankAccreditation.layouts.js';

function createHttpError(status, message, details) {
  const err = new Error(message);
  err.status = status;
  if (details !== undefined) err.details = details;
  return err;
}

function centsToDecimal(cents) {
  return Math.round(Number(cents || 0)) / 100;
}

const MONTH_NAMES_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

function getTodayIsoLocal() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function resolveDefaultPaymentConcept(settlements = []) {
  if (!settlements.length) return 'HAB';
  const types = new Set(settlements.map((s) => String(s.periodType || '').toUpperCase()));
  if (types.size === 1) {
    const only = [...types][0];
    if (only.startsWith('SAC')) return 'SAC';
    if (only.startsWith('VAC')) return 'VAC';
    if (only === 'FINAL' || only === 'LIQUIDACION_FINAL') return 'LIQ';
  }
  return 'HAB';
}

const EXCLUSION_REASON_LABELS = {
  NON_POSITIVE_NET: 'Neto a cobrar menor o igual a $0,00 (no transferible)',
  NON_BANK_PAYMENT_METHOD: 'Medio de pago configurado como no bancario (Efectivo/Cheque)',
  MISSING_CBU: 'Sin CBU cargada en el legajo ni en el recibo',
  INVALID_CBU: 'CBU inválida según dígito verificador BCRA Com. "A" 2622',
  CVU_BLOCKED_LCT: 'CVU de billetera virtual (000): bloqueada por defecto según Art. 124 LCT / Art. 35 Ley 27.802',
  DUPLICATE_CBU: 'CBU compartida con otro colaborador del mismo lote (riesgo de doble acreditación)',
  BANK_FILTER_MISMATCH: 'Excluido por filtro de banco destino seleccionado',
  MANUALLY_EXCLUDED: 'Excluido manualmente por el operador para pago diferido',
};

async function resolveScopeSettlements(tenantPrisma, payload) {
  const scope = payload.scope === 'FISCAL_PERIOD' ? 'FISCAL_PERIOD' : 'PAYROLL_PERIOD';

  if (scope === 'PAYROLL_PERIOD') {
    if (!payload.periodId) {
      throw createHttpError(400, 'Debe especificar el ID de la liquidación (periodId).');
    }
    const period = await tenantPrisma.payrollPeriod.findUnique({
      where: { id: payload.periodId },
      include: {
        fiscalPeriod: true,
        paySlips: {
          where: { deletedAt: null },
          include: {
            employee: {
              select: {
                id: true,
                fileNumber: true,
                lastName: true,
                firstName: true,
                cuil: true,
                cbu: true,
                bankAccountType: true,
                status: true,
                department: { select: { id: true, name: true } },
                paymentMethod: { select: { id: true, name: true } },
              },
            },
          },
          orderBy: [
            { employee: { lastName: 'asc' } },
            { employee: { firstName: 'asc' } },
          ],
        },
      },
    });
    if (!period) {
      throw createHttpError(404, 'Liquidación no encontrada.');
    }

    const periodLabel = period.settlementName || `${MONTH_NAMES_ES[(period.month || 1) - 1] || period.month} ${period.year}`;
    return {
      scope,
      payrollPeriodId: period.id,
      fiscalPeriodId: period.fiscalPeriodId || null,
      year: period.year,
      month: period.month,
      periodLabel,
      settlements: [period],
      availableSettlements: [
        {
          id: period.id,
          settlementName: periodLabel,
          periodType: period.periodType,
          settlementNumber: period.settlementNumber,
          status: period.status,
          totalNet: Number(period.totalNet || 0),
          paySlipsCount: period.paySlips.length,
          selected: true,
        },
      ],
    };
  }

  // Scope: FISCAL_PERIOD (por UUID de fiscalPeriod o clave YYYY-MM)
  const rawFiscalId = String(payload.fiscalPeriodId || '').trim();
  if (!rawFiscalId) {
    throw createHttpError(400, 'Debe especificar el ID del período fiscal (fiscalPeriodId).');
  }

  let fiscalPeriod = null;
  let targetYear = null;
  let targetMonth = null;

  const ymMatch = /^(\d{4})-(\d{1,2})$/.exec(rawFiscalId);
  if (ymMatch) {
    targetYear = Number(ymMatch[1]);
    targetMonth = Number(ymMatch[2]);
    fiscalPeriod = await tenantPrisma.payrollFiscalPeriod.findUnique({
      where: { year_month: { year: targetYear, month: targetMonth } },
    });
  } else {
    fiscalPeriod = await tenantPrisma.payrollFiscalPeriod.findUnique({
      where: { id: rawFiscalId },
    });
    if (fiscalPeriod) {
      targetYear = fiscalPeriod.year;
      targetMonth = fiscalPeriod.month;
    }
  }

  if (!fiscalPeriod && !targetYear) {
    throw createHttpError(404, 'Período fiscal no encontrado.');
  }

  const allSettlements = await tenantPrisma.payrollPeriod.findMany({
    where: fiscalPeriod
      ? {
          OR: [
            { fiscalPeriodId: fiscalPeriod.id },
            { year: fiscalPeriod.year, month: fiscalPeriod.month },
          ],
        }
      : { year: targetYear, month: targetMonth },
    include: {
      paySlips: {
        where: { deletedAt: null },
        include: {
          employee: {
            select: {
              id: true,
              fileNumber: true,
              lastName: true,
              firstName: true,
              cuil: true,
              cbu: true,
              bankAccountType: true,
              status: true,
              department: { select: { id: true, name: true } },
              paymentMethod: { select: { id: true, name: true } },
            },
          },
        },
      },
    },
    orderBy: [{ settlementNumber: 'asc' }, { createdAt: 'asc' }],
  });

  if (allSettlements.length === 0) {
    throw createHttpError(404, 'El período fiscal seleccionado no posee liquidaciones registradas.');
  }

  const selectedSet =
    Array.isArray(payload.selectedPeriodIds) && payload.selectedPeriodIds.length > 0
      ? new Set(payload.selectedPeriodIds)
      : null;

  const selectedSettlements = selectedSet
    ? allSettlements.filter((s) => selectedSet.has(s.id))
    : allSettlements.filter((s) => s.paySlips.length > 0);

  const effectiveSettlements = selectedSettlements.length > 0 ? selectedSettlements : allSettlements;
  const effectiveSet = new Set(effectiveSettlements.map((s) => s.id));

  const y = targetYear || allSettlements[0].year;
  const m = targetMonth || allSettlements[0].month;
  const periodLabel = `${MONTH_NAMES_ES[(m || 1) - 1] || m} ${y} (Consolidado)`;

  return {
    scope,
    payrollPeriodId: effectiveSettlements.length === 1 ? effectiveSettlements[0].id : null,
    fiscalPeriodId: fiscalPeriod?.id || `${y}-${String(m).padStart(2, '0')}`,
    year: y,
    month: m,
    periodLabel,
    settlements: effectiveSettlements,
    availableSettlements: allSettlements.map((s) => ({
      id: s.id,
      settlementName: s.settlementName || `Liquidación #${s.settlementNumber}`,
      periodType: s.periodType,
      settlementNumber: s.settlementNumber,
      status: s.status,
      totalNet: Number(s.totalNet || 0),
      paySlipsCount: s.paySlips.length,
      selected: effectiveSet.has(s.id),
    })),
  };
}

function resolveCompanyBankConfig(companyProfile, overrides = {}) {
  const cleanOverrideCbu = overrides.bankCbu !== undefined ? digitsOnly(overrides.bankCbu) : undefined;
  const profileCbu = digitsOnly(companyProfile?.bankCbu);
  const effectiveCbu = cleanOverrideCbu !== undefined ? cleanOverrideCbu : profileCbu;

  const inferredBankName =
    effectiveCbu && effectiveCbu.length >= 3 ? getCbuBankName(effectiveCbu) : null;

  return {
    bankName:
      (overrides.bankName !== undefined ? String(overrides.bankName || '').trim() : '') ||
      companyProfile?.bankName ||
      inferredBankName ||
      '',
    bankCbu: effectiveCbu || '',
    bankAccountNumber:
      (overrides.bankAccountNumber !== undefined
        ? String(overrides.bankAccountNumber || '').trim()
        : companyProfile?.bankAccountNumber || '') || '',
    bankBranchCode:
      (overrides.bankBranchCode !== undefined
        ? String(overrides.bankBranchCode || '').trim()
        : companyProfile?.bankBranchCode || '') || '',
    bankAgreementCode:
      (overrides.bankAgreementCode !== undefined
        ? String(overrides.bankAgreementCode || '').trim()
        : companyProfile?.bankAgreementCode || '') || '',
  };
}

/**
 * Previsualiza y valida íntegramente un lote de acreditación bancaria antes de generar el TXT.
 */
export async function previewBankAccreditation(tenantPrisma, payload = {}, companyContext = {}) {
  await ensureTenantProfileSchema(tenantPrisma);
  await ensureTenantPayrollSchema(tenantPrisma);

  const bankChannel = String(payload.bankChannel || 'INTERBANKING').toUpperCase();
  const channelSpec = BANK_CHANNELS[bankChannel];
  if (!channelSpec) {
    throw createHttpError(400, `Canal bancario no reconocido: ${bankChannel}`);
  }

  const companyProfile = await tenantPrisma.companyProfile.findFirst({
    where: { deletedAt: null },
  });
  const company = {
    legalName: companyProfile?.legalName || companyContext?.name || 'Empresa',
    cuit: digitsOnly(companyProfile?.cuit || companyContext?.cuit),
  };
  const companyBank = resolveCompanyBankConfig(companyProfile, payload.companyBankParams || {});

  const scopeData = await resolveScopeSettlements(tenantPrisma, payload);
  const accreditationDate =
    (payload.accreditationDate && String(payload.accreditationDate).slice(0, 10)) ||
    (scopeData.settlements[0]?.paymentDate
      ? new Date(scopeData.settlements[0].paymentDate).toISOString().slice(0, 10)
      : getTodayIsoLocal());
  const paymentConcept = String(
    payload.paymentConcept || resolveDefaultPaymentConcept(scopeData.settlements)
  ).toUpperCase();
  const destinationBankFilter = String(payload.destinationBankFilter || 'ALL').trim() || 'ALL';
  const allowCvu = Boolean(payload.allowCvu);
  const manuallyExcludedSet = new Set(Array.isArray(payload.excludedEmployeeIds) ? payload.excludedEmployeeIds : []);

  // Consolidar recibos por empleado (en Liquidación única 1:1; en Período Fiscal suma netos de las liquidaciones elegidas)
  const employeeMap = new Map();
  let totalSlips = 0;

  for (const settlement of scopeData.settlements) {
    for (const slip of settlement.paySlips || []) {
      totalSlips += 1;
      const emp = slip.employee;
      const empId = slip.employeeId;
      const slipNetCents = toCents(slip.netSalary);

      if (!employeeMap.has(empId)) {
        const masterCbu = digitsOnly(emp?.cbu);
        const slipCbu = digitsOnly(slip.cbu);
        const effectiveCbu = masterCbu || slipCbu;
        const cbuSource = masterCbu
          ? 'EMPLOYEE_MASTER'
          : slipCbu
          ? 'PAYSLIP_SNAPSHOT'
          : 'NONE';

        employeeMap.set(empId, {
          employeeId: empId,
          fileNumber: emp?.fileNumber || '',
          fullName: `${emp?.lastName || ''}, ${emp?.firstName || ''}`.replace(/^,\s*|,\s*$/g, '').trim() || 'Colaborador',
          cuil: digitsOnly(emp?.cuil),
          departmentName: emp?.department?.name || 'Sin sector',
          paymentMethodName: emp?.paymentMethod?.name || slip.paymentMethod || 'CBU',
          bankAccountType: emp?.bankAccountType || 'CAJA_AHORRO_PESOS',
          rawCbu: effectiveCbu,
          masterCbu,
          slipCbu,
          cbuSource,
          cbuChangedSinceCalculation: Boolean(masterCbu && slipCbu && masterCbu !== slipCbu),
          netCents: 0,
          slipIds: [],
          settlementLabels: [],
        });
      }

      const agg = employeeMap.get(empId);
      agg.netCents += slipNetCents;
      agg.slipIds.push(slip.id);
      const label = settlement.settlementName || `Liq #${settlement.settlementNumber}`;
      if (!agg.settlementLabels.includes(label)) {
        agg.settlementLabels.push(label);
      }
    }
  }

  // Ordenar alfabéticamente por apellido y nombre / legajo
  const allBeneficiaries = [...employeeMap.values()].sort((a, b) =>
    a.fullName.localeCompare(b.fullName, 'es', { sensitivity: 'base' })
  );

  // Pasada 1: validar CBU individual y detectar colisiones de CBU duplicada entre legajos con neto > 0
  const cbuUsageCount = new Map();
  const validatedList = allBeneficiaries.map((item) => {
    const cbuValidation = item.rawCbu ? validateCbu(item.rawCbu) : { valid: false, normalized: '', isCvu: false };
    if (item.netCents > 0 && cbuValidation.valid && cbuValidation.normalized) {
      cbuUsageCount.set(cbuValidation.normalized, (cbuUsageCount.get(cbuValidation.normalized) || 0) + 1);
    }
    return { item, cbuValidation };
  });

  const duplicateCbus = new Set(
    [...cbuUsageCount.entries()].filter(([, cnt]) => cnt > 1).map(([cbu]) => cbu)
  );

  // Pasada 2: clasificar en readyRows vs excludedRows garantizando conciliación al centavo
  const readyRows = [];
  const excludedRows = [];
  const destinationBanksAvailableMap = new Map();
  const bankBreakdownMap = new Map();

  let totalNetCents = 0;
  let readyTotalCents = 0;
  let excludedTotalCents = 0;
  let hasNegativeNet = false;
  let cvuBlockedCount = 0;
  let missingOrInvalidCbuCount = 0;

  for (const { item, cbuValidation } of validatedList) {
    totalNetCents += item.netCents;

    const bankCode = cbuValidation.valid ? cbuValidation.bankCode : (item.rawCbu.length >= 3 ? item.rawCbu.slice(0, 3) : null);
    const bankName = bankCode ? (BCRA_BANK_CODES[bankCode] || getCbuBankName(item.rawCbu) || `Entidad ${bankCode}`) : 'Sin entidad';

    if (cbuValidation.valid && bankCode && item.netCents > 0) {
      destinationBanksAvailableMap.set(bankCode, bankName);
    }

    const baseRow = {
      employeeId: item.employeeId,
      fileNumber: item.fileNumber,
      fullName: item.fullName,
      cuil: item.cuil,
      departmentName: item.departmentName,
      paymentMethodName: item.paymentMethodName,
      bankAccountType: item.bankAccountType,
      cbu: cbuValidation.normalized || item.rawCbu || '',
      cbuSource: item.cbuSource,
      cbuChangedSinceCalculation: item.cbuChangedSinceCalculation,
      isCvu: Boolean(cbuValidation.isCvu),
      bankCode,
      bankName,
      netCents: item.netCents,
      netAmount: centsToDecimal(item.netCents),
      slipIds: item.slipIds,
      settlementLabels: item.settlementLabels,
      warnings: [],
    };

    let exclusionCode = null;
    let exclusionDetail = '';

    const pmUpper = String(item.paymentMethodName || '').toUpperCase();
    const isExplicitNonBank = pmUpper.includes('EFECTIVO') || pmUpper.includes('CHEQUE');

    if (item.netCents <= 0) {
      exclusionCode = 'NON_POSITIVE_NET';
      if (item.netCents < 0) {
        hasNegativeNet = true;
        exclusionDetail = `Neto negativo detectado ($${centsToDecimal(item.netCents).toFixed(2)}). Requiere revisión previa en liquidación.`;
      } else {
        exclusionDetail = EXCLUSION_REASON_LABELS.NON_POSITIVE_NET;
      }
    } else if (isExplicitNonBank) {
      exclusionCode = 'NON_BANK_PAYMENT_METHOD';
      exclusionDetail = `Medio de pago: ${item.paymentMethodName}`;
    } else if (!item.rawCbu) {
      exclusionCode = 'MISSING_CBU';
      exclusionDetail = EXCLUSION_REASON_LABELS.MISSING_CBU;
      missingOrInvalidCbuCount += 1;
    } else if (!cbuValidation.valid) {
      exclusionCode = 'INVALID_CBU';
      exclusionDetail = cbuValidation.errorMessage || EXCLUSION_REASON_LABELS.INVALID_CBU;
      missingOrInvalidCbuCount += 1;
    } else if (duplicateCbus.has(cbuValidation.normalized)) {
      exclusionCode = 'DUPLICATE_CBU';
      exclusionDetail = `CBU ${cbuValidation.normalized} asignada a múltiples colaboradores en el lote`;
    } else if (cbuValidation.isCvu && !allowCvu) {
      exclusionCode = 'CVU_BLOCKED_LCT';
      exclusionDetail = EXCLUSION_REASON_LABELS.CVU_BLOCKED_LCT;
      cvuBlockedCount += 1;
    } else if (destinationBankFilter !== 'ALL') {
      if (destinationBankFilter.startsWith('OTHER_THAN:')) {
        const excludedBank = destinationBankFilter.split(':')[1] || '';
        if (bankCode === excludedBank) {
          exclusionCode = 'BANK_FILTER_MISMATCH';
          exclusionDetail = `Pertenece al banco propio (${bankCode}) y el filtro actual selecciona otros bancos`;
        }
      } else if (bankCode !== destinationBankFilter) {
        exclusionCode = 'BANK_FILTER_MISMATCH';
        exclusionDetail = `Entidad ${bankCode} (${bankName}) distinta al filtro (${destinationBankFilter})`;
      }
    }

    if (!exclusionCode && manuallyExcludedSet.has(item.employeeId)) {
      exclusionCode = 'MANUALLY_EXCLUDED';
      exclusionDetail = EXCLUSION_REASON_LABELS.MANUALLY_EXCLUDED;
    }

    if (exclusionCode) {
      excludedTotalCents += item.netCents;
      excludedRows.push({
        ...baseRow,
        exclusionCode,
        exclusionReason: exclusionDetail || EXCLUSION_REASON_LABELS[exclusionCode] || exclusionCode,
      });
    } else {
      if (cbuValidation.isCvu && allowCvu) {
        baseRow.warnings.push('CVU_EXCEPTION_LCT');
      }
      if (item.cbuChangedSinceCalculation) {
        baseRow.warnings.push('CBU_UPDATED_AFTER_CALC');
      }
      readyTotalCents += item.netCents;
      readyRows.push(baseRow);

      const bdKey = bankCode || '000';
      if (!bankBreakdownMap.has(bdKey)) {
        bankBreakdownMap.set(bdKey, {
          bankCode: bdKey,
          bankName,
          count: 0,
          totalCents: 0,
          totalAmount: 0,
        });
      }
      const bd = bankBreakdownMap.get(bdKey);
      bd.count += 1;
      bd.totalCents += item.netCents;
      bd.totalAmount = centsToDecimal(bd.totalCents);
    }
  }

  // Validación cuenta débito de la empresa
  const companyCbuValidation = companyBank.bankCbu ? validateCbu(companyBank.bankCbu) : null;
  const companyBankMissing = !companyBank.bankCbu && !companyBank.bankAccountNumber;
  const companyCbuInvalid = Boolean(companyBank.bankCbu && companyCbuValidation && !companyCbuValidation.valid);

  // Control legal de plazos Art. 128 LCT (4° día hábil) y estado de liquidaciones
  const lctDeadline = calculateFourthBusinessDay(scopeData.year, scopeData.month);
  const openSettlements = scopeData.settlements.filter((s) => s.status !== 'CLOSED');
  const hasOpenPeriods = openSettlements.length > 0;
  const periodStatusSnapshot = hasOpenPeriods
    ? openSettlements.some((s) => s.status === 'DRAFT')
      ? 'DRAFT'
      : 'CALCULATED'
    : 'CLOSED';

  // Consultar historial de lotes previos para alertar anti-doble pago y sugerir secuencia
  const batchWhere =
    scopeData.scope === 'PAYROLL_PERIOD'
      ? { payrollPeriodId: scopeData.payrollPeriodId }
      : {
          OR: [
            ...(scopeData.fiscalPeriodId ? [{ fiscalPeriodId: scopeData.fiscalPeriodId }] : []),
            ...scopeData.settlements.map((s) => ({ payrollPeriodId: s.id })),
          ],
        };

  const previousBatchesRaw = await tenantPrisma.bankAccreditationBatch.findMany({
    where: batchWhere,
    orderBy: { createdAt: 'desc' },
    take: 20,
  });

  const accDateObj = new Date(`${accreditationDate}T00:00:00.000Z`);
  const sameDayChannelCount = await tenantPrisma.bankAccreditationBatch.count({
    where: {
      bankChannel,
      accreditationDate: accDateObj,
    },
  });

  const previousBatches = previousBatchesRaw.map((b) => ({
    id: b.id,
    scope: b.scope,
    periodLabel: b.periodLabel,
    periodStatusSnapshot: b.periodStatusSnapshot,
    bankChannel: b.bankChannel,
    destinationBankFilter: b.destinationBankFilter,
    accreditationDate: b.accreditationDate ? new Date(b.accreditationDate).toISOString().slice(0, 10) : '',
    paymentConcept: b.paymentConcept,
    sequenceNumber: b.sequenceNumber,
    recordsCount: b.recordsCount,
    excludedCount: b.excludedCount,
    totalNetAmount: Number(b.totalNetAmount || 0),
    fileName: b.fileName,
    fileSha256: b.fileSha256,
    createdByName: b.createdByName || 'Operador',
    createdAt: b.createdAt,
  }));

  const bankBreakdown = [...bankBreakdownMap.values()]
    .map((b) => ({
      ...b,
      pctOfReadyNet: readyTotalCents > 0 ? Math.round((b.totalCents / readyTotalCents) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.totalCents - a.totalCents);

  const destinationBanksAvailable = [...destinationBanksAvailableMap.entries()]
    .map(([code, name]) => ({ code, name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));

  return {
    meta: {
      scope: scopeData.scope,
      payrollPeriodId: scopeData.payrollPeriodId,
      fiscalPeriodId: scopeData.fiscalPeriodId,
      year: scopeData.year,
      month: scopeData.month,
      periodLabel: scopeData.periodLabel,
      periodStatusSnapshot,
      bankChannel,
      channelSpec,
      accreditationDate,
      paymentConcept,
      destinationBankFilter,
      allowCvu,
      suggestedSequenceNumber: sameDayChannelCount + 1,
      availableSettlements: scopeData.availableSettlements,
    },
    company: {
      ...company,
      ...companyBank,
      originBankCode: companyCbuValidation?.valid ? companyCbuValidation.bankCode : null,
      originBankName: companyCbuValidation?.valid ? companyCbuValidation.bankName : companyBank.bankName || null,
    },
    summary: {
      totalSlips,
      totalEmployees: allBeneficiaries.length,
      totalNetCents,
      totalNetAmount: centsToDecimal(totalNetCents),
      readyCount: readyRows.length,
      readyTotalCents,
      readyNetAmount: centsToDecimal(readyTotalCents),
      excludedCount: excludedRows.length,
      excludedTotalCents,
      excludedNetAmount: centsToDecimal(excludedTotalCents),
      reconciliationDiffCents: totalNetCents - (readyTotalCents + excludedTotalCents),
      warningRowsCount: readyRows.filter((r) => r.warnings.length > 0).length,
      cvuBlockedCount,
      missingOrInvalidCbuCount,
      duplicateCbusCount: duplicateCbus.size,
    },
    legalAlerts: {
      hasOpenPeriods,
      openSettlementsNames: openSettlements.map((s) => s.settlementName || `Liq #${s.settlementNumber}`),
      lctFourthBusinessDayIso: lctDeadline.dueDateIso,
      lctFourthBusinessDayDisplay: lctDeadline.dueDateDisplay,
      isAfterLegalDeadline: lctDeadline.isLate(accreditationDate),
      isAccreditationWeekend: lctDeadline.isWeekend(accreditationDate),
      hasNegativeNet,
      hasDuplicateCbus: duplicateCbus.size > 0,
      duplicateCbus: [...duplicateCbus],
      cvuBlockedCount,
      companyBankMissing,
      companyCbuInvalid,
      requiresEncryptorNotice: Boolean(channelSpec.requiresEncryptorNotice),
      hasPreviousBatches: previousBatches.length > 0,
      previousBatchesCount: previousBatches.length,
    },
    readyRows,
    excludedRows,
    bankBreakdown,
    destinationBanksAvailable,
    previousBatches,
  };
}

/**
 * Genera el archivo TXT bancario validando integridad TOCTOU, firma SHA-256,
 * persistiendo opcionalmente los datos bancarios de empresa y auditando el lote emitido.
 */
export async function exportBankAccreditation(tenantPrisma, payload = {}, companyContext = {}, userContext = null) {
  const preview = await previewBankAccreditation(tenantPrisma, payload, companyContext);

  if (preview.readyRows.length === 0) {
    throw createHttpError(
      400,
      'No hay colaboradores válidos para acreditar con los filtros y validaciones actuales.'
    );
  }
  if (preview.legalAlerts.companyCbuInvalid) {
    throw createHttpError(
      400,
      'La CBU de la cuenta débito de la empresa no supera el dígito verificador BCRA (22 dígitos).'
    );
  }
  if (preview.legalAlerts.companyBankMissing) {
    throw createHttpError(
      400,
      'Debe informar la CBU o el número de cuenta débito de la empresa ordenante antes de emitir el archivo TXT.'
    );
  }
  if (preview.legalAlerts.hasOpenPeriods && !payload.openPeriodConfirmed) {
    throw createHttpError(
      400,
      'La liquidación seleccionada aún está abierta (no cerrada). Debe confirmar explícitamente su emisión.'
    );
  }

  // Guardián de concurrencia (TOCTOU): garantiza que la nómina no cambió entre preview y descarga
  if (
    payload.expectedCount !== undefined &&
    payload.expectedCount !== null &&
    Number(payload.expectedCount) !== preview.summary.readyCount
  ) {
    throw createHttpError(
      409,
      'La cantidad de registros válidos cambió desde la última previsualización. Actualizá la vista previa antes de descargar.'
    );
  }
  if (
    payload.expectedTotalCents !== undefined &&
    payload.expectedTotalCents !== null &&
    Number(payload.expectedTotalCents) !== preview.summary.readyTotalCents
  ) {
    throw createHttpError(
      409,
      'El importe total a acreditar cambió desde la última previsualización. Actualizá la vista previa antes de descargar.'
    );
  }

  const accDateObj = new Date(`${preview.meta.accreditationDate}T00:00:00.000Z`);
  const periodLabel = `${preview.meta.year}${String(preview.meta.month).padStart(2, '0')}`;
  const userName =
    userContext?.fullName ||
    [userContext?.firstName, userContext?.lastName].filter(Boolean).join(' ').trim() ||
    userContext?.email ||
    'Operador';

  const maxAttempts = 3;
  let lastError = null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const result = await tenantPrisma.$transaction(async (tx) => {
        if (payload.saveCompanyBankParams && attempt === 0) {
          const existingProfile = await tx.companyProfile.findFirst({
            where: { deletedAt: null },
            select: { id: true },
          });
          if (existingProfile) {
            await tx.companyProfile.update({
              where: { id: existingProfile.id },
              data: {
                bankName: preview.company.bankName || null,
                bankCbu: preview.company.bankCbu || null,
                bankAccountNumber: preview.company.bankAccountNumber || null,
                bankBranchCode: preview.company.bankBranchCode || null,
                bankAgreementCode: preview.company.bankAgreementCode || null,
              },
            });
          }
        }

        const seqAgg = await tx.bankAccreditationBatch.aggregate({
          where: {
            bankChannel: preview.meta.bankChannel,
            accreditationDate: accDateObj,
          },
          _max: { sequenceNumber: true },
        });
        const nextSuggestedSeq = Number(seqAgg?._max?.sequenceNumber || 0) + 1;
        const sequenceNumber =
          attempt === 0 && payload.sequenceNumber
            ? Math.max(1, Number(payload.sequenceNumber))
            : nextSuggestedSeq;

        const fileArtifact = buildBankAccreditationFile({
          channel: preview.meta.bankChannel,
          company: preview.company,
          companyBank: preview.company,
          rows: preview.readyRows,
          accreditationDate: preview.meta.accreditationDate,
          sequenceNumber,
          paymentConcept: preview.meta.paymentConcept,
          periodLabel,
        });

        const batch = await tx.bankAccreditationBatch.create({
          data: {
            scope: preview.meta.scope,
            payrollPeriodId: preview.meta.payrollPeriodId,
            fiscalPeriodId: preview.meta.fiscalPeriodId,
            periodLabel: preview.meta.periodLabel,
            periodStatusSnapshot: preview.meta.periodStatusSnapshot,
            bankChannel: preview.meta.bankChannel,
            destinationBankFilter: preview.meta.destinationBankFilter,
            accreditationDate: accDateObj,
            paymentConcept: preview.meta.paymentConcept,
            sequenceNumber,
            recordsCount: fileArtifact.recordsCount,
            excludedCount: preview.summary.excludedCount,
            totalNetAmount: centsToDecimal(fileArtifact.totalCents),
            excludedNetAmount: preview.summary.excludedNetAmount,
            fileName: fileArtifact.fileName,
            fileEncoding: fileArtifact.encoding,
            fileSha256: fileArtifact.sha256,
            allowCvuUsed: preview.meta.allowCvu,
            openPeriodConfirmed: Boolean(payload.openPeriodConfirmed),
            companyBankSnapshot: {
              bankName: preview.company.bankName || null,
              bankCbuLast4: preview.company.bankCbu ? preview.company.bankCbu.slice(-4) : null,
              bankBranchCode: preview.company.bankBranchCode || null,
              bankAgreementCode: preview.company.bankAgreementCode || null,
            },
            summaryPayload: {
              totalSlips: preview.summary.totalSlips,
              totalNetAmount: preview.summary.totalNetAmount,
              bankBreakdown: preview.bankBreakdown,
            },
            createdBy: userContext?.userId || userContext?.id || null,
            createdByName: userName,
          },
        });

        return {
          batch,
          buffer: fileArtifact.buffer,
          fileName: fileArtifact.fileName,
          mimeType: fileArtifact.mimeType,
          encoding: fileArtifact.encoding,
          sha256: fileArtifact.sha256,
          recordsCount: fileArtifact.recordsCount,
          totalCents: fileArtifact.totalCents,
          sequenceNumber,
        };
      });

      return result;
    } catch (err) {
      if (err?.code === 'P2002' && attempt < maxAttempts - 1) {
        lastError = err;
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}

export async function listBankAccreditationBatches(
  tenantPrisma,
  { payrollPeriodId = null, fiscalPeriodId = null, limit = 25 } = {}
) {
  await ensureTenantPayrollSchema(tenantPrisma);

  const where = {};
  if (payrollPeriodId) where.payrollPeriodId = payrollPeriodId;
  else if (fiscalPeriodId) where.fiscalPeriodId = fiscalPeriodId;

  const take = Math.min(Math.max(Number(limit) || 25, 1), 100);
  const batches = await tenantPrisma.bankAccreditationBatch.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take,
  });

  return batches.map((b) => ({
    id: b.id,
    scope: b.scope,
    payrollPeriodId: b.payrollPeriodId,
    fiscalPeriodId: b.fiscalPeriodId,
    periodLabel: b.periodLabel,
    periodStatusSnapshot: b.periodStatusSnapshot,
    bankChannel: b.bankChannel,
    destinationBankFilter: b.destinationBankFilter,
    accreditationDate: b.accreditationDate ? new Date(b.accreditationDate).toISOString().slice(0, 10) : '',
    paymentConcept: b.paymentConcept,
    sequenceNumber: b.sequenceNumber,
    recordsCount: b.recordsCount,
    excludedCount: b.excludedCount,
    totalNetAmount: Number(b.totalNetAmount || 0),
    excludedNetAmount: Number(b.excludedNetAmount || 0),
    fileName: b.fileName,
    fileEncoding: b.fileEncoding,
    fileSha256: b.fileSha256,
    allowCvuUsed: b.allowCvuUsed,
    openPeriodConfirmed: b.openPeriodConfirmed,
    createdByName: b.createdByName || 'Operador',
    createdAt: b.createdAt,
  }));
}
