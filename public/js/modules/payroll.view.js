import { registerPayrollPeriodsCalcMethods } from './payroll/periodsAndCalculation.js?v=payroll-5.7';
import { registerPayrollNoveltiesMethods } from './payroll/noveltiesAndBatch.js?v=payroll-5.7';
import { registerPayrollSlipsMethods } from './payroll/paySlipsAndPrint.js?v=payroll-5.6';
import { registerPayrollLsdMethods } from './payroll/lsdExportUi.js?v=payroll-5.6';
import { registerFinalSettlementAssistantMethods } from './payroll/finalSettlementAssistant.js?v=payroll-5.6';
import { registerRetroactiveSettlementMethods } from './payroll/retroactiveSettlements.js?v=payroll-5.6';

export function registerPayrollMethods(proto) {
  registerPayrollPeriodsCalcMethods(proto);
  registerPayrollNoveltiesMethods(proto);
  registerPayrollSlipsMethods(proto);
  registerPayrollLsdMethods(proto);
  registerFinalSettlementAssistantMethods(proto);
  registerRetroactiveSettlementMethods(proto);
}
