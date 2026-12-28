import { Router } from 'express';
import multer from 'multer';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { resolveTenant } from '../../middlewares/tenant.middleware.js';
import { requireCompanyRole } from '../../middlewares/rbac.middleware.js';
import { validate } from '../../middlewares/validate.js';
import { MAX_PORTAL_FILE_SIZE_BYTES } from '../../services/portalStorage.service.js';
import * as controller from './employeeDocuments.controller.js';
import {
  complianceReportQuerySchema,
  createDocumentTypeSchema,
  documentTypeIdParamSchema,
  notifyDocumentsSchema,
  updateDocumentTypeSchema,
} from './employeeDocuments.validation.js';

const uploadDocFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PORTAL_FILE_SIZE_BYTES, files: 1 },
});

function handleSingleFileUpload(req, res, next) {
  uploadDocFile.single('file')(req, res, (err) => {
    if (err) {
      err.status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      if (err.code === 'LIMIT_FILE_SIZE') err.message = 'El archivo supera el máximo permitido de 10 MB.';
      return next(err);
    }
    return next();
  });
}

const canView = requireCompanyRole('ADMIN', 'OPERATOR', 'VIEWER');
const canOperate = requireCompanyRole('ADMIN', 'OPERATOR');
const canAdmin = requireCompanyRole('ADMIN');

// 1) /api/v1/document-types
export const documentTypesRouter = Router();
documentTypesRouter.use(authenticate, resolveTenant);
documentTypesRouter.get('/', canView, controller.listDocumentTypes);
documentTypesRouter.post('/', canOperate, validate(createDocumentTypeSchema), controller.createDocumentType);
documentTypesRouter.put('/:id', canOperate, validate(updateDocumentTypeSchema), controller.updateDocumentType);
documentTypesRouter.delete('/:id', canAdmin, validate(documentTypeIdParamSchema), controller.deleteDocumentType);

// 2) /api/v1/document-reports
export const documentReportsRouter = Router();
documentReportsRouter.use(authenticate, resolveTenant);
documentReportsRouter.get('/compliance', canView, validate(complianceReportQuerySchema), controller.getComplianceReport);
documentReportsRouter.get('/compliance/pdf', canView, validate(complianceReportQuerySchema), controller.downloadComplianceReportPdf);
documentReportsRouter.post('/notify', canOperate, validate(notifyDocumentsSchema), controller.notifyEmployeesForDocuments);

// 3) Montado bajo /api/v1/employees/:id/documents
export const employeeDocumentsRouter = Router({ mergeParams: true });
employeeDocumentsRouter.get('/', canView, controller.listEmployeeDocuments);
employeeDocumentsRouter.post('/', canOperate, handleSingleFileUpload, controller.upsertEmployeeDocument);
employeeDocumentsRouter.put('/:docId', canOperate, handleSingleFileUpload, controller.upsertEmployeeDocument);
employeeDocumentsRouter.delete('/:docId', canAdmin, controller.deleteEmployeeDocument);
employeeDocumentsRouter.get('/:docId/file', canView, controller.downloadEmployeeDocumentFile);
