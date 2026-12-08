/**
 * Validadores oficiales argentinos (BCRA CBU/CVU Módulo 10 y AFIP/ARCA/ANSES CUIT/CUIL Módulo 11).
 * Fuente única de verdad en backend, mantenida sincronizada con public/js/utils/helpers.js.
 */

export const BCRA_BANK_CODES = {
  '000': 'CVU - Billetera Virtual (PSP)',
  '007': 'Banco de Galicia y Buenos Aires S.A.U.',
  '011': 'Banco de la Nación Argentina',
  '014': 'Banco de la Provincia de Buenos Aires',
  '015': 'Industrial and Commercial Bank of China (ICBC)',
  '016': 'Citibank N.A.',
  '017': 'Banco BBVA Argentina S.A.',
  '020': 'Banco de la Provincia de Córdoba S.A.',
  '027': 'Banco Supervielle S.A.',
  '029': 'Banco de la Ciudad de Buenos Aires',
  '034': 'Banco Patagonia S.A.',
  '044': 'Banco Hipotecario S.A.',
  '045': 'Banco de San Juan S.A.',
  '065': 'Banco Municipal de Rosario',
  '072': 'Banco Santander Argentina S.A.',
  '083': 'Banco del Chubut S.A.',
  '086': 'Banco de Santa Cruz S.A.',
  '093': 'Banco de la Pampa S.E.M.',
  '094': 'Banco de Corrientes S.A.',
  '097': 'Banco Provincia del Neuquén S.A.',
  '143': 'Brubank S.A.U.',
  '147': 'Banco Interfinanzas S.A.',
  '150': 'HSBC Bank Argentina S.A. / Galicia Más',
  '165': 'JPMorgan Chase Bank N.A.',
  '191': 'Banco Credicoop Cooperativo Limitado',
  '198': 'Banco de Valores S.A.',
  '247': 'Banco Roela S.A.',
  '254': 'Banco Mariva S.A.',
  '259': 'Banco BMA S.A.U. (ex Itaú)',
  '262': 'Bank of America N.A.',
  '266': 'BNP Paribas',
  '268': 'Banco Provincia de Tierra del Fuego',
  '269': 'Banco de la República Oriental del Uruguay',
  '277': 'Banco Sáenz S.A.',
  '281': 'Banco Meridian S.A.',
  '285': 'Banco Macro S.A.',
  '299': 'Banco Comafi S.A.',
  '300': 'Banco de Inversión y Comercio Exterior S.A. (BICE)',
  '301': 'Banco Piano S.A.',
  '305': 'Banco Julio S.A.',
  '309': 'Banco Rioja S.A.U.',
  '310': 'Banco del Sol S.A.',
  '311': 'Nuevo Banco del Chaco S.A.',
  '312': 'Banco Voii S.A.',
  '315': 'Banco de Formosa S.A.',
  '319': 'Banco CMF S.A.',
  '321': 'Banco de Santiago del Estero S.A.',
  '322': 'Banco Industrial S.A. (BIND)',
  '330': 'Nuevo Banco de Santa Fe S.A.',
  '331': 'Banco Cetelem Argentina S.A.',
  '332': 'Banco de Servicios Financieros S.A.',
  '336': 'Banco Bradesco Argentina S.A.U.',
  '338': 'Banco de Servicios y Transacciones S.A.',
  '339': 'RCI Banque S.A.',
  '340': 'BACS Banco de Crédito y Securitización S.A.',
  '341': 'Banco Másventas S.A.',
  '384': 'Uilo / Ualá Bank (ex Wilobank S.A.U.)',
  '386': 'Nuevo Banco de Entre Ríos S.A.',
  '389': 'Banco Columbia S.A.',
  '415': 'Reba Compañía Financiera S.A.',
  '426': 'Banco BICA S.A.',
  '431': 'Banco Coinag S.A.',
  '432': 'Banco de Comercio S.A.',
  '453': 'Naranja Digital Compañía Financiera S.A.U.',
};

const VALID_CUIT_PREFIXES = new Set(['20', '23', '24', '25', '26', '27', '30', '33', '34']);
const PERSON_CUIT_PREFIXES = new Set(['20', '23', '24', '25', '26', '27']);
const CUIT_WEIGHTS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
const CBU_WEIGHTS_B1 = [7, 1, 3, 9, 7, 1, 3];
const CBU_WEIGHTS_B2 = [3, 9, 7, 1, 3, 9, 7, 1, 3, 9, 7, 1, 3];

/**
 * Obtiene el nombre de la entidad financiera (o CVU) a partir de los 3 primeros dígitos de una CBU.
 */
export function getCbuBankName(cbu) {
  if (cbu === undefined || cbu === null) return null;
  const clean = String(cbu).replace(/\D/g, '');
  if (clean.length < 3) return null;
  const bankCode = clean.slice(0, 3);
  return BCRA_BANK_CODES[bankCode] || `Entidad Bancaria N° ${bankCode}`;
}

/**
 * Valida una CBU/CVU argentina de 22 dígitos según Com. BCRA "A" 2622 (Módulo 10 en Bloque 1 y Bloque 2).
 */
export function validateCbu(raw) {
  const clean = String(raw ?? '').replace(/\D/g, '');
  const bankCodePreview = clean.length >= 3 ? clean.slice(0, 3) : null;
  const bankNamePreview = bankCodePreview ? getCbuBankName(clean) : null;

  if (clean.length !== 22) {
    return {
      valid: false,
      normalized: clean,
      isCvu: false,
      bankCode: bankCodePreview,
      bankName: bankNamePreview,
      branchCode: null,
      errorCode: 'INVALID_LENGTH',
      errorMessage: 'El C.B.U. debe contener exactamente 22 dígitos numéricos.',
    };
  }

  const block1 = clean.slice(0, 8);
  const block2 = clean.slice(8, 22);
  if (/^0{22}$/.test(clean) || /^0{8}$/.test(block1) || /^0{14}$/.test(block2)) {
    return {
      valid: false,
      normalized: clean,
      isCvu: false,
      bankCode: clean.slice(0, 3),
      bankName: bankNamePreview,
      branchCode: clean.slice(3, 7),
      errorCode: 'ALL_ZEROS',
      errorMessage: 'El C.B.U. no puede estar compuesto íntegramente por ceros en sus bloques.',
    };
  }

  let s1 = 0;
  for (let i = 0; i < 7; i++) {
    s1 += parseInt(clean[i], 10) * CBU_WEIGHTS_B1[i];
  }
  const d1 = (10 - (s1 % 10)) % 10;
  if (d1 !== parseInt(clean[7], 10)) {
    return {
      valid: false,
      normalized: clean,
      isCvu: clean.slice(0, 3) === '000',
      bankCode: clean.slice(0, 3),
      bankName: bankNamePreview,
      branchCode: clean.slice(3, 7),
      errorCode: 'INVALID_BLOCK1_CHECK_DIGIT',
      errorMessage: 'Dígito verificador del Bloque 1 (Entidad/Sucursal) incorrecto según algoritmo B.C.R.A.',
    };
  }

  let s2 = 0;
  for (let i = 0; i < 13; i++) {
    s2 += parseInt(clean[8 + i], 10) * CBU_WEIGHTS_B2[i];
  }
  const d2 = (10 - (s2 % 10)) % 10;
  if (d2 !== parseInt(clean[21], 10)) {
    return {
      valid: false,
      normalized: clean,
      isCvu: clean.slice(0, 3) === '000',
      bankCode: clean.slice(0, 3),
      bankName: bankNamePreview,
      branchCode: clean.slice(3, 7),
      errorCode: 'INVALID_BLOCK2_CHECK_DIGIT',
      errorMessage: 'Dígito verificador del Bloque 2 (Cuenta) incorrecto según algoritmo B.C.R.A.',
    };
  }

  const bankCode = clean.slice(0, 3);
  const isCvu = bankCode === '000';
  return {
    valid: true,
    normalized: clean,
    isCvu,
    bankCode,
    bankName: getCbuBankName(clean),
    branchCode: clean.slice(3, 7),
    errorCode: null,
    errorMessage: null,
  };
}

export function isValidCbu(cbu) {
  return validateCbu(cbu).valid;
}

/**
 * Formatea un CUIT/CUIL a XX-XXXXXXXX-X.
 */
export function formatCuit(cuit) {
  if (!cuit) return '';
  const clean = String(cuit).replace(/\D/g, '');
  if (clean.length !== 11) return String(cuit);
  return `${clean.slice(0, 2)}-${clean.slice(2, 10)}-${clean.slice(10)}`;
}

/**
 * Valida un CUIT/CUIL argentino mediante algoritmo Módulo 11 de AFIP/ARCA/ANSES.
 * Cuando sum % 11 === 1, el prefijo es matemáticamente inválido (debe conmutar a 23/33).
 */
export function isValidCuit(cuit) {
  if (typeof cuit !== 'string' && typeof cuit !== 'number') return false;
  const clean = String(cuit).replace(/\D/g, '');
  if (clean.length !== 11 || /^0{11}$/.test(clean)) return false;

  const prefix = clean.slice(0, 2);
  if (!VALID_CUIT_PREFIXES.has(prefix)) return false;

  let sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += parseInt(clean[i], 10) * CUIT_WEIGHTS[i];
  }

  const mod = sum % 11;
  if (mod === 1) return false;
  const verifier = mod === 0 ? 0 : 11 - mod;

  return verifier === parseInt(clean[10], 10);
}

/**
 * Calcula un CUIL sugerido a partir de DNI + género ('M' o 'F'), aplicando colisión Módulo 11 -> 23.
 * Para género 'X' (no binario, Decreto 476/2021) no infiere prefijo.
 */
export function suggestCuilFromDni(dniRaw, gender) {
  const g = String(gender || '').trim().toUpperCase();
  if (g === 'X') {
    return {
      suggested: null,
      formatted: null,
      prefix: null,
      usedCollisionRule: false,
      reason: 'NON_BINARY_MANUAL_CUIL',
    };
  }
  if (g !== 'M' && g !== 'F') {
    return {
      suggested: null,
      formatted: null,
      prefix: null,
      usedCollisionRule: false,
      reason: 'UNSUPPORTED_GENDER',
    };
  }

  const digits = String(dniRaw ?? '').replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 8 || /^0+$/.test(digits)) {
    return {
      suggested: null,
      formatted: null,
      prefix: null,
      usedCollisionRule: false,
      reason: 'INVALID_DNI_LENGTH',
    };
  }

  const dni8 = digits.padStart(8, '0');
  let prefix = g === 'F' ? '27' : '20';
  const base10 = `${prefix}${dni8}`;

  let sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += parseInt(base10[i], 10) * CUIT_WEIGHTS[i];
  }

  const mod = sum % 11;
  let verifier = 0;
  let usedCollisionRule = false;

  if (mod === 0) {
    verifier = 0;
  } else if (mod === 1) {
    prefix = '23';
    verifier = g === 'F' ? 4 : 9;
    usedCollisionRule = true;
  } else {
    verifier = 11 - mod;
  }

  const suggested = `${prefix}${dni8}${verifier}`;
  return {
    suggested,
    formatted: formatCuit(suggested),
    prefix,
    usedCollisionRule,
    reason: null,
  };
}

/**
 * Extrae el DNI (sin ceros iniciales) desde un CUIL de persona física válido.
 */
export function extractDniFromCuil(cuilRaw) {
  if (!isValidCuit(cuilRaw)) return null;
  const clean = String(cuilRaw).replace(/\D/g, '');
  if (!PERSON_CUIT_PREFIXES.has(clean.slice(0, 2))) return null;
  const stripped = clean.slice(2, 10).replace(/^0+/, '');
  return stripped || null;
}

/**
 * Verifica consistencia entre DNI y los 8 dígitos centrales del CUIL (aviso no bloqueante).
 */
export function checkDniCuilConsistency(docType, docNumber, cuilRaw) {
  if (String(docType || 'DNI').trim().toUpperCase() !== 'DNI') {
    return { applicable: false, matches: true, warning: null };
  }
  if (!isValidCuit(cuilRaw) || !docNumber) {
    return { applicable: false, matches: true, warning: null };
  }
  const cleanDoc = String(docNumber).replace(/\D/g, '');
  if (cleanDoc.length < 7 || cleanDoc.length > 8) {
    return { applicable: false, matches: true, warning: null };
  }
  const dni8 = cleanDoc.padStart(8, '0');
  const cuilDni8 = String(cuilRaw).replace(/\D/g, '').slice(2, 10);
  if (dni8 !== cuilDni8) {
    return {
      applicable: true,
      matches: false,
      warning:
        'El número de DNI no coincide con los 8 dígitos centrales del CUIL. Verificá si corresponde a un cambio de documento o CUIL de extranjero/provisorio.',
    };
  }
  return { applicable: true, matches: true, warning: null };
}
