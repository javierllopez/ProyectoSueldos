import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import prismaMaster from '../../config/prisma.js';
import { ensureTenantPortalSchema, DEFAULT_LEGAL_NOTICE_TEXT } from '../../services/provisioner/portal.ensurer.js';
import { issuePortalSessionForAccount } from './portalAuth.service.js';
import {
  buildDocumentReceiptEmail,
  recordPortalEmailLog,
  resolvePublicBaseUrl,
  sendMail,
} from '../../services/mailer.service.js';
import {
  openPortalStoredFileStream,
  persistPortalSubmissionFiles,
  removePersistedPortalFiles,
  validatePortalUploadBatch,
} from '../../services/portalStorage.service.js';
import { generateDocumentReceiptPdf, generatePortalPayslipPdf } from './portalPdf.service.js';
import { formatBrandingResponse } from './portalBranding.utils.js';
import { PORTAL_DOC_TYPES } from './portal.validation.js';
import {
  listEmployeeDocuments,
  validateDocumentFieldsByType,
} from '../employee-documents/employeeDocuments.service.js';

const DOC_TYPE_LABELS = {
  MEDICAL_CERTIFICATE: 'Certificado Médico (Art. 209/210 LCT)',
  FAMILY_CERTIFICATE: 'Constancia de Carga de Familia',
  ADDRESS_PROOF: 'Comprobante de Domicilio',
  BANK_CBU: 'Constancia de CBU / Cuenta Bancaria',
  SIRADIG_SUPPORT: 'Respaldo Impositivo / SiRADIG',
  UNION_AFFILIATION: 'Afiliación / Baja Sindical',
  JOB_REQUIRED_DOCUMENT: 'Documentación Requerida por Puesto',
  OTHER: 'Otra Documentación Laboral',
};

export async function getPortalProfile(tenantPrisma, portalUser) {
  await ensureTenantPortalSchema(tenantPrisma);

  const [cfg, siblingAccounts, unsignedCount, unreadNotifsCount] = await Promise.all([
    tenantPrisma.portalConfig.findFirst(),
    prismaMaster.employeePortalAccount.findMany({
      where: {
        accountId: portalUser.accountId,
        cuil: portalUser.cuil,
        email: portalUser.email,
        status: 'ACTIVE',
      },
      select: { id: true, companyId: true },
    }),
    tenantPrisma.portalPayslipPublication.count({
      where: { employeeId: portalUser.employeeId, signedAt: null },
    }),
    tenantPrisma.portalNotificationRecipient.count({
      where: {
        employeeId: portalUser.employeeId,
        readAt: null,
        notification: {
          deletedAt: null,
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
      },
    }),
  ]);

  const companyIds = [...new Set(siblingAccounts.map((a) => a.companyId))];
  const companies = companyIds.length > 0
    ? await prismaMaster.companyRegistry.findMany({
        where: {
          id: { in: companyIds },
          accountId: portalUser.accountId,
          deletedAt: null,
          status: 'ACTIVE',
        },
        select: { id: true, name: true, cuit: true },
      })
    : [];
  const companyMap = new Map(companies.map((c) => [c.id, c]));

  return {
    user: portalUser,
    legalNoticeText: cfg?.legalNoticeText || DEFAULT_LEGAL_NOTICE_TEXT,
    branding: formatBrandingResponse(cfg, portalUser.companyName),
    counters: {
      unsignedPayslips: unsignedCount,
      unreadNotifications: unreadNotifsCount,
    },
    features: {
      payslips: true,
      notifications: true,
      documents: !portalUser.readOnlyMode,
      profile: true,
    },
    companies: siblingAccounts
      .filter((a) => companyMap.has(a.companyId))
      .map((a) => ({
        portalAccountId: a.id,
        companyId: a.companyId,
        companyName: companyMap.get(a.companyId).name,
        companyCuit: companyMap.get(a.companyId).cuit,
        isCurrent: a.id === portalUser.portalAccountId,
      })),
  };
}

export async function switchPortalCompany(portalUser, targetPortalAccountId, { ipAddress = null, userAgent = null } = {}) {
  const target = await prismaMaster.employeePortalAccount.findFirst({
    where: {
      id: targetPortalAccountId,
      accountId: portalUser.accountId,
      cuil: portalUser.cuil,
      email: portalUser.email,
      status: 'ACTIVE',
    },
  });
  if (!target) {
    const err = new Error('No tenés acceso activo a la empresa seleccionada.');
    err.status = 403;
    throw err;
  }

  const targetCompany = await prismaMaster.companyRegistry.findFirst({
    where: {
      id: target.companyId,
      accountId: portalUser.accountId,
      status: 'ACTIVE',
      deletedAt: null,
    },
    select: { id: true },
  });
  if (!targetCompany) {
    const err = new Error('La empresa seleccionada no se encuentra habilitada.');
    err.status = 403;
    throw err;
  }

  if (target.postTerminationAccessUntil && new Date(target.postTerminationAccessUntil).getTime() < Date.now()) {
    const err = new Error('Finalizó la ventana de consulta histórica posterior al egreso en la empresa seleccionada.');
    err.status = 403;
    throw err;
  }

  // Revocar refresh token saliente antes de emitir la nueva sesión (previene replay de la sesión previa)
  await prismaMaster.employeePortalRefreshToken.updateMany({
    where: { portalAccountId: portalUser.portalAccountId, revokedAt: null },
    data: { revokedAt: new Date() },
  });

  return issuePortalSessionForAccount(target, { ipAddress, userAgent });
}

export async function changePortalPassword(portalUser, { currentPassword, newPassword }) {
  const acc = await prismaMaster.employeePortalAccount.findUnique({
    where: { id: portalUser.portalAccountId },
  });
  if (!acc || !acc.passwordHash) {
    const err = new Error('Cuenta inválida.');
    err.status = 400;
    throw err;
  }
  const matches = await bcrypt.compare(currentPassword, acc.passwordHash);
  if (!matches) {
    const err = new Error('La contraseña actual no es correcta.');
    err.status = 400;
    throw err;
  }
  const passwordHash = await bcrypt.hash(newPassword, 12);
  await prismaMaster.$transaction([
    prismaMaster.employeePortalAccount.update({
      where: { id: acc.id },
      data: {
        passwordHash,
        failedLoginAttempts: 0,
        lockedUntil: null,
        tokenVersion: { increment: 1 },
      },
    }),
    prismaMaster.employeePortalRefreshToken.updateMany({
      where: { portalAccountId: acc.id, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);
  return { message: 'Contraseña actualizada correctamente. Por seguridad, volvé a iniciar sesión.' };
}

export async function listMyPayslips(tenantPrisma, portalUser, { page = 1, limit = 12 } = {}) {
  await ensureTenantPortalSchema(tenantPrisma);
  const safeLimit = Math.max(1, Math.min(Number(limit) || 12, 50));
  const safePage = Math.max(1, Number(page) || 1);
  const where = { employeeId: portalUser.employeeId };

  const [total, items] = await Promise.all([
    tenantPrisma.portalPayslipPublication.count({ where }),
    tenantPrisma.portalPayslipPublication.findMany({
      where,
      skip: (safePage - 1) * safeLimit,
      take: safeLimit,
      orderBy: [{ publishedAt: 'desc' }],
      select: {
        id: true,
        status: true,
        publishedAt: true,
        firstViewedAt: true,
        signedAt: true,
        signatureConformity: true,
        employeeObservation: true,
        documentHashSha256: true,
        signatureHashSha256: true,
        snapshotJson: true,
      },
    }),
  ]);

  return {
    data: items.map((p) => ({
      id: p.id,
      periodLabel: p.snapshotJson?.period?.label || '—',
      year: p.snapshotJson?.period?.year,
      month: p.snapshotJson?.period?.month,
      paymentDate: p.snapshotJson?.period?.paymentDate,
      grossSalary: Number(p.snapshotJson?.totals?.grossSalary || 0),
      totalDeductions: Number(p.snapshotJson?.totals?.totalDeductions || 0),
      netSalary: Number(p.snapshotJson?.totals?.netSalary || 0),
      status: p.status,
      publishedAt: p.publishedAt,
      firstViewedAt: p.firstViewedAt,
      signedAt: p.signedAt,
      signatureConformity: p.signatureConformity,
      employeeObservation: p.employeeObservation,
      documentHashSha256: p.documentHashSha256,
      signatureHashSha256: p.signatureHashSha256,
    })),
    meta: { total, page: safePage, limit: safeLimit, totalPages: Math.max(1, Math.ceil(total / safeLimit)) },
  };
}

export async function getMyPayslipDetail(tenantPrisma, portalUser, publicationId) {
  await ensureTenantPortalSchema(tenantPrisma);
  const pub = await tenantPrisma.portalPayslipPublication.findFirst({
    where: { id: publicationId, employeeId: portalUser.employeeId },
  });
  if (!pub) {
    const err = new Error('Recibo no encontrado.');
    err.status = 404;
    throw err;
  }

  if (!pub.firstViewedAt) {
    const nextStatus = pub.signedAt ? pub.status : 'VIEWED';
    await tenantPrisma.portalPayslipPublication.update({
      where: { id: pub.id },
      data: { firstViewedAt: new Date(), status: nextStatus },
    });
    pub.firstViewedAt = new Date();
    pub.status = nextStatus;
  }

  return pub;
}

export async function downloadMyPayslipPdf(tenantPrisma, portalUser, publicationId) {
  const pub = await getMyPayslipDetail(tenantPrisma, portalUser, publicationId);
  const buffer = await generatePortalPayslipPdf(pub.snapshotJson, pub);
  const label = `${pub.snapshotJson?.period?.year || ''}${String(pub.snapshotJson?.period?.month || '').padStart(2, '0')}`;
  return {
    buffer,
    fileName: `recibo_${portalUser.fileNumber}_${label}.pdf`,
  };
}

export async function signMyPayslip(tenantPrisma, portalUser, publicationId, { conformity, observation = '', password }, { ipAddress = null, userAgent = null } = {}) {
  await ensureTenantPortalSchema(tenantPrisma);

  const pub = await tenantPrisma.portalPayslipPublication.findFirst({
    where: { id: publicationId, employeeId: portalUser.employeeId },
  });
  if (!pub) {
    const err = new Error('Recibo no encontrado.');
    err.status = 404;
    throw err;
  }
  if (pub.signedAt) {
    const err = new Error('Este recibo ya fue firmado electrónicamente y no puede modificarse.');
    err.status = 409;
    throw err;
  }

  // Re-autenticación obligatoria con contraseña actual (Opción 1B)
  const acc = await prismaMaster.employeePortalAccount.findUnique({
    where: { id: portalUser.portalAccountId },
  });
  if (!acc || !acc.passwordHash) {
    const err = new Error('No se pudo validar tu identidad.');
    err.status = 401;
    throw err;
  }
  const passwordOk = await bcrypt.compare(password, acc.passwordHash);
  if (!passwordOk) {
    const err = new Error('La contraseña ingresada no es correcta. No se registró la firma.');
    err.status = 401;
    throw err;
  }

  const now = new Date();
  const cleanObs = conformity ? (observation ? observation.trim() : null) : observation.trim();
  const status = conformity ? 'SIGNED_CONFORM' : 'SIGNED_DISCONFORM';
  const evidencePayload = [
    pub.documentHashSha256,
    portalUser.employeeId,
    portalUser.cuil,
    now.toISOString(),
    String(Boolean(conformity)),
    cleanObs || '',
    ipAddress || '',
  ].join('|');
  const signatureHashSha256 = crypto.createHash('sha256').update(evidencePayload).digest('hex');

  const result = await tenantPrisma.portalPayslipPublication.updateMany({
    where: { id: pub.id, employeeId: portalUser.employeeId, signedAt: null },
    data: {
      status,
      firstViewedAt: pub.firstViewedAt || now,
      signedAt: now,
      signatureConformity: Boolean(conformity),
      employeeObservation: cleanObs,
      signatureVerificationMethod: 'PASSWORD',
      signatureHashSha256,
      signerIp: ipAddress ? String(ipAddress).slice(0, 64) : null,
      signerUserAgent: userAgent ? String(userAgent).slice(0, 500) : null,
    },
  });

  if (result.count === 0) {
    const err = new Error('El recibo ya fue firmado en otra solicitud simultánea.');
    err.status = 409;
    throw err;
  }

  return tenantPrisma.portalPayslipPublication.findUnique({ where: { id: pub.id } });
}

export async function listMyNotifications(tenantPrisma, portalUser, { filter = 'ALL', page = 1, limit = 20 } = {}) {
  await ensureTenantPortalSchema(tenantPrisma);
  const activeNotifFilter = {
    deletedAt: null,
    OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
  };
  const where = {
    employeeId: portalUser.employeeId,
    notification: activeNotifFilter,
  };
  if (filter === 'UNREAD') where.readAt = null;
  if (filter === 'PENDING_ACK') {
    where.acknowledgedAt = null;
    where.notification = { ...activeNotifFilter, requiresAcknowledgement: true };
  }

  const safeLimit = Math.max(1, Math.min(Number(limit) || 20, 50));
  const safePage = Math.max(1, Number(page) || 1);

  const [total, items] = await Promise.all([
    tenantPrisma.portalNotificationRecipient.count({ where }),
    tenantPrisma.portalNotificationRecipient.findMany({
      where,
      skip: (safePage - 1) * safeLimit,
      take: safeLimit,
      orderBy: { notification: { publishedAt: 'desc' } },
      include: { notification: true },
    }),
  ]);

  return {
    data: items.map((r) => ({
      recipientId: r.id,
      notificationId: r.notificationId,
      title: r.notification.title,
      body: r.notification.body,
      contentMode: r.notification.contentMode || 'PLAIN_TEXT',
      bodyHtml: r.notification.bodyHtml || null,
      bannerMediaId: r.notification.bannerMediaId || null,
      bannerAltText: r.notification.bannerAltText || null,
      ctaLabel: r.notification.ctaLabel || null,
      ctaUrl: r.notification.ctaUrl || null,
      category: r.notification.category,
      priority: r.notification.priority,
      requiresAcknowledgement: r.notification.requiresAcknowledgement,
      publishedAt: r.notification.publishedAt,
      expiresAt: r.notification.expiresAt,
      readAt: r.readAt,
      acknowledgedAt: r.acknowledgedAt,
    })),
    meta: { total, page: safePage, limit: safeLimit, totalPages: Math.max(1, Math.ceil(total / safeLimit)) },
  };
}

/**
 * Entrega una imagen de notificación al colaborador autenticado verificando
 * estrictamente que sea destinatario de una notificación activa que la referencie (anti-IDOR).
 */
export async function getMyNotificationMedia(tenantPrisma, portalUser, mediaId) {
  await ensureTenantPortalSchema(tenantPrisma);
  const media = await tenantPrisma.portalNotificationMedia.findUnique({
    where: { id: mediaId },
    include: {
      notification: {
        select: {
          id: true,
          deletedAt: true,
          recipients: {
            where: { employeeId: portalUser.employeeId },
            select: { id: true },
            take: 1,
          },
        },
      },
    },
  });

  if (
    !media ||
    !media.notification ||
    media.notification.deletedAt ||
    !media.notification.recipients ||
    media.notification.recipients.length === 0
  ) {
    const err = new Error('Imagen no disponible.');
    err.status = 404;
    throw err;
  }

  const buffer = await readPortalStoredFile(media.storedPath);
  return { buffer, mimeType: media.mimeType, fileName: media.originalFileName };
}

export async function markNotificationRead(tenantPrisma, portalUser, notificationId) {
  await ensureTenantPortalSchema(tenantPrisma);
  const rec = await tenantPrisma.portalNotificationRecipient.findUnique({
    where: { notificationId_employeeId: { notificationId, employeeId: portalUser.employeeId } },
  });
  if (!rec) {
    const err = new Error('Notificación no encontrada.');
    err.status = 404;
    throw err;
  }
  if (!rec.readAt) {
    return tenantPrisma.portalNotificationRecipient.update({
      where: { id: rec.id },
      data: { readAt: new Date() },
    });
  }
  return rec;
}

export async function acknowledgeNotification(tenantPrisma, portalUser, notificationId, { ipAddress = null, userAgent = null } = {}) {
  await ensureTenantPortalSchema(tenantPrisma);
  const rec = await tenantPrisma.portalNotificationRecipient.findUnique({
    where: { notificationId_employeeId: { notificationId, employeeId: portalUser.employeeId } },
  });
  if (!rec) {
    const err = new Error('Notificación no encontrada.');
    err.status = 404;
    throw err;
  }
  if (rec.acknowledgedAt) return rec;
  const now = new Date();
  return tenantPrisma.portalNotificationRecipient.update({
    where: { id: rec.id },
    data: {
      readAt: rec.readAt || now,
      acknowledgedAt: now,
      ackIp: ipAddress ? String(ipAddress).slice(0, 64) : null,
      ackUserAgent: userAgent ? String(userAgent).slice(0, 500) : null,
    },
  });
}

async function generateTrackingCode(tenantPrisma) {
  const year = new Date().getFullYear();
  const suffix = crypto.randomInt(100000, 999999);
  const candidate = `DOC-${year}-${suffix}`;
  const exists = await tenantPrisma.portalDocumentSubmission.findUnique({ where: { trackingCode: candidate }, select: { id: true } });
  if (!exists) return candidate;
  return `DOC-${year}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export async function listMyDocuments(tenantPrisma, portalUser, { page = 1, limit = 20 } = {}) {
  await ensureTenantPortalSchema(tenantPrisma);
  const where = { employeeId: portalUser.employeeId };
  const safeLimit = Math.max(1, Math.min(Number(limit) || 20, 50));
  const safePage = Math.max(1, Number(page) || 1);

  const [total, items] = await Promise.all([
    tenantPrisma.portalDocumentSubmission.count({ where }),
    tenantPrisma.portalDocumentSubmission.findMany({
      where,
      skip: (safePage - 1) * safeLimit,
      take: safeLimit,
      orderBy: { submittedAt: 'desc' },
      include: {
        files: { select: { id: true, originalFileName: true, mimeType: true, sizeBytes: true, fileHashSha256: true } },
      },
    }),
  ]);

  return {
    data: items,
    meta: { total, page: safePage, limit: safeLimit, totalPages: Math.max(1, Math.ceil(total / safeLimit)) },
  };
}

export async function createMyDocumentSubmission(tenantPrisma, company, portalUser, { body, files, ipAddress = null, userAgent = null, req = null }) {
  await ensureTenantPortalSchema(tenantPrisma);

  const documentType = String(body?.documentType || '').trim();
  if (documentType === 'JOB_REQUIRED_DOCUMENT') {
    const err = new Error(
      'Para cargar documentación requerida de tu puesto utilizá la sección de Documentación Requerida.'
    );
    err.status = 400;
    throw err;
  }
  if (!PORTAL_DOC_TYPES.includes(documentType)) {
    const err = new Error('Tipo de documentación inválido.');
    err.status = 400;
    throw err;
  }
  const title = String(body?.title || '').trim();
  if (title.length < 3 || title.length > 200) {
    const err = new Error('Ingresá un título descriptivo (entre 3 y 200 caracteres).');
    err.status = 400;
    throw err;
  }
  const notes = body?.notes ? String(body.notes).trim().slice(0, 2000) : null;

  const isValidIsoDate = (val) => {
    const s = String(val || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const d = new Date(`${s}T00:00:00.000Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  };
  const metadataJson = {};
  if (body?.absenceFrom) {
    const af = String(body.absenceFrom).trim();
    if (!isValidIsoDate(af)) {
      const err = new Error('La fecha de inicio de ausencia debe tener formato válido (YYYY-MM-DD).');
      err.status = 400;
      throw err;
    }
    metadataJson.absenceFrom = af;
  }
  if (body?.absenceTo) {
    const at = String(body.absenceTo).trim();
    if (!isValidIsoDate(at)) {
      const err = new Error('La fecha de fin de ausencia debe tener formato válido (YYYY-MM-DD).');
      err.status = 400;
      throw err;
    }
    metadataJson.absenceTo = at;
  }
  if (body?.isPaperContingency === 'true' || body?.isPaperContingency === true) {
    metadataJson.isPaperContingency = true;
  }

  const validatedFiles = validatePortalUploadBatch(files);
  const submissionId = crypto.randomUUID();
  const trackingCode = await generateTrackingCode(tenantPrisma);
  const persistedFiles = await persistPortalSubmissionFiles({
    dbName: company.dbName,
    submissionId,
    validatedFiles,
  });

  const now = new Date();
  const hashSource = [
    trackingCode,
    portalUser.employeeId,
    documentType,
    title,
    now.toISOString(),
    ...persistedFiles.map((f) => f.fileHashSha256),
  ].join('|');
  const submissionHashSha256 = crypto.createHash('sha256').update(hashSource).digest('hex');

  let created;
  try {
    created = await tenantPrisma.$transaction(async (tx) => {
      const sub = await tx.portalDocumentSubmission.create({
        data: {
          id: submissionId,
          trackingCode,
          employeeId: portalUser.employeeId,
          documentType,
          title,
          notes,
          metadataJson: Object.keys(metadataJson).length > 0 ? metadataJson : null,
          status: 'SUBMITTED',
          submissionHashSha256,
          submittedAt: now,
          submitterIp: ipAddress ? String(ipAddress).slice(0, 64) : null,
          submitterUserAgent: userAgent ? String(userAgent).slice(0, 500) : null,
        },
      });

      await tx.portalDocumentFile.createMany({
        data: persistedFiles.map((f) => ({
          id: crypto.randomUUID(),
          submissionId: sub.id,
          originalFileName: f.originalFileName,
          storedPath: f.storedPath,
          mimeType: f.mimeType,
          sizeBytes: f.sizeBytes,
          fileHashSha256: f.fileHashSha256,
        })),
      });

      await tx.portalDocumentEvent.create({
        data: {
          id: crypto.randomUUID(),
          submissionId: sub.id,
          eventType: 'SUBMITTED',
          fromStatus: null,
          toStatus: 'SUBMITTED',
          actorType: 'EMPLOYEE',
          actorId: portalUser.employeeId,
          actorName: `${portalUser.lastName}, ${portalUser.firstName}`,
          notes: `Presentación fehaciente recibida (${persistedFiles.length} archivo/s).`,
        },
      });

      return tx.portalDocumentSubmission.findUnique({
        where: { id: sub.id },
        include: { files: { select: { id: true, originalFileName: true, mimeType: true, sizeBytes: true, fileHashSha256: true } } },
      });
    });
  } catch (err) {
    await removePersistedPortalFiles(persistedFiles);
    throw err;
  }

  // Envío de correo de confirmación best-effort (nunca revierte ni responde 500 tras persistir)
  if (portalUser.email) {
    try {
      const cfg = await tenantPrisma.portalConfig.findFirst();
      const mail = buildDocumentReceiptEmail({
        companyName: company.name,
        employeeName: `${portalUser.firstName} ${portalUser.lastName}`,
        trackingCode,
        documentTypeLabel: DOC_TYPE_LABELS[documentType] || documentType,
        portalUrl: `${resolvePublicBaseUrl(req)}/portal.html?c=${encodeURIComponent(company.id)}`,
      });
      const res = await sendMail({
        to: portalUser.email,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        replyTo: cfg?.replyToEmail || null,
      });
      await recordPortalEmailLog(tenantPrisma, {
        employeeId: portalUser.employeeId,
        recipientEmail: portalUser.email,
        template: 'DOCUMENT_RECEIPT',
        subject: mail.subject,
        status: res.status,
        errorMessage: res.errorMessage,
      });
    } catch (mailErr) {
      console.warn('Error post-commit enviando acuse documental:', mailErr?.message || mailErr);
    }
  }

  return created;
}

export async function downloadMyDocumentReceiptPdf(tenantPrisma, portalUser, submissionId) {
  await ensureTenantPortalSchema(tenantPrisma);
  const [companyProfile, sub] = await Promise.all([
    tenantPrisma.companyProfile.findFirst({ where: { deletedAt: null } }),
    tenantPrisma.portalDocumentSubmission.findFirst({
      where: { id: submissionId, employeeId: portalUser.employeeId },
      include: { employee: true, files: true },
    }),
  ]);
  if (!sub) {
    const err = new Error('Trámite no encontrado.');
    err.status = 404;
    throw err;
  }
  const buffer = await generateDocumentReceiptPdf({
    companyProfile,
    employee: sub.employee,
    submission: sub,
    files: sub.files,
  });
  return { buffer, fileName: `constancia_${sub.trackingCode}.pdf` };
}

export async function getMyBrandingLogo(tenantPrisma) {
  await ensureTenantPortalSchema(tenantPrisma);
  const cfg = await tenantPrisma.portalConfig.findFirst({
    select: { logoStoredPath: true, logoMimeType: true },
  });
  if (!cfg?.logoStoredPath) {
    const err = new Error('Logo no configurado.');
    err.status = 404;
    throw err;
  }
  const buffer = await readPortalStoredFile(cfg.logoStoredPath);
  return { buffer, mimeType: cfg.logoMimeType || 'image/png' };
}

export async function downloadMyDocumentFile(tenantPrisma, portalUser, submissionId, fileId) {
  await ensureTenantPortalSchema(tenantPrisma);
  const sub = await tenantPrisma.portalDocumentSubmission.findFirst({
    where: { id: submissionId, employeeId: portalUser.employeeId },
    select: { id: true },
  });
  if (!sub) {
    const err = new Error('Trámite no encontrado.');
    err.status = 404;
    throw err;
  }
  const file = await tenantPrisma.portalDocumentFile.findFirst({
    where: { id: fileId, submissionId: sub.id },
  });
  if (!file) {
    const err = new Error('Archivo no encontrado.');
    err.status = 404;
    throw err;
  }
  const { stream, sizeBytes } = await openPortalStoredFileStream(file.storedPath);
  return { stream, sizeBytes, fileName: file.originalFileName, mimeType: file.mimeType };
}

/**
 * Lista los documentos exigidos por el puesto actual del empleado autenticado en el Portal,
 * con semáforo, estado del último trámite y contadores para el banner/badge de alerta.
 */
export async function listMyRequiredDocuments(tenantPrisma, portalUser) {
  await ensureTenantPortalSchema(tenantPrisma);
  const result = await listEmployeeDocuments(tenantPrisma, portalUser.employeeId);
  const canSubmit = !portalUser.readOnlyMode;

  const items = result.items.map((item) => {
    const isPending = Boolean(item.pendingSubmission);
    // Para el colaborador: si ya hay un envío en revisión, mostramos estado PENDING_REVIEW para evitar doble carga
    const portalStatus = isPending ? 'PENDING_REVIEW' : item.status;
    return {
      ...item,
      portalStatus,
      canSubmit: canSubmit && !isPending,
      needsAction: canSubmit && !isPending && (item.status === 'EXPIRED' || (item.status === 'MISSING' && item.isMandatory) || item.status === 'EXPIRING_SOON'),
    };
  });

  const actionExpired = canSubmit ? items.filter((i) => !i.pendingSubmission && i.status === 'EXPIRED').length : 0;
  const actionMissing = canSubmit ? items.filter((i) => !i.pendingSubmission && i.status === 'MISSING' && i.isMandatory).length : 0;
  const actionExpiring = canSubmit ? items.filter((i) => !i.pendingSubmission && i.status === 'EXPIRING_SOON').length : 0;

  return {
    canSubmit,
    jobPositionName: result.employee.jobPositionName,
    summary: {
      totalRequired: items.length,
      expiredCount: actionExpired,
      missingMandatoryCount: actionMissing,
      expiringSoonCount: actionExpiring,
      pendingReviewCount: items.filter((i) => Boolean(i.pendingSubmission)).length,
      alertCount: canSubmit ? actionExpired + actionMissing + actionExpiring : 0,
    },
    items,
  };
}

/**
 * Permite al colaborador presentar o renovar un documento requerido de su puesto.
 * Genera un PortalDocumentSubmission fehaciente (trackingCode + SHA-256 + constancia PDF).
 * Bloquea con HTTP 409 si ya existe un envío en SUBMITTED o IN_REVIEW para ese documento.
 */
export async function submitMyRequiredDocument(
  tenantPrisma,
  company,
  portalUser,
  { docTypeId, body, file, ipAddress = null, userAgent = null, req = null }
) {
  await ensureTenantPortalSchema(tenantPrisma);

  const reqResult = await listEmployeeDocuments(tenantPrisma, portalUser.employeeId);
  const reqItem = reqResult.items.find((i) => i.documentTypeId === docTypeId);
  if (!reqItem) {
    const err = new Error('El tipo de documentación indicado no corresponde a los requisitos de tu puesto actual.');
    err.status = 404;
    throw err;
  }

  // Bloqueo anti-duplicado si ya existe presentación pendiente de validación
  const existingPending = await tenantPrisma.portalDocumentSubmission.findFirst({
    where: {
      employeeId: portalUser.employeeId,
      requiredDocumentTypeId: docTypeId,
      status: { in: ['SUBMITTED', 'IN_REVIEW'] },
    },
    select: { id: true, trackingCode: true },
  });
  if (existingPending) {
    const err = new Error(
      `Ya tenés una presentación en revisión para "${reqItem.name}" (código ${existingPending.trackingCode}). Aguardá la respuesta de RR.HH.`
    );
    err.status = 409;
    throw err;
  }

  const issueDate = body?.issueDate ? String(body.issueDate).trim() : null;
  const expirationDate = body?.expirationDate ? String(body.expirationDate).trim() : null;
  const documentNumber = body?.documentNumber ? String(body.documentNumber).trim().slice(0, 100) : null;
  const notes = body?.notes ? String(body.notes).trim().slice(0, 2000) : null;

  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (issueDate && !dateRegex.test(issueDate)) {
    const err = new Error('Formato de fecha de emisión inválido (usar AAAA-MM-DD).');
    err.status = 400;
    throw err;
  }
  if (expirationDate && !dateRegex.test(expirationDate)) {
    const err = new Error('Formato de fecha de vencimiento inválido (usar AAAA-MM-DD).');
    err.status = 400;
    throw err;
  }

  validateDocumentFieldsByType({
    docType: reqItem,
    issueDate,
    expirationDate,
    hasFile: Boolean(file),
  });

  const validatedFiles = file ? validatePortalUploadBatch([file]) : [];
  const submissionId = crypto.randomUUID();
  const trackingCode = await generateTrackingCode(tenantPrisma);
  const persistedFiles = validatedFiles.length
    ? await persistPortalSubmissionFiles({
        dbName: company.dbName,
        submissionId,
        validatedFiles,
      })
    : [];

  const title = `${reqItem.name}${reqItem.record ? ' (Renovación)' : ' (Presentación)'}`.slice(0, 200);
  const metadataJson = {
    requiredDocumentTypeId: reqItem.documentTypeId,
    requiredDocumentName: reqItem.name,
    requiredDocumentCode: reqItem.code || null,
    issueDate: issueDate || null,
    expirationDate: expirationDate || null,
    documentNumber: documentNumber || null,
  };

  const now = new Date();
  const hashSource = [
    trackingCode,
    portalUser.employeeId,
    'JOB_REQUIRED_DOCUMENT',
    reqItem.documentTypeId,
    issueDate || '',
    expirationDate || '',
    now.toISOString(),
    ...persistedFiles.map((f) => f.fileHashSha256),
  ].join('|');
  const submissionHashSha256 = crypto.createHash('sha256').update(hashSource).digest('hex');

  let created;
  try {
    created = await tenantPrisma.$transaction(async (tx) => {
      // Serializar por empleado (fila existente → sin gap-lock deadlock) para evitar envíos duplicados concurrentes
      await tx.$queryRaw`SELECT id FROM employees WHERE id = ${portalUser.employeeId} FOR UPDATE`;
      const dupPending = await tx.portalDocumentSubmission.findFirst({
        where: {
          employeeId: portalUser.employeeId,
          requiredDocumentTypeId: reqItem.documentTypeId,
          status: { in: ['SUBMITTED', 'IN_REVIEW'] },
        },
        select: { id: true, trackingCode: true },
      });
      if (dupPending) {
        const dupErr = new Error(
          `Ya existe un envío pendiente de revisión para "${reqItem.name}" (trámite ${dupPending.trackingCode}).`
        );
        dupErr.status = 409;
        throw dupErr;
      }

      const sub = await tx.portalDocumentSubmission.create({
        data: {
          id: submissionId,
          trackingCode,
          employeeId: portalUser.employeeId,
          requiredDocumentTypeId: reqItem.documentTypeId,
          documentType: 'JOB_REQUIRED_DOCUMENT',
          title,
          notes,
          metadataJson,
          status: 'SUBMITTED',
          submissionHashSha256,
          submittedAt: now,
          submitterIp: ipAddress ? String(ipAddress).slice(0, 64) : null,
          submitterUserAgent: userAgent ? String(userAgent).slice(0, 500) : null,
        },
      });

      if (persistedFiles.length > 0) {
        await tx.portalDocumentFile.createMany({
          data: persistedFiles.map((f) => ({
            id: crypto.randomUUID(),
            submissionId: sub.id,
            originalFileName: f.originalFileName,
            storedPath: f.storedPath,
            mimeType: f.mimeType,
            sizeBytes: f.sizeBytes,
            fileHashSha256: f.fileHashSha256,
          })),
        });
      }

      await tx.portalDocumentEvent.create({
        data: {
          id: crypto.randomUUID(),
          submissionId: sub.id,
          eventType: 'SUBMITTED',
          fromStatus: null,
          toStatus: 'SUBMITTED',
          actorType: 'EMPLOYEE',
          actorId: portalUser.employeeId,
          actorName: `${portalUser.lastName}, ${portalUser.firstName}`,
          notes: `Presentación de documentación requerida (${reqItem.name}) — ${persistedFiles.length} archivo/s.`,
        },
      });

      return tx.portalDocumentSubmission.findUnique({
        where: { id: sub.id },
        include: { files: { select: { id: true, originalFileName: true, mimeType: true, sizeBytes: true, fileHashSha256: true } } },
      });
    });
  } catch (err) {
    if (persistedFiles.length > 0) await removePersistedPortalFiles(persistedFiles);
    throw err;
  }

  if (portalUser.email) {
    try {
      const cfg = await tenantPrisma.portalConfig.findFirst();
      const mail = buildDocumentReceiptEmail({
        companyName: company.name,
        employeeName: `${portalUser.firstName} ${portalUser.lastName}`,
        trackingCode,
        documentTypeLabel: reqItem.name,
        portalUrl: `${resolvePublicBaseUrl(req)}/portal.html?c=${encodeURIComponent(company.id)}`,
      });
      const res = await sendMail({
        to: portalUser.email,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        replyTo: cfg?.replyToEmail || null,
      });
      await recordPortalEmailLog(tenantPrisma, {
        employeeId: portalUser.employeeId,
        recipientEmail: portalUser.email,
        template: 'DOCUMENT_RECEIPT',
        subject: mail.subject,
        status: res.status,
        errorMessage: res.errorMessage,
      });
    } catch (mailErr) {
      console.warn('Error post-commit enviando acuse doc requerida:', mailErr?.message || mailErr);
    }
  }

  return created;
}
