/**
 * formulaEvaluator.js
 * Motor de evaluación matemática seguro para fórmulas de liquidación de haberes en Nómina Activa.
 * Soporta funciones de topes (TOPE_MAX, TOPE_MIN, LIMITAR), condicionales (SI, IF),
 * resolución de tokens de conceptos, totales de grupo, variables de novedad y acumulados históricos.
 */

/**
 * Divide una cadena de argumentos separados por coma respetando el anidamiento de paréntesis.
 * @param {string} argsStr 
 * @returns {string[]}
 */
/**
 * Resuelve una fecha a partir de una variable de contexto, token o cadena literal (YYYY-MM-DD o DD/MM/YYYY).
 * @param {string|Date} argStr 
 * @param {object} context 
 * @returns {Date|null}
 */
export function resolveDateValue(argStr, context = {}) {
  if (!argStr) return null;
  if (argStr instanceof Date && !isNaN(argStr.getTime())) {
    return new Date(argStr.getFullYear(), argStr.getMonth(), argStr.getDate(), 12, 0, 0);
  }

  let clean = String(argStr).trim();
  // Quitar corchetes si vienen en el argumento
  if (clean.startsWith('[') && clean.endsWith(']')) {
    clean = clean.slice(1, -1).trim();
  }
  // Quitar comillas si vienen en el argumento
  if ((clean.startsWith("'") && clean.endsWith("'")) || (clean.startsWith('"') && clean.endsWith('"'))) {
    clean = clean.slice(1, -1).trim();
  }

  // Rechazar números puros (ej. "12", "2000", "1500.50") para no confundirlos con fechas en comparaciones numéricas
  if (/^-?\d+(?:[.,]\d+)?$/.test(clean)) {
    return null;
  }

  const upper = clean.toUpperCase();

  // 1. Si es un token en context (o alias conocido)
  if (context[clean] !== undefined && context[clean] !== clean) {
    return resolveDateValue(context[clean], context);
  }
  if (context[upper] !== undefined && context[upper] !== upper) {
    return resolveDateValue(context[upper], context);
  }

  // 2. Resolver alias dinámicos de período según fecha de liquidación / contexto
  const period = context.CURRENT_PERIOD || context.currentPeriod || context.period || {};
  const liqDateStr = context.FECHA_LIQUIDACION || period.liquidationDate || period.paymentDate;
  const refDateObj = liqDateStr ? new Date(liqDateStr) : (period.year ? new Date(period.year, (period.month || 1) - 1, 1) : new Date());
  const refYear = Number(!isNaN(refDateObj.getTime()) ? refDateObj.getFullYear() : (period.year || new Date().getFullYear()));
  const refMonth = Number(!isNaN(refDateObj.getTime()) ? refDateObj.getMonth() + 1 : (period.month || 1));

  if (upper === 'INICIO_SEMESTRE_1' || upper === 'INICIO_PRIMER_SEMESTRE') return new Date(refYear, 0, 1, 12, 0, 0);
  if (upper === 'INICIO_SEMESTRE_2' || upper === 'INICIO_SEGUNDO_SEMESTRE') return new Date(refYear, 6, 1, 12, 0, 0);
  if (upper === 'INICIO_SEMESTRE') {
    return refMonth > 6 ? new Date(refYear, 6, 1, 12, 0, 0) : new Date(refYear, 0, 1, 12, 0, 0);
  }
  if (upper === 'FIN_SEMESTRE_1') return new Date(refYear, 5, 30, 12, 0, 0);
  if (upper === 'FIN_SEMESTRE_2') return new Date(refYear, 11, 31, 12, 0, 0);
  if (upper === 'FIN_SEMESTRE') {
    return refMonth > 6 ? new Date(refYear, 11, 31, 12, 0, 0) : new Date(refYear, 5, 30, 12, 0, 0);
  }
  if (upper === 'INICIO_MES') return new Date(refYear, refMonth - 1, 1, 12, 0, 0);
  if (upper === 'FIN_MES') return new Date(refYear, refMonth, 0, 12, 0, 0);
  if (upper === 'INICIO_ANIO') return new Date(refYear, 0, 1, 12, 0, 0);
  if (upper === 'FIN_ANIO') return new Date(refYear, 11, 31, 12, 0, 0);

  // 3. Formato YYYY-MM-DD (anclado con $ y validación anti-rollover de calendario)
  const isoMatch = clean.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    const y = parseInt(isoMatch[1], 10);
    const m = parseInt(isoMatch[2], 10) - 1;
    const d = parseInt(isoMatch[3], 10);
    const dateObj = new Date(Date.UTC(y, m, d, 12, 0, 0));
    if (
      isNaN(dateObj.getTime()) ||
      dateObj.getUTCFullYear() !== y ||
      dateObj.getUTCMonth() !== m ||
      dateObj.getUTCDate() !== d
    ) {
      return null;
    }
    return dateObj;
  }

  // 4. Formato DD/MM/YYYY o DD-MM-YYYY (con validación anti-rollover de calendario)
  const esMatch = clean.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (esMatch) {
    const d = parseInt(esMatch[1], 10);
    const m = parseInt(esMatch[2], 10) - 1;
    const y = parseInt(esMatch[3], 10);
    const dateObj = new Date(Date.UTC(y, m, d, 12, 0, 0));
    if (
      isNaN(dateObj.getTime()) ||
      dateObj.getUTCFullYear() !== y ||
      dateObj.getUTCMonth() !== m ||
      dateObj.getUTCDate() !== d
    ) {
      return null;
    }
    return dateObj;
  }

  // Sin fallback genérico `new Date(clean)`: evita interpretar números o textos arbitrarios como fechas
  return null;
}

export function splitArguments(argsStr) {
  if (!argsStr || typeof argsStr !== 'string') return [];
  const args = [];
  let current = '';
  let depth = 0;
  let inQuotes = false;
  let quoteChar = '';

  // Determinar si existe ';' a nivel 0 (fuera de comillas y paréntesis)
  let hasSemicolon = false;
  for (let i = 0; i < argsStr.length; i++) {
    const ch = argsStr[i];
    if (ch === "'" || ch === '"') {
      if (!inQuotes) {
        inQuotes = true;
        quoteChar = ch;
      } else if (quoteChar === ch) {
        inQuotes = false;
        quoteChar = '';
      }
    } else if (!inQuotes) {
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      else if (depth === 0 && ch === ';') {
        hasSemicolon = true;
        break;
      }
    }
  }

  depth = 0;
  inQuotes = false;
  quoteChar = '';

  for (let i = 0; i < argsStr.length; i++) {
    const ch = argsStr[i];

    if (ch === "'" || ch === '"') {
      if (!inQuotes) {
        inQuotes = true;
        quoteChar = ch;
      } else if (quoteChar === ch) {
        inQuotes = false;
        quoteChar = '';
      }
    }

    if (!inQuotes) {
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
    }

    // Si la función utiliza ';' como separador de argumentos, ';' es el delimitador
    // y las comas pertenecen a la expresión del argumento (ej. decimales como 10,5).
    // Si la función NO tiene ';', la coma ',' a nivel 0 es el separador de argumentos.
    const isSeparator = hasSemicolon ? (ch === ';') : (ch === ',');

    if (!inQuotes && isSeparator && depth === 0) {
      args.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }

  if (current.trim().length > 0) {
    args.push(current.trim());
  }

  return args;
}

/**
 * Resuelve métricas históricas (acumulados, promedios, mejor remuneración).
 * @param {string} metricKey - Ej: 'ACUM_6M', 'PROM_12M_ANT', 'MEJOR_ANUAL'
 * @param {string} targetConceptCode - Código del concepto (ej: '1000') o total ('TOTAL_REMUNERATIVO')
 * @param {object} context - Contexto salarial actual del empleado
 * @param {object} historicalData - Historial de recibos e items previos del empleado
 * @returns {number}
 */
export function resolveHistoricalMetric(metricKey, targetConceptCode, context = {}, historicalData = {}, traceCollector = null) {
  const normKey = String(metricKey || '').toUpperCase().trim();
  const isOrdinaryOnly = /(?:_ORD(?:_ANT)?|_ANT_ORD|^ORD_)/i.test(normKey);
  const isStrictlyPrevious = /_ANT(?:_ORD)?$/i.test(normKey) || normKey.endsWith('_ANT');
  const baseMetric = normKey
    .replace(/^ORD_/i, '')
    .replace(/_ORD_ANT$/i, '')
    .replace(/_ANT_ORD$/i, '')
    .replace(/_ORD$/i, '')
    .replace(/_ANT$/i, '');

  const defaultTarget = isOrdinaryOnly ? 'TOTAL_REMUNERATIVO' : (context.CURRENT_CONCEPT_CODE || '');
  const targetCode = String(targetConceptCode || defaultTarget).toUpperCase().trim();

  // Si no hay historial disponible, devolver 0 o el valor actual si aplica
  const effectiveHistoricalData = (historicalData && Array.isArray(historicalData.slips)) ? historicalData : (context.historicalData || {});
  const historyItems = Array.isArray(effectiveHistoricalData.slips) ? effectiveHistoricalData.slips : (Array.isArray(context.historicalSlips) ? context.historicalSlips : []);
  const currentPeriod = context.CURRENT_PERIOD || context.currentPeriod || context.period || {};

  // Determinar la ventana de meses (6, 12, año calendario o semestre)
  let windowMonths = 6;
  let isCalendarYear = false;
  let isSemester = false;

  if (baseMetric.includes('12M')) {
    windowMonths = 12;
  } else if (baseMetric.includes('ANUAL') || baseMetric.includes('YEAR')) {
    isCalendarYear = true;
  } else if (baseMetric.includes('SEMESTRE')) {
    isSemester = true;
  }

  // Filtrar recibos relevantes según la ventana
  const periodYear = Number(currentPeriod.year || new Date().getFullYear());
  const periodMonth = Number(currentPeriod.month || 1);
  const isSacPeriod = currentPeriod.periodType === 'SAC_1' || currentPeriod.periodType === 'SAC_2' || currentPeriod.periodType === 'SAC';

  // Usamos un mapa agrupado por 'YYYY-MM' para consolidar las remuneraciones devengadas del mes
  // (por ejemplo si hubo quincenas en el mismo mes, o si hubo una liquidación mensual ordinaria previa y luego una final)
  const monthlyMap = new Map();

  // Helper para verificar si un tipo de período corresponde a liquidaciones excluidas (SAC, Vacaciones, Final)
  const isExcludedPeriodType = (pType) => {
    const p = String(pType || '').toUpperCase().trim();
    return p === 'SAC' || p === 'SAC_1' || p === 'SAC_2' || p === 'VACATIONS' || p === 'VACACIONES' || p === 'FINAL' || p === 'LIQUIDACION_FINAL';
  };

  // 1. Si no es estrictamente anterior, inicializar con el valor devengado en la liquidación en curso
  if (!isStrictlyPrevious) {
    const curPType = currentPeriod.periodType;
    const isCurExcluded = isOrdinaryOnly && isExcludedPeriodType(curPType);

    if (!isCurExcluded) {
      let currentVal = 0;
      if (targetCode === 'TOTAL_REMUNERATIVO') {
        currentVal = Number(context.TOTAL_REMUNERATIVO ?? context.totalRemunerativo ?? 0);
        // Si es ordinario, deducir conceptos remunerativos de vacaciones o sac si estuvieran en calculatedItems o evaluatedConcepts
        if (isOrdinaryOnly) {
          if (Array.isArray(context.calculatedItems)) {
            for (const item of context.calculatedItems) {
              if (item.type === 'REMUNERATIVE') {
                const cCode = String(item.conceptCode || '').toUpperCase().trim();
                const arcaCode = String(item.arcaConceptCode || '').trim();
                if (cCode.startsWith('VA') || cCode.startsWith('SA') || cCode.startsWith('FI') ||
                    arcaCode === '120000' || arcaCode === '150000' || /vacacion|aguinaldo|sac|indemniz/i.test(item.conceptName || '')) {
                  currentVal -= Number(item.amount || 0);
                }
              }
            }
          } else if (context.evaluatedConcepts instanceof Map) {
            for (const [code, val] of context.evaluatedConcepts.entries()) {
              const upperC = String(code).toUpperCase().trim();
              if (upperC.startsWith('VA') || upperC.startsWith('SA') || upperC.startsWith('FI')) {
                currentVal -= Number(val || 0);
              }
            }
          }
          currentVal = Math.max(0, currentVal);
        }
      } else if (targetCode === 'TOTAL_NO_REMUNERATIVO') {
        currentVal = Number(context.TOTAL_NO_REMUNERATIVO ?? context.totalNoRemunerativo ?? 0);
      } else if (targetCode === 'TOTAL_DEDUCCIONES') {
        currentVal = Number(context.TOTAL_DEDUCCIONES ?? context.totalDeducciones ?? 0);
      } else if (targetCode === 'TOTAL_BRUTO') {
        currentVal = Number(
          (context.TOTAL_BRUTO ?? context.totalBruto) !== undefined
            ? (context.TOTAL_BRUTO ?? context.totalBruto)
            : (Number(context.TOTAL_REMUNERATIVO ?? context.totalRemunerativo ?? 0) + Number(context.TOTAL_NO_REMUNERATIVO ?? context.totalNoRemunerativo ?? 0))
        );
      } else if (context.evaluatedConcepts instanceof Map && context.evaluatedConcepts.has(targetCode)) {
        currentVal = Number(context.evaluatedConcepts.get(targetCode) || 0);
      } else if (context[targetCode] !== undefined) {
        currentVal = Number(context[targetCode] || 0);
      }
      const currentKey = `${periodYear}-${String(periodMonth).padStart(2, '0')}`;
      monthlyMap.set(currentKey, { year: periodYear, month: periodMonth, amount: currentVal, count: 1, isCurrent: true });
    }
  }

  // 2. Recorrer el historial de recibos pasados
  for (const slip of historyItems) {
    // Si por alguna razón viniera el mismo período actual, saltearlo
    if (slip.payrollPeriodId && currentPeriod.id && slip.payrollPeriodId === currentPeriod.id) continue;

    const slipPeriodType = slip.periodType || slip.payrollPeriod?.periodType;
    if (isOrdinaryOnly && isExcludedPeriodType(slipPeriodType)) {
      continue;
    }

    const slipYear = Number(slip.year || slip.payrollPeriod?.year || 0);
    const slipMonth = Number(slip.month || slip.payrollPeriod?.month || 0);

    // Si la métrica es estrictamente anterior (_ANT) y coincide con el año y mes en curso, omitir
    if (isStrictlyPrevious && slipYear === periodYear && slipMonth === periodMonth) continue;

    // Verificar si cae en la ventana temporal
    let isIncluded = false;
    if (isCalendarYear) {
      // Estrictamente dentro del mismo año calendario
      if (slipYear === periodYear) {
        if (!isStrictlyPrevious || slipMonth < periodMonth) {
          // Si es SAC_1, restringido a meses 1..6
          if (currentPeriod.periodType === 'SAC_1' && slipMonth > 6) continue;
          // Si es SAC_2, restringido a meses 7..12
          if (currentPeriod.periodType === 'SAC_2' && slipMonth < 7) continue;
          isIncluded = true;
        }
      }
    } else if (isSemester) {
      // Estrictamente dentro del mismo semestre del año
      if (slipYear === periodYear) {
        const isCurrentSecondHalf = periodMonth > 6;
        const isSlipSecondHalf = slipMonth > 6;
        if (isCurrentSecondHalf === isSlipSecondHalf) {
          if (!isStrictlyPrevious || slipMonth < periodMonth) {
            isIncluded = true;
          }
        }
      }
    } else {
      // Ventana de 6 o 12 meses móviles hacia atrás (incluyendo el mes en curso si hay recibos previos de ese mes)
      const monthsDiff = (periodYear - slipYear) * 12 + (periodMonth - slipMonth);
      const minDiff = isStrictlyPrevious ? 1 : 0;
      const maxDiff = isStrictlyPrevious ? windowMonths : windowMonths - 1;

      if (monthsDiff >= minDiff && monthsDiff <= maxDiff) {
        // Si es liquidación de SAC, restringir al semestre dentro del mismo año calendario
        if (isSacPeriod) {
          if (slipYear !== periodYear) continue;
          if (currentPeriod.periodType === 'SAC_1' && slipMonth > 6) continue;
          if (currentPeriod.periodType === 'SAC_2' && slipMonth < 7) continue;
        }
        isIncluded = true;
      }
    }

    if (!isIncluded) continue;

    // Extraer el importe según el target
    let amount = 0;
    if (targetCode === 'TOTAL_REMUNERATIVO') {
      amount = Number(slip.remunerativeSalary || 0);
      if (isOrdinaryOnly && Array.isArray(slip.items)) {
        for (const item of slip.items) {
          const itemType = String(item.type || '').toUpperCase();
          if (itemType === 'REMUNERATIVE') {
            const cCode = String(item.conceptCode || '').toUpperCase().trim();
            const arcaCode = String(item.arcaConceptCode || '').trim();
            if (cCode.startsWith('VA') || cCode.startsWith('SA') || cCode.startsWith('FI') ||
                arcaCode === '120000' || arcaCode === '150000' || /vacacion|aguinaldo|sac|indemniz/i.test(item.conceptName || '')) {
              amount -= Number(item.amount || 0);
            }
          }
        }
        amount = Math.max(0, amount);
      }
    } else if (targetCode === 'TOTAL_NO_REMUNERATIVO') {
      amount = Number(slip.nonRemunerative || 0);
    } else if (targetCode === 'TOTAL_DEDUCCIONES') {
      amount = Number(slip.totalDeductions || 0);
    } else if (targetCode === 'TOTAL_BRUTO') {
      amount = Number(slip.grossSalary || 0);
    } else if (Array.isArray(slip.items)) {
      const item = slip.items.find((it) => {
        const cCode = String(it.conceptCode).trim().toUpperCase();
        if (cCode === targetCode) return true;
        // Compatibilidad cruzada entre códigos legacy y nuevos prefijados
        if (targetCode === 'SU1000' && (cCode === '1000' || cCode === '100')) return true;
        if (targetCode === '1000' && cCode === 'SU1000') return true;
        if (targetCode === 'SU1001' && cCode === '1001') return true;
        if (targetCode === '1001' && cCode === 'SU1001') return true;
        if (targetCode === 'SA1000' && cCode === '1200') return true;
        if (targetCode === '1200' && cCode === 'SA1000') return true;
        if (targetCode === 'VA1000' && cCode === '1500') return true;
        if (targetCode === '1500' && cCode === 'VA1000') return true;
        return false;
      });
      if (item) amount = Number(item.amount || 0);
    }

    const key = `${slipYear}-${String(slipMonth).padStart(2, '0')}`;
    if (monthlyMap.has(key)) {
      const existing = monthlyMap.get(key);
      existing.amount += amount;
      existing.count += 1;
    } else {
      monthlyMap.set(key, { year: slipYear, month: slipMonth, amount, count: 1 });
    }
  }

  const monthlyValues = Array.from(monthlyMap.values());
  const pushHistoricalTrace = (finalVal, detailText) => {
    if (traceCollector && Array.isArray(traceCollector.tokens)) {
      const tokenStr = targetCode ? `[${normKey}:${targetCode}]` : `[${normKey}]`;
      traceCollector.tokens.push({
        token: tokenStr,
        category: 'HISTORICAL',
        value: finalVal,
        detail: detailText,
      });
    }
    return finalVal;
  };

  if (monthlyValues.length === 0) {
    return pushHistoricalTrace(0, 'Sin recibos históricos en la ventana consultada');
  }

  const formatPeriodBreakdown = (list) =>
    list
      .slice()
      .sort((a, b) => (a.year - b.year) || (a.month - b.month))
      .map((m) => `${m.year}-${String(m.month).padStart(2, '0')}: $${Number(m.amount || 0).toLocaleString('es-AR', { minimumFractionDigits: 2 })}${m.isCurrent ? ' (actual)' : ''}`)
      .join(' | ');

  const amounts = monthlyValues.map((m) => m.amount);
  const sum = amounts.reduce((acc, curr) => acc + curr, 0);

  // 1. Acumulado
  if (baseMetric.startsWith('ACUM')) {
    const val = Math.round(sum * 100) / 100;
    return pushHistoricalTrace(val, `Acumulado (${monthlyValues.length} mes/es): ${formatPeriodBreakdown(monthlyValues)}`);
  }

  // 2. Mayor / Mejor valor
  if (baseMetric.startsWith('MEJOR') || baseMetric.startsWith('MAYOR') || baseMetric.startsWith('MAX')) {
    const maxVal = Math.max(...amounts, 0);
    const val = Math.round(maxVal * 100) / 100;
    const best = monthlyValues.find((m) => Math.round(m.amount * 100) / 100 === val);
    const bestLabel = best ? `${best.year}-${String(best.month).padStart(2, '0')}` : '-';
    return pushHistoricalTrace(val, `Mejor mes ${bestLabel} (${formatPeriodBreakdown(monthlyValues)})`);
  }

  // 3. Promedio
  if (baseMetric.startsWith('PROM')) {
    // Si es promedio con divisor fijo (ej. PROM_FIJO_6M -> siempre divide por 6)
    if (baseMetric.includes('FIJO')) {
      const divisor = isSemester ? 6 : (isCalendarYear ? Math.max(1, periodMonth) : windowMonths);
      const val = Math.round((sum / divisor) * 100) / 100;
      return pushHistoricalTrace(val, `Promedio divisor fijo /${divisor}: ${formatPeriodBreakdown(monthlyValues)}`);
    }

    // Promedio con divisor dinámico (meses efectivamente liquidados)
    const effectiveCount = monthlyValues.filter((m) => m.amount > 0 || m.isCurrent).length;
    const divisor = effectiveCount > 0 ? effectiveCount : Math.max(1, monthlyValues.length);
    const val = Math.round((sum / divisor) * 100) / 100;
    return pushHistoricalTrace(val, `Promedio sobre ${divisor} mes/es (${formatPeriodBreakdown(monthlyValues)})`);
  }

  return pushHistoricalTrace(0, 'Métrica histórica sin coincidencia');
}

/**
 * Reemplaza tokens [TOKEN] por sus valores numéricos en el contexto.
 */
export function substituteTokens(expr, context = {}, historicalData = {}, matrixResolver = null, fixedValueResolver = null, salaryScaleResolver = null, traceCollector = null) {
  if (!expr || typeof expr !== 'string') return '';

  const recordToken = (token, category, value, detail) => {
    if (traceCollector && Array.isArray(traceCollector.tokens)) {
      traceCollector.tokens.push({ token, category, value, detail });
    }
  };

  let res = expr;

  // 1. Reemplazar matrices: [MATRIZ:CODIGO]
  res = res.replace(/\[MATRIZ:([^\]]+)\]/gi, (match, matrixKey) => {
    const cleanKey = matrixKey.trim();
    if (matrixResolver) {
      const val = matrixResolver(cleanKey, context);
      const numStr = String(val !== undefined && val !== null ? val : 0);
      recordToken(match, 'MATRIX', Number(numStr), `Matriz "${cleanKey}"`);
      return numStr;
    }
    recordToken(match, 'MATRIX', 0, `Matriz "${cleanKey}" (sin resolver)`);
    return '0';
  });

  // 2. Reemplazar valores fijos / constantes: [VALOR:COD], [FIJO:COD], [CONST:COD]
  res = res.replace(/\[(?:VALOR|FIJO|CONST):([^\]]+)\]/gi, (match, fixedKey) => {
    const cleanKey = fixedKey.trim();
    if (fixedValueResolver) {
      const val = fixedValueResolver(cleanKey);
      const numStr = String(val !== undefined && val !== null ? val : 0);
      recordToken(match, 'FIXED_VALUE', Number(numStr), `Constante global "${cleanKey}"`);
      return numStr;
    }
    recordToken(match, 'FIXED_VALUE', 0, `Constante global "${cleanKey}"`);
    return '0';
  });

  // 2b. Reemplazar nóminas / escalas salariales: [NOMINA:COD], [ESCALA:COD], [SUELDO_NOMINA:COD]
  res = res.replace(/\[(?:NOMINA|ESCALA|SUELDO_NOMINA):([^\]]+)\]/gi, (match, scaleKey) => {
    const cleanKey = scaleKey.trim();
    if (salaryScaleResolver) {
      const val = salaryScaleResolver(cleanKey);
      const numStr = String(val !== undefined && val !== null ? val : 0);
      recordToken(match, 'SALARY_SCALE', Number(numStr), `Nómina / Escala "${cleanKey}"`);
      return numStr;
    }
    recordToken(match, 'SALARY_SCALE', 0, `Nómina / Escala "${cleanKey}"`);
    return '0';
  });

  // 3. Reemplazar métricas históricas: [METRICA:CODIGO] o [METRICA]
  res = res.replace(/\[((?:ORD_)?(?:ACUM|PROM(?:_FIJO)?|MEJOR|MAYOR)_(?:6M|12M|ANUAL|SEMESTRE)(?:_(?:ANT|ORD|ANT_ORD|ORD_ANT))?)(?::([^\]]+))?\]/gi, (match, metric, conceptCode) => {
    const val = resolveHistoricalMetric(metric, conceptCode, context, historicalData, traceCollector);
    return String(val);
  });

  // 3b. Reemplazar cantidad / unidades de conceptos: [CANTIDAD:CODIGO], [UNIDADES:CODIGO], [CODIGO:CANTIDAD], [CODIGO:UNIDADES]
  res = res.replace(/\[(?:(?:CANTIDAD|UNIDADES):([A-Z0-9_]+)|([A-Z0-9_]+):(CANTIDAD|UNIDADES))\]/gi, (match, code1, code2) => {
    const targetCode = (code1 || code2).trim().toUpperCase();
    let out = '0';
    if (context.conceptUnitsMap && context.conceptUnitsMap.has(targetCode)) {
      out = String(context.conceptUnitsMap.get(targetCode));
    } else if (context[`${targetCode}_CANTIDAD`] !== undefined) {
      out = String(context[`${targetCode}_CANTIDAD`]);
    } else if (context[`${targetCode}_UNIDADES`] !== undefined) {
      out = String(context[`${targetCode}_UNIDADES`]);
    } else {
      const numOnly = targetCode.replace(/\D/g, '');
      if (numOnly && context.conceptUnitsMap && context.conceptUnitsMap.has(numOnly)) {
        out = String(context.conceptUnitsMap.get(numOnly));
      } else if (numOnly && context[`${numOnly}_CANTIDAD`] !== undefined) {
        out = String(context[`${numOnly}_CANTIDAD`]);
      } else if (Array.isArray(context.calculatedItems)) {
        const it = context.calculatedItems.find((i) => String(i.conceptCode).toUpperCase() === targetCode || (numOnly && String(i.conceptCode).replace(/\D/g, '') === numOnly));
        if (it && it.units !== undefined && it.units !== null) {
          out = String(it.units);
        }
      }
    }
    recordToken(match, 'QUANTITY', Number(out), `Unidades/Cantidad de ${targetCode}`);
    return out;
  });

  // 4. Reemplazar tokens simples [CODIGO] o [VARIABLE]
  res = res.replace(/\[([A-Z0-9_]+)\]/gi, (match, token) => {
    const cleanToken = token.trim();
    const upperToken = cleanToken.toUpperCase();
    const isConceptCode = /^[A-Z]{2}\d{4}$|^\d{3,4}$/.test(upperToken);

    // Variables de fechas relevantes para la liquidación
    const DATE_VARIABLES = new Set([
      'FECHA_LIQUIDACION', 'LIQUIDATION_DATE',
      'FECHA_INGRESO', 'FECHA_EGRESO', 'FECHA_BAJA', 'FECHA_PAGO',
      'INICIO_SEMESTRE', 'INICIO_SEMESTRE_1', 'INICIO_SEMESTRE_2',
      'FIN_SEMESTRE', 'FIN_SEMESTRE_1', 'FIN_SEMESTRE_2',
      'INICIO_MES', 'FIN_MES', 'INICIO_ANIO', 'FIN_ANIO'
    ]);
    if (DATE_VARIABLES.has(upperToken)) {
      const d = resolveDateValue(upperToken, context);
      if (d) {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        const iso = `${y}-${m}-${day}`;
        recordToken(match, 'DATE', iso, 'Fecha de contexto');
        return `'${iso}'`;
      }
      recordToken(match, 'DATE', '', 'Fecha no informada en legajo/período');
      return "''";
    }

    const retVal = (valStr, category, detail) => {
      const num = Number(valStr);
      recordToken(match, category, Number.isNaN(num) ? valStr : num, detail);
      return String(valStr);
    };

    // Variables de novedad del propio concepto
    if (upperToken === 'CANTIDAD' || upperToken === 'PROPIO_VALOR' || upperToken === 'UNIDADES') {
      return retVal(context.CANTIDAD !== undefined ? context.CANTIDAD : (context.UNIDADES || 0), 'NOVELTY', 'Unidades / Cantidad de novedad');
    }
    if (upperToken === 'HORAS') {
      return retVal(context.HORAS !== undefined ? context.HORAS : (context.CANTIDAD || 0), 'NOVELTY', 'Horas cargadas en novedad');
    }
    if (upperToken === 'PORCENTAJE') {
      return retVal(context.PORCENTAJE !== undefined ? context.PORCENTAJE : ((context.CANTIDAD || 0) / 100), 'NOVELTY', 'Porcentaje decimal (unidad / 100)');
    }
    if (upperToken === 'PORCENTAJE_ENTERO') {
      return retVal(context.PORCENTAJE_ENTERO !== undefined ? context.PORCENTAJE_ENTERO : (context.CANTIDAD || 0), 'NOVELTY', 'Porcentaje entero');
    }
    if (upperToken === 'VALOR_BASE' || upperToken === 'VALOR_DEFECTO' || upperToken === 'DEFECTO') {
      return retVal(context.VALOR_BASE !== undefined ? context.VALOR_BASE : (context.defaultValue || 0), 'VARIABLE', 'Valor por defecto del concepto');
    }
    if (upperToken === 'IMPORTE' || upperToken === 'MONTO' || upperToken === 'VALOR_NOVEDAD') {
      return retVal(context.IMPORTE !== undefined ? context.IMPORTE : (context.VALOR_BASE !== undefined ? context.VALOR_BASE : (context.defaultValue || 0)), 'NOVELTY', 'Importe de novedad o valor base');
    }

    // Totales de grupo
    if (upperToken === 'TOTAL_REMUNERATIVO') return retVal(Number(context.TOTAL_REMUNERATIVO || 0), 'GROUP_TOTAL', 'Subtotal remunerativo pre-calculado');
    if (upperToken === 'TOTAL_NO_REMUNERATIVO') return retVal(Number(context.TOTAL_NO_REMUNERATIVO || 0), 'GROUP_TOTAL', 'Subtotal no remunerativo pre-calculado');
    if (upperToken === 'TOTAL_DEDUCCIONES') return retVal(Number(context.TOTAL_DEDUCCIONES || 0), 'GROUP_TOTAL', 'Subtotal deducciones pre-calculadas');
    if (upperToken === 'TOTAL_BRUTO') {
      return retVal(Number((context.TOTAL_REMUNERATIVO || 0) + (context.TOTAL_NO_REMUNERATIVO || 0)), 'GROUP_TOTAL', 'Bruto total pre-calculado');
    }

    // Variables de jornada y coeficiente de tiempo parcial
    if (upperToken === 'COEFICIENTE_JORNADA' || upperToken === 'PORCENTAJE_JORNADA_DECIMAL' || upperToken === 'PROPORCION_JORNADA') {
      if (context.COEFICIENTE_JORNADA !== undefined && context.COEFICIENTE_JORNADA !== null) {
        return retVal(context.COEFICIENTE_JORNADA, 'VARIABLE', 'Coeficiente de jornada del legajo');
      }
      if (context.PORCENTAJE_JORNADA !== undefined && context.PORCENTAJE_JORNADA !== null) {
        return retVal(Math.round((Number(context.PORCENTAJE_JORNADA) / 100) * 10000) / 10000, 'VARIABLE', 'Coeficiente de jornada (pct / 100)');
      }
      return retVal('1', 'VARIABLE', 'Jornada completa por defecto');
    }
    if (upperToken === 'PORCENTAJE_JORNADA' || upperToken === 'JORNADA_PORCENTAJE') {
      if (context.PORCENTAJE_JORNADA !== undefined && context.PORCENTAJE_JORNADA !== null) {
        return retVal(context.PORCENTAJE_JORNADA, 'VARIABLE', 'Porcentaje de jornada del legajo');
      }
      if (context.COEFICIENTE_JORNADA !== undefined && context.COEFICIENTE_JORNADA !== null) {
        return retVal(Math.round(Number(context.COEFICIENTE_JORNADA) * 100 * 100) / 100, 'VARIABLE', 'Porcentaje de jornada calculado');
      }
      return retVal('100', 'VARIABLE', 'Jornada 100% por defecto');
    }
    if (upperToken === 'ES_JORNADA_PARCIAL') {
      return retVal(context.ES_JORNADA_PARCIAL !== undefined ? context.ES_JORNADA_PARCIAL : 0, 'VARIABLE', 'Indicador de tiempo parcial (Art. 92 ter LCT)');
    }

    // Variables de adherentes de Obra Social (Ley 23.660)
    if (upperToken === 'CANTIDAD_ADHERENTES' || upperToken === 'ADHERENTES' || upperToken === 'ADHERENTES_OS') {
      return retVal(Number(context.CANTIDAD_ADHERENTES ?? context.ADHERENTES ?? context.ADHERENTES_OS ?? 0), 'VARIABLE', 'Adherentes Obra Social (Ley 23.660)');
    }

    // Base de Obra Social y Base Completa proyectada
    if (upperToken === 'BASE_OBRA_SOCIAL_COMPLETA') {
      const bComp = Number(context.BASE_OBRA_SOCIAL_COMPLETA || 0);
      const bOs = Number(context.BASE_OBRA_SOCIAL || 0);
      const bRemun = Number(context.TOTAL_REMUNERATIVO || 0);
      return retVal(bComp > 0 ? bComp : (bOs > 0 ? bOs : bRemun), 'VARIABLE', 'Base Obra Social jornada completa');
    }

    // Conceptos directos en el contexto
    if (context[cleanToken] !== undefined) {
      return retVal(context[cleanToken], isConceptCode ? 'CONCEPT' : 'VARIABLE', isConceptCode ? `Importe de concepto ${cleanToken}` : 'Variable de legajo/entorno');
    }
    if (context[upperToken] !== undefined) {
      return retVal(context[upperToken], isConceptCode ? 'CONCEPT' : 'VARIABLE', isConceptCode ? `Importe de concepto ${upperToken}` : 'Variable de legajo/entorno');
    }

    // Consultar valor fijo global directo (ej: [SMVM])
    if (fixedValueResolver) {
      const fVal = fixedValueResolver(upperToken);
      if (fVal !== null && fVal !== undefined) return retVal(fVal, 'FIXED_VALUE', `Constante global ${upperToken}`);
    }

    // Consultar nómina directa si se utiliza por código directo (ej: [MUCAMA])
    if (salaryScaleResolver) {
      const sVal = salaryScaleResolver(upperToken);
      if (sVal !== null && sVal !== undefined) return retVal(sVal, 'SALARY_SCALE', `Nómina / Escala ${upperToken}`);
    }

    return retVal('0', isConceptCode ? 'CONCEPT' : 'VARIABLE', 'Sin valor en contexto previo (0)');
  });

  return res;
}

import { evaluateMathExpression } from '../../utils/mathParser.js';

/**
 * Evalúa una expresión matemática simple o relacional mediante parser AST/RPN seguro sin `new Function`.
 */
export function evaluateSafeExpression(expr) {
  return evaluateMathExpression(expr, { arithmeticOnly: false, fallback: 0 });
}

export const evaluateBasicMath = evaluateSafeExpression;

function cleanOperandString(str) {
  if (str === null || str === undefined) return '';
  let s = String(str).trim();
  if ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"'))) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

function isQuotedString(str) {
  if (!str) return false;
  const s = str.trim();
  return (s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"'));
}

function splitByLogicalOp(str, opRegex) {
  const parts = [];
  let depth = 0;
  let inQuotes = false;
  let quoteChar = '';
  let lastIdx = 0;

  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "'" || ch === '"') {
      if (!inQuotes) {
        inQuotes = true;
        quoteChar = ch;
      } else if (quoteChar === ch) {
        inQuotes = false;
      }
    } else if (!inQuotes) {
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      else if (depth === 0) {
        const remaining = str.substring(i);
        const match = remaining.match(opRegex);
        if (match && remaining.startsWith(match[0])) {
          parts.push(str.substring(lastIdx, i).trim());
          i += match[0].length - 1;
          lastIdx = i + 1;
        }
      }
    }
  }
  parts.push(str.substring(lastIdx).trim());
  return parts.filter(Boolean);
}

function evaluateSingleComparison(rawCond, context = {}, historicalData = {}, matrixResolver = null, fixedValueResolver = null, salaryScaleResolver = null, traceCollector = null) {
  if (!rawCond || typeof rawCond !== 'string') return false;

  let condStr = rawCond.trim();
  // Quitar paréntesis redundantes envolventes: ej. "([A] >= 5)" -> "[A] >= 5"
  while (condStr.startsWith('(') && condStr.endsWith(')')) {
    let depth = 0;
    let balanced = true;
    for (let i = 0; i < condStr.length - 1; i++) {
      if (condStr[i] === '(') depth++;
      else if (condStr[i] === ')') depth--;
      if (depth === 0) {
        balanced = false;
        break;
      }
    }
    if (balanced) {
      condStr = condStr.slice(1, -1).trim();
    } else {
      break;
    }
  }

  const operators = ['>=', '<=', '!=', '<>', '==', '=', '>', '<'];
  let opFound = null;
  let opIndex = -1;

  // Buscar operador en nivel superior (profundidad 0 de paréntesis y fuera de comillas)
  let depth = 0;
  let inQuotes = false;
  let quoteChar = '';
  for (let i = 0; i < condStr.length; i++) {
    const ch = condStr[i];
    if (ch === "'" || ch === '"') {
      if (!inQuotes) {
        inQuotes = true;
        quoteChar = ch;
      } else if (quoteChar === ch) {
        inQuotes = false;
      }
    } else if (!inQuotes) {
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      else if (depth === 0) {
        for (const op of operators) {
          if (condStr.startsWith(op, i)) {
            opFound = op;
            opIndex = i;
            break;
          }
        }
        if (opFound) break;
      }
    }
  }

  if (!opFound) {
    // Si no tiene comparador, se evalúa como verdad si el valor numérico es distinto de 0
    const val = evaluateFormula(condStr, context, historicalData, matrixResolver, fixedValueResolver, salaryScaleResolver, traceCollector);
    return Boolean(val && val !== 0);
  }

  const leftStr = condStr.substring(0, opIndex).trim();
  const rightStr = condStr.substring(opIndex + opFound.length).trim();

  // 1. Si ambos lados representan fechas válidas (literales o variables)
  const dLeft = resolveDateValue(leftStr, context);
  const dRight = resolveDateValue(rightStr, context);
  if (dLeft && dRight) {
    const tLeft = dLeft.getTime();
    const tRight = dRight.getTime();
    switch (opFound) {
      case '>=': return tLeft >= tRight;
      case '<=': return tLeft <= tRight;
      case '!=':
      case '<>': return tLeft !== tRight;
      case '==':
      case '=': return tLeft === tRight;
      case '>': return tLeft > tRight;
      case '<': return tLeft < tRight;
      default: return false;
    }
  }

  // 2. Normalizar coma decimal (ej. "10,5" -> "10.5") y comparar texto solo cuando corresponde
  const isLeftQuoted = isQuotedString(leftStr);
  const isRightQuoted = isQuotedString(rightStr);
  const cleanLeft = cleanOperandString(leftStr);
  const cleanRight = cleanOperandString(rightStr);
  const normalizeDecimal = (s) => {
    const t = String(s ?? '').trim();
    return /^-?\d+,\d+$/.test(t) ? t.replace(',', '.') : t;
  };
  const normLeft = normalizeDecimal(cleanLeft);
  const normRight = normalizeDecimal(cleanRight);

  if (isLeftQuoted || isRightQuoted) {
    const resLeft = substituteTokens(cleanLeft, context, historicalData, matrixResolver, fixedValueResolver, salaryScaleResolver, traceCollector);
    const resRight = substituteTokens(cleanRight, context, historicalData, matrixResolver, fixedValueResolver, salaryScaleResolver, traceCollector);
    const s1 = cleanOperandString(resLeft).toUpperCase();
    const s2 = cleanOperandString(resRight).toUpperCase();

    switch (opFound) {
      case '==':
      case '=': return s1 === s2;
      case '!=':
      case '<>': return s1 !== s2;
      case '>': return s1 > s2;
      case '<': return s1 < s2;
      case '>=': return s1 >= s2;
      case '<=': return s1 <= s2;
      default: return false;
    }
  }

  const isSimpleLeftNum = normLeft !== '' && !isNaN(Number(normLeft));
  const isSimpleRightNum = normRight !== '' && !isNaN(Number(normRight));
  if (!isSimpleLeftNum || !isSimpleRightNum) {
    const subLeft = substituteTokens(normLeft, context, historicalData, matrixResolver, fixedValueResolver, salaryScaleResolver, traceCollector);
    const subRight = substituteTokens(normRight, context, historicalData, matrixResolver, fixedValueResolver, salaryScaleResolver, traceCollector);
    const sLeft = normalizeDecimal(cleanOperandString(subLeft));
    const sRight = normalizeDecimal(cleanOperandString(subRight));
    const leftNumCheck = sLeft !== '' && Number.isFinite(Number(sLeft));
    const rightNumCheck = sRight !== '' && Number.isFinite(Number(sRight));
    const hasMathOp = /[+\-*/]/.test(sLeft) || /[+\-*/]/.test(sRight);
    if (!hasMathOp && (!leftNumCheck || !rightNumCheck)) {
      const s1 = cleanOperandString(subLeft).toUpperCase();
      const s2 = cleanOperandString(subRight).toUpperCase();
      switch (opFound) {
        case '==':
        case '=': return s1 === s2;
        case '!=':
        case '<>': return s1 !== s2;
        case '>': return s1 > s2;
        case '<': return s1 < s2;
        case '>=': return s1 >= s2;
        case '<=': return s1 <= s2;
        default: return false;
      }
    }
  }

  // 3. Comparación numérica / matemática (respetando comas decimales normalizadas)
  const leftVal = isSimpleLeftNum
    ? Number(normLeft)
    : evaluateFormula(normLeft, context, historicalData, matrixResolver, fixedValueResolver, salaryScaleResolver, traceCollector);
  const rightVal = isSimpleRightNum
    ? Number(normRight)
    : evaluateFormula(normRight, context, historicalData, matrixResolver, fixedValueResolver, salaryScaleResolver, traceCollector);

  switch (opFound) {
    case '>=': return leftVal >= rightVal;
    case '<=': return leftVal <= rightVal;
    case '!=':
    case '<>': return leftVal !== rightVal;
    case '==':
    case '=': return leftVal === rightVal;
    case '>': return leftVal > rightVal;
    case '<': return leftVal < rightVal;
    default: return false;
  }
}

/**
 * Evalúa expresiones condicionales y comparaciones (>, <, >=, <=, ==, !=, =),
 * soportando operadores lógicos en castellano (Y, O) e inglés (AND, OR).
 */
export function evaluateCondition(condStr, context = {}, historicalData = {}, matrixResolver = null, fixedValueResolver = null, salaryScaleResolver = null, traceCollector = null) {
  if (!condStr || typeof condStr !== 'string') return false;

  // 1. Separar por operador 'O' (OR) en nivel superior
  const orParts = splitByLogicalOp(condStr, /^(?:\s+(?:O|OR)\s+|\|\|)/i);
  if (orParts.length > 1) {
    return orParts.some((orBranch) => evaluateCondition(orBranch, context, historicalData, matrixResolver, fixedValueResolver, salaryScaleResolver, traceCollector));
  }

  // 2. Separar por operador 'Y' (AND) en nivel superior
  const andParts = splitByLogicalOp(condStr, /^(?:\s+(?:Y|AND)\s+|&&)/i);
  if (andParts.length > 1) {
    return andParts.every((andBranch) => evaluateCondition(andBranch, context, historicalData, matrixResolver, fixedValueResolver, salaryScaleResolver, traceCollector));
  }

  // 3. Evaluar condición individual simple
  return evaluateSingleComparison(condStr, context, historicalData, matrixResolver, fixedValueResolver, salaryScaleResolver, traceCollector);
}

/**
 * Resuelve una fórmula textual sustituyendo todos los tokens de conceptos/variables
 * y evaluando las llamadas a funciones (DIF_DIAS, DIF_MESES, DIF_ANIOS, DIF_FECHA,
 * TOPE_MAX, TOPE_MIN, LIMITAR, SI/IF, MIN, MAX, REDONDEAR/ROUND, ABS, CEIL, FLOOR)
 * por sus valores numéricos resultantes, manteniendo los operadores aritméticos básicos
 * para su clara auditoría (ej: "1790000 * 80 / 360").
 * 
 * @param {string} formulaStr - Expresión de cálculo
 * @param {object} context - Variables del empleado y conceptos calculados
 * @param {object} historicalData - Recibos históricos para acumulados
 * @param {function} matrixResolver - Helper para evaluar matrices
 * @param {function} fixedValueResolver - Helper para constantes globales
 * @param {function} salaryScaleResolver - Helper para escalas salariales / nóminas
 * @returns {string} Expresión matemática con funciones y tokens evaluados
 */
export function resolveFormulaExpression(formulaStr, context = {}, historicalData = {}, matrixResolver = null, fixedValueResolver = null, salaryScaleResolver = null, traceCollector = null) {
  if (!formulaStr || typeof formulaStr !== 'string') return '';

  let expr = formulaStr.trim();
  if (!expr) return '';

  // 1. Reemplazo preliminar de tokens directos
  expr = substituteTokens(expr, context, historicalData, matrixResolver, fixedValueResolver, salaryScaleResolver, traceCollector);

  // 2. Soporte para operador infijo de topes |<= (techo) y |>= (piso) si el usuario los utilizara
  if (expr.includes('|<=') || expr.includes('|>=') || expr.includes('<|') || expr.includes('|>')) {
    expr = expr.replace(/(.+?)\s*(?:\|<=|<\|)\s*(.+)/g, 'TOPE_MAX($1, $2)');
    expr = expr.replace(/(.+?)\s*(?:\|>=|\|>)\s*(.+)/g, 'TOPE_MIN($1, $2)');
  }

  // 3. Procesar llamadas a funciones de forma iterativa desde las más anidadas
  const functionRegex = /(TOPE_MAX|TOPE_MIN|LIMITAR|SI|IF|MIN|MAX|REDONDEAR|ROUND|ABS|CEIL|FLOOR|DIF_DIAS|DIF_MESES|DIF_ANIOS|DIF_FECHA|DIFERENCIA_FECHAS)\s*\(/i;

  let safetyLimit = 50;
  while (functionRegex.test(expr) && safetyLimit > 0) {
    safetyLimit--;

    // Buscar el último nombre de función antes de un '('
    const matches = [...expr.matchAll(/(TOPE_MAX|TOPE_MIN|LIMITAR|SI|IF|MIN|MAX|REDONDEAR|ROUND|ABS|CEIL|FLOOR|DIF_DIAS|DIF_MESES|DIF_ANIOS|DIF_FECHA|DIFERENCIA_FECHAS)\s*\(/gi)];
    if (matches.length === 0) break;

    // Tomar la última función encontrada para resolver de adentro hacia afuera
    const lastMatch = matches[matches.length - 1];
    const innermostName = lastMatch[1].toUpperCase();
    const innermostStart = lastMatch.index;
    const openParenIdx = innermostStart + lastMatch[0].length - 1;

    // Encontrar su paréntesis de cierre correspondiente
    let depth = 1;
    let closeParenIdx = -1;
    for (let i = openParenIdx + 1; i < expr.length; i++) {
      if (expr[i] === '(') depth++;
      else if (expr[i] === ')') {
        depth--;
        if (depth === 0) {
          closeParenIdx = i;
          break;
        }
      }
    }

    if (closeParenIdx === -1) {
      // Paréntesis desbalanceado
      break;
    }

    const innerArgsStr = expr.substring(openParenIdx + 1, closeParenIdx);
    const args = splitArguments(innerArgsStr);
    let resolvedVal = 0;
    let stepDetail = '';

    if (innermostName === 'SI' || innermostName === 'IF') {
      if (args.length >= 2) {
        const isTrue = evaluateCondition(args[0], context, historicalData, matrixResolver, fixedValueResolver, salaryScaleResolver, traceCollector);
        const branchExpr = isTrue ? args[1] : (args[2] !== undefined ? args[2] : '0');
        resolvedVal = evaluateFormula(branchExpr, context, historicalData, matrixResolver, fixedValueResolver, salaryScaleResolver, traceCollector);
        stepDetail = `Condición (${args[0].trim()}) => ${isTrue ? 'VERDADERO' : 'FALSO'} → rama [${branchExpr.trim()}]`;
      }
    } else if (innermostName === 'TOPE_MAX') {
      const val = evaluateFormula(args[0] || '0', context, historicalData, matrixResolver, fixedValueResolver, salaryScaleResolver, traceCollector);
      const maxVal = evaluateFormula(args[1] || '0', context, historicalData, matrixResolver, fixedValueResolver, salaryScaleResolver, traceCollector);
      resolvedVal = Math.min(val, maxVal);
      stepDetail = `min(${val}, techo ${maxVal})`;
    } else if (innermostName === 'TOPE_MIN') {
      const val = evaluateFormula(args[0] || '0', context, historicalData, matrixResolver, fixedValueResolver, salaryScaleResolver, traceCollector);
      const minVal = evaluateFormula(args[1] || '0', context, historicalData, matrixResolver, fixedValueResolver, salaryScaleResolver, traceCollector);
      resolvedVal = Math.max(val, minVal);
      stepDetail = `max(${val}, piso ${minVal})`;
    } else if (innermostName === 'LIMITAR') {
      const val = evaluateFormula(args[0] || '0', context, historicalData, matrixResolver, fixedValueResolver, salaryScaleResolver, traceCollector);
      const minVal = evaluateFormula(args[1] || '0', context, historicalData, matrixResolver, fixedValueResolver, salaryScaleResolver, traceCollector);
      const maxVal = evaluateFormula(args[2] || '0', context, historicalData, matrixResolver, fixedValueResolver, salaryScaleResolver, traceCollector);
      resolvedVal = Math.min(Math.max(val, minVal), maxVal);
      stepDetail = `Acotar ${val} al rango [${minVal}, ${maxVal}]`;
    } else if (innermostName === 'MIN') {
      const evaluatedArgs = args.map((a) => evaluateFormula(a, context, historicalData, matrixResolver, fixedValueResolver, salaryScaleResolver, traceCollector));
      resolvedVal = Math.min(...evaluatedArgs);
      stepDetail = `Mínimo entre (${evaluatedArgs.join(', ')})`;
    } else if (innermostName === 'MAX') {
      const evaluatedArgs = args.map((a) => evaluateFormula(a, context, historicalData, matrixResolver, fixedValueResolver, salaryScaleResolver, traceCollector));
      resolvedVal = Math.max(...evaluatedArgs);
      stepDetail = `Máximo entre (${evaluatedArgs.join(', ')})`;
    } else if (innermostName === 'REDONDEAR' || innermostName === 'ROUND') {
      const val = evaluateFormula(args[0] || '0', context, historicalData, matrixResolver, fixedValueResolver, salaryScaleResolver, traceCollector);
      const decimals = Math.max(0, Math.floor(evaluateFormula(args[1] || '2', context, historicalData, matrixResolver, fixedValueResolver, salaryScaleResolver, traceCollector)));
      const factor = Math.pow(10, decimals);
      resolvedVal = Math.round(val * factor) / factor;
      stepDetail = `Redondeo de ${val} a ${decimals} decimal(es)`;
    } else if (innermostName === 'ABS') {
      const val = evaluateFormula(args[0] || '0', context, historicalData, matrixResolver, fixedValueResolver, salaryScaleResolver, traceCollector);
      resolvedVal = Math.abs(val);
      stepDetail = `Valor absoluto de ${val}`;
    } else if (innermostName === 'CEIL') {
      const val = evaluateFormula(args[0] || '0', context, historicalData, matrixResolver, fixedValueResolver, salaryScaleResolver, traceCollector);
      resolvedVal = Math.ceil(val);
      stepDetail = `Techo entero de ${val}`;
    } else if (innermostName === 'FLOOR') {
      const val = evaluateFormula(args[0] || '0', context, historicalData, matrixResolver, fixedValueResolver, salaryScaleResolver, traceCollector);
      resolvedVal = Math.floor(val);
      stepDetail = `Piso entero de ${val}`;
    } else if (innermostName === 'DIF_DIAS') {
      const d1 = resolveDateValue(args[0], context);
      const d2 = resolveDateValue(args[1], context);
      const inclusive = args[2] ? (String(args[2]).replace(/['"]/g, '').trim().toLowerCase() === 'true' || String(args[2]).trim() === '1' || String(args[2]).replace(/['"]/g, '').trim().toUpperCase() === 'INCLUSIVO') : false;
      if (!d1 || !d2 || d1.getTime() > d2.getTime()) {
        resolvedVal = 0;
      } else {
        const diffMs = d2.getTime() - d1.getTime();
        const diffDays = Math.round(diffMs / 86400000);
        resolvedVal = inclusive ? diffDays + 1 : diffDays;
      }
      stepDetail = `${d1 ? d1.toISOString().slice(0, 10) : '?'} → ${d2 ? d2.toISOString().slice(0, 10) : '?'}${inclusive ? ' (inclusivo)' : ''}`;
    } else if (innermostName === 'DIF_MESES') {
      const d1 = resolveDateValue(args[0], context);
      const d2 = resolveDateValue(args[1], context);
      if (!d1 || !d2 || d1.getTime() > d2.getTime()) {
        resolvedVal = 0;
      } else {
        let months = (d2.getFullYear() - d1.getFullYear()) * 12 + (d2.getMonth() - d1.getMonth());
        if (d2.getDate() < d1.getDate()) {
          months--;
        }
        resolvedVal = Math.max(0, months);
      }
      stepDetail = `${d1 ? d1.toISOString().slice(0, 10) : '?'} → ${d2 ? d2.toISOString().slice(0, 10) : '?'} (meses)`;
    } else if (innermostName === 'DIF_ANIOS') {
      const d1 = resolveDateValue(args[0], context);
      const d2 = resolveDateValue(args[1], context);
      if (!d1 || !d2 || d1.getTime() > d2.getTime()) {
        resolvedVal = 0;
      } else {
        let years = d2.getFullYear() - d1.getFullYear();
        const mDiff = d2.getMonth() - d1.getMonth();
        if (mDiff < 0 || (mDiff === 0 && d2.getDate() < d1.getDate())) {
          years--;
        }
        resolvedVal = Math.max(0, years);
      }
      stepDetail = `${d1 ? d1.toISOString().slice(0, 10) : '?'} → ${d2 ? d2.toISOString().slice(0, 10) : '?'} (años)`;
    } else if (innermostName === 'DIF_FECHA' || innermostName === 'DIFERENCIA_FECHAS') {
      const d1 = resolveDateValue(args[0], context);
      const d2 = resolveDateValue(args[1], context);
      const unit = String(args[2] || 'DIAS').replace(/['"]/g, '').trim().toUpperCase();
      const inclusive = args[3] ? (String(args[3]).replace(/['"]/g, '').trim().toLowerCase() === 'true' || String(args[3]).trim() === '1' || String(args[3]).replace(/['"]/g, '').trim().toUpperCase() === 'INCLUSIVO') : false;
      if (!d1 || !d2 || d1.getTime() > d2.getTime()) {
        resolvedVal = 0;
      } else if (unit.startsWith('DIA') || unit === 'D') {
        const diffMs = d2.getTime() - d1.getTime();
        const diffDays = Math.round(diffMs / 86400000);
        resolvedVal = inclusive ? diffDays + 1 : diffDays;
      } else if (unit.startsWith('MES') || unit === 'M') {
        let months = (d2.getFullYear() - d1.getFullYear()) * 12 + (d2.getMonth() - d1.getMonth());
        if (d2.getDate() < d1.getDate()) months--;
        resolvedVal = Math.max(0, months);
      } else if (unit.startsWith('AN') || unit.startsWith('AÑ') || unit === 'Y' || unit === 'A') {
        let years = d2.getFullYear() - d1.getFullYear();
        const mDiff = d2.getMonth() - d1.getMonth();
        if (mDiff < 0 || (mDiff === 0 && d2.getDate() < d1.getDate())) years--;
        resolvedVal = Math.max(0, years);
      } else {
        resolvedVal = 0;
      }
      stepDetail = `${d1 ? d1.toISOString().slice(0, 10) : '?'} → ${d2 ? d2.toISOString().slice(0, 10) : '?'} (${unit})`;
    }

    if (traceCollector && Array.isArray(traceCollector.steps)) {
      traceCollector.steps.push({
        step: traceCollector.steps.length + 1,
        fn: innermostName,
        rawCall: `${innermostName}(${innerArgsStr})`,
        detail: stepDetail,
        result: resolvedVal,
      });
    }

    // Reemplazar la llamada por el valor numérico
    expr = expr.substring(0, innermostStart) + String(resolvedVal) + expr.substring(closeParenIdx + 1);
  }

  return expr;
}

export function evaluateFormulaWithExplanation(formulaStr, context = {}, historicalData = {}, matrixResolver = null, fixedValueResolver = null, salaryScaleResolver = null, traceCollector = null) {
  if (!formulaStr || typeof formulaStr !== 'string') {
    return { amount: 0, explanation: null };
  }

  const resolvedExpr = resolveFormulaExpression(formulaStr, context, historicalData, matrixResolver, fixedValueResolver, salaryScaleResolver, traceCollector);
  if (!resolvedExpr) {
    return { amount: 0, explanation: null };
  }

  const finalVal = evaluateBasicMath(resolvedExpr);
  return {
    amount: Math.round(finalVal * 100) / 100,
    explanation: resolvedExpr,
  };
}

export function evaluateFormula(formulaStr, context = {}, historicalData = {}, matrixResolver = null, fixedValueResolver = null, salaryScaleResolver = null, traceCollector = null) {
  return evaluateFormulaWithExplanation(
    formulaStr,
    context,
    historicalData,
    matrixResolver,
    fixedValueResolver,
    salaryScaleResolver,
    traceCollector
  ).amount;
}

/**
 * Ejecuta la evaluación de una fórmula capturando la traza completa de tokens sustituidos,
 * pasos intermedios de funciones, expresión aritmética final y resultado redondeado a 2 decimales.
 */
export function traceFormulaEvaluation(formulaStr, context = {}, historicalData = {}, matrixResolver = null, fixedValueResolver = null, salaryScaleResolver = null) {
  if (!formulaStr || typeof formulaStr !== 'string' || !formulaStr.trim()) {
    return {
      rawFormula: '',
      substitutedExpression: '0',
      result: 0,
      tokensTrace: [],
      functionSteps: [],
    };
  }

  const traceCollector = { tokens: [], steps: [] };
  const resolvedExpr = resolveFormulaExpression(
    formulaStr,
    context,
    historicalData,
    matrixResolver,
    fixedValueResolver,
    salaryScaleResolver,
    traceCollector
  );
  const rawFinal = resolvedExpr ? evaluateBasicMath(resolvedExpr) : 0;
  const result = Number.isFinite(rawFinal) ? Math.round(rawFinal * 100) / 100 : 0;

  // Deduplicar tokens manteniendo orden de primera aparición
  const seenTokens = new Map();
  for (const tk of traceCollector.tokens) {
    const key = String(tk.token || '').toUpperCase();
    if (!seenTokens.has(key)) {
      seenTokens.set(key, {
        token: tk.token,
        category: tk.category,
        value: tk.value,
        detail: tk.detail,
        occurrences: 1,
      });
    } else {
      const existing = seenTokens.get(key);
      existing.occurrences += 1;
    }
  }

  return {
    rawFormula: formulaStr.trim(),
    substitutedExpression: resolvedExpr || '0',
    result,
    tokensTrace: Array.from(seenTokens.values()),
    functionSteps: traceCollector.steps,
  };
}
