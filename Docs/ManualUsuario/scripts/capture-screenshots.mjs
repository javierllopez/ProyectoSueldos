import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { chromium } = require('../../../node_modules/playwright/index.js');

const ROOT_DIR = path.resolve(import.meta.dirname, '../../..');
const OUT_DIR = path.resolve(ROOT_DIR, 'Docs/ManualUsuario/public/img/screens');
const BASE_URL = process.env.MANUAL_APP_URL || 'http://localhost:3000';

// Datos 100% sintéticos y ficticios — Ley 25.326 (Cero datos reales)
const DEMO_USER = {
  id: 'usr-demo-1',
  firstName: 'Sofía',
  lastName: 'Martínez',
  email: 'demo@estudiomodelo.example',
  role: 'OWNER',
  isActive: true,
  account: { id: 'acc-demo-1', name: 'Estudio Contable Modelo' },
};

const DEMO_COMPANIES = [
  {
    id: 'comp-demo-1',
    name: 'Empresa Demo S.A.',
    legalName: 'Empresa Demo S.A.',
    cuit: '30-71000001-9',
    activityCode: '620100',
    isActive: true,
    employeeCount: 4,
    address: 'Av. Corrientes 1250, Piso 4',
    city: 'Ciudad Autónoma de Buenos Aires',
    province: 'CABA',
    postalCode: 'C1043AAZ',
    phone: '+54 11 4000-1000',
    email: 'rrhh@empresademo.example',
    employerType: 'PRIVADO_PYME',
    zoneCode: '01',
    bankName: 'Banco de la Nación Argentina',
    bankCbu: '0110599520000001234561',
    bankAccountNumber: '0000123456/1',
    bankBranchCode: '0599',
    bankAgreementCode: 'CONV001',
  },
  {
    id: 'comp-demo-2',
    name: 'Comercial Ejemplo S.R.L.',
    legalName: 'Comercial Ejemplo S.R.L.',
    cuit: '30-72000002-7',
    activityCode: '469090',
    isActive: true,
    employeeCount: 12,
    city: 'Rosario',
    province: 'Santa Fe',
  },
];

const DEMO_USERS = [
  DEMO_USER,
  {
    id: 'usr-demo-2',
    firstName: 'Martín',
    lastName: 'Rodríguez',
    email: 'liquidador@estudiomodelo.example',
    role: 'ADMIN',
    isActive: true,
  },
  {
    id: 'usr-demo-3',
    firstName: 'Valentina',
    lastName: 'López',
    email: 'asistente@estudiomodelo.example',
    role: 'OPERATOR',
    isActive: true,
  },
];

const DEMO_DEPARTMENTS = [
  { id: 'dep-1', code: 'ADM', name: 'Administración y Finanzas', _count: { employees: 2 } },
  { id: 'dep-2', code: 'OPE', name: 'Operaciones y Logística', _count: { employees: 2 } },
];

const DEMO_JOB_POSITIONS = [
  { id: 'pos-1', code: '001', name: 'Analista Contable Sr.', cctCode: '0130/75', categoryCode: 'ADM_A', _count: { employees: 2 } },
  { id: 'pos-2', code: '002', name: 'Operario Especializado', cctCode: '0130/75', categoryCode: 'MAEST_A', _count: { employees: 2 } },
];

const DEMO_WORK_SHIFTS = [
  {
    id: 'sh-1',
    name: 'Jornada Completa Lunes a Viernes',
    weeklyHours: 45,
    dailyHours: 9,
    cycleType: 'WEEKLY',
    isNightShift: false,
    _count: { employees: 4 },
    details: [
      { dayOfWeek: 1, startTime: '09:00', endTime: '18:00', breakMinutes: 60 },
      { dayOfWeek: 2, startTime: '09:00', endTime: '18:00', breakMinutes: 60 },
      { dayOfWeek: 3, startTime: '09:00', endTime: '18:00', breakMinutes: 60 },
      { dayOfWeek: 4, startTime: '09:00', endTime: '18:00', breakMinutes: 60 },
      { dayOfWeek: 5, startTime: '09:00', endTime: '18:00', breakMinutes: 60 },
    ],
  },
];

const DEMO_HEALTH_INSURANCES = [
  { id: 'hi-1', code: '126205', name: 'OSECAC — Obra Social de Empleados de Comercio', _count: { employees: 3 } },
  { id: 'hi-2', code: '115404', name: 'OSDEPYM — Emp. y Profesionales', _count: { employees: 1 } },
];

const DEMO_UNIONS = [
  { id: 'un-1', code: 'SEC', name: 'Sindicato de Empleados de Comercio (FAECyS)', _count: { employees: 4 } },
];

const DEMO_MUTUALS = [
  { id: 'mu-1', code: 'AME', name: 'Asociación Mutual Mercantil Ejemplo', _count: { employees: 2 } },
];

const DEMO_KINSHIPS = [
  { id: 'kin-1', code: '01', name: 'Cónyuge / Conviviente', arcaCode: '01', deductibleIncomeTax: true },
  { id: 'kin-2', code: '03', name: 'Hijo/a menor de 18 años', arcaCode: '03', deductibleIncomeTax: true },
];

const DEMO_EMPLOYEES = [
  {
    id: 'emp-1',
    fileNumber: '1001',
    firstName: 'Juan Carlos',
    lastName: 'Pérez',
    cuil: '20-30000001-3',
    dni: '30000001',
    status: 'ACTIVE',
    hireDate: '2021-03-01',
    basicSalary: 1250000,
    email: 'jperez@empresademo.example',
    cbu: '0110599530000099887766',
    bankName: 'Banco de la Nación Argentina',
    department: DEMO_DEPARTMENTS[0],
    jobPosition: DEMO_JOB_POSITIONS[0],
    workShift: DEMO_WORK_SHIFTS[0],
    healthInsurance: DEMO_HEALTH_INSURANCES[0],
    union: DEMO_UNIONS[0],
  },
  {
    id: 'emp-2',
    fileNumber: '1002',
    firstName: 'María Laura',
    lastName: 'García',
    cuil: '27-32000002-4',
    dni: '32000002',
    status: 'ACTIVE',
    hireDate: '2022-07-15',
    basicSalary: 1480000,
    email: 'mgarcia@empresademo.example',
    cbu: '0720099188000011223344',
    bankName: 'Banco Santander Argentina S.A.',
    department: DEMO_DEPARTMENTS[0],
    jobPosition: DEMO_JOB_POSITIONS[0],
    workShift: DEMO_WORK_SHIFTS[0],
    healthInsurance: DEMO_HEALTH_INSURANCES[1],
    union: DEMO_UNIONS[0],
  },
  {
    id: 'emp-3',
    fileNumber: '1003',
    firstName: 'Diego Martín',
    lastName: 'Gómez',
    cuil: '20-34000003-5',
    dni: '34000003',
    status: 'ACTIVE',
    hireDate: '2023-02-01',
    basicSalary: 980000,
    email: 'dgomez@empresademo.example',
    cbu: '0170099240000055667788',
    bankName: 'Banco BBVA Argentina S.A.',
    department: DEMO_DEPARTMENTS[1],
    jobPosition: DEMO_JOB_POSITIONS[1],
    workShift: DEMO_WORK_SHIFTS[0],
    healthInsurance: DEMO_HEALTH_INSURANCES[0],
    union: DEMO_UNIONS[0],
  },
  {
    id: 'emp-4',
    fileNumber: '1004',
    firstName: 'Lucía Belén',
    lastName: 'Fernández',
    cuil: '27-36000004-6',
    dni: '36000004',
    status: 'ACTIVE',
    hireDate: '2024-01-10',
    basicSalary: 1050000,
    email: 'lfernandez@empresademo.example',
    cbu: '0070099330000044332211',
    bankName: 'Banco de Galicia y Buenos Aires S.A.U.',
    department: DEMO_DEPARTMENTS[1],
    jobPosition: DEMO_JOB_POSITIONS[1],
    workShift: DEMO_WORK_SHIFTS[0],
    healthInsurance: DEMO_HEALTH_INSURANCES[0],
    union: DEMO_UNIONS[0],
  },
];

const DEMO_CONCEPTS = [
  { id: 'con-1', code: '1000', name: 'Sueldo Básico Mensual', type: 'REMUNERATIVE', arcaCode: '110000', calculationMethod: 'FORMULA', formula: '[SUELDO_BASICO]', calculationOrder: 10, incomeTaxTreatment: 'TAXABLE_HABITUAL', isActive: true },
  { id: 'con-2', code: '1020', name: 'Antigüedad CCT 130/75', type: 'REMUNERATIVE', arcaCode: '110010', calculationMethod: 'FORMULA', formula: '[1000] * 0.01 * [ANIOS_ANTIGUEDAD]', calculationOrder: 20, incomeTaxTreatment: 'TAXABLE_HABITUAL', isActive: true },
  { id: 'con-3', code: '1030', name: 'Presentismo (8,33%)', type: 'REMUNERATIVE', arcaCode: '110020', calculationMethod: 'FORMULA', formula: '([1000] + [1020]) / 12', calculationOrder: 30, incomeTaxTreatment: 'TAXABLE_HABITUAL', isActive: true },
  { id: 'con-4', code: '2010', name: 'Horas Extras al 50%', type: 'REMUNERATIVE', arcaCode: '130000', calculationMethod: 'FORMULA', formula: '([SUELDO_BASICO] / 200) * 1.5 * [UNIDADES]', calculationOrder: 40, incomeTaxTreatment: 'TAXABLE_NON_HABITUAL', isActive: true },
  { id: 'con-5', code: '4000', name: 'Aporte Jubilación (11%)', type: 'DEDUCTION', arcaCode: '810000', calculationMethod: 'FORMULA', formula: 'TOPE_MAX([TOTAL_REMUNERATIVO], [TOPE_PREVISIONAL]) * 0.11', calculationOrder: 200, incomeTaxTreatment: 'DEDUCTIBLE', isActive: true },
  { id: 'con-6', code: '4010', name: 'Obra Social (3%)', type: 'DEDUCTION', arcaCode: '810002', calculationMethod: 'FORMULA', formula: 'TOPE_MAX([TOTAL_REMUNERATIVO], [TOPE_PREVISIONAL]) * 0.03', calculationOrder: 210, incomeTaxTreatment: 'DEDUCTIBLE', isActive: true },
  { id: 'con-7', code: '5010', name: 'Contribución Jubilación Patronal', type: 'EMPLOYER_CONTRIBUTION', arcaCode: '910000', calculationMethod: 'FORMULA', formula: '[TOTAL_REMUNERATIVO] * 0.1077', calculationOrder: 300, incomeTaxTreatment: 'EXEMPT', isActive: true },
];

const DEMO_MATRICES = [
  { id: 'mat-1', code: 'MAT_ANTIG_CCT', name: 'Escala Antigüedad CCT 130/75', description: 'Porcentaje por año de antigüedad', rows: [{ min: 0, max: 1, value: 0 }, { min: 1, max: 5, value: 1 }, { min: 5, max: 99, value: 2 }] },
];

const DEMO_FIXED_VALUES = [
  { id: 'fv-1', code: 'TOPE_PREVISIONAL', name: 'Tope Máximo Base Imponible SIPA', value: 2950000, validFrom: '2026-09-01' },
  { id: 'fv-2', code: 'SMVM_VIGENTE', name: 'Salario Mínimo Vital y Móvil', value: 320000, validFrom: '2026-09-01' },
];

const DEMO_SETTLEMENT_TYPES = [
  { id: 'st-1', code: 'MENSUAL', name: 'Liquidación Mensual Normal', arcaType: 'MENSUAL', isSystem: true },
  { id: 'st-2', code: 'SAC', name: 'Sueldo Anual Complementario (SAC)', arcaType: 'SAC', isSystem: true },
  { id: 'st-3', code: 'FINAL', name: 'Liquidación Final / Egreso', arcaType: 'FINAL', isSystem: true },
];

const DEMO_SCALES = [
  {
    id: 'sc-1',
    name: 'Administrativo Categoría A — CCT 130/75',
    cctCode: '0130/75',
    categoryName: 'Administrativo A',
    baseAmount: 1250000,
    effectiveFrom: '2026-10-01',
    _count: { employees: 2 },
  },
  {
    id: 'sc-2',
    name: 'Maestranza Categoría A — CCT 130/75',
    cctCode: '0130/75',
    categoryName: 'Maestranza A',
    baseAmount: 980000,
    effectiveFrom: '2026-10-01',
    _count: { employees: 2 },
  },
];

const DEMO_FISCAL_PERIOD = { id: 'fp-2026-10', year: 2026, month: 10, status: 'OPEN', label: 'Octubre 2026', settlements: [] };

const DEMO_PERIODS = [
  {
    id: 'per-1',
    name: 'Mensual Octubre 2026',
    year: 2026,
    month: 10,
    settlementTypeId: 'st-1',
    settlementType: DEMO_SETTLEMENT_TYPES[0],
    status: 'CALCULATED',
    fiscalPeriodId: 'fp-2026-10',
    paymentDate: '2026-11-04',
    paySlipsCount: 4,
    _count: { paySlips: 4, slips: 4 },
    totalGross: 5410000,
    totalRemunerative: 5230000,
    totalNonRemunerative: 180000,
    totalDeductions: 915250,
    totalNet: 4494750,
  },
  {
    id: 'per-2',
    name: 'Mensual Septiembre 2026',
    year: 2026,
    month: 9,
    settlementTypeId: 'st-1',
    settlementType: DEMO_SETTLEMENT_TYPES[0],
    status: 'CLOSED',
    fiscalPeriodId: 'fp-2026-09',
    paymentDate: '2026-10-02',
    paySlipsCount: 4,
    _count: { paySlips: 4, slips: 4 },
    totalGross: 5170000,
    totalRemunerative: 5050000,
    totalNonRemunerative: 120000,
    totalDeductions: 883750,
    totalNet: 4286250,
  },
];
DEMO_FISCAL_PERIOD.settlements = [DEMO_PERIODS[0]];

const DEMO_SLIPS = DEMO_EMPLOYEES.map((e, i) => ({
  id: `slip-${i + 1}`,
  employeeId: e.id,
  employee: e,
  payrollPeriodId: 'per-1',
  workedDays: 30,
  grossSalary: e.basicSalary * 1.12 + 45000,
  grossRemunerative: e.basicSalary * 1.12,
  grossNonRemunerative: 45000,
  totalDeductions: e.basicSalary * 1.12 * 0.17,
  netSalary: e.basicSalary * 1.12 * 0.83 + 45000,
  netPay: e.basicSalary * 1.12 * 0.83 + 45000,
  employerContributions: e.basicSalary * 1.12 * 0.24,
  items: [
    { conceptCode: '1000', conceptName: 'Sueldo Básico Mensual', type: 'REMUNERATIVE', units: 30, amount: e.basicSalary },
    { conceptCode: '1030', conceptName: 'Presentismo (8,33%)', type: 'REMUNERATIVE', units: 1, amount: Math.round(e.basicSalary * 0.12) },
    { conceptCode: '4000', conceptName: 'Jubilación (11%)', type: 'DEDUCTION', units: 11, amount: Math.round(e.basicSalary * 1.12 * 0.11) },
    { conceptCode: '4010', conceptName: 'Obra Social (3%)', type: 'DEDUCTION', units: 3, amount: Math.round(e.basicSalary * 1.12 * 0.03) },
  ],
}));

const DEMO_EMBARGOES = [
  {
    id: 'emb-1',
    employeeId: 'emp-3',
    employee: DEMO_EMPLOYEES[2],
    type: 'ALIMENTARY',
    courtName: 'Juzgado Nacional Civil Nro. 99',
    caseNumber: 'EXP-10425/2025',
    calculationBasis: 'PERCENTAGE_NET',
    percentage: 20,
    totalDebtAmount: 0,
    retainedToDate: 412000,
    status: 'ACTIVE',
    startDate: '2025-08-01',
  },
];

const DEMO_DISCIPLINARY_INCIDENT_TYPES = [
  { id: 'dit-1', code: 'LLEG_TARDE', name: 'Llegada Tarde Reiterada', severity: 'LOW', defaultDescription: 'Ingreso fuera del margen de tolerancia.' },
];
const DEMO_DISCIPLINARY_SANCTION_TYPES = [
  { id: 'dst-1', code: 'APERC', name: 'Apercibimiento Escrito', severity: 'LOW', impactsSalary: false },
  { id: 'dst-2', code: 'SUSP', name: 'Suspensión Disciplinaria', severity: 'HIGH', impactsSalary: true },
];
const DEMO_DISCIPLINARY_INCIDENTS = [
  {
    id: 'dinc-1',
    employeeId: 'emp-3',
    employee: DEMO_EMPLOYEES[2],
    incidentTypeId: 'dit-1',
    incidentType: DEMO_DISCIPLINARY_INCIDENT_TYPES[0],
    occurredAt: '2026-10-08',
    description: 'Ingreso 45 minutos después del horario habitual sin aviso previo.',
    attachments: [{ name: 'parte_asistencia_oct.pdf', url: '#' }],
  },
];
const DEMO_DISCIPLINARY_SANCTIONS = [
  {
    id: 'dsanc-1',
    employeeId: 'emp-3',
    employee: DEMO_EMPLOYEES[2],
    sanctionTypeId: 'dst-1',
    sanctionType: DEMO_DISCIPLINARY_SANCTION_TYPES[0],
    issuedAt: '2026-10-09',
    days: 0,
    status: 'NOTIFIED',
    reason: 'Reiteración de llegadas tarde en el mes calendario.',
    attachments: [],
  },
];

const DEMO_IT_SETTLEMENT = {
  id: 'it-set-1',
  fiscalYear: 2026,
  month: 10,
  status: 'CALCULATED',
  totalEmployees: 4,
  totalRetained: 342180.5,
  items: DEMO_EMPLOYEES.map((e, idx) => ({
    id: `it-row-${idx + 1}`,
    employeeId: e.id,
    employee: e,
    grossTaxableMonth: e.basicSalary * 1.15,
    netTaxableAccumulated: (e.basicSalary * 1.15) * 10,
    personalDeductionsAccumulated: 9850000,
    siradigDeductionsAccumulated: idx === 1 ? 1450000 : 350000,
    determinedTax: idx === 1 ? 1950000 : idx === 0 ? 1120000 : 0,
    previousRetained: idx === 1 ? 1720000 : idx === 0 ? 1007819.5 : 0,
    monthWithholding: idx === 1 ? 230000 : idx === 0 ? 112180.5 : 0,
  })),
};

const DEMO_REPORT_TEMPLATES = [
  {
    id: 'rpt-1',
    name: 'Libro Ley Art. 52 Resumido por Sector',
    description: 'Agrupado por departamento con totales remunerativos, descuentos y neto a pagar.',
    isSystem: true,
    config: { groupBy: ['department'], hrFields: ['fileNumber', 'fullName', 'cuil'], payrollColumns: [{ title: 'Bruto Rem.', terms: [{ op: '+', code: 'TOTAL_REM' }] }] },
  },
];

async function setupApiMocks(page) {
  await page.addInitScript(({ user, company }) => {
    localStorage.setItem('ps_access_token', 'demo-jwt-token-manual');
    localStorage.setItem('ps_refresh_token', 'demo-refresh-token-manual');
    localStorage.setItem('ps_user', JSON.stringify(user));
    localStorage.setItem('ps_active_company_id', company.id);
    localStorage.setItem('ps_manual_follow_nav', 'true');
  }, { user: DEMO_USER, company: DEMO_COMPANIES[0] });

  await page.route('**/api/v1/**', async (route) => {
    const reqUrl = new URL(route.request().url());
    const p = reqUrl.pathname.replace(/^\/api\/v1/, '');

    const ok = (
      data,
      meta = { total: Array.isArray(data) ? data.length : 1, page: 1, limit: 50, totalPages: 1 }
    ) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json; charset=utf-8',
        body: JSON.stringify({ success: true, data, meta: { totalPages: 1, ...meta } }),
      });

    if (p === '/auth/refresh') return ok({ accessToken: 'demo-jwt-token-manual', user: DEMO_USER });
    if (p === '/auth/me') return ok({ user: DEMO_USER });
    if (p === '/companies') return ok(DEMO_COMPANIES);
    if (p === '/companies/profile') return ok(DEMO_COMPANIES[0]);
    if (p === '/users') return ok(DEMO_USERS);
    if (p.startsWith('/users/')) return ok(DEMO_USER);
    if (p === '/clae') return ok([{ code: '620100', description: 'Desarrollo de software y consultoría informática' }]);
    if (p === '/arca-activities') return ok([{ code: '049', description: 'Actividades no clasificadas' }]);
    if (p === '/arca-ccts') return ok([{ code: '0130/75', name: 'Empleados de Comercio' }]);
    if (p === '/arca-categories') return ok([{ code: 'ADM_A', name: 'Administrativo A', cctCode: '0130/75' }]);
    if (p === '/arca-positions') return ok([{ code: '001', name: 'Analista' }]);
    if (p === '/arca-contract-modalities') return ok([{ code: '008', name: 'A tiempo completo indeterminado' }]);
    if (p === '/arca-service-types') return ok([{ code: '000', name: 'Servicios Comunes' }]);
    if (p === '/payment-methods') return ok([{ id: 'pm-1', name: 'Transferencia Bancaria / CBU' }]);
    if (p === '/departments') return ok(DEMO_DEPARTMENTS);
    if (p === '/job-positions') return ok(DEMO_JOB_POSITIONS);
    if (p === '/work-shifts') return ok(DEMO_WORK_SHIFTS);
    if (p.startsWith('/work-shifts/')) return ok(DEMO_WORK_SHIFTS[0]);
    if (p === '/health-insurances') return ok(DEMO_HEALTH_INSURANCES);
    if (p === '/unions') return ok(DEMO_UNIONS);
    if (p === '/mutuals') return ok(DEMO_MUTUALS);
    if (p === '/kinships') return ok(DEMO_KINSHIPS);
    if (p === '/employees') return ok(DEMO_EMPLOYEES);
    if (p.startsWith('/employees/by-concept/')) return ok([{ id: 'asg-1', employee: DEMO_EMPLOYEES[0], employeeId: 'emp-1', conceptId: 'con-1', fixedAmount: 1250000, units: 1 }]);
    if (/^\/employees\/[^/]+\/concepts$/.test(p)) return ok([{ id: 'asg-1', concept: DEMO_CONCEPTS[0], conceptId: 'con-1', units: 1, fixedAmount: 1250000 }]);
    if (p.startsWith('/employees/')) return ok(DEMO_EMPLOYEES[0]);
    if (p === '/disciplinary/incident-types') return ok(DEMO_DISCIPLINARY_INCIDENT_TYPES);
    if (p === '/disciplinary/sanction-types') return ok(DEMO_DISCIPLINARY_SANCTION_TYPES);
    if (p === '/disciplinary/incidents') return ok(DEMO_DISCIPLINARY_INCIDENTS);
    if (p === '/disciplinary/sanctions') return ok(DEMO_DISCIPLINARY_SANCTIONS);
    if (p === '/payroll/salary-scales') return ok(DEMO_SCALES);
    if (p === '/payroll/fiscal-periods') return ok([DEMO_FISCAL_PERIOD]);
    if (p === '/payroll/fiscal-periods/active') return ok(DEMO_FISCAL_PERIOD);
    if (p === '/payroll/periods') return ok(DEMO_PERIODS);
    if (p === '/payroll/periods/closing-audits') return ok([]);
    if (/^\/payroll\/periods\/[^/]+\/slips/.test(p)) return ok(DEMO_SLIPS);
    if (/^\/payroll\/periods\/[^/]+\/novelties/.test(p)) return ok([{ id: 'nov-1', employeeId: 'emp-1', employee: DEMO_EMPLOYEES[0], conceptId: 'con-4', concept: DEMO_CONCEPTS[3], units: 6, amount: 56250 }]);
    if (p.startsWith('/payroll/periods/')) return ok(DEMO_PERIODS[0]);
    if (p === '/payroll/concepts') return ok(DEMO_CONCEPTS);
    if (p === '/payroll/matrices') return ok(DEMO_MATRICES);
    if (p === '/payroll/fixed-values') return ok(DEMO_FIXED_VALUES);
    if (p === '/payroll/settlement-types') return ok(DEMO_SETTLEMENT_TYPES);
    if (p === '/payroll/settings') return ok({ id: 'set-1', jubilationRate: 10.17, pamiRate: 1.5, familyAllowanceRate: 4.44, fneRate: 0.89, healthInsuranceEmployerRate: 6.0, artFixedRate: 1200, artVariableRate: 1.5, lifeInsuranceFixed: 1500, lsdOrderBy: 'FILE_NUMBER', vacationDaysRule: 'LCT' });
    if (p === '/embargoes') return ok(DEMO_EMBARGOES);
    if (p.startsWith('/embargoes/')) return ok(DEMO_EMBARGOES[0]);
    if (p === '/payroll/lsd/monthly-periods') return ok([{ year: 2026, month: 10, label: 'Octubre 2026', periodsCount: 1, slipsCount: 4, hasErrors: false }]);
    if (/\/payroll\/lsd\/monthly\/\d+\/\d+\/preview/.test(p)) return ok({ year: 2026, month: 10, slipsCount: 4, totalGross: 5410000, settlements: [{ id: 'per-1', name: 'Mensual Octubre 2026', paymentDate: '2026-11-04', slipsCount: 4 }] });
    if (/\/payroll\/lsd\/monthly\/\d+\/\d+\/validate/.test(p)) return ok({ valid: true, errorsCount: 0, errors: [], warningsCount: 0 });
    if (p === '/income-tax/settlements') return ok([DEMO_IT_SETTLEMENT]);
    if (p.startsWith('/income-tax/settlements/')) return ok(DEMO_IT_SETTLEMENT);
    if (p === '/income-tax/siradig/imports') return ok([{ id: 'sir-1', fileName: 'siradig_demo_oct2026.xml', employeeName: 'García, María Laura', importedAt: '2026-10-15T14:20:00Z', itemsCount: 5 }]);
    if (p === '/income-tax/tables') return ok([{ bracket: 1, fromAmount: 0, toAmount: 1400000, fixedAmount: 0, ratePercent: 5 }]);
    if (p === '/income-tax/scales') return ok([{ id: 'art94-1', bracket: 1, fromAmount: 0, toAmount: 1400000, fixedTax: 0, variableRate: 5 }]);
    if (p === '/income-tax/limits') return ok([{ id: 'lim-1', code: 'GNI', name: 'Ganancia No Imponible (Art. 30 inc. a)', annualAmount: 3500000 }]);
    if (p.startsWith('/income-tax/employees/')) return ok({ employee: DEMO_EMPLOYEES[1], relatives: [{ fullName: 'García, Sofía', kinship: 'Hijo/a menor de 18 años', percentage: 100 }], otherIncomes: [] });
    if (p === '/reports/templates') return ok(DEMO_REPORT_TEMPLATES);
    if (p === '/reports/metadata/fields') {
      return ok({
        categories: [
          {
            id: 'employee',
            label: 'Datos de Legajo y RRHH',
            fields: [
              { code: 'fileNumber', label: 'Legajo' },
              { code: 'fullName', label: 'Apellido y Nombre' },
              { code: 'cuil', label: 'CUIL' },
              { code: 'departmentName', label: 'Sector / Departamento' },
              { code: 'jobPositionName', label: 'Puesto de Trabajo' },
            ],
          },
          {
            id: 'payroll',
            label: 'Totales de Liquidación',
            fields: [
              { code: 'TOTAL_REM', title: 'Total Remunerativo', label: 'Total Remunerativo' },
              { code: 'TOTAL_NON_REM', title: 'Total No Remunerativo', label: 'Total No Remunerativo' },
              { code: 'TOTAL_DED', title: 'Total Descuentos', label: 'Total Descuentos' },
              { code: 'NET_SALARY', title: 'Neto a Cobrar', label: 'Neto a Cobrar' },
            ],
          },
          {
            id: 'concepts',
            label: 'Conceptos de Nómina',
            fields: DEMO_CONCEPTS.map((c) => ({ code: c.code, title: c.name, label: `${c.code} - ${c.name}` })),
          },
        ],
        employeesCatalog: DEMO_EMPLOYEES.map((e) => ({
          id: e.id,
          fileNumber: e.fileNumber,
          fullName: `${e.lastName}, ${e.firstName}`,
          departmentId: e.department?.id,
        })),
      });
    }
    if (p === '/reports/execute') return ok({ columns: ['Legajo', 'Colaborador', 'Sector', 'Bruto Rem.', 'Neto'], rows: DEMO_EMPLOYEES.map((e) => [e.fileNumber, `${e.lastName}, ${e.firstName}`, e.department.name, e.basicSalary * 1.12, e.basicSalary * 0.95]), summary: { totalEmployees: 4 } });

    return ok([]);
  });
}

async function run() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({ headless: true });

  // 1. Capturas públicas (sin datos de sesión)
  const pubCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 });
  const pubPage = await pubCtx.newPage();

  for (const pub of [
    { slug: 'landing', url: `${BASE_URL}/index.html` },
    { slug: 'login', url: `${BASE_URL}/login.html` },
    { slug: 'register', url: `${BASE_URL}/register.html` },
  ]) {
    await pubPage.goto(pub.url, { waitUntil: 'networkidle' });
    await pubPage.waitForTimeout(250);
    await pubPage.screenshot({ path: path.join(OUT_DIR, `${pub.slug}.png`) });
  }
  await pubCtx.close();

  // 2. Capturas autenticadas con datos 100% sintéticos
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 });
  const page = await ctx.newPage();
  await setupApiMocks(page);

  await page.goto(`${BASE_URL}/app.html`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#view-dashboard:not(.d-none)', { timeout: 10000 });
  await page.waitForTimeout(400);

  const shot = async (slug, { keepModal = false } = {}) => {
    await page.waitForTimeout(280);
    await page.evaluate((keep) => {
      if (!keep) {
        document.querySelectorAll('.modal.show').forEach((m) => {
          window.bootstrap?.Modal?.getInstance(m)?.hide();
          m.classList.remove('show');
          m.style.display = 'none';
        });
        document.querySelectorAll('.modal-backdrop').forEach((b) => b.remove());
        document.body.classList.remove('modal-open');
        document.body.style.removeProperty('overflow');
        document.body.style.removeProperty('padding-right');
      }
      const tc = document.getElementById('toast-container');
      if (tc) tc.innerHTML = '';
    }, keepModal);
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(OUT_DIR, `${slug}.png`) });
  };

  // Core views
  await shot('panel-principal');

  await page.evaluate(() => window.app?.showView('account'));
  await shot('mi-cuenta');

  await page.evaluate(() => window.app?.showView('companies'));
  await shot('empresas');

  await page.evaluate(() => window.app?.showView('users'));
  await shot('usuarios-y-roles');

  await page.evaluate(() => window.app?.showView('company-profile'));
  await shot('mi-empresa');

  // Personal (11 panes)
  await page.evaluate(() => window.app?.showView('employees'));
  await page.waitForTimeout(300);

  const personnelPanes = [
    ['colaboradores', '#side-personnel-employees'],
    ['departamentos', '#side-personnel-departments'],
    ['puestos-y-categorias', '#side-personnel-job-positions'],
    ['turnos-de-trabajo', '#side-personnel-work-shifts'],
    ['obras-sociales', '#side-personnel-health-insurances'],
    ['sindicatos', '#side-personnel-unions'],
    ['mutuales', '#side-personnel-mutuals'],
    ['parentescos', '#side-personnel-kinships'],
    ['tablas-disciplinarias', '#side-personnel-disc-tables'],
    ['incidentes-y-sanciones', '#side-personnel-disc-records'],
    ['reportes-disciplinarios', '#side-personnel-disc-reports'],
  ];

  for (const [slug, selector] of personnelPanes) {
    await page.evaluate((sel) => {
      const btn = document.querySelector(sel);
      if (btn) btn.click();
    }, selector);
    await shot(slug);
  }

  // Sueldos (panes + sub-panes de Ganancias + sub-vistas Liquidación y Recibos)
  await page.evaluate(() => window.app?.showView('payroll'));
  await page.waitForTimeout(350);

  const payrollPanes = [
    ['escalas-salariales', '#pane-payroll-salary-scales'],
    ['persistentes-por-empleado', '#pane-nov-pers-emp'],
    ['persistentes-por-concepto', '#pane-nov-pers-con'],
    ['embargos-judiciales', '#pane-payroll-embargoes'],
    ['no-persistentes-por-empleado', '#pane-nov-nopers-emp'],
    ['no-persistentes-por-concepto', '#pane-nov-nopers-con'],
    ['periodos-y-liquidaciones', '#pane-payroll-periods'],
    ['liquidar-sueldos', '#pane-payroll-settlement'],
    ['recibos-y-acreditacion-bancaria', '#pane-payroll-slips'],
    ['libro-sueldos-digital', '#pane-payroll-lsd'],
    ['conceptos-y-depurador', '#pane-payroll-concepts'],
    ['matrices', '#pane-payroll-matrices'],
    ['valores-fijos', '#pane-payroll-fixed-values'],
    ['tipos-de-liquidacion', '#pane-payroll-settlement-types'],
    ['parametros-liquidacion', '#pane-payroll-settings'],
    ['generador-reportes', '#pane-reports-runner'],
  ];

  for (const [slug, paneId] of payrollPanes) {
    await page.evaluate((pid) => {
      if (window.app) {
        window.app.selectedPeriodId = 'per-1';
      }
      const stSel = document.getElementById('settlement-period-select');
      if (stSel) stSel.value = 'per-1';
      const slSel = document.getElementById('slips-period-select');
      if (slSel) slSel.value = 'per-1';
      window.app?.switchPayrollPane(pid);
    }, paneId);
    await shot(slug);
  }

  // Constructor de reportes (mostrar el wizard sobre el módulo)
  await page.evaluate(() => {
    window.app?.switchPayrollPane('#pane-reports-builder');
  });
  await shot('constructor-reportes', { keepModal: true });

  // 5 sub-pestañas de Ganancias
  await page.evaluate(() => window.app?.switchPayrollPane('#pane-payroll-income-tax'));
  await page.waitForTimeout(300);
  const itTabs = [
    ['ganancias-mensual', '#tab-it-monthly'],
    ['ganancias-perfil-fiscal', '#tab-it-profile'],
    ['ganancias-siradig', '#tab-it-siradig'],
    ['ganancias-tablas', '#tab-it-tables'],
    ['ganancias-anual-f1359', '#tab-it-annual'],
  ];
  for (const [slug, btnSel] of itTabs) {
    await page.evaluate((sel) => {
      document.querySelector(sel)?.click();
    }, btnSel);
    await shot(slug);
  }

  await browser.close();
  const count = fs.readdirSync(OUT_DIR).filter((f) => f.endsWith('.png')).length;
  console.log(`Capturadas ${count} pantallas sintéticas en ${OUT_DIR}`);
}

run().catch((err) => {
  console.error('Error capturando pantallas:', err);
  process.exit(1);
});
