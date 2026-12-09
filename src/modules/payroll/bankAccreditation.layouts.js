import crypto from 'crypto';

/**
 * Motor declarativo y puro de generación de archivos TXT de Acreditación Bancaria de Haberes
 * para los 7 canales soportados en Argentina (PROP-13).
 *
 * Reglas técnicas transversales:
 * - Aritmética estricta en centavos enteros (sin errores IEEE-754 de punto flotante).
 * - Sanitización ASCII estricta (sin tildes, diacríticos ni Ñ) para formatos ANSI/Windows-1252.
 * - Sin Byte Order Mark (BOM) y con fin de línea CRLF (\r\n).
 * - Verificación de longitud fija exacta por registro en los canales posicionales.
 */

export const BANK_CHANNELS = {
  INTERBANKING: {
    code: 'INTERBANKING',
    label: 'Interbanking (Datanet Multibanco)',
    shortLabel: 'Interbanking',
    encoding: 'windows-1252',
    lineLength: 240,
    delimiter: null,
    extension: 'txt',
    requiresEncryptorNotice: false,
    description: 'Estándar Datanet 240 posiciones fijas (*U* cabecera + *M* detalle por CBU)',
  },
  GALICIA: {
    code: 'GALICIA',
    label: 'Banco Galicia (Office Banking / Cash Management)',
    shortLabel: 'Galicia',
    encoding: 'windows-1252',
    lineLength: 200,
    delimiter: null,
    extension: 'txt',
    requiresEncryptorNotice: false,
    description: 'Registros fijos 200 posiciones (*H3 cabecera + *D detalle + *T control)',
  },
  SANTANDER: {
    code: 'SANTANDER',
    label: 'Banco Santander (Online Banking Empresas)',
    shortLabel: 'Santander',
    encoding: 'windows-1252',
    lineLength: 180,
    delimiter: null,
    extension: 'txt',
    requiresEncryptorNotice: false,
    description: 'Registros fijos 180 posiciones (H cabecera + D detalle + T trailer)',
  },
  BBVA: {
    code: 'BBVA',
    label: 'BBVA Argentina (Net Cash Haberes)',
    shortLabel: 'BBVA',
    encoding: 'windows-1252',
    lineLength: 180,
    delimiter: null,
    extension: 'txt',
    requiresEncryptorNotice: false,
    description: 'Registros fijos 180 posiciones (01 cabecera + 02 detalle + 09 resumen)',
  },
  MACRO: {
    code: 'MACRO',
    label: 'Banco Macro (Banca Internet Empresas - Plan Sueldo)',
    shortLabel: 'Macro',
    encoding: 'utf8',
    lineLength: null,
    delimiter: '\t',
    extension: 'txt',
    requiresEncryptorNotice: true,
    description: 'Tabulado UTF-8 sin BOM, decimales con punto (requiere Encriptador Macro antes de subir)',
  },
  BNA: {
    code: 'BNA',
    label: 'Banco de la Nación Argentina (BNA.net / GT)',
    shortLabel: 'BNA (Nación)',
    encoding: 'windows-1252',
    lineLength: 200,
    delimiter: null,
    extension: 'txt',
    requiresEncryptorNotice: false,
    description: 'Estándar GT 200 posiciones fijas (Tipo 1 cabecera + Tipo 2 detalle + Tipo 3 fin)',
  },
  BAPRO: {
    code: 'BAPRO',
    label: 'Banco Provincia (BIP Empresas Haberes)',
    shortLabel: 'Banco Provincia',
    encoding: 'windows-1252',
    lineLength: 160,
    delimiter: null,
    extension: 'txt',
    requiresEncryptorNotice: false,
    description: 'Registros fijos 160 posiciones (H cabecera + D detalle + T control)',
  },
};

export const PAYMENT_CONCEPTS = ['HAB', 'SAC', 'VAC', 'LIQ'];

export function digitsOnly(value) {
  return String(value ?? '').replace(/\D/g, '');
}

export function sanitizeAscii(value, maxLen = null) {
  const normalized = String(value ?? '')
    .replace(/[Ññ]/g, 'N')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 ./_-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
  if (typeof maxLen === 'number' && maxLen >= 0) {
    return normalized.slice(0, maxLen);
  }
  return normalized;
}

export function padLeftZero(value, length) {
  const clean = digitsOnly(value);
  if (clean.length > length) {
    return clean.slice(-length);
  }
  return clean.padStart(length, '0');
}

export function padRightSpace(value, length) {
  return sanitizeAscii(value, length).padEnd(length, ' ');
}

export function padExactLiteralRight(literal, length) {
  const s = String(literal ?? '');
  return s.slice(0, length).padEnd(length, ' ');
}

export function toCents(amount) {
  const num = Number(amount || 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function formatCentsDecimalDot(cents) {
  return (Math.round(Number(cents || 0)) / 100).toFixed(2);
}

function parseIsoDateParts(isoDate) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(isoDate || '').trim());
  if (!match) {
    const now = new Date();
    return {
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate(),
    };
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

export function formatDateYyyymmdd(isoDate) {
  const { year, month, day } = parseIsoDateParts(isoDate);
  return `${String(year).padStart(4, '0')}${String(month).padStart(2, '0')}${String(day).padStart(2, '0')}`;
}

export function formatDateDdmmyyyy(isoDate) {
  const { year, month, day } = parseIsoDateParts(isoDate);
  return `${String(day).padStart(2, '0')}${String(month).padStart(2, '0')}${String(year).padStart(4, '0')}`;
}

export function formatDateDdmmyyyySlash(isoDate) {
  const { year, month, day } = parseIsoDateParts(isoDate);
  return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${String(year).padStart(4, '0')}`;
}

/**
 * Calcula el 4° día hábil bancario/laboral posterior al mes liquidado (Art. 128 LCT).
 * Nota: excluye sábados y domingos; advierte sobre posibles feriados nacionales.
 */
export function calculateFourthBusinessDay(year, month) {
  const y = Number(year);
  const m = Number(month);
  const nextMonth = m === 12 ? 1 : m + 1;
  const nextYear = m === 12 ? y + 1 : y;

  let cursor = new Date(Date.UTC(nextYear, nextMonth - 1, 1, 12, 0, 0));
  let businessDays = 0;

  while (businessDays < 4) {
    const dow = cursor.getUTCDay();
    if (dow !== 0 && dow !== 6) {
      businessDays += 1;
      if (businessDays === 4) break;
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  const dueDateIso = `${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, '0')}-${String(cursor.getUTCDate()).padStart(2, '0')}`;
  const dueDateDisplay = `${String(cursor.getUTCDate()).padStart(2, '0')}/${String(cursor.getUTCMonth() + 1).padStart(2, '0')}/${cursor.getUTCFullYear()}`;

  return {
    dueDateIso,
    dueDateDisplay,
    isLate(accreditationIso) {
      const target = String(accreditationIso || '').slice(0, 10);
      return Boolean(target && target > dueDateIso);
    },
    isWeekend(accreditationIso) {
      const { year: ay, month: am, day: ad } = parseIsoDateParts(accreditationIso);
      const dt = new Date(Date.UTC(ay, am - 1, ad, 12, 0, 0));
      const dow = dt.getUTCDay();
      return dow === 0 || dow === 6;
    },
  };
}

function mapAccountTypeDigit(bankAccountType) {
  const norm = String(bankAccountType || '').toUpperCase();
  if (norm.includes('CORRIENTE')) return '01';
  if (norm.includes('AHORRO') || norm.includes('SUELDO')) return '02';
  return '02';
}

function mapAccountTypeBna(bankAccountType) {
  const norm = String(bankAccountType || '').toUpperCase();
  if (norm.includes('CORRIENTE')) return 'CC';
  return 'CA';
}

function assertLineLength(line, expectedLen, channelCode, recordType) {
  if (line.length !== expectedLen) {
    throw new Error(
      `Error interno de formato en canal ${channelCode} (${recordType}): longitud ${line.length} != ${expectedLen}`
    );
  }
  return line;
}

function buildInterbankingLines(ctx) {
  const { company, companyBank, rows, accreditationDate, sequenceNumber, paymentConcept, totalCents } = ctx;
  const originCbu = padLeftZero(companyBank.bankCbu, 22);
  const originBank = originCbu !== '0000000000000000000000' ? originCbu.slice(0, 3) : '000';
  const debitAcct = padLeftZero(companyBank.bankAccountNumber || originCbu.slice(4, 21), 17);
  const yyyymmdd = formatDateYyyymmdd(accreditationDate);
  const seqStr = padLeftZero(sequenceNumber, 4);
  const refHeader = `${paymentConcept}${yyyymmdd}_${seqStr}`;

  // Cabecera *U* (240 chars fijos)
  const header = assertLineLength(
    [
      '*U*', // 1..3
      padLeftZero(originBank, 3), // 4..6 Banco débito
      '01', // 7..8 Tipo cuenta empresa
      debitAcct, // 9..25 Cuenta débito
      'D', // 26 Tipo solicitud (D=Diferida / Sueldos)
      yyyymmdd, // 27..34 Fecha acreditación
      'N', // 35 Consolidado S/N
      padRightSpace(refHeader, 61), // 36..96 Observación / Referencia
      '000', // 97..99
      '00', // 100..101
      ' ', // 102
      ' ', // 103
      '   ', // 104..106
      yyyymmdd, // 107..114 Fecha envío
      padLeftZero(sequenceNumber, 3), // 115..117 Secuencia
      padLeftZero(digitsOnly(company.cuit), 11), // 118..128 CUIT empresa
      padLeftZero(rows.length, 6), // 129..134 Cantidad
      padLeftZero(totalCents, 17), // 135..151 Total lote
      padRightSpace(company.legalName, 30), // 152..181 Razón social
      ' '.repeat(59), // 182..240 Relleno
    ].join(''),
    240,
    'INTERBANKING',
    'HEADER'
  );

  // Detalle *M* (240 chars fijos por beneficiario)
  const details = rows.map((row, idx) => {
    const destCbu = padLeftZero(row.cbu, 22);
    const refEmp = `${paymentConcept}_${row.fileNumber || idx + 1}`;
    return assertLineLength(
      [
        '*M*', // 1..3
        destCbu.slice(0, 3), // 4..6 Banco destino
        padLeftZero(row.fileNumber || idx + 1, 6), // 7..12 Secuencia/legajo
        destCbu, // 13..34 CBU completo 22 dígitos
        padLeftZero(row.netCents, 17), // 35..51 Importe (15 ent + 2 dec implícitos)
        padRightSpace(refEmp, 15), // 52..66 Referencia / Factura
        padRightSpace(paymentConcept, 12), // 67..78 Concepto
        'N', // 79
        ' ', // 80
        padLeftZero(digitsOnly(row.cuil), 11), // 81..91 CUIL empleado
        padRightSpace(row.fullName, 30), // 92..121 Nombre completo
        padRightSpace(row.departmentName || 'HABERES', 20), // 122..141 Sector
        '000000000000000', // 142..156
        ' '.repeat(84), // 157..240 Relleno
      ].join(''),
      240,
      'INTERBANKING',
      'DETAIL'
    );
  });

  return [header, ...details];
}

function buildGaliciaLines(ctx) {
  const { company, companyBank, rows, accreditationDate, sequenceNumber, paymentConcept, totalCents } = ctx;
  const yyyymmdd = formatDateYyyymmdd(accreditationDate);
  const convenio = padLeftZero(companyBank.bankAgreementCode || '000000', 8);
  const debitAcct = padLeftZero(companyBank.bankAccountNumber || companyBank.bankCbu, 22);

  // Cabecera *H3 (200 chars)
  const header = assertLineLength(
    [
      '*H3', // 1..3
      convenio, // 4..11 Convenio / Empresa Galicia
      padLeftZero(digitsOnly(company.cuit), 11), // 12..22 CUIT ordenante
      debitAcct, // 23..44 Cuenta / CBU débito
      yyyymmdd, // 45..52 Fecha de acreditación
      padLeftZero(sequenceNumber, 4), // 53..56 Nro de envío
      padRightSpace(paymentConcept, 3), // 57..59 Concepto (HAB/SAC/VAC)
      padLeftZero(rows.length, 6), // 60..65 Cantidad registros
      padLeftZero(totalCents, 17), // 66..82 Importe total en centavos
      padRightSpace(company.legalName, 35), // 83..117 Razón social
      'ARS', // 118..120 Moneda
      ' '.repeat(80), // 121..200 Relleno
    ].join(''),
    200,
    'GALICIA',
    'HEADER'
  );

  // Detalle *D (200 chars)
  const details = rows.map((row, idx) =>
    assertLineLength(
      [
        '*D', // 1..2
        padLeftZero(idx + 1, 6), // 3..8 Secuencia
        padLeftZero(row.cbu, 22), // 9..30 CBU beneficiario
        padLeftZero(digitsOnly(row.cuil), 11), // 31..41 CUIL
        padRightSpace(row.fullName, 35), // 42..76 Apellido y Nombre
        padLeftZero(row.netCents, 15), // 77..91 Importe centavos
        yyyymmdd, // 92..99 Fecha acreditación
        mapAccountTypeDigit(row.bankAccountType), // 100..101 Tipo cta
        padRightSpace(row.fileNumber || String(idx + 1), 15), // 102..116 Legajo
        padRightSpace(paymentConcept, 10), // 117..126 Referencia
        ' '.repeat(74), // 127..200 Relleno
      ].join(''),
      200,
      'GALICIA',
      'DETAIL'
    )
  );

  // Trailer *T (200 chars)
  const trailer = assertLineLength(
    [
      '*T', // 1..2
      padLeftZero(rows.length, 6), // 3..8 Cantidad detalle
      padLeftZero(totalCents, 17), // 9..25 Total centavos
      yyyymmdd, // 26..33 Fecha
      padLeftZero(sequenceNumber, 4), // 34..37 Secuencia
      ' '.repeat(163), // 38..200 Relleno
    ].join(''),
    200,
    'GALICIA',
    'TRAILER'
  );

  return [header, ...details, trailer];
}

function buildSantanderLines(ctx) {
  const { company, companyBank, rows, accreditationDate, sequenceNumber, paymentConcept, totalCents } = ctx;
  const yyyymmdd = formatDateYyyymmdd(accreditationDate);
  const agreement = padLeftZero(companyBank.bankAgreementCode || '00000000', 10);
  const branch = padLeftZero(companyBank.bankBranchCode || '000', 4);
  const debitAcct = padLeftZero(companyBank.bankAccountNumber || companyBank.bankCbu, 22);

  // Header H (180 chars)
  const header = assertLineLength(
    [
      'H', // 1
      padLeftZero(digitsOnly(company.cuit), 11), // 2..12 CUIT
      agreement, // 13..22 Nro Acuerdo
      branch, // 23..26 Sucursal
      debitAcct, // 27..48 Cuenta/CBU débito
      yyyymmdd, // 49..56 Fecha acreditación
      padLeftZero(sequenceNumber, 4), // 57..60 Nro envío
      padRightSpace(paymentConcept, 3), // 61..63 Concepto
      padLeftZero(rows.length, 6), // 64..69 Cantidad
      padLeftZero(totalCents, 17), // 70..86 Importe total centavos
      padRightSpace(company.legalName, 30), // 87..116 Razón social
      ' '.repeat(64), // 117..180
    ].join(''),
    180,
    'SANTANDER',
    'HEADER'
  );

  // Detail D (180 chars)
  const details = rows.map((row, idx) =>
    assertLineLength(
      [
        'D', // 1
        padLeftZero(idx + 1, 6), // 2..7 Nro línea
        'CUIL', // 8..11 Tipo doc
        padLeftZero(digitsOnly(row.cuil), 11), // 12..22 Nro CUIL
        padLeftZero(row.cbu, 22), // 23..44 CBU 22d
        padRightSpace(row.fullName, 35), // 45..79 Beneficiario
        padLeftZero(row.netCents, 15), // 80..94 Importe centavos
        yyyymmdd, // 95..102 Fecha acreditación
        padRightSpace(`${paymentConcept}_${row.fileNumber || idx + 1}`, 20), // 103..122 Referencia
        ' '.repeat(58), // 123..180
      ].join(''),
      180,
      'SANTANDER',
      'DETAIL'
    )
  );

  // Trailer T (180 chars)
  const trailer = assertLineLength(
    [
      'T', // 1
      padLeftZero(rows.length, 6), // 2..7
      padLeftZero(totalCents, 17), // 8..24
      padLeftZero(sequenceNumber, 4), // 25..28
      ' '.repeat(152), // 29..180
    ].join(''),
    180,
    'SANTANDER',
    'TRAILER'
  );

  return [header, ...details, trailer];
}

function buildBbvaLines(ctx) {
  const { company, companyBank, rows, accreditationDate, sequenceNumber, paymentConcept, totalCents } = ctx;
  const yyyymmdd = formatDateYyyymmdd(accreditationDate);
  const agreement = padLeftZero(companyBank.bankAgreementCode || '000000', 8);
  const branch = padLeftZero(companyBank.bankBranchCode || '0000', 4);
  const debitAcct = padLeftZero(companyBank.bankAccountNumber || companyBank.bankCbu, 22);

  // 01 Cabecera BBVA Net Cash (180 chars)
  const header = assertLineLength(
    [
      '01', // 1..2
      agreement, // 3..10 Convenio BBVA
      padLeftZero(digitsOnly(company.cuit), 11), // 11..21 CUIT
      branch, // 22..25 Sucursal
      debitAcct, // 26..47 Cuenta/CBU débito
      yyyymmdd, // 48..55 Fecha acreditación
      '01', // 56..57 Tipo pago haberes
      padRightSpace(paymentConcept, 3), // 58..60 Concepto
      padLeftZero(sequenceNumber, 4), // 61..64 Secuencia
      padRightSpace(company.legalName, 30), // 65..94 Razón social
      ' '.repeat(86), // 95..180
    ].join(''),
    180,
    'BBVA',
    'HEADER'
  );

  // 02 Detalle (180 chars)
  const details = rows.map((row, idx) =>
    assertLineLength(
      [
        '02', // 1..2
        padLeftZero(idx + 1, 6), // 3..8 Secuencia
        padLeftZero(row.cbu, 22), // 9..30 CBU
        padLeftZero(digitsOnly(row.cuil), 11), // 31..41 CUIL
        padRightSpace(row.fullName, 35), // 42..76 Beneficiario
        padLeftZero(row.netCents, 15), // 77..91 Importe centavos
        mapAccountTypeDigit(row.bankAccountType), // 92..93 Tipo cta
        padRightSpace(row.fileNumber || String(idx + 1), 15), // 94..108 Legajo
        padRightSpace(paymentConcept, 12), // 109..120 Referencia
        ' '.repeat(60), // 121..180
      ].join(''),
      180,
      'BBVA',
      'DETAIL'
    )
  );

  // 09 Cierre (180 chars)
  const trailer = assertLineLength(
    [
      '09', // 1..2
      padLeftZero(rows.length, 6), // 3..8 Cantidad detalle
      padLeftZero(totalCents, 17), // 9..25 Importe total centavos
      padLeftZero(rows.length + 2, 6), // 26..31 Total líneas
      ' '.repeat(149), // 32..180
    ].join(''),
    180,
    'BBVA',
    'TRAILER'
  );

  return [header, ...details, trailer];
}

function buildMacroLines(ctx) {
  const { company, companyBank, rows, accreditationDate, sequenceNumber, paymentConcept } = ctx;
  const dateStr = formatDateDdmmyyyySlash(accreditationDate);
  const debitRef = digitsOnly(companyBank.bankAccountNumber || companyBank.bankCbu) || 'SIN_CTA';
  const agreement = sanitizeAscii(companyBank.bankAgreementCode || 'HABERES', 20) || 'HABERES';

  // Formato tabular separado por tabulación (\t) según diseño Plan Sueldo BIE Macro (sin tildes ni caracteres problemáticos, decimal con punto)
  // Nota: Se genera sin cabecera no deseada o con columnas estándar de detalle + referencia de convenio ordenante para Encriptador Macro.
  return rows.map((row, idx) => {
    const cuil = padLeftZero(digitsOnly(row.cuil), 11);
    const cbu = padLeftZero(row.cbu, 22);
    const amountDot = formatCentsDecimalDot(row.netCents);
    const fullName = sanitizeAscii(row.fullName, 40);
    const ref = sanitizeAscii(`${paymentConcept}-${row.fileNumber || idx + 1}`, 25);
    return [
      'CUIL',
      cuil,
      fullName,
      cbu,
      amountDot,
      dateStr,
      agreement,
      debitRef,
      padLeftZero(sequenceNumber, 3),
      digitsOnly(company.cuit),
      ref,
    ].join('\t');
  });
}

function buildBnaLines(ctx) {
  const { company, companyBank, rows, accreditationDate, sequenceNumber, paymentConcept, totalCents } = ctx;
  const yyyymmdd = formatDateYyyymmdd(accreditationDate);
  const agreement = padLeftZero(companyBank.bankAgreementCode || '0000', 5);
  const branch = padLeftZero(companyBank.bankBranchCode || '0000', 4);
  const debitAcct = padLeftZero(companyBank.bankAccountNumber || companyBank.bankCbu, 22);

  // Registro Tipo 1: Cabecera GT 200 posiciones exactas
  const header = assertLineLength(
    [
      '1', // 1
      padLeftZero(digitsOnly(company.cuit), 11), // 2..12 CUIT empresa
      branch, // 13..16 Sucursal ordenante
      agreement, // 17..21 Convenio GT
      debitAcct, // 22..43 CBU/Cuenta débito
      yyyymmdd, // 44..51 Fecha acreditación AAAAMMDD
      padLeftZero(sequenceNumber, 3), // 52..54 Nro envío
      padRightSpace(paymentConcept, 3), // 55..57 Concepto HAB/SAC/VAC
      padRightSpace(company.legalName, 35), // 58..92 Razón social
      'PES', // 93..95 Moneda
      ' '.repeat(105), // 96..200 Relleno
    ].join(''),
    200,
    'BNA',
    'HEADER'
  );

  // Registro Tipo 2: Detalle GT 200 posiciones exactas
  const details = rows.map((row, idx) =>
    assertLineLength(
      [
        '2', // 1
        padLeftZero(idx + 1, 6), // 2..7 Secuencia
        padLeftZero(row.cbu, 22), // 8..29 CBU 22 dígitos
        mapAccountTypeBna(row.bankAccountType), // 30..31 CA / CC
        padLeftZero(digitsOnly(row.cuil), 11), // 32..42 CUIL
        padRightSpace(row.fullName, 35), // 43..77 Beneficiario
        padLeftZero(row.netCents, 15), // 78..92 Importe (13 ent + 2 dec)
        yyyymmdd, // 93..100 Fecha acreditación
        padRightSpace(row.fileNumber || String(idx + 1), 15), // 101..115 Legajo
        padRightSpace(paymentConcept, 10), // 116..125 Concepto
        ' '.repeat(75), // 126..200 Relleno
      ].join(''),
      200,
      'BNA',
      'DETAIL'
    )
  );

  // Registro Tipo 3: Fin de archivo / Trailer GT 200 posiciones exactas
  const trailer = assertLineLength(
    [
      '3', // 1
      padLeftZero(rows.length, 6), // 2..7 Cantidad registros Tipo 2
      padLeftZero(totalCents, 17), // 8..24 Suma total centavos
      padLeftZero(rows.length + 2, 6), // 25..30 Total líneas archivo
      yyyymmdd, // 31..38 Fecha
      ' '.repeat(162), // 39..200 Relleno
    ].join(''),
    200,
    'BNA',
    'TRAILER'
  );

  return [header, ...details, trailer];
}

function buildBaproLines(ctx) {
  const { company, companyBank, rows, accreditationDate, sequenceNumber, paymentConcept, totalCents } = ctx;
  const yyyymmdd = formatDateYyyymmdd(accreditationDate);
  const agreement = padLeftZero(companyBank.bankAgreementCode || '000000', 8);
  const branch = padLeftZero(companyBank.bankBranchCode || '0000', 4);
  const debitAcct = padLeftZero(companyBank.bankAccountNumber || companyBank.bankCbu, 22);

  // Header H BIP Empresas (160 chars)
  const header = assertLineLength(
    [
      'H', // 1
      padLeftZero(digitsOnly(company.cuit), 11), // 2..12 CUIT
      agreement, // 13..20 Convenio BIP
      branch, // 21..24 Sucursal
      debitAcct, // 25..46 Cuenta/CBU débito
      yyyymmdd, // 47..54 Fecha acreditación
      padLeftZero(sequenceNumber, 4), // 55..58 Secuencia
      padRightSpace(paymentConcept, 3), // 59..61 Concepto
      padRightSpace(company.legalName, 30), // 62..91 Razón social
      ' '.repeat(69), // 92..160
    ].join(''),
    160,
    'BAPRO',
    'HEADER'
  );

  // Detail D BIP Empresas (160 chars)
  const details = rows.map((row, idx) =>
    assertLineLength(
      [
        'D', // 1
        padLeftZero(idx + 1, 6), // 2..7 Secuencia
        padLeftZero(row.cbu, 22), // 8..29 CBU 22d
        padLeftZero(digitsOnly(row.cuil), 11), // 30..40 CUIL
        padRightSpace(row.fullName, 35), // 41..75 Beneficiario
        padLeftZero(row.netCents, 15), // 76..90 Importe centavos
        mapAccountTypeDigit(row.bankAccountType), // 91..92 Tipo cta
        padRightSpace(row.fileNumber || String(idx + 1), 15), // 93..107 Legajo
        ' '.repeat(53), // 108..160
      ].join(''),
      160,
      'BAPRO',
      'DETAIL'
    )
  );

  // Trailer T BIP Empresas (160 chars)
  const trailer = assertLineLength(
    [
      'T', // 1
      padLeftZero(rows.length, 6), // 2..7 Cantidad
      padLeftZero(totalCents, 17), // 8..24 Suma centavos
      yyyymmdd, // 25..32 Fecha
      ' '.repeat(128), // 33..160
    ].join(''),
    160,
    'BAPRO',
    'TRAILER'
  );

  return [header, ...details, trailer];
}

const CHANNEL_BUILDERS = {
  INTERBANKING: buildInterbankingLines,
  GALICIA: buildGaliciaLines,
  SANTANDER: buildSantanderLines,
  BBVA: buildBbvaLines,
  MACRO: buildMacroLines,
  BNA: buildBnaLines,
  BAPRO: buildBaproLines,
};

/**
 * Construye el buffer descargable del archivo de acreditación bancaria y sus metadatos criptográficos.
 */
export function buildBankAccreditationFile({
  channel,
  company,
  companyBank,
  rows,
  accreditationDate,
  sequenceNumber = 1,
  paymentConcept = 'HAB',
  periodLabel = '',
}) {
  const spec = BANK_CHANNELS[channel];
  if (!spec) {
    throw new Error(`Canal bancario no soportado: ${channel}`);
  }
  const builder = CHANNEL_BUILDERS[channel];
  const validRows = Array.isArray(rows) ? rows : [];
  if (validRows.length === 0) {
    throw new Error('No hay registros válidos para construir el archivo bancario');
  }

  const totalCents = validRows.reduce((acc, r) => acc + Math.round(Number(r.netCents || 0)), 0);
  const lines = builder({
    company: company || {},
    companyBank: companyBank || {},
    rows: validRows,
    accreditationDate,
    sequenceNumber,
    paymentConcept: sanitizeAscii(paymentConcept || 'HAB', 3) || 'HAB',
    totalCents,
  });

  const textContent = `${lines.join('\r\n')}\r\n`;
  const nodeEncoding = spec.encoding === 'utf8' ? 'utf8' : 'latin1';
  const buffer = Buffer.from(textContent, nodeEncoding);
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

  const safePeriod = sanitizeAscii(periodLabel || formatDateYyyymmdd(accreditationDate), 32).replace(/[^A-Z0-9_-]/g, '_') || formatDateYyyymmdd(accreditationDate);
  const seqTag = String(sequenceNumber).padStart(2, '0');
  const fileName = `HABERES_${spec.code}_${safePeriod}_L${seqTag}.${spec.extension}`;
  const mimeType = spec.encoding === 'utf8' ? 'text/plain; charset=utf-8' : 'text/plain; charset=windows-1252';

  return {
    channelSpec: spec,
    linesCount: lines.length,
    recordsCount: validRows.length,
    totalCents,
    textContent,
    buffer,
    sha256,
    fileName,
    mimeType,
    encoding: spec.encoding,
  };
}
