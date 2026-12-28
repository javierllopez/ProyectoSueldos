import { pipeline } from 'stream/promises';
import * as service from './portalAdmin.service.js';
import { resolveEffectiveCompanyRole } from '../../utils/roleAccess.js';
import { buildContentDisposition } from '../../utils/httpHeaders.js';

function getActor(req) {
  return {
    userId: req.user?.id || null,
    email: req.user?.email || null,
    fullName: req.user ? `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() : null,
  };
}

async function sendBinaryAttachment(res, { buffer, stream, sizeBytes, fileName, mimeType }) {
  res.setHeader('Content-Type', mimeType || 'application/octet-stream');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', buildContentDisposition('attachment', fileName, mimeType));
  if (stream) {
    if (Number.isFinite(sizeBytes) && sizeBytes >= 0) {
      res.setHeader('Content-Length', String(sizeBytes));
    }
    await pipeline(stream, res);
    return;
  }
  return res.status(200).send(buffer);
}

export async function dashboard(req, res) {
  const data = await service.getPortalDashboard(req.tenantPrisma, req.company, {
    companyRole: resolveEffectiveCompanyRole(req),
  });
  return res.status(200).json({ data });
}

export async function listAccounts(req, res) {
  const result = await service.listPortalAccounts(req.tenantPrisma, req.company, req.query);
  return res.status(200).json(result);
}

export async function inviteAccount(req, res) {
  const result = await service.inviteEmployeeToPortal(req.tenantPrisma, req.company, req.params.employeeId, getActor(req), req);
  return res.status(200).json({
    data: result,
    message: result.skipped
      ? result.reason
      : result.emailStatus === 'FAILED'
        ? 'Invitación creada, pero falló el envío de correo SMTP.'
        : 'Invitación de acceso enviada correctamente.',
  });
}

export async function bulkInvite(req, res) {
  const result = await service.bulkInviteEmployees(req.tenantPrisma, req.company, getActor(req), req);
  return res.status(200).json({
    data: result,
    message: `Invitaciones procesadas: ${result.invited} enviada(s), ${result.skipped} omitida(s), ${result.failed} fallida(s).`,
  });
}

export async function updateAccountStatus(req, res) {
  const data = await service.updatePortalAccountStatus(req.company, req.params.employeeId, req.body.status);
  return res.status(200).json({ data, message: 'Estado de cuenta actualizado correctamente.' });
}

export async function sendReset(req, res) {
  const data = await service.sendAdminPasswordReset(req.tenantPrisma, req.company, req.params.employeeId, getActor(req), req);
  return res.status(200).json({ data, message: 'Correo de recuperación de contraseña generado.' });
}

export async function listPayslips(req, res) {
  const result = await service.listPublishedPayslips(req.tenantPrisma, req.query);
  return res.status(200).json(result);
}

export async function publishPayslips(req, res) {
  const data = await service.publishPayslipsForPeriod(req.tenantPrisma, req.company, req.body, getActor(req), req);
  return res.status(200).json({
    data,
    message: `Se publicaron ${data.publishedCount} recibo(s) en el Portal (${data.skippedCount} ya publicados).`,
  });
}

export async function downloadPayslipPdf(req, res) {
  const file = await service.getPublishedPayslipPdfForAdmin(req.tenantPrisma, req.params.publicationId);
  return sendBinaryAttachment(res, { ...file, mimeType: 'application/pdf' });
}

export async function remindPayslips(req, res) {
  const data = await service.remindUnsignedPayslips(req.tenantPrisma, req.company, req.body.payrollPeriodId, req);
  return res.status(200).json({
    data,
    message: `Recordatorios enviados: ${data.sentCount} de ${data.pendingCount} recibo(s) pendientes de firma.`,
  });
}

export async function listNotifications(req, res) {
  const result = await service.listNotificationsAdmin(req.tenantPrisma, req.query);
  return res.status(200).json(result);
}

export async function uploadNotificationMedia(req, res) {
  const data = await service.uploadNotificationMediaAdmin(req.tenantPrisma, req.company, req.file, getActor(req));
  return res.status(201).json({ data, message: 'Imagen cargada correctamente.' });
}

export async function getNotificationMedia(req, res) {
  const file = await service.getNotificationMediaAdmin(req.tenantPrisma, req.params.mediaId);
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  return res.status(200).send(file.buffer);
}

export async function createNotification(req, res) {
  const data = await service.createPortalNotification(req.tenantPrisma, req.company, req.body, getActor(req), req);
  return res.status(201).json({
    data,
    message: `Notificación publicada para ${data.recipientCount} colaborador(es).`,
  });
}

export async function listNotificationRecipients(req, res) {
  const result = await service.getNotificationRecipients(req.tenantPrisma, req.params.id, req.query);
  return res.status(200).json(result);
}

export async function deleteNotification(req, res) {
  const data = await service.deletePortalNotification(req.tenantPrisma, req.params.id);
  return res.status(200).json({ data, message: 'Notificación eliminada correctamente.' });
}

export async function listDocuments(req, res) {
  const result = await service.listDocumentsAdmin(req.tenantPrisma, req.query, {
    companyRole: resolveEffectiveCompanyRole(req),
  });
  return res.status(200).json(result);
}

export async function getDocument(req, res) {
  const data = await service.getDocumentDetailAdmin(req.tenantPrisma, req.params.id, {
    companyRole: resolveEffectiveCompanyRole(req),
  });
  return res.status(200).json({ data });
}

export async function reviewDocument(req, res) {
  const data = await service.reviewDocumentSubmission(
    req.tenantPrisma,
    req.company,
    req.params.id,
    req.body,
    getActor(req),
    req
  );
  return res.status(200).json({ data, message: 'Resolución del envío registrada correctamente.' });
}

export async function downloadDocumentFile(req, res) {
  const file = await service.downloadDocumentFileAdmin(req.tenantPrisma, req.params.id, req.params.fileId, {
    companyRole: resolveEffectiveCompanyRole(req),
  });
  return sendBinaryAttachment(res, file);
}

export async function downloadDocumentReceipt(req, res) {
  const file = await service.getDocumentReceiptPdfAdmin(req.tenantPrisma, req.params.id, {
    companyRole: resolveEffectiveCompanyRole(req),
  });
  return sendBinaryAttachment(res, { ...file, mimeType: 'application/pdf' });
}

export async function getConfig(req, res) {
  const data = await service.getPortalConfig(req.tenantPrisma);
  return res.status(200).json({ data });
}

export async function updateConfig(req, res) {
  const data = await service.updatePortalConfig(req.tenantPrisma, req.body, getActor(req));
  return res.status(200).json({ data, message: 'Configuración del Portal guardada correctamente.' });
}

export async function testEmail(req, res) {
  const data = await service.sendTestPortalEmail(req.tenantPrisma, req.company, req.body.to);
  return res.status(200).json({
    data,
    message:
      data.status === 'SENT'
        ? 'Correo de prueba enviado exitosamente.'
        : data.status === 'DEV_LOGGED'
          ? 'SMTP no configurado: prueba registrada en modo desarrollo.'
          : `Falló el envío de prueba: ${data.errorMessage || 'Revisá la configuración SMTP'}`,
  });
}

export async function listEmailLogs(req, res) {
  const result = await service.listEmailLogsAdmin(req.tenantPrisma, req.query);
  return res.status(200).json(result);
}

export async function updateBranding(req, res) {
  const data = await service.updatePortalBranding(req.tenantPrisma, req.company, req.body, getActor(req));
  return res.status(200).json({ data, message: 'Diseño y marca del Portal guardados correctamente.' });
}

export async function uploadBrandingLogo(req, res) {
  const data = await service.uploadPortalBrandingLogo(req.tenantPrisma, req.company, req.file, getActor(req));
  return res.status(200).json({ data, message: 'Logo institucional actualizado correctamente.' });
}

export async function getBrandingLogo(req, res) {
  const file = await service.getPortalBrandingLogoAdmin(req.tenantPrisma);
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=300');
  return res.status(200).send(file.buffer);
}

export async function deleteBrandingLogo(req, res) {
  const data = await service.deletePortalBrandingLogo(req.tenantPrisma, req.company, getActor(req));
  return res.status(200).json({ data, message: 'Logo eliminado correctamente.' });
}

export async function resetBranding(req, res) {
  const data = await service.resetPortalBranding(req.tenantPrisma, req.company, req.body || {}, getActor(req));
  return res.status(200).json({ data, message: 'Diseño restablecido al estilo predeterminado.' });
}
