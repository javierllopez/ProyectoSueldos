import { registerPayrollPeriodsCalcMethods } from './payroll/periodsAndCalculation.js?v=payroll-5.15';
import { registerPayrollNoveltiesMethods } from './payroll/noveltiesAndBatch.js?v=payroll-5.10';
import { registerPayrollSlipsMethods } from './payroll/paySlipsAndPrint.js?v=payroll-5.13';
import { registerPayrollLsdMethods } from './payroll/lsdExportUi.js?v=payroll-5.11';
import { registerFinalSettlementAssistantMethods } from './payroll/finalSettlementAssistant.js?v=payroll-5.6';
import { registerRetroactiveSettlementMethods } from './payroll/retroactiveSettlements.js?v=payroll-5.6';
import { registerPayrollVarianceAuditMethods } from './payroll/varianceAudit.js?v=payroll-5.8';
import { registerPayrollSimulatorMethods } from './payroll/simulatorAndDebugger.js?v=payroll-5.11';
import { registerPayrollBankAccreditationMethods } from './payroll/bankAccreditation.js?v=payroll-5.13';

export function registerPayrollMethods(proto) {
  registerPayrollPeriodsCalcMethods(proto);
  registerPayrollNoveltiesMethods(proto);
  registerPayrollSlipsMethods(proto);
  registerPayrollLsdMethods(proto);
  registerFinalSettlementAssistantMethods(proto);
  registerRetroactiveSettlementMethods(proto);
  registerPayrollVarianceAuditMethods(proto);
  registerPayrollSimulatorMethods(proto);
  registerPayrollBankAccreditationMethods(proto);
}
