import crypto from 'crypto';
import { ensureTenantPersonnelSchema } from '../../services/tenantProvisioner.service.js';
import {
  assertMasterArcaCctExists,
  hydrateSalaryScale,
  hydrateSalaryScales,
} from '../../services/arcaCatalog.service.js';
import {
  extractScalePeriodYearMonth,
  resolveSalaryScaleAmountForPeriod,
} from './payroll.calculator.js';
import { recordBulkScaleCareerEvents } from '../employees/services/employeeCareerHistory.service.js';
import { normalizeUtcNoonDate } from '../../utils/dateFormat.js';

/**
 * Determina el período de referencia vigente:
 * - Si se pasa year/month explícitos, usa ese período.
 * - Caso contrario, usa el período fiscal OPEN más reciente.
 * - Si no hay ningún período OPEN, usa la fecha actual del servidor.
 */
export async function resolveEffectiveScaleReferencePeriod(tenantPrisma, { year, month } = {}) {
  if (year && month) {
    const y = Number(year);
    const m = Number(month);
    return {
      year: y,
      month: m,
      ym: y * 100 + m,
      source: 'EXPLICIT_PERIOD',
      fiscalPeriodId: null,
    };
  }

  const activeFiscal = tenantPrisma.payrollFiscalPeriod?.findFirst
    ? await tenantPrisma.payrollFiscalPeriod.findFirst({
        where: { status: 'OPEN' },
        orderBy: [{ year: 'desc' }, { month: 'desc' }],
      })
    : null;

  if (activeFiscal) {
    const y = Number(activeFiscal.year);
    const m = Number(activeFiscal.month);
    return {
      year: y,
      month: m,
      ym: y * 100 + m,
      source: 'OPEN_FISCAL_PERIOD',
      fiscalPeriodId: activeFiscal.id,
    };
  }

  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  return {
    year: y,
    month: m,
    ym: y * 100 + m,
    source: 'CURRENT_DATE',
    fiscalPeriodId: null,
  };
}

/**
 * Obtiene el conjunto de períodos Año-Mes (YYYYMM) cerrados formalmente en la empresa.
 */
async function getClosedYearMonthSet(tenantPrisma) {
  const closedYMSet = new Set();

  const [closedFiscalPeriods, closingAudits, closedPayrollPeriods, openFiscalPeriods] = await Promise.all([
    tenantPrisma.payrollFiscalPeriod?.findMany
      ? tenantPrisma.payrollFiscalPeriod.findMany({
          where: { status: 'CLOSED' },
          include: {
            settlements: { select: { id: true } },
          },
        })
      : Promise.resolve([]),
    tenantPrisma.payrollClosingAudit?.findMany
      ? tenantPrisma.payrollClosingAudit.findMany({
          where: { scope: 'FISCAL_PERIOD' },
          select: { fiscalPeriodId: true, year: true, month: true },
        })
      : Promise.resolve([]),
    tenantPrisma.payrollPeriod?.findMany
      ? tenantPrisma.payrollPeriod.findMany({
          where: { status: 'CLOSED' },
          select: { year: true, month: true },
        })
      : Promise.resolve([]),
    tenantPrisma.payrollFiscalPeriod?.findMany
      ? tenantPrisma.payrollFiscalPeriod.findMany({
          where: { status: 'OPEN' },
          select: { year: true, month: true },
        })
      : Promise.resolve([]),
  ]);

  const openYMSet = new Set(openFiscalPeriods.map((fp) => Number(fp.year) * 100 + Number(fp.month)));
  const auditedKeys = new Set();
  for (const audit of closingAudits || []) {
    if (audit.fiscalPeriodId) auditedKeys.add(audit.fiscalPeriodId);
    if (audit.year && audit.month) auditedKeys.add(`${audit.year}-${audit.month}`);
  }

  for (const fp of closedFiscalPeriods || []) {
    const hasAudit = auditedKeys.has(fp.id) || auditedKeys.has(`${fp.year}-${fp.month}`);
    const hasSettlements = (fp.settlements?.length || 0) > 0;
    // Ignorar registros CLOSED huérfanos sin liquidaciones, sin closedBy y sin acta
    if (hasSettlements || fp.closedBy || hasAudit) {
      closedYMSet.add(Number(fp.year) * 100 + Number(fp.month));
    }
  }

  for (const pp of closedPayrollPeriods || []) {
    const ym = Number(pp.year) * 100 + Number(pp.month);
    if (!openYMSet.has(ym)) {
      closedYMSet.add(ym);
    }
  }

  return closedYMSet;
}

function isRangeFullyClosed(fromYM, toYM, closedYMSet) {
  if (!fromYM || !toYM || fromYM > toYM || closedYMSet.size === 0) return false;
  let y = Math.floor(fromYM / 100);
  let m = fromYM % 100;
  const endY = Math.floor(toYM / 100);
  const endM = toYM % 100;
  let guard = 0;

  while ((y < endY || (y === endY && m <= endM)) && guard < 120) {
    if (!closedYMSet.has(y * 100 + m)) {
      return false;
    }
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    guard += 1;
  }
  return guard > 0;
}

function enrichScalePeriodStatus(period, refYM, closedYMSet) {
  const fromInfo = extractScalePeriodYearMonth(period.validFrom);
  const toInfo = extractScalePeriodYearMonth(period.validTo);
  const fromYM = fromInfo?.ym || 0;
  const toYM = toInfo?.ym || 0;

  const isClosedPeriod = Boolean(
    fromYM &&
      toYM &&
      ((toYM < refYM && !(fromYM <= refYM && refYM <= toYM)) || isRangeFullyClosed(fromYM, toYM, closedYMSet))
  );
  const isCurrentPeriod = !isClosedPeriod && Boolean(fromYM && toYM && fromYM <= refYM && refYM <= toYM);
  const isFuturePeriod = !isClosedPeriod && Boolean(fromYM && fromYM > refYM);

  return {
    id: period.id,
    validFrom: period.validFrom,
    validTo: period.validTo,
    fromYM,
    toYM,
    amount: Number(period.amount),
    increaseType: period.increaseType,
    increaseValue: period.increaseValue !== null && period.increaseValue !== undefined ? Number(period.increaseValue) : null,
    rounding: period.rounding,
    isClosedPeriod,
    isCurrentPeriod,
    isFuturePeriod,
    periodStatus: isClosedPeriod ? 'CLOSED' : (isCurrentPeriod ? 'CURRENT' : 'FUTURE'),
  };
}

/**
 * Valida opcionalmente que los colaboradores activos cuenten con una nómina asignada y con vigencia
 * cargada para el período indicado, y sincroniza `salary_scales.amount` y `employees.basic_salary`
 * con el básico vigente del período de referencia (período fiscal OPEN o fecha actual).
 */
export async function validateAndSyncSalaryScalesForPeriod(
  tenantPrisma,
  { year, month, requireExplicitPeriodMatch = false, actor = null } = {}
) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  if (!tenantPrisma.salaryScale?.findMany || !tenantPrisma.employee?.findMany) {
    return { syncedScales: 0, syncedEmployees: 0, skipped: true };
  }

  const refPeriod = await resolveEffectiveScaleReferencePeriod(tenantPrisma, { year, month });
  const targetYM = refPeriod.ym;
  const mm = String(refPeriod.month).padStart(2, '0');

  const [scales, nonInactiveEmployees] = await Promise.all([
    tenantPrisma.salaryScale.findMany({
      where: { deletedAt: null },
      include: {
        periods: {
          orderBy: { validFrom: 'asc' },
        },
      },
      orderBy: [{ name: 'asc' }],
    }),
    tenantPrisma.employee.findMany({
      where: { deletedAt: null, status: { not: 'INACTIVE' } },
      select: {
        id: true,
        fileNumber: true,
        firstName: true,
        lastName: true,
        departmentId: true,
        jobPositionId: true,
        salaryScaleId: true,
        workShiftId: true,
        isPartTime: true,
        partTimePercentage: true,
        weeklyWorkingHours: true,
        monthlyWorkingHours: true,
        contractModalityCode: true,
        status: true,
        basicSalary: true,
      },
    }),
  ]);

  const activeEmployees = nonInactiveEmployees.filter((e) => e.status === 'ACTIVE');

  const validScaleIds = new Set(scales.map((s) => s.id));
  const activeCountByScaleId = new Map();
  for (const emp of activeEmployees) {
    if (emp.salaryScaleId && validScaleIds.has(emp.salaryScaleId)) {
      activeCountByScaleId.set(emp.salaryScaleId, (activeCountByScaleId.get(emp.salaryScaleId) || 0) + 1);
    }
  }

  if (requireExplicitPeriodMatch) {
    if (scales.length === 0) {
      const err = new Error(
        `No se puede habilitar el período ${mm}/${refPeriod.year} porque no existen nóminas de sueldo básico configuradas en la empresa. Registre al menos una nómina en Sueldos → Nómina (Sueldos Básicos).`
      );
      err.status = 400;
      throw err;
    }

    const employeesWithoutScale = activeEmployees.filter(
      (e) => !e.salaryScaleId || !validScaleIds.has(e.salaryScaleId)
    );
    if (employeesWithoutScale.length > 0) {
      const sample = employeesWithoutScale
        .slice(0, 5)
        .map((e) => `Leg. ${e.fileNumber || '-'} (${e.lastName || ''}, ${e.firstName || ''})`)
        .join(', ');
      const extra = employeesWithoutScale.length > 5 ? ` y ${employeesWithoutScale.length - 5} más` : '';
      const err = new Error(
        `No se puede habilitar el período ${mm}/${refPeriod.year} porque ${employeesWithoutScale.length} colaborador(es) activo(s) no tienen una nómina asignada para el período de la liquidación (${sample}${extra}). Asigne una nómina en Personal antes de abrir el período.`
      );
      err.status = 400;
      throw err;
    }

    // Validar que las nóminas activas que utilizan tramos por vigencia tengan asignado un tramo para el período que se abre
    const scalesWithPeriodsMissingTarget = scales.filter((scale) => {
      const hasPeriods = Array.isArray(scale.periods) && scale.periods.length > 0;
      const activeAssigned = activeCountByScaleId.get(scale.id) || 0;
      if (!hasPeriods || activeAssigned === 0) return false;
      return !scale.periods.some((p) => {
        const f = extractScalePeriodYearMonth(p.validFrom);
        const t = extractScalePeriodYearMonth(p.validTo);
        return f && t && f.ym <= targetYM && targetYM <= t.ym;
      });
    });

    if (scalesWithPeriodsMissingTarget.length > 0) {
      const sample = scalesWithPeriodsMissingTarget
        .slice(0, 5)
        .map((s) => `${s.name}${s.cctCode ? ` [CCT ${s.cctCode}]` : ''}`)
        .join(', ');
      const extra =
        scalesWithPeriodsMissingTarget.length > 5
          ? ` y ${scalesWithPeriodsMissingTarget.length - 5} más`
          : '';
      const err = new Error(
        `No se puede habilitar el período ${mm}/${refPeriod.year} porque ${scalesWithPeriodsMissingTarget.length} nómina(s) con escalas por período no tienen vigencia salarial cargada para ${mm}/${refPeriod.year} (${sample}${extra}). Cargue el tramo correspondiente en Sueldos → Nómina (Sueldos Básicos) → Actualización Masiva.`
      );
      err.status = 400;
      throw err;
    }
  }

  let syncedScales = 0;
  let syncedEmployees = 0;
  const scalesToUpdate = [];
  const scaleIdsToSyncEmployees = [];
  const scalesById = new Map();
  const targetAmountsByScaleId = new Map();
  const referenceIdByScaleId = new Map();

  for (const scale of scales) {
    const effectiveAmount = resolveSalaryScaleAmountForPeriod(scale, refPeriod.year, refPeriod.month);
    const nominalAmount = Number(scale.amount || 0);
    const scaleNeedsUpdate = Math.abs(nominalAmount - effectiveAmount) > 0.009;
    const outdatedNonInactive = nonInactiveEmployees.filter(
      (e) => e.salaryScaleId === scale.id && Math.abs(Number(e.basicSalary || 0) - effectiveAmount) > 0.009
    );

    scalesById.set(scale.id, scale);
    targetAmountsByScaleId.set(scale.id, effectiveAmount);
    referenceIdByScaleId.set(scale.id, `SCALE_SYNC:${refPeriod.year}-${mm}:${scale.id}`);

    if (scaleNeedsUpdate) {
      syncedScales += 1;
      scalesToUpdate.push({ id: scale.id, amount: effectiveAmount });
    }

    if (scaleNeedsUpdate || outdatedNonInactive.length > 0) {
      syncedEmployees += outdatedNonInactive.length;
      scaleIdsToSyncEmployees.push({ scaleId: scale.id, amount: effectiveAmount });
    }
  }

  if (scalesToUpdate.length > 0 || scaleIdsToSyncEmployees.length > 0) {
    await tenantPrisma.$transaction(async (tx) => {
      for (const sUpd of scalesToUpdate) {
        await tx.salaryScale.update({
          where: { id: sUpd.id },
          data: { amount: sUpd.amount },
        });
      }
      for (const empSync of scaleIdsToSyncEmployees) {
        await tx.employee.updateMany({
          where: { salaryScaleId: empSync.scaleId, deletedAt: null, status: { not: 'INACTIVE' } },
          data: { basicSalary: empSync.amount },
        });
      }
      await recordBulkScaleCareerEvents(tx, {
        employeesBefore: nonInactiveEmployees,
        scalesById,
        targetAmountsByScaleId,
        effectiveDate: new Date(Date.UTC(refPeriod.year, refPeriod.month - 1, 1, 12, 0, 0)),
        source: 'SCALE_PERIOD_SYNC',
        reason: `Sincronización paritaria de nómina período ${mm}/${refPeriod.year}`,
        referenceIdByScaleId,
        deduplicateByReference: true,
        actor,
      });
    });
  }

  return {
    referencePeriod: refPeriod,
    syncedScales,
    syncedEmployees,
  };
}

/**
 * Valida y normaliza el código de Convenio Colectivo (CCT) contra el catálogo MASTER de ARCA.
 */
async function resolveValidCctCode(rawCctCode) {
  return assertMasterArcaCctExists(rawCctCode);
}

/**
 * Construye el filtro Prisma compartido para consultas y actualizaciones masivas de nóminas.
 */
function buildSalaryScaleWhere({ search, cctCode, isInternOnly, isDirectorOnly, scaleIds } = {}) {
  const where = { deletedAt: null };
  if (search && search.trim()) {
    const term = search.trim();
    where.OR = [
      { name: { contains: term } },
      { code: { contains: term } },
      { cctCode: { contains: term } },
      { description: { contains: term } },
    ];
  }
  if (cctCode && String(cctCode).trim() !== '' && cctCode !== 'ALL') {
    const cleanCct = String(cctCode).trim();
    where.cctCode = cleanCct === 'NO_CCT' ? null : cleanCct;
  }
  if (isInternOnly !== undefined && isInternOnly !== null && isInternOnly !== '') {
    where.isInternOnly = isInternOnly === 'true' || isInternOnly === true;
  }
  if (isDirectorOnly !== undefined && isDirectorOnly !== null && isDirectorOnly !== '') {
    where.isDirectorOnly = isDirectorOnly === 'true' || isDirectorOnly === true;
  }
  if (Array.isArray(scaleIds)) {
    where.id = { in: scaleIds };
  }
  return where;
}

export async function syncSalaryScalesForActivePeriod(
  tenantPrisma,
  { year, month, actor = null } = {}
) {
  return validateAndSyncSalaryScalesForPeriod(tenantPrisma, {
    year,
    month,
    requireExplicitPeriodMatch: false,
    actor,
  });
}

/**
 * Lista las nóminas / escalas salariales activas con conteo de colaboradores asignados (solo lectura).
 */
export async function listSalaryScales(tenantPrisma, { search, cctCode, isInternOnly, isDirectorOnly } = {}) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const where = buildSalaryScaleWhere({ search, cctCode, isInternOnly, isDirectorOnly });

  const [rawScales, refPeriod, closedYMSet] = await Promise.all([
    tenantPrisma.salaryScale.findMany({
      where,
      include: {
        periods: {
          orderBy: { validFrom: 'asc' },
        },
        _count: {
          select: {
            employees: {
              where: { deletedAt: null, status: 'ACTIVE' },
            },
          },
        },
      },
      orderBy: [{ cctCode: 'asc' }, { amount: 'asc' }, { name: 'asc' }],
    }),
    resolveEffectiveScaleReferencePeriod(tenantPrisma),
    getClosedYearMonthSet(tenantPrisma),
  ]);

  const scales = await hydrateSalaryScales(rawScales);

  return scales.map((scale) => {
    const effectiveAmount = resolveSalaryScaleAmountForPeriod(scale, refPeriod.year, refPeriod.month);
    const nominalAmount = Number(scale.amount);
    const enrichedPeriods = (scale.periods || []).map((p) => enrichScalePeriodStatus(p, refPeriod.ym, closedYMSet));
    const visiblePeriods = enrichedPeriods.filter((p) => !p.isClosedPeriod);

    return {
      id: scale.id,
      name: scale.name,
      code: scale.code,
      cctCode: scale.cctCode || null,
      cct: scale.cct || null,
      description: scale.description,
      amount: effectiveAmount,
      nominalAmount,
      referencePeriod: refPeriod,
      isInternOnly: Boolean(scale.isInternOnly),
      isDirectorOnly: Boolean(scale.isDirectorOnly),
      assignedEmployeesCount: scale._count?.employees || 0,
      employeesCount: scale._count?.employees || 0,
      _count: scale._count,
      periods: enrichedPeriods,
      visiblePeriods,
      createdAt: scale.createdAt,
      updatedAt: scale.updatedAt,
    };
  });
}

/**
 * Obtiene el detalle de una nómina por ID.
 */
export async function getSalaryScaleById(tenantPrisma, id) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const [rawScale, refPeriod, closedYMSet] = await Promise.all([
    tenantPrisma.salaryScale.findFirst({
      where: { id, deletedAt: null },
      include: {
        periods: {
          orderBy: { validFrom: 'asc' },
        },
        employees: {
          where: { deletedAt: null },
          select: {
            id: true,
            fileNumber: true,
            lastName: true,
            firstName: true,
            status: true,
            basicSalary: true,
          },
        },
      },
    }),
    resolveEffectiveScaleReferencePeriod(tenantPrisma),
    getClosedYearMonthSet(tenantPrisma),
  ]);

  if (!rawScale) {
    const err = new Error('Nómina no encontrada');
    err.status = 404;
    throw err;
  }

  const scale = await hydrateSalaryScale(rawScale);
  const effectiveAmount = resolveSalaryScaleAmountForPeriod(scale, refPeriod.year, refPeriod.month);
  const enrichedPeriods = (scale.periods || []).map((p) => enrichScalePeriodStatus(p, refPeriod.ym, closedYMSet));

  return {
    ...scale,
    cctCode: scale.cctCode || null,
    cct: scale.cct || null,
    amount: effectiveAmount,
    nominalAmount: Number(scale.amount),
    referencePeriod: refPeriod,
    periods: enrichedPeriods,
    visiblePeriods: enrichedPeriods.filter((p) => !p.isClosedPeriod),
    isInternOnly: Boolean(scale.isInternOnly),
    isDirectorOnly: Boolean(scale.isDirectorOnly),
    employees: scale.employees.map((e) => ({
      ...e,
      basicSalary: Number(e.basicSalary),
    })),
  };
}

/**
 * Crea un nuevo registro de nómina.
 */
export async function createSalaryScale(tenantPrisma, data) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const cctCode = await resolveValidCctCode(data.cctCode);

  const rawScale = await tenantPrisma.salaryScale.create({
    data: {
      name: data.name.trim(),
      code: data.code?.trim() || null,
      cctCode: cctCode ?? null,
      description: data.description?.trim() || null,
      amount: Number(data.amount),
      isInternOnly: Boolean(data.isInternOnly),
      isDirectorOnly: Boolean(data.isDirectorOnly),
    },
  });

  const scale = await hydrateSalaryScale(rawScale);

  return {
    ...scale,
    cctCode: scale.cctCode || null,
    cct: scale.cct || null,
    amount: Number(scale.amount),
    isInternOnly: Boolean(scale.isInternOnly),
    isDirectorOnly: Boolean(scale.isDirectorOnly),
  };
}

/**
 * Actualiza una nómina y sincroniza en cascada el sueldo básico de los colaboradores asociados.
 */
export async function updateSalaryScale(tenantPrisma, id, data, actor = null) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const existing = await tenantPrisma.salaryScale.findFirst({
    where: { id, deletedAt: null },
    include: {
      periods: {
        orderBy: { validFrom: 'asc' },
      },
    },
  });

  if (!existing) {
    const err = new Error('Nómina no encontrada');
    err.status = 404;
    throw err;
  }

  const cctCode = await resolveValidCctCode(data.cctCode);

  const updateData = {};
  if (data.name !== undefined) updateData.name = data.name.trim();
  if (data.code !== undefined) updateData.code = data.code ? data.code.trim() : null;
  if (cctCode !== undefined) updateData.cctCode = cctCode;
  if (data.description !== undefined) updateData.description = data.description ? data.description.trim() : null;
  if (data.amount !== undefined) updateData.amount = Number(data.amount);
  if (data.isInternOnly !== undefined) updateData.isInternOnly = Boolean(data.isInternOnly);
  if (data.isDirectorOnly !== undefined) updateData.isDirectorOnly = Boolean(data.isDirectorOnly);

  const hasAmountUpdate = data.amount !== undefined;
  const newAmount = hasAmountUpdate ? Number(data.amount) : null;
  const refPeriod = hasAmountUpdate
    ? await resolveEffectiveScaleReferencePeriod(tenantPrisma)
    : null;

  const affectedBefore = hasAmountUpdate
    ? await tenantPrisma.employee.findMany({
        where: { salaryScaleId: id, deletedAt: null, status: { not: 'INACTIVE' } },
        select: {
          id: true,
          departmentId: true,
          jobPositionId: true,
          salaryScaleId: true,
          workShiftId: true,
          basicSalary: true,
          isPartTime: true,
          partTimePercentage: true,
          weeklyWorkingHours: true,
          monthlyWorkingHours: true,
          contractModalityCode: true,
          status: true,
        },
      })
    : [];

  let affectedEmployeesCount = 0;

  const rawUpdated = await tenantPrisma.$transaction(async (tx) => {
    const updatedRow = await tx.salaryScale.update({
      where: { id },
      data: updateData,
    });

    if (hasAmountUpdate && refPeriod) {
      const refYM = refPeriod.ym;
      const periodStart = new Date(Date.UTC(refPeriod.year, refPeriod.month - 1, 1, 12, 0, 0));
      const periodEnd = new Date(Date.UTC(refPeriod.year, refPeriod.month, 0, 12, 0, 0));
      const prevMonthEnd = new Date(Date.UTC(refPeriod.year, refPeriod.month - 1, 0, 12, 0, 0));
      const existingPeriods = Array.isArray(existing.periods) ? existing.periods : [];

      if (existingPeriods.length > 0) {
        const coveringPeriods = existingPeriods.filter((p) => {
          const f = extractScalePeriodYearMonth(p.validFrom);
          const t = extractScalePeriodYearMonth(p.validTo);
          return f && t && f.ym <= refYM && refYM <= t.ym;
        });

        if (coveringPeriods.length > 0) {
          for (const p of coveringPeriods) {
            const f = extractScalePeriodYearMonth(p.validFrom);
            if (f && f.ym < refYM) {
              // Preservar los meses anteriores cerrados/históricos y abrir tramo vigente desde refPeriod
              await tx.salaryScalePeriod.update({
                where: { id: p.id },
                data: { validTo: prevMonthEnd },
              });
              await tx.salaryScalePeriod.create({
                data: {
                  id: crypto.randomUUID(),
                  salaryScaleId: id,
                  validFrom: periodStart,
                  validTo: p.validTo,
                  amount: newAmount,
                  increaseType: 'MANUAL_EDIT',
                  increaseValue: null,
                  rounding: p.rounding || 'NONE',
                },
              });
            } else {
              await tx.salaryScalePeriod.update({
                where: { id: p.id },
                data: { amount: newAmount },
              });
            }
          }
        } else {
          // Si solo existían tramos pasados (toYM < refYM), crear tramo vigente para evitar fallback al monto viejo
          await tx.salaryScalePeriod.create({
            data: {
              id: crypto.randomUUID(),
              salaryScaleId: id,
              validFrom: periodStart,
              validTo: periodEnd,
              amount: newAmount,
              increaseType: 'MANUAL_EDIT',
              increaseValue: null,
              rounding: 'NONE',
            },
          });
        }
      }

      const updateResult = await tx.employee.updateMany({
        where: { salaryScaleId: id, deletedAt: null, status: { not: 'INACTIVE' } },
        data: { basicSalary: newAmount },
      });
      affectedEmployeesCount = updateResult.count;

      if (affectedBefore.length > 0) {
        await recordBulkScaleCareerEvents(tx, {
          employeesBefore: affectedBefore,
          scalesById: new Map([[id, updatedRow]]),
          targetAmountsByScaleId: new Map([[id, newAmount]]),
          effectiveDate: new Date(),
          source: 'SALARY_SCALE_UPDATE',
          reason: `Actualización de nómina "${updatedRow.name}"`,
          actor,
        });
      }
    }

    return updatedRow;
  });

  const rawWithPeriods = await tenantPrisma.salaryScale.findFirst({
    where: { id },
    include: { periods: { orderBy: { validFrom: 'asc' } } },
  });
  const updated = await hydrateSalaryScale(rawWithPeriods || rawUpdated);

  return {
    ...updated,
    cctCode: updated.cctCode || null,
    cct: updated.cct || null,
    amount: Number(updated.amount),
    referencePeriod: refPeriod,
    isInternOnly: Boolean(updated.isInternOnly),
    isDirectorOnly: Boolean(updated.isDirectorOnly),
    affectedEmployeesCount,
  };
}

/**
 * Elimina (soft-delete) una nómina verificando que no tenga colaboradores activos asignados.
 */
export async function deleteSalaryScale(tenantPrisma, id) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const scale = await tenantPrisma.salaryScale.findFirst({
    where: { id, deletedAt: null },
    include: {
      employees: {
        where: { deletedAt: null },
      },
    },
  });

  if (!scale) {
    const err = new Error('Nómina no encontrada');
    err.status = 404;
    throw err;
  }

  if (scale.employees.length > 0) {
    const err = new Error(
      `No se puede eliminar la nómina "${scale.name}" porque tiene ${scale.employees.length} colaborador(es) asignado(s). Reasigne o desvincule los colaboradores primero.`
    );
    err.status = 400;
    throw err;
  }

  await tenantPrisma.salaryScale.update({
    where: { id },
    data: { deletedAt: new Date() },
  });

  return { message: 'Nómina eliminada correctamente' };
}

/**
 * Función auxiliar para aplicar el cálculo de aumento y redondeo.
 * @param {number} previousAmount - Básico acumulado hasta el tramo anterior
 * @param {string} increaseType - 'PERCENTAGE' | 'FIXED_AMOUNT'
 * @param {number} value - Porcentaje o monto fijo
 * @param {string} rounding - 'DECIMAL_2' | 'INTEGER' | 'NONE'
 * @param {number} referenceBaseAmount - Base sobre la cual se calcula el porcentaje (período actual inicial o período anterior)
 */
function calculateIncrease(previousAmount, increaseType, value, rounding, referenceBaseAmount = previousAmount) {
  const prev = Number(previousAmount) || 0;
  const refBase = Number(referenceBaseAmount !== undefined && referenceBaseAmount !== null ? referenceBaseAmount : prev) || 0;
  const numVal = Number(value);
  let newAmount = 0;

  if (increaseType === 'PERCENTAGE') {
    const delta = refBase * (numVal / 100);
    newAmount = prev + delta;
  } else {
    newAmount = prev + numVal;
  }

  if (rounding === 'INTEGER') {
    return Math.round(newAmount);
  }
  if (rounding === 'DECIMAL_2') {
    return Math.round(newAmount * 100) / 100;
  }
  return newAmount;
}

/**
 * Normaliza los lotes/períodos de aumento masivo y los ordena cronológicamente por Fecha desde.
 */
function normalizeMassIncreasePeriods(options = {}) {
  const rawList = Array.isArray(options.periods) && options.periods.length > 0
    ? options.periods
    : [
        {
          validFrom: options.validFrom || new Date().toISOString().slice(0, 10),
          validTo: options.validTo || new Date().toISOString().slice(0, 10),
          increaseType: options.increaseType || 'PERCENTAGE',
          calculationBase: options.calculationBase || 'CURRENT_BASE',
          value: Number(options.value || 0),
          rounding: options.rounding || 'DECIMAL_2',
        },
      ];

  const sorted = rawList
    .map((p) => ({
      validFrom: String(p.validFrom).slice(0, 10),
      validTo: String(p.validTo).slice(0, 10),
      increaseType: p.increaseType || 'PERCENTAGE',
      calculationBase: p.calculationBase === 'PREVIOUS_PERIOD' ? 'PREVIOUS_PERIOD' : 'CURRENT_BASE',
      value: Number(p.value),
      rounding: p.rounding || 'DECIMAL_2',
    }))
    .sort((a, b) => a.validFrom.localeCompare(b.validFrom));

  for (let i = 0; i < sorted.length; i += 1) {
    if (sorted[i].validFrom > sorted[i].validTo) {
      const err = new Error(`El tramo ${sorted[i].validFrom} → ${sorted[i].validTo} tiene una fecha inicial posterior a la final.`);
      err.status = 400;
      throw err;
    }
    if (i > 0 && sorted[i].validFrom <= sorted[i - 1].validTo) {
      const err = new Error(
        `Los tramos de aumento se superponen (${sorted[i - 1].validFrom}–${sorted[i - 1].validTo} con ${sorted[i].validFrom}–${sorted[i].validTo}).`
      );
      err.status = 400;
      throw err;
    }
  }
  return sorted;
}

function parseLocalDateNoon(isoDateStr) {
  const normalized = normalizeUtcNoonDate(isoDateStr);
  if (normalized) return normalized;
  const [y, m, d] = String(isoDateStr).slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y || 1970, (m || 1) - 1, d || 1, 12, 0, 0, 0));
}

/**
 * Previsualiza el aumento masivo de nóminas (soportando múltiples períodos/tramos) sin guardar cambios.
 */
export async function previewMassScaleIncrease(tenantPrisma, options) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const normalizedPeriods = normalizeMassIncreasePeriods(options);
  const { scaleIds, cctCode } = options;

  const where = buildSalaryScaleWhere({ cctCode, scaleIds });

  const [rawScales, refPeriod] = await Promise.all([
    tenantPrisma.salaryScale.findMany({
      where,
      include: {
        periods: {
          orderBy: { validFrom: 'asc' },
        },
        _count: {
          select: {
            employees: {
              where: { deletedAt: null, status: 'ACTIVE' },
            },
          },
        },
      },
      orderBy: [{ cctCode: 'asc' }, { amount: 'asc' }, { name: 'asc' }],
    }),
    resolveEffectiveScaleReferencePeriod(tenantPrisma),
  ]);

  const scales = await hydrateSalaryScales(rawScales);

  let totalEmployeesAffected = 0;

  const preview = scales.map((scale) => {
    const currentAmount = resolveSalaryScaleAmountForPeriod(scale, refPeriod.year, refPeriod.month);
    let runningAmount = currentAmount;
    const periodValues = normalizedPeriods.map((periodDef, idx) => {
      const previousPeriodAmount = runningAmount;
      const effectiveCalcBase = idx === 0 ? 'CURRENT_BASE' : (periodDef.calculationBase || 'CURRENT_BASE');
      const referenceBaseAmount = effectiveCalcBase === 'PREVIOUS_PERIOD' ? previousPeriodAmount : currentAmount;
      const newAmount = calculateIncrease(
        previousPeriodAmount,
        periodDef.increaseType,
        periodDef.value,
        periodDef.rounding,
        referenceBaseAmount
      );
      const difference = Math.round((newAmount - previousPeriodAmount) * 100) / 100;
      const cumulativeDifference = Math.round((newAmount - currentAmount) * 100) / 100;
      runningAmount = newAmount;

      return {
        periodIndex: idx + 1,
        validFrom: periodDef.validFrom,
        validTo: periodDef.validTo,
        increaseType: periodDef.increaseType,
        calculationBase: effectiveCalcBase,
        value: periodDef.value,
        rounding: periodDef.rounding,
        baseAmount: referenceBaseAmount,
        previousPeriodAmount,
        newAmount,
        difference,
        cumulativeDifference,
      };
    });

    const lastPeriod = periodValues[periodValues.length - 1] || {
      newAmount: currentAmount,
      difference: 0,
    };

    const assignedCount = scale._count?.employees || 0;
    totalEmployeesAffected += assignedCount;

    return {
      id: scale.id,
      name: scale.name,
      code: scale.code,
      cctCode: scale.cctCode || null,
      cct: scale.cct ? { code: scale.cct.code, name: scale.cct.name, sector: scale.cct.sector || null } : null,
      currentAmount,
      newAmount: lastPeriod.newAmount,
      difference: lastPeriod.difference,
      periodValues,
      assignedEmployeesCount: assignedCount,
    };
  });

  const firstPeriod = normalizedPeriods[0] || {};

  return {
    cctCode: cctCode || 'ALL',
    referencePeriod: refPeriod,
    increaseType: firstPeriod.increaseType,
    value: firstPeriod.value,
    rounding: firstPeriod.rounding,
    periods: normalizedPeriods,
    totalScales: scales.length,
    totalEmployeesAffected,
    preview,
  };
}

/**
 * Aplica en transacción el aumento masivo multi-período a las nóminas, guarda las vigencias en salary_scale_periods
 * y sincroniza el sueldo básico nominal de las nóminas y empleados según el período fiscal abierto.
 */
export async function applyMassScaleIncrease(tenantPrisma, options, actor = null) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const normalizedPeriods = normalizeMassIncreasePeriods(options);
  const { scaleIds, cctCode } = options;

  const where = buildSalaryScaleWhere({ cctCode, scaleIds });

  const [scales, refPeriod] = await Promise.all([
    tenantPrisma.salaryScale.findMany({
      where,
      include: {
        periods: {
          orderBy: { validFrom: 'asc' },
        },
        _count: {
          select: {
            employees: {
              where: { deletedAt: null, status: 'ACTIVE' },
            },
          },
        },
      },
    }),
    resolveEffectiveScaleReferencePeriod(tenantPrisma),
  ]);

  if (scales.length === 0) {
    const err = new Error('No se encontraron nóminas que coincidan con el convenio laboral o selección indicada.');
    err.status = 400;
    throw err;
  }

  // ALT-16: impedir modificar vigencias que cubran períodos fiscales/liquidaciones CERRADOS (Art. 143 LCT)
  const closedYmSet = await getClosedYearMonthSet(tenantPrisma);
  for (const pd of normalizedPeriods) {
    const [fy, fm] = pd.validFrom.split('-').map(Number);
    const [ty, tm] = pd.validTo.split('-').map(Number);
    let cy = fy;
    let cm = fm;
    while (cy * 100 + cm <= ty * 100 + tm) {
      const ymNum = cy * 100 + cm;
      if (closedYmSet.has(ymNum)) {
        const err = new Error(
          `No se puede aplicar un aumento masivo sobre el mes cerrado ${String(cm).padStart(2, '0')}/${cy}. Utilizá el asistente de Retroactivos Paritarios para preservar el histórico.`
        );
        err.status = 409;
        throw err;
      }
      cm += 1;
      if (cm > 12) {
        cm = 1;
        cy += 1;
      }
    }
  }

  const refYM = refPeriod.ym;
  const batchId = crypto.randomUUID();
  const scaleIdsList = scales.map((s) => s.id);
  const employeesBefore = await tenantPrisma.employee.findMany({
    where: { salaryScaleId: { in: scaleIdsList }, deletedAt: null, status: { not: 'INACTIVE' } },
    select: {
      id: true,
      departmentId: true,
      jobPositionId: true,
      salaryScaleId: true,
      workShiftId: true,
      basicSalary: true,
      isPartTime: true,
      partTimePercentage: true,
      weeklyWorkingHours: true,
      monthlyWorkingHours: true,
      contractModalityCode: true,
      status: true,
    },
  });
  const scalesById = new Map(scales.map((s) => [s.id, s]));
  const targetAmountsByScaleId = new Map();

  const scalePeriodOps = [];
  const scaleUpdateOps = [];
  const changes = [];
  let totalEmployeesUpdated = 0;

  const periodIdsToDelete = [];
  const periodRowsToCreate = [];
  const periodRowsToUpdate = [];
  const toDateKey = (d) => {
    const dt = new Date(d);
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
  };
  const normalizeNoonUtc = (d) => {
    const dt = new Date(d);
    return new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate(), 12, 0, 0, 0));
  };

  for (const scale of scales) {
    const currentAmount = resolveSalaryScaleAmountForPeriod(scale, refPeriod.year, refPeriod.month);
    let runningAmount = currentAmount;
    const assignedCount = scale._count?.employees || 0;
    totalEmployeesUpdated += assignedCount;

    const periodValues = normalizedPeriods.map((periodDef, idx) => {
      const previousPeriodAmount = runningAmount;
      const effectiveCalcBase = idx === 0 ? 'CURRENT_BASE' : (periodDef.calculationBase || 'CURRENT_BASE');
      const referenceBaseAmount = effectiveCalcBase === 'PREVIOUS_PERIOD' ? previousPeriodAmount : currentAmount;
      const newAmount = calculateIncrease(
        previousPeriodAmount,
        periodDef.increaseType,
        periodDef.value,
        periodDef.rounding,
        referenceBaseAmount
      );
      const difference = Math.round((newAmount - previousPeriodAmount) * 100) / 100;
      runningAmount = newAmount;

      return {
        periodIndex: idx + 1,
        validFrom: periodDef.validFrom,
        validTo: periodDef.validTo,
        increaseType: periodDef.increaseType,
        calculationBase: effectiveCalcBase,
        value: periodDef.value,
        rounding: periodDef.rounding,
        baseAmount: referenceBaseAmount,
        previousPeriodAmount,
        newAmount,
        difference,
      };
    });

    // Determinar cuál de los períodos informados aplica como básico nominal vigente del período fiscal abierto (o actual)
    let nominalTargetAmount = currentAmount;
    for (const pv of periodValues) {
      const f = extractScalePeriodYearMonth(pv.validFrom);
      const t = extractScalePeriodYearMonth(pv.validTo);
      if (f && t && f.ym <= refYM && refYM <= t.ym) {
        nominalTargetAmount = pv.newAmount;
        break;
      }
    }

    changes.push({
      id: scale.id,
      name: scale.name,
      cctCode: scale.cctCode || null,
      oldAmount: currentAmount,
      newAmount: nominalTargetAmount,
      periodValues,
      assignedEmployeesCount: assignedCount,
    });

    // 1. ALT-16: Interval splitting — preservar tramos previos/posteriores no solapados en lugar de borrarlos
    let workingPeriods = (scale.periods || []).map((ep) => ({
      id: ep.id,
      validFrom: normalizeNoonUtc(ep.validFrom),
      validTo: normalizeNoonUtc(ep.validTo),
      amount: ep.amount,
      increaseType: ep.increaseType,
      increaseValue: ep.increaseValue,
      rounding: ep.rounding,
      batchId: ep.batchId,
      isPersisted: true,
    }));
    const deletedExistingSet = new Set();

    for (const pv of periodValues) {
      const fromDate = parseLocalDateNoon(pv.validFrom);
      const toDate = parseLocalDateNoon(pv.validTo);
      const fromKey = toDateKey(fromDate);
      const toKey = toDateKey(toDate);
      const dayBefore = new Date(Date.UTC(fromDate.getUTCFullYear(), fromDate.getUTCMonth(), fromDate.getUTCDate() - 1, 12, 0, 0, 0));
      const dayAfter = new Date(Date.UTC(toDate.getUTCFullYear(), toDate.getUTCMonth(), toDate.getUTCDate() + 1, 12, 0, 0, 0));

      const nextWorking = [];
      for (const wp of workingPeriods) {
        const wFromKey = toDateKey(wp.validFrom);
        const wToKey = toDateKey(wp.validTo);
        if (wFromKey > toKey || wToKey < fromKey) {
          nextWorking.push(wp);
          continue;
        }
        const startsBefore = wFromKey < fromKey;
        const endsAfter = wToKey > toKey;
        if (!startsBefore && !endsAfter) {
          if (wp.isPersisted && !deletedExistingSet.has(wp.id)) {
            deletedExistingSet.add(wp.id);
            periodIdsToDelete.push(wp.id);
          }
        } else if (startsBefore && endsAfter) {
          const head = { ...wp, validTo: dayBefore };
          const tail = {
            id: crypto.randomUUID(),
            validFrom: dayAfter,
            validTo: wp.validTo,
            amount: wp.amount,
            increaseType: wp.increaseType,
            increaseValue: wp.increaseValue,
            rounding: wp.rounding,
            batchId: wp.batchId,
            isPersisted: false,
          };
          if (wp.isPersisted) {
            periodRowsToUpdate.push({ id: wp.id, validFrom: head.validFrom, validTo: head.validTo });
          }
          nextWorking.push(head, tail);
        } else if (startsBefore) {
          const trimmed = { ...wp, validTo: dayBefore };
          if (wp.isPersisted) {
            periodRowsToUpdate.push({ id: wp.id, validFrom: trimmed.validFrom, validTo: trimmed.validTo });
          }
          nextWorking.push(trimmed);
        } else {
          const trimmed = { ...wp, validFrom: dayAfter };
          if (wp.isPersisted) {
            periodRowsToUpdate.push({ id: wp.id, validFrom: trimmed.validFrom, validTo: trimmed.validTo });
          }
          nextWorking.push(trimmed);
        }
      }

      const newSlice = {
        id: crypto.randomUUID(),
        validFrom: fromDate,
        validTo: toDate,
        amount: pv.newAmount,
        increaseType: pv.increaseType,
        increaseValue: pv.value,
        rounding: pv.rounding,
        batchId,
        isPersisted: false,
      };
      nextWorking.push(newSlice);
      workingPeriods = nextWorking;
    }

    for (const wp of workingPeriods) {
      if (!wp.isPersisted) {
        periodRowsToCreate.push({
          id: wp.id,
          salaryScaleId: scale.id,
          validFrom: wp.validFrom,
          validTo: wp.validTo,
          amount: wp.amount,
          increaseType: wp.increaseType,
          increaseValue: wp.increaseValue,
          rounding: wp.rounding,
          batchId: wp.batchId,
        });
      }
    }

    targetAmountsByScaleId.set(scale.id, nominalTargetAmount);
    scaleUpdateOps.push({ scaleId: scale.id, nominalTargetAmount });
  }

  const firstPeriod = normalizedPeriods[0] || {};
  const firstValidFrom = firstPeriod.validFrom ? parseLocalDateNoon(firstPeriod.validFrom) : new Date();

  await tenantPrisma.$transaction(
    async (tx) => {
      if (periodIdsToDelete.length > 0) {
        await tx.salaryScalePeriod.deleteMany({ where: { id: { in: periodIdsToDelete } } });
      }
      for (const upd of periodRowsToUpdate) {
        await tx.salaryScalePeriod.update({
          where: { id: upd.id },
          data: { validFrom: upd.validFrom, validTo: upd.validTo },
        });
      }
      for (let i = 0; i < periodRowsToCreate.length; i += 500) {
        await tx.salaryScalePeriod.createMany({ data: periodRowsToCreate.slice(i, i + 500) });
      }
      for (const upd of scaleUpdateOps) {
        await tx.salaryScale.update({
          where: { id: upd.scaleId },
          data: { amount: upd.nominalTargetAmount },
        });
        await tx.employee.updateMany({
          where: { salaryScaleId: upd.scaleId, deletedAt: null, status: { not: 'INACTIVE' } },
          data: { basicSalary: upd.nominalTargetAmount },
        });
      }

      if (employeesBefore.length > 0) {
        await recordBulkScaleCareerEvents(tx, {
          employeesBefore,
          scalesById,
          targetAmountsByScaleId,
          effectiveDate: firstValidFrom,
          source: 'MASS_PARITARIA',
          reason: `Aumento masivo paritario (${cctCode || 'Nóminas seleccionadas'})`,
          referenceId: batchId,
          actor,
        });
      }
    },
    { maxWait: 15000, timeout: 60000 }
  );

  return {
    cctCode: cctCode || 'ALL',
    increaseType: firstPeriod.increaseType,
    value: firstPeriod.value,
    periods: normalizedPeriods,
    periodsCount: normalizedPeriods.length,
    updatedScalesCount: scales.length,
    totalScalesUpdated: scales.length,
    totalEmployeesUpdated,
    changes,
  };
}
