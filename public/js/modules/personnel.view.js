import { registerPersonnelCatalogCoreMethods } from './personnel/catalogAndCore.js?v=personnel-3.9';
import { registerPersonnelEmployeesMethods } from './personnel/employeesAndConcepts.js?v=personnel-4.2';
import { registerPersonnelOrgMethods } from './personnel/orgStructure.js?v=personnel-4.2';
import { registerPersonnelAffiliationsMassMethods } from './personnel/affiliationsAndMass.js?v=personnel-3.6';
import { registerPersonnelCareerHistoryMethods } from './personnel/careerHistory.js?v=personnel-3.8';
import { registerPersonnelDocumentsMethods } from './personnel/documentsAndCompliance.js?v=personnel-1.5';

export function registerPersonnelMethods(proto) {
  registerPersonnelCatalogCoreMethods(proto);
  registerPersonnelEmployeesMethods(proto);
  registerPersonnelOrgMethods(proto);
  registerPersonnelAffiliationsMassMethods(proto);
  registerPersonnelCareerHistoryMethods(proto);
  registerPersonnelDocumentsMethods(proto);
}
