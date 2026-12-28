import { Router } from 'express';
import * as payrollController from './payroll.controller.js';
import * as salaryScaleController from './salaryScale.controller.js';
import { validate } from '../../middlewares/validate.js';
import {
  createFiscalPeriodSchema,
  createPeriodSchema,
  calculatePeriodSchema,
  updateSettingsSchema,
  createConceptSchema,
  updateConceptSchema,
  createPayrollMatrixSchema,
  updatePayrollMatrixSchema,
  createPayrollFixedValueSchema,
  updatePayrollFixedValueSchema,
  createPeriodNoveltySchema,
  batchPeriodNoveltiesSchema,
  calculateBatchSchema,
  updatePaySlipWorkedDaysSchema,
  closePeriodSchema,
  createSettlementTypeSchema,
  updateSettlementTypeSchema,
  finalSettlementPreviewSchema,
  finalSettlementApplySchema,
  retroactivePreviewSchema,
  retroactiveApplySchema,
  simulateEmployeePaySlipSchema,
  debugFormulaSchema,
  bankAccreditationPreviewSchema,
  bankAccreditationExportSchema,
} from './payroll.validation.js';
import {
  createSalaryScaleSchema,
  updateSalaryScaleSchema,
  massScaleIncreaseSchema,
} from './salaryScale.validation.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { resolveTenant } from '../../middlewares/tenant.middleware.js';
import { requireCompanyRole } from '../../middlewares/rbac.middleware.js';
import { largeJsonParser } from '../../middlewares/largeBodyParser.js';

const router = Router();

// Todas las rutas de liquidación requieren autenticación y resolución de tenant activo
router.use(authenticate);
router.use(resolveTenant);

// --- Períodos Fiscales (Mensuales) ---
router.get('/fiscal-periods', payrollController.listFiscalPeriods);
router.get('/fiscal-periods/active', payrollController.getActiveFiscalPeriod);
router.post(
  '/fiscal-periods',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(createFiscalPeriodSchema),
  payrollController.createFiscalPeriod
);
router.get(
  '/fiscal-periods/:id/close-preview',
  requireCompanyRole('ADMIN'),
  payrollController.getFiscalPeriodClosePreview
);
router.post(
  '/fiscal-periods/:id/close',
  requireCompanyRole('ADMIN'),
  validate(closePeriodSchema),
  payrollController.closeFiscalPeriod
);
router.get('/fiscal-periods/:id/summary', payrollController.getFiscalPeriodConceptsSummary);
router.get(
  '/fiscal-periods/:id/variance-audit',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  payrollController.getFiscalPeriodVarianceAudit
);

// --- Liquidaciones Individuales ---
router.get('/periods', payrollController.getPeriods);
router.post(
  '/periods',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(createPeriodSchema),
  payrollController.createPeriod
);
router.get('/periods/:id', payrollController.getPeriodById);
router.patch(
  '/periods/:id',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(createPeriodSchema.partial()),
  payrollController.updatePeriod
);
router.get(
  '/periods/:id/close-preview',
  requireCompanyRole('ADMIN'),
  payrollController.getPeriodClosePreview
);
router.post(
  '/periods/:id/close',
  requireCompanyRole('ADMIN'),
  validate(closePeriodSchema),
  payrollController.closePeriod
);
router.get('/closing-audits', payrollController.listClosingAudits);
router.delete(
  '/periods/:id',
  requireCompanyRole('ADMIN'),
  payrollController.deletePeriod
);
router.get('/periods/:id/summary', payrollController.getPeriodConceptsSummary);
router.get(
  '/periods/:id/variance-audit',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  payrollController.getPeriodVarianceAudit
);

// --- Novedades de Período (No Persistentes) ---
router.get('/periods/:id/novelties', payrollController.getPeriodNovelties);
router.get(
  '/periods/:id/novelties/carryover-source',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  payrollController.getCarryoverSourceNovelties
);
router.post(
  '/periods/:id/novelties',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(createPeriodNoveltySchema),
  payrollController.upsertPeriodNovelty
);
router.delete(
  '/periods/:id/novelties/:noveltyId',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  payrollController.deletePeriodNovelty
);
router.post(
  '/periods/:id/novelties/batch',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  largeJsonParser,
  validate(batchPeriodNoveltiesSchema),
  payrollController.batchPeriodNovelties
);

// --- Cálculo de Nómina / Liquidación (General, Individual y Lote) ---
router.post(
  '/periods/:id/calculate',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(calculatePeriodSchema),
  payrollController.calculatePeriod
);
router.post(
  '/periods/:id/calculate-single/:employeeId',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  payrollController.calculateSingleEmployee
);
router.post(
  '/periods/:id/simulate-employee/:employeeId',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(simulateEmployeePaySlipSchema),
  payrollController.simulateEmployeePaySlip
);
router.post(
  '/periods/:id/calculate-batch',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(calculateBatchSchema),
  payrollController.calculateBatchEmployees
);

// --- Asistente de Liquidación Final y Egresos (PROP-03) ---
router.post(
  '/periods/:id/final-assistant/preview',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(finalSettlementPreviewSchema),
  payrollController.previewFinalSettlement
);
router.post(
  '/periods/:id/final-assistant/apply',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(finalSettlementApplySchema),
  payrollController.applyFinalSettlement
);

// --- Liquidador Automático de Retroactivos Paritarios (PROP-07) ---
router.post(
  '/retroactives/preview',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(retroactivePreviewSchema),
  payrollController.previewRetroactiveSettlement
);
router.post(
  '/retroactives/apply',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(retroactiveApplySchema),
  payrollController.applyRetroactiveSettlement
);
router.get(
  '/retroactives/runs',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  payrollController.listRetroactiveRuns
);

// --- Recibos de Sueldo ---
router.get('/periods/:periodId/slips', payrollController.getPaySlips);
router.get('/periods/:periodId/slips-batch-print', payrollController.getBatchPaySlipsForPrint);
router.get('/slips/:slipId', payrollController.getPaySlipDetail);
router.patch(
  '/slips/:slipId/worked-days',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(updatePaySlipWorkedDaysSchema),
  payrollController.updatePaySlipWorkedDays
);
router.delete(
  '/slips/:slipId',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  payrollController.deletePaySlip
);

// --- Parámetros y Alícuotas Patronales ---
router.get('/settings', payrollController.getPayrollSettings);
router.patch(
  '/settings',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(updateSettingsSchema),
  payrollController.updatePayrollSettings
);

// --- Catálogo y Fórmulas de Conceptos ---
router.get('/concepts', payrollController.getConcepts);
router.post(
  '/concepts',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(createConceptSchema),
  payrollController.createConcept
);
router.post(
  '/concepts/validate-formula',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  payrollController.validateFormula
);
router.post(
  '/concepts/debug-formula',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(debugFormulaSchema),
  payrollController.debugConceptFormula
);
router.put(
  '/concepts/:id',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(updateConceptSchema),
  payrollController.updateConcept
);
router.patch(
  '/concepts/:id',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(updateConceptSchema),
  payrollController.updateConcept
);
router.delete(
  '/concepts/:id',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  payrollController.deleteConcept
);

// --- Matrices de Liquidación (Lookup Matrices) ---
router.get('/matrices', payrollController.getPayrollMatrices);
router.post(
  '/matrices',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(createPayrollMatrixSchema),
  payrollController.createPayrollMatrix
);
router.get('/matrices/:id', payrollController.getPayrollMatrixById);
router.put(
  '/matrices/:id',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(updatePayrollMatrixSchema),
  payrollController.updatePayrollMatrix
);
router.patch(
  '/matrices/:id',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(updatePayrollMatrixSchema),
  payrollController.updatePayrollMatrix
);
router.delete(
  '/matrices/:id',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  payrollController.deletePayrollMatrix
);

// --- Valores Globales Fijos (Constantes de Liquidación) ---
router.get('/fixed-values', payrollController.getPayrollFixedValues);
router.post(
  '/fixed-values',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(createPayrollFixedValueSchema),
  payrollController.createPayrollFixedValue
);
router.get('/fixed-values/:id', payrollController.getPayrollFixedValueById);
router.put(
  '/fixed-values/:id',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(updatePayrollFixedValueSchema),
  payrollController.updatePayrollFixedValue
);
router.patch(
  '/fixed-values/:id',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(updatePayrollFixedValueSchema),
  payrollController.updatePayrollFixedValue
);
router.delete(
  '/fixed-values/:id',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  payrollController.deletePayrollFixedValue
);

// --- Nóminas y Escalas Salariales (Sueldos Básicos) ---
router.get('/salary-scales', salaryScaleController.list);
router.post(
  '/salary-scales/sync',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  salaryScaleController.sync
);
router.post(
  '/salary-scales',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(createSalaryScaleSchema),
  salaryScaleController.create
);
router.get('/salary-scales/:id', salaryScaleController.getById);
router.put(
  '/salary-scales/:id',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(updateSalaryScaleSchema),
  salaryScaleController.update
);
router.patch(
  '/salary-scales/:id',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(updateSalaryScaleSchema),
  salaryScaleController.update
);
router.delete(
  '/salary-scales/:id',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  salaryScaleController.remove
);
router.post(
  '/salary-scales/mass-increase/preview',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(massScaleIncreaseSchema),
  salaryScaleController.previewMassIncrease
);
router.post(
  '/salary-scales/mass-increase/apply',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(massScaleIncreaseSchema),
  salaryScaleController.applyMassIncrease
);

// --- Tipos de Liquidación (ABM) ---
router.get('/settlement-types', payrollController.getSettlementTypes);
router.post(
  '/settlement-types',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(createSettlementTypeSchema),
  payrollController.createSettlementType
);
router.put(
  '/settlement-types/:id',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(updateSettlementTypeSchema),
  payrollController.updateSettlementType
);
router.patch(
  '/settlement-types/:id',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(updateSettlementTypeSchema),
  payrollController.updateSettlementType
);
router.delete(
  '/settlement-types/:id',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  payrollController.deleteSettlementType
);

// --- Exportación y Validación Libro de Sueldos Digital (ARCA) ---
router.get('/lsd/concepts', payrollController.exportLsdConcepts);
router.get('/periods/:periodId/lsd/payroll', payrollController.exportLsdPayroll);
router.get('/periods/:periodId/lsd/validate', payrollController.validateLsd);

// --- Libro de Sueldos Digital Unificado Mensual (ARCA) ---
router.get('/lsd/monthly-periods', payrollController.getMonthlyLsdPeriods);
router.get('/lsd/monthly/:year/:month/preview', payrollController.getMonthlyLsdPreview);
router.get('/lsd/monthly/:year/:month/validate', payrollController.validateMonthlyLsd);
router.get('/lsd/monthly/:year/:month/export', payrollController.exportMonthlyLsdPayroll);

// --- Acreditación Bancaria de Haberes (Multibanco e Interbanking — PROP-13) ---
router.post(
  '/bank-accreditation/preview',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(bankAccreditationPreviewSchema),
  payrollController.previewBankAccreditation
);
router.post(
  '/bank-accreditation/export',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  validate(bankAccreditationExportSchema),
  payrollController.exportBankAccreditation
);
router.get(
  '/bank-accreditation/batches',
  requireCompanyRole('ADMIN', 'OPERATOR'),
  payrollController.listBankAccreditationBatches
);

export default router;
