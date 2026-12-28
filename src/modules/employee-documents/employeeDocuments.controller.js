import { pipeline } from 'stream/promises';
import * as service from './employeeDocuments.service.js';
import { employeeDocMetadataSchema } from './employeeDocuments.validation.js';
import { resolveEffectiveCompanyRole } from '../../utils/roleAccess.js';
import { buildContentDisposition } from '../../utils/httpHeaders.js';

export async function listDocumentTypes(req, res) {
  const search = req.query.search ? String(req.query.search) : '';
  const onlyGlobal = req.query.onlyGlobal === 'true';
  const data = await service.listDocumentTypes(req.tenantPrisma, { search, onlyGlobal });
  return res.json({ status: 'ok', data });
}

export async function createDocumentType(req, res) {
  const data = await service.createDocumentType(req.tenantPrisma, req.body);
  return res.status(201).json({ status: 'ok', data });
}

export async function updateDocumentType(req, res) {
  const data = await service.updateDocumentType(req.tenantPrisma, req.params.id, req.body);
  return res.json({ status: 'ok', data });
}

export async function deleteDocumentType(req, res) {
  await service.deleteDocumentType(req.tenantPrisma, req.params.id);
  return res.json({ status: 'ok', message: 'Tipo de documentación dado de baja correctamente.' });
}

export async function listEmployeeDocuments(req, res) {
  const expiringDays = req.query.expiringDays ? Number(req.query.expiringDays) : undefined;
  const data = await service.listEmployeeDocuments(req.tenantPrisma, req.params.id, {
    expiringDays,
    companyRole: resolveEffectiveCompanyRole(req),
  });
  return res.status(200).json({ status: 'ok', data });
}

export async function upsertEmployeeDocument(req, res) {
  const parsed = employeeDocMetadataSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstMsg = parsed.error.issues?.[0]?.message || 'Datos documentales inválidos.';
    return res.status(400).json({ error: { message: firstMsg, status: 400 } });
  }
  const actor = {
    userId: req.user?.id || req.user?.userId || null,
    email: req.user?.email || null,
    fullName: `${req.user?.firstName || ''} ${req.user?.lastName || ''}`.trim() || req.user?.email || 'RR.HH.',
  };
  const data = await service.upsertEmployeeDocument(
    req.tenantPrisma,
    req.company,
    req.params.id,
    parsed.data,
    req.file || null,
    actor
  );
  return res.status(201).json({ status: 'ok', data });
}

export async function deleteEmployeeDocument(req, res) {
  const actor = {
    userId: req.user?.id || req.user?.userId || null,
    email: req.user?.email || null,
  };
  await service.deleteEmployeeDocument(req.tenantPrisma, req.params.id, req.params.docId, actor);
  return res.json({ status: 'ok', message: 'Documentación dada de baja del legajo.' });
}

export async function downloadEmployeeDocumentFile(req, res) {
  const actorRole = resolveEffectiveCompanyRole(req);
  const fileData = await service.downloadEmployeeDocumentFile(
    req.tenantPrisma,
    req.params.id,
    req.params.docId,
    actorRole
  );
  res.setHeader('Content-Type', fileData.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Disposition',
    buildContentDisposition(
      req.query.download === '1' ? 'attachment' : 'inline',
      fileData.originalFileName,
      fileData.mimeType
    )
  );
  if (fileData.stream) {
    if (Number.isFinite(fileData.sizeBytes) && fileData.sizeBytes >= 0) {
      res.setHeader('Content-Length', String(fileData.sizeBytes));
    }
    await pipeline(fileData.stream, res);
    return;
  }
  return res.send(fileData.buffer);
}

export async function getComplianceReport(req, res) {
  const data = await service.getComplianceReport(req.tenantPrisma, req.query, {
    companyRole: resolveEffectiveCompanyRole(req),
  });
  return res.json({ status: 'ok', data });
}

export async function downloadComplianceReportPdf(req, res) {
  const pdfBuffer = await service.generateComplianceReportPdf(req.tenantPrisma, req.company, req.query, {
    companyRole: resolveEffectiveCompanyRole(req),
  });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', 'attachment; filename="informe-documentacion-puestos.pdf"');
  return res.send(pdfBuffer);
}

export async function notifyEmployeesForDocuments(req, res) {
  const actor = {
    userId: req.user?.id || req.user?.userId || null,
    email: req.user?.email || null,
    fullName: `${req.user?.firstName || ''} ${req.user?.lastName || ''}`.trim() || req.user?.email || 'RR.HH.',
  };
  const data = await service.notifyEmployeesForDocuments(req.tenantPrisma, req.company, req.body, actor, req);
  return res.json({ status: 'ok', data });
}
