import { Router } from 'express';
import authRoutes from '../modules/auth/auth.routes.js';
import companyRoutes from '../modules/companies/company.routes.js';
import userRoutes from '../modules/users/user.routes.js';
import employeeRoutes from '../modules/employees/employee.routes.js';
import organizationRoutes from '../modules/organization/organization.routes.js';
import affiliationRoutes from '../modules/affiliations/affiliation.routes.js';
import kinshipRoutes from '../modules/kinships/kinship.routes.js';
import claeRoutes from '../modules/clae/clae.routes.js';
import payrollRoutes from '../modules/payroll/payroll.routes.js';
import embargoRoutes from '../modules/embargoes/embargo.routes.js';
import incomeTaxRoutes from '../modules/income-tax/incomeTax.routes.js';
import reportsRoutes from '../modules/reports/reports.routes.js';
import disciplinaryRoutes from '../modules/disciplinary/disciplinary.routes.js';
import portalAuthRoutes from '../modules/portal/portalAuth.routes.js';
import portalMeRoutes from '../modules/portal/portalMe.routes.js';
import portalAdminRoutes from '../modules/portal/portalAdmin.routes.js';
import demoRequestRoutes from '../modules/public/demoRequest.routes.js';
import {
  documentTypesRouter,
  documentReportsRouter,
} from '../modules/employee-documents/employeeDocuments.routes.js';

const router = Router();

// Estado y verificación de salud de la API
router.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'Nómina Activa API',
    version: '1.0.0',
  });
});

// Módulos de dominio
router.use('/auth', authRoutes);
router.use('/companies', companyRoutes);
router.use('/users', userRoutes);
router.use('/employees', employeeRoutes);
router.use('/clae', claeRoutes);
router.use('/payroll', payrollRoutes);
router.use('/embargoes', embargoRoutes);
router.use('/income-tax', incomeTaxRoutes);
router.use('/reports', reportsRoutes);
router.use('/disciplinary', disciplinaryRoutes);
router.use('/portal-admin', portalAdminRoutes);
router.use('/portal/auth', portalAuthRoutes);
router.use('/portal/me', portalMeRoutes);
router.use('/public/demo-requests', demoRequestRoutes);
router.use('/document-types', documentTypesRouter);
router.use('/document-reports', documentReportsRouter);
router.use('/', organizationRoutes);
router.use('/', affiliationRoutes);
router.use('/', kinshipRoutes);

export default router;
