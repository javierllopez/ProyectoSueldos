import crypto from 'crypto';
import { ensureTenantPersonnelSchema } from '../../../services/tenantProvisioner.service.js';
import { fetchArcaLookups } from '../../../services/arcaCatalog.service.js';
import { decimalToHours } from '../../../utils/timeFormat.js';
import { canAccessSensitiveHealthData } from '../../../utils/roleAccess.js';

export const CAREER_EVENT_LABELS = {
  INGRESO: 'Ingreso / Alta',
  CAMBIO_PUESTO_CATEGORIA: 'Cambio de Puesto / Categoría',
  CAMBIO_SECTOR: 'Cambio de Sector',
  CAMBIO_ESCALA_BASICO: 'Cambio de Escala / Básico',
  CAMBIO_JORNADA: 'Cambio de Jornada',
  CAMBIO_MODALIDAD: 'Cambio de Modalidad Contractual',
  CAMBIO_OBRA_SOCIAL: 'Cambio de Obra Social',
  AFILIACION_SINDICAL: 'Afiliación / Desafiliación Sindical',
  AFILIACION_MUTUAL: 'Afiliación / Baja de Mutual',
  LICENCIA: 'Licencia / Reserva de Puesto',
  CAMBIO_MULTIPLE: 'Modificación Múltiple de Condiciones',
  AJUSTE_PARITARIO_ESCALA: 'Ajuste Paritario / Escala Salarial',
  BAJA: 'Baja / Egreso Laboral',
  REINGRESO: 'Reingreso / Reactivación',
  CAPACITACION: 'Capacitación / Certificación',
  DOCUMENTACION_ALTA: 'Presentación de Documentación',
  DOCUMENTACION_RENOVACION: 'Renovación / Actualización Documental',
  DOCUMENTACION_BAJA: 'Baja de Documentación del Legajo',
  REGISTRO_HISTORICO: 'Hito Histórico Manual',
};

export const CAREER_SOURCE_LABELS = {
  HIRE: 'Alta de Legajo',
  MANUAL_EDIT: 'Edición de Legajo',
  PORTAL_VALIDATION: 'Validación Portal del Personal',
  MASS_IMPORT: 'Importación Masiva',
  SALARY_SCALE_UPDATE: 'Actualización de Nómina',
  MASS_PARITARIA: 'Aumento Masivo Paritario',
  MASS_WAGE_INCREASE: 'Aumento Generalizado de Haberes',
  SCALE_PERIOD_SYNC: 'Sincronización de Escala por Período',
  WORK_SHIFT_UPDATE: 'Actualización de Jornada Maestra',
  JOB_POSITION_UPDATE: 'Actualización de Puesto Maestro',
  SOFT_DELETE: 'Baja Lógica de Personal',
  FINAL_SETTLEMENT: 'Cierre Liquidación Final',
  MANUAL_HISTORICAL: 'Carga Manual Histórica',
  BACKFILL_INITIAL: 'Inicialización Histórica',
};

export const SENSITIVE_CAREER_EVENTS = new Set(['AFILIACION_SINDICAL', 'AFILIACION_MUTUAL']);
export const SENSITIVE_CAREER_FIELDS = new Set(['unionId', 'mutualId']);

function fmtDateShort(d) {
  if (!d) return '—';
  const dt = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(dt.getTime())) return '—';
  const iso = dt.toISOString().slice(0, 10);
  const [y, m, day] = iso.split('-');
  return `${day}/${m}/${y}`;
}

/**
 * Registra un movimiento documental (alta, renovación, baja o validación desde Portal)
 * dentro del Historial Laboral del empleado, marcando `sensitive: true` cuando el tipo
 * de documento contiene datos sensibles de salud (Ley 25.326 / exclusión Art. 80).
 */
export async function recordDocumentCareerEvent(
  tx,
  {
    employee,
    docType,
    action, // 'ALTA' | 'RENOVACION' | 'BAJA'
    previousRecord = null,
    nextRecord = null,
    source = 'MANUAL_EDIT',
    referenceId = null,
    reason = null,
    actor = null,
  }
) {
  if (!tx?.employeeCareerHistory?.create || !employee?.id || !docType) return null;

  const eventType =
    action === 'BAJA'
      ? 'DOCUMENTACION_BAJA'
      : action === 'RENOVACION'
        ? 'DOCUMENTACION_RENOVACION'
        : 'DOCUMENTACION_ALTA';

  const sensitive = Boolean(docType.isSensitiveHealthData);
  const snapshot = await resolveCareerSnapshot(tx, employee);

  const summarize = (rec) => {
    if (!rec) return 'Sin presentar';
    const parts = [];
    if (rec.documentNumber) parts.push(`N° ${rec.documentNumber}`);
    if (rec.issueDate) parts.push(`Emisión: ${fmtDateShort(rec.issueDate)}`);
    if (rec.expirationDate) parts.push(`Vto.: ${fmtDateShort(rec.expirationDate)}`);
    if (rec.fileHashSha256) parts.push(`SHA256: ${String(rec.fileHashSha256).slice(0, 10)}…`);
    if (rec.originalFileName) parts.push(`Adj.: ${rec.originalFileName}`);
    return parts.length ? parts.join(' | ') : 'Presentado';
  };

  const docLabel = docType.code ? `[${docType.code}] ${docType.name}` : docType.name;
  const changes = [
    {
      field: `document:${docType.id}`,
      label: `Documentación: ${docLabel}`,
      prevId: previousRecord?.id || null,
      prevLabel: summarize(previousRecord),
      newId: action === 'BAJA' ? null : nextRecord?.id || null,
      newLabel: action === 'BAJA' ? 'Baja lógica' : summarize(nextRecord),
      sensitive,
      documentTypeId: docType.id,
      fileHashSha256: action === 'BAJA' ? null : nextRecord?.fileHashSha256 || null,
    },
  ];

  const defaultReason =
    action === 'BAJA'
      ? `Baja de documentación requerida: ${docLabel}`
      : action === 'RENOVACION'
        ? `Renovación / actualización de documentación: ${docLabel}`
        : `Alta / presentación de documentación: ${docLabel}`;

  return recordCareerEvent(tx, {
    employeeId: employee.id,
    eventType,
    source,
    effectiveDate: new Date(),
    reason: reason || defaultReason,
    changes,
    snapshot,
    referenceId: referenceId || nextRecord?.id || previousRecord?.id || null,
    actor,
  });
}

const STATUS_LABELS = {
  ACTIVE: 'Activo',
  INACTIVE: 'Inactivo / Baja',
  ON_LEAVE: 'Con Licencia',
};

function formatStatusLabel(status) {
  const key = status || 'ACTIVE';
  return STATUS_LABELS[key] || key;
}

function formatEntityLabel(entity, fallback = 'Sin asignar') {
  if (!entity || !entity.name) return fallback;
  return entity.code ? `[${entity.code}] ${entity.name}` : entity.name;
}

function formatModalityDisplay(code, name) {
  if (!code) return 'Sin modalidad';
  return name ? `Cód. ${code} — ${name}` : `Cód. ${code}`;
}

function toNum(v, fallback = 0) {
  if (v === undefined || v === null || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function formatMoneyAr(val) {
  return `$ ${toNum(val, 0).toLocaleString('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function buildSnapshotObject(emp = {}, catalogs = {}) {
  const dept = catalogs.department || emp.department || null;
  const job = catalogs.jobPosition || emp.jobPosition || null;
  const scale = catalogs.salaryScale || emp.salaryScale || null;
  const shift = catalogs.workShift || emp.workShift || null;
  const healthInsurance = catalogs.healthInsurance || emp.healthInsurance || null;
  const union = catalogs.union || emp.union || null;
  const mutual = catalogs.mutual || emp.mutual || null;
  const modCode = emp.contractModalityCode ? String(emp.contractModalityCode).trim() : null;
  const modName = catalogs.contractModalityName || emp.contractModality?.name || emp.contractModalityName || null;

  return {
    departmentId: emp.departmentId || dept?.id || null,
    departmentName: dept?.name || emp.departmentName || null,
    jobPositionId: emp.jobPositionId || job?.id || null,
    jobPositionName: job?.name || emp.jobPositionName || null,
    cctCode: job?.cctCode || emp.cctCode || null,
    categoryCode: emp.categoryCode || job?.categoryCode || null,
    salaryScaleId: emp.salaryScaleId || scale?.id || null,
    salaryScaleName: scale?.name || emp.salaryScaleName || null,
    basicSalary: Math.round(toNum(emp.basicSalary ?? scale?.amount, 0) * 100) / 100,
    hourlyRate: Math.round(toNum(emp.hourlyRate, 0) * 100) / 100,
    workShiftId: emp.workShiftId || shift?.id || null,
    workShiftName: shift?.name || emp.workShiftName || null,
    isPartTime: Boolean(emp.isPartTime),
    partTimePercentage: Math.round(toNum(emp.partTimePercentage, 100) * 100) / 100,
    weeklyWorkingHours: Math.round(toNum(emp.weeklyWorkingHours, 48) * 100) / 100,
    monthlyWorkingHours: Math.round(toNum(emp.monthlyWorkingHours, 200) * 100) / 100,
    contractModalityCode: modCode,
    contractModalityName: modName,
    healthInsuranceId: emp.healthInsuranceId || healthInsurance?.id || null,
    healthInsuranceName: formatEntityLabel(healthInsurance, emp.healthInsuranceName || 'Sin obra social'),
    unionId: emp.unionId || union?.id || null,
    unionName: emp.unionId || union?.id ? formatEntityLabel(union, emp.unionName || 'Sindicato asignado') : null,
    mutualId: emp.mutualId || mutual?.id || null,
    mutualName: emp.mutualId || mutual?.id ? formatEntityLabel(mutual, emp.mutualName || 'Mutual asignada') : null,
    status: emp.status || 'ACTIVE',
  };
}

/**
 * Resuelve nombres legibles de catálogos para almacenar un snapshot inmutable.
 */
export async function resolveCareerSnapshot(tx, empData = {}) {
  const needsDept = Boolean(empData.departmentId && !empData.department?.name);
  const needsJob = Boolean(empData.jobPositionId && !empData.jobPosition?.name);
  const needsScale = Boolean(empData.salaryScaleId && !empData.salaryScale?.name);
  const needsShift = Boolean(empData.workShiftId && !empData.workShift?.name);
  const needsHi = Boolean(empData.healthInsuranceId && !empData.healthInsurance?.name);
  const needsUnion = Boolean(empData.unionId && !empData.union?.name);
  const needsMutual = Boolean(empData.mutualId && !empData.mutual?.name);
  const modCode = empData.contractModalityCode ? String(empData.contractModalityCode).trim() : null;
  const needsModality = Boolean(modCode && !empData.contractModality?.name && !empData.contractModalityName);

  const [dept, job, scale, shift, healthInsurance, union, mutual, arcaLookups] = await Promise.all([
    needsDept
      ? tx.department.findFirst({ where: { id: empData.departmentId }, select: { id: true, name: true } })
      : empData.department || null,
    needsJob
      ? tx.jobPosition.findFirst({
          where: { id: empData.jobPositionId },
          select: { id: true, name: true, cctCode: true, categoryCode: true },
        })
      : empData.jobPosition || null,
    needsScale
      ? tx.salaryScale.findFirst({ where: { id: empData.salaryScaleId }, select: { id: true, name: true, amount: true } })
      : empData.salaryScale || null,
    needsShift
      ? tx.workShift.findFirst({ where: { id: empData.workShiftId }, select: { id: true, name: true } })
      : empData.workShift || null,
    needsHi
      ? tx.healthInsurance.findFirst({ where: { id: empData.healthInsuranceId }, select: { id: true, code: true, name: true } })
      : empData.healthInsurance || null,
    needsUnion
      ? tx.union.findFirst({ where: { id: empData.unionId }, select: { id: true, code: true, name: true } })
      : empData.union || null,
    needsMutual
      ? tx.mutual.findFirst({ where: { id: empData.mutualId }, select: { id: true, code: true, name: true } })
      : empData.mutual || null,
    needsModality ? fetchArcaLookups({ contractModalityCodes: [modCode] }) : null,
  ]);

  const resolvedModName =
    empData.contractModality?.name ||
    empData.contractModalityName ||
    (modCode ? arcaLookups?.modalityMap?.get(modCode)?.name || null : null);

  return buildSnapshotObject(empData, {
    department: dept,
    jobPosition: job,
    salaryScale: scale,
    workShift: shift,
    healthInsurance,
    union,
    mutual,
    contractModalityName: resolvedModName,
  });
}

/**
 * Compara dos snapshots laborales y devuelve el tipo de evento y el detalle de diferencias.
 */
export function detectCareerChanges(prevSnap = {}, nextSnap = {}) {
  const changes = [];
  const categories = new Set();

  if ((prevSnap.departmentId || null) !== (nextSnap.departmentId || null)) {
    categories.add('SECTOR');
    changes.push({
      field: 'departmentId',
      label: 'Sector',
      prevId: prevSnap.departmentId || null,
      prevLabel: prevSnap.departmentName || 'Sin sector',
      newId: nextSnap.departmentId || null,
      newLabel: nextSnap.departmentName || 'Sin sector',
    });
  }

  if ((prevSnap.jobPositionId || null) !== (nextSnap.jobPositionId || null)) {
    categories.add('PUESTO');
    const prevJobText = [
      prevSnap.jobPositionName || 'Sin puesto',
      prevSnap.cctCode ? `CCT ${prevSnap.cctCode}` : null,
      prevSnap.categoryCode ? `Cat. ${prevSnap.categoryCode}` : null,
    ]
      .filter(Boolean)
      .join(' · ');
    const nextJobText = [
      nextSnap.jobPositionName || 'Sin puesto',
      nextSnap.cctCode ? `CCT ${nextSnap.cctCode}` : null,
      nextSnap.categoryCode ? `Cat. ${nextSnap.categoryCode}` : null,
    ]
      .filter(Boolean)
      .join(' · ');

    changes.push({
      field: 'jobPositionId',
      label: 'Puesto / Categoría',
      prevId: prevSnap.jobPositionId || null,
      prevLabel: prevJobText,
      newId: nextSnap.jobPositionId || null,
      newLabel: nextJobText,
    });
  } else if ((prevSnap.categoryCode || null) !== (nextSnap.categoryCode || null)) {
    categories.add('PUESTO');
    changes.push({
      field: 'categoryCode',
      label: 'Categoría Profesional',
      prevId: prevSnap.categoryCode || null,
      prevLabel: prevSnap.categoryCode ? `Cat. ${prevSnap.categoryCode}` : 'Sin categoría',
      newId: nextSnap.categoryCode || null,
      newLabel: nextSnap.categoryCode ? `Cat. ${nextSnap.categoryCode}` : 'Sin categoría',
    });
  }

  const prevScaleId = prevSnap.salaryScaleId || null;
  const nextScaleId = nextSnap.salaryScaleId || null;
  const prevBasic = Math.round(toNum(prevSnap.basicSalary, 0) * 100) / 100;
  const nextBasic = Math.round(toNum(nextSnap.basicSalary, 0) * 100) / 100;
  const basicChanged = Math.abs(prevBasic - nextBasic) > 0.009;
  const prevHourly = Math.round(toNum(prevSnap.hourlyRate, 0) * 100) / 100;
  const nextHourly = Math.round(toNum(nextSnap.hourlyRate, 0) * 100) / 100;
  const hourlyChanged = Math.abs(prevHourly - nextHourly) > 0.009;
  const salaryDecreased = nextBasic < prevBasic - 0.009 || nextHourly < prevHourly - 0.009;

  if (prevScaleId !== nextScaleId) {
    categories.add('ESCALA_BASICO');
    changes.push({
      field: 'salaryScaleId',
      label: 'Nómina / Escala',
      prevId: prevScaleId,
      prevLabel: prevSnap.salaryScaleName || 'Sin nómina',
      newId: nextScaleId,
      newLabel: nextSnap.salaryScaleName || 'Sin nómina',
    });
  }

  if (basicChanged) {
    categories.add('ESCALA_BASICO');
    changes.push({
      field: 'basicSalary',
      label: 'Sueldo Básico',
      prevId: String(prevBasic),
      prevLabel: formatMoneyAr(prevBasic),
      newId: String(nextBasic),
      newLabel: formatMoneyAr(nextBasic),
    });
  }

  if (hourlyChanged) {
    categories.add('ESCALA_BASICO');
    changes.push({
      field: 'hourlyRate',
      label: 'Valor Hora',
      prevId: String(prevHourly),
      prevLabel: formatMoneyAr(prevHourly),
      newId: String(nextHourly),
      newLabel: formatMoneyAr(nextHourly),
    });
  }

  const jornadaChanged =
    (prevSnap.workShiftId || null) !== (nextSnap.workShiftId || null) ||
    Boolean(prevSnap.isPartTime) !== Boolean(nextSnap.isPartTime) ||
    Math.abs(toNum(prevSnap.weeklyWorkingHours, 48) - toNum(nextSnap.weeklyWorkingHours, 48)) > 0.01 ||
    Math.abs(toNum(prevSnap.monthlyWorkingHours, 200) - toNum(nextSnap.monthlyWorkingHours, 200)) > 0.01 ||
    Math.abs(toNum(prevSnap.partTimePercentage, 100) - toNum(nextSnap.partTimePercentage, 100)) > 0.01;

  if (jornadaChanged) {
    categories.add('JORNADA');
    const fmtShift = (s) => {
      const name = s.workShiftName || (s.isPartTime ? 'Tiempo Parcial' : 'Jornada Estándar');
      const hrs = decimalToHours(toNum(s.weeklyWorkingHours, 48));
      const pct = toNum(s.partTimePercentage, 100);
      return `${name} (${hrs} hs/sem · ${pct}%)`;
    };
    changes.push({
      field: 'workShift',
      label: 'Jornada / Régimen Horario',
      prevId: prevSnap.workShiftId || null,
      prevLabel: fmtShift(prevSnap),
      newId: nextSnap.workShiftId || null,
      newLabel: fmtShift(nextSnap),
    });
  }

  if ((prevSnap.contractModalityCode || null) !== (nextSnap.contractModalityCode || null)) {
    categories.add('MODALIDAD');
    changes.push({
      field: 'contractModalityCode',
      label: 'Modalidad Contractual (ARCA)',
      prevId: prevSnap.contractModalityCode || null,
      prevLabel: formatModalityDisplay(prevSnap.contractModalityCode, prevSnap.contractModalityName),
      newId: nextSnap.contractModalityCode || null,
      newLabel: formatModalityDisplay(nextSnap.contractModalityCode, nextSnap.contractModalityName),
    });
  }

  if ((prevSnap.healthInsuranceId || null) !== (nextSnap.healthInsuranceId || null)) {
    categories.add('OBRA_SOCIAL');
    changes.push({
      field: 'healthInsuranceId',
      label: 'Obra Social',
      prevId: prevSnap.healthInsuranceId || null,
      prevLabel: prevSnap.healthInsuranceName || 'Sin obra social',
      newId: nextSnap.healthInsuranceId || null,
      newLabel: nextSnap.healthInsuranceName || 'Sin obra social',
    });
  }

  const prevUnionId = prevSnap.unionId || null;
  const nextUnionId = nextSnap.unionId || null;
  if (prevUnionId !== nextUnionId) {
    categories.add('SINDICATO');
    const unionActionLabel = !prevUnionId && nextUnionId
      ? 'Alta Sindicato'
      : prevUnionId && !nextUnionId
        ? 'Baja Sindicato'
        : 'Cambio de Sindicato';
    changes.push({
      field: 'unionId',
      label: unionActionLabel,
      prevId: prevUnionId,
      prevLabel: prevUnionId ? (prevSnap.unionName || 'Sindicato previo') : 'No afiliado',
      newId: nextUnionId,
      newLabel: nextUnionId ? (nextSnap.unionName || 'Sindicato asignado') : 'No afiliado',
      sensitive: true,
    });
  }

  const prevMutualId = prevSnap.mutualId || null;
  const nextMutualId = nextSnap.mutualId || null;
  if (prevMutualId !== nextMutualId) {
    categories.add('MUTUAL');
    const mutualActionLabel = !prevMutualId && nextMutualId
      ? 'Alta Mutual'
      : prevMutualId && !nextMutualId
        ? 'Baja Mutual'
        : 'Cambio de Mutual';
    changes.push({
      field: 'mutualId',
      label: mutualActionLabel,
      prevId: prevMutualId,
      prevLabel: prevMutualId ? (prevSnap.mutualName || 'Mutual previa') : 'Sin mutual',
      newId: nextMutualId,
      newLabel: nextMutualId ? (nextSnap.mutualName || 'Mutual asignada') : 'Sin mutual',
      sensitive: true,
    });
  }

  if ((prevSnap.status || 'ACTIVE') !== (nextSnap.status || 'ACTIVE')) {
    categories.add('ESTADO');
    changes.push({
      field: 'status',
      label: 'Estado Laboral',
      prevId: prevSnap.status || 'ACTIVE',
      prevLabel: formatStatusLabel(prevSnap.status),
      newId: nextSnap.status || 'ACTIVE',
      newLabel: formatStatusLabel(nextSnap.status),
    });
  }

  if (changes.length === 0) {
    return { hasChanges: false, eventType: null, changes: [], salaryDecreased: false };
  }

  let eventType = 'CAMBIO_MULTIPLE';
  if (categories.has('ESTADO')) {
    const prevSt = prevSnap.status || 'ACTIVE';
    const nextSt = nextSnap.status || 'ACTIVE';
    if (nextSt === 'INACTIVE') eventType = 'BAJA';
    else if (nextSt === 'ON_LEAVE') eventType = 'LICENCIA';
    else if ((prevSt === 'INACTIVE' || prevSt === 'ON_LEAVE') && nextSt === 'ACTIVE') eventType = 'REINGRESO';
    else eventType = 'CAMBIO_MULTIPLE';
  } else if (categories.size === 1) {
    const only = Array.from(categories)[0];
    if (only === 'SECTOR') eventType = 'CAMBIO_SECTOR';
    else if (only === 'PUESTO') eventType = 'CAMBIO_PUESTO_CATEGORIA';
    else if (only === 'ESCALA_BASICO') eventType = 'CAMBIO_ESCALA_BASICO';
    else if (only === 'JORNADA') eventType = 'CAMBIO_JORNADA';
    else if (only === 'MODALIDAD') eventType = 'CAMBIO_MODALIDAD';
    else if (only === 'OBRA_SOCIAL') eventType = 'CAMBIO_OBRA_SOCIAL';
    else if (only === 'SINDICATO') eventType = 'AFILIACION_SINDICAL';
    else if (only === 'MUTUAL') eventType = 'AFILIACION_MUTUAL';
  }

  return {
    hasChanges: true,
    eventType,
    changes,
    salaryDecreased,
  };
}

/**
 * Registra un evento inmutable de trayectoria laboral en employee_career_history.
 */
export async function recordCareerEvent(
  tx,
  {
    employeeId,
    eventType,
    source,
    effectiveDate,
    reason = null,
    changes = [],
    snapshot,
    salaryDecreased = false,
    referenceId = null,
    actor = null,
  }
) {
  if (!tx?.employeeCareerHistory?.create) return null;

  return tx.employeeCareerHistory.create({
    data: {
      id: crypto.randomUUID(),
      employeeId,
      eventType,
      source,
      effectiveDate: effectiveDate ? new Date(effectiveDate) : new Date(),
      reason: reason ? String(reason).trim().slice(0, 500) : null,
      changesJson: JSON.stringify(Array.isArray(changes) ? changes : []),
      departmentId: snapshot.departmentId || null,
      departmentName: snapshot.departmentName || null,
      jobPositionId: snapshot.jobPositionId || null,
      jobPositionName: snapshot.jobPositionName || null,
      cctCode: snapshot.cctCode || null,
      categoryCode: snapshot.categoryCode || null,
      salaryScaleId: snapshot.salaryScaleId || null,
      salaryScaleName: snapshot.salaryScaleName || null,
      basicSalary: toNum(snapshot.basicSalary, 0),
      workShiftId: snapshot.workShiftId || null,
      workShiftName: snapshot.workShiftName || null,
      isPartTime: Boolean(snapshot.isPartTime),
      partTimePercentage: toNum(snapshot.partTimePercentage, 100),
      weeklyWorkingHours: toNum(snapshot.weeklyWorkingHours, 48),
      monthlyWorkingHours: toNum(snapshot.monthlyWorkingHours, 200),
      contractModalityCode: snapshot.contractModalityCode || null,
      status: snapshot.status || 'ACTIVE',
      salaryDecreased: Boolean(salaryDecreased),
      statusRecord: 'ACTIVE',
      referenceId: referenceId || null,
      createdByUserId: actor?.userId || null,
      createdByEmail: actor?.email || null,
    },
  });
}

async function resolveBatchCatalogMaps(tx, employees = [], { includeScale = false } = {}) {
  const deptIds = [...new Set(employees.map((e) => e.departmentId).filter(Boolean))];
  const jobIds = [...new Set(employees.map((e) => e.jobPositionId).filter(Boolean))];
  const shiftIds = [...new Set(employees.map((e) => e.workShiftId).filter(Boolean))];
  const scaleIds = includeScale ? [...new Set(employees.map((e) => e.salaryScaleId).filter(Boolean))] : [];

  const [depts, jobs, shifts, scales] = await Promise.all([
    deptIds.length ? tx.department.findMany({ where: { id: { in: deptIds } }, select: { id: true, name: true } }) : [],
    jobIds.length
      ? tx.jobPosition.findMany({
          where: { id: { in: jobIds } },
          select: { id: true, name: true, cctCode: true, categoryCode: true },
        })
      : [],
    shiftIds.length ? tx.workShift.findMany({ where: { id: { in: shiftIds } }, select: { id: true, name: true } }) : [],
    scaleIds.length ? tx.salaryScale.findMany({ where: { id: { in: scaleIds } }, select: { id: true, name: true } }) : [],
  ]);

  return {
    deptMap: new Map(depts.map((d) => [d.id, d])),
    jobMap: new Map(jobs.map((j) => [j.id, j])),
    shiftMap: new Map(shifts.map((s) => [s.id, s])),
    scaleMap: new Map(scales.map((s) => [s.id, s])),
  };
}

/**
 * Registra eventos en lote (createMany, sin N+1) ante actualización de escala o aumento paritario masivo.
 */
export async function recordBulkScaleCareerEvents(
  tx,
  {
    employeesBefore = [],
    scalesById = new Map(),
    targetAmountsByScaleId = new Map(),
    effectiveDate = new Date(),
    source = 'SALARY_SCALE_UPDATE',
    reason = null,
    referenceId = null,
    referenceIdByScaleId = null,
    deduplicateByReference = false,
    actor = null,
  }
) {
  if (!tx?.employeeCareerHistory?.createMany || !Array.isArray(employeesBefore) || employeesBefore.length === 0) {
    return 0;
  }

  const getRefForEmp = (emp) =>
    (referenceIdByScaleId instanceof Map ? referenceIdByScaleId.get(emp.salaryScaleId) : null) || referenceId || null;

  let affected = employeesBefore.filter((e) => {
    const targetAmt = targetAmountsByScaleId.get(e.salaryScaleId);
    if (targetAmt === undefined || targetAmt === null) return false;
    return Math.abs(toNum(e.basicSalary, 0) - toNum(targetAmt, 0)) > 0.009;
  });

  if (affected.length === 0) return 0;

  if (deduplicateByReference) {
    const candidateRefs = [...new Set(affected.map(getRefForEmp).filter(Boolean))];
    if (candidateRefs.length > 0) {
      const existingRows = await tx.employeeCareerHistory.findMany({
        where: {
          employeeId: { in: affected.map((e) => e.id) },
          referenceId: { in: candidateRefs },
          statusRecord: 'ACTIVE',
        },
        select: { employeeId: true, referenceId: true },
      });
      const existingPairs = new Set(existingRows.map((r) => `${r.employeeId}::${r.referenceId}`));
      affected = affected.filter((emp) => {
        const ref = getRefForEmp(emp);
        return !ref || !existingPairs.has(`${emp.id}::${ref}`);
      });
      if (affected.length === 0) return 0;
    }
  }

  const { deptMap, jobMap, shiftMap } = await resolveBatchCatalogMaps(tx, affected);

  const rows = affected.map((emp) => {
    const scale = scalesById.get(emp.salaryScaleId) || null;
    const prevBasic = Math.round(toNum(emp.basicSalary, 0) * 100) / 100;
    const nextBasic = Math.round(toNum(targetAmountsByScaleId.get(emp.salaryScaleId), prevBasic) * 100) / 100;
    const dept = emp.department || (emp.departmentId ? deptMap.get(emp.departmentId) || null : null);
    const job = emp.jobPosition || (emp.jobPositionId ? jobMap.get(emp.jobPositionId) || null : null);
    const shift = emp.workShift || (emp.workShiftId ? shiftMap.get(emp.workShiftId) || null : null);
    const salaryDecreased = nextBasic < prevBasic - 0.009;

    const changes = [
      {
        field: 'basicSalary',
        label: 'Sueldo Básico',
        prevId: String(prevBasic),
        prevLabel: formatMoneyAr(prevBasic),
        newId: String(nextBasic),
        newLabel: formatMoneyAr(nextBasic),
      },
    ];

    return {
      id: crypto.randomUUID(),
      employeeId: emp.id,
      eventType: 'AJUSTE_PARITARIO_ESCALA',
      source,
      effectiveDate: effectiveDate ? new Date(effectiveDate) : new Date(),
      reason: reason || (scale ? `Actualización de nómina "${scale.name}"` : 'Actualización de escala salarial'),
      changesJson: JSON.stringify(changes),
      departmentId: emp.departmentId || null,
      departmentName: dept?.name || null,
      jobPositionId: emp.jobPositionId || null,
      jobPositionName: job?.name || null,
      cctCode: job?.cctCode || null,
      categoryCode: emp.categoryCode || job?.categoryCode || null,
      salaryScaleId: emp.salaryScaleId || null,
      salaryScaleName: scale?.name || null,
      basicSalary: nextBasic,
      workShiftId: emp.workShiftId || null,
      workShiftName: shift?.name || null,
      isPartTime: Boolean(emp.isPartTime),
      partTimePercentage: toNum(emp.partTimePercentage, 100),
      weeklyWorkingHours: toNum(emp.weeklyWorkingHours, 48),
      monthlyWorkingHours: toNum(emp.monthlyWorkingHours, 200),
      contractModalityCode: emp.contractModalityCode || null,
      status: emp.status || 'ACTIVE',
      salaryDecreased,
      statusRecord: 'ACTIVE',
      referenceId: getRefForEmp(emp),
      createdByUserId: actor?.userId || null,
      createdByEmail: actor?.email || null,
    };
  });

  await tx.employeeCareerHistory.createMany({ data: rows });
  return rows.length;
}

/**
 * Registra eventos en lote (createMany) ante aumento generalizado de haberes (basicSalary / hourlyRate).
 */
export async function recordBulkWageIncreaseCareerEvents(
  tx,
  { employeesWithChanges = [], effectiveDate = new Date(), increaseType, value, actor = null }
) {
  if (!tx?.employeeCareerHistory?.createMany || !Array.isArray(employeesWithChanges) || employeesWithChanges.length === 0) {
    return 0;
  }

  const rows = [];
  const pctDesc = increaseType === 'PERCENTAGE' ? `${value}%` : formatMoneyAr(value);

  for (const item of employeesWithChanges) {
    const emp = item.employee;
    const prevBasic = Math.round(toNum(item.prevBasic, 0) * 100) / 100;
    const nextBasic = Math.round(toNum(item.nextBasic, prevBasic) * 100) / 100;
    const prevHourly = Math.round(toNum(item.prevHourly, 0) * 100) / 100;
    const nextHourly = Math.round(toNum(item.nextHourly, prevHourly) * 100) / 100;

    const changes = [];
    if (Math.abs(nextBasic - prevBasic) > 0.009) {
      changes.push({
        field: 'basicSalary',
        label: 'Sueldo Básico',
        prevId: String(prevBasic),
        prevLabel: formatMoneyAr(prevBasic),
        newId: String(nextBasic),
        newLabel: formatMoneyAr(nextBasic),
      });
    }
    if (Math.abs(nextHourly - prevHourly) > 0.009) {
      changes.push({
        field: 'hourlyRate',
        label: 'Valor Hora',
        prevId: String(prevHourly),
        prevLabel: formatMoneyAr(prevHourly),
        newId: String(nextHourly),
        newLabel: formatMoneyAr(nextHourly),
      });
    }

    if (changes.length === 0) continue;

    rows.push({
      id: crypto.randomUUID(),
      employeeId: emp.id,
      eventType: 'CAMBIO_ESCALA_BASICO',
      source: 'MASS_WAGE_INCREASE',
      effectiveDate: effectiveDate ? new Date(effectiveDate) : new Date(),
      reason: `Aumento generalizado de haberes (${increaseType === 'PERCENTAGE' ? '+' : '+ '}${pctDesc})`,
      changesJson: JSON.stringify(changes),
      departmentId: emp.departmentId || null,
      departmentName: emp.department?.name || null,
      jobPositionId: emp.jobPositionId || null,
      jobPositionName: emp.jobPosition?.name || null,
      cctCode: emp.jobPosition?.cctCode || null,
      categoryCode: emp.categoryCode || emp.jobPosition?.categoryCode || null,
      salaryScaleId: emp.salaryScaleId || null,
      salaryScaleName: emp.salaryScale?.name || null,
      basicSalary: nextBasic,
      workShiftId: emp.workShiftId || null,
      workShiftName: emp.workShift?.name || null,
      isPartTime: Boolean(emp.isPartTime),
      partTimePercentage: toNum(emp.partTimePercentage, 100),
      weeklyWorkingHours: toNum(emp.weeklyWorkingHours, 48),
      monthlyWorkingHours: toNum(emp.monthlyWorkingHours, 200),
      contractModalityCode: emp.contractModalityCode || null,
      status: emp.status || 'ACTIVE',
      salaryDecreased: nextBasic < prevBasic - 0.009 || nextHourly < prevHourly - 0.009,
      statusRecord: 'ACTIVE',
      referenceId: null,
      createdByUserId: actor?.userId || null,
      createdByEmail: actor?.email || null,
    });
  }

  if (rows.length === 0) return 0;
  await tx.employeeCareerHistory.createMany({ data: rows });
  return rows.length;
}

/**
 * Registra eventos CAMBIO_JORNADA en lote ante actualización de una Jornada Maestra en empleados activos.
 */
export async function recordBulkWorkShiftCareerEvents(
  tx,
  { employeesBefore = [], prevShift, nextShift, actor = null }
) {
  if (!tx?.employeeCareerHistory?.createMany || !Array.isArray(employeesBefore) || employeesBefore.length === 0 || !nextShift) {
    return 0;
  }

  const prevHrs = decimalToHours(toNum(prevShift?.weeklyHours, 48));
  const nextHrs = decimalToHours(toNum(nextShift?.weeklyHours, 48));
  const prevPct = toNum(prevShift?.percentage, 100);
  const nextPct = toNum(nextShift?.percentage, 100);
  const nextWeeklyNum = toNum(nextShift.weeklyHours, 48);
  const nextMonthlyNum = toNum(nextShift.monthlyHours, 200);
  const nextIsPartTime = nextWeeklyNum < 48;

  const prevLabel = `${prevShift?.name || 'Jornada previa'} (${prevHrs} hs/sem · ${prevPct}%)`;
  const nextLabel = `${nextShift.name || 'Jornada actualizada'} (${nextHrs} hs/sem · ${nextPct}%)`;

  const rows = employeesBefore.map((emp) => ({
    id: crypto.randomUUID(),
    employeeId: emp.id,
    eventType: 'CAMBIO_JORNADA',
    source: 'WORK_SHIFT_UPDATE',
    effectiveDate: new Date(),
    reason: `Actualización de jornada maestra "${nextShift.name}"`,
    changesJson: JSON.stringify([
      {
        field: 'workShift',
        label: 'Jornada / Régimen Horario',
        prevId: nextShift.id,
        prevLabel,
        newId: nextShift.id,
        newLabel: nextLabel,
      },
    ]),
    departmentId: emp.departmentId || null,
    departmentName: emp.department?.name || null,
    jobPositionId: emp.jobPositionId || null,
    jobPositionName: emp.jobPosition?.name || null,
    cctCode: emp.jobPosition?.cctCode || null,
    categoryCode: emp.categoryCode || emp.jobPosition?.categoryCode || null,
    salaryScaleId: emp.salaryScaleId || null,
    salaryScaleName: emp.salaryScale?.name || null,
    basicSalary: toNum(emp.basicSalary, 0),
    workShiftId: nextShift.id,
    workShiftName: nextShift.name || null,
    isPartTime: nextIsPartTime,
    partTimePercentage: nextPct,
    weeklyWorkingHours: nextWeeklyNum,
    monthlyWorkingHours: nextMonthlyNum,
    contractModalityCode: emp.contractModalityCode || null,
    status: emp.status || 'ACTIVE',
    salaryDecreased: false,
    statusRecord: 'ACTIVE',
    referenceId: null,
    createdByUserId: actor?.userId || null,
    createdByEmail: actor?.email || null,
  }));

  await tx.employeeCareerHistory.createMany({ data: rows });
  return rows.length;
}

/**
 * Registra eventos CAMBIO_PUESTO_CATEGORIA en lote ante modificación de puesto maestro (nombre, CCT, categoría o posición ARCA).
 */
export async function recordBulkJobPositionCareerEvents(
  tx,
  { employeesBefore = [], prevJob, nextJob, actor = null }
) {
  if (!tx?.employeeCareerHistory?.createMany || !Array.isArray(employeesBefore) || employeesBefore.length === 0 || !nextJob) {
    return 0;
  }

  const fmtJob = (j) =>
    [
      j?.name || 'Puesto',
      j?.cctCode ? `CCT ${j.cctCode}` : null,
      j?.categoryCode ? `Cat. ${j.categoryCode}` : null,
      j?.positionCode ? `Puesto ARCA ${j.positionCode}` : null,
    ]
      .filter(Boolean)
      .join(' · ');

  const prevLabel = fmtJob(prevJob);
  const nextLabel = fmtJob(nextJob);

  const rows = employeesBefore.map((emp) => ({
    id: crypto.randomUUID(),
    employeeId: emp.id,
    eventType: 'CAMBIO_PUESTO_CATEGORIA',
    source: 'JOB_POSITION_UPDATE',
    effectiveDate: new Date(),
    reason: `Actualización de puesto/encuadre maestro "${nextJob.name}"`,
    changesJson: JSON.stringify([
      {
        field: 'jobPositionId',
        label: 'Puesto / Categoría',
        prevId: nextJob.id,
        prevLabel,
        newId: nextJob.id,
        newLabel: nextLabel,
      },
    ]),
    departmentId: emp.departmentId || null,
    departmentName: emp.department?.name || null,
    jobPositionId: nextJob.id,
    jobPositionName: nextJob.name || null,
    cctCode: nextJob.cctCode || null,
    categoryCode: emp.categoryCode || nextJob.categoryCode || null,
    salaryScaleId: emp.salaryScaleId || null,
    salaryScaleName: emp.salaryScale?.name || null,
    basicSalary: toNum(emp.basicSalary, 0),
    workShiftId: emp.workShiftId || null,
    workShiftName: emp.workShift?.name || null,
    isPartTime: Boolean(emp.isPartTime),
    partTimePercentage: toNum(emp.partTimePercentage, 100),
    weeklyWorkingHours: toNum(emp.weeklyWorkingHours, 48),
    monthlyWorkingHours: toNum(emp.monthlyWorkingHours, 200),
    contractModalityCode: emp.contractModalityCode || null,
    status: emp.status || 'ACTIVE',
    salaryDecreased: false,
    statusRecord: 'ACTIVE',
    referenceId: null,
    createdByUserId: actor?.userId || null,
    createdByEmail: actor?.email || null,
  }));

  await tx.employeeCareerHistory.createMany({ data: rows });
  return rows.length;
}

function computeSenioritySummary(hireDate, terminationDate) {
  if (!hireDate) return { years: 0, months: 0, label: 'Sin fecha' };
  const start = new Date(hireDate);
  const end = terminationDate ? new Date(terminationDate) : new Date();
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) {
    return { years: 0, months: 0, label: '0 meses' };
  }
  let years = end.getUTCFullYear() - start.getUTCFullYear();
  let months = end.getUTCMonth() - start.getUTCMonth();
  if (end.getUTCDate() < start.getUTCDate()) {
    months -= 1;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  const parts = [];
  if (years > 0) parts.push(`${years} ${years === 1 ? 'año' : 'años'}`);
  if (months > 0 || parts.length === 0) parts.push(`${months} ${months === 1 ? 'mes' : 'meses'}`);
  return { years, months, label: parts.join(' y ') };
}

const EVENT_TYPE_TO_CHANGE_FIELDS = {
  CAMBIO_SECTOR: ['departmentId'],
  CAMBIO_PUESTO_CATEGORIA: ['jobPositionId'],
  CAMBIO_ESCALA_BASICO: ['salaryScaleId', 'basicSalary', 'hourlyRate'],
  CAMBIO_JORNADA: ['workShift'],
  CAMBIO_MODALIDAD: ['contractModalityCode'],
  CAMBIO_OBRA_SOCIAL: ['healthInsuranceId'],
  AFILIACION_SINDICAL: ['unionId'],
  AFILIACION_MUTUAL: ['mutualId'],
  LICENCIA: ['status'],
  REINGRESO: ['status'],
  BAJA: ['status'],
};

const STATUS_EVENT_TARGET_MAP = {
  LICENCIA: 'ON_LEAVE',
  REINGRESO: 'ACTIVE',
  BAJA: 'INACTIVE',
};

function enrichModalityLabel(code, rawLabel, modalityMap) {
  if (!code || !modalityMap) return rawLabel;
  const mod = modalityMap.get(String(code).trim());
  if (!mod?.name) return rawLabel;
  if (!rawLabel || /^Cod\.?\s+/i.test(rawLabel) || rawLabel === String(code)) {
    return `Cód. ${code} — ${mod.name}`;
  }
  return rawLabel;
}

function formatHistoryRow(row, modalityMap = null) {
  let changes = [];
  try {
    changes = row.changesJson ? JSON.parse(row.changesJson) : [];
  } catch (_) {
    changes = [];
  }
  const normalizedChanges = (Array.isArray(changes) ? changes : []).map((c) => {
    if (c?.field === 'contractModalityCode' && modalityMap) {
      return {
        ...c,
        prevLabel: enrichModalityLabel(c.prevId, c.prevLabel, modalityMap),
        newLabel: enrichModalityLabel(c.newId, c.newLabel, modalityMap),
      };
    }
    return c;
  });

  const isSensitive =
    SENSITIVE_CAREER_EVENTS.has(row.eventType) ||
    normalizedChanges.some((c) => SENSITIVE_CAREER_FIELDS.has(c?.field) || Boolean(c?.sensitive));

  const modObj = row.contractModalityCode ? modalityMap?.get(String(row.contractModalityCode).trim()) : null;

  return {
    ...row,
    eventLabel: CAREER_EVENT_LABELS[row.eventType] || row.eventType,
    sourceLabel: CAREER_SOURCE_LABELS[row.source] || row.source,
    contractModalityLabel: modObj?.name
      ? `Cód. ${row.contractModalityCode} — ${modObj.name}`
      : row.contractModalityCode
        ? `Cód. ${row.contractModalityCode}`
        : null,
    isSensitive,
    basicSalary: row.basicSalary !== null && row.basicSalary !== undefined ? Number(row.basicSalary) : null,
    partTimePercentage:
      row.partTimePercentage !== null && row.partTimePercentage !== undefined ? Number(row.partTimePercentage) : null,
    weeklyWorkingHours:
      row.weeklyWorkingHours !== null && row.weeklyWorkingHours !== undefined ? Number(row.weeklyWorkingHours) : null,
    monthlyWorkingHours:
      row.monthlyWorkingHours !== null && row.monthlyWorkingHours !== undefined ? Number(row.monthlyWorkingHours) : null,
    weeklyWorkingHoursFormatted:
      row.weeklyWorkingHours !== null && row.weeklyWorkingHours !== undefined
        ? decimalToHours(Number(row.weeklyWorkingHours))
        : null,
    changes: normalizedChanges,
    canVoid: row.source === 'MANUAL_HISTORICAL' && row.statusRecord === 'ACTIVE',
  };
}

/**
 * Lista el historial de carrera del legajo en orden cronológico inverso.
 */
export async function listEmployeeCareerHistory(
  tenantPrisma,
  employeeId,
  { eventType, includeVoided = false, limit = 100, offset = 0, companyRole = null } = {}
) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const employee = await tenantPrisma.employee.findFirst({
    where: { id: employeeId, deletedAt: null },
    include: {
      department: { select: { id: true, name: true } },
      jobPosition: { select: { id: true, name: true, cctCode: true, categoryCode: true } },
      salaryScale: { select: { id: true, name: true, amount: true } },
      workShift: { select: { id: true, name: true } },
    },
  });

  if (!employee) {
    const err = new Error('Empleado no encontrado');
    err.status = 404;
    throw err;
  }

  const where = { employeeId };
  if (!includeVoided) {
    where.statusRecord = 'ACTIVE';
  }
  if (eventType && eventType !== 'ALL') {
    const mappedFields = EVENT_TYPE_TO_CHANGE_FIELDS[eventType];
    if (mappedFields && mappedFields.length > 0) {
      const targetStatus = STATUS_EVENT_TARGET_MAP[eventType];
      where.OR = [
        { eventType },
        {
          eventType: 'CAMBIO_MULTIPLE',
          ...(targetStatus
            ? {
                AND: [
                  { changesJson: { contains: '"field":"status"' } },
                  { changesJson: { contains: `"newId":"${targetStatus}"` } },
                ],
              }
            : {
                OR: mappedFields.map((f) => ({ changesJson: { contains: `"field":"${f}"` } })),
              }),
        },
      ];
    } else {
      where.eventType = eventType;
    }
  }

  const [rows, totalActive] = await Promise.all([
    tenantPrisma.employeeCareerHistory.findMany({
      where,
      orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
      skip: Math.max(0, Number(offset) || 0),
      take: Math.min(200, Math.max(1, Number(limit) || 100)),
    }),
    tenantPrisma.employeeCareerHistory.count({
      where: { employeeId, statusRecord: 'ACTIVE' },
    }),
  ]);

  const modalityCodes = [];
  for (const r of rows) {
    if (r.contractModalityCode) modalityCodes.push(r.contractModalityCode);
    if (r.changesJson && r.changesJson.includes('contractModalityCode')) {
      try {
        const parsed = JSON.parse(r.changesJson);
        for (const c of parsed || []) {
          if (c?.field === 'contractModalityCode') {
            if (c.prevId) modalityCodes.push(c.prevId);
            if (c.newId) modalityCodes.push(c.newId);
          }
        }
      } catch (_) {
        // Ignorar JSON malformado en filas antiguas
      }
    }
  }

  const arcaLookups = modalityCodes.length > 0 ? await fetchArcaLookups({ contractModalityCodes: modalityCodes }) : null;
  const modalityMap = arcaLookups?.modalityMap || null;

  let items = rows.map((row) => formatHistoryRow(row, modalityMap));
  if (!canAccessSensitiveHealthData(companyRole)) {
    items = items.filter((it) => !it.isSensitive);
  }
  if (eventType && STATUS_EVENT_TARGET_MAP[eventType]) {
    const targetSt = STATUS_EVENT_TARGET_MAP[eventType];
    items = items.filter(
      (it) =>
        it.eventType === eventType ||
        (it.eventType === 'CAMBIO_MULTIPLE' &&
          it.changes.some((c) => c?.field === 'status' && c?.newId === targetSt))
    );
  }
  const seniority = computeSenioritySummary(employee.hireDate, employee.terminationDate);

  return {
    items,
    summary: {
      employeeId: employee.id,
      fileNumber: employee.fileNumber,
      fullName: `${employee.lastName}, ${employee.firstName}`,
      cuil: employee.cuil,
      hireDate: employee.hireDate,
      terminationDate: employee.terminationDate,
      status: employee.status,
      seniority,
      totalActiveEvents: totalActive,
      currentDepartmentName: employee.department?.name || null,
      currentJobPositionName: employee.jobPosition?.name || null,
      currentCctCode: employee.jobPosition?.cctCode || null,
      currentCategoryCode: employee.categoryCode || employee.jobPosition?.categoryCode || null,
      currentSalaryScaleName: employee.salaryScale?.name || null,
      currentBasicSalary: Number(employee.basicSalary || 0),
    },
  };
}

/**
 * Registra un hito histórico manual (backfill) sin alterar la fotografía vigente del legajo.
 */
export async function createManualCareerHistoryEntry(tenantPrisma, employeeId, data, actor = null) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const employee = await tenantPrisma.employee.findFirst({
    where: { id: employeeId, deletedAt: null },
    select: { id: true, contractModalityCode: true, status: true },
  });

  if (!employee) {
    const err = new Error('Empleado no encontrado');
    err.status = 404;
    throw err;
  }

  const [dept, job, scale, shift] = await Promise.all([
    data.departmentId
      ? tenantPrisma.department.findFirst({ where: { id: data.departmentId, deletedAt: null }, select: { id: true, name: true } })
      : null,
    data.jobPositionId
      ? tenantPrisma.jobPosition.findFirst({
          where: { id: data.jobPositionId, deletedAt: null },
          select: { id: true, name: true, cctCode: true, categoryCode: true },
        })
      : null,
    data.salaryScaleId
      ? tenantPrisma.salaryScale.findFirst({ where: { id: data.salaryScaleId, deletedAt: null }, select: { id: true, name: true, amount: true } })
      : null,
    data.workShiftId
      ? tenantPrisma.workShift.findFirst({ where: { id: data.workShiftId, deletedAt: null }, select: { id: true, name: true } })
      : null,
  ]);

  const snapshot = {
    departmentId: dept?.id || data.departmentId || null,
    departmentName: dept?.name || data.departmentName || null,
    jobPositionId: job?.id || data.jobPositionId || null,
    jobPositionName: job?.name || data.jobPositionName || null,
    cctCode: job?.cctCode || data.cctCode || null,
    categoryCode: data.categoryCode || job?.categoryCode || null,
    salaryScaleId: scale?.id || data.salaryScaleId || null,
    salaryScaleName: scale?.name || data.salaryScaleName || null,
    basicSalary:
      data.basicSalary !== undefined && data.basicSalary !== null
        ? toNum(data.basicSalary, 0)
        : scale?.amount !== undefined
          ? toNum(scale.amount, 0)
          : null,
    workShiftId: shift?.id || data.workShiftId || null,
    workShiftName: shift?.name || data.workShiftName || null,
    isPartTime: Boolean(data.isPartTime),
    partTimePercentage: toNum(data.partTimePercentage, 100),
    weeklyWorkingHours: toNum(data.weeklyWorkingHours, 48),
    monthlyWorkingHours: toNum(data.monthlyWorkingHours, 200),
    contractModalityCode: data.contractModalityCode || employee.contractModalityCode || null,
    status: data.status || 'ACTIVE',
  };

  const eventType = data.eventType || 'REGISTRO_HISTORICO';
  const manualChanges = Array.isArray(data.changes) ? [...data.changes] : [];
  if (eventType === 'REGISTRO_HISTORICO' && data.historicalSubtype && String(data.historicalSubtype).trim()) {
    manualChanges.unshift({
      field: 'historicalNature',
      label: 'Naturaleza Histórica',
      prevLabel: '—',
      newLabel: String(data.historicalSubtype).trim(),
    });
  }

  const created = await recordCareerEvent(tenantPrisma, {
    employeeId,
    eventType,
    source: 'MANUAL_HISTORICAL',
    effectiveDate: data.effectiveDate,
    reason:
      data.reason ||
      (eventType === 'CAPACITACION'
        ? 'Capacitación o certificación registrada manualmente'
        : 'Hito histórico registrado manualmente'),
    changes: manualChanges,
    snapshot,
    salaryDecreased: false,
    actor,
  });

  return formatHistoryRow(created);
}

/**
 * Anulación lógica exclusivamente de hitos manuales (MANUAL_HISTORICAL).
 */
export async function voidManualCareerHistoryEntry(tenantPrisma, employeeId, historyId, { voidedReason }, actor = null) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const existing = await tenantPrisma.employeeCareerHistory.findFirst({
    where: { id: historyId, employeeId },
  });

  if (!existing) {
    const err = new Error('Registro de historial laboral no encontrado');
    err.status = 404;
    throw err;
  }

  if (existing.source !== 'MANUAL_HISTORICAL') {
    const err = new Error('Los registros automáticos del sistema son inmutables y no pueden anularse (Arts. 52 y 80 LCT).');
    err.status = 400;
    throw err;
  }

  if (existing.statusRecord === 'VOIDED') {
    const err = new Error('Este registro histórico ya fue anulado.');
    err.status = 400;
    throw err;
  }

  const updated = await tenantPrisma.employeeCareerHistory.update({
    where: { id: historyId },
    data: {
      statusRecord: 'VOIDED',
      voidedReason: voidedReason.trim(),
      voidedAt: new Date(),
      voidedBy: actor?.email || actor?.userId || 'ADMIN',
    },
  });

  return formatHistoryRow(updated);
}
