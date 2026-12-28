import crypto from 'crypto';
import { ensureTenantPersonnelSchema } from '../../../services/tenantProvisioner.service.js';
import {
  hydrateEmployee,
  hydrateEmployees,
  assertMasterArcaContractModalityExists,
  listMasterArcaContractModalities,
} from '../../../services/arcaCatalog.service.js';
import { isValidCuit, validateCbu } from '../../../utils/argentinaValidators.js';
import { hoursToDecimal, decimalToHours } from '../../../utils/timeFormat.js';
import { normalizeUtcNoonDate } from '../../../utils/dateFormat.js';
import {
  resolveCareerSnapshot,
  detectCareerChanges,
  recordCareerEvent,
} from './employeeCareerHistory.service.js';
import { batchSyncEmployeeAffiliationConcepts } from '../../affiliations/affiliationConceptSync.service.js';
import {
  triggerOnboardingOnEmployeeHire,
  syncPortalAccessOnEmployeeStatusChange,
  revokePortalAccountOnEmployeeDelete,
  syncPortalAccountIdentity,
} from '../../portal/portalAuth.service.js';
import { computeEmployeeDocumentAlertMap } from '../../employee-documents/employeeDocuments.utils.js';

/**
 * Lista empleados de la base de datos de la empresa activa con filtros y paginación.
 */
export async function listEmployees(tenantPrisma, { page = 1, limit = 50, search, departmentId, status, includePhoto = false, docAlertFilter = 'ALL' } = {}) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const safePage = Math.max(Number(page) || 1, 1);
  const baseLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const safeLimit = includePhoto ? Math.min(baseLimit, 50) : baseLimit;
  const skip = (safePage - 1) * safeLimit;
  const where = {
    deletedAt: null,
  };

  if (status && status !== 'ALL') {
    where.status = status;
  }

  if (departmentId && departmentId !== 'ALL') {
    where.departmentId = departmentId;
  }

  if (search && search.trim()) {
    const q = search.trim();
    where.OR = [
      { lastName: { contains: q } },
      { firstName: { contains: q } },
      { cuil: { contains: q } },
      { fileNumber: { contains: q } },
      { documentNumber: { contains: q } },
    ];
  }

  // Si hay filtro de alerta documental, pre-evaluamos en bloque (anti-N+1) para paginar con exactitud
  let alertMapPrecomputed = null;
  if (docAlertFilter && docAlertFilter !== 'ALL') {
    const candidates = await tenantPrisma.employee.findMany({
      where,
      select: { id: true, status: true, jobPositionId: true },
    });
    alertMapPrecomputed = await computeEmployeeDocumentAlertMap(tenantPrisma, candidates);
    const matchingIds = candidates
      .filter((c) => {
        const a = alertMapPrecomputed.get(c.id);
        if (!a) return false;
        if (docAlertFilter === 'ANY_ALERT') return a.expiredCount > 0 || a.missingMandatoryCount > 0 || a.expiringSoonCount > 0;
        if (docAlertFilter === 'EXPIRED') return a.expiredCount > 0;
        if (docAlertFilter === 'MISSING') return a.missingMandatoryCount > 0;
        if (docAlertFilter === 'EXPIRING_SOON') return a.expiringSoonCount > 0;
        if (docAlertFilter === 'PENDING_PORTAL') return a.pendingPortalCount > 0;
        return true;
      })
      .map((c) => c.id);
    where.id = { in: matchingIds };
  }

  const [employees, total] = await Promise.all([
    tenantPrisma.employee.findMany({
      where,
      skip,
      take: safeLimit,
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      select: {
        id: true,
        fileNumber: true,
        lastName: true,
        firstName: true,
        photo: Boolean(includePhoto),
        hireDate: true,
        birthDate: true,
        documentType: true,
        documentNumber: true,
        cuil: true,
        gender: true,
        street: true,
        streetNumber: true,
        floor: true,
        apartment: true,
        city: true,
        postalCode: true,
        province: true,
        email: true,
        phone: true,
        status: true,
        terminationDate: true,
        terminationReason: true,
        departmentId: true,
        jobPositionId: true,
        categoryCode: true,
        healthInsuranceId: true,
        unionId: true,
        mutualId: true,
        contractModalityCode: true,
        salaryScaleId: true,
        workShiftId: true,
        paymentMethodId: true,
        createdAt: true,
        updatedAt: true,
        deletedAt: true,
        payrollGroup: true,
        isPartTime: true,
        weeklyWorkingHours: true,
        monthlyWorkingHours: true,
        partTimePercentage: true,
        basicSalary: true,
        hourlyRate: true,
        cbu: true,
        bankAccountType: true,
        department: { select: { id: true, name: true, code: true } },
        jobPosition: {
          select: {
            id: true,
            name: true,
            code: true,
            cctCode: true,
            categoryCode: true,
            positionCode: true,
            serviceTypeCode: true,
            categories: {
              select: { categoryCode: true },
              orderBy: { createdAt: 'asc' },
            },
          },
        },
        healthInsurance: { select: { id: true, name: true, code: true } },
        union: { select: { id: true, name: true, code: true } },
        mutual: { select: { id: true, name: true, code: true } },
        salaryScale: { select: { id: true, name: true, code: true, cctCode: true, amount: true } },
        workShift: { select: { id: true, name: true, code: true, dailyHours: true, weeklyHours: true, monthlyHours: true, monthlyDays: true, cycleType: true } },
        paymentMethod: { select: { id: true, name: true, description: true } },
      },
    }),
    tenantPrisma.employee.count({ where }),
  ]);

  const hydratedEmployees = await hydrateEmployees(employees);
  const alertMap = alertMapPrecomputed || (await computeEmployeeDocumentAlertMap(tenantPrisma, employees));
  const enrichedEmployees = hydratedEmployees.map((emp) => ({
    ...emp,
    documentAlertSummary: alertMap.get(emp.id) || {
      expiredCount: 0,
      missingMandatoryCount: 0,
      expiringSoonCount: 0,
      pendingPortalCount: 0,
      status: 'OK',
      alerts: [],
    },
  }));

  return {
    data: enrichedEmployees,
    meta: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
}

/**
 * Obtiene el detalle de un empleado por ID en la base del tenant.
 */
export async function getEmployeeById(tenantPrisma, employeeId) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const rawEmployee = await tenantPrisma.employee.findFirst({
    where: { id: employeeId, deletedAt: null },
    include: {
      department: true,
      jobPosition: {
        include: {
          categories: { orderBy: { createdAt: 'asc' } },
          salaryScales: {
            where: { salaryScale: { deletedAt: null } },
            include: {
              salaryScale: {
                select: {
                  id: true,
                  name: true,
                  code: true,
                  cctCode: true,
                  amount: true,
                  isInternOnly: true,
                  isDirectorOnly: true,
                },
              },
            },
            orderBy: { createdAt: 'asc' },
          },
        },
      },
      healthInsurance: true,
      union: true,
      mutual: true,
      salaryScale: true,
      workShift: {
        include: {
          details: {
            orderBy: [{ dayOfWeek: 'asc' }, { cycleDayNumber: 'asc' }],
          },
        },
      },
      paymentMethod: true,
      relatives: {
        where: { deletedAt: null },
        include: { kinship: true },
        orderBy: { createdAt: 'asc' },
      },
      assignedConcepts: {
        where: {
          concept: { deletedAt: null },
        },
        include: { concept: true },
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  if (!rawEmployee) {
    const error = new Error('Empleado no encontrado');
    error.status = 404;
    throw error;
  }

  const hydrated = await hydrateEmployee(rawEmployee);

  return {
    ...hydrated,
    weeklyWorkingHoursFormatted: decimalToHours(hydrated.weeklyWorkingHours),
    monthlyWorkingHoursFormatted: decimalToHours(hydrated.monthlyWorkingHours),
  };
}

/**
 * Sincroniza novedades persistentes de deducción sindical y mutual cuando cambia la afiliación del empleado.
 */
export async function syncAffiliationConcepts(tenantPrisma, employeeId, { unionId, mutualId, previousUnionId, previousMutualId } = {}) {
  const extractConceptIds = (entity, relKey) => {
    const rel = entity?.[relKey];
    if (Array.isArray(rel) && rel.length > 0) {
      return rel.map((r) => r.conceptId).filter(Boolean);
    }
    return entity?.conceptId ? [entity.conceptId] : [];
  };

  const runSync = async (tx) => {
    // 1. Sincronizar Sindicato
    let unionName = 'Sindicato';
    let unionAddIds = [];
    let unionRemoveIds = [];

    if (unionId) {
      const currentUnion = await tx.union.findFirst({
        where: { id: unionId, deletedAt: null },
        include: { unionConcepts: true },
      });
      if (currentUnion) {
        unionName = currentUnion.name || unionName;
        unionAddIds = extractConceptIds(currentUnion, 'unionConcepts');
      }
    }

    if (previousUnionId !== undefined && previousUnionId !== unionId && previousUnionId) {
      const prevUnion = await tx.union.findUnique({
        where: { id: previousUnionId },
        include: { unionConcepts: true },
      });
      const prevConceptIds = extractConceptIds(prevUnion, 'unionConcepts');
      unionRemoveIds = prevConceptIds.filter((cid) => !unionAddIds.includes(cid));
    }

    if (unionAddIds.length > 0 || unionRemoveIds.length > 0) {
      await batchSyncEmployeeAffiliationConcepts(tx, {
        employeeIds: [employeeId],
        entityName: unionName,
        addConceptIds: unionAddIds,
        removeConceptIds: unionRemoveIds,
      });
    }

    // 2. Sincronizar Mutual
    let mutualName = 'Mutual';
    let mutualAddIds = [];
    let mutualRemoveIds = [];

    if (mutualId) {
      const currentMutual = await tx.mutual.findFirst({
        where: { id: mutualId, deletedAt: null },
        include: { mutualConcepts: true },
      });
      if (currentMutual) {
        mutualName = currentMutual.name || mutualName;
        mutualAddIds = extractConceptIds(currentMutual, 'mutualConcepts');
      }
    }

    if (previousMutualId !== undefined && previousMutualId !== mutualId && previousMutualId) {
      const prevMutual = await tx.mutual.findUnique({
        where: { id: previousMutualId },
        include: { mutualConcepts: true },
      });
      const prevConceptIds = extractConceptIds(prevMutual, 'mutualConcepts');
      mutualRemoveIds = prevConceptIds.filter((cid) => !mutualAddIds.includes(cid));
    }

    if (mutualAddIds.length > 0 || mutualRemoveIds.length > 0) {
      await batchSyncEmployeeAffiliationConcepts(tx, {
        employeeIds: [employeeId],
        entityName: mutualName,
        addConceptIds: mutualAddIds,
        removeConceptIds: mutualRemoveIds,
      });
    }
  };

  if (typeof tenantPrisma.$transaction === 'function') {
    await tenantPrisma.$transaction(runSync);
  } else {
    await runSync(tenantPrisma);
  }
}

const EMPLOYEE_JOB_POSITION_INCLUDE = {
  categories: { orderBy: { createdAt: 'asc' } },
  salaryScales: {
    where: { salaryScale: { deletedAt: null } },
    include: {
      salaryScale: {
        select: {
          id: true,
          name: true,
          code: true,
          cctCode: true,
          amount: true,
          isInternOnly: true,
          isDirectorOnly: true,
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  },
};

function getAllowedJobCategoryCodes(jobPosition) {
  const fromRel = Array.isArray(jobPosition?.categories)
    ? jobPosition.categories.map((c) => c.categoryCode || c.code).filter(Boolean)
    : [];
  if (fromRel.length > 0) return Array.from(new Set(fromRel));
  if (jobPosition?.categoryCode) return [String(jobPosition.categoryCode).trim()];
  return [];
}

function resolveAndValidateEmployeeCategory(rawCategoryCode, jobPosition) {
  const allowedCodes = getAllowedJobCategoryCodes(jobPosition);
  const requested = rawCategoryCode !== undefined && rawCategoryCode !== null && String(rawCategoryCode).trim() !== ''
    ? String(rawCategoryCode).trim()
    : null;

  if (allowedCodes.length === 0) {
    if (requested) {
      const err = new Error(
        `El puesto "${jobPosition?.name || 'seleccionado'}" no tiene categorías profesionales asignadas. Asigná categorías al puesto antes de informar "${requested}".`
      );
      err.status = 400;
      throw err;
    }
    return null;
  }

  if (!requested) {
    if (allowedCodes.length === 1) {
      return allowedCodes[0];
    }
    const err = new Error(
      `El puesto "${jobPosition?.name || 'seleccionado'}" tiene múltiples categorías profesionales habilitadas (${allowedCodes.length}); debés seleccionar una categoría para el colaborador.`
    );
    err.status = 400;
    throw err;
  }

  const matched = allowedCodes.find((c) => c.toLowerCase() === requested.toLowerCase());
  if (!matched) {
    const err = new Error(
      `La categoría profesional "${requested}" no pertenece a las categorías habilitadas del puesto "${jobPosition?.name || 'seleccionado'}".`
    );
    err.status = 400;
    throw err;
  }
  return matched;
}

/**
 * Verifica que la nómina asignada sea compatible con la modalidad de contrato
 * y con las nóminas/CCT configuradas para el puesto laboral (Decisiones 1A y 3A).
 */
function assertSalaryScaleCompatibility(scale, { isInternModality, isDirectorModality, jobPosition }) {
  if (!scale) return;
  if (isInternModality && !scale.isInternOnly) {
    const err = new Error('Para colaboradores bajo el régimen de pasantías (modalidad 27 o 51), la nómina asignada debe ser exclusiva para pasantes (Ley 26.427).');
    err.status = 400;
    throw err;
  }
  if (!isInternModality && scale.isInternOnly) {
    const err = new Error('La nómina seleccionada es exclusiva para pasantes y no puede asignarse a personal en relación de dependencia.');
    err.status = 400;
    throw err;
  }
  if (isDirectorModality && !scale.isDirectorOnly) {
    const err = new Error('Para directores / autoridades bajo el régimen de LRT (modalidad 099), la nómina asignada debe ser exclusiva para directores.');
    err.status = 400;
    throw err;
  }
  if (!isDirectorModality && scale.isDirectorOnly) {
    const err = new Error('La nómina seleccionada es exclusiva para Directores / LRT (modalidad 099) y no puede asignarse a personal en relación de dependencia.');
    err.status = 400;
    throw err;
  }

  const assignedScales = Array.isArray(jobPosition?.salaryScales)
    ? jobPosition.salaryScales.map((rel) => rel?.salaryScale || rel).filter((s) => s && s.id)
    : [];

  if (assignedScales.length > 0) {
    if (isInternModality || isDirectorModality) {
      const assignedForMod = assignedScales.filter((s) =>
        isDirectorModality ? Boolean(s.isDirectorOnly) : Boolean(s.isInternOnly)
      );
      if (assignedForMod.length > 0 && !assignedForMod.some((s) => s.id === scale.id)) {
        const err = new Error(
          `La nómina seleccionada (${scale.name}) no está asignada al puesto "${jobPosition?.name || ''}" para esta modalidad contractual.`
        );
        err.status = 400;
        throw err;
      }
      return;
    }

    if (!assignedScales.some((s) => s.id === scale.id)) {
      const err = new Error(
        `La nómina seleccionada (${scale.name}) no pertenece a las nóminas habilitadas para el puesto de trabajo "${jobPosition?.name || ''}".`
      );
      err.status = 400;
      throw err;
    }
    return;
  }

  // Fallback Opción 1A: puesto existente sin nóminas asignadas -> validar por CCT del puesto
  const jobCctCode = jobPosition?.cctCode || null;
  if (!scale.isInternOnly && !scale.isDirectorOnly && scale.cctCode && jobCctCode && scale.cctCode !== jobCctCode) {
    const err = new Error(
      `La nómina seleccionada (${scale.name}) pertenece al convenio "${scale.cctCode}" y no coincide con el convenio "${jobCctCode}" asignado al puesto de trabajo.`
    );
    err.status = 400;
    throw err;
  }
}

/**
 * Da de alta un nuevo empleado en la base de datos de la empresa activa.
 */
export async function createEmployee(tenantPrisma, employeeData, actor = null) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const cleanCuil = employeeData.cuil.replace(/\D/g, '');
  const cleanDoc = employeeData.documentNumber ? employeeData.documentNumber.trim() : '';

  // Verificar unicidad de CUIL y Legajo (incluyendo registros con baja lógica por @unique en BD)
  const cleanFileNumber = employeeData.fileNumber.trim();
  const existing = await tenantPrisma.employee.findFirst({
    where: {
      OR: [
        { cuil: cleanCuil },
        { fileNumber: cleanFileNumber },
      ],
    },
    select: { id: true, cuil: true, fileNumber: true, firstName: true, lastName: true, deletedAt: true },
  });

  if (existing) {
    const isCuilCollision = existing.cuil === cleanCuil;
    const msg = existing.deletedAt
      ? (isCuilCollision
          ? `El CUIL ingresado pertenece a un colaborador dado de baja lógicamente ("${existing.lastName}, ${existing.firstName}"). Utilizá otro CUIL o reactivá el legajo previo.`
          : `El número de legajo "${cleanFileNumber}" pertenece a un colaborador eliminado lógicamente. Utilizá otro número de legajo.`)
      : (isCuilCollision
          ? 'Ya existe un empleado registrado con ese CUIL en esta empresa'
          : 'Ya existe un empleado registrado con ese número de legajo en esta empresa');
    const error = new Error(msg);
    error.status = 409;
    throw error;
  }

  // Validar existencia de Sector
  const department = await tenantPrisma.department.findFirst({
    where: { id: employeeData.departmentId, deletedAt: null },
  });
  if (!department) {
    const error = new Error('El sector seleccionado no existe');
    error.status = 400;
    throw error;
  }

  // Validar existencia de Puesto (con categorías y nóminas habilitadas)
  const jobPosition = await tenantPrisma.jobPosition.findFirst({
    where: { id: employeeData.jobPositionId, deletedAt: null },
    include: EMPLOYEE_JOB_POSITION_INCLUDE,
  });
  if (!jobPosition) {
    const error = new Error('El puesto de trabajo seleccionado no existe');
    error.status = 400;
    throw error;
  }

  const resolvedCategoryCode = resolveAndValidateEmployeeCategory(employeeData.categoryCode, jobPosition);

  // Validar existencia de Obra Social
  const healthInsurance = await tenantPrisma.healthInsurance.findFirst({
    where: { id: employeeData.healthInsuranceId, deletedAt: null },
  });
  if (!healthInsurance) {
    const error = new Error('La obra social seleccionada no existe');
    error.status = 400;
    throw error;
  }

  // Validar Sindicato si fue provisto
  if (employeeData.unionId && employeeData.unionId.trim() !== '') {
    const union = await tenantPrisma.union.findFirst({
      where: { id: employeeData.unionId.trim(), deletedAt: null },
    });
    if (!union) {
      const error = new Error('El sindicato seleccionado no existe');
      error.status = 400;
      throw error;
    }
  }

  // Validar Mutual si fue provista
  if (employeeData.mutualId && employeeData.mutualId.trim() !== '') {
    const mutual = await tenantPrisma.mutual.findFirst({
      where: { id: employeeData.mutualId.trim(), deletedAt: null },
    });
    if (!mutual) {
      const error = new Error('La mutual seleccionada no existe');
      error.status = 400;
      throw error;
    }
  }

  // Validar Modalidad de Contratación contra el catálogo MASTER ARCA si fue provista
  if (employeeData.contractModalityCode && employeeData.contractModalityCode.trim() !== '') {
    await assertMasterArcaContractModalityExists(employeeData.contractModalityCode);
  }

  const relativesData =
    employeeData.relatives && Array.isArray(employeeData.relatives) && employeeData.relatives.length > 0
      ? {
          create: employeeData.relatives.map((r) => ({
            id: crypto.randomUUID(),
            kinshipId: r.kinshipId,
            lastName: r.lastName.trim(),
            firstName: r.firstName.trim(),
            documentType: r.documentType || 'DNI',
            documentNumber: r.documentNumber.trim(),
            cuil: r.cuil ? r.cuil.replace(/\D/g, '') : null,
            birthDate: new Date(r.birthDate),
            isAdherent: Boolean(r.isAdherent),
            appliesIncomeTax: Boolean(r.appliesIncomeTax),
            incomeTaxDeductionType: r.incomeTaxDeductionType || null,
            deductionPercentage: r.deductionPercentage !== undefined ? Number(r.deductionPercentage) : 100.00,
            isDisability: Boolean(r.isDisability),
            hasNoIncomeOrBelowMni: r.hasNoIncomeOrBelowMni !== undefined ? Boolean(r.hasNoIncomeOrBelowMni) : true,
            validFromMonth: r.validFromMonth !== undefined ? parseInt(r.validFromMonth, 10) : 1,
            validToMonth: r.validToMonth !== undefined ? parseInt(r.validToMonth, 10) : 12,
          })),
        }
      : undefined;

  let assignedBasicSalary = employeeData.basicSalary !== undefined && employeeData.basicSalary !== null ? Number(employeeData.basicSalary) : 0.00;
  const modCode = employeeData.contractModalityCode ? employeeData.contractModalityCode.trim() : null;
  const isInternModality = modCode === '27' || modCode === '51';
  const isDirectorModality = modCode === '99';
  const scaleId = employeeData.salaryScaleId ? employeeData.salaryScaleId.trim() : null;

  let assignedScale = null;
  if (scaleId) {
    const scale = await tenantPrisma.salaryScale.findFirst({
      where: { id: scaleId, deletedAt: null },
    });
    if (!scale) {
      const error = new Error('La nómina seleccionada no existe o fue dada de baja');
      error.status = 400;
      throw error;
    }
    assertSalaryScaleCompatibility(scale, {
      isInternModality,
      isDirectorModality,
      jobPosition,
    });
    assignedScale = scale;
    assignedBasicSalary = Number(scale.amount);
  }

  let normalizedCbu = null;
  if (employeeData.cbu !== undefined && employeeData.cbu !== null && String(employeeData.cbu).trim() !== '') {
    const cbuCheck = validateCbu(employeeData.cbu);
    if (!cbuCheck.valid) {
      const error = new Error(cbuCheck.errorMessage || 'El C.B.U. ingresado no es válido según el algoritmo del B.C.R.A.');
      error.status = 400;
      throw error;
    }
    const isExemptScaleOrModality =
      Boolean(employeeData.allowCvuException) ||
      isInternModality ||
      isDirectorModality ||
      Boolean(assignedScale?.isInternOnly) ||
      Boolean(assignedScale?.isDirectorOnly);
    if (cbuCheck.isCvu && !isExemptScaleOrModality) {
      const error = new Error(
        'El prefijo 000 corresponde a una CVU (Billetera Virtual PSP). Conforme al Art. 124 de la L.C.T., los haberes en relación de dependencia deben acreditarse en Cuenta Sueldo bancaria (CBU), salvo confirmación explícita de excepción.'
      );
      error.status = 400;
      throw error;
    }
    normalizedCbu = cbuCheck.normalized;
  }

  let assignedWorkShiftId = employeeData.workShiftId ? employeeData.workShiftId.trim() : null;
  let finalWeeklyHours = hoursToDecimal(employeeData.weeklyWorkingHours, isInternModality ? 20.00 : 48.00);
  let finalMonthlyHours = hoursToDecimal(employeeData.monthlyWorkingHours, isInternModality ? 80.00 : 200.00);
  let finalIsPartTime = employeeData.isPartTime ?? false;
  let finalPartTimePct = employeeData.partTimePercentage !== undefined && employeeData.partTimePercentage !== null ? Number(employeeData.partTimePercentage) : 100.00;

  if (assignedWorkShiftId) {
    const ws = await tenantPrisma.workShift.findFirst({
      where: { id: assignedWorkShiftId, deletedAt: null },
    });
    if (ws) {
      finalWeeklyHours = Number(ws.weeklyHours || 48.00);
      finalMonthlyHours = Number(ws.monthlyHours || 200.00);
      finalIsPartTime = finalWeeklyHours < 48;
      finalPartTimePct = ws.percentage !== undefined && ws.percentage !== null
        ? Number(ws.percentage)
        : Math.min(100, Math.round((finalWeeklyHours / 48) * 10000) / 100);
    } else {
      assignedWorkShiftId = null;
    }
  }

  const createPayload = {
    data: {
      id: crypto.randomUUID(),
      fileNumber: employeeData.fileNumber.trim(),
      lastName: employeeData.lastName.trim(),
      firstName: employeeData.firstName.trim(),
      photo: employeeData.photo ? employeeData.photo.trim() : null,
      documentType: employeeData.documentType || 'DNI',
      documentNumber: cleanDoc,
      cuil: cleanCuil,
      gender: employeeData.gender || 'M',
      birthDate: new Date(employeeData.birthDate),
      hireDate: new Date(employeeData.hireDate),
      street: employeeData.street ? employeeData.street.trim() : null,
      streetNumber: employeeData.streetNumber ? employeeData.streetNumber.trim() : null,
      floor: employeeData.floor ? employeeData.floor.trim() : null,
      apartment: employeeData.apartment ? employeeData.apartment.trim() : null,
      city: employeeData.city ? employeeData.city.trim() : null,
      postalCode: employeeData.postalCode ? employeeData.postalCode.trim() : null,
      province: employeeData.province ? employeeData.province.trim() : null,
      email: employeeData.email ? employeeData.email.trim() : null,
      phone: employeeData.phone ? employeeData.phone.trim() : null,
      status: employeeData.status || 'ACTIVE',
      terminationDate: employeeData.terminationDate ? normalizeUtcNoonDate(employeeData.terminationDate) : null,
      terminationReason: employeeData.terminationReason ? employeeData.terminationReason.trim() : null,
      departmentId: employeeData.departmentId,
      jobPositionId: employeeData.jobPositionId,
      categoryCode: resolvedCategoryCode,
      healthInsuranceId: employeeData.healthInsuranceId,
      unionId: employeeData.unionId ? employeeData.unionId.trim() : null,
      mutualId: employeeData.mutualId ? employeeData.mutualId.trim() : null,
      contractModalityCode: modCode,
      salaryScaleId: scaleId,
      workShiftId: assignedWorkShiftId,
      paymentMethodId: employeeData.paymentMethodId ? employeeData.paymentMethodId.trim() : null,
      payrollGroup: employeeData.payrollGroup ? employeeData.payrollGroup.trim() : 'MENSUAL',
      isPartTime: finalIsPartTime,
      weeklyWorkingHours: finalWeeklyHours,
      monthlyWorkingHours: finalMonthlyHours,
      partTimePercentage: finalPartTimePct,
      basicSalary: assignedBasicSalary,
      hourlyRate: employeeData.hourlyRate !== undefined && employeeData.hourlyRate !== null ? Number(employeeData.hourlyRate) : 0.00,
      cbu: normalizedCbu,
      bankAccountType: employeeData.bankAccountType ? employeeData.bankAccountType.trim() : null,
      relatives: relativesData,
    },
    include: {
      department: true,
      jobPosition: { include: EMPLOYEE_JOB_POSITION_INCLUDE },
      healthInsurance: true,
      union: true,
      mutual: true,
      salaryScale: true,
      workShift: true,
      paymentMethod: true,
      relatives: {
        include: { kinship: true },
      },
      assignedConcepts: {
        include: { concept: true },
        orderBy: { createdAt: 'asc' },
      },
    },
  };

  const runCreateWithHistory = async () =>
    tenantPrisma.$transaction(async (tx) => {
      const created = await tx.employee.create(createPayload);
      const initialSnapshot = await resolveCareerSnapshot(tx, created);
      const effectiveHireDate = created.hireDate || new Date();
      await recordCareerEvent(tx, {
        employeeId: created.id,
        eventType: 'INGRESO',
        source: 'HIRE',
        effectiveDate: effectiveHireDate,
        reason: 'Alta inicial del colaborador en nómina',
        changes: [],
        snapshot: initialSnapshot,
        salaryDecreased: false,
        actor,
      });
      if (created.unionId) {
        await recordCareerEvent(tx, {
          employeeId: created.id,
          eventType: 'AFILIACION_SINDICAL',
          source: 'HIRE',
          effectiveDate: effectiveHireDate,
          reason: 'Afiliación sindical informada al ingreso',
          changes: [
            {
              field: 'unionId',
              label: 'Alta Sindicato',
              prevId: null,
              prevLabel: 'No afiliado',
              newId: created.unionId,
              newLabel: initialSnapshot.unionName || 'Sindicato asignado',
              sensitive: true,
            },
          ],
          snapshot: initialSnapshot,
          salaryDecreased: false,
          actor,
        });
      }
      if (created.mutualId) {
        await recordCareerEvent(tx, {
          employeeId: created.id,
          eventType: 'AFILIACION_MUTUAL',
          source: 'HIRE',
          effectiveDate: effectiveHireDate,
          reason: 'Afiliación mutual informada al ingreso',
          changes: [
            {
              field: 'mutualId',
              label: 'Alta Mutual',
              prevId: null,
              prevLabel: 'Sin mutual',
              newId: created.mutualId,
              newLabel: initialSnapshot.mutualName || 'Mutual asignada',
              sensitive: true,
            },
          ],
          snapshot: initialSnapshot,
          salaryDecreased: false,
          actor,
        });
      }

      if (created.unionId || created.mutualId) {
        await syncAffiliationConcepts(tx, created.id, {
          unionId: created.unionId,
          mutualId: created.mutualId,
        });
        created.assignedConcepts = await tx.employeeConcept.findMany({
          where: {
            employeeId: created.id,
            concept: { deletedAt: null },
          },
          include: { concept: true },
          orderBy: { createdAt: 'asc' },
        });
      }
      return created;
    });

  let employee;
  try {
    employee = await runCreateWithHistory();
  } catch (err) {
    if (err.code === 'P2011' || err.code === 'P2021' || err.code === 'P2022') {
      await ensureTenantPersonnelSchema(tenantPrisma, { force: true });
      employee = await runCreateWithHistory();
    } else {
      throw err;
    }
  }

  const hydrated = await hydrateEmployee(employee);

  // Hook no bloqueante de onboarding automático al Portal del Personal
  let portalInvite = null;
  if (employeeData.sendPortalInvite !== false && hydrated.email && actor?.companyId && actor?.accountId) {
    portalInvite = await triggerOnboardingOnEmployeeHire({
      tenantPrisma,
      company: {
        id: actor.companyId,
        accountId: actor.accountId,
        name: actor.companyName || 'Tu Empresa',
      },
      employee: hydrated,
      actorUserId: actor.userId || null,
      req: actor.req || null,
    });
  }

  return {
    ...hydrated,
    weeklyWorkingHoursFormatted: decimalToHours(hydrated.weeklyWorkingHours),
    monthlyWorkingHoursFormatted: decimalToHours(hydrated.monthlyWorkingHours),
    ...(portalInvite ? { portalInvite } : {}),
  };
}

/**
 * Actualiza un empleado en la base del tenant.
 */
export async function updateEmployee(tenantPrisma, employeeId, data, actor = null) {
  await ensureTenantPersonnelSchema(tenantPrisma);
  const current = await getEmployeeById(tenantPrisma, employeeId);
  const warnings = [];

  const cleanCuil = data.cuil ? data.cuil.replace(/\D/g, '') : undefined;
  const cleanDoc = data.documentNumber ? data.documentNumber.trim() : undefined;
  const fileNum = data.fileNumber ? data.fileNumber.trim() : undefined;

  // Si se modificó el CUIL o el legajo, validar unicidad (incluyendo soft-deleted por restricción @unique)
  if ((cleanCuil && cleanCuil !== current.cuil) || (fileNum && fileNum !== current.fileNumber)) {
    const existing = await tenantPrisma.employee.findFirst({
      where: {
        OR: [
          ...(cleanCuil ? [{ cuil: cleanCuil }] : []),
          ...(fileNum ? [{ fileNumber: fileNum }] : []),
        ],
        NOT: { id: employeeId },
      },
      select: { id: true, cuil: true, fileNumber: true, firstName: true, lastName: true, deletedAt: true },
    });

    if (existing) {
      const isCuilCollision = cleanCuil && existing.cuil === cleanCuil;
      const msg = existing.deletedAt
        ? (isCuilCollision
            ? `El CUIL pertenece a un colaborador eliminado lógicamente ("${existing.lastName}, ${existing.firstName}"). Utilizá otro CUIL.`
            : `El número de legajo "${fileNum}" pertenece a un colaborador eliminado lógicamente. Elegí otro legajo.`)
        : (isCuilCollision
            ? 'Ya existe otro empleado registrado con ese CUIL en esta empresa'
            : 'Ya existe otro empleado con ese número de legajo en esta empresa');
      const error = new Error(msg);
      error.status = 409;
      throw error;
    }
  }

  const updatePayload = {};
  if (fileNum !== undefined) updatePayload.fileNumber = fileNum;
  if (data.lastName !== undefined) updatePayload.lastName = data.lastName.trim();
  if (data.firstName !== undefined) updatePayload.firstName = data.firstName.trim();
  if (data.photo !== undefined) updatePayload.photo = data.photo ? data.photo.trim() : null;
  if (data.documentType !== undefined) updatePayload.documentType = data.documentType;
  if (cleanDoc !== undefined) updatePayload.documentNumber = cleanDoc;
  if (cleanCuil !== undefined) updatePayload.cuil = cleanCuil;
  if (data.gender !== undefined) updatePayload.gender = data.gender;
  if (data.birthDate !== undefined) updatePayload.birthDate = new Date(data.birthDate);
  if (data.hireDate !== undefined) updatePayload.hireDate = new Date(data.hireDate);
  if (data.street !== undefined) updatePayload.street = data.street ? data.street.trim() : null;
  if (data.streetNumber !== undefined) updatePayload.streetNumber = data.streetNumber ? data.streetNumber.trim() : null;
  if (data.floor !== undefined) updatePayload.floor = data.floor ? data.floor.trim() : null;
  if (data.apartment !== undefined) updatePayload.apartment = data.apartment ? data.apartment.trim() : null;
  if (data.city !== undefined) updatePayload.city = data.city ? data.city.trim() : null;
  if (data.postalCode !== undefined) updatePayload.postalCode = data.postalCode ? data.postalCode.trim() : null;
  if (data.province !== undefined) updatePayload.province = data.province ? data.province.trim() : null;
  if (data.email !== undefined) updatePayload.email = data.email ? data.email.trim() : null;
  if (data.phone !== undefined) updatePayload.phone = data.phone ? data.phone.trim() : null;
  if (data.status !== undefined) updatePayload.status = data.status;
  if (data.terminationDate !== undefined) {
    updatePayload.terminationDate = data.terminationDate ? normalizeUtcNoonDate(data.terminationDate) : null;
  }
  if (data.terminationReason !== undefined) {
    updatePayload.terminationReason = data.terminationReason ? data.terminationReason.trim() : null;
  }
  if (data.status === 'ACTIVE' && data.terminationDate === undefined) {
    updatePayload.terminationDate = null;
    updatePayload.terminationReason = null;
  }
  
  if (data.departmentId !== undefined) {
    const dept = await tenantPrisma.department.findFirst({ where: { id: data.departmentId, deletedAt: null } });
    if (!dept) {
      const error = new Error('El sector seleccionado no existe');
      error.status = 400;
      throw error;
    }
    updatePayload.departmentId = data.departmentId;
  }
  
  let targetJobPosition = current.jobPosition || null;
  if (data.jobPositionId !== undefined) {
    const job = await tenantPrisma.jobPosition.findFirst({
      where: { id: data.jobPositionId, deletedAt: null },
      include: EMPLOYEE_JOB_POSITION_INCLUDE,
    });
    if (!job) {
      const error = new Error('El puesto de trabajo seleccionado no existe');
      error.status = 400;
      throw error;
    }
    updatePayload.jobPositionId = data.jobPositionId;
    targetJobPosition = job;
  }

  if (data.categoryCode !== undefined || data.jobPositionId !== undefined) {
    const rawCatInput = data.categoryCode !== undefined ? data.categoryCode : current.categoryCode;
    updatePayload.categoryCode = resolveAndValidateEmployeeCategory(rawCatInput, targetJobPosition);
  }
  
  if (data.healthInsuranceId !== undefined) {
    const hi = await tenantPrisma.healthInsurance.findFirst({ where: { id: data.healthInsuranceId, deletedAt: null } });
    if (!hi) {
      const error = new Error('La obra social seleccionada no existe');
      error.status = 400;
      throw error;
    }
    updatePayload.healthInsuranceId = data.healthInsuranceId;
  }

  if (data.unionId !== undefined) {
    if (data.unionId && data.unionId.trim()) {
      const un = await tenantPrisma.union.findFirst({ where: { id: data.unionId.trim(), deletedAt: null } });
      if (!un) {
        const error = new Error('El sindicato seleccionado no existe');
        error.status = 400;
        throw error;
      }
      updatePayload.unionId = data.unionId.trim();
    } else {
      updatePayload.unionId = null;
    }
  }

  if (data.mutualId !== undefined) {
    if (data.mutualId && data.mutualId.trim()) {
      const mut = await tenantPrisma.mutual.findFirst({ where: { id: data.mutualId.trim(), deletedAt: null } });
      if (!mut) {
        const error = new Error('La mutual seleccionada no existe');
        error.status = 400;
        throw error;
      }
      updatePayload.mutualId = data.mutualId.trim();
    } else {
      updatePayload.mutualId = null;
    }
  }

  if (data.contractModalityCode !== undefined) {
    if (data.contractModalityCode && data.contractModalityCode.trim()) {
      updatePayload.contractModalityCode = await assertMasterArcaContractModalityExists(data.contractModalityCode);
    } else {
      updatePayload.contractModalityCode = null;
    }
  }

  const targetModality = updatePayload.contractModalityCode !== undefined ? updatePayload.contractModalityCode : current.contractModalityCode;
  const isInternModality = targetModality === '27' || targetModality === '51';
  const isDirectorModality = targetModality === '99';

  let targetScaleObj = current.salaryScale || null;
  if (data.salaryScaleId !== undefined) {
    updatePayload.salaryScaleId = data.salaryScaleId ? data.salaryScaleId.trim() : null;
    if (updatePayload.salaryScaleId) {
      const scale = await tenantPrisma.salaryScale.findFirst({
        where: { id: updatePayload.salaryScaleId, deletedAt: null },
      });
      if (!scale) {
        const error = new Error('La nómina seleccionada no existe o fue dada de baja');
        error.status = 400;
        throw error;
      }
      assertSalaryScaleCompatibility(scale, {
        isInternModality,
        isDirectorModality,
        jobPosition: targetJobPosition,
      });
      updatePayload.basicSalary = Number(scale.amount);
      targetScaleObj = scale;
    } else {
      targetScaleObj = null;
    }
  } else if (
    (updatePayload.contractModalityCode !== undefined || updatePayload.jobPositionId !== undefined) &&
    current.salaryScaleId
  ) {
    const scale = await tenantPrisma.salaryScale.findFirst({
      where: { id: current.salaryScaleId, deletedAt: null },
    });
    if (scale) {
      assertSalaryScaleCompatibility(scale, {
        isInternModality,
        isDirectorModality,
        jobPosition: targetJobPosition,
      });
      targetScaleObj = scale;
    }
  }

  if (data.workShiftId !== undefined) {
    const wsId = data.workShiftId ? data.workShiftId.trim() : null;
    updatePayload.workShiftId = wsId;
    if (wsId) {
      const ws = await tenantPrisma.workShift.findFirst({
        where: { id: wsId, deletedAt: null },
      });
      if (ws) {
        const wHours = Number(ws.weeklyHours || 48.00);
        const mHours = Number(ws.monthlyHours || 200.00);
        updatePayload.weeklyWorkingHours = wHours;
        updatePayload.monthlyWorkingHours = mHours;
        updatePayload.isPartTime = wHours < 48;
        updatePayload.partTimePercentage = ws.percentage !== undefined && ws.percentage !== null
          ? Number(ws.percentage)
          : Math.min(100, Math.round((wHours / 48) * 10000) / 100);
      }
    }
  }

  if (data.paymentMethodId !== undefined) {
    if (data.paymentMethodId && data.paymentMethodId.trim()) {
      const pm = await tenantPrisma.paymentMethod.findFirst({
        where: { id: data.paymentMethodId.trim(), deletedAt: null },
      });
      if (!pm) {
        const error = new Error('La forma de pago seleccionada no existe');
        error.status = 400;
        throw error;
      }
      updatePayload.paymentMethodId = data.paymentMethodId.trim();
    } else {
      updatePayload.paymentMethodId = null;
    }
  }

  if (data.payrollGroup !== undefined) updatePayload.payrollGroup = data.payrollGroup ? data.payrollGroup.trim() : 'MENSUAL';
  if (data.isPartTime !== undefined && data.workShiftId === undefined) updatePayload.isPartTime = Boolean(data.isPartTime);
  if (data.weeklyWorkingHours !== undefined && data.workShiftId === undefined) updatePayload.weeklyWorkingHours = hoursToDecimal(data.weeklyWorkingHours, isInternModality ? 20.00 : 48.00);
  if (data.monthlyWorkingHours !== undefined && data.workShiftId === undefined) updatePayload.monthlyWorkingHours = hoursToDecimal(data.monthlyWorkingHours, isInternModality ? 80.00 : 200.00);
  if (data.partTimePercentage !== undefined && data.workShiftId === undefined) updatePayload.partTimePercentage = Number(data.partTimePercentage);
  if (data.basicSalary !== undefined) updatePayload.basicSalary = Number(data.basicSalary);
  if (data.hourlyRate !== undefined) updatePayload.hourlyRate = Number(data.hourlyRate);

  // Regla Opción 1A para CBU/CVU y legajos legacy
  if (data.cbu !== undefined) {
    const incomingCbu = data.cbu ? String(data.cbu).replace(/\D/g, '') : null;
    const existingCbu = current.cbu ? String(current.cbu).replace(/\D/g, '') : null;
    if (!incomingCbu) {
      updatePayload.cbu = null;
    } else if (incomingCbu === existingCbu) {
      updatePayload.cbu = incomingCbu;
      const legacyCheck = validateCbu(incomingCbu);
      if (!legacyCheck.valid) {
        warnings.push(
          'Este legajo conserva un C.B.U. previo con formato inválido. Te recomendamos regularizarlo en la pestaña 6 (Haberes y Cobro).'
        );
      }
    } else {
      const cbuCheck = validateCbu(incomingCbu);
      if (!cbuCheck.valid) {
        const error = new Error(
          cbuCheck.errorMessage || 'El C.B.U. ingresado no es válido según el algoritmo del B.C.R.A.'
        );
        error.status = 400;
        throw error;
      }
      const isExemptScaleOrModality =
        Boolean(data.allowCvuException) ||
        isInternModality ||
        isDirectorModality ||
        Boolean(targetScaleObj?.isInternOnly) ||
        Boolean(targetScaleObj?.isDirectorOnly);
      if (cbuCheck.isCvu && !isExemptScaleOrModality) {
        const error = new Error(
          'El prefijo 000 corresponde a una CVU (Billetera Virtual PSP). Conforme al Art. 124 de la L.C.T., los haberes en relación de dependencia deben acreditarse en Cuenta Sueldo bancaria (CBU), salvo confirmación explícita de excepción.'
        );
        error.status = 400;
        throw error;
      }
      updatePayload.cbu = cbuCheck.normalized;
    }
  }

  if (data.bankAccountType !== undefined) {
    updatePayload.bankAccountType = data.bankAccountType ? data.bankAccountType.trim() : null;
  }

  const prevSnapshot = await resolveCareerSnapshot(tenantPrisma, current);

  let careerEventRecorded = null;
  const employee = await tenantPrisma.$transaction(async (tx) => {
    if (isInternModality) {
      // Para pasantes (Ley 26.427), desactivar conceptos asignados residuales de código 1001, remunerativos o eliminados
      await tx.employeeConcept.updateMany({
        where: {
          employeeId,
          OR: [
            { concept: { code: '1001' } },
            { concept: { type: 'REMUNERATIVE' } },
            { concept: { deletedAt: { not: null } } },
          ],
        },
        data: { isActive: false },
      });
    }

    const updatedEmp = await tx.employee.update({
      where: { id: employeeId },
      data: updatePayload,
      include: {
        department: true,
        jobPosition: { include: EMPLOYEE_JOB_POSITION_INCLUDE },
        healthInsurance: true,
        union: true,
        mutual: true,
        salaryScale: true,
        workShift: true,
        paymentMethod: true,
        assignedConcepts: {
          where: {
            concept: { deletedAt: null },
          },
          include: { concept: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    const nextSnapshot = await resolveCareerSnapshot(tx, updatedEmp);
    const diff = detectCareerChanges(prevSnapshot, nextSnapshot);
    if (diff.hasChanges) {
      const defaultReasonByEvent = {
        LICENCIA: 'Pase a estado Con Licencia',
        REINGRESO: 'Reingreso / Reactivación laboral',
        BAJA: updatedEmp.terminationReason || 'Baja laboral registrada en legajo',
        CAMBIO_OBRA_SOCIAL: 'Actualización de Obra Social en legajo',
        AFILIACION_SINDICAL: 'Actualización de afiliación sindical en legajo',
        AFILIACION_MUTUAL: 'Actualización de afiliación mutual en legajo',
      };
      const effectiveDate =
        data.careerEffectiveDate ||
        (diff.eventType === 'BAJA' && updatedEmp.terminationDate ? updatedEmp.terminationDate : null) ||
        new Date();
      careerEventRecorded = await recordCareerEvent(tx, {
        employeeId: updatedEmp.id,
        eventType: diff.eventType,
        source: 'MANUAL_EDIT',
        effectiveDate,
        reason: data.careerChangeReason || defaultReasonByEvent[diff.eventType] || null,
        changes: diff.changes,
        snapshot: nextSnapshot,
        salaryDecreased: diff.salaryDecreased,
        actor,
      });
      if (diff.salaryDecreased) {
        warnings.push(
          'Atención (Arts. 12 y 66 LCT): el sueldo básico asignado disminuyó respecto al valor previo y quedó registrado en el Historial Laboral.'
        );
      }
    }

    if (data.unionId !== undefined || data.mutualId !== undefined) {
      await syncAffiliationConcepts(tx, employeeId, {
        unionId: updatePayload.unionId !== undefined ? updatePayload.unionId : current.unionId,
        mutualId: updatePayload.mutualId !== undefined ? updatePayload.mutualId : current.mutualId,
        previousUnionId: current.unionId,
        previousMutualId: current.mutualId,
      });
      updatedEmp.assignedConcepts = await tx.employeeConcept.findMany({
        where: {
          employeeId,
          concept: { deletedAt: null },
        },
        include: { concept: true },
        orderBy: { createdAt: 'asc' },
      });
    }

    return updatedEmp;
  });

  const hydrated = await hydrateEmployee(employee);

  if (data.status !== undefined && data.status !== current.status && actor?.companyId) {
    await syncPortalAccessOnEmployeeStatusChange({
      tenantPrisma,
      companyId: actor.companyId,
      employeeId: hydrated.id,
      newStatus: hydrated.status,
    });
  }

  if (
    actor?.companyId &&
    ((data.email !== undefined && hydrated.email !== current.email) ||
      (data.cuil !== undefined && hydrated.cuil !== current.cuil))
  ) {
    await syncPortalAccountIdentity({
      companyId: actor.companyId,
      employeeId: hydrated.id,
      email: hydrated.email,
      cuil: hydrated.cuil,
    });
  }

  return {
    ...hydrated,
    weeklyWorkingHoursFormatted: decimalToHours(hydrated.weeklyWorkingHours),
    monthlyWorkingHoursFormatted: decimalToHours(hydrated.monthlyWorkingHours),
    warnings,
    careerEventRecorded: careerEventRecorded ? { id: careerEventRecorded.id, eventType: careerEventRecorded.eventType } : null,
  };
}

/**
 * Da de baja lógica a un empleado y registra el hito BAJA en su historial laboral.
 */
export async function deleteEmployee(tenantPrisma, employeeId, actor = null) {
  await ensureTenantPersonnelSchema(tenantPrisma);
  const current = await getEmployeeById(tenantPrisma, employeeId);
  const prevSnapshot = await resolveCareerSnapshot(tenantPrisma, current);
  const terminationDate = new Date();

  const result = await tenantPrisma.$transaction(async (tx) => {
    const updated = await tx.employee.update({
      where: { id: employeeId },
      data: {
        status: 'INACTIVE',
        deletedAt: terminationDate,
        terminationDate,
      },
    });

    if (prevSnapshot.status !== 'INACTIVE') {
      await recordCareerEvent(tx, {
        employeeId,
        eventType: 'BAJA',
        source: 'SOFT_DELETE',
        effectiveDate: terminationDate,
        reason: current.terminationReason || 'Baja lógica de colaborador desde módulo de Personal',
        changes: [
          {
            field: 'status',
            label: 'Estado Laboral',
            prevId: prevSnapshot.status || 'ACTIVE',
            prevLabel: prevSnapshot.status === 'ON_LEAVE' ? 'Con Licencia' : 'Activo',
            newId: 'INACTIVE',
            newLabel: 'Inactivo / Baja',
          },
        ],
        snapshot: { ...prevSnapshot, status: 'INACTIVE' },
        salaryDecreased: false,
        actor,
      });
    }

    return updated;
  });

  // Opción 3A (CRIT-05): revocar inmediatamente cuenta y tokens del Portal ante baja lógica DELETE
  if (actor?.companyId) {
    await revokePortalAccountOnEmployeeDelete({
      companyId: actor.companyId,
      employeeId,
    });
  }

  return result;
}

/**
 * Importa empleados masivamente desde un listado (ej. Excel).
 * Columnas requeridas:
 * Legajo, Apellido, Nombres, Tipo de documento, Número de documento, CUIL, Género,
 * Fecha de nacimiento, Fecha de ingreso, Sector, Puesto de Trabajo, Obra Social,
 * Calle, Número, Localidad, Provincia, E-mail, Teléfono.
 * Columnas opcionales (pueden estar vacías):
 * Sindicato, Mutual, Modalidad de contratación, Piso, Departamento, Código Postal, Fecha de baja, Motivo de baja.
 * Claves foráneas: busca por código o por descripción/nombre.
 * Bajas: si viene Fecha de baja, se da de alta con status 'INACTIVE', fecha y motivo.
 */
export async function importEmployees(tenantPrisma, employees, actor = null) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  if (!Array.isArray(employees) || employees.length === 0) {
    const error = new Error('No se enviaron empleados para importar');
    error.status = 400;
    throw error;
  }

  // 1. Pre-cargar entidades relacionadas para búsqueda inteligente por código o por nombre
  const [
    departments,
    jobPositions,
    healthInsurances,
    unions,
    mutuals,
    contractModalities,
    existingEmployees,
  ] = await Promise.all([
    tenantPrisma.department.findMany({
      where: { deletedAt: null },
      select: { id: true, code: true, name: true },
    }),
    tenantPrisma.jobPosition.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        code: true,
        name: true,
        cctCode: true,
        categoryCode: true,
        categories: {
          select: { categoryCode: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    }),
    tenantPrisma.healthInsurance.findMany({
      where: { deletedAt: null },
      select: { id: true, code: true, name: true },
    }),
    tenantPrisma.union.findMany({
      where: { deletedAt: null },
      include: { unionConcepts: { select: { conceptId: true } } },
    }),
    tenantPrisma.mutual.findMany({
      where: { deletedAt: null },
      include: { mutualConcepts: { select: { conceptId: true } } },
    }),
    listMasterArcaContractModalities(),
    tenantPrisma.employee.findMany({
      select: { id: true, fileNumber: true, cuil: true, deletedAt: true },
    }),
  ]);

  // Mapas normalizados en minúsculas (código y nombre)
  const deptMap = new Map();
  for (const d of departments) {
    if (d.code) deptMap.set(d.code.trim().toLowerCase(), d.id);
    if (d.name) deptMap.set(d.name.trim().toLowerCase(), d.id);
  }

  const jobMap = new Map();
  const importJobById = new Map();
  for (const j of jobPositions) {
    importJobById.set(j.id, j);
    if (j.code) jobMap.set(j.code.trim().toLowerCase(), j.id);
    if (j.name) jobMap.set(j.name.trim().toLowerCase(), j.id);
  }

  const hiMap = new Map();
  for (const h of healthInsurances) {
    if (h.code) hiMap.set(h.code.trim().toLowerCase(), h.id);
    if (h.name) hiMap.set(h.name.trim().toLowerCase(), h.id);
  }

  const unionMap = new Map();
  for (const u of unions) {
    if (u.code) unionMap.set(u.code.trim().toLowerCase(), u.id);
    if (u.name) unionMap.set(u.name.trim().toLowerCase(), u.id);
  }

  const mutualMap = new Map();
  for (const m of mutuals) {
    if (m.code) mutualMap.set(m.code.trim().toLowerCase(), m.id);
    if (m.name) mutualMap.set(m.name.trim().toLowerCase(), m.id);
  }

  const modalityMap = new Map();
  for (const mod of contractModalities) {
    if (mod.code) modalityMap.set(mod.code.trim().toLowerCase(), mod.code);
    if (mod.name) modalityMap.set(mod.name.trim().toLowerCase(), mod.code);
  }

  // Mapas existentes en base de datos para unicidad (activos + eliminados lógicos por restricción @unique)
  const existingFilesMap = new Map();
  const existingCuilsMap = new Map();
  for (const e of existingEmployees) {
    if (e.fileNumber) existingFilesMap.set(e.fileNumber.trim().toLowerCase(), e);
    if (e.cuil) existingCuilsMap.set(e.cuil.trim(), e);
  }

  const toCreate = [];
  const skipped = [];
  const batchFilesSet = new Set();
  const batchCuilsSet = new Set();

  const parseDate = (val) => {
    if (!val) return null;
    if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
    if (typeof val === 'number') {
      const d = new Date(Math.round((val - 25569) * 86400 * 1000));
      return isNaN(d.getTime()) ? null : d;
    }
    const str = String(val).trim();
    if (!str) return null;
    const dmyMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (dmyMatch) {
      const day = parseInt(dmyMatch[1], 10);
      const month = parseInt(dmyMatch[2], 10) - 1;
      const year = parseInt(dmyMatch[3], 10);
      const d = new Date(year, month, day);
      return isNaN(d.getTime()) ? null : d;
    }
    const d = new Date(str);
    return isNaN(d.getTime()) ? null : d;
  };

  for (let idx = 0; idx < employees.length; idx++) {
    const item = employees[idx];
    const fileNumber = item.fileNumber !== undefined && item.fileNumber !== null ? String(item.fileNumber).trim() : '';
    const lastName = item.lastName !== undefined && item.lastName !== null ? String(item.lastName).trim() : '';
    const firstName = item.firstName !== undefined && item.firstName !== null ? String(item.firstName).trim() : '';
    const documentType = item.documentType !== undefined && item.documentType !== null ? String(item.documentType).trim().toUpperCase() : 'DNI';
    const documentNumber = item.documentNumber !== undefined && item.documentNumber !== null ? String(item.documentNumber).trim().replace(/\./g, '') : '';
    const rawCuil = item.cuil !== undefined && item.cuil !== null ? String(item.cuil).trim() : '';
    const cleanCuil = rawCuil.replace(/\D/g, '');
    const gender = item.gender !== undefined && item.gender !== null ? String(item.gender).trim().toUpperCase() : 'M';
    const street = item.street !== undefined && item.street !== null ? String(item.street).trim() : '';
    const streetNumber = item.streetNumber !== undefined && item.streetNumber !== null ? String(item.streetNumber).trim() : '';
    const floor = item.floor !== undefined && item.floor !== null ? String(item.floor).trim() : null;
    const apartment = item.apartment !== undefined && item.apartment !== null ? String(item.apartment).trim() : null;
    const city = item.city !== undefined && item.city !== null ? String(item.city).trim() : '';
    const postalCode = item.postalCode !== undefined && item.postalCode !== null ? String(item.postalCode).trim() : null;
    const province = item.province !== undefined && item.province !== null ? String(item.province).trim() : '';
    const email = item.email !== undefined && item.email !== null ? String(item.email).trim() : '';
    const phone = item.phone !== undefined && item.phone !== null ? String(item.phone).trim() : '';

    const rawDept = item.department !== undefined && item.department !== null ? String(item.department).trim() : '';
    const rawJob = item.jobPosition !== undefined && item.jobPosition !== null ? String(item.jobPosition).trim() : '';
    const rawHi = item.healthInsurance !== undefined && item.healthInsurance !== null ? String(item.healthInsurance).trim() : '';
    const rawUnion = item.union !== undefined && item.union !== null ? String(item.union).trim() : '';
    const rawMutual = item.mutual !== undefined && item.mutual !== null ? String(item.mutual).trim() : '';
    const rawModality = item.contractModality !== undefined && item.contractModality !== null ? String(item.contractModality).trim() : '';
    const rawCbu = item.cbu !== undefined && item.cbu !== null ? String(item.cbu).trim() : '';
    const rawBankAccountType = item.bankAccountType !== undefined && item.bankAccountType !== null ? String(item.bankAccountType).trim() : '';

    const labelName = lastName || firstName ? `${lastName}, ${firstName}`.trim() : '(Sin nombre)';

    // Validaciones de obligatoriedad de campos de texto
    if (!fileNumber) {
      skipped.push({ fileNumber: '-', name: labelName, reason: 'El número de legajo es obligatorio' });
      continue;
    }
    if (!lastName || lastName.length < 2) {
      skipped.push({ fileNumber, name: labelName, reason: 'El apellido es obligatorio (mínimo 2 caracteres)' });
      continue;
    }
    if (!firstName || firstName.length < 2) {
      skipped.push({ fileNumber, name: labelName, reason: 'El nombre es obligatorio (mínimo 2 caracteres)' });
      continue;
    }
    if (!documentNumber) {
      skipped.push({ fileNumber, name: labelName, reason: 'El número de documento es obligatorio' });
      continue;
    }
    if (!cleanCuil || cleanCuil.length !== 11 || !isValidCuit(cleanCuil)) {
      skipped.push({ fileNumber, name: labelName, reason: `CUIL inválido ("${rawCuil}"). Debe tener 11 dígitos y cumplir algoritmo AFIP/ARCA` });
      continue;
    }
    if (!gender) {
      skipped.push({ fileNumber, name: labelName, reason: 'El género es obligatorio' });
      continue;
    }

    const birthDate = parseDate(item.birthDate);
    if (!birthDate) {
      skipped.push({ fileNumber, name: labelName, reason: 'Fecha de nacimiento inválida u obligatoria' });
      continue;
    }

    const hireDate = parseDate(item.hireDate);
    if (!hireDate) {
      skipped.push({ fileNumber, name: labelName, reason: 'Fecha de ingreso inválida u obligatoria' });
      continue;
    }

    if (!street) {
      skipped.push({ fileNumber, name: labelName, reason: 'La calle del domicilio es obligatoria' });
      continue;
    }
    if (!streetNumber) {
      skipped.push({ fileNumber, name: labelName, reason: 'La altura / número de calle es obligatoria' });
      continue;
    }
    if (!city) {
      skipped.push({ fileNumber, name: labelName, reason: 'La localidad es obligatoria' });
      continue;
    }
    if (!province) {
      skipped.push({ fileNumber, name: labelName, reason: 'La provincia es obligatoria' });
      continue;
    }
    if (!email) {
      skipped.push({ fileNumber, name: labelName, reason: 'El e-mail es obligatorio' });
      continue;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      skipped.push({ fileNumber, name: labelName, reason: `Formato de e-mail inválido ("${email}")` });
      continue;
    }
    if (!phone) {
      skipped.push({ fileNumber, name: labelName, reason: 'El teléfono es obligatorio' });
      continue;
    }

    // Validación y resolución de Claves Foráneas Obligatorias
    if (!rawDept) {
      skipped.push({ fileNumber, name: labelName, reason: 'El sector es obligatorio' });
      continue;
    }
    const departmentId = deptMap.get(rawDept.toLowerCase());
    if (!departmentId) {
      skipped.push({ fileNumber, name: labelName, reason: `El sector "${rawDept}" no existe en el sistema (código o denominación)` });
      continue;
    }

    if (!rawJob) {
      skipped.push({ fileNumber, name: labelName, reason: 'El puesto de trabajo es obligatorio' });
      continue;
    }
    const jobPositionId = jobMap.get(rawJob.toLowerCase());
    if (!jobPositionId) {
      skipped.push({ fileNumber, name: labelName, reason: `El puesto de trabajo "${rawJob}" no existe en el sistema (código o denominación)` });
      continue;
    }
    const targetImportJob = importJobById.get(jobPositionId);
    let importCategoryCode = null;
    try {
      importCategoryCode = resolveAndValidateEmployeeCategory(item.categoryCode, targetImportJob);
    } catch (catErr) {
      skipped.push({ fileNumber, name: labelName, reason: catErr.message });
      continue;
    }

    if (!rawHi) {
      skipped.push({ fileNumber, name: labelName, reason: 'La obra social es obligatoria' });
      continue;
    }
    const healthInsuranceId = hiMap.get(rawHi.toLowerCase());
    if (!healthInsuranceId) {
      skipped.push({ fileNumber, name: labelName, reason: `La obra social "${rawHi}" no existe en el sistema (código o denominación)` });
      continue;
    }

    // Resolución de Claves Foráneas Opcionales
    let unionId = null;
    if (rawUnion) {
      unionId = unionMap.get(rawUnion.toLowerCase());
      if (!unionId) {
        skipped.push({ fileNumber, name: labelName, reason: `El sindicato "${rawUnion}" no existe en el sistema` });
        continue;
      }
    }

    let mutualId = null;
    if (rawMutual) {
      mutualId = mutualMap.get(rawMutual.toLowerCase());
      if (!mutualId) {
        skipped.push({ fileNumber, name: labelName, reason: `La mutual "${rawMutual}" no existe en el sistema` });
        continue;
      }
    }

    let contractModalityCode = null;
    if (rawModality) {
      contractModalityCode = modalityMap.get(rawModality.toLowerCase());
      if (!contractModalityCode) {
        skipped.push({ fileNumber, name: labelName, reason: `La modalidad de contratación "${rawModality}" no existe en el catálogo ARCA` });
        continue;
      }
    }

    // Control de Duplicados contra BD (activos y eliminados lógicos)
    const fileLower = fileNumber.toLowerCase();
    const existingByFile = existingFilesMap.get(fileLower);
    if (existingByFile) {
      skipped.push({
        fileNumber,
        name: labelName,
        reason: existingByFile.deletedAt
          ? `El legajo "${fileNumber}" pertenece a un colaborador dado de baja lógicamente`
          : `Ya existe un empleado con el legajo "${fileNumber}" en esta empresa`,
      });
      continue;
    }
    const existingByCuil = existingCuilsMap.get(cleanCuil);
    if (existingByCuil) {
      skipped.push({
        fileNumber,
        name: labelName,
        reason: existingByCuil.deletedAt
          ? `El CUIL "${rawCuil}" pertenece a un colaborador dado de baja lógicamente`
          : `Ya existe un empleado registrado con el CUIL "${rawCuil}" en esta empresa`,
      });
      continue;
    }

    // Control de Duplicados dentro del Lote
    if (batchFilesSet.has(fileLower)) {
      skipped.push({ fileNumber, name: labelName, reason: `Legajo "${fileNumber}" repetido dentro del mismo archivo Excel` });
      continue;
    }
    if (batchCuilsSet.has(cleanCuil)) {
      skipped.push({ fileNumber, name: labelName, reason: `CUIL "${rawCuil}" repetido dentro del mismo archivo Excel` });
      continue;
    }

    // Manejo de Bajas
    let status = 'ACTIVE';
    let terminationDate = null;
    let terminationReason = null;
    if (item.terminationDate !== undefined && item.terminationDate !== null && String(item.terminationDate).trim()) {
      const parsedTerm = parseDate(item.terminationDate);
      if (!parsedTerm) {
        skipped.push({ fileNumber, name: labelName, reason: 'Fecha de baja inválida' });
        continue;
      }
      if (parsedTerm < hireDate) {
        skipped.push({ fileNumber, name: labelName, reason: 'La fecha de baja no puede ser anterior a la fecha de ingreso' });
        continue;
      }
      status = 'INACTIVE';
      terminationDate = parsedTerm;
      terminationReason = item.terminationReason !== undefined && item.terminationReason !== null && String(item.terminationReason).trim()
        ? String(item.terminationReason).trim()
        : 'Baja informada en importación';
    }

    let normalizedImportCbu = null;
    if (rawCbu) {
      const cbuCheck = validateCbu(rawCbu);
      if (!cbuCheck.valid) {
        skipped.push({
          fileNumber,
          name: labelName,
          reason: cbuCheck.errorMessage || `C.B.U. inválido ("${rawCbu}") según algoritmo B.C.R.A.`,
        });
        continue;
      }
      const isExemptModality =
        contractModalityCode === '27' ||
        contractModalityCode === '51' ||
        contractModalityCode === '99' ||
        Boolean(item.allowCvuException);
      if (cbuCheck.isCvu && !isExemptModality) {
        skipped.push({
          fileNumber,
          name: labelName,
          reason: 'El prefijo 000 corresponde a CVU (Billetera Virtual). El Art. 124 LCT exige CBU bancaria para personal dependiente.',
        });
        continue;
      }
      normalizedImportCbu = cbuCheck.normalized;
    }

    batchFilesSet.add(fileLower);
    batchCuilsSet.add(cleanCuil);

    toCreate.push({
      id: crypto.randomUUID(),
      fileNumber,
      lastName,
      firstName,
      photo: null,
      documentType,
      documentNumber,
      cuil: cleanCuil,
      gender,
      birthDate,
      hireDate,
      street,
      streetNumber,
      floor: floor || null,
      apartment: apartment || null,
      city,
      postalCode: postalCode || null,
      province,
      email,
      phone,
      status,
      terminationDate,
      terminationReason,
      departmentId,
      jobPositionId,
      categoryCode: importCategoryCode,
      healthInsuranceId,
      unionId,
      mutualId,
      contractModalityCode,
      cbu: normalizedImportCbu,
      bankAccountType: rawBankAccountType || (normalizedImportCbu ? 'CAJA_AHORRO_PESOS' : null),
    });
  }

  // Inserción en transacción + registro masivo INGRESO/AFILIACIONES/BAJA en historial laboral
  if (toCreate.length > 0) {
    const deptNameById = new Map(departments.map((d) => [d.id, d.name]));
    const jobById = new Map(jobPositions.map((j) => [j.id, j]));
    const unionById = new Map(unions.map((u) => [u.id, u]));
    const mutualById = new Map(mutuals.map((m) => [m.id, m]));

    await tenantPrisma.$transaction(async (tx) => {
      for (let i = 0; i < toCreate.length; i += 200) {
        await tx.employee.createMany({ data: toCreate.slice(i, i + 200) });
      }
      if (tx.employeeCareerHistory?.createMany) {
        const historyRows = [];
        for (const emp of toCreate) {
          const job = emp.jobPositionId ? jobById.get(emp.jobPositionId) || null : null;
          const deptName = emp.departmentId ? deptNameById.get(emp.departmentId) || null : null;
          const hireEffDate = emp.hireDate || new Date();
          const baseSnapshotFields = {
            employeeId: emp.id,
            departmentId: emp.departmentId || null,
            departmentName: deptName,
            jobPositionId: emp.jobPositionId || null,
            jobPositionName: job?.name || null,
            cctCode: job?.cctCode || null,
            categoryCode: emp.categoryCode || job?.categoryCode || null,
            basicSalary: 0,
            isPartTime: false,
            partTimePercentage: 100,
            weeklyWorkingHours: 48,
            monthlyWorkingHours: 200,
            contractModalityCode: emp.contractModalityCode || null,
            salaryDecreased: false,
            statusRecord: 'ACTIVE',
            createdByUserId: actor?.userId || null,
            createdByEmail: actor?.email || null,
          };

          historyRows.push({
            id: crypto.randomUUID(),
            ...baseSnapshotFields,
            eventType: 'INGRESO',
            source: 'MASS_IMPORT',
            effectiveDate: hireEffDate,
            reason: 'Alta por importación masiva de personal',
            changesJson: '[]',
            status: 'ACTIVE',
          });

          if (emp.unionId) {
            const union = unionById.get(emp.unionId) || null;
            const unionLabel = union ? (union.code ? `[${union.code}] ${union.name}` : union.name) : 'Sindicato asignado';
            historyRows.push({
              id: crypto.randomUUID(),
              ...baseSnapshotFields,
              eventType: 'AFILIACION_SINDICAL',
              source: 'MASS_IMPORT',
              effectiveDate: hireEffDate,
              reason: 'Afiliación sindical informada en importación masiva',
              changesJson: JSON.stringify([
                {
                  field: 'unionId',
                  label: 'Alta Sindicato',
                  prevId: null,
                  prevLabel: 'No afiliado',
                  newId: emp.unionId,
                  newLabel: unionLabel,
                  sensitive: true,
                },
              ]),
              status: 'ACTIVE',
            });
          }

          if (emp.mutualId) {
            const mutual = mutualById.get(emp.mutualId) || null;
            const mutualLabel = mutual ? (mutual.code ? `[${mutual.code}] ${mutual.name}` : mutual.name) : 'Mutual asignada';
            historyRows.push({
              id: crypto.randomUUID(),
              ...baseSnapshotFields,
              eventType: 'AFILIACION_MUTUAL',
              source: 'MASS_IMPORT',
              effectiveDate: hireEffDate,
              reason: 'Afiliación mutual informada en importación masiva',
              changesJson: JSON.stringify([
                {
                  field: 'mutualId',
                  label: 'Alta Mutual',
                  prevId: null,
                  prevLabel: 'Sin mutual',
                  newId: emp.mutualId,
                  newLabel: mutualLabel,
                  sensitive: true,
                },
              ]),
              status: 'ACTIVE',
            });
          }

          if (emp.status === 'INACTIVE' && emp.terminationDate) {
            historyRows.push({
              id: crypto.randomUUID(),
              ...baseSnapshotFields,
              eventType: 'BAJA',
              source: 'MASS_IMPORT',
              effectiveDate: emp.terminationDate,
              reason: emp.terminationReason || 'Baja informada en importación masiva',
              changesJson: JSON.stringify([
                {
                  field: 'status',
                  label: 'Estado Laboral',
                  prevId: 'ACTIVE',
                  prevLabel: 'Activo',
                  newId: 'INACTIVE',
                  newLabel: 'Inactivo / Baja',
                },
              ]),
              status: 'INACTIVE',
            });
          }
        }

        for (let i = 0; i < historyRows.length; i += 500) {
          await tx.employeeCareerHistory.createMany({ data: historyRows.slice(i, i + 500) });
        }
      }

      // Sincronización en lote de conceptos de afiliación (agrupado por sindicato y mutual)
      const empsByUnion = new Map();
      const empsByMutual = new Map();
      for (const emp of toCreate) {
        if (emp.unionId) {
          if (!empsByUnion.has(emp.unionId)) empsByUnion.set(emp.unionId, []);
          empsByUnion.get(emp.unionId).push(emp.id);
        }
        if (emp.mutualId) {
          if (!empsByMutual.has(emp.mutualId)) empsByMutual.set(emp.mutualId, []);
          empsByMutual.get(emp.mutualId).push(emp.id);
        }
      }

      for (const [uId, empIds] of empsByUnion.entries()) {
        const union = unionById.get(uId);
        const addConceptIds = (union?.unionConcepts && union.unionConcepts.length > 0)
          ? union.unionConcepts.map((uc) => uc.conceptId)
          : (union?.conceptId ? [union.conceptId] : []);
        if (addConceptIds.length > 0) {
          await batchSyncEmployeeAffiliationConcepts(tx, {
            employeeIds: empIds,
            entityName: union?.name || 'Sindicato',
            addConceptIds,
          });
        }
      }

      for (const [mId, empIds] of empsByMutual.entries()) {
        const mutual = mutualById.get(mId);
        const addConceptIds = (mutual?.mutualConcepts && mutual.mutualConcepts.length > 0)
          ? mutual.mutualConcepts.map((mc) => mc.conceptId)
          : (mutual?.conceptId ? [mutual.conceptId] : []);
        if (addConceptIds.length > 0) {
          await batchSyncEmployeeAffiliationConcepts(tx, {
            employeeIds: empIds,
            entityName: mutual?.name || 'Mutual',
            addConceptIds,
          });
        }
      }
    });
  }

  return {
    totalProcessed: employees.length,
    createdCount: toCreate.length,
    skippedCount: skipped.length,
    created: toCreate,
    skipped,
  };
}
