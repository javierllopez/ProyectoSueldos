import { registerPersonnelCatalogCoreMethods } from './personnel/catalogAndCore.js?v=personnel-3.3';
import { registerPersonnelEmployeesMethods } from './personnel/employeesAndConcepts.js?v=personnel-3.3';
import { registerPersonnelOrgMethods } from './personnel/orgStructure.js?v=personnel-3.3';
import { registerPersonnelAffiliationsMassMethods } from './personnel/affiliationsAndMass.js?v=personnel-3.3';
import { registerPersonnelCareerHistoryMethods } from './personnel/careerHistory.js?v=personnel-3.4';

export function registerPersonnelMethods(proto) {
  registerPersonnelCatalogCoreMethods(proto);
  registerPersonnelEmployeesMethods(proto);
  registerPersonnelOrgMethods(proto);
  registerPersonnelAffiliationsMassMethods(proto);
  registerPersonnelCareerHistoryMethods(proto);
}
