import crypto from 'crypto';
import { evaluateFormula, evaluateFormulaWithExplanation, evaluateSafeExpression } from './formulaEvaluator.js';
import { hoursToDecimal } from '../../utils/timeFormat.js';
import {
  computeMonthlyCapContext,
  classifyStatutoryDeductionConcept,
  round2,
} from './monthlyCaps.calculator.js';

export { evaluateSafeExpression } from './formulaEvaluator.js';

/**
 * Convierte un número a palabras en español (para el importe neto en letras).
 * Formato: "PESOS UN MILLÓN CUATROCIENTOS TREINTA Y SIETE MIL VEINTIDÓS CON 00/100"
 */
export function numberToSpanishWords(amount) {
  if (amount === undefined || amount === null || isNaN(amount)) return 'PESOS CERO CON 00/100';

  const totalCents = Math.round(Math.abs(Number(amount)) * 100);
  const integerPart = Math.floor(totalCents / 100);
  const cents = totalCents % 100;
  const centsStr = String(cents).padStart(2, '0');

  if (integerPart === 0) {
    return `PESOS CERO CON ${centsStr}/100`;
  }

  const UNIDADES = ['', 'UN', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE'];
  const ESPECIALES = ['DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE', 'QUINCE', 'DIECISÉIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE'];
  const DECENAS = ['', '', 'VEINTE', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
  const CENTENAS = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS'];

  function convertGroup(n) {
    let output = '';
    if (n === 100) return 'CIEN';

    const c = Math.floor(n / 100);
    const d = Math.floor((n % 100) / 10);
    const u = n % 10;

    if (c > 0) output += CENTENAS[c] + ' ';

    if (d === 1) {
      output += ESPECIALES[u];
    } else if (d === 2) {
      if (u === 0) output += 'VEINTE';
      else output += 'VEINTI' + UNIDADES[u];
    } else if (d > 2) {
      output += DECENAS[d];
      if (u > 0) output += ' Y ' + UNIDADES[u];
    } else if (u > 0) {
      output += UNIDADES[u];
    }

    return output.trim();
  }

  let words = '';
  const millones = Math.floor(integerPart / 1000000);
  const miles = Math.floor((integerPart % 1000000) / 1000);
  const resto = integerPart % 1000;

  if (millones > 0) {
    if (millones === 1) words += 'UN MILLÓN ';
    else words += convertGroup(millones) + ' MILLONES ';
  }

  if (miles > 0) {
    if (miles === 1) words += 'MIL ';
    else words += convertGroup(miles) + ' MIL ';
  }

  if (resto > 0) {
    words += convertGroup(resto);
  }

  words = words.trim();
  return `PESOS ${words} CON ${centsStr}/100`;
}

// evaluateSafeExpression is re-exported from ./formulaEvaluator.js with LRU compilation caching

/**
 * Resuelve una matriz de lookup para un concepto.
 * matrixObjOrData: Puede ser un modelo PayrollMatrix (con inputConceptCode, matchType, defaultValue, rows)
 * o una estructura JSON de matriz.
 */
export function evaluateMatrix(matrixObjOrData, contextValues = {}) {
  const createMatrixResult = (val, type = 'AMOUNT') => {
    let num = Number(val !== undefined && val !== null ? val : 0);
    let safeNum = isNaN(num) ? 0 : num;
    const normType = String(type || 'AMOUNT').toUpperCase();
    if (normType === 'QUANTITY') {
      safeNum = Math.round(safeNum);
    }
    const res = Object.assign(Object(safeNum), {
      value: safeNum,
      valueType: normType,
      isPercentage: normType === 'PERCENTAGE',
      isQuantity: normType === 'QUANTITY',
    });
    return res;
  };

  if (!matrixObjOrData) return createMatrixResult(0, 'AMOUNT');

  let matrix = matrixObjOrData;
  if (typeof matrix === 'string') {
    try {
      matrix = JSON.parse(matrix);
    } catch {
      return createMatrixResult(0, 'AMOUNT');
    }
  }

  // Identificar la variable de entrada asignada a la matriz
  const inputVar = matrix.inputConceptCode || matrix.keyVariable;
  const matchType = String(matrix.matchType || matrix.type || 'RANGE').toUpperCase();
  const defaultValue = Number(matrix.defaultValue !== undefined ? matrix.defaultValue : 0);
  let matrixResultType = String(matrix.resultType || matrix.valueType || 'AMOUNT').toUpperCase();

  if (!inputVar) return createMatrixResult(defaultValue, matrixResultType);

  // Obtener el valor actual del concepto de entrada asignado en el contexto
  let rawKeyVal = 0;
  if (contextValues[inputVar] !== undefined) {
    rawKeyVal = contextValues[inputVar];
  } else if (contextValues.inputsMap && contextValues.inputsMap.has(inputVar)) {
    const nov = contextValues.inputsMap.get(inputVar);
    rawKeyVal = nov.amount !== undefined && nov.amount !== null ? nov.amount : (nov.units || 0);
  }

  let rows = matrix.rows || matrix.rules || [];
  if (typeof rows === 'string') {
    try {
      rows = JSON.parse(rows);
    } catch {
      rows = [];
    }
  }

  // Si rows es un objeto contenedor { resultType, rules }
  if (rows && !Array.isArray(rows) && typeof rows === 'object') {
    if (rows.resultType) matrixResultType = String(rows.resultType).toUpperCase();
    rows = rows.rules || rows.rows || [];
  }

  // Soporte para formato de diccionario directo { map: { 'A': 100 } }
  if (matrix.map && typeof matrix.map === 'object') {
    const directMatch = matrix.map[String(rawKeyVal).trim()];
    const val = directMatch !== undefined ? Number(directMatch) : defaultValue;
    return createMatrixResult(val, matrixResultType);
  }

  if (Array.isArray(rows)) {
    if (matchType === 'EXACT') {
      for (const row of rows) {
        const rowInput = row.inputValue !== undefined ? row.inputValue : (row.input !== undefined ? row.input : row.key);
        if (
          String(rowInput).trim().toLowerCase() === String(rawKeyVal).trim().toLowerCase() ||
          Number(rowInput) === Number(rawKeyVal)
        ) {
          const rowType = row.valueType || matrixResultType;
          return createMatrixResult(row.value, rowType);
        }
      }
    } else {
      // RANGE (Por defecto para escalas y tramos)
      const numVal = Number(rawKeyVal);
      for (const row of rows) {
        const min = row.from !== undefined && row.from !== null && String(row.from).trim() !== '' ? Number(row.from) : -Infinity;
        const max = row.to !== undefined && row.to !== null && String(row.to).trim() !== '' ? Number(row.to) : Infinity;
        if (numVal >= min && numVal <= max) {
          const rowType = row.valueType || matrixResultType;
          return createMatrixResult(row.value, rowType);
        }
      }
    }
  }

  return createMatrixResult(defaultValue, matrixResultType);
}


/**
 * Calcula la antigüedad en años enteros y meses entre dos fechas.
 */
export function calculateSeniority(hireDate, periodDate) {
  if (!hireDate) return { years: 0, months: 0 };
  const start = new Date(hireDate);
  const end = periodDate ? new Date(periodDate) : new Date();

  let years = end.getFullYear() - start.getFullYear();
  let months = end.getMonth() - start.getMonth();

  if (months < 0 || (months === 0 && end.getDate() < start.getDate())) {
    years--;
    months += 12;
  }

  return { years: Math.max(0, years), months: Math.max(0, months) };
}

/**
 * Busca de forma dinámica e inteligente el concepto de Sueldo Básico
 * en el catálogo activo de la empresa (soporta códigos 100, 1000, 001, BASICO, código ARCA 110000 o nombre).
 */
export function findBasicSalaryConcept(allConcepts) {
  if (!Array.isArray(allConcepts)) return null;
  return (
    allConcepts.find((c) => c.type === 'REMUNERATIVE' && (c.code === 'SU1000' || c.code === '1000' || c.code === '100' || c.code === '001' || c.code === 'BASICO')) ||
    allConcepts.find((c) => c.type === 'REMUNERATIVE' && /b[aá]sico/i.test(c.name)) ||
    allConcepts.find((c) => c.type === 'REMUNERATIVE' && c.arcaConceptCode === '110000') ||
    allConcepts.find((c) => c.type === 'REMUNERATIVE') ||
    null
  );
}

/**
 * Busca de forma dinámica el concepto de Asignación Estímulo para pasantes (Ley 26.427).
 */
export function findInternStimulusConcept(allConcepts) {
  if (!Array.isArray(allConcepts)) return null;
  return (
    allConcepts.find((c) => c.code === 'SU1001' || c.code === '1001') ||
    allConcepts.find((c) => c.type === 'NON_REMUNERATIVE' && /est[ií]mulo|pasant/i.test(c.name)) ||
    allConcepts.find((c) => c.arcaConceptCode === '550000') ||
    null
  );
}

/**
 * Normalizador de cadenas para matching flexible de códigos y nombres de matrices y nóminas.
 */
export const normalizePayrollKey = (str) => {
  if (!str) return '';
  return String(str)
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9]/g, '_')
    .replace(/_+/g, '_');
};

/**
 * Extrae Año y Mes (YYYYMM) sin desfase horario UTC vs local para vigencias de escalas salariales.
 */
export function extractScalePeriodYearMonth(dateVal) {
  if (!dateVal) return null;
  const isoStr = dateVal instanceof Date ? dateVal.toISOString() : String(dateVal);
  const match = isoStr.match(/^(\d{4})-(\d{2})/);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    if (year > 1900 && month >= 1 && month <= 12) {
      return { year, month, ym: year * 100 + month };
    }
  }
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return null;
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth() + 1;
  return { year, month, ym: year * 100 + month };
}

/**
 * Resuelve el monto vigente de una nómina/escala salarial para un año y mes determinados,
 * buscando en sus períodos registrados (salary_scale_periods) aquel cuyo rango [validFrom, validTo]
 * incluya ese mes y año. Si ninguno coincide pero existen vigencias previas hasta ese período,
 * toma la última vigencia aplicable conocida; caso contrario devuelve el monto nominal base.
 */
export function resolveSalaryScaleAmountForPeriod(scale, year, month) {
  if (!scale) return 0;
  const fallback = Number(
    scale.amount !== undefined && scale.amount !== null ? scale.amount : (scale.basicSalary || 0)
  );
  const numYear = Number(year);
  const numMonth = Number(month);
  if (!numYear || !numMonth || !Array.isArray(scale.periods) || scale.periods.length === 0) {
    return fallback;
  }

  const targetYM = numYear * 100 + numMonth;
  let matchedAmount = null;
  let latestPriorAmount = null;
  let latestPriorToYM = -1;

  for (const p of scale.periods) {
    const fromInfo = extractScalePeriodYearMonth(p.validFrom);
    const toInfo = extractScalePeriodYearMonth(p.validTo);
    if (!fromInfo || !toInfo) continue;

    if (fromInfo.ym <= targetYM && targetYM <= toInfo.ym) {
      matchedAmount = Number(p.amount);
    } else if (toInfo.ym <= targetYM && toInfo.ym >= latestPriorToYM) {
      latestPriorToYM = toInfo.ym;
      latestPriorAmount = Number(p.amount);
    }
  }

  if (matchedAmount !== null && !isNaN(matchedAmount)) return matchedAmount;
  if (latestPriorAmount !== null && !isNaN(latestPriorAmount)) return latestPriorAmount;
  return fallback;
}

/**
 * Pre-indexa catálogos salariales para optimización O(1) en cálculos masivos de nómina.
 */
export function buildPayrollIndices({
  allConcepts = [],
  allMatrices = [],
  allFixedValues = [],
  allSalaryScales = [],
  period = null,
} = {}) {
  const conceptsMap = new Map();
  for (const c of allConcepts) {
    conceptsMap.set(String(c.code).trim(), c);
  }

  const matricesMap = new Map();
  for (const m of allMatrices) {
    if (m.id) matricesMap.set(m.id, m);
    if (m.code) {
      matricesMap.set(String(m.code).trim().toUpperCase(), m);
      matricesMap.set(normalizePayrollKey(m.code), m);
    }
    if (m.name) {
      matricesMap.set(String(m.name).trim().toUpperCase(), m);
      matricesMap.set(normalizePayrollKey(m.name), m);
    }
  }

  const findMatrix = (key) => {
    if (!key) return null;
    const clean = String(key).trim();
    if (matricesMap.has(clean)) return matricesMap.get(clean);
    if (matricesMap.has(clean.toUpperCase())) return matricesMap.get(clean.toUpperCase());
    const norm = normalizePayrollKey(clean);
    if (matricesMap.has(norm)) return matricesMap.get(norm);
    return null;
  };

  const fixedValuesMap = new Map();
  for (const fv of allFixedValues) {
    const numVal = Number(fv.value !== undefined && fv.value !== null ? fv.value : 0);
    if (fv.id) fixedValuesMap.set(fv.id, numVal);
    if (fv.code) {
      const codeClean = String(fv.code).trim().toUpperCase();
      fixedValuesMap.set(codeClean, numVal);
      fixedValuesMap.set(normalizePayrollKey(fv.code), numVal);
    }
    if (fv.name) {
      const nameClean = String(fv.name).trim().toUpperCase();
      fixedValuesMap.set(nameClean, numVal);
      fixedValuesMap.set(normalizePayrollKey(fv.name), numVal);
    }
  }

  const findFixedValue = (key) => {
    if (!key) return null;
    const clean = String(key).trim();
    if (fixedValuesMap.has(clean)) return fixedValuesMap.get(clean);
    if (fixedValuesMap.has(clean.toUpperCase())) return fixedValuesMap.get(clean.toUpperCase());
    const norm = normalizePayrollKey(clean);
    if (fixedValuesMap.has(norm)) return fixedValuesMap.get(norm);
    return null;
  };

  const salaryScalesMap = new Map();
  const salaryScalesById = new Map();
  for (const s of allSalaryScales) {
    const numVal = resolveSalaryScaleAmountForPeriod(s, period?.year, period?.month);
    if (s.id) {
      salaryScalesMap.set(s.id, numVal);
      salaryScalesById.set(s.id, s);
    }
    if (s.code) {
      const codeClean = String(s.code).trim().toUpperCase();
      salaryScalesMap.set(codeClean, numVal);
      salaryScalesMap.set(normalizePayrollKey(s.code), numVal);
    }
    if (s.name) {
      const nameClean = String(s.name).trim().toUpperCase();
      salaryScalesMap.set(nameClean, numVal);
      salaryScalesMap.set(normalizePayrollKey(s.name), numVal);
    }
  }

  const findSalaryScale = (key) => {
    if (!key) return null;
    const clean = String(key).trim();
    if (salaryScalesMap.has(clean)) return salaryScalesMap.get(clean);
    if (salaryScalesMap.has(clean.toUpperCase())) return salaryScalesMap.get(clean.toUpperCase());
    const norm = normalizePayrollKey(clean);
    if (salaryScalesMap.has(norm)) return salaryScalesMap.get(norm);
    return null;
  };

  return {
    conceptsMap,
    matricesMap,
    fixedValuesMap,
    salaryScalesMap,
    salaryScalesById,
    findMatrix,
    findFixedValue,
    findSalaryScale,
  };
}

/**
 * Determina el valor base (baseAmount) que realmente utiliza un concepto en su cálculo
 * para su registro en el detalle del recibo de sueldo.
 * Garantiza aislamiento entre modalidades contractuales (SU1000 vs SU1002 vs SU1001).
 */
export function resolveItemBaseAmount(concept, context, isBasic, isDirectorSalary, isInternStimulus) {
  if (isBasic || isDirectorSalary || isInternStimulus) {
    return null;
  }

  if (concept.calculationType === 'FORMULA' && concept.formula) {
    const f = String(concept.formula).toUpperCase();
    // 1. Si la fórmula referencia explícitamente al Sueldo Básico CCT [SU1000] o [1000]
    if (f.includes('[SU1000]') || f.includes('[1000]')) {
      const val = context.SU1000 !== undefined && context.SU1000 !== null ? Number(context.SU1000) : 0;
      return val > 0 ? val : null;
    }
    // 2. Si la fórmula referencia explícitamente a Honorarios Director [SU1002] o [1002]
    if (f.includes('[SU1002]') || f.includes('[1002]') || f.includes('[HONORARIOS_DIRECTOR]')) {
      const val = context.SU1002 !== undefined && context.SU1002 !== null ? Number(context.SU1002) : 0;
      return val > 0 ? val : null;
    }
    // 3. Si la fórmula referencia explícitamente a Asignación Estímulo Pasante [SU1001] o [1001]
    if (f.includes('[SU1001]') || f.includes('[1001]') || f.includes('[ASIGNACION_ESTIMULO]')) {
      const val = context.SU1001 !== undefined && context.SU1001 !== null ? Number(context.SU1001) : 0;
      return val > 0 ? val : null;
    }
    // 4. Si referencia genéricamente [BASICO] o [SUELDO_BASICO]
    if (f.includes('[BASICO]') || f.includes('[SUELDO_BASICO]') || f.includes('[SUELDO_BASICO_EMPLEADO]')) {
      const val = context.BASICO !== undefined && context.BASICO !== null ? Number(context.BASICO) : 0;
      return val > 0 ? val : null;
    }
    // 5. Si referencia algún otro concepto único entre corchetes, ej: [SU9030] o [1050]
    const match = f.match(/\[([A-Z0-9_]{3,10})\]/);
    if (match && context[match[1]] !== undefined) {
      const val = Number(context[match[1]]);
      return val > 0 ? val : null;
    }
  }

  if (concept.calculationType === 'PERCENTAGE' || concept.calculationType === 'MATRIX') {
    return context.BASICO !== undefined && context.BASICO !== null && Number(context.BASICO) > 0 ? Number(context.BASICO) : null;
  }

  return null;
}

/**
 * Motor central de cálculo salarial para un legajo en una liquidación.
 * Retorna todos los conceptos liquidados, subtotales, totales, deducciones,
 * contribuciones patronales, bases imponibles ARCA F.931 y porcentajes del gráfico de torta.
 */
export function calculateEmployeePayroll({
  employee,
  period,
  settlementTypeConfig = null,
  payrollSettings,
  inputItems = [], // Novedades cargadas por el usuario: [{ conceptCode, units, amount, notes }]
  allConcepts = [], // Catálogo activo de conceptos
  allMatrices = [], // Catálogo de matrices de liquidación
  allFixedValues = [], // Catálogo de valores globales fijos (constantes)
  allSalaryScales = [], // Catálogo de escalas salariales / nóminas de CCT
  historicalData = {}, // Historial de recibos e items previos del empleado
  indices = null, // Pre-indexación opcional para cálculos masivos
  activeEmbargoes = [], // Embargos judiciales activos del empleado con control de topes y acumulados
  workedDaysOverride = null, // Override directo de días trabajados / días para proporcionar tope (Reg 02)
  isRetroactiveOnlyInactive = false, // Cuando un colaborador egresado recibe únicamente ajustes retroactivos
  returnDebugContext = false, // Cuando true, expone context interno para depuración en memoria (PROP-10)
  monthlyCapInput = null, // Contexto de topes unificados del mes (liquidaciones previas del mes + pluriempleo opt-in)
}) {
  const appliesStatutory = settlementTypeConfig
    ? settlementTypeConfig.appliesStatutoryDeductions !== false
    : true;
  if (!appliesStatutory) {
    activeEmbargoes = [];
  }
  const isIntern = employee.contractModalityCode === '27' || employee.contractModalityCode === '027' || employee.contractModalityCode === '51' || employee.contractModalityCode === '051' || employee.salaryScale?.isInternOnly === true;
  const isDirector = employee.contractModalityCode === '99' || employee.contractModalityCode === '099' || employee.salaryScale?.isDirectorOnly === true;

  // Si es pasante o director bajo modalidad LRT y el período es de SAC (aguinaldo), no se liquida aguinaldo de LCT
  if ((isIntern || isDirector) && (period.periodType === 'SAC_1' || period.periodType === 'SAC_2')) {
    return {
      items: [],
      totals: {
        totalRemunerative: 0,
        totalNonRemunerative: 0,
        grossSalary: 0,
        totalDeductions: 0,
        netSalary: 0,
        netSalaryWords: numberToSpanishWords(0),
        sipaContrib: 0,
        inssjypContrib: 0,
        osContrib: 0,
        fneContrib: 0,
        aaffContrib: 0,
        artContrib: 0,
        scvoContrib: 0,
        unionContrib: 0,
        totalEmployerContrib: 0,
        totalLaborCost: 0,
      },
      distribution: {
        pctNetSalary: 0,
        pctEmployeeDeductions: 0,
        pctSocialSecurityContrib: 0,
        pctHealthContrib: 0,
        pctArtAndInsurance: 0,
        pctUnionAndChambers: 0,
      },
      basis: {
        baseImponible1: 0,
        baseImponible2: 0,
        baseImponible3: 0,
        baseImponible4: 0,
        baseImponible5: 0,
        baseImponible6: 0,
        baseImponible7: 0,
        baseImponible8: 0,
        baseImponible9: 0,
        baseImponible10: 0,
        detractionAmount: 0,
        baseDifAporteOs: 0,
        baseDifContribOs: 0,
        baseDifLrt: 0,
        situationCode: employee.status === 'ACTIVE' ? '01' : '13',
        conditionCode: '01',
        activityCode: employee.jobPosition?.activityCode || (isDirector ? '015' : '049'),
        contractModality: (employee.contractModalityCode || (isDirector ? '099' : (isIntern ? '027' : '001'))).padStart(3, '0'),
        hasSpouse: false,
        childrenCount: 0,
        adherentsCount: 0,
        hasScvo: false,
        hasCct: false,
      },
      signatureHash: '',
      capAudit: null,
    };
  }

  // Asegurar concepto SU1001 en el catálogo si es pasante y no vino precargado
  if (isIntern && !allConcepts.some((c) => c.code === 'SU1001' || c.code === '1001')) {
    allConcepts = [
      ...allConcepts,
      {
        id: 'virtual-1001',
        code: 'SU1001',
        name: 'Asignación Estímulo Ley 26.427',
        type: 'NON_REMUNERATIVE',
        calculationType: 'FIXED',
        scope: 'GENERAL',
        defaultValue: 0,
        noveltyDataType: 'CANTIDAD',
        calculationOrder: 100,
        isPersistent: true,
        isActive: true,
        arcaConceptCode: '550000',
        appliesOsContrib: true,
        appliesFsrContrib: true,
        appliesLrtContrib: true,
      },
    ];
  }

  // Asegurar concepto SU1002 en el catálogo si es director y no vino precargado
  if (isDirector && !allConcepts.some((c) => c.code === 'SU1002' || c.code === '1002')) {
    allConcepts = [
      ...allConcepts,
      {
        id: 'virtual-1002',
        code: 'SU1002',
        name: 'Honorarios / Retribución Director S.A. (LRT Mod. 099)',
        type: 'REMUNERATIVE',
        calculationType: 'FIXED',
        periodType: 'MONTHLY',
        scope: 'GENERAL',
        defaultValue: 0,
        noveltyDataType: 'CANTIDAD',
        calculationOrder: 100,
        isPersistent: true,
        isActive: true,
        arcaConceptCode: '110000',
        appliesLrtContrib: true,
      },
    ];
  }

  // Fecha de referencia primaria: Fecha de Liquidación del período (o fallback seguro)
  const parseSafeDate = (val) => {
    if (!val) return null;
    if (typeof val === 'string') {
      const match = val.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
      if (match) {
        return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0);
      }
    }
    if (val instanceof Date && !isNaN(val.getTime())) {
      if (val.getUTCHours() === 0 && val.getUTCMinutes() === 0 && val.getHours() !== 0) {
        return new Date(val.getUTCFullYear(), val.getUTCMonth(), val.getUTCDate(), 12, 0, 0);
      }
      return new Date(val.getFullYear(), val.getMonth(), val.getDate(), 12, 0, 0);
    }
    const d = new Date(val);
    return isNaN(d.getTime()) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0);
  };

  let liquidationDate = parseSafeDate(period.liquidationDate);
  if (!liquidationDate) {
    if (period.periodType === 'QUINCE_1') {
      liquidationDate = new Date(period.year, period.month - 1, 15, 12, 0, 0);
    } else {
      liquidationDate = period.paymentDate ? parseSafeDate(period.paymentDate) : new Date(period.year, period.month, 0, 12, 0, 0);
    }
  }
  const periodDate = liquidationDate;
  const seniority = calculateSeniority(employee.hireDate, liquidationDate);

  const formatDateIso = (d) => {
    if (!d) return '';
    if (typeof d === 'string') {
      const match = d.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
      if (match) return `${match[1]}-${String(match[2]).padStart(2, '0')}-${String(match[3]).padStart(2, '0')}`;
    }
    const dateObj = parseSafeDate(d);
    if (!dateObj || isNaN(dateObj.getTime())) return '';
    const yyyy = dateObj.getFullYear();
    const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
    const dd = String(dateObj.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  const liqDateStr = formatDateIso(liquidationDate);
  const liqYear = liquidationDate.getFullYear();
  const liqMonth = liquidationDate.getMonth() + 1;
  const isSecondSemester = liqMonth > 6;
  const semesterStart = isSecondSemester ? `${liqYear}-07-01` : `${liqYear}-01-01`;
  const semesterEnd = isSecondSemester ? `${liqYear}-12-31` : `${liqYear}-06-30`;
  const hireDateStr = formatDateIso(employee.hireDate);
  const termDateStr = formatDateIso(employee.terminationDate);
  const paymentDateStr = formatDateIso(period.paymentDate);
  const monthStartStr = `${liqYear}-${String(liqMonth).padStart(2, '0')}-01`;
  const monthEndStr = formatDateIso(new Date(liqYear, liqMonth, 0));

  // Pre-indexación de catálogos salariales O(1)
  let {
    conceptsMap,
    matricesMap,
    fixedValuesMap,
    salaryScalesMap,
    salaryScalesById,
    findMatrix,
    findFixedValue,
    findSalaryScale,
  } = indices || buildPayrollIndices({ allConcepts, allMatrices, allFixedValues, allSalaryScales, period });

  if (isIntern && !conceptsMap.has('SU1001') && !conceptsMap.has('1001')) {
    conceptsMap = new Map(conceptsMap);
    conceptsMap.set('SU1001', allConcepts.find((c) => c.code === 'SU1001') || {
      id: 'virtual-1001',
      code: 'SU1001',
      name: 'Asignación Estímulo Ley 26.427',
      type: 'NON_REMUNERATIVE',
      calculationType: 'FIXED',
      scope: 'GENERAL',
      defaultValue: 0,
      noveltyDataType: 'CANTIDAD',
      calculationOrder: 100,
      isPersistent: true,
      isActive: true,
      arcaConceptCode: '550000',
      appliesOsContrib: true,
      appliesFsrContrib: true,
      appliesLrtContrib: true,
    });
  }

  if (isDirector && !conceptsMap.has('SU1002') && !conceptsMap.has('1002')) {
    conceptsMap = new Map(conceptsMap);
    conceptsMap.set('SU1002', allConcepts.find((c) => c.code === 'SU1002') || {
      id: 'virtual-1002',
      code: 'SU1002',
      name: 'Honorarios / Retribución Director S.A. (LRT Mod. 099)',
      type: 'REMUNERATIVE',
      calculationType: 'FIXED',
      scope: 'GENERAL',
      defaultValue: 0,
      noveltyDataType: 'CANTIDAD',
      calculationOrder: 100,
      isPersistent: true,
      isActive: true,
      arcaConceptCode: '110000',
      appliesLrtContrib: true,
    });
  }

  // Diccionario de novedades ingresadas
  const inputsMap = new Map();
  for (const inp of inputItems) {
    if (inp.conceptCode) {
      inputsMap.set(String(inp.conceptCode).trim(), inp);
    }
  }

  const basicConcept = findBasicSalaryConcept(allConcepts);
  const basicCode = basicConcept ? basicConcept.code : '1000';

  // Diccionario de conceptos fijos asignados específicamente al empleado
  const assignedConceptsMap = new Map();
  if (Array.isArray(employee.assignedConcepts)) {
    for (const ac of employee.assignedConcepts) {
      if (ac.isActive !== false) {
        if (ac.concept && (ac.concept.deletedAt !== null || ac.concept.isActive === false)) continue;
        if (ac.validFrom && new Date(ac.validFrom) > periodDate) continue;
        if (ac.validTo && new Date(ac.validTo) < periodDate) continue;
        const code = ac.concept?.code || (allConcepts.find((c) => c.id === ac.conceptId)?.code);
        // Si es pasante, nunca asociar conceptos bajo el código 1001 (reservado para la asignación estímulo base) ni remunerativos de convenio
        if (isIntern && (code === '1001' || ac.concept?.type === 'REMUNERATIVE')) continue;
        if (code) {
          assignedConceptsMap.set(String(code).trim(), ac);
        }
      }
    }
  }

  // Días y horas liquidadas según configuración del Tipo de Liquidación o reglas nativas
  let workedDays = 30;
  const pType = period?.periodType || 'MONTHLY';

  if (settlementTypeConfig && settlementTypeConfig.defaultWorkedDays !== undefined && settlementTypeConfig.defaultWorkedDays !== null) {
    workedDays = Number(settlementTypeConfig.defaultWorkedDays);
    // Si es base 30 días y el empleado ingresó en el mes corriente, calcular días proporcionales desde su alta
    if (workedDays === 30 && hireDateStr && hireDateStr >= monthStartStr && hireDateStr <= monthEndStr) {
      const hireD = parseSafeDate(employee.hireDate);
      if (hireD) {
        workedDays = Math.max(1, Math.min(30, 30 - hireD.getDate() + 1));
      }
    }
  } else if (pType === 'FINAL' || pType === 'LIQUIDACION_FINAL') {
    // Por defecto 0 días si es liquidación final indemnizatoria y no se liquidan días laborados del mes
    workedDays = 0;
  } else if (pType === 'SAC_1' || pType === 'SAC_2' || pType === 'SAC' || pType === 'AGUINALDO') {
    // El SAC no proporciona tope mensual ordinario en Reg 02
    workedDays = 0;
  } else if (pType === 'RETROACTIVE' || pType === 'RETROACTIVO') {
    // Retroactivo paritario complementario: 0 días para no duplicar tope mensual de 30 días
    workedDays = 0;
  } else if (pType === 'VACATIONS' || pType === 'VACACIONES') {
    // Por directiva del usuario: en vacaciones informar 000 en Reg 02
    workedDays = 0;
  } else if (pType === 'QUINCE_1' || pType === 'QUINCE_2' || pType === 'QUINCE') {
    workedDays = 15;
  } else {
    // MONTHLY / MENSUAL
    workedDays = 30;
    // Si ingresó en el mes corriente, calcular días proporcionales desde su alta
    if (hireDateStr && hireDateStr >= monthStartStr && hireDateStr <= monthEndStr) {
      const hireD = parseSafeDate(employee.hireDate);
      if (hireD) {
        workedDays = Math.max(1, Math.min(30, 30 - hireD.getDate() + 1));
      }
    }
  }

  // Si se ingresó explícitamente en conceptos o novedades de sueldo básico (ej: SU1000, 1000, FI1000, QU1000)
  const basicInput =
    inputsMap.get(basicCode) ||
    inputsMap.get('1000') ||
    inputsMap.get('SU1000') ||
    inputsMap.get('FI1000') ||
    inputsMap.get('QU1000') ||
    inputsMap.get('100');
  if (basicInput && basicInput.units !== undefined && basicInput.units !== null && !isNaN(Number(basicInput.units)) && Number(basicInput.units) > 0) {
    workedDays = Number(basicInput.units);
  }

  // Novedad explícita del sistema para días trabajados / a proporcionar tope
  const diasSysInput = inputsMap.get('DIAS_TRABAJADOS') || inputsMap.get('DIAS_BASE') || inputsMap.get('DIAS');
  if (diasSysInput && diasSysInput.units !== undefined && diasSysInput.units !== null && !isNaN(Number(diasSysInput.units))) {
    workedDays = Math.max(0, Math.min(30, Number(diasSysInput.units)));
  }

  // Override directo enviado en los parámetros de cálculo
  if (workedDaysOverride !== undefined && workedDaysOverride !== null && !isNaN(Number(workedDaysOverride))) {
    workedDays = Math.max(0, Math.min(30, Math.round(Number(workedDaysOverride))));
  }
  if (isRetroactiveOnlyInactive) {
    workedDays = 0;
  }

  const defaultHours = isIntern ? 80 : (employee.isPartTime ? 80 : 160);
  let workedHours = isRetroactiveOnlyInactive ? 0 : (employee.monthlyWorkingHours ? Number(employee.monthlyWorkingHours) : defaultHours);

  const empScaleWithPeriods =
    (employee.salaryScale?.periods ? employee.salaryScale : null) ||
    (employee.salaryScaleId && salaryScalesById?.get(employee.salaryScaleId)) ||
    employee.salaryScale ||
    null;

  const baseSalaryNominal = empScaleWithPeriods
    ? resolveSalaryScaleAmountForPeriod(empScaleWithPeriods, period?.year, period?.month)
    : Number(employee.basicSalary || 0);

  // Parámetros de Jornada de Trabajo asignada o fallback seguro
  const shiftDaily = employee.workShift?.dailyHours
    ? Number(employee.workShift.dailyHours)
    : (isIntern ? 4.00 : (Number(employee.weeklyWorkingHours || 48) / 5));
  const shiftWeekly = employee.workShift?.weeklyHours
    ? Number(employee.workShift.weeklyHours)
    : (isIntern ? 20.00 : Number(employee.weeklyWorkingHours || 48));
  const shiftMonthly = employee.workShift?.monthlyHours
    ? Number(employee.workShift.monthlyHours)
    : (isIntern ? 80.00 : Number(employee.monthlyWorkingHours || 200));
  const shiftDays = employee.workShift?.monthlyDays
    ? Number(employee.workShift.monthlyDays)
    : (isIntern ? 20.00 : 30.00);

  // Determinación de porcentaje y coeficiente de jornada (prioridad estricta del legajo sobre el turno)
  const legajoPctRaw = employee.partTimePercentage;
  const legajoPct = (legajoPctRaw !== undefined && legajoPctRaw !== null && String(legajoPctRaw).trim() !== '')
    ? Number(legajoPctRaw)
    : (employee.workShift?.percentage !== undefined && employee.workShift?.percentage !== null
      ? Number(employee.workShift.percentage)
      : 100.00);
  const effectivePartTimePct = isIntern ? 50.00 : legajoPct;
  const jornadaCoef = Math.round((effectivePartTimePct / 100) * 10000) / 10000;
  const isPartTimeBool = Boolean(isIntern || employee.isPartTime || effectivePartTimePct < 100);
  const isPartTimeWorker = !isIntern && !isDirector && Boolean(employee.isPartTime || effectivePartTimePct < 100 || (jornadaCoef > 0 && jornadaCoef < 1));

  // Conteo de familiares y adherentes a Obra Social (Ley 23.660)
  const relatives = Array.isArray(employee.relatives) ? employee.relatives : [];
  const activeRelatives = relatives.filter((r) => !r.deletedAt);
  const adherentsCount = activeRelatives.filter((r) => Boolean(r.isAdherent)).length;

  // Contexto de valores para resolución de fórmulas
  const context = {
    ANTIGUEDAD_ANOS: seniority.years,
    ANTIGUEDAD_MESES: seniority.months,
    DIAS_TRABAJADOS: workedDays,
    HORAS_TRABAJADAS: workedHours,
    CATEGORIA: employee.categoryCode || employee.jobPosition?.categoryCode || employee.jobPosition?.name || '',
    PUESTO: employee.jobPosition?.code || '',
    // Aislamiento estricto de conceptos base por modalidad contractual:
    // SU1000 (Sueldo Básico CCT): solo aplica a empleados en relación de dependencia bajo CCT/LCT
    // SU1001 (Asignación Estímulo Ley 26.427): solo aplica a pasantes educativos
    // SU1002 (Honorarios Director S.A. LRT Mod. 099): solo aplica a directores y socios gerentes
    SUELDO_BASICO_EMPLEADO: (!isIntern && !isDirector) ? baseSalaryNominal : 0,
    SUELDO_BASICO: (!isIntern && !isDirector) ? baseSalaryNominal : 0,
    BASICO: (!isIntern && !isDirector) ? baseSalaryNominal : 0,
    [basicCode]: (!isIntern && !isDirector) ? baseSalaryNominal : 0,
    SU1000: (!isIntern && !isDirector) ? baseSalaryNominal : 0,
    '1000': (!isIntern && !isDirector) ? baseSalaryNominal : 0,
    '100': (!isIntern && !isDirector) ? baseSalaryNominal : 0,
    '001': (!isIntern && !isDirector) ? baseSalaryNominal : 0,
    SU1001: isIntern ? baseSalaryNominal : 0,
    '1001': isIntern ? baseSalaryNominal : 0,
    ASIGNACION_ESTIMULO: isIntern ? baseSalaryNominal : 0,
    ESTIMULO: isIntern ? baseSalaryNominal : 0,
    SU1002: isDirector ? baseSalaryNominal : 0,
    '1002': isDirector ? baseSalaryNominal : 0,
    HONORARIOS_DIRECTOR: isDirector ? baseSalaryNominal : 0,
    HONORARIOS: isDirector ? baseSalaryNominal : 0,
    ES_JORNADA_PARCIAL: isPartTimeBool ? 1 : 0,
    PORCENTAJE_JORNADA: effectivePartTimePct,
    COEFICIENTE_JORNADA: jornadaCoef,
    PORCENTAJE_JORNADA_DECIMAL: jornadaCoef,
    PROPORCION_JORNADA: jornadaCoef,
    JORNADA_PORCENTAJE: effectivePartTimePct,
    HORAS_SEMANALES: shiftWeekly,
    HORAS_CONTRATO: shiftMonthly,
    HORAS_MENSUALES: shiftMonthly,
    HORAS_DIARIAS: shiftDaily,
    DIAS_MENSUALES: shiftDays,
    JORNADA_HORAS_DIARIAS: shiftDaily,
    JORNADA_HORAS_SEMANALES: shiftWeekly,
    JORNADA_HORAS_MENSUALES: shiftMonthly,
    JORNADA_DIAS_MENSUALES: shiftDays,
    GRUPO_NOMINA: employee.payrollGroup || 'MENSUAL',
    TOTAL_REMUNERATIVO: 0,
    TOTAL_NO_REMUNERATIVO: 0,
    TOTAL_DEDUCCIONES: 0,
    TOTAL_BRUTO: 0,
    BASE_OBRA_SOCIAL: 0,
    BASE_OBRA_SOCIAL_COMPLETA: 0,
    BASE_LRT: 0,
    BASE_APORTES_SIPA: 0,
    BASE_APORTES_OS: 0,
    TOPE_ANSES_MAX: Number(payrollSettings?.ansesMaxCap || 2674292.72),
    TOPE_ANSES_MIN: Number(payrollSettings?.ansesMinCap || 82287.12),
    CUPO_TOPE_SIPA_DISPONIBLE: Number(payrollSettings?.ansesMaxCap || 2674292.72),
    CUPO_TOPE_OS_DISPONIBLE: Number(payrollSettings?.ansesMaxCap || 2674292.72),
    CUPO_DETRACCION_DISPONIBLE: Number(payrollSettings?.detractionBase || 7003.68),
    CANTIDAD_ADHERENTES: adherentsCount,
    ADHERENTES: adherentsCount,
    ADHERENTES_OS: adherentsCount,
    MEJOR_REMUN: 0,
    FECHA_LIQUIDACION: liqDateStr,
    LIQUIDATION_DATE: liqDateStr,
    FECHA_INGRESO: hireDateStr,
    FECHA_EGRESO: termDateStr,
    FECHA_BAJA: termDateStr,
    FECHA_PAGO: paymentDateStr,
    INICIO_SEMESTRE: semesterStart,
    INICIO_SEMESTRE_1: `${liqYear}-01-01`,
    INICIO_SEMESTRE_2: `${liqYear}-07-01`,
    FIN_SEMESTRE: semesterEnd,
    FIN_SEMESTRE_1: `${liqYear}-06-30`,
    FIN_SEMESTRE_2: `${liqYear}-12-31`,
    INICIO_MES: monthStartStr,
    FIN_MES: monthEndStr,
    INICIO_ANIO: `${liqYear}-01-01`,
    FIN_ANIO: `${liqYear}-12-31`,
    CURRENT_PERIOD: period,
    inputsMap,
    assignedConceptsMap,
  };

  // Inyectar valores fijos globales en el contexto por código (ej. context.SMVM = 320000)
  for (const fv of allFixedValues) {
    if (fv.code) {
      const val = Number(fv.value !== undefined && fv.value !== null ? fv.value : 0);
      context[fv.code] = val;
      context[String(fv.code).toUpperCase()] = val;
    }
  }

  const calculatedItems = [];
  context.calculatedItems = calculatedItems;
  context.conceptUnitsMap = new Map();

  let capState = null;
  let capStateKey = '';
  const ensureCapState = () => {
    const nextKey = `${context.TOTAL_REMUNERATIVO}|${context.BASE_OBRA_SOCIAL}|${calculatedItems.length}`;
    if (capState && capStateKey === nextKey) return capState;
    capStateKey = nextKey;
    capState = computeMonthlyCapContext({
      employee,
      period,
      payrollSettings,
      priorSlips: monthlyCapInput?.priorSlips || [],
      currentWorkedDays: workedDays,
      currentItems: calculatedItems,
      currentTotalRemunerative: context.TOTAL_REMUNERATIVO,
      currentBaseOs: context.BASE_OBRA_SOCIAL,
      pluriempleoGross: monthlyCapInput?.pluriempleoGross || 0,
      isPartTimeWorker,
      effectivePartTimePct,
      jornadaCoef,
      isRetroactiveOnlyInactive,
      hasSubsequentPeriods: Boolean(monthlyCapInput?.hasSubsequentPeriods),
      subsequentPeriodNames: monthlyCapInput?.subsequentPeriodNames || [],
    });
    context.TOPE_ANSES_MAX = capState.caps.totalMonthlyMaxCap;
    context.TOPE_ANSES_MIN = capState.caps.effectiveMonthlyMinCap;
    context.CUPO_TOPE_SIPA_DISPONIBLE = capState.current.remainingMaxCapSipa;
    context.CUPO_TOPE_OS_DISPONIBLE = capState.current.remainingMaxCapOs;
    context.CUPO_DETRACCION_DISPONIBLE = capState.current.remainingDetractionCap;
    context.BASE_APORTES_SIPA = capState.current.cappedBaseSipa;
    context.BASE_APORTES_OS = isPartTimeWorker
      ? capState.current.cappedBaseOsTotal
      : capState.current.cappedBaseOsReal;
    return capState;
  };

  // Función interna para evaluar un concepto
  function resolveConceptValue(concept, inputOverride) {
    const calcType = concept.calculationType;

    // Para pasantes (Ley 26.427): la Asignación Estímulo es SIEMPRE el importe mensual total pactado en la nómina.
    // (Ausencias, licencias o eventualidades se liquidan exclusivamente mediante conceptos de novedad creados por el usuario).
    if (isIntern && (concept.code === 'SU1001' || concept.code === '1001' || concept.arcaConceptCode === '550000')) {
      return baseSalaryNominal > 0 ? baseSalaryNominal : Number(concept.defaultValue || 0);
    }

    // Para directores bajo modalidad 099 LRT: honorarios o sueldo asignado según nómina pactada
    if (isDirector && (concept.code === 'SU1002' || concept.code === '1002' || (concept.code === basicCode && !allConcepts.some((c) => c.code === 'SU1002')))) {
      return baseSalaryNominal > 0 ? baseSalaryNominal : Number(concept.defaultValue || 0);
    }

    // Si el usuario ingresó un importe fijo manual directo en la novedad o viene asignado
    // (Salvo que el concepto sea de tipo FORMULA y use la novedad como variable de cálculo, o sea de tipo CALCULADO)
    if (inputOverride && inputOverride.amount !== undefined && inputOverride.amount !== null && String(inputOverride.amount).trim() !== '') {
      if (concept.noveltyDataType !== 'CALCULADO' && (calcType !== 'FORMULA' || concept.noveltyDataType !== 'IMPORTE')) {
        return Number(inputOverride.amount);
      }
    }

    // Concepto básico estándar: siempre el valor mensual completo pactado.
    if (concept.code === basicCode || concept.code === 'SU1000' || concept.code === '1000' || concept.code === '100') {
      const baseMonthly = baseSalaryNominal > 0 ? baseSalaryNominal : Number(concept.defaultValue || 0);
      return baseMonthly;
    }

    if (calcType === 'FIXED') {
      return Number(concept.defaultValue || 0);
    }

    if (calcType === 'MATRIX') {
      let targetMatrix = null;
      if (concept.matrixId && matricesMap.has(concept.matrixId)) {
        targetMatrix = matricesMap.get(concept.matrixId);
      } else if (concept.matrix) {
        targetMatrix = concept.matrix;
      } else if (concept.matrixData) {
        targetMatrix = concept.matrixData;
      }
      if (targetMatrix) {
        const matRes = evaluateMatrix(targetMatrix, context);
        if (matRes && matRes.isPercentage) {
          const inputVar = targetMatrix.inputConceptCode || targetMatrix.keyVariable;
          const baseVal = Number(context[inputVar]) || context.BASICO || context[basicCode] || context.SU1000 || context['1000'] || context['100'] || 0;
          return baseVal * (Number(matRes.value) / 100);
        }
        if (matRes && matRes.isQuantity) {
          return Math.round(Number(matRes.value !== undefined ? matRes.value : matRes));
        }
        return Number(matRes.value !== undefined ? matRes.value : matRes);
      }
      return Number(concept.defaultValue || 0);
    }

    if (calcType === 'PERCENTAGE') {
      const pct = Number(concept.defaultValue || 0) / 100;
      // Si es una deducción, por defecto aplica sobre el Total Remunerativo acumulado
      if (concept.type === 'DEDUCTION') {
        const isArcaOsTitular = String(concept.arcaConceptCode || '').trim() === '810002';
        const isArcaOsAdherente = String(concept.arcaConceptCode || '').trim() === '810009';
        if (isArcaOsTitular) {
          return context.BASE_OBRA_SOCIAL * pct;
        }
        if (isArcaOsAdherente) {
          return context.BASE_OBRA_SOCIAL * pct * (context.CANTIDAD_ADHERENTES || 0);
        }
        return context.TOTAL_REMUNERATIVO * pct;
      }
      // Si es remunerativo o no remunerativo, aplica sobre el básico
      const baseVal = context.BASICO || context[basicCode] || context.SU1000 || context['1000'] || context['100'] || 0;
      return baseVal * pct;
    }

    if (calcType === 'FORMULA' && concept.formula) {
      context.CURRENT_CONCEPT_CODE = concept.code;
      context.CURRENT_PERIOD = period;
      context.defaultValue = Number(concept.defaultValue || 0);
      context.VALOR_BASE = Number(concept.defaultValue || 0);
      context.VALOR_DEFECTO = context.VALOR_BASE;
      context.DEFECTO = context.VALOR_BASE;
      const evalRes = evaluateFormulaWithExplanation(
        concept.formula,
        context,
        historicalData,
        (matrixKey, ctx) => {
          const mat = findMatrix(matrixKey);
          if (!mat) return 0;
          const matRes = evaluateMatrix(mat, ctx);
          return Number(matRes?.value !== undefined ? matRes.value : matRes) || 0;
        },
        (fixedKey) => findFixedValue(fixedKey),
        (scaleKey) => {
          const s = findSalaryScale(scaleKey);
          return s !== null && s !== undefined ? s : 0;
        }
      );
      lastEvaluatedFormula = { conceptId: concept.id, explanation: evalRes.explanation };
      return evalRes.amount;
    }

    return Number(concept.defaultValue || 0);
  }

  let lastEvaluatedFormula = null;

  // --- Helper: Resuelve la explicación de la fórmula con los valores numéricos calculados ---
  const resolveFormulaExplanation = (concept, inputOverride, baseAmount = null) => {
    const calcType = concept.calculationType || 'FIXED';
    if (inputOverride?.amount !== undefined && inputOverride?.amount !== null && String(inputOverride.amount).trim() !== '' && calcType !== 'FORMULA') {
      return `Novedad ingresada: $ ${Number(inputOverride.amount).toLocaleString('es-AR', { minimumFractionDigits: 2 })}`;
    }
    if (calcType === 'FORMULA' && concept.formula) {
      if (lastEvaluatedFormula && lastEvaluatedFormula.conceptId === concept.id) {
        return lastEvaluatedFormula.explanation;
      }
      context.CURRENT_CONCEPT_CODE = concept.code;
      context.CURRENT_PERIOD = period;
      context.defaultValue = Number(concept.defaultValue || 0);
      context.VALOR_BASE = Number(concept.defaultValue || 0);
      context.VALOR_DEFECTO = context.VALOR_BASE;
      context.DEFECTO = context.VALOR_BASE;
      const evalRes = evaluateFormulaWithExplanation(
        concept.formula,
        context,
        historicalData,
        (matrixKey, ctx) => {
          const mat = findMatrix(matrixKey);
          if (!mat) return 0;
          const matRes = evaluateMatrix(mat, ctx);
          return Number(matRes?.value !== undefined ? matRes.value : matRes) || 0;
        },
        (fixedKey) => findFixedValue(fixedKey),
        (scaleKey) => {
          const s = findSalaryScale(scaleKey);
          return s !== null && s !== undefined ? s : 0;
        }
      );
      return evalRes.explanation;
    }
    if (calcType === 'PERCENTAGE') {
      const pct = Number(concept.defaultValue || 0);
      const base = baseAmount !== null && baseAmount !== undefined ? baseAmount : (context.BASICO || context[basicCode] || 0);
      return `${Number(base || 0).toLocaleString('es-AR', { minimumFractionDigits: 2 })} * ${pct}%`;
    }
    if (calcType === 'MATRIX') {
      let targetMatrix = null;
      if (concept.matrixId && matricesMap.has(concept.matrixId)) {
        targetMatrix = matricesMap.get(concept.matrixId);
      } else if (concept.matrix) {
        targetMatrix = concept.matrix;
      } else if (concept.matrixData) {
        targetMatrix = concept.matrixData;
      }
      if (targetMatrix) {
        const inputVar = targetMatrix.inputConceptCode || targetMatrix.keyVariable || 'DRIVER';
        const driverVal = context[inputVar] !== undefined ? context[inputVar] : 0;
        const matRes = evaluateMatrix(targetMatrix, context);
        if (matRes?.isPercentage) {
          const baseVal = Number(context[inputVar]) || context.BASICO || context[basicCode] || 0;
          return `Matriz ${targetMatrix.code} (${inputVar}=${driverVal} -> ${matRes.value}%) * ${Number(baseVal).toLocaleString('es-AR', { minimumFractionDigits: 2 })}`;
        }
        return `Matriz ${targetMatrix.code} (${inputVar}=${driverVal} -> ${matRes?.value !== undefined ? matRes.value : 0})`;
      }
    }
    return null;
  };

  // --- Helper: Verifica si un concepto aplica según el tipo de liquidación del período ---
  const isConceptApplicable = (c) => {
    const cType = c.periodType || 'MONTHLY';
    if (cType === 'ALL') return true;
    const pType = period?.periodType || 'MONTHLY';
    if (cType === pType) return true;
    if ((cType === 'MONTHLY' || cType === 'MENSUAL') && (pType === 'MONTHLY' || pType === 'MENSUAL')) return true;
    if ((cType === 'SAC' || cType === 'AGUINALDO') && (pType === 'SAC_1' || pType === 'SAC_2' || pType === 'SAC')) return true;
    if ((cType === 'QUINCE' || cType === 'QUINCENA') && (pType === 'QUINCE_1' || pType === 'QUINCE_2' || pType === 'QUINCE')) return true;
    if ((cType === 'VACATIONS' || cType === 'VACACIONES') && (pType === 'VACATIONS' || pType === 'VACACIONES')) return true;
    if ((cType === 'FINAL' || cType === 'LIQUIDACION_FINAL') && (pType === 'FINAL' || pType === 'LIQUIDACION_FINAL')) return true;
    if ((cType === 'RETROACTIVE' || cType === 'RETROACTIVO') && (pType === 'RETROACTIVE' || pType === 'RETROACTIVO')) return true;
    return false;
  };

  // --- Helper: Verifica si un concepto es persistente o eventual ---
  // Los persistentes se liquidan automáticamente período tras período.
  // Los no persistentes (eventuales) solo se liquidan cuando se cargan explícitamente como novedad.
  const isConceptPersistent = (c) => {
    return c.isPersistent !== false && c.isPersistent !== 0;
  };

  // --- PROCESAMIENTO SECUENCIAL POR CÓDIGO NUMÉRICO / ORDEN DE CÁLCULO ---
  const applicableConcepts = allConcepts.filter((c) => isConceptApplicable(c));
  applicableConcepts.sort((a, b) => {
    // Sueldo básico siempre prioridad de cálculo 1
    const isBasicA = a.code === basicCode || a.code === 'SU1000' || a.code === '1000';
    const isBasicB = b.code === basicCode || b.code === 'SU1000' || b.code === '1000';
    if (isBasicA && !isBasicB) return -1;
    if (!isBasicA && isBasicB) return 1;

    // Conceptos de haberes (remunerativos, no remunerativos y auxiliares) deben calcularse siempre antes que las deducciones
    const isDedA = a.type === 'DEDUCTION';
    const isDedB = b.type === 'DEDUCTION';
    if (!isDedA && isDedB) return -1;
    if (isDedA && !isDedB) return 1;

    // calculationOrder explícito si difieren
    const orderA = a.calculationOrder !== undefined && a.calculationOrder !== null ? Number(a.calculationOrder) : 100;
    const orderB = b.calculationOrder !== undefined && b.calculationOrder !== null ? Number(b.calculationOrder) : 100;
    if (orderA !== orderB) return orderA - orderB;

    // Secuencia por código numérico de 4 dígitos ascendente
    const numMatchA = String(a.code).match(/(\d{4})/);
    const numMatchB = String(b.code).match(/(\d{4})/);
    const numA = numMatchA ? parseInt(numMatchA[1], 10) : parseInt(a.code, 10);
    const numB = numMatchB ? parseInt(numMatchB[1], 10) : parseInt(b.code, 10);
    if (!isNaN(numA) && !isNaN(numB)) {
      if (numA !== numB) return numA - numB;
    }

    return String(a.code).localeCompare(String(b.code));
  });

  let totalDeductions = 0;

  for (const concept of applicableConcepts) {
    lastEvaluatedFormula = null;
    for (const ephemeralKey of [
      'HORAS',
      'IMPORTE',
      'MONTO',
      'VALOR_NOVEDAD',
      'PORCENTAJE',
      'PORCENTAJE_ENTERO',
      'PROPIO_VALOR',
      'SALDO_EMBARGO',
      'TOPE_EMBARGO',
    ]) {
      delete context[ephemeralKey];
    }

    const manualOverride = inputsMap.get(concept.code);
    const assignedRecord = assignedConceptsMap.get(concept.code);
    const inputOverride = manualOverride || (assignedRecord ? {
      amount: assignedRecord.amount,
      units: assignedRecord.units,
      notes: assignedRecord.notes,
    } : null);

    // Identificar si el concepto está asociado a un embargo judicial activo del empleado
    const linkedEmbargo = Array.isArray(activeEmbargoes)
      ? activeEmbargoes.find((emb) => emb.conceptIds?.has(concept.id) || emb.conceptCodes?.has(concept.code))
      : null;

    // Conceptos con alcance INDIVIDUAL: aplican si fueron asignados en novedades, conceptos fijos del legajo o embargos judiciales activos
    const isIndividualScope = String(concept.scope || '').toUpperCase() === 'INDIVIDUAL';
    if (isIndividualScope && !manualOverride && !assignedRecord && !linkedEmbargo) {
      continue;
    }

    // Egresado recibiendo únicamente ajuste retroactivo: no liquidar haberes ordinarios corrientes ni conceptos no cargados manualmente
    if (isRetroactiveOnlyInactive && concept.type !== 'DEDUCTION' && !manualOverride) {
      continue;
    }

    const isBasic = concept.code === basicCode;
    const isInternStimulus = isIntern && (concept.code === 'SU1001' || concept.code === '1001' || concept.arcaConceptCode === '550000');
    const isDirectorSalary = isDirector && (concept.code === 'SU1002' || concept.code === '1002' || (isBasic && !allConcepts.some((c) => c.code === 'SU1002')));

    // En períodos de vacaciones, los directores no liquidan honorarios SU1002 ni sueldos básicos
    if (isDirector && period?.periodType === 'VACATIONS' && (concept.code === 'SU1002' || concept.code === '1002' || isBasic || isDirectorSalary)) {
      continue;
    }

    // Si es pasante, suprimir el sueldo básico tradicional SU1000/1000 y conceptos remunerativos/auxiliares generales de convenio
    if (isIntern && (isBasic || concept.code === 'SU1000' || concept.code === '1000' || concept.code === '100' || concept.code === '001')) {
      continue;
    }
    if (isIntern && (concept.type === 'REMUNERATIVE' || concept.type === 'AUXILIARY') && !manualOverride && !assignedRecord) {
      continue;
    }

    // Si es director, suprimir el sueldo básico tradicional SU1000/1000
    if (isDirector && (isBasic || concept.code === 'SU1000' || concept.code === '1000' || concept.code === '100' || concept.code === '001')) {
      continue;
    }

    // Para directores (fuera de convenio): conceptos remunerativos y auxiliares generales de CCT no aplican si no fueron asignados explícitamente
    if (isDirector && !isDirectorSalary && (concept.type === 'REMUNERATIVE' || concept.type === 'AUXILIARY') && !manualOverride && !assignedRecord) {
      continue;
    }

    // Si NO es director, no se liquida el concepto específico de honorarios de director (salvo novedad explícita cargada al legajo)
    if (!isDirector && (concept.code === 'SU1002' || concept.code === '1002') && !manualOverride && !assignedRecord) {
      continue;
    }

    // Si NO es pasante, no se liquida el concepto de pasantía (salvo novedad explícita cargada al legajo)
    if (!isIntern && (concept.code === 'SU1001' || concept.code === '1001' || concept.arcaConceptCode === '550000') && !manualOverride && !assignedRecord) {
      continue;
    }

    // Para directores y pasantes: las deducciones y retenciones legales (ARCA 810xxx: Jubilación, INSSJyP, Obra Social, Sindicato) no aplican
    if ((isDirector || isIntern) && concept.type === 'DEDUCTION' && !manualOverride && !assignedRecord) {
      const isStatutoryDeduction =
        concept.arcaConceptCode?.startsWith('810') ||
        /^(SU|QU|SA|VA|FI|RT|GE)600[1-4]$/.test(concept.code) ||
        /^(SU|QU|SA|VA|FI|RT|GE)6009$/.test(concept.code) ||
        concept.code === '6001' ||
        concept.code === '6002' ||
        concept.code === '6003' ||
        concept.code === '6004' ||
        /jubilaci|sipa|inssj?yp|pami|19\.?032|obra\s*social|sindic/i.test(concept.name);
      if (isStatutoryDeduction) continue;
    }

    const isUnionConcept =
      concept.arcaConceptCode === '810004' ||
      /sindic/i.test(concept.name) ||
      /^(SU|QU|SA|VA|FI|RT|GE)(6004|8004)$/.test(concept.code) ||
      concept.code === '6004' ||
      concept.code === '6005' ||
      concept.code === '304';
    if (concept.type === 'DEDUCTION' && isUnionConcept && (!employee.unionId || isIntern || isDirector) && !inputOverride && !assignedRecord) {
      continue;
    }

    // Para directores y pasantes: conceptos automáticos de convenio colectivo (Antigüedad, Presentismo, etc.) no aplican si no fueron asignados
    if ((isDirector || isIntern) && !manualOverride && !assignedRecord) {
      const normName = normalizePayrollKey(concept.name || '');
      const isCctConcept =
        normName.includes('ANTIGUEDAD') ||
        normName.includes('PRESENTISMO') ||
        normName.includes('CONVENIO') ||
        normName.includes('CCT') ||
        /presentismo|antig[uü]edad|adicional\s*convenio|cct/i.test(concept.name || '') ||
        concept.code === 'SU1010' ||
        concept.code === '1010' ||
        concept.code === 'SU1020' ||
        concept.code === '1020';

      if (isCctConcept && !isDirectorSalary && !isInternStimulus) {
        continue;
      }
    }

    const shouldLiquidate =
      Boolean(manualOverride) ||
      Boolean(assignedRecord) ||
      Boolean(linkedEmbargo) ||
      concept.type === 'AUXILIARY' ||
      concept.noveltyDataType === 'CALCULADO' ||
      (isConceptPersistent(concept) &&
        (isBasic ||
          isInternStimulus ||
          isDirectorSalary ||
          concept.calculationType === 'MATRIX' ||
          concept.calculationType === 'FORMULA' ||
          (concept.calculationType === 'PERCENTAGE' && Number(concept.defaultValue) > 0) ||
          (concept.calculationType === 'FIXED' && Number(concept.defaultValue) > 0)));

    if (!shouldLiquidate) continue;

    // Determinar unidades y poblar variables de novedad propia según noveltyDataType y quantitySource
    const noveltyType = concept.noveltyDataType || 'CANTIDAD';
    const qSource = String(concept.quantitySource || 'AUTO').trim();
    let units = 1;
    let unitLabel = 'Fijo';

    const isSeniorityConcept =
      concept.code === 'SU1010' ||
      concept.code === 'QU1010' ||
      concept.code === 'SA1010' ||
      concept.code === 'VA1010' ||
      concept.code === '1010' ||
      concept.code === '101' ||
      /antig[uü]edad/i.test(concept.name || '');

    if (qSource === 'ANTIGUEDAD_ANOS') {
      units = seniority.years;
      unitLabel = 'Años';
    } else if (qSource === 'ANTIGUEDAD_MESES') {
      units = seniority.months;
      unitLabel = 'Meses';
    } else if (qSource === 'DIAS_TRABAJADOS') {
      units = workedDays;
      unitLabel = 'Días';
    } else if (qSource === 'HORAS_TRABAJADAS') {
      units = workedHours;
      unitLabel = 'Horas';
    } else if (qSource === 'DIAS_LICENCIA') {
      units = inputOverride?.units !== undefined && inputOverride?.units !== null ? Number(inputOverride.units) : 0;
      unitLabel = 'Días';
    } else if (qSource.startsWith('FORMULA:') || (qSource !== 'AUTO' && (qSource.includes('[') || qSource.includes('+') || qSource.includes('-')))) {
      const qFormula = qSource.startsWith('FORMULA:') ? qSource.replace(/^FORMULA:\s*/i, '') : qSource;
      const evaluatedUnits = evaluateFormula(
        qFormula,
        context,
        historicalData,
        (matrixKey, ctx) => {
          const mat = findMatrix(matrixKey);
          return mat ? evaluateMatrix(mat, ctx) : 0;
        },
        (fixedKey) => findFixedValue(fixedKey),
        (scaleKey) => findSalaryScale(scaleKey)
      );
      units = Math.round((Number(evaluatedUnits) || 0) * 100) / 100;
      unitLabel = 'Días';
    } else if (isBasic) {
      units = workedDays;
      unitLabel = 'Días';
    } else if (isSeniorityConcept) {
      units = seniority.years;
      unitLabel = 'Años';
    } else if (noveltyType === 'CALCULADO') {
      unitLabel = 'Auto';
      units = 1;
    } else if (noveltyType === 'SOLO_ASIGNACION') {
      unitLabel = 'Fijo';
      units = 1;
    } else if (noveltyType === 'HORAS') {
      unitLabel = 'Horas';
      if (inputOverride?.units !== undefined && inputOverride?.units !== null) {
        units = hoursToDecimal(inputOverride.units, 0);
      } else {
        units = 0;
      }
    } else if (noveltyType === 'PORCENTAJE') {
      unitLabel = '%';
      const rawPct = inputOverride?.units !== undefined && inputOverride?.units !== null
        ? Number(inputOverride.units)
        : (concept.defaultValue ? Number(concept.defaultValue) : 0);
      units = rawPct;
    } else if (noveltyType === 'IMPORTE') {
      unitLabel = '$';
      const rawAmount = (inputOverride?.amount !== undefined && inputOverride?.amount !== null && String(inputOverride.amount).trim() !== '')
        ? Number(inputOverride.amount)
        : (inputOverride?.units !== undefined && inputOverride?.units !== null && String(inputOverride.units).trim() !== '')
          ? Number(inputOverride.units)
          : Number(concept.defaultValue || 0);
      units = 1;
      context.IMPORTE = rawAmount;
      context.MONTO = rawAmount;
      context.VALOR_NOVEDAD = rawAmount;
      context.VALOR_BASE = Number(concept.defaultValue || 0);
      context.VALOR_DEFECTO = context.VALOR_BASE;
      context.DEFECTO = context.VALOR_BASE;
    } else {
      // CANTIDAD
      if (inputOverride?.units !== undefined && inputOverride?.units !== null) {
        units = Number(inputOverride.units);
        unitLabel = 'Días';
      } else {
        units = 1;
        unitLabel = 'Fijo';
      }
    }

    // Poblar variables de contexto para embargos judiciales si aplica
    if (linkedEmbargo) {
      context.SALDO_EMBARGO = linkedEmbargo.hasCap ? (linkedEmbargo.remainingBalance ?? 0) : 999999999;
      context.TOPE_EMBARGO = linkedEmbargo.hasCap ? (linkedEmbargo.totalAmount ?? 0) : 999999999;
    }

    // Poblar variables de contexto para la novedad (sin arrastrar horas del concepto anterior)
    context.HORAS = noveltyType === 'HORAS' ? units : 0;
    context.CANTIDAD = units;
    context.UNIDADES = units;
    if (noveltyType === 'PORCENTAJE') {
      context.PORCENTAJE = units / 100;
      context.PORCENTAJE_ENTERO = units;
      context.PROPIO_VALOR = units / 100;
    } else if (noveltyType !== 'IMPORTE') {
      context.PROPIO_VALOR = units;
    }

    // Registrar unidades en el mapa de contexto por código completo y numérico
    if (!context.conceptUnitsMap) context.conceptUnitsMap = new Map();
    context.conceptUnitsMap.set(concept.code, units);
    context[`${concept.code}_CANTIDAD`] = units;
    context[`${concept.code}_UNIDADES`] = units;
    const numOnlyCode = String(concept.code).replace(/\D/g, '');
    if (numOnlyCode) {
      context.conceptUnitsMap.set(numOnlyCode, units);
      context[`${numOnlyCode}_CANTIDAD`] = units;
      context[`${numOnlyCode}_UNIDADES`] = units;
    }

    // Evaluar y registrar según el tipo de concepto
    if (concept.type === 'AUXILIARY') {
      const rawAmount = resolveConceptValue(concept, inputOverride);
      const finalAmount = Math.round(rawAmount * 100) / 100;
      context[concept.code] = finalAmount;
      const numOnly = String(concept.code).replace(/\D/g, '');
      if (numOnly) {
        context[numOnly] = finalAmount;
      }
      calculatedItems.push({
        conceptId: concept.id,
        conceptCode: concept.code,
        conceptName: concept.name,
        type: 'AUXILIARY',
        units: (noveltyType === 'IMPORTE' || (noveltyType === 'CALCULADO' && qSource === 'AUTO' && !isSeniorityConcept)) ? 1 : units,
        unitLabel: noveltyType === 'IMPORTE' ? '$' : ((noveltyType === 'CALCULADO' && qSource === 'AUTO' && !isSeniorityConcept) ? 'Auto' : unitLabel),
        rate: null,
        baseAmount: null,
        amount: finalAmount,
        calculationOrder: concept.calculationOrder || 50,
        formula: concept.formula || null,
        formulaExplanation: resolveFormulaExplanation(concept, inputOverride, null),
        arcaConceptCode: null,
        notes: inputOverride?.notes || null,
      });
    } else if (concept.type === 'REMUNERATIVE') {
      const rawAmount = resolveConceptValue(concept, inputOverride);
      const finalAmount = Math.round(rawAmount * 100) / 100;

      if (finalAmount !== 0 || inputOverride) {
        context[concept.code] = finalAmount;
        const numOnly = String(concept.code).replace(/\D/g, '');
        if (numOnly) {
          context[numOnly] = finalAmount;
        }
        if (isBasic) {
          context.BASICO = finalAmount;
          context.SUELDO_BASICO = finalAmount;
          context.SU1000 = finalAmount;
          context['1000'] = finalAmount;
          context['100'] = finalAmount;
        }
        if (isDirectorSalary) {
          context.HONORARIOS_DIRECTOR = finalAmount;
          context.SU1002 = finalAmount;
          context['1002'] = finalAmount;
          context.HONORARIOS = finalAmount;
        }

        context.TOTAL_REMUNERATIVO += finalAmount;
        if (!isDirector) {
          context.BASE_OBRA_SOCIAL += finalAmount;
        }
        if (concept.appliesLrtContrib !== false) {
          context.BASE_LRT += finalAmount;
        }
        context.TOTAL_BRUTO = Math.round((context.TOTAL_REMUNERATIVO + context.TOTAL_NO_REMUNERATIVO) * 100) / 100;
        if (finalAmount > context.MEJOR_REMUN) context.MEJOR_REMUN = finalAmount;

        const hasExplicitImportUnits =
          noveltyType === 'IMPORTE' &&
          inputOverride?.units !== undefined &&
          inputOverride?.units !== null &&
          !Number.isNaN(Number(inputOverride.units)) &&
          Number(inputOverride.units) > 0;
        const explicitImportUnits = hasExplicitImportUnits ? Number(inputOverride.units) : null;
        const resolvedImportUnitLabel = hasExplicitImportUnits
          ? (String(concept.arcaConceptCode || '').trim() === '120003' || /^([A-Z]{2})?1000$/i.test(String(concept.code || '').trim())
              ? 'Días'
              : '$')
          : '$';

        calculatedItems.push({
          conceptId: concept.id,
          conceptCode: concept.code,
          conceptName: concept.name,
          type: 'REMUNERATIVE',
          units: (isBasic || isDirectorSalary) ? 30 : (noveltyType === 'IMPORTE' ? (explicitImportUnits ?? 1) : units),
          unitLabel: (isBasic || isDirectorSalary) ? 'Días' : (isSeniorityConcept ? 'Años' : (noveltyType === 'PORCENTAJE' ? '%' : (noveltyType === 'IMPORTE' ? resolvedImportUnitLabel : ((noveltyType === 'CALCULADO' && qSource === 'AUTO') ? 'Auto' : unitLabel)))),
          rate: concept.calculationType === 'PERCENTAGE' ? Number(concept.defaultValue) : null,
          baseAmount: resolveItemBaseAmount(concept, context, isBasic, isDirectorSalary, false),
          amount: finalAmount,
          calculationOrder: concept.calculationOrder || 100,
          formula: concept.formula || null,
          formulaExplanation: resolveFormulaExplanation(concept, inputOverride, resolveItemBaseAmount(concept, context, isBasic, isDirectorSalary, false)),
          arcaConceptCode: concept.arcaConceptCode || '110000',
          adjustmentPeriod: inputOverride?.adjustmentPeriod || null,
          appliesLrtContrib: concept.appliesLrtContrib !== false,
          notes: inputOverride?.notes || null,
        });
      }
    } else if (concept.type === 'NON_REMUNERATIVE') {
      const rawAmount = resolveConceptValue(concept, inputOverride);
      const finalAmount = Math.round(rawAmount * 100) / 100;

      if (finalAmount !== 0 || inputOverride) {
        context[concept.code] = finalAmount;
        const numOnly = String(concept.code).replace(/\D/g, '');
        if (numOnly) {
          context[numOnly] = finalAmount;
        }
        if (isInternStimulus) {
          context.ASIGNACION_ESTIMULO = finalAmount;
          context.ESTIMULO = finalAmount;
          context.SU1001 = finalAmount;
          context['1001'] = finalAmount;
        }

        context.TOTAL_NO_REMUNERATIVO += finalAmount;
        if (concept.appliesOsAporte || isInternStimulus || concept.appliesOsContrib) {
          context.BASE_OBRA_SOCIAL += finalAmount;
        }
        if (concept.appliesLrtContrib === true || isInternStimulus) {
          context.BASE_LRT += finalAmount;
        }
        context.TOTAL_BRUTO = Math.round((context.TOTAL_REMUNERATIVO + context.TOTAL_NO_REMUNERATIVO) * 100) / 100;

        const hasExplicitNonRemUnits =
          noveltyType === 'IMPORTE' &&
          inputOverride?.units !== undefined &&
          inputOverride?.units !== null &&
          !Number.isNaN(Number(inputOverride.units)) &&
          Number(inputOverride.units) > 0;
        const explicitNonRemUnits = hasExplicitNonRemUnits ? Number(inputOverride.units) : null;
        const arcaNorm = String(concept.arcaConceptCode || '').trim();
        const nonRemImportUnitLabel = hasExplicitNonRemUnits
          ? (['520012', '520016'].includes(arcaNorm)
              ? 'Días'
              : (['520014', '520011'].includes(arcaNorm)
                  ? 'Años'
                  : (arcaNorm === '520015' ? 'Meses' : '$')))
          : '$';

        calculatedItems.push({
          conceptId: concept.id,
          conceptCode: concept.code,
          conceptName: concept.name,
          type: 'NON_REMUNERATIVE',
          units: isInternStimulus ? 30 : (noveltyType === 'IMPORTE' ? (explicitNonRemUnits ?? 1) : units),
          unitLabel: isInternStimulus ? 'Días' : (noveltyType === 'IMPORTE' ? nonRemImportUnitLabel : ((noveltyType === 'CALCULADO' && qSource === 'AUTO' && !isSeniorityConcept) ? 'Auto' : unitLabel)),
          rate: null,
          baseAmount: resolveItemBaseAmount(concept, context, false, false, isInternStimulus),
          amount: finalAmount,
          calculationOrder: concept.calculationOrder || 150,
          formula: concept.formula || null,
          formulaExplanation: resolveFormulaExplanation(concept, inputOverride, resolveItemBaseAmount(concept, context, false, false, isInternStimulus)),
          arcaConceptCode: concept.arcaConceptCode || '550000',
          adjustmentPeriod: inputOverride?.adjustmentPeriod || null,
          appliesLrtContrib: concept.appliesLrtContrib === true || isInternStimulus,
          notes: inputOverride?.notes || null,
        });
      }
    } else if (concept.type === 'DEDUCTION') {
      const currentCaps = ensureCapState();
      const statutoryClass = classifyStatutoryDeductionConcept(concept);
      const isArcaOsTitular = statutoryClass === 'OS_TITULAR' || String(concept.arcaConceptCode || '').trim() === '810002';
      const isArcaOsAdherente = statutoryClass === 'OS_ADHERENTE' || String(concept.arcaConceptCode || '').trim() === '810009';
      const isObraSocial = isArcaOsTitular || isArcaOsAdherente;
      const isStatutoryDeduction = Boolean(statutoryClass);

      // Base Obra Social Jornada Completa disponible para tokens de fórmulas
      const fullTimeOsBase = (isPartTimeWorker && jornadaCoef > 0 && jornadaCoef < 1 && context.BASE_OBRA_SOCIAL > 0)
        ? round2(context.BASE_OBRA_SOCIAL / jornadaCoef)
        : context.BASE_OBRA_SOCIAL;
      context.BASE_OBRA_SOCIAL_COMPLETA = fullTimeOsBase;

      const baseForDeduction = isObraSocial ? fullTimeOsBase : context.TOTAL_REMUNERATIVO;
      let cappedBase = 0;
      if (baseForDeduction > 0) {
        if (isObraSocial) {
          cappedBase = currentCaps.current.cappedBaseOsTotal;
        } else if (isStatutoryDeduction) {
          cappedBase = currentCaps.current.cappedBaseSipa;
        } else {
          // ALT-14: Ley 24.241 Art. 9 y Ley 23.551 Art. 38 — topes ANSES NO aplican a cuota sindical, mutuales ni otras deducciones no legales
          cappedBase = baseForDeduction;
        }
      }

      const rawFormulaStr = String(concept.formula || '');
      const hasExplicitCapControl = /\b(TOPE_MAX|LIMITAR|BASE_APORTES_SIPA|BASE_APORTES_OS|CUPO_TOPE_SIPA_DISPONIBLE|CUPO_TOPE_OS_DISPONIBLE)\b/i.test(
        rawFormulaStr
      );
      const shouldCapStatutoryFormula =
        concept.calculationType === 'FORMULA' &&
        Boolean(concept.formula) &&
        isStatutoryDeduction &&
        !hasExplicitCapControl &&
        !(inputOverride?.amount !== undefined && inputOverride?.amount !== null && concept.noveltyDataType !== 'IMPORTE');

      let rawAmount = 0;
      let explanationOverride = null;

      if (inputOverride?.amount !== undefined && inputOverride?.amount !== null && (concept.calculationType !== 'FORMULA' || concept.noveltyDataType !== 'IMPORTE')) {
        rawAmount = Number(inputOverride.amount);
      } else if (shouldCapStatutoryFormula) {
        const savedTotalRem = context.TOTAL_REMUNERATIVO;
        const savedBaseOs = context.BASE_OBRA_SOCIAL;
        const savedFullOs = context.BASE_OBRA_SOCIAL_COMPLETA;
        try {
          if (isObraSocial) {
            const usesCoefInFormula = /\bCOEFICIENTE_JORNADA\b/i.test(rawFormulaStr);
            const scaledBase =
              usesCoefInFormula && isPartTimeWorker && jornadaCoef > 0 && jornadaCoef < 1
                ? round2(cappedBase * jornadaCoef)
                : cappedBase;
            context.TOTAL_REMUNERATIVO = scaledBase;
            context.BASE_OBRA_SOCIAL = scaledBase;
            context.BASE_OBRA_SOCIAL_COMPLETA = cappedBase;
          } else {
            context.TOTAL_REMUNERATIVO = cappedBase;
          }
          rawAmount = resolveConceptValue(concept, inputOverride);
          explanationOverride = resolveFormulaExplanation(concept, inputOverride, cappedBase);
        } finally {
          context.TOTAL_REMUNERATIVO = savedTotalRem;
          context.BASE_OBRA_SOCIAL = savedBaseOs;
          context.BASE_OBRA_SOCIAL_COMPLETA = savedFullOs;
        }
        if (Math.abs(cappedBase - baseForDeduction) > 0.01) {
          explanationOverride = `${explanationOverride} | Tope unif. mes ($ ${fmtArNum(cappedBase)})`;
        }
      } else if (concept.calculationType === 'FORMULA' && concept.formula) {
        rawAmount = resolveConceptValue(concept, inputOverride);
      } else if (concept.calculationType === 'PERCENTAGE') {
        const pct = Number(concept.defaultValue || 0) / 100;
        if (isArcaOsAdherente) {
          rawAmount = cappedBase * pct * (context.CANTIDAD_ADHERENTES || 0);
        } else if (isStatutoryDeduction) {
          rawAmount = cappedBase * pct;
        } else {
          rawAmount = baseForDeduction * pct;
        }
      } else {
        rawAmount = resolveConceptValue(concept, inputOverride);
      }

      let finalAmount = Math.round(rawAmount * 100) / 100;

      // Integración con Embargos Judiciales: control de topes y acumulación
      if (linkedEmbargo) {
        if (linkedEmbargo.hasCap) {
          if (linkedEmbargo.remainingBalance <= 0) {
            finalAmount = 0;
          } else if (finalAmount > linkedEmbargo.remainingBalance) {
            finalAmount = Math.round(linkedEmbargo.remainingBalance * 100) / 100;
          }
          linkedEmbargo.remainingBalance = Math.max(0, Math.round((linkedEmbargo.remainingBalance - finalAmount) * 100) / 100);
          linkedEmbargo.currentDeducted = Math.round(((linkedEmbargo.currentDeducted || 0) + finalAmount) * 100) / 100;
        } else {
          linkedEmbargo.currentDeducted = Math.round(((linkedEmbargo.currentDeducted || 0) + finalAmount) * 100) / 100;
        }
      }

      // Si el embargo ya alcanzó el tope y el descuento resultante es 0, no generar línea de descuento vacía
      if (linkedEmbargo && finalAmount <= 0) {
        continue;
      }

      if (finalAmount !== 0 || inputOverride) {
        context[concept.code] = finalAmount;
        const numOnly = String(concept.code).replace(/\D/g, '');
        if (numOnly) {
          context[numOnly] = finalAmount;
        }
        totalDeductions += finalAmount;
        context.TOTAL_DEDUCCIONES = totalDeductions;

        let explanation = explanationOverride !== null
          ? explanationOverride
          : resolveFormulaExplanation(
              concept,
              inputOverride,
              isStatutoryDeduction ? cappedBase : (cappedBase > 0 ? cappedBase : baseForDeduction)
            );
        if (linkedEmbargo) {
          const balanceMsg = linkedEmbargo.hasCap
            ? ` | Saldo rest.: $${linkedEmbargo.remainingBalance.toLocaleString('es-AR', { minimumFractionDigits: 2 })}`
            : ' | Cuota alimentaria (sin tope)';
          explanation = `Embargo "${linkedEmbargo.caseTitle}" (${linkedEmbargo.court})${balanceMsg}`;
        }

        calculatedItems.push({
          conceptId: concept.id,
          conceptCode: concept.code,
          conceptName: concept.name,
          type: 'DEDUCTION',
          units: noveltyType === 'IMPORTE' ? 1 : (units !== undefined && units !== null ? units : null),
          unitLabel: noveltyType === 'IMPORTE' ? '$' : (concept.calculationType === 'PERCENTAGE' ? '%' : (unitLabel || null)),
          rate: concept.defaultValue ? Number(concept.defaultValue) : null,
          baseAmount: isStatutoryDeduction ? cappedBase : (cappedBase > 0 ? cappedBase : null),
          amount: finalAmount,
          calculationOrder: concept.calculationOrder || 200,
          formula: concept.formula || null,
          formulaExplanation: explanation,
          arcaConceptCode: concept.arcaConceptCode || '810012',
          adjustmentPeriod: inputOverride?.adjustmentPeriod || null,
          notes: inputOverride?.notes || null,
        });
      }
    }
  }

  // --- PASO 4: Totales Salariales ---
  const totalRemunerative = Math.round(context.TOTAL_REMUNERATIVO * 100) / 100;
  const totalNonRemunerative = Math.round(context.TOTAL_NO_REMUNERATIVO * 100) / 100;
  const grossSalary = Math.round((totalRemunerative + totalNonRemunerative) * 100) / 100;
  totalDeductions = Math.round(totalDeductions * 100) / 100;
  const netSalary = Math.round((grossSalary - totalDeductions) * 100) / 100;
  const netSalaryWords = numberToSpanishWords(netSalary);

  // --- PASO 5: Contribuciones Patronales (Bloque 2 Ley 27.802 & Dec. 407/2026) ---
  const finalCaps = ensureCapState();
  const effectiveMinCap = finalCaps.caps.effectiveMonthlyMinCap;

  // Conceptos No Remunerativos asociados a códigos ARCA 8xxxxx (ej. 820000 Crédito en liquidación de Anticipos)
  // acreditan neto positivo al trabajador pero no integran la Remuneración Bruta F.931 ni BI 9 (LRT).
  const arca8CreditNonRemun = Math.round(
    calculatedItems
      .filter((it) => it.type === 'NON_REMUNERATIVE' && String(it.arcaConceptCode || '').trim().startsWith('8'))
      .reduce((acc, it) => acc + Number(it.amount || 0), 0) * 100
  ) / 100;
  const f931GrossSalary = Math.max(0, Math.round((grossSalary - arca8CreditNonRemun) * 100) / 100);
  const lrtTaxableBase = Math.max(0, Math.round((context.BASE_LRT || 0) * 100) / 100);

  const hasSipaBase = appliesStatutory && totalRemunerative > 0;
  const hasOsBase = appliesStatutory && context.BASE_OBRA_SOCIAL > 0;
  const hasLrtBase = appliesStatutory && lrtTaxableBase > 0;
  const hasAnyStatutoryBase = hasSipaBase || hasOsBase || hasLrtBase;

  // Base Imponible SIPA Contribuciones (BI 2) y Obra Social Patronal (BI 8): SIN tope máximo (Dec. 491/2004)
  // Base Imponible Obra Social Aportes (BI 4): CON tope máximo unificado mensual y pluriempleo opt-in
  let biSipaContrib = 0;
  let effectiveDetraction = 0;
  let biSipaWithDetraction = 0;
  let biOsAporte = 0;
  let biOsContrib = 0;
  let biLrt = 0;
  let diffOsAporte = 0;
  let diffOsContrib = 0;

  if (hasAnyStatutoryBase) {
    if (isDirector) {
      biSipaContrib = 0.00;
      effectiveDetraction = 0.00;
      biSipaWithDetraction = 0.00;
      biOsAporte = 0.00;
      biOsContrib = 0.00;
      biLrt = hasLrtBase ? lrtTaxableBase : 0.00;
    } else if (isIntern) {
      biSipaContrib = 0.00;
      effectiveDetraction = 0.00;
      biSipaWithDetraction = 0.00;
      biOsAporte = hasOsBase ? finalCaps.current.cappedBaseOsReal : 0.00;
      biOsContrib = hasOsBase ? round2(context.BASE_OBRA_SOCIAL) : 0.00;
      biLrt = hasLrtBase ? lrtTaxableBase : 0.00;
    } else {
      if (hasSipaBase) {
        biSipaContrib = finalCaps.current.currentBi2;
        effectiveDetraction = finalCaps.current.appliedDetraction;
        biSipaWithDetraction = finalCaps.current.currentBi10;
      }

      if (hasOsBase) {
        // BI 4 (Aportes Obra Social): con tope unificado mensual y pluriempleo
        biOsAporte = finalCaps.current.cappedBaseOsReal;
        // BI 8 (Contribuciones Obra Social / FSR): SIN tope máximo (Decreto 491/2004 / Art. 16 Ley 23.660)
        const priorBi8Total = (monthlyCapInput?.priorSlips || []).reduce(
          (acc, s) => acc + Number(s?.basis?.baseImponible8 || 0) + Number(s?.basis?.baseDifContribOs || 0),
          0
        );
        const remainingMinCapOsContrib = Math.max(0, round2(effectiveMinCap - priorBi8Total));
        biOsContrib = round2(Math.max(context.BASE_OBRA_SOCIAL, remainingMinCapOsContrib));
      }

      if (hasLrtBase) {
        biLrt = lrtTaxableBase;
      }
    }
  }

  // Base diferencial de Obra Social para jornada parcial (Art. 92 TER LCT / LSD Posición 101-130)
  if (!isIntern && !isDirector && hasOsBase && isPartTimeWorker && jornadaCoef > 0 && jornadaCoef < 1 && context.BASE_OBRA_SOCIAL > 0) {
    // Diferencial Aportes (topeado al cupo mensual OS)
    diffOsAporte = Math.max(0, round2(finalCaps.current.cappedBaseOsTotal - biOsAporte));
    // Diferencial Contribuciones (sin tope máximo, Dec. 491/2004)
    const fullTimeOsUncapped = round2(context.BASE_OBRA_SOCIAL / jornadaCoef);
    diffOsContrib = Math.max(0, round2(Math.max(fullTimeOsUncapped - biOsContrib, 0)));
  }

  const sipaRate = Number(payrollSettings.sipaRate ?? 10.77) / 100;
  const inssjypRate = Number(payrollSettings.inssjypRate ?? 1.58) / 100;
  const osRate = Number(payrollSettings.osRate ?? 6.00) / 100;
  const fneRate = Number(payrollSettings.fneRate ?? 0.94) / 100;
  const aaffRate = Number(payrollSettings.aaffRate ?? 4.70) / 100;
  const artRate = Number(payrollSettings.artRate ?? 3.50) / 100;
  const artFixed = Number(payrollSettings.artFixedFee ?? 850.00);
  const scvoFee = Number(payrollSettings.scvoFee ?? 650.00);

  // MED-11: cuotas fijas mensuales ART (FFEP) y SCVO se devengan 1 sola vez por mes calendario por trabajador
  const priorSlipsForFixedFees = monthlyCapInput?.priorSlips || [];
  const priorArtFixedCharged = priorSlipsForFixedFees.some(
    (s) => Number(s?.artContrib || 0) > 0 || Number(s?.basis?.baseImponible9 || 0) > 0
  );
  const priorScvoCharged = priorSlipsForFixedFees.some(
    (s) => Number(s?.scvoContrib || 0) > 0 || Boolean(s?.basis?.hasScvo)
  );
  const effectiveArtFixed = priorArtFixedCharged ? 0 : artFixed;

  const sipaContrib = (!isIntern && !isDirector && hasSipaBase) ? Math.round(biSipaWithDetraction * sipaRate * 100) / 100 : 0.00;
  const inssjypContrib = (!isIntern && !isDirector && hasSipaBase) ? Math.round(biSipaContrib * inssjypRate * 100) / 100 : 0.00;
  const biOsContribTotal = (!isDirector && hasOsBase)
    ? round2(biOsContrib + diffOsContrib)
    : 0.00;
  const osContrib = (!isDirector && hasOsBase) ? Math.round(biOsContribTotal * osRate * 100) / 100 : 0.00;
  const fneContrib = (!isIntern && !isDirector && hasSipaBase) ? Math.round(biSipaContrib * fneRate * 100) / 100 : 0.00;
  const aaffContrib = (!isIntern && !isDirector && hasSipaBase) ? Math.round(biSipaContrib * aaffRate * 100) / 100 : 0.00;
  const artContrib = hasLrtBase ? Math.round((biLrt * artRate + effectiveArtFixed) * 100) / 100 : 0.00;
  const scvoContrib = (hasAnyStatutoryBase && !priorScvoCharged) ? scvoFee : 0.00;
  // Se elimina el cálculo automático oculto (0.5%); cualquier contribución sindical debe definirse explícitamente
  const unionContrib = 0.00;

  const totalEmployerContrib = Math.round(
    (sipaContrib + inssjypContrib + osContrib + fneContrib + aaffContrib + artContrib + scvoContrib + unionContrib) * 100
  ) / 100;

  // Costo Laboral Total (CLT = Bruto + Contribuciones Patronales)
  const totalLaborCost = Math.round((grossSalary + totalEmployerContrib) * 100) / 100;

  // --- PASO 6: Distribución Porcentual del Costo Laboral Total (100%) (Bloque 5) ---
  const clt = totalLaborCost > 0 ? totalLaborCost : 1;
  let pctNetSalary = Math.max(-999.99, Math.min(999.99, Math.round((netSalary / clt) * 10000) / 100));
  const pctEmployeeDeductions = Math.max(0, Math.min(999.99, Math.round((totalDeductions / clt) * 10000) / 100));
  let pctSocialSecurityContrib = Math.max(0, Math.min(999.99, Math.round(((sipaContrib + inssjypContrib + fneContrib + aaffContrib) / clt) * 10000) / 100));
  const pctHealthContrib = Math.max(0, Math.min(999.99, Math.round((osContrib / clt) * 10000) / 100));
  const pctArtAndInsurance = Math.max(0, Math.min(999.99, Math.round(((artContrib + scvoContrib) / clt) * 10000) / 100));
  const pctUnionAndChambers = unionContrib > 0
    ? Math.max(0, Math.min(999.99, Math.round((unionContrib / clt) * 10000) / 100))
    : 0.00;

  // Ajuste de redondeo para que la suma sea exactamente 100.00% sin atribuirlo a Sindicato Patronal
  const currentSum = Math.round((pctNetSalary + pctEmployeeDeductions + pctSocialSecurityContrib + pctHealthContrib + pctArtAndInsurance + pctUnionAndChambers) * 100) / 100;
  const roundingDiff = Math.round((100.00 - currentSum) * 100) / 100;
  if (totalLaborCost > 0 && roundingDiff !== 0) {
    if (pctSocialSecurityContrib > 0) {
      pctSocialSecurityContrib = Math.max(0, Math.min(999.99, Math.round((pctSocialSecurityContrib + roundingDiff) * 100) / 100));
    } else {
      pctNetSalary = Math.max(-999.99, Math.min(999.99, Math.round((pctNetSalary + roundingDiff) * 100) / 100));
    }
  }

  // --- PASO 7: Bases Imponibles F.931 (LSD Registro 04) ---
  const biSipaAporte = (!isIntern && !isDirector && hasSipaBase) ? finalCaps.current.cappedBaseSipa : 0.00;
  const biInssjypAporte = biSipaAporte;

  const hasSpouse = activeRelatives.some((r) => r.kinship?.code === 'CONYUGE' || r.kinship?.code === 'CONVIVIENTE');
  const childrenCount = activeRelatives.filter((r) => String(r.kinship?.code || '').startsWith('HIJO')).length;

  const basisData = {
    baseImponible1: biSipaAporte,
    baseImponible2: (isIntern || isDirector) ? 0.00 : biSipaContrib,
    baseImponible3: (isIntern || isDirector) ? 0.00 : biSipaContrib,
    baseImponible4: biOsAporte,
    baseImponible5: biInssjypAporte,
    baseImponible6: 0.00,
    baseImponible7: 0.00,
    baseImponible8: biOsContrib,
    baseImponible9: biLrt,
    baseImponible10: (isIntern || isDirector) ? 0.00 : biSipaWithDetraction,
    detractionAmount: (isIntern || isDirector) ? 0.00 : effectiveDetraction,
    baseDifAporteOs: isPartTimeWorker ? diffOsAporte : 0.00,
    baseDifContribOs: isPartTimeWorker ? diffOsContrib : 0.00,
    baseDifLrt: 0.00,
    situationCode: employee.status === 'ACTIVE' ? '01' : '13',
    conditionCode: '01',
    activityCode: employee.jobPosition?.activityCode || (isDirector ? '015' : '049'),
    contractModality: (employee.contractModalityCode || (isDirector ? '099' : (isIntern ? '027' : (isPartTimeWorker ? '002' : '001')))).padStart(3, '0'),
    hasSpouse,
    childrenCount,
    adherentsCount,
    hasScvo: hasAnyStatutoryBase,
    hasCct: (!appliesStatutory || isIntern || isDirector) ? false : Boolean(employee.jobPosition?.cctCode),
  };

  // --- PASO 8: Hash SHA-256 de Trazabilidad y Firma Electrónica ---
  const payloadToHash = JSON.stringify({
    cuil: employee.cuil,
    legajo: employee.fileNumber,
    period: `${period.year}-${String(period.month).padStart(2, '0')}`,
    settlementNumber: period.settlementNumber,
    grossSalary,
    netSalary,
    totalLaborCost,
    itemsCount: calculatedItems.length,
    timestamp: periodDate.toISOString(),
  });
  const signatureHash = crypto.createHash('sha256').update(payloadToHash).digest('hex');

  return {
    items: calculatedItems,
    totals: {
      totalRemunerative,
      totalNonRemunerative,
      grossSalary,
      totalDeductions,
      netSalary,
      netSalaryWords,
      sipaContrib,
      inssjypContrib,
      osContrib,
      fneContrib,
      aaffContrib,
      artContrib,
      scvoContrib,
      unionContrib,
      totalEmployerContrib,
      totalLaborCost,
    },
    employerContributions: {
      sipaContrib,
      inssjypContrib,
      osContrib,
      fneContrib,
      aaffContrib,
      artContrib,
      scvoContrib,
      unionContrib,
      totalEmployerContrib,
    },
    percentages: {
      pctNetSalary,
      pctEmployeeDeductions,
      pctSocialSecurityContrib,
      pctHealthContrib,
      pctArtAndInsurance,
      pctUnionAndChambers: Math.max(0, pctUnionAndChambers),
    },
    basis: basisData,
    workedDays,
    workedHours,
    signatureHash,
    activeEmbargoes,
    paymentMethod: employee.cbu && String(employee.cbu).trim() ? 'CBU' : 'EFECTIVO',
    cbu: employee.cbu && String(employee.cbu).trim() ? String(employee.cbu).trim() : null,
    bankName: employee.cbu && String(employee.cbu).trim() ? (employee.bankName || 'Acreditación Bancaria') : null,
    capAudit: (!appliesStatutory || isDirector) ? null : finalCaps.auditSummary,
    ...(returnDebugContext ? { debugContext: context } : {}),
  };
}

function fmtArNum(val) {
  return Number(val || 0).toLocaleString('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Definición canónica de los 8 subsistemas de contribuciones patronales (F.931 + ART + SCVO + Sindical).
 */
export const EMPLOYER_CONTRIBUTION_DEFINITIONS = [
  {
    code: 'CP9100',
    field: 'sipaContrib',
    name: 'SIPA - Régimen Previsional Patronal',
    shortName: 'SIPA (Previsional)',
    settingKey: 'sipaRate',
    defaultRate: 10.77,
    order: 9100,
    basisLabel: 'BI 10 (SIPA c/ detracción)',
  },
  {
    code: 'CP9101',
    field: 'inssjypContrib',
    name: 'INSSJyP / PAMI - Contrib. Patronal',
    shortName: 'INSSJyP / PAMI',
    settingKey: 'inssjypRate',
    defaultRate: 1.58,
    order: 9101,
    basisLabel: 'BI 2 (Contribución SIPA)',
  },
  {
    code: 'CP9102',
    field: 'osContrib',
    name: 'Obra Social Patronal',
    shortName: 'Obra Social Patronal',
    settingKey: 'osRate',
    defaultRate: 6.0,
    order: 9102,
    basisLabel: 'BI 8 (Obra Social s/ tope)',
  },
  {
    code: 'CP9103',
    field: 'fneContrib',
    name: 'Fondo Nacional de Empleo (FNE)',
    shortName: 'FNE (Fondo Nac. Empleo)',
    settingKey: 'fneRate',
    defaultRate: 0.94,
    order: 9103,
    basisLabel: 'BI 2 (Contribución SIPA)',
  },
  {
    code: 'CP9104',
    field: 'aaffContrib',
    name: 'Asignaciones Familiares (AAFF)',
    shortName: 'AAFF (Asig. Familiares)',
    settingKey: 'aaffRate',
    defaultRate: 4.7,
    order: 9104,
    basisLabel: 'BI 2 (Contribución SIPA)',
  },
  {
    code: 'CP9105',
    field: 'artContrib',
    name: 'ART - Aseguradora de Riesgos del Trabajo',
    shortName: 'ART (Riesgos del Trabajo)',
    settingKey: 'artRate',
    defaultRate: 3.5,
    fixedSettingKey: 'artFixedFee',
    defaultFixed: 850.0,
    order: 9105,
    basisLabel: 'BI 9 (LRT / ART)',
  },
  {
    code: 'CP9106',
    field: 'scvoContrib',
    name: 'SCVO - Seguro Colectivo de Vida Obligatorio',
    shortName: 'SCVO (Seguro Vida Oblig.)',
    fixedSettingKey: 'scvoFee',
    defaultFixed: 650.0,
    isFixedOnly: true,
    order: 9106,
    basisLabel: 'Cuota Fija Mensual',
  },
  {
    code: 'CP9107',
    field: 'unionContrib',
    name: 'Contribución Patronal Sindical / Convencional',
    shortName: 'Contribución Sindical',
    defaultRate: 0.5,
    order: 9107,
    basisLabel: 'Total Remunerativo',
  },
];

/**
 * Construye el detalle auditado de cada contribución patronal generada (`amount > 0`)
 * para un recibo de sueldo (`PaySlip`) usando sus bases F.931 y los parámetros patronales vigentes.
 */
export function buildEmployerContributionAuditItems(slip, payrollSettings = {}) {
  if (!slip) return [];
  const f931 = slip.f931Basis || slip.basis || {};
  const totalRem = Number(slip.totalRemunerative || 0);
  const gross = Number(slip.grossSalary || 0);
  const bi2 = f931.baseImponible2 !== undefined ? Number(f931.baseImponible2) : totalRem;
  const bi8Contrib = Number(
    f931.baseImponible8 !== undefined && Number(f931.baseImponible8) > 0
      ? f931.baseImponible8
      : (f931.baseImponible4 !== undefined ? f931.baseImponible4 : totalRem)
  ) + Number(f931.baseDifContribOs || 0);
  const bi9 = f931.baseImponible9 !== undefined ? Number(f931.baseImponible9) : gross;
  const detraction = Number(f931.detractionAmount || 0);
  const bi10 = f931.baseImponible10 !== undefined
    ? Number(f931.baseImponible10)
    : Math.max(0, bi2 - detraction);

  const items = [];
  for (const def of EMPLOYER_CONTRIBUTION_DEFINITIONS) {
    const amount = Math.round(Number(slip[def.field] || 0) * 100) / 100;
    if (amount <= 0) continue;

    const ratePct = def.isFixedOnly
      ? 0
      : Number(
        def.settingKey && payrollSettings[def.settingKey] !== undefined
          ? payrollSettings[def.settingKey]
          : def.defaultRate
      );
    const fixedFee = def.fixedSettingKey
      ? Number(
        payrollSettings[def.fixedSettingKey] !== undefined
          ? payrollSettings[def.fixedSettingKey]
          : def.defaultFixed
      )
      : 0;

    let baseAmount = totalRem;
    if (def.field === 'sipaContrib') baseAmount = bi10;
    else if (def.field === 'inssjypContrib' || def.field === 'fneContrib' || def.field === 'aaffContrib') baseAmount = bi2;
    else if (def.field === 'osContrib') baseAmount = bi8Contrib;
    else if (def.field === 'artContrib') baseAmount = bi9;
    else if (def.field === 'scvoContrib') baseAmount = amount;

    let formulaExplanation = '';
    if (def.isFixedOnly) {
      formulaExplanation = `Suma fija obligatoria Dec. 1567/74 ($ ${fmtArNum(amount)})`;
    } else if (def.fixedSettingKey) {
      formulaExplanation = `${def.basisLabel}: $ ${fmtArNum(baseAmount)} × ${fmtArNum(ratePct)}% + Fijo ART $ ${fmtArNum(fixedFee)} = $ ${fmtArNum(amount)}`;
    } else if (def.field === 'sipaContrib' && detraction > 0) {
      formulaExplanation = `${def.basisLabel}: ($ ${fmtArNum(bi2)} − Detrac. $ ${fmtArNum(detraction)} = $ ${fmtArNum(baseAmount)}) × ${fmtArNum(ratePct)}% = $ ${fmtArNum(amount)}`;
    } else {
      formulaExplanation = `${def.basisLabel}: $ ${fmtArNum(baseAmount)} × ${fmtArNum(ratePct)}% = $ ${fmtArNum(amount)}`;
    }

    items.push({
      id: `contrib-${def.field}`,
      conceptCode: def.code,
      conceptName: def.name,
      shortName: def.shortName,
      field: def.field,
      type: 'EMPLOYER_CONTRIB',
      units: ratePct > 0 ? ratePct : 1,
      unitLabel: ratePct > 0 ? '%' : 'Fijo',
      ratePct,
      fixedFee,
      baseAmount: Math.round(baseAmount * 100) / 100,
      basisLabel: def.basisLabel,
      detractionAmount: def.field === 'sipaContrib' ? detraction : 0,
      amount,
      calculationOrder: def.order,
      formulaExplanation,
    });
  }

  return items;
}
