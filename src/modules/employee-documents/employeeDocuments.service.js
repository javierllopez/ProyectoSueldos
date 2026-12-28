import crypto from 'crypto';
import PDFDocument from 'pdfkit';
import { canAccessSensitiveHealthData } from '../../utils/roleAccess.js';
import {
  ensureTenantPersonnelSchema,
  ensureTenantPortalSchema,
} from '../../services/tenantProvisioner.service.js';
import {
  openPortalStoredFileStream,
  persistEmployeeDocumentFile,
  removeStoredPortalFile,
} from '../../services/portalStorage.service.js';
import {
  buildRequiredDocumentReminderEmail,
  recordPortalEmailLogsBatch,
  resolvePublicBaseUrl,
  sendMail,
  sendMailBatch,
} from '../../services/mailer.service.js';
import { normalizeUtcNoonDate } from '../../utils/dateFormat.js';
import { recordDocumentCareerEvent } from '../employees/services/employeeCareerHistory.service.js';
import {
  DEFAULT_EXPIRING_DAYS,
  DOC_STATUS_LABELS,
  evaluateDocumentStatus,
  formatDateOnlyIso,
  getTodayArIso,
} from './employeeDocuments.utils.js';

function cleanStr(val) {
  if (val === undefined || val === null) return null;
  const s = String(val).trim();
  return s ? s : null;
}

function fmtDateDisplay(iso) {
  if (!iso) return '—';
  const [y, m, d] = String(iso).split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

async function generateNextDocCode(tenantPrisma) {
  const count = await tenantPrisma.requiredDocumentType.count();
  return `DOC-${String(count + 1).padStart(3, '0')}`;
}

async function isStoredPathUsedByPortal(tenantPrisma, storedPath) {
  if (!storedPath) return false;
  try {
    await ensureTenantPortalSchema(tenantPrisma);
    const hit = await tenantPrisma.portalDocumentFile.findFirst({
      where: { storedPath },
      select: { id: true },
    });
    return Boolean(hit);
  } catch (err) {
    console.warn('No se pudo verificar referencias en Portal (fail-safe: se conserva archivo):', err?.message || err);
    return true;
  }
}

// =========================================================================
// 1. ABM DE TIPOS DE DOCUMENTACIÓN EXIGIBLE
// =========================================================================

export async function listDocumentTypes(tenantPrisma, { search = '', onlyGlobal = false } = {}) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const where = { deletedAt: null };
  if (onlyGlobal) where.appliesToAllPositions = true;
  if (search && search.trim()) {
    const q = search.trim();
    where.OR = [
      { name: { contains: q } },
      { code: { contains: q } },
      { description: { contains: q } },
    ];
  }

  const rows = await tenantPrisma.requiredDocumentType.findMany({
    where,
    include: {
      _count: {
        select: {
          jobPositionRequirements: { where: { jobPosition: { deletedAt: null } } },
          employeeRecords: { where: { deletedAt: null } },
        },
      },
    },
    orderBy: [{ name: 'asc' }],
  });

  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    description: r.description,
    isMandatory: Boolean(r.isMandatory),
    appliesToAllPositions: Boolean(r.appliesToAllPositions),
    requiresIssueDate: Boolean(r.requiresIssueDate),
    hasExpiration: Boolean(r.hasExpiration),
    requiresDigitalCopy: Boolean(r.requiresDigitalCopy),
    isSensitiveHealthData: Boolean(r.isSensitiveHealthData),
    jobPositionsCount: r._count.jobPositionRequirements,
    employeeRecordsCount: r._count.employeeRecords,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  }));
}

export async function createDocumentType(tenantPrisma, data) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const code = cleanStr(data.code) ? cleanStr(data.code).toUpperCase() : await generateNextDocCode(tenantPrisma);
  const appliesGlobal = Boolean(data.appliesToAllPositions);
  const applyExisting = appliesGlobal && Boolean(data.applyToExistingPositions);

  const created = await tenantPrisma.$transaction(async (tx) => {
    const docType = await tx.requiredDocumentType.create({
      data: {
        id: crypto.randomUUID(),
        code,
        name: data.name.trim(),
        description: cleanStr(data.description),
        isMandatory: Boolean(data.isMandatory ?? true),
        appliesToAllPositions: appliesGlobal,
        requiresIssueDate: Boolean(data.requiresIssueDate ?? true),
        hasExpiration: Boolean(data.hasExpiration ?? false),
        requiresDigitalCopy: Boolean(data.requiresDigitalCopy ?? false),
        isSensitiveHealthData: Boolean(data.isSensitiveHealthData ?? false),
      },
    });

    if (applyExisting) {
      const activePositions = await tx.jobPosition.findMany({
        where: { deletedAt: null },
        select: { id: true },
      });
      if (activePositions.length > 0) {
        await tx.jobPositionDocumentRequirement.createMany({
          data: activePositions.map((p) => ({
            id: crypto.randomUUID(),
            jobPositionId: p.id,
            documentTypeId: docType.id,
          })),
          skipDuplicates: true,
        });
      }
    }

    return docType;
  });

  return created;
}

export async function updateDocumentType(tenantPrisma, id, data) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const existing = await tenantPrisma.requiredDocumentType.findFirst({
    where: { id, deletedAt: null },
  });
  if (!existing) {
    const err = new Error('Tipo de documentación no encontrado.');
    err.status = 404;
    throw err;
  }

  const nextGlobal =
    data.appliesToAllPositions !== undefined
      ? Boolean(data.appliesToAllPositions)
      : Boolean(existing.appliesToAllPositions);
  const applyExisting = nextGlobal && Boolean(data.applyToExistingPositions);

  return tenantPrisma.$transaction(async (tx) => {
    const updated = await tx.requiredDocumentType.update({
      where: { id },
      data: {
        ...(data.code !== undefined ? { code: cleanStr(data.code)?.toUpperCase() || null } : {}),
        ...(data.name !== undefined ? { name: data.name.trim() } : {}),
        ...(data.description !== undefined ? { description: cleanStr(data.description) } : {}),
        ...(data.isMandatory !== undefined ? { isMandatory: Boolean(data.isMandatory) } : {}),
        ...(data.appliesToAllPositions !== undefined ? { appliesToAllPositions: Boolean(data.appliesToAllPositions) } : {}),
        ...(data.requiresIssueDate !== undefined ? { requiresIssueDate: Boolean(data.requiresIssueDate) } : {}),
        ...(data.hasExpiration !== undefined ? { hasExpiration: Boolean(data.hasExpiration) } : {}),
        ...(data.requiresDigitalCopy !== undefined ? { requiresDigitalCopy: Boolean(data.requiresDigitalCopy) } : {}),
        ...(data.isSensitiveHealthData !== undefined ? { isSensitiveHealthData: Boolean(data.isSensitiveHealthData) } : {}),
      },
    });

    if (applyExisting) {
      const activePositions = await tx.jobPosition.findMany({
        where: { deletedAt: null },
        select: { id: true },
      });
      if (activePositions.length > 0) {
        await tx.jobPositionDocumentRequirement.createMany({
          data: activePositions.map((p) => ({
            id: crypto.randomUUID(),
            jobPositionId: p.id,
            documentTypeId: id,
          })),
          skipDuplicates: true,
        });
      }
    }

    return updated;
  });
}

export async function deleteDocumentType(tenantPrisma, id) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const existing = await tenantPrisma.requiredDocumentType.findFirst({
    where: { id, deletedAt: null },
    include: {
      _count: {
        select: { employeeRecords: { where: { deletedAt: null } } },
      },
    },
  });
  if (!existing) {
    const err = new Error('Tipo de documentación no encontrado.');
    err.status = 404;
    throw err;
  }
  if (existing._count.employeeRecords > 0) {
    const err = new Error(
      `No es posible eliminar "${existing.name}" porque tiene ${existing._count.employeeRecords} registro(s) activo(s) en legajos de colaboradores.`
    );
    err.status = 400;
    throw err;
  }

  return tenantPrisma.$transaction(async (tx) => {
    await tx.jobPositionDocumentRequirement.deleteMany({
      where: { documentTypeId: id },
    });
    return tx.requiredDocumentType.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  });
}

// =========================================================================
// 2. DOCUMENTACIÓN POR EMPLEADO (LEGAJO PESTAÑA 1 + OPCIÓN 1B + HISTORIAL)
// =========================================================================

export async function listEmployeeDocuments(tenantPrisma, employeeId, { expiringDays = DEFAULT_EXPIRING_DAYS, companyRole = null } = {}) {
  await ensureTenantPersonnelSchema(tenantPrisma);
  const employee = await tenantPrisma.employee.findFirst({
    where: { id: employeeId, deletedAt: null },
    select: {
      id: true,
      fileNumber: true,
      firstName: true,
      lastName: true,
      jobPositionId: true,
      jobPosition: { select: { id: true, name: true } },
    },
  });
  if (!employee) {
    const err = new Error('Empleado no encontrado.');
    err.status = 404;
    throw err;
  }

  const [globalTypes, jpReqs, records] = await Promise.all([
    tenantPrisma.requiredDocumentType.findMany({
      where: { deletedAt: null, appliesToAllPositions: true },
      orderBy: { name: 'asc' },
    }),
    employee.jobPositionId
      ? tenantPrisma.jobPositionDocumentRequirement.findMany({
          where: {
            jobPositionId: employee.jobPositionId,
            documentType: { deletedAt: null },
          },
          include: { documentType: true },
        })
      : [],
    tenantPrisma.employeeDocumentRecord.findMany({
      where: { employeeId, deletedAt: null },
      include: { documentType: true },
    }),
  ]);

  let portalSubs = [];
  try {
    await ensureTenantPortalSchema(tenantPrisma);
    portalSubs = await tenantPrisma.portalDocumentSubmission.findMany({
      where: {
        employeeId,
        documentType: 'JOB_REQUIRED_DOCUMENT',
        requiredDocumentTypeId: { not: null },
      },
      orderBy: { submittedAt: 'desc' },
      select: {
        id: true,
        trackingCode: true,
        requiredDocumentTypeId: true,
        status: true,
        reviewNotes: true,
        submittedAt: true,
        reviewedAt: true,
      },
    });
  } catch (_) {
    portalSubs = [];
  }

  const latestSubByType = new Map();
  const pendingSubByType = new Map();
  for (const s of portalSubs) {
    if (!latestSubByType.has(s.requiredDocumentTypeId)) {
      latestSubByType.set(s.requiredDocumentTypeId, s);
    }
    if (
      ['SUBMITTED', 'IN_REVIEW'].includes(s.status) &&
      !pendingSubByType.has(s.requiredDocumentTypeId)
    ) {
      pendingSubByType.set(s.requiredDocumentTypeId, s);
    }
  }

  const reqMap = new Map();
  for (const gt of globalTypes) {
    reqMap.set(gt.id, { docType: gt, isMandatory: Boolean(gt.isMandatory), sourceScope: 'GLOBAL' });
  }
  for (const jr of jpReqs) {
    if (!jr.documentType) continue;
    reqMap.set(jr.documentType.id, {
      docType: jr.documentType,
      isMandatory:
        jr.isMandatoryOverride !== null && jr.isMandatoryOverride !== undefined
          ? Boolean(jr.isMandatoryOverride)
          : Boolean(jr.documentType.isMandatory),
      sourceScope: reqMap.has(jr.documentType.id) ? 'GLOBAL' : 'POSITION',
    });
  }

  const recordMap = new Map(records.map((r) => [r.documentTypeId, r]));
  const todayAr = getTodayArIso();
  const items = [];

  for (const { docType, isMandatory, sourceScope } of reqMap.values()) {
    const rec = recordMap.get(docType.id) || null;
    const pendingSub = pendingSubByType.get(docType.id) || null;
    const latestSub = latestSubByType.get(docType.id) || null;
    const evalRes = evaluateDocumentStatus({ docType, record: rec, isMandatory, todayAr, expiringDays });

    items.push({
      documentTypeId: docType.id,
      code: docType.code,
      name: docType.name,
      description: docType.description,
      isMandatory,
      appliesToAllPositions: Boolean(docType.appliesToAllPositions),
      requiresIssueDate: Boolean(docType.requiresIssueDate),
      hasExpiration: Boolean(docType.hasExpiration),
      requiresDigitalCopy: Boolean(docType.requiresDigitalCopy),
      isSensitiveHealthData: Boolean(docType.isSensitiveHealthData),
      sourceScope,
      status: evalRes.status,
      statusLabel: evalRes.statusLabel,
      daysUntilExpiration: evalRes.daysUntilExpiration,
      record: rec
        ? {
            id: rec.id,
            issueDate: formatDateOnlyIso(rec.issueDate),
            expirationDate: formatDateOnlyIso(rec.expirationDate),
            documentNumber: rec.documentNumber,
            notes: rec.notes,
            originalFileName: rec.originalFileName,
            hasFile: Boolean(rec.storedPath),
            mimeType: rec.mimeType,
            sizeBytes: rec.sizeBytes,
            fileHashSha256: rec.fileHashSha256,
            sourceSubmissionId: rec.sourceSubmissionId,
            updatedAt: rec.updatedAt,
          }
        : null,
      pendingSubmission: pendingSub,
      latestSubmission: latestSub,
    });
  }

  items.sort((a, b) => {
    const order = { EXPIRED: 0, MISSING: 1, EXPIRING_SOON: 2, VALID: 3 };
    const oa = order[a.status] ?? 9;
    const ob = order[b.status] ?? 9;
    if (oa !== ob) return oa - ob;
    return a.name.localeCompare(b.name, 'es');
  });

  const allowSensitive = canAccessSensitiveHealthData(companyRole);
  const visibleItems = allowSensitive
    ? items
    : items.filter((i) => !i.isSensitiveHealthData);

  const expiredCount = visibleItems.filter((i) => i.status === 'EXPIRED').length;
  const missingMandatoryCount = visibleItems.filter((i) => i.status === 'MISSING' && i.isMandatory).length;
  const expiringSoonCount = visibleItems.filter((i) => i.status === 'EXPIRING_SOON').length;
  const pendingPortalCount = visibleItems.filter((i) => Boolean(i.pendingSubmission)).length;

  return {
    employee: {
      id: employee.id,
      fileNumber: employee.fileNumber,
      fullName: `${employee.lastName}, ${employee.firstName}`,
      jobPositionId: employee.jobPositionId,
      jobPositionName: employee.jobPosition?.name || null,
    },
    summary: {
      totalRequired: visibleItems.length,
      expiredCount,
      missingMandatoryCount,
      expiringSoonCount,
      pendingPortalCount,
      alertCount: expiredCount + missingMandatoryCount + expiringSoonCount,
    },
    items: visibleItems,
  };
}

/**
 * Validación de negocio según los flags del tipo de documento.
 */
export function validateDocumentFieldsByType({ docType, issueDate, expirationDate, hasFile }) {
  if (docType.requiresIssueDate && !issueDate) {
    const err = new Error(`"${docType.name}" requiere registrar la fecha de emisión.`);
    err.status = 400;
    throw err;
  }
  if (docType.hasExpiration && !expirationDate) {
    const err = new Error(`"${docType.name}" requiere registrar la fecha de vencimiento.`);
    err.status = 400;
    throw err;
  }
  if (issueDate && expirationDate && expirationDate < issueDate) {
    const err = new Error('La fecha de vencimiento no puede ser anterior a la fecha de emisión.');
    err.status = 400;
    throw err;
  }
  if (docType.requiresDigitalCopy && !hasFile) {
    const err = new Error(`"${docType.name}" exige adjuntar una versión digital escaneada (PDF, PNG, JPG o WebP).`);
    err.status = 400;
    throw err;
  }
}

export async function upsertEmployeeDocument(tenantPrisma, company, employeeId, payload, file = null, actor = null) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const [employee, docType, existing] = await Promise.all([
    tenantPrisma.employee.findFirst({ where: { id: employeeId, deletedAt: null } }),
    tenantPrisma.requiredDocumentType.findFirst({ where: { id: payload.documentTypeId, deletedAt: null } }),
    tenantPrisma.employeeDocumentRecord.findUnique({
      where: { employeeId_documentTypeId: { employeeId, documentTypeId: payload.documentTypeId } },
    }),
  ]);

  if (!employee) {
    const err = new Error('Empleado no encontrado.');
    err.status = 404;
    throw err;
  }
  if (!docType) {
    const err = new Error('Tipo de documentación no encontrado.');
    err.status = 404;
    throw err;
  }

  const activeExisting = existing && !existing.deletedAt ? existing : null;
  const issueDateStr = cleanStr(payload.issueDate);
  const expirationDateStr = cleanStr(payload.expirationDate);
  const hasFileAfter = Boolean(file || activeExisting?.storedPath);

  validateDocumentFieldsByType({
    docType,
    issueDate: issueDateStr,
    expirationDate: expirationDateStr,
    hasFile: hasFileAfter,
  });

  let persistedFile = null;
  if (file) {
    persistedFile = await persistEmployeeDocumentFile({
      dbName: company?.dbName || company?.id || 'tenant',
      employeeId,
      file,
    });
  }

  const previousStoredPath = activeExisting?.storedPath || null;

  try {
    const saved = await tenantPrisma.$transaction(async (tx) => {
      const dataToWrite = {
        issueDate: issueDateStr ? normalizeUtcNoonDate(issueDateStr) : null,
        expirationDate: expirationDateStr ? normalizeUtcNoonDate(expirationDateStr) : null,
        documentNumber: cleanStr(payload.documentNumber),
        notes: cleanStr(payload.notes),
        uploadedByUserId: actor?.userId || null,
        deletedAt: null,
        ...(persistedFile
          ? {
              originalFileName: persistedFile.originalFileName,
              storedPath: persistedFile.storedPath,
              mimeType: persistedFile.mimeType,
              sizeBytes: persistedFile.sizeBytes,
              fileHashSha256: persistedFile.fileHashSha256,
              sourceSubmissionId: null,
            }
          : {}),
      };

      const record = existing
        ? await tx.employeeDocumentRecord.update({
            where: { id: existing.id },
            data: dataToWrite,
          })
        : await tx.employeeDocumentRecord.create({
            data: {
              id: crypto.randomUUID(),
              employeeId,
              documentTypeId: docType.id,
              ...dataToWrite,
            },
          });

      await recordDocumentCareerEvent(tx, {
        employee,
        docType,
        action: activeExisting ? 'RENOVACION' : 'ALTA',
        previousRecord: activeExisting,
        nextRecord: record,
        source: 'MANUAL_EDIT',
        referenceId: record.id,
        actor,
      });

      return record;
    });

    // Solo borrar archivo físico previo si se reemplazó y NO pertenece a un trámite del Portal
    if (persistedFile && previousStoredPath && previousStoredPath !== persistedFile.storedPath) {
      const usedByPortal = await isStoredPathUsedByPortal(tenantPrisma, previousStoredPath);
      if (!usedByPortal) {
        await removeStoredPortalFile(previousStoredPath);
      }
    }

    return {
      ...saved,
      issueDate: formatDateOnlyIso(saved.issueDate),
      expirationDate: formatDateOnlyIso(saved.expirationDate),
      hasFile: Boolean(saved.storedPath),
    };
  } catch (err) {
    if (persistedFile?.storedPath) {
      await removeStoredPortalFile(persistedFile.storedPath);
    }
    throw err;
  }
}

export async function deleteEmployeeDocument(tenantPrisma, employeeId, docId, actor = null) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const existing = await tenantPrisma.employeeDocumentRecord.findFirst({
    where: { id: docId, employeeId, deletedAt: null },
    include: { employee: true, documentType: true },
  });
  if (!existing) {
    const err = new Error('Registro documental no encontrado.');
    err.status = 404;
    throw err;
  }

  return tenantPrisma.$transaction(async (tx) => {
    const deleted = await tx.employeeDocumentRecord.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });

    await recordDocumentCareerEvent(tx, {
      employee: existing.employee,
      docType: existing.documentType,
      action: 'BAJA',
      previousRecord: existing,
      nextRecord: null,
      source: 'MANUAL_EDIT',
      referenceId: existing.id,
      actor,
    });

    return deleted;
  });
}

export async function downloadEmployeeDocumentFile(tenantPrisma, employeeId, docId, actorRole = null) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const record = await tenantPrisma.employeeDocumentRecord.findFirst({
    where: { id: docId, employeeId, deletedAt: null },
    include: { documentType: true },
  });
  if (!record || !record.storedPath) {
    const err = new Error('Archivo digital no encontrado.');
    err.status = 404;
    throw err;
  }
  if (record.documentType?.isSensitiveHealthData && !canAccessSensitiveHealthData(actorRole)) {
    const err = new Error(
      'Acceso restringido: este documento contiene datos sensibles de salud protegidos por la Ley N° 25.326.'
    );
    err.status = 403;
    throw err;
  }

  const { stream, sizeBytes } = await openPortalStoredFileStream(record.storedPath);
  return {
    stream,
    sizeBytes,
    mimeType: record.mimeType || 'application/octet-stream',
    originalFileName: record.originalFileName || 'documento',
  };
}

// =========================================================================
// 3. INFORME DE CUMPLIMIENTO Y VENCIMIENTOS (PANTALLA, A4, PDF) + NOTIFICACIONES
// =========================================================================

export async function getComplianceReport(
  tenantPrisma,
  {
    documentTypeId = 'ALL',
    statusFilter = 'EXPIRED_OR_MISSING',
    departmentId = 'ALL',
    jobPositionId = 'ALL',
    employeeStatus = 'ACTIVE',
    expiringDays = DEFAULT_EXPIRING_DAYS,
  } = {},
  { companyRole = null } = {}
) {
  await ensureTenantPersonnelSchema(tenantPrisma);
  const allowSensitive = canAccessSensitiveHealthData(companyRole);

  const empWhere = { deletedAt: null };
  if (employeeStatus && employeeStatus !== 'ALL') empWhere.status = employeeStatus;
  if (departmentId && departmentId !== 'ALL') empWhere.departmentId = departmentId;
  if (jobPositionId && jobPositionId !== 'ALL') empWhere.jobPositionId = jobPositionId;

  const [employees, allDocTypes, allJpReqs] = await Promise.all([
    tenantPrisma.employee.findMany({
      where: empWhere,
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      select: {
        id: true,
        fileNumber: true,
        lastName: true,
        firstName: true,
        cuil: true,
        email: true,
        status: true,
        departmentId: true,
        jobPositionId: true,
        department: { select: { id: true, name: true } },
        jobPosition: { select: { id: true, name: true } },
      },
    }),
    tenantPrisma.requiredDocumentType.findMany({
      where: {
        deletedAt: null,
        ...(!allowSensitive ? { isSensitiveHealthData: false } : {}),
        ...(documentTypeId && documentTypeId !== 'ALL' ? { id: documentTypeId } : {}),
      },
      orderBy: { name: 'asc' },
    }),
    tenantPrisma.jobPositionDocumentRequirement.findMany({
      where: {
        documentType: {
          deletedAt: null,
          ...(!allowSensitive ? { isSensitiveHealthData: false } : {}),
          ...(documentTypeId && documentTypeId !== 'ALL' ? { id: documentTypeId } : {}),
        },
      },
      select: { jobPositionId: true, documentTypeId: true, isMandatoryOverride: true },
    }),
  ]);

  const employeeIds = employees.map((e) => e.id);
  const allRecords = employeeIds.length > 0
    ? await tenantPrisma.employeeDocumentRecord.findMany({
        where: {
          deletedAt: null,
          employeeId: { in: employeeIds },
          ...(documentTypeId && documentTypeId !== 'ALL' ? { documentTypeId } : {}),
        },
      })
    : [];

  let pendingSubs = [];
  if (employeeIds.length > 0) {
    try {
      await ensureTenantPortalSchema(tenantPrisma);
      pendingSubs = await tenantPrisma.portalDocumentSubmission.findMany({
        where: {
          employeeId: { in: employeeIds },
          documentType: 'JOB_REQUIRED_DOCUMENT',
          requiredDocumentTypeId: { not: null },
          status: { in: ['SUBMITTED', 'IN_REVIEW'] },
          ...(documentTypeId && documentTypeId !== 'ALL' ? { requiredDocumentTypeId: documentTypeId } : {}),
        },
        select: { employeeId: true, requiredDocumentTypeId: true, trackingCode: true, id: true },
      });
    } catch (_) {
      pendingSubs = [];
    }
  }

  const docTypeMap = new Map(allDocTypes.map((d) => [d.id, d]));
  const globalTypes = allDocTypes.filter((d) => d.appliesToAllPositions);

  const jpMap = new Map();
  for (const r of allJpReqs) {
    if (!jpMap.has(r.jobPositionId)) jpMap.set(r.jobPositionId, []);
    jpMap.get(r.jobPositionId).push(r);
  }

  const recMap = new Map();
  for (const rec of allRecords) {
    recMap.set(`${rec.employeeId}::${rec.documentTypeId}`, rec);
  }

  const pendMap = new Map();
  for (const ps of pendingSubs) {
    pendMap.set(`${ps.employeeId}::${ps.requiredDocumentTypeId}`, ps);
  }

  const todayAr = getTodayArIso();
  const rows = [];
  let totalEvaluated = 0;
  let expiredCount = 0;
  let missingCount = 0;
  let expiringSoonCount = 0;
  let validCount = 0;

  for (const emp of employees) {
    const reqMap = new Map();
    for (const gt of globalTypes) {
      reqMap.set(gt.id, { docType: gt, isMandatory: Boolean(gt.isMandatory) });
    }
    if (emp.jobPositionId && jpMap.has(emp.jobPositionId)) {
      for (const jr of jpMap.get(emp.jobPositionId)) {
        const dt = docTypeMap.get(jr.documentTypeId);
        if (!dt) continue;
        reqMap.set(dt.id, {
          docType: dt,
          isMandatory:
            jr.isMandatoryOverride !== null && jr.isMandatoryOverride !== undefined
              ? Boolean(jr.isMandatoryOverride)
              : Boolean(dt.isMandatory),
        });
      }
    }

    for (const { docType, isMandatory } of reqMap.values()) {
      const rec = recMap.get(`${emp.id}::${docType.id}`) || null;
      const pend = pendMap.get(`${emp.id}::${docType.id}`) || null;
      const evalRes = evaluateDocumentStatus({ docType, record: rec, isMandatory, todayAr, expiringDays });

      totalEvaluated++;
      if (evalRes.status === 'EXPIRED') expiredCount++;
      else if (evalRes.status === 'MISSING') missingCount++;
      else if (evalRes.status === 'EXPIRING_SOON') expiringSoonCount++;
      else validCount++;

      let include = false;
      if (statusFilter === 'ALL') include = true;
      else if (statusFilter === 'EXPIRED_OR_MISSING') {
        include = evalRes.status === 'EXPIRED' || evalRes.status === 'MISSING';
      } else if (statusFilter === 'ACTION_REQUIRED') {
        include = evalRes.status === 'EXPIRED' || evalRes.status === 'MISSING' || evalRes.status === 'EXPIRING_SOON';
      } else {
        include = evalRes.status === statusFilter;
      }

      if (!include) continue;

      rows.push({
        employeeId: emp.id,
        fileNumber: emp.fileNumber,
        fullName: `${emp.lastName}, ${emp.firstName}`,
        cuil: emp.cuil,
        email: emp.email,
        employeeStatus: emp.status,
        departmentName: emp.department?.name || 'Sin sector',
        jobPositionName: emp.jobPosition?.name || 'Sin puesto',
        documentTypeId: docType.id,
        documentCode: docType.code,
        documentName: docType.name,
        isMandatory,
        isSensitiveHealthData: Boolean(docType.isSensitiveHealthData),
        status: evalRes.status,
        statusLabel: evalRes.statusLabel,
        issueDate: rec ? formatDateOnlyIso(rec.issueDate) : null,
        expirationDate: evalRes.expirationDateIso,
        daysUntilExpiration: evalRes.daysUntilExpiration,
        hasFile: Boolean(rec?.storedPath),
        pendingPortalTrackingCode: pend?.trackingCode || null,
      });
    }
  }

  const priorityOrder = { EXPIRED: 0, MISSING: 1, EXPIRING_SOON: 2, VALID: 3 };
  rows.sort((a, b) => {
    const oa = priorityOrder[a.status] ?? 9;
    const ob = priorityOrder[b.status] ?? 9;
    if (oa !== ob) return oa - ob;
    return a.fullName.localeCompare(b.fullName, 'es') || a.documentName.localeCompare(b.documentName, 'es');
  });

  return {
    generatedAtAr: todayAr,
    filters: { documentTypeId, statusFilter, departmentId, jobPositionId, employeeStatus, expiringDays },
    summary: {
      totalEvaluated,
      matchedCount: rows.length,
      expiredCount,
      missingCount,
      expiringSoonCount,
      validCount,
      uniqueAffectedEmployees: new Set(rows.map((r) => r.employeeId)).size,
    },
    rows,
  };
}

export async function generateComplianceReportPdf(tenantPrisma, company, filters = {}, { companyRole = null } = {}) {
  const report = await getComplianceReport(tenantPrisma, filters, { companyRole });

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margin: 34,
      bufferPages: true,
      info: {
        Title: 'Informe de Documentación Requerida por Puesto',
        Creator: 'Nómina Activa',
      },
    });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageW = doc.page.width - doc.page.margins.left - doc.page.margins.right;

    // Encabezado corporativo
    doc.fontSize(14).font('Helvetica-Bold').fillColor('#0F1E36')
      .text(company?.name || 'Empresa', { continued: false });
    doc.fontSize(11).font('Helvetica-Bold').fillColor('#065F46')
      .text('Informe de Documentación Requerida y Vencimientos');
    doc.fontSize(8.5).font('Helvetica').fillColor('#475569')
      .text(
        `Fecha de emisión: ${fmtDateDisplay(report.generatedAtAr)}  |  Umbral "Por vencer": ${report.filters.expiringDays} días  |  Registros listados: ${report.rows.length}  |  Vencidos: ${report.summary.expiredCount}  |  No presentados: ${report.summary.missingCount}  |  Por vencer: ${report.summary.expiringSoonCount}`
      );
    doc.moveDown(0.7);

    // Columnas
    const cols = [
      { key: 'fileNumber', label: 'Leg.', w: 50 },
      { key: 'fullName', label: 'Colaborador', w: 155 },
      { key: 'jobPositionName', label: 'Puesto / Sector', w: 145 },
      { key: 'documentName', label: 'Documentación', w: 165 },
      { key: 'isMandatory', label: 'Oblig.', w: 40 },
      { key: 'issueDate', label: 'Emisión', w: 62 },
      { key: 'expirationDate', label: 'Vencimiento', w: 65 },
      { key: 'statusLabel', label: 'Estado', w: pageW - (50 + 155 + 145 + 165 + 40 + 62 + 65) },
    ];

    const drawHeader = (yPos) => {
      doc.rect(doc.page.margins.left, yPos, pageW, 20).fill('#0F1E36');
      let x = doc.page.margins.left + 4;
      doc.font('Helvetica-Bold').fontSize(8).fillColor('#FFFFFF');
      for (const c of cols) {
        doc.text(c.label, x, yPos + 6, { width: c.w - 6, ellipsis: true, lineBreak: false });
        x += c.w;
      }
      return yPos + 20;
    };

    let y = drawHeader(doc.y);
    doc.font('Helvetica').fontSize(7.5);
    const maxRowY = doc.page.height - doc.page.margins.bottom - 26;

    if (report.rows.length === 0) {
      doc.fillColor('#475569').text('No se encontraron registros con los filtros seleccionados.', doc.page.margins.left + 8, y + 12);
    } else {
      for (let i = 0; i < report.rows.length; i++) {
        if (y + 18 > maxRowY) {
          doc.addPage();
          y = drawHeader(doc.page.margins.top);
          doc.font('Helvetica').fontSize(7.5);
        }
        const row = report.rows[i];
        if (i % 2 === 1) {
          doc.rect(doc.page.margins.left, y, pageW, 18).fill('#F8FAFC');
        }
        const statusColor =
          row.status === 'EXPIRED'
            ? '#B91C1C'
            : row.status === 'MISSING'
              ? '#B45309'
              : row.status === 'EXPIRING_SOON'
                ? '#0369A1'
                : '#047857';

        let x = doc.page.margins.left + 4;
        doc.fillColor('#1E293B');
        doc.text(String(row.fileNumber || '-'), x, y + 5, { width: cols[0].w - 6, ellipsis: true, lineBreak: false });
        x += cols[0].w;
        doc.text(row.fullName, x, y + 5, { width: cols[1].w - 6, ellipsis: true, lineBreak: false });
        x += cols[1].w;
        doc.text(`${row.jobPositionName} / ${row.departmentName}`, x, y + 5, { width: cols[2].w - 6, ellipsis: true, lineBreak: false });
        x += cols[2].w;
        doc.text(row.documentName, x, y + 5, { width: cols[3].w - 6, ellipsis: true, lineBreak: false });
        x += cols[3].w;
        doc.text(row.isMandatory ? 'Sí' : 'No', x, y + 5, { width: cols[4].w - 6, ellipsis: true, lineBreak: false });
        x += cols[4].w;
        doc.text(fmtDateDisplay(row.issueDate), x, y + 5, { width: cols[5].w - 6, ellipsis: true, lineBreak: false });
        x += cols[5].w;
        doc.text(fmtDateDisplay(row.expirationDate), x, y + 5, { width: cols[6].w - 6, ellipsis: true, lineBreak: false });
        x += cols[6].w;
        doc.fillColor(statusColor).font('Helvetica-Bold')
          .text(
            row.pendingPortalTrackingCode ? `${row.statusLabel} (Portal)` : row.statusLabel,
            x,
            y + 5,
            { width: cols[7].w - 6, ellipsis: true, lineBreak: false }
          );
        doc.font('Helvetica');

        y += 18;
      }
    }

    // Pie legal y paginación sin desborde (evita páginas vacías al final)
    const range = doc.bufferedPageRange();
    const footerY = doc.page.height - 22;
    for (let p = range.start; p < range.start + range.count; p++) {
      doc.switchToPage(p);
      const savedBottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      doc.font('Helvetica').fontSize(7).fillColor('#64748B').text(
        'Uso interno de RR.HH. — Los vencimientos requieren intimación previa fehaciente (Art. 63 LCT). No incluye datos clínicos ni diagnósticos (Ley N° 25.326).',
        doc.page.margins.left,
        footerY,
        { width: pageW - 90, align: 'left', lineBreak: false }
      );
      doc.text(
        `Página ${p - range.start + 1} de ${range.count}`,
        doc.page.margins.left + pageW - 85,
        footerY,
        { width: 85, align: 'right', lineBreak: false }
      );
      doc.page.margins.bottom = savedBottom;
    }

    doc.end();
  });
}

export async function notifyEmployeesForDocuments(
  tenantPrisma,
  company,
  { employeeIds = [], documentTypeId = 'ALL', expiringDays = DEFAULT_EXPIRING_DAYS, force = false } = {},
  actor = null,
  req = null
) {
  await ensureTenantPersonnelSchema(tenantPrisma);
  await ensureTenantPortalSchema(tenantPrisma);

  const uniqueEmpIds = [...new Set(employeeIds.filter(Boolean))];
  const report = await getComplianceReport(tenantPrisma, {
    documentTypeId,
    statusFilter: 'ACTION_REQUIRED',
    employeeStatus: 'ACTIVE',
    expiringDays,
  });

  // Agrupar alertas por empleado seleccionado
  const countsByEmp = new Map();
  for (const row of report.rows) {
    if (!uniqueEmpIds.includes(row.employeeId)) continue;
    if (!countsByEmp.has(row.employeeId)) {
      countsByEmp.set(row.employeeId, { expiredCount: 0, missingCount: 0, expiringCount: 0 });
    }
    const bucket = countsByEmp.get(row.employeeId);
    if (row.status === 'EXPIRED') bucket.expiredCount++;
    else if (row.status === 'MISSING') bucket.missingCount++;
    else if (row.status === 'EXPIRING_SOON') bucket.expiringCount++;
  }

  const cutoff24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [employees, recentLogs, portalCfg] = await Promise.all([
    tenantPrisma.employee.findMany({
      where: { id: { in: uniqueEmpIds }, deletedAt: null },
      select: { id: true, fileNumber: true, firstName: true, lastName: true, email: true, status: true },
    }),
    force
      ? []
      : tenantPrisma.portalEmailLog.findMany({
          where: {
            employeeId: { in: uniqueEmpIds },
            template: 'REQUIRED_DOC_REMINDER',
            sentAt: { gte: cutoff24h },
          },
          select: { employeeId: true },
        }),
    tenantPrisma.portalConfig.findFirst(),
  ]);

  const recentlyNotified = new Set(recentLogs.map((l) => l.employeeId));
  const portalUrl = `${resolvePublicBaseUrl(req)}/portal.html?c=${encodeURIComponent(company.id)}`;

  let notifiedCount = 0;
  let skippedCount = 0;
  const skipped = [];
  const toNotify = [];

  for (const emp of employees) {
    const counts = countsByEmp.get(emp.id);
    if (!counts) {
      skippedCount++;
      skipped.push({ employeeId: emp.id, name: `${emp.lastName}, ${emp.firstName}`, reason: 'Sin documentación pendiente o vencida' });
      continue;
    }
    if (emp.status !== 'ACTIVE') {
      skippedCount++;
      skipped.push({ employeeId: emp.id, name: `${emp.lastName}, ${emp.firstName}`, reason: 'Colaborador no activo' });
      continue;
    }
    if (recentlyNotified.has(emp.id)) {
      skippedCount++;
      skipped.push({ employeeId: emp.id, name: `${emp.lastName}, ${emp.firstName}`, reason: 'Ya fue notificado en las últimas 24 hs' });
      continue;
    }
    toNotify.push({ emp, counts });
  }

  const emailLogs = [];
  const emailTasks = [];

  for (const { emp, counts } of toNotify) {
    const parts = [];
    if (counts.expiredCount > 0) parts.push(`${counts.expiredCount} vencido(s)`);
    if (counts.missingCount > 0) parts.push(`${counts.missingCount} obligatorio(s) pendiente(s)`);
    if (counts.expiringCount > 0) parts.push(`${counts.expiringCount} próximo(s) a vencer`);
    const summaryText = parts.join(', ');

    // 1. Crear notificación interna en el Portal (Ley 25.326: sin detalles clínicos)
    const notifId = crypto.randomUUID();
    await tenantPrisma.portalNotification.create({
      data: {
        id: notifId,
        title: 'Documentación requerida pendiente de regularización',
        body: `Se registra en tu legajo: ${summaryText}. Ingresá a la pestaña Documentación para consultar el detalle y presentar los archivos correspondientes.`,
        contentMode: 'PLAIN_TEXT',
        category: 'PERSONAL',
        priority: counts.expiredCount > 0 || counts.missingCount > 0 ? 'IMPORTANT' : 'INFO',
        targetScope: 'INDIVIDUAL',
        targetRefIds: [emp.id],
        requiresAcknowledgement: false,
        createdByUserId: actor?.userId || null,
        createdByName: actor?.fullName || actor?.email || 'RR.HH.',
        recipients: {
          create: {
            id: crypto.randomUUID(),
            employeeId: emp.id,
          },
        },
      },
    });

    // 2. Preparar envío de correo neutro concurrente (pool SMTP)
    if (emp.email && emp.email.includes('@')) {
      emailTasks.push(async () => {
        const mail = buildRequiredDocumentReminderEmail({
          companyName: company.name,
          employeeName: `${emp.firstName} ${emp.lastName}`,
          ...counts,
          portalUrl,
        });
        const res = await sendMail({
          to: emp.email,
          subject: mail.subject,
          html: mail.html,
          text: mail.text,
          replyTo: portalCfg?.replyToEmail || null,
        });
        emailLogs.push({
          employeeId: emp.id,
          recipientEmail: emp.email,
          template: 'REQUIRED_DOC_REMINDER',
          subject: mail.subject,
          status: res.status,
          errorMessage: res.errorMessage,
        });
        return res;
      });
    } else {
      emailLogs.push({
        employeeId: emp.id,
        recipientEmail: 'sin-email@portal.local',
        template: 'REQUIRED_DOC_REMINDER',
        subject: 'Notificación interna en Portal (sin email)',
        status: 'SKIPPED',
        errorMessage: 'Sin correo electrónico registrado en legajo; notificado solo en el Portal.',
      });
    }

    notifiedCount++;
  }

  if (emailTasks.length > 0) {
    await sendMailBatch(emailTasks, { concurrency: 5 });
  }
  await recordPortalEmailLogsBatch(tenantPrisma, emailLogs);

  return {
    notifiedCount,
    skippedCount,
    skipped,
  };
}
