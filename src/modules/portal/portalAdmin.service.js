import crypto from 'crypto';
import prismaMaster from '../../config/prisma.js';
import {
  canAccessSensitiveHealthData,
  PORTAL_SENSITIVE_EXCLUSION_WHERE,
} from '../../utils/roleAccess.js';
import { ensureTenantPortalSchema, DEFAULT_LEGAL_NOTICE_TEXT } from '../../services/provisioner/portal.ensurer.js';
import {
  issuePortalOnboardingInvite,
  issuePortalPasswordReset,
  invalidatePublicBrandingCache,
} from './portalAuth.service.js';
import {
  buildNotificationEmail,
  buildPayslipPublishedEmail,
  buildDocumentReviewedEmail,
  recordPortalEmailLog,
  recordPortalEmailLogsBatch,
  resolvePublicBaseUrl,
  sendMail,
  sendMailBatch,
} from '../../services/mailer.service.js';
import {
  openPortalStoredFileStream,
  readPortalStoredFile,
  removeStoredPortalFile,
  validateAndPersistBrandingLogo,
  validateAndPersistNotificationImage,
} from '../../services/portalStorage.service.js';
import {
  DEFAULT_PORTAL_BRANDING,
  formatBrandingResponse,
  normalizePortalBranding,
} from './portalBranding.utils.js';
import { generateDocumentReceiptPdf, generatePortalPayslipPdf } from './portalPdf.service.js';
import { sortOfficialPayslipItems } from './portalPayslipOrder.utils.js';
import { normalizeUtcNoonDate } from '../../utils/dateFormat.js';
import { recordDocumentCareerEvent } from '../employees/services/employeeCareerHistory.service.js';
import { validateDocumentFieldsByType } from '../employee-documents/employeeDocuments.service.js';
import { formatDateOnlyIso } from '../employee-documents/employeeDocuments.utils.js';
import {
  extractMediaIdsFromHtml,
  htmlToPlainTextSummary,
  sanitizeNotificationHtml,
} from './portalNotificationSanitizer.js';

const PERIOD_TYPE_LABELS = {
  MONTHLY: 'Mensual',
  QUINCE_1: '1ra Quincena',
  QUINCE_2: '2da Quincena',
  SAC_1: '1er SAC',
  SAC_2: '2do SAC',
  VACATIONS: 'Vacaciones',
  FINAL: 'Liquidación Final',
  RETROACTIVE: 'Retroactivo',
};

const DOC_STATUS_LABELS = {
  SUBMITTED: 'Recibido',
  IN_REVIEW: 'En revisión',
  APPROVED: 'Aprobado',
  OBSERVED: 'Observado',
  REJECTED: 'Rechazado',
};

function formatPeriodLabel(period) {
  const typeLabel = PERIOD_TYPE_LABELS[period.periodType] || period.periodType;
  const monthStr = String(period.month).padStart(2, '0');
  const suffix = period.settlementName ? ` — ${period.settlementName}` : '';
  return `${monthStr}/${period.year} ${typeLabel}${suffix}`;
}

export async function getPortalConfig(tenantPrisma) {
  await ensureTenantPortalSchema(tenantPrisma);
  let cfg = await tenantPrisma.portalConfig.findFirst();
  if (!cfg) {
    cfg = await tenantPrisma.portalConfig.create({
      data: {
        id: crypto.randomUUID(),
        autoInviteOnHire: true,
        autoPublishOnClose: false,
        postTerminationDays: 90,
        legalNoticeText: DEFAULT_LEGAL_NOTICE_TEXT,
      },
    });
  }
  return {
    ...cfg,
    branding: normalizePortalBranding(cfg.brandingJson),
    hasLogo: Boolean(cfg.logoStoredPath),
  };
}

export async function updatePortalConfig(tenantPrisma, data, actor = null) {
  const cfg = await getPortalConfig(tenantPrisma);
  const updateData = {
    updatedByUserId: actor?.userId || null,
  };
  if (data.autoInviteOnHire !== undefined) updateData.autoInviteOnHire = Boolean(data.autoInviteOnHire);
  if (data.autoPublishOnClose !== undefined) updateData.autoPublishOnClose = Boolean(data.autoPublishOnClose);
  if (data.postTerminationDays !== undefined) updateData.postTerminationDays = Number(data.postTerminationDays);
  if (data.legalNoticeText !== undefined) updateData.legalNoticeText = data.legalNoticeText || DEFAULT_LEGAL_NOTICE_TEXT;
  if (data.replyToEmail !== undefined) updateData.replyToEmail = data.replyToEmail || null;
  if (data.portalWelcomeNote !== undefined) updateData.portalWelcomeNote = data.portalWelcomeNote || null;

  return tenantPrisma.portalConfig.update({
    where: { id: cfg.id },
    data: updateData,
  });
}

export async function getPortalDashboard(tenantPrisma, company, { companyRole = null } = {}) {
  await ensureTenantPortalSchema(tenantPrisma);
  const allowSensitive = canAccessSensitiveHealthData(companyRole);
  const docSensitiveWhere = !allowSensitive ? PORTAL_SENSITIVE_EXCLUSION_WHERE : {};

  const [
    portalAccountsGrouped,
    totalActiveEmployees,
    pubGrouped,
    pendingDocsCount,
    recentDocs,
    recentEmailLogs,
    notifPendingAckCount,
  ] = await Promise.all([
    prismaMaster.employeePortalAccount.groupBy({
      by: ['status'],
      where: { companyId: company.id },
      _count: { _all: true },
    }),
    tenantPrisma.employee.count({ where: { status: 'ACTIVE', deletedAt: null } }),
    tenantPrisma.portalPayslipPublication.groupBy({
      by: ['status'],
      _count: { _all: true },
    }),
    tenantPrisma.portalDocumentSubmission.count({
      where: {
        status: { in: ['SUBMITTED', 'IN_REVIEW'] },
        ...docSensitiveWhere,
      },
    }),
    tenantPrisma.portalDocumentSubmission.findMany({
      where: docSensitiveWhere,
      take: 5,
      orderBy: { submittedAt: 'desc' },
      include: {
        employee: { select: { firstName: true, lastName: true, fileNumber: true } },
      },
    }),
    tenantPrisma.portalEmailLog.findMany({
      take: 6,
      orderBy: { sentAt: 'desc' },
    }),
    tenantPrisma.portalNotificationRecipient.count({
      where: {
        acknowledgedAt: null,
        notification: { requiresAcknowledgement: true, deletedAt: null },
      },
    }),
  ]);

  const accCounts = { PENDING_INVITE: 0, ACTIVE: 0, SUSPENDED: 0, REVOKED: 0 };
  for (const row of portalAccountsGrouped) accCounts[row.status] = row._count._all;

  const pubCounts = { PUBLISHED: 0, VIEWED: 0, SIGNED_CONFORM: 0, SIGNED_DISCONFORM: 0 };
  for (const row of pubGrouped) pubCounts[row.status] = row._count._all;
  const totalPublished = Object.values(pubCounts).reduce((a, b) => a + b, 0);
  const totalSigned = pubCounts.SIGNED_CONFORM + pubCounts.SIGNED_DISCONFORM;

  return {
    totalActiveEmployees,
    accounts: accCounts,
    payslips: {
      ...pubCounts,
      totalPublished,
      totalSigned,
      signRate: totalPublished > 0 ? Math.round((totalSigned / totalPublished) * 100) : 0,
    },
    pendingDocumentsCount: pendingDocsCount,
    pendingAcknowledgementsCount: notifPendingAckCount,
    recentDocuments: recentDocs,
    recentEmailLogs,
  };
}

export async function listPortalAccounts(tenantPrisma, company, { page = 1, limit = 20, search = '', status = '', departmentId = '' } = {}) {
  await ensureTenantPortalSchema(tenantPrisma);

  const empWhere = { deletedAt: null };
  if (departmentId) empWhere.departmentId = departmentId;
  if (search && search.trim()) {
    const q = search.trim();
    empWhere.OR = [
      { firstName: { contains: q } },
      { lastName: { contains: q } },
      { fileNumber: { contains: q } },
      { cuil: { contains: q.replace(/\D/g, '') || q } },
      { email: { contains: q } },
    ];
  }

  const safeLimit = Math.max(1, Math.min(Number(limit) || 20, 100));
  const safePage = Math.max(1, Number(page) || 1);
  const skip = (safePage - 1) * safeLimit;
  const normalizedStatus = status && String(status).trim().toUpperCase() !== 'ALL'
    ? String(status).trim().toUpperCase()
    : '';
  const empSelect = {
    id: true,
    fileNumber: true,
    firstName: true,
    lastName: true,
    cuil: true,
    email: true,
    status: true,
    department: { select: { id: true, name: true } },
  };

  let employees = [];
  let total = 0;
  let accMap = new Map();

  if (normalizedStatus === 'NOT_INVITED') {
    const invitedAccounts = await prismaMaster.employeePortalAccount.findMany({
      where: { companyId: company.id },
      select: { employeeId: true },
    });
    const invitedIds = invitedAccounts.map((a) => a.employeeId);
    if (invitedIds.length > 0) {
      empWhere.id = { notIn: invitedIds };
    }
    [total, employees] = await Promise.all([
      tenantPrisma.employee.count({ where: empWhere }),
      tenantPrisma.employee.findMany({
        where: empWhere,
        skip,
        take: safeLimit,
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
        select: empSelect,
      }),
    ]);
  } else if (normalizedStatus) {
    const matchingAccounts = await prismaMaster.employeePortalAccount.findMany({
      where: { companyId: company.id, status: normalizedStatus },
    });
    if (matchingAccounts.length === 0) {
      return {
        data: [],
        meta: { total: 0, page: safePage, limit: safeLimit, totalPages: 1 },
      };
    }
    accMap = new Map(matchingAccounts.map((a) => [a.employeeId, a]));
    empWhere.id = { in: matchingAccounts.map((a) => a.employeeId) };
    [total, employees] = await Promise.all([
      tenantPrisma.employee.count({ where: empWhere }),
      tenantPrisma.employee.findMany({
        where: empWhere,
        skip,
        take: safeLimit,
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
        select: empSelect,
      }),
    ]);
  } else {
    [total, employees] = await Promise.all([
      tenantPrisma.employee.count({ where: empWhere }),
      tenantPrisma.employee.findMany({
        where: empWhere,
        skip,
        take: safeLimit,
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
        select: empSelect,
      }),
    ]);
    const pageEmpIds = employees.map((e) => e.id);
    if (pageEmpIds.length > 0) {
      const pageAccounts = await prismaMaster.employeePortalAccount.findMany({
        where: { companyId: company.id, employeeId: { in: pageEmpIds } },
      });
      accMap = new Map(pageAccounts.map((a) => [a.employeeId, a]));
    }
  }

  const rows = employees.map((emp) => {
    const acc = accMap.get(emp.id) || null;
    return {
      employeeId: emp.id,
      fileNumber: emp.fileNumber,
      firstName: emp.firstName,
      lastName: emp.lastName,
      fullName: `${emp.lastName}, ${emp.firstName}`,
      cuil: emp.cuil,
      email: emp.email,
      employeeStatus: emp.status,
      departmentName: emp.department?.name || '—',
      portalStatus: acc ? acc.status : 'NOT_INVITED',
      portalAccountId: acc?.id || null,
      invitedAt: acc?.invitedAt || null,
      activatedAt: acc?.activatedAt || null,
      lastLoginAt: acc?.lastLoginAt || null,
      postTerminationAccessUntil: acc?.postTerminationAccessUntil || null,
    };
  });

  return {
    data: rows,
    meta: { total, page: safePage, limit: safeLimit, totalPages: Math.max(1, Math.ceil(total / safeLimit)) },
  };
}

export async function inviteEmployeeToPortal(tenantPrisma, company, employeeId, actor, req = null) {
  await ensureTenantPortalSchema(tenantPrisma);
  const employee = await tenantPrisma.employee.findFirst({
    where: { id: employeeId, deletedAt: null },
  });
  if (!employee) {
    const err = new Error('Empleado no encontrado.');
    err.status = 404;
    throw err;
  }
  if (!employee.email || !employee.email.includes('@')) {
    const err = new Error('El colaborador no tiene un correo electrónico válido cargado en su legajo.');
    err.status = 400;
    throw err;
  }

  const cfg = await getPortalConfig(tenantPrisma);
  return issuePortalOnboardingInvite({
    tenantPrisma,
    accountId: company.accountId,
    companyId: company.id,
    companyName: company.name,
    employee,
    actorUserId: actor?.userId || null,
    req,
    welcomeNote: cfg.portalWelcomeNote || '',
    replyTo: cfg.replyToEmail || null,
  });
}

export async function bulkInviteEmployees(tenantPrisma, company, actor, req = null) {
  await ensureTenantPortalSchema(tenantPrisma);
  const [employees, existingAccounts, cfg] = await Promise.all([
    tenantPrisma.employee.findMany({
      where: { status: 'ACTIVE', deletedAt: null, email: { not: null } },
      select: { id: true, firstName: true, lastName: true, cuil: true, email: true },
    }),
    prismaMaster.employeePortalAccount.findMany({
      where: { companyId: company.id },
      select: { employeeId: true, status: true },
    }),
    getPortalConfig(tenantPrisma),
  ]);

  const activeSet = new Set(existingAccounts.filter((a) => a.status === 'ACTIVE').map((a) => a.employeeId));
  let invited = 0;
  let skipped = 0;
  let failed = 0;

  const eligible = [];
  for (const emp of employees) {
    if (!emp.email || !emp.email.includes('@') || activeSet.has(emp.id)) {
      skipped += 1;
      continue;
    }
    eligible.push(emp);
  }

  const results = await sendMailBatch(
    eligible.map((emp) => () =>
      issuePortalOnboardingInvite({
        tenantPrisma,
        accountId: company.accountId,
        companyId: company.id,
        companyName: company.name,
        employee: emp,
        actorUserId: actor?.userId || null,
        req,
        welcomeNote: cfg.portalWelcomeNote || '',
        replyTo: cfg.replyToEmail || null,
      })
    ),
    { concurrency: 5 }
  );

  for (const res of results) {
    if (res?.skipped) skipped += 1;
    else if (!res || res.emailStatus === 'FAILED' || res.status === 'FAILED') failed += 1;
    else invited += 1;
  }

  return { invited, skipped, failed };
}

export async function updatePortalAccountStatus(company, employeeId, status) {
  const acc = await prismaMaster.employeePortalAccount.findUnique({
    where: { companyId_employeeId: { companyId: company.id, employeeId } },
  });
  if (!acc) {
    const err = new Error('El colaborador aún no posee una cuenta en el Portal del Personal.');
    err.status = 404;
    throw err;
  }

  const updated = await prismaMaster.$transaction(async (tx) => {
    const upd = await tx.employeePortalAccount.update({
      where: { id: acc.id },
      data: {
        status,
        ...(status === 'ACTIVE' ? { failedLoginAttempts: 0, lockedUntil: null } : {}),
        ...(status === 'SUSPENDED' || status === 'REVOKED' ? { tokenVersion: { increment: 1 } } : {}),
      },
    });
    if (status === 'SUSPENDED' || status === 'REVOKED') {
      const now = new Date();
      await tx.employeePortalRefreshToken.updateMany({
        where: { portalAccountId: acc.id, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.employeePortalToken.updateMany({
        where: { portalAccountId: acc.id, usedAt: null },
        data: { usedAt: now },
      });
    }
    return upd;
  });

  return updated;
}

export async function sendAdminPasswordReset(tenantPrisma, company, employeeId, actor, req = null) {
  await ensureTenantPortalSchema(tenantPrisma);
  const acc = await prismaMaster.employeePortalAccount.findUnique({
    where: { companyId_employeeId: { companyId: company.id, employeeId } },
  });
  if (!acc || acc.status !== 'ACTIVE') {
    const err = new Error('El colaborador no tiene una cuenta activa en el Portal.');
    err.status = 400;
    throw err;
  }
  const [emp, cfg] = await Promise.all([
    tenantPrisma.employee.findFirst({ where: { id: employeeId, deletedAt: null }, select: { firstName: true, lastName: true } }),
    getPortalConfig(tenantPrisma),
  ]);
  return issuePortalPasswordReset({
    portalAccount: acc,
    companyName: company.name,
    employeeName: emp ? `${emp.firstName} ${emp.lastName}` : acc.email,
    tenantPrisma,
    req,
    actorUserId: actor?.userId || null,
    replyTo: cfg.replyToEmail || null,
  });
}

function buildPayslipSnapshot({ companyProfile, period, slip, legalNotice }) {
  const emp = slip.employee;
  const fullAddress = [
    companyProfile?.address,
    companyProfile?.city,
    companyProfile?.province,
  ]
    .filter(Boolean)
    .join(', ');

  return {
    version: '1.1',
    legalNotice,
    employer: {
      legalName: companyProfile?.legalName || 'EMPLEADOR',
      cuit: companyProfile?.cuit || '',
      taxCondition: companyProfile?.taxCondition || 'Resp. Inscripto',
      artName: companyProfile?.artName || 'Prevención ART',
      city: companyProfile?.city || null,
      address: fullAddress || null,
      activityDescription: companyProfile?.activityDescription || null,
    },
    employee: {
      id: emp.id,
      fileNumber: emp.fileNumber,
      fullName: `${emp.lastName}, ${emp.firstName}`,
      firstName: emp.firstName,
      lastName: emp.lastName,
      cuil: emp.cuil,
      hireDate: emp.hireDate,
      department: emp.department?.name || null,
      jobPosition: emp.jobPosition?.name || null,
      category: emp.categoryCode || null,
      basicSalary: Number(emp.basicSalary || 0),
    },
    period: {
      id: period.id,
      year: period.year,
      month: period.month,
      periodType: period.periodType,
      settlementNumber: period.settlementNumber,
      settlementName: period.settlementName,
      label: formatPeriodLabel(period),
      paymentDate: slip.paymentDate || period.paymentDate,
      paymentPlace: period.paymentPlace || companyProfile?.city || null,
      depositDate: period.depositDate,
      depositBank: period.depositBank,
    },
    totals: {
      grossSalary: Number(slip.grossSalary || 0),
      remunerativeSalary: Number(slip.remunerativeSalary || 0),
      nonRemunerative: Number(slip.nonRemunerative || 0),
      totalDeductions: Number(slip.totalDeductions || 0),
      netSalary: Number(slip.netSalary || 0),
      netSalaryWords: slip.netSalaryWords || null,
      paymentMethod: slip.paymentMethod || 'CBU',
      bankName: slip.bankName || null,
      cbu: slip.cbu || null,
      workedDays: slip.workedDays,
      workedHours: slip.workedHours !== null ? Number(slip.workedHours) : null,
    },
    employerContributions: {
      sipaContrib: Number(slip.sipaContrib || 0),
      inssjypContrib: Number(slip.inssjypContrib || 0),
      osContrib: Number(slip.osContrib || 0),
      fneContrib: Number(slip.fneContrib || 0),
      aaffContrib: Number(slip.aaffContrib || 0),
      artContrib: Number(slip.artContrib || 0),
      scvoContrib: Number(slip.scvoContrib || 0),
      unionContrib: Number(slip.unionContrib || 0),
      totalEmployerContrib: Number(slip.totalEmployerContrib || 0),
      totalLaborCost: Number(slip.totalLaborCost || 0),
    },
    costDistribution: {
      pctNetSalary: Number(slip.pctNetSalary || 0),
      pctEmployeeDeductions: Number(slip.pctEmployeeDeductions || 0),
      pctSocialSecurityContrib: Number(slip.pctSocialSecurityContrib || 0),
      pctHealthContrib: Number(slip.pctHealthContrib || 0),
      pctArtAndInsurance: Number(slip.pctArtAndInsurance || 0),
    },
    items: sortOfficialPayslipItems(slip.items || []).map((it) => ({
      conceptCode: it.conceptCode,
      conceptName: it.conceptName,
      type: it.type,
      units: it.units !== null ? Number(it.units) : null,
      unitLabel: it.unitLabel,
      rate: it.rate !== null ? Number(it.rate) : null,
      baseAmount: it.baseAmount !== null ? Number(it.baseAmount) : null,
      amount: Number(it.amount || 0),
      arcaConceptCode: it.arcaConceptCode,
      adjustmentPeriod: it.adjustmentPeriod,
    })),
  };
}

export async function publishPayslipsForPeriod(tenantPrisma, company, { payrollPeriodId, paySlipIds = null, notifyByEmail = true }, actor = null, req = null) {
  await ensureTenantPortalSchema(tenantPrisma);

  const period = await tenantPrisma.payrollPeriod.findUnique({ where: { id: payrollPeriodId } });
  if (!period) {
    const err = new Error('Liquidación no encontrada.');
    err.status = 404;
    throw err;
  }
  if (period.status !== 'CLOSED') {
    const err = new Error('Solo se pueden publicar en el Portal recibos pertenecientes a liquidaciones cerradas legalmente.');
    err.status = 400;
    throw err;
  }

  const [companyProfile, cfg] = await Promise.all([
    tenantPrisma.companyProfile.findFirst({ where: { deletedAt: null } }),
    getPortalConfig(tenantPrisma),
  ]);

  const slipWhere = {
    payrollPeriodId,
    deletedAt: null,
    ...(Array.isArray(paySlipIds) && paySlipIds.length > 0 ? { id: { in: paySlipIds } } : {}),
  };

  const [slips, existingPubs] = await Promise.all([
    tenantPrisma.paySlip.findMany({
      where: slipWhere,
      include: {
        items: { orderBy: [{ type: 'asc' }, { conceptCode: 'asc' }] },
        employee: {
          include: {
            department: { select: { name: true } },
            jobPosition: { select: { name: true } },
          },
        },
      },
    }),
    tenantPrisma.portalPayslipPublication.findMany({
      where: { payrollPeriodId },
      select: { paySlipId: true },
    }),
  ]);

  const alreadySet = new Set(existingPubs.map((p) => p.paySlipId));
  const toPublish = slips.filter((s) => !alreadySet.has(s.id));

  let publishedCount = 0;
  const toNotify = [];
  const CHUNK_SIZE = 50;

  for (let i = 0; i < toPublish.length; i += CHUNK_SIZE) {
    const chunkSlips = toPublish.slice(i, i + CHUNK_SIZE);
    const chunkRows = chunkSlips.map((slip) => {
      const snapshot = buildPayslipSnapshot({
        companyProfile,
        period,
        slip,
        legalNotice: cfg.legalNoticeText || DEFAULT_LEGAL_NOTICE_TEXT,
      });
      const documentHashSha256 = crypto.createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');
      return {
        id: crypto.randomUUID(),
        paySlipId: slip.id,
        payrollPeriodId: period.id,
        employeeId: slip.employeeId,
        status: 'PUBLISHED',
        snapshotJson: snapshot,
        documentHashSha256,
        publishedByUserId: actor?.userId || null,
      };
    });

    const batchRes = await tenantPrisma.portalPayslipPublication.createMany({
      data: chunkRows,
      skipDuplicates: true,
    });
    const insertedCount = Number(batchRes?.count || 0);
    publishedCount += insertedCount;

    if (notifyByEmail && insertedCount > 0) {
      const batchIds = chunkRows.map((r) => r.id);
      const inserted = await tenantPrisma.portalPayslipPublication.findMany({
        where: { id: { in: batchIds } },
        select: { paySlipId: true },
      });
      const insertedSlipIds = new Set(inserted.map((r) => r.paySlipId));
      chunkSlips.forEach((slip, idx) => {
        if (insertedSlipIds.has(slip.id) && slip.employee?.email) {
          toNotify.push({ employee: slip.employee, periodLabel: chunkRows[idx].snapshotJson.period.label });
        }
      });
    }
  }

  // Envío de correos concurrente acotado (pool SMTP) + logs en lote
  const portalUrl = `${resolvePublicBaseUrl(req)}/portal.html?c=${encodeURIComponent(company.id)}`;
  let emailedCount = 0;
  const emailLogs = [];
  await sendMailBatch(
    toNotify.map((n) => async () => {
      const mail = buildPayslipPublishedEmail({
        companyName: company.name,
        employeeName: `${n.employee.firstName} ${n.employee.lastName}`,
        periodLabel: n.periodLabel,
        portalUrl,
      });
      const res = await sendMail({
        to: n.employee.email,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        replyTo: cfg.replyToEmail || null,
      });
      emailLogs.push({
        employeeId: n.employee.id,
        recipientEmail: n.employee.email,
        template: 'PAYSLIP_PUBLISHED',
        subject: mail.subject,
        status: res.status,
        errorMessage: res.errorMessage,
      });
      if (res.status === 'SENT' || res.status === 'DEV_LOGGED') emailedCount += 1;
      return res;
    }),
    { concurrency: 5 }
  );
  await recordPortalEmailLogsBatch(tenantPrisma, emailLogs);

  return {
    publishedCount,
    skippedCount: Math.max(0, slips.length - publishedCount),
    emailedCount,
  };
}

export async function listPublishedPayslips(tenantPrisma, { payrollPeriodId = '', status = '', search = '', page = 1, limit = 20 } = {}) {
  await ensureTenantPortalSchema(tenantPrisma);
  const where = {};
  if (payrollPeriodId) where.payrollPeriodId = payrollPeriodId;
  if (status) where.status = status;
  if (search && search.trim()) {
    const q = search.trim();
    where.employee = {
      OR: [
        { firstName: { contains: q } },
        { lastName: { contains: q } },
        { fileNumber: { contains: q } },
        { cuil: { contains: q.replace(/\D/g, '') || q } },
      ],
    };
  }

  const safeLimit = Math.max(1, Math.min(Number(limit) || 20, 100));
  const safePage = Math.max(1, Number(page) || 1);

  const [total, items] = await Promise.all([
    tenantPrisma.portalPayslipPublication.count({ where }),
    tenantPrisma.portalPayslipPublication.findMany({
      where,
      skip: (safePage - 1) * safeLimit,
      take: safeLimit,
      orderBy: [{ publishedAt: 'desc' }],
      select: {
        id: true,
        paySlipId: true,
        payrollPeriodId: true,
        employeeId: true,
        status: true,
        documentHashSha256: true,
        publishedAt: true,
        firstViewedAt: true,
        signedAt: true,
        signatureConformity: true,
        employeeObservation: true,
        signatureHashSha256: true,
        paySlip: { select: { netSalary: true } },
        employee: { select: { fileNumber: true, firstName: true, lastName: true, cuil: true } },
        payrollPeriod: { select: { year: true, month: true, periodType: true, settlementName: true } },
      },
    }),
  ]);

  return {
    data: items.map((it) => ({
      id: it.id,
      paySlipId: it.paySlipId,
      payrollPeriodId: it.payrollPeriodId,
      employeeId: it.employeeId,
      employeeName: `${it.employee.lastName}, ${it.employee.firstName}`,
      fileNumber: it.employee.fileNumber,
      cuil: it.employee.cuil,
      periodLabel: formatPeriodLabel(it.payrollPeriod),
      netSalary: Number(it.paySlip?.netSalary || 0),
      status: it.status,
      publishedAt: it.publishedAt,
      firstViewedAt: it.firstViewedAt,
      signedAt: it.signedAt,
      signatureConformity: it.signatureConformity,
      employeeObservation: it.employeeObservation,
      documentHashSha256: it.documentHashSha256,
      signatureHashSha256: it.signatureHashSha256,
    })),
    meta: { total, page: safePage, limit: safeLimit, totalPages: Math.max(1, Math.ceil(total / safeLimit)) },
  };
}

export async function getPublishedPayslipPdfForAdmin(tenantPrisma, publicationId) {
  await ensureTenantPortalSchema(tenantPrisma);
  const pub = await tenantPrisma.portalPayslipPublication.findUnique({
    where: { id: publicationId },
    include: { employee: { select: { fileNumber: true } } },
  });
  if (!pub) {
    const err = new Error('Recibo publicado no encontrado.');
    err.status = 404;
    throw err;
  }
  const buffer = await generatePortalPayslipPdf(pub.snapshotJson, pub);
  const label = `${pub.snapshotJson?.period?.year || ''}${String(pub.snapshotJson?.period?.month || '').padStart(2, '0')}`;
  return {
    buffer,
    fileName: `recibo_${pub.employee?.fileNumber || 'legajo'}_${label}.pdf`,
  };
}

export async function remindUnsignedPayslips(tenantPrisma, company, payrollPeriodId, req = null) {
  await ensureTenantPortalSchema(tenantPrisma);
  const [pubs, cfg] = await Promise.all([
    tenantPrisma.portalPayslipPublication.findMany({
      where: { payrollPeriodId, signedAt: null },
      include: {
        employee: { select: { id: true, firstName: true, lastName: true, email: true } },
        payrollPeriod: { select: { year: true, month: true, periodType: true, settlementName: true } },
      },
    }),
    getPortalConfig(tenantPrisma),
  ]);

  const portalUrl = `${resolvePublicBaseUrl(req)}/portal.html?c=${encodeURIComponent(company.id)}`;
  let sentCount = 0;
  const emailLogs = [];
  const targets = pubs.filter((p) => Boolean(p.employee?.email));
  await sendMailBatch(
    targets.map((pub) => async () => {
      const mail = buildPayslipPublishedEmail({
        companyName: company.name,
        employeeName: `${pub.employee.firstName} ${pub.employee.lastName}`,
        periodLabel: formatPeriodLabel(pub.payrollPeriod),
        portalUrl,
      });
      const res = await sendMail({
        to: pub.employee.email,
        subject: `[Recordatorio] ${mail.subject}`,
        html: mail.html,
        text: mail.text,
        replyTo: cfg.replyToEmail || null,
      });
      emailLogs.push({
        employeeId: pub.employee.id,
        recipientEmail: pub.employee.email,
        template: 'PAYSLIP_PUBLISHED',
        subject: `[Recordatorio] ${mail.subject}`,
        status: res.status,
        errorMessage: res.errorMessage,
      });
      if (res.status === 'SENT' || res.status === 'DEV_LOGGED') sentCount += 1;
      return res;
    }),
    { concurrency: 5 }
  );
  await recordPortalEmailLogsBatch(tenantPrisma, emailLogs);
  return { pendingCount: pubs.length, sentCount };
}

export async function listNotificationsAdmin(tenantPrisma, { page = 1, limit = 20, category = '' } = {}) {
  await ensureTenantPortalSchema(tenantPrisma);
  const where = { deletedAt: null };
  if (category) where.category = category;

  const safeLimit = Math.max(1, Math.min(Number(limit) || 20, 100));
  const safePage = Math.max(1, Number(page) || 1);

  const [total, items] = await Promise.all([
    tenantPrisma.portalNotification.count({ where }),
    tenantPrisma.portalNotification.findMany({
      where,
      skip: (safePage - 1) * safeLimit,
      take: safeLimit,
      orderBy: { publishedAt: 'desc' },
      include: {
        media: { select: { id: true, fileHashSha256: true } },
      },
    }),
  ]);

  const metricsMap = new Map();
  const notifIds = items.map((n) => n.id);
  if (notifIds.length > 0) {
    const placeholders = notifIds.map(() => '?').join(',');
    const aggRows = await tenantPrisma.$queryRawUnsafe(
      `SELECT notification_id AS notificationId,
              COUNT(*) AS total,
              COUNT(read_at) AS readCount,
              COUNT(acknowledged_at) AS ackCount
       FROM portal_notification_recipients
       WHERE notification_id IN (${placeholders})
       GROUP BY notification_id`,
      ...notifIds
    );
    for (const row of aggRows || []) {
      metricsMap.set(String(row.notificationId), {
        total: Number(row.total || 0),
        read: Number(row.readCount || 0),
        acknowledged: Number(row.ackCount || 0),
      });
    }
  }

  return {
    data: items.map((n) => {
      const bannerMedia = n.bannerMediaId ? n.media.find((m) => m.id === n.bannerMediaId) : null;
      const metrics = metricsMap.get(n.id) || { total: 0, read: 0, acknowledged: 0 };
      return {
        id: n.id,
        title: n.title,
        body: n.body,
        contentMode: n.contentMode || 'PLAIN_TEXT',
        bodyHtml: n.bodyHtml || null,
        bannerMediaId: n.bannerMediaId || null,
        bannerAltText: n.bannerAltText || null,
        bannerHashSha256: bannerMedia?.fileHashSha256 || null,
        ctaLabel: n.ctaLabel || null,
        ctaUrl: n.ctaUrl || null,
        category: n.category,
        priority: n.priority,
        targetScope: n.targetScope,
        requiresAcknowledgement: n.requiresAcknowledgement,
        publishedAt: n.publishedAt,
        expiresAt: n.expiresAt,
        createdByName: n.createdByName,
        metrics,
      };
    }),
    meta: { total, page: safePage, limit: safeLimit, totalPages: Math.max(1, Math.ceil(total / safeLimit)) },
  };
}

export async function uploadNotificationMediaAdmin(tenantPrisma, company, file, actor = null) {
  await ensureTenantPortalSchema(tenantPrisma);
  const persisted = await validateAndPersistNotificationImage({ dbName: company.dbName, file });
  try {
    const record = await tenantPrisma.portalNotificationMedia.create({
      data: {
        id: crypto.randomUUID(),
        originalFileName: persisted.originalFileName,
        storedPath: persisted.storedPath,
        mimeType: persisted.mimeType,
        sizeBytes: persisted.sizeBytes,
        fileHashSha256: persisted.fileHashSha256,
        createdByUserId: actor?.userId || null,
      },
      select: {
        id: true,
        originalFileName: true,
        mimeType: true,
        sizeBytes: true,
        fileHashSha256: true,
        createdAt: true,
      },
    });
    return record;
  } catch (err) {
    await removeStoredPortalFile(persisted.storedPath);
    throw err;
  }
}

export async function getNotificationMediaAdmin(tenantPrisma, mediaId) {
  await ensureTenantPortalSchema(tenantPrisma);
  const media = await tenantPrisma.portalNotificationMedia.findUnique({ where: { id: mediaId } });
  if (!media) {
    const err = new Error('Imagen no encontrada.');
    err.status = 404;
    throw err;
  }
  const buffer = await readPortalStoredFile(media.storedPath);
  return { buffer, mimeType: media.mimeType, fileName: media.originalFileName };
}

export async function createPortalNotification(tenantPrisma, company, data, actor = null, req = null) {
  await ensureTenantPortalSchema(tenantPrisma);

  const empWhere = { status: 'ACTIVE', deletedAt: null };
  const refIds = Array.isArray(data.targetRefIds) ? data.targetRefIds : [];
  if (data.targetScope === 'DEPARTMENT') {
    if (refIds.length === 0) throw Object.assign(new Error('Seleccioná al menos un sector.'), { status: 400 });
    empWhere.departmentId = { in: refIds };
  } else if (data.targetScope === 'JOB_POSITION') {
    if (refIds.length === 0) throw Object.assign(new Error('Seleccioná al menos un puesto.'), { status: 400 });
    empWhere.jobPositionId = { in: refIds };
  } else if (data.targetScope === 'UNION') {
    if (refIds.length === 0) throw Object.assign(new Error('Seleccioná al menos un sindicato.'), { status: 400 });
    empWhere.unionId = { in: refIds };
  } else if (data.targetScope === 'INDIVIDUAL') {
    if (refIds.length === 0) throw Object.assign(new Error('Seleccioná al menos un colaborador.'), { status: 400 });
    empWhere.id = { in: refIds };
  }

  const targets = await tenantPrisma.employee.findMany({
    where: empWhere,
    select: { id: true, firstName: true, lastName: true, email: true },
  });
  if (targets.length === 0) {
    const err = new Error('No se encontraron colaboradores activos para el alcance seleccionado.');
    err.status = 400;
    throw err;
  }

  const contentMode = data.contentMode || 'PLAIN_TEXT';
  let sanitizedHtml = null;
  let plainBody = (data.body || '').trim();
  const bannerMediaId = contentMode === 'BANNER_IMAGE' && data.bannerMediaId ? data.bannerMediaId : null;
  const mediaIdsToLink = new Set();

  if (contentMode === 'RICH_TEXT') {
    sanitizedHtml = sanitizeNotificationHtml(data.bodyHtml || '');
    const inlineIds = extractMediaIdsFromHtml(sanitizedHtml);
    if (inlineIds.length > 8) {
      throw Object.assign(new Error('Se permiten como máximo 8 imágenes por comunicado enriquecido.'), { status: 400 });
    }
    inlineIds.forEach((id) => mediaIdsToLink.add(id));
    if (!plainBody) {
      plainBody = htmlToPlainTextSummary(sanitizedHtml) || data.title;
    }
  } else if (contentMode === 'BANNER_IMAGE') {
    if (!bannerMediaId) {
      throw Object.assign(new Error('Subí una imagen banner válida antes de publicar.'), { status: 400 });
    }
    mediaIdsToLink.add(bannerMediaId);
    if (!plainBody) {
      plainBody = data.bannerAltText?.trim() || data.title;
    }
  }

  if (mediaIdsToLink.size > 0) {
    const foundMedia = await tenantPrisma.portalNotificationMedia.findMany({
      where: { id: { in: [...mediaIdsToLink] }, notificationId: null },
      select: { id: true },
    });
    if (foundMedia.length !== mediaIdsToLink.size) {
      throw Object.assign(new Error('Una o más imágenes adjuntas no existen, ya fueron utilizadas o pertenecen a otra empresa.'), { status: 400 });
    }
  }

  const notifId = crypto.randomUUID();
  const created = await tenantPrisma.$transaction(async (tx) => {
    const notif = await tx.portalNotification.create({
      data: {
        id: notifId,
        title: data.title,
        body: plainBody,
        contentMode,
        bodyHtml: sanitizedHtml,
        bannerMediaId,
        bannerAltText: data.bannerAltText ? data.bannerAltText.trim() : null,
        ctaLabel: data.ctaLabel ? data.ctaLabel.trim() : null,
        ctaUrl: data.ctaUrl ? data.ctaUrl.trim() : null,
        category: data.category,
        priority: data.priority,
        targetScope: data.targetScope,
        targetRefIds: refIds,
        requiresAcknowledgement: Boolean(data.requiresAcknowledgement),
        expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
        createdByUserId: actor?.userId || null,
        createdByName: actor?.fullName || actor?.email || null,
      },
    });

    if (mediaIdsToLink.size > 0) {
      const linked = await tx.portalNotificationMedia.updateMany({
        where: { id: { in: [...mediaIdsToLink] }, notificationId: null },
        data: { notificationId: notif.id },
      });
      if (linked.count !== mediaIdsToLink.size) {
        throw Object.assign(new Error('Una o más imágenes adjuntas ya fueron vinculadas a otro comunicado.'), { status: 409 });
      }
    }

    const CHUNK = 200;
    for (let i = 0; i < targets.length; i += CHUNK) {
      const slice = targets.slice(i, i + CHUNK);
      await tx.portalNotificationRecipient.createMany({
        data: slice.map((t) => ({
          id: crypto.randomUUID(),
          notificationId: notif.id,
          employeeId: t.id,
        })),
        skipDuplicates: true,
      });
    }
    return notif;
  });

  if (data.notifyByEmail) {
    const cfg = await getPortalConfig(tenantPrisma);
    const portalUrl = `${resolvePublicBaseUrl(req)}/portal.html?c=${encodeURIComponent(company.id)}`;
    const emailTargets = targets.filter((t) => Boolean(t.email));
    const emailLogs = [];
    await sendMailBatch(
      emailTargets.map((t) => async () => {
        const mail = buildNotificationEmail({
          companyName: company.name,
          employeeName: `${t.firstName} ${t.lastName}`,
          title: created.title,
          portalUrl,
        });
        const res = await sendMail({
          to: t.email,
          subject: mail.subject,
          html: mail.html,
          text: mail.text,
          replyTo: cfg.replyToEmail || null,
        });
        emailLogs.push({
          employeeId: t.id,
          recipientEmail: t.email,
          template: 'NOTIFICATION',
          subject: mail.subject,
          status: res.status,
          errorMessage: res.errorMessage,
        });
        return res;
      }),
      { concurrency: 5 }
    );
    await recordPortalEmailLogsBatch(tenantPrisma, emailLogs);
  }

  return { ...created, recipientCount: targets.length };
}

export async function getNotificationRecipients(tenantPrisma, notificationId, { page = 1, limit = 50 } = {}) {
  await ensureTenantPortalSchema(tenantPrisma);
  const safeLimit = Math.max(1, Math.min(Number(limit) || 50, 200));
  const safePage = Math.max(1, Number(page) || 1);

  const [total, items] = await Promise.all([
    tenantPrisma.portalNotificationRecipient.count({ where: { notificationId } }),
    tenantPrisma.portalNotificationRecipient.findMany({
      where: { notificationId },
      skip: (safePage - 1) * safeLimit,
      take: safeLimit,
      orderBy: { deliveredAt: 'desc' },
      include: { employee: { select: { fileNumber: true, firstName: true, lastName: true, cuil: true } } },
    }),
  ]);

  return {
    data: items.map((r) => ({
      employeeId: r.employeeId,
      fileNumber: r.employee.fileNumber,
      employeeName: `${r.employee.lastName}, ${r.employee.firstName}`,
      deliveredAt: r.deliveredAt,
      readAt: r.readAt,
      acknowledgedAt: r.acknowledgedAt,
      ackIp: r.ackIp,
    })),
    meta: { total, page: safePage, limit: safeLimit, totalPages: Math.max(1, Math.ceil(total / safeLimit)) },
  };
}

export async function deletePortalNotification(tenantPrisma, notificationId) {
  await ensureTenantPortalSchema(tenantPrisma);
  const existing = await tenantPrisma.portalNotification.findFirst({
    where: { id: notificationId, deletedAt: null },
  });
  if (!existing) {
    const err = new Error('Notificación no encontrada.');
    err.status = 404;
    throw err;
  }
  await tenantPrisma.portalNotification.update({
    where: { id: notificationId },
    data: { deletedAt: new Date() },
  });
  return { deleted: true };
}

export async function listDocumentsAdmin(
  tenantPrisma,
  { status = '', documentType = '', search = '', page = 1, limit = 20 } = {},
  { companyRole = null } = {}
) {
  await ensureTenantPortalSchema(tenantPrisma);
  const andConditions = [];
  if (status) andConditions.push({ status });
  if (documentType) andConditions.push({ documentType });
  if (!canAccessSensitiveHealthData(companyRole)) {
    andConditions.push(PORTAL_SENSITIVE_EXCLUSION_WHERE);
  }
  if (search && search.trim()) {
    const q = search.trim();
    andConditions.push({
      OR: [
        { trackingCode: { contains: q } },
        { title: { contains: q } },
        {
          employee: {
            OR: [{ firstName: { contains: q } }, { lastName: { contains: q } }, { fileNumber: { contains: q } }],
          },
        },
      ],
    });
  }
  const where = andConditions.length > 0 ? { AND: andConditions } : {};

  const safeLimit = Math.max(1, Math.min(Number(limit) || 20, 100));
  const safePage = Math.max(1, Number(page) || 1);

  const [total, items] = await Promise.all([
    tenantPrisma.portalDocumentSubmission.count({ where }),
    tenantPrisma.portalDocumentSubmission.findMany({
      where,
      skip: (safePage - 1) * safeLimit,
      take: safeLimit,
      orderBy: { submittedAt: 'desc' },
      include: {
        employee: { select: { fileNumber: true, firstName: true, lastName: true, cuil: true } },
        requiredDocumentType: { select: { id: true, code: true, name: true, isSensitiveHealthData: true } },
        files: { select: { id: true, originalFileName: true, mimeType: true, sizeBytes: true } },
      },
    }),
  ]);

  return {
    data: items.map((s) => ({
      id: s.id,
      trackingCode: s.trackingCode,
      employeeId: s.employeeId,
      employeeName: `${s.employee.lastName}, ${s.employee.firstName}`,
      fileNumber: s.employee.fileNumber,
      documentType: s.documentType,
      requiredDocumentTypeId: s.requiredDocumentTypeId || null,
      requiredDocumentTypeName: s.requiredDocumentType?.name || null,
      title: s.title,
      status: s.status,
      submittedAt: s.submittedAt,
      reviewedAt: s.reviewedAt,
      filesCount: s.files.length,
    })),
    meta: { total, page: safePage, limit: safeLimit, totalPages: Math.max(1, Math.ceil(total / safeLimit)) },
  };
}

function assertSensitiveDocumentAccess(submission, companyRole) {
  const isSensitive =
    submission?.documentType === 'MEDICAL_CERTIFICATE' ||
    Boolean(submission?.requiredDocumentType?.isSensitiveHealthData);
  if (isSensitive && !canAccessSensitiveHealthData(companyRole)) {
    const err = new Error(
      'Acceso denegado: la documentación médica y los datos sensibles de salud están restringidos para el rol Lector (Ley 25.326).'
    );
    err.status = 403;
    throw err;
  }
}

export async function getDocumentDetailAdmin(tenantPrisma, submissionId, { companyRole = null } = {}) {
  await ensureTenantPortalSchema(tenantPrisma);
  const sub = await tenantPrisma.portalDocumentSubmission.findUnique({
    where: { id: submissionId },
    include: {
      employee: { select: { id: true, fileNumber: true, firstName: true, lastName: true, cuil: true, email: true } },
      requiredDocumentType: true,
      files: true,
      events: { orderBy: { createdAt: 'asc' } },
    },
  });
  if (!sub) {
    const err = new Error('Trámite de documentación no encontrado.');
    err.status = 404;
    throw err;
  }

  assertSensitiveDocumentAccess(sub, companyRole);

  let currentLegajoRecord = null;
  if (sub.documentType === 'JOB_REQUIRED_DOCUMENT' && sub.requiredDocumentTypeId) {
    const rec = await tenantPrisma.employeeDocumentRecord.findUnique({
      where: {
        employeeId_documentTypeId: {
          employeeId: sub.employeeId,
          documentTypeId: sub.requiredDocumentTypeId,
        },
      },
    });
    if (rec && !rec.deletedAt) {
      currentLegajoRecord = {
        id: rec.id,
        issueDate: formatDateOnlyIso(rec.issueDate),
        expirationDate: formatDateOnlyIso(rec.expirationDate),
        documentNumber: rec.documentNumber,
        originalFileName: rec.originalFileName,
      };
    }
  }

  return {
    ...sub,
    currentLegajoRecord,
  };
}

export async function reviewDocumentSubmission(
  tenantPrisma,
  company,
  submissionId,
  { status, reviewNotes = '', issueDate = null, expirationDate = null, documentNumber = null },
  actor = null,
  req = null
) {
  await ensureTenantPortalSchema(tenantPrisma);
  const current = await tenantPrisma.portalDocumentSubmission.findUnique({
    where: { id: submissionId },
    include: {
      employee: true,
      requiredDocumentType: true,
      files: { orderBy: { uploadedAt: 'asc' } },
    },
  });
  if (!current) {
    const err = new Error('Trámite de documentación no encontrado.');
    err.status = 404;
    throw err;
  }

  const isReqDoc = current.documentType === 'JOB_REQUIRED_DOCUMENT' && Boolean(current.requiredDocumentTypeId && current.requiredDocumentType);
  const meta = current.metadataJson && typeof current.metadataJson === 'object' ? current.metadataJson : {};

  // Opción 5A: cuando RRHH aprueba un documento requerido de puesto, puede verificar/corregir fechas y número
  const finalIssueDate = issueDate !== undefined && issueDate !== null ? issueDate : meta.issueDate || null;
  const finalExpirationDate = expirationDate !== undefined && expirationDate !== null ? expirationDate : meta.expirationDate || null;
  const finalDocNumber =
    documentNumber !== undefined && documentNumber !== null && String(documentNumber).trim()
      ? String(documentNumber).trim().slice(0, 100)
      : meta.documentNumber || null;

  if (isReqDoc && status === 'APPROVED') {
    validateDocumentFieldsByType({
      docType: current.requiredDocumentType,
      issueDate: finalIssueDate,
      expirationDate: finalExpirationDate,
      hasFile: current.files.length > 0,
    });
  }

  const updated = await tenantPrisma.$transaction(async (tx) => {
    const updatedMeta = isReqDoc
      ? {
          ...meta,
          verifiedIssueDate: finalIssueDate,
          verifiedExpirationDate: finalExpirationDate,
          verifiedDocumentNumber: finalDocNumber,
        }
      : current.metadataJson;

    const casResult = await tx.portalDocumentSubmission.updateMany({
      where: {
        id: submissionId,
        status: { in: ['SUBMITTED', 'IN_REVIEW'] },
      },
      data: {
        status,
        reviewNotes: reviewNotes || null,
        metadataJson: updatedMeta,
        reviewedAt: new Date(),
        reviewedByUserId: actor?.userId || null,
        reviewedByName: actor?.fullName || actor?.email || null,
      },
    });
    if (!casResult || casResult.count === 0) {
      const conflictErr = new Error(
        'Este trámite ya fue resuelto o modificado por otro usuario. Actualizá la pantalla para ver su estado vigente.'
      );
      conflictErr.status = 409;
      throw conflictErr;
    }
    const upd = await tx.portalDocumentSubmission.findUnique({ where: { id: submissionId } });

    let eventNote = reviewNotes || null;
    if (isReqDoc && status === 'APPROVED') {
      const existingRec = await tx.employeeDocumentRecord.findUnique({
        where: {
          employeeId_documentTypeId: {
            employeeId: current.employeeId,
            documentTypeId: current.requiredDocumentTypeId,
          },
        },
      });
      const activePrev = existingRec && !existingRec.deletedAt ? existingRec : null;
      const primaryFile = current.files[0] || null;

      const dataToWrite = {
        issueDate: finalIssueDate ? normalizeUtcNoonDate(finalIssueDate) : null,
        expirationDate: finalExpirationDate ? normalizeUtcNoonDate(finalExpirationDate) : null,
        documentNumber: finalDocNumber,
        notes: reviewNotes || null,
        sourceSubmissionId: current.id,
        uploadedByUserId: actor?.userId || null,
        deletedAt: null,
        ...(primaryFile
          ? {
              originalFileName: primaryFile.originalFileName,
              storedPath: primaryFile.storedPath,
              mimeType: primaryFile.mimeType,
              sizeBytes: primaryFile.sizeBytes,
              fileHashSha256: primaryFile.fileHashSha256,
            }
          : {}),
      };

      const savedRec = existingRec
        ? await tx.employeeDocumentRecord.update({
            where: { id: existingRec.id },
            data: dataToWrite,
          })
        : await tx.employeeDocumentRecord.create({
            data: {
              id: crypto.randomUUID(),
              employeeId: current.employeeId,
              documentTypeId: current.requiredDocumentTypeId,
              ...dataToWrite,
            },
          });

      await recordDocumentCareerEvent(tx, {
        employee: current.employee,
        docType: current.requiredDocumentType,
        action: activePrev ? 'RENOVACION' : 'ALTA',
        previousRecord: activePrev,
        nextRecord: savedRec,
        source: 'PORTAL_VALIDATION',
        referenceId: current.id,
        reason: `Validado e incorporado desde Portal del Personal (trámite ${current.trackingCode})`,
        actor,
      });

      const changedDates = [];
      if (meta.issueDate !== finalIssueDate) changedDates.push(`emisión ajustada (${meta.issueDate || '—'} → ${finalIssueDate || '—'})`);
      if (meta.expirationDate !== finalExpirationDate) changedDates.push(`vto. ajustado (${meta.expirationDate || '—'} → ${finalExpirationDate || '—'})`);
      const suffix = changedDates.length ? ` [${changedDates.join('; ')}]` : '';
      eventNote = `${reviewNotes ? `${reviewNotes} — ` : ''}Incorporado al legajo${suffix}.`;
    }

    await tx.portalDocumentEvent.create({
      data: {
        id: crypto.randomUUID(),
        submissionId,
        eventType: 'REVIEWED',
        fromStatus: current.status,
        toStatus: status,
        actorType: 'USER',
        actorId: actor?.userId || null,
        actorName: actor?.fullName || actor?.email || 'RR.HH.',
        notes: eventNote,
      },
    });
    return upd;
  });

  if (current.employee?.email) {
    const cfg = await getPortalConfig(tenantPrisma);
    const mail = buildDocumentReviewedEmail({
      companyName: company.name,
      employeeName: `${current.employee.firstName} ${current.employee.lastName}`,
      trackingCode: current.trackingCode,
      statusLabel: DOC_STATUS_LABELS[status] || status,
      portalUrl: `${resolvePublicBaseUrl(req)}/portal.html?c=${encodeURIComponent(company.id)}`,
    });
    const res = await sendMail({
      to: current.employee.email,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      replyTo: cfg.replyToEmail || null,
    });
    await recordPortalEmailLog(tenantPrisma, {
      employeeId: current.employee.id,
      recipientEmail: current.employee.email,
      template: 'DOCUMENT_REVIEWED',
      subject: mail.subject,
      status: res.status,
      errorMessage: res.errorMessage,
    });
  }

  return updated;
}

export async function downloadDocumentFileAdmin(tenantPrisma, submissionId, fileId, { companyRole = null } = {}) {
  await ensureTenantPortalSchema(tenantPrisma);
  const file = await tenantPrisma.portalDocumentFile.findFirst({
    where: { id: fileId, submissionId },
    include: {
      submission: {
        include: { requiredDocumentType: true },
      },
    },
  });
  if (!file) {
    const err = new Error('Archivo no encontrado.');
    err.status = 404;
    throw err;
  }
  assertSensitiveDocumentAccess(file.submission, companyRole);
  const { stream, sizeBytes } = await openPortalStoredFileStream(file.storedPath);
  return { stream, sizeBytes, fileName: file.originalFileName, mimeType: file.mimeType };
}

export async function getDocumentReceiptPdfAdmin(tenantPrisma, submissionId, { companyRole = null } = {}) {
  await ensureTenantPortalSchema(tenantPrisma);
  const [companyProfile, sub] = await Promise.all([
    tenantPrisma.companyProfile.findFirst({ where: { deletedAt: null } }),
    tenantPrisma.portalDocumentSubmission.findUnique({
      where: { id: submissionId },
      include: { employee: true, files: true, requiredDocumentType: true },
    }),
  ]);
  if (!sub) {
    const err = new Error('Trámite no encontrado.');
    err.status = 404;
    throw err;
  }
  assertSensitiveDocumentAccess(sub, companyRole);
  const buffer = await generateDocumentReceiptPdf({
    companyProfile,
    employee: sub.employee,
    submission: sub,
    files: sub.files,
  });
  return { buffer, fileName: `constancia_${sub.trackingCode}.pdf` };
}

export async function listEmailLogsAdmin(tenantPrisma, { status = '', page = 1, limit = 25 } = {}) {
  await ensureTenantPortalSchema(tenantPrisma);
  const where = {};
  if (status) where.status = status;
  const safeLimit = Math.max(1, Math.min(Number(limit) || 25, 100));
  const safePage = Math.max(1, Number(page) || 1);

  const [total, items] = await Promise.all([
    tenantPrisma.portalEmailLog.count({ where }),
    tenantPrisma.portalEmailLog.findMany({
      where,
      skip: (safePage - 1) * safeLimit,
      take: safeLimit,
      orderBy: { sentAt: 'desc' },
      include: { employee: { select: { fileNumber: true, firstName: true, lastName: true } } },
    }),
  ]);

  return {
    data: items,
    meta: { total, page: safePage, limit: safeLimit, totalPages: Math.max(1, Math.ceil(total / safeLimit)) },
  };
}

export async function sendTestPortalEmail(tenantPrisma, company, to) {
  await ensureTenantPortalSchema(tenantPrisma);
  const cfg = await getPortalConfig(tenantPrisma);
  const safeName = String(company.name || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  const subject = `Prueba de correo SMTP — Portal del Personal (${company.name})`;
  const res = await sendMail({
    to,
    subject,
    html: `<p>Este es un correo de prueba del <strong>Portal del Personal</strong> de <strong>${safeName}</strong>.</p>`,
    text: `Correo de prueba del Portal del Personal de ${company.name}.`,
    replyTo: cfg.replyToEmail || null,
  });
  await recordPortalEmailLog(tenantPrisma, {
    recipientEmail: to,
    template: 'TEST_EMAIL',
    subject,
    status: res.status,
    errorMessage: res.errorMessage,
  });
  return res;
}

export async function updatePortalBranding(tenantPrisma, company, data, actor = null) {
  const cfg = await getPortalConfig(tenantPrisma);
  const normalized = normalizePortalBranding(data);
  const updated = await tenantPrisma.portalConfig.update({
    where: { id: cfg.id },
    data: {
      brandingJson: normalized,
      updatedByUserId: actor?.userId || null,
    },
  });
  invalidatePublicBrandingCache(company?.id);
  return formatBrandingResponse(updated, company?.name);
}

export async function uploadPortalBrandingLogo(tenantPrisma, company, file, actor = null) {
  const cfg = await getPortalConfig(tenantPrisma);
  const persisted = await validateAndPersistBrandingLogo({ dbName: company.dbName, file });
  const prevPath = cfg.logoStoredPath || null;

  let updated;
  try {
    updated = await tenantPrisma.portalConfig.update({
      where: { id: cfg.id },
      data: {
        logoStoredPath: persisted.storedPath,
        logoMimeType: persisted.mimeType,
        logoHashSha256: persisted.fileHashSha256,
        updatedByUserId: actor?.userId || null,
      },
    });
  } catch (err) {
    await removeStoredPortalFile(persisted.storedPath);
    throw err;
  }

  if (prevPath && prevPath !== persisted.storedPath) {
    await removeStoredPortalFile(prevPath);
  }
  invalidatePublicBrandingCache(company?.id);
  return formatBrandingResponse(updated, company?.name);
}

export async function getPortalBrandingLogoAdmin(tenantPrisma) {
  const cfg = await getPortalConfig(tenantPrisma);
  if (!cfg.logoStoredPath) {
    const err = new Error('La empresa no tiene un logo cargado.');
    err.status = 404;
    throw err;
  }
  const buffer = await readPortalStoredFile(cfg.logoStoredPath);
  return { buffer, mimeType: cfg.logoMimeType || 'image/png' };
}

export async function deletePortalBrandingLogo(tenantPrisma, company, actor = null) {
  const cfg = await getPortalConfig(tenantPrisma);
  const prevPath = cfg.logoStoredPath || null;
  const updated = await tenantPrisma.portalConfig.update({
    where: { id: cfg.id },
    data: {
      logoStoredPath: null,
      logoMimeType: null,
      logoHashSha256: null,
      updatedByUserId: actor?.userId || null,
    },
  });
  if (prevPath) await removeStoredPortalFile(prevPath);
  invalidatePublicBrandingCache(company?.id);
  return formatBrandingResponse(updated, company?.name);
}

export async function resetPortalBranding(tenantPrisma, company, { removeLogo = false } = {}, actor = null) {
  const cfg = await getPortalConfig(tenantPrisma);
  const prevPath = removeLogo ? cfg.logoStoredPath || null : null;
  const updated = await tenantPrisma.portalConfig.update({
    where: { id: cfg.id },
    data: {
      brandingJson: { ...DEFAULT_PORTAL_BRANDING },
      ...(removeLogo ? { logoStoredPath: null, logoMimeType: null, logoHashSha256: null } : {}),
      updatedByUserId: actor?.userId || null,
    },
  });
  if (prevPath) await removeStoredPortalFile(prevPath);
  invalidatePublicBrandingCache(company?.id);
  return formatBrandingResponse(updated, company?.name);
}
