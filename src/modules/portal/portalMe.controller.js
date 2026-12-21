import * as service from './portalMe.service.js';
import { setPortalRefreshTokenCookie } from '../../utils/cookies.js';

function sendBinaryAttachment(res, { buffer, fileName, mimeType }) {
  const safeName = String(fileName || 'archivo').replace(/[\r\n"]/g, '_');
  res.setHeader('Content-Type', mimeType || 'application/octet-stream');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  return res.status(200).send(buffer);
}

export async function profile(req, res) {
  const data = await service.getPortalProfile(req.tenantPrisma, req.portalUser);
  return res.status(200).json({ data });
}

export async function getBrandingLogo(req, res) {
  const file = await service.getMyBrandingLogo(req.tenantPrisma);
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=300');
  return res.status(200).send(file.buffer);
}

export async function switchCompany(req, res) {
  const result = await service.switchPortalCompany(req.portalUser, req.body.portalAccountId, {
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
  });
  const { refreshToken, refreshMaxAgeMs, ...publicData } = result;
  setPortalRefreshTokenCookie(res, refreshToken, refreshMaxAgeMs);
  return res.status(200).json({ data: publicData, message: 'Empresa cambiada correctamente.' });
}

export async function changePassword(req, res) {
  const result = await service.changePortalPassword(req.portalUser, req.body);
  return res.status(200).json({ message: result.message });
}

export async function listPayslips(req, res) {
  const result = await service.listMyPayslips(req.tenantPrisma, req.portalUser, req.query);
  return res.status(200).json(result);
}

export async function getPayslip(req, res) {
  const data = await service.getMyPayslipDetail(req.tenantPrisma, req.portalUser, req.params.id);
  return res.status(200).json({ data });
}

export async function downloadPayslipPdf(req, res) {
  const file = await service.downloadMyPayslipPdf(req.tenantPrisma, req.portalUser, req.params.id);
  return sendBinaryAttachment(res, { ...file, mimeType: 'application/pdf' });
}

export async function signPayslip(req, res) {
  const data = await service.signMyPayslip(req.tenantPrisma, req.portalUser, req.params.id, req.body, {
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
  });
  return res.status(200).json({
    data,
    message: req.body.conformity
      ? 'Recibo firmado electrónicamente en conformidad.'
      : 'Recibo recibido y firmado en disconformidad con tus observaciones registradas.',
  });
}

export async function listNotifications(req, res) {
  const result = await service.listMyNotifications(req.tenantPrisma, req.portalUser, req.query);
  return res.status(200).json(result);
}

export async function getNotificationMedia(req, res) {
  const file = await service.getMyNotificationMedia(req.tenantPrisma, req.portalUser, req.params.mediaId);
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  return res.status(200).send(file.buffer);
}

export async function markRead(req, res) {
  const data = await service.markNotificationRead(req.tenantPrisma, req.portalUser, req.params.id);
  return res.status(200).json({ data });
}

export async function ackNotification(req, res) {
  const data = await service.acknowledgeNotification(req.tenantPrisma, req.portalUser, req.params.id, {
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
  });
  return res.status(200).json({ data, message: 'Acuse de lectura registrado correctamente.' });
}

export async function listDocuments(req, res) {
  const result = await service.listMyDocuments(req.tenantPrisma, req.portalUser, req.query);
  return res.status(200).json(result);
}

export async function createDocument(req, res) {
  const data = await service.createMyDocumentSubmission(req.tenantPrisma, req.company, req.portalUser, {
    body: req.body,
    files: req.files || [],
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
    req,
  });
  return res.status(201).json({
    data,
    message: `Documentación registrada fehacientemente con código ${data.trackingCode}.`,
  });
}

export async function downloadDocumentReceipt(req, res) {
  const file = await service.downloadMyDocumentReceiptPdf(req.tenantPrisma, req.portalUser, req.params.id);
  return sendBinaryAttachment(res, { ...file, mimeType: 'application/pdf' });
}

export async function downloadDocumentFile(req, res) {
  const file = await service.downloadMyDocumentFile(req.tenantPrisma, req.portalUser, req.params.id, req.params.fileId);
  return sendBinaryAttachment(res, file);
}
