import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { resolveTenant } from '../../middlewares/tenant.middleware.js';
import { requireCompanyRole } from '../../middlewares/rbac.middleware.js';
import { disciplinaryJsonParser } from '../../middlewares/largeBodyParser.js';
import * as disciplinaryController from './disciplinary.controller.js';

const router = Router();

router.use(authenticate, resolveTenant);

const canOperate = requireCompanyRole('ADMIN', 'OPERATOR');

// 1. ABM de Tipos de Incidentes
router.get('/incident-types', disciplinaryController.getIncidentTypes);
router.post('/incident-types', canOperate, disciplinaryController.createIncidentType);
router.put('/incident-types/:id', canOperate, disciplinaryController.updateIncidentType);
router.patch('/incident-types/:id', canOperate, disciplinaryController.updateIncidentType);
router.delete('/incident-types/:id', canOperate, disciplinaryController.deleteIncidentType);

// 2. ABM de Tipos de Sanciones
router.get('/sanction-types', disciplinaryController.getSanctionTypes);
router.post('/sanction-types', canOperate, disciplinaryController.createSanctionType);
router.put('/sanction-types/:id', canOperate, disciplinaryController.updateSanctionType);
router.patch('/sanction-types/:id', canOperate, disciplinaryController.updateSanctionType);
router.delete('/sanction-types/:id', canOperate, disciplinaryController.deleteSanctionType);

// 3. Novedades: Registro de Incidentes
router.get('/incidents', disciplinaryController.getIncidents);
router.get('/incidents/:id', disciplinaryController.getIncidentById);
router.post('/incidents', canOperate, disciplinaryJsonParser, disciplinaryController.createIncident);
router.put('/incidents/:id', canOperate, disciplinaryJsonParser, disciplinaryController.updateIncident);
router.patch('/incidents/:id', canOperate, disciplinaryJsonParser, disciplinaryController.updateIncident);
router.delete('/incidents/:id', canOperate, disciplinaryController.deleteIncident);

// 4. Novedades: Registro de Sanciones
router.get('/sanctions', disciplinaryController.getSanctions);
router.get('/sanctions/:id', disciplinaryController.getSanctionById);
router.post('/sanctions', canOperate, disciplinaryJsonParser, disciplinaryController.createSanction);
router.put('/sanctions/:id', canOperate, disciplinaryJsonParser, disciplinaryController.updateSanction);
router.patch('/sanctions/:id', canOperate, disciplinaryJsonParser, disciplinaryController.updateSanction);
router.delete('/sanctions/:id', canOperate, disciplinaryController.deleteSanction);

// 5. Historial por Empleado y PDF A4
router.get('/employees/:employeeId/history', disciplinaryController.getEmployeeHistory);
router.get('/employees/:employeeId/history/pdf', disciplinaryController.downloadEmployeeHistoryPdf);

// 6. Emisión y Exportación PDF A4 de Informes (1 al 4)
router.post('/reports/execute', disciplinaryController.executeReport);
router.post('/reports/export/pdf', disciplinaryController.exportReportPdf);

export default router;
