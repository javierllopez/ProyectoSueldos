import { ensureTenantPersonnelSchema, ensureTenantPortalSchema } from '../../services/tenantProvisioner.service.js';

export const DEFAULT_EXPIRING_DAYS = 30;
export const DOC_STATUS_LABELS = {
  VALID: 'Vigente',
  EXPIRING_SOON: 'Por vencer',
  EXPIRED: 'Vencida',
  MISSING: 'No presentada',
  PENDING_REVIEW: 'En revisión RR.HH.',
};

/**
 * Devuelve la fecha calendario actual en Argentina (America/Argentina/Buenos_Aires) como YYYY-MM-DD.
 */
export function getTodayArIso() {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date()); // YYYY-MM-DD
}

/**
 * Convierte Date o string a fecha calendario YYYY-MM-DD sin corrimiento de zona horaria.
 */
export function formatDateOnlyIso(value) {
  if (!value) return null;
  if (typeof value === 'string') {
    const m = value.trim().match(/^(\d{4}-\d{2}-\d{2})/);
    if (m) return m[1];
  }
  const dt = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(dt.getTime())) return null;
  return dt.toISOString().slice(0, 10);
}

/**
 * Suma `days` días calendario a una fecha YYYY-MM-DD de forma determinística (UTC puro).
 */
export function addDaysToIso(isoDate, days) {
  const [y, m, d] = String(isoDate).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + Number(days || 0)));
  return dt.toISOString().slice(0, 10);
}

/**
 * Diferencia en días calendario (target - from). Negativo si target ya venció.
 */
export function diffDaysIso(fromIso, targetIso) {
  if (!fromIso || !targetIso) return null;
  const [y1, m1, d1] = String(fromIso).split('-').map(Number);
  const [y2, m2, d2] = String(targetIso).split('-').map(Number);
  const ms = Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1);
  return Math.round(ms / 86400000);
}

/**
 * Evalúa el estado operativo real de un documento requerido para un empleado.
 * Regla legal (Art. 75 LCT): un envío en revisión en el Portal NO apaga una alerta vencida o faltante.
 */
export function evaluateDocumentStatus({
  docType,
  record = null,
  isMandatory = true,
  todayAr = getTodayArIso(),
  expiringDays = DEFAULT_EXPIRING_DAYS,
}) {
  const activeRecord = record && !record.deletedAt ? record : null;

  if (!activeRecord) {
    return {
      status: 'MISSING',
      statusLabel: DOC_STATUS_LABELS.MISSING,
      isAlert: Boolean(isMandatory),
      alertType: isMandatory ? 'MISSING_MANDATORY' : null,
      daysUntilExpiration: null,
      expirationDateIso: null,
    };
  }

  const expIso = formatDateOnlyIso(activeRecord.expirationDate);
  if (docType?.hasExpiration && expIso) {
    const daysLeft = diffDaysIso(todayAr, expIso);
    if (daysLeft < 0) {
      return {
        status: 'EXPIRED',
        statusLabel: DOC_STATUS_LABELS.EXPIRED,
        isAlert: true,
        alertType: 'EXPIRED',
        daysUntilExpiration: daysLeft,
        expirationDateIso: expIso,
      };
    }
    const threshold = Math.max(1, Number(expiringDays) || DEFAULT_EXPIRING_DAYS);
    if (daysLeft <= threshold) {
      return {
        status: 'EXPIRING_SOON',
        statusLabel: DOC_STATUS_LABELS.EXPIRING_SOON,
        isAlert: true,
        alertType: 'EXPIRING_SOON',
        daysUntilExpiration: daysLeft,
        expirationDateIso: expIso,
      };
    }
    return {
      status: 'VALID',
      statusLabel: DOC_STATUS_LABELS.VALID,
      isAlert: false,
      alertType: null,
      daysUntilExpiration: daysLeft,
      expirationDateIso: expIso,
    };
  }

  return {
    status: 'VALID',
    statusLabel: DOC_STATUS_LABELS.VALID,
    isAlert: false,
    alertType: null,
    daysUntilExpiration: null,
    expirationDateIso: expIso,
  };
}

/**
 * Resuelve en bloque (ANTI-N+1: 3-4 consultas agrupadas como máximo) las alertas documentales
 * para una lista de empleados. Retorna un Map<employeeId, summary>.
 */
export async function computeEmployeeDocumentAlertMap(
  tenantPrisma,
  employees = [],
  { expiringDays = DEFAULT_EXPIRING_DAYS, includeInactive = false } = {}
) {
  await ensureTenantPersonnelSchema(tenantPrisma);
  const resultMap = new Map();
  if (!Array.isArray(employees) || employees.length === 0) return resultMap;

  const targetEmployees = includeInactive
    ? employees
    : employees.filter((e) => (e.status || 'ACTIVE') === 'ACTIVE');

  for (const emp of employees) {
    resultMap.set(emp.id, {
      expiredCount: 0,
      missingMandatoryCount: 0,
      expiringSoonCount: 0,
      pendingPortalCount: 0,
      status: 'OK', // 'OK' | 'WARNING' | 'CRITICAL'
      alerts: [],
    });
  }
  if (targetEmployees.length === 0) return resultMap;

  const empIds = [...new Set(targetEmployees.map((e) => e.id).filter(Boolean))];
  const jobIds = [...new Set(targetEmployees.map((e) => e.jobPositionId).filter(Boolean))];
  const todayAr = getTodayArIso();

  const [globalTypes, jpReqs, records] = await Promise.all([
    tenantPrisma.requiredDocumentType.findMany({
      where: { deletedAt: null, appliesToAllPositions: true },
    }),
    jobIds.length
      ? tenantPrisma.jobPositionDocumentRequirement.findMany({
          where: {
            jobPositionId: { in: jobIds },
            documentType: { deletedAt: null },
          },
          include: { documentType: true },
        })
      : [],
    empIds.length
      ? tenantPrisma.employeeDocumentRecord.findMany({
          where: { employeeId: { in: empIds }, deletedAt: null },
        })
      : [],
  ]);

  let pendingSubs = [];
  try {
    await ensureTenantPortalSchema(tenantPrisma);
    pendingSubs = await tenantPrisma.portalDocumentSubmission.findMany({
      where: {
        employeeId: { in: empIds },
        documentType: 'JOB_REQUIRED_DOCUMENT',
        requiredDocumentTypeId: { not: null },
        status: { in: ['SUBMITTED', 'IN_REVIEW'] },
      },
      select: { employeeId: true, requiredDocumentTypeId: true },
    });
  } catch (_) {
    pendingSubs = [];
  }

  // Índice de requisitos por jobPositionId
  const reqsByJobId = new Map();
  for (const r of jpReqs) {
    if (!r.documentType) continue;
    if (!reqsByJobId.has(r.jobPositionId)) reqsByJobId.set(r.jobPositionId, []);
    reqsByJobId.get(r.jobPositionId).push({
      docType: r.documentType,
      isMandatory: r.isMandatoryOverride !== null && r.isMandatoryOverride !== undefined
        ? Boolean(r.isMandatoryOverride)
        : Boolean(r.documentType.isMandatory),
    });
  }

  // Índice de registros por employeeId -> Map<documentTypeId, record>
  const recordsByEmp = new Map();
  for (const rec of records) {
    if (!recordsByEmp.has(rec.employeeId)) recordsByEmp.set(rec.employeeId, new Map());
    recordsByEmp.get(rec.employeeId).set(rec.documentTypeId, rec);
  }

  // Índice de pendientes del portal por employeeId -> Set<docTypeId>
  const pendingByEmp = new Map();
  for (const ps of pendingSubs) {
    if (!pendingByEmp.has(ps.employeeId)) pendingByEmp.set(ps.employeeId, new Set());
    pendingByEmp.get(ps.employeeId).add(ps.requiredDocumentTypeId);
  }

  for (const emp of targetEmployees) {
    // Unión deduplicada de globales + específicos del puesto
    const reqMap = new Map();
    for (const gt of globalTypes) {
      reqMap.set(gt.id, { docType: gt, isMandatory: Boolean(gt.isMandatory) });
    }
    if (emp.jobPositionId && reqsByJobId.has(emp.jobPositionId)) {
      for (const jr of reqsByJobId.get(emp.jobPositionId)) {
        reqMap.set(jr.docType.id, jr);
      }
    }

    const empRecords = recordsByEmp.get(emp.id) || new Map();
    const empPending = pendingByEmp.get(emp.id) || new Set();

    let expiredCount = 0;
    let missingMandatoryCount = 0;
    let expiringSoonCount = 0;
    let pendingPortalCount = 0;
    const alerts = [];

    for (const { docType, isMandatory } of reqMap.values()) {
      const rec = empRecords.get(docType.id) || null;
      const hasPending = empPending.has(docType.id);
      if (hasPending) pendingPortalCount++;

      const evalRes = evaluateDocumentStatus({
        docType,
        record: rec,
        isMandatory,
        todayAr,
        expiringDays,
      });

      if (evalRes.status === 'EXPIRED') {
        expiredCount++;
        alerts.push({
          type: 'EXPIRED',
          documentTypeId: docType.id,
          documentName: docType.name,
          expirationDate: evalRes.expirationDateIso,
          pendingReview: hasPending,
        });
      } else if (evalRes.status === 'MISSING' && isMandatory) {
        missingMandatoryCount++;
        alerts.push({
          type: 'MISSING',
          documentTypeId: docType.id,
          documentName: docType.name,
          expirationDate: null,
          pendingReview: hasPending,
        });
      } else if (evalRes.status === 'EXPIRING_SOON') {
        expiringSoonCount++;
        alerts.push({
          type: 'EXPIRING_SOON',
          documentTypeId: docType.id,
          documentName: docType.name,
          expirationDate: evalRes.expirationDateIso,
          daysUntilExpiration: evalRes.daysUntilExpiration,
          pendingReview: hasPending,
        });
      }
    }

    const status =
      expiredCount > 0 || missingMandatoryCount > 0
        ? 'CRITICAL'
        : expiringSoonCount > 0
          ? 'WARNING'
          : 'OK';

    resultMap.set(emp.id, {
      expiredCount,
      missingMandatoryCount,
      expiringSoonCount,
      pendingPortalCount,
      status,
      alerts,
    });
  }

  return resultMap;
}
