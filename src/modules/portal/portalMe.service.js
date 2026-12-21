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
  persistPortalSubmissionFiles,
  readPortalStoredFile,
  removePersistedPortalFiles,
  validatePortalUploadBatch,
} from '../../services/portalStorage.service.js';
import { generateDocumentReceiptPdf, generatePortalPayslipPdf } from './portalPdf.service.js';
import { formatBrandingResponse } from './portalBranding.utils.js';
import { PORTAL_DOC_TYPES } from './portal.validation.js';

const DOC_TYPE_LABELS = {
  MEDICAL_CERTIFICATE: 'Certificado Médico (Art. 209/210 LCT)',
  FAMILY_CERTIFICATE: 'Constancia de Carga de Familia',
  ADDRESS_PROOF: 'Comprobante de Domicilio',
  BANK_CBU: 'Constancia de CBU / Cuenta Bancaria',
  SIRADIG_SUPPORT: 'Respaldo Impositivo / SiRADIG',
  UNION_AFFILIATION: 'Afiliación / Baja Sindical',
  OTHER: 'Otra Documentación Laboral',
};

export async function getPortalProfile(tenantPrisma, portalUser) {
  await ensureTenantPortalSchema(tenantPrisma);

  const [cfg, siblingAccounts, unsignedCount, unreadNotifsCount] = await Promise.all([
    tenantPrisma.portalConfig.findFirst(),
    prismaMaster.employeePortalAccount.findMany({
      where: {
        cuil: portalUser.cuil,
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
        notification: { deletedAt: null },
      },
    }),
  ]);

  const companyIds = [...new Set(siblingAccounts.map((a) => a.companyId))];
  const companies = companyIds.length > 0
    ? await prismaMaster.companyRegistry.findMany({
        where: { id: { in: companyIds }, deletedAt: null, status: 'ACTIVE' },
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
      cuil: portalUser.cuil,
      status: 'ACTIVE',
    },
  });
  if (!target) {
    const err = new Error('No tenés acceso activo a la empresa seleccionada.');
    err.status = 403;
    throw err;
  }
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
      data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null },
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
  const where = {
    employeeId: portalUser.employeeId,
    notification: { deletedAt: null },
  };
  if (filter === 'UNREAD') where.readAt = null;
  if (filter === 'PENDING_ACK') {
    where.acknowledgedAt = null;
    where.notification = { deletedAt: null, requiresAcknowledgement: true };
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

  const metadataJson = {};
  if (body?.absenceFrom) metadataJson.absenceFrom = String(body.absenceFrom).trim().slice(0, 10);
  if (body?.absenceTo) metadataJson.absenceTo = String(body.absenceTo).trim().slice(0, 10);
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

  // Envío de correo de confirmación (sin diagnósticos ni adjuntos — Ley 25.326)
  if (portalUser.email) {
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
  const buffer = await readPortalStoredFile(file.storedPath);
  return { buffer, fileName: file.originalFileName, mimeType: file.mimeType };
}
