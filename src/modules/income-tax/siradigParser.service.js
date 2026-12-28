import crypto from 'crypto';
import { XMLParser } from 'fast-xml-parser';
import { ensureTenantIncomeTaxSchema } from '../../services/tenantProvisioner.service.js';

const SIRADIG_ARRAY_TAGS = new Set([
  'presentacion',
  'cargaFamilia',
  'deduccion',
  'detalle',
  'periodo',
  'empleador',
  'empresa',
  'ingreso',
  'pagoACuenta',
  'retencion',
]);

const siradigXmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  processEntities: true,
  trimValues: true,
  parseTagValue: false,
  parseAttributeValue: false,
  isArray: (tagName) => SIRADIG_ARRAY_TAGS.has(tagName),
});

function asArray(val) {
  if (val === undefined || val === null) return [];
  return Array.isArray(val) ? val : [val];
}

function textVal(val) {
  if (val === undefined || val === null) return null;
  if (typeof val === 'object') {
    if (val['#text'] !== undefined) return String(val['#text']).trim();
    return null;
  }
  const s = String(val).trim();
  return s.length > 0 ? s : null;
}

function getField(node, ...names) {
  if (!node || typeof node !== 'object') return null;
  for (const name of names) {
    if (Object.hasOwn(node, name)) {
      const v = textVal(node[name]);
      if (v !== null) return v;
    }
    const attrKey = `@_${name}`;
    if (Object.hasOwn(node, attrKey)) {
      const v = textVal(node[attrKey]);
      if (v !== null) return v;
    }
  }
  // Búsqueda case-insensitive como fallback para variantes XML
  const entries = Object.entries(node);
  for (const name of names) {
    const target = name.toLowerCase();
    const attrTarget = `@_${target}`;
    for (const [k, v] of entries) {
      const lk = k.toLowerCase();
      if (lk === target || lk === attrTarget) {
        const tv = textVal(v);
        if (tv !== null) return tv;
      }
    }
  }
  return null;
}

function getNode(node, ...names) {
  if (!node || typeof node !== 'object') return null;
  for (const name of names) {
    if (Object.hasOwn(node, name) && node[name] !== undefined && node[name] !== null) {
      return node[name];
    }
  }
  const entries = Object.entries(node);
  for (const name of names) {
    const target = name.toLowerCase();
    for (const [k, v] of entries) {
      if (k.toLowerCase() === target && v !== undefined && v !== null) return v;
    }
  }
  return null;
}

function parseNumberEs(raw, fallback = 0) {
  if (raw === null || raw === undefined) return fallback;
  const n = parseFloat(String(raw).trim().replace(',', '.'));
  return Number.isFinite(n) ? n : fallback;
}

// Mapeo oficial de códigos de deducción de SiRADIG (F. 572 Web) a códigos internos
export const SIRADIG_DEDUCTION_CODE_MAP = {
  // Códigos numéricos oficiales ARCA (RG AFIP 4003/2017 y modif. Ley 27.743)
  '1': 'PREPAGA',
  '2': 'SEGURO_VIDA',
  '3': 'DONACIONES',
  '4': 'HIPOTECARIO',
  '5': 'SEPELIO',
  '6': 'VIATICOS',
  '7': 'DOMESTICO',
  '8': 'DOMESTICO',          // Personal de Casas Particulares (Ley 26.844 - F. 102/RT)
  '9': 'ALQUILER_INQUILINO',
  '10': 'SEGURO_RETIRO',
  '11': 'SEGURO_RETIRO',
  '12': 'INDUMENTARIA',
  '13': 'GASTOS_EDUCATIVOS',
  '14': 'HONORARIOS_MEDICOS',
  '15': 'ALQUILER_DUENO',
  '21': 'GASTOS_EDUCATIVOS', // Gastos de guardería y jardines materno-infantiles
  '22': 'GASTOS_EDUCATIVOS', // Herramientas educativas y cursos
  '32': 'GASTOS_EDUCATIVOS', // Servicios con fines educativos (Ley 27.701 / RG 5314)
  '99': 'OTRO',              // Otras deducciones (Cajas previsionales provinciales / profesionales con motivo 2)

  // Denominaciones textuales y claves comunes en XML de SiRADIG
  'PREPAGA': 'PREPAGA',
  'MEDICINA_PREPAGA': 'PREPAGA',
  'CUOTA_MEDICO_ASISTENCIAL': 'PREPAGA',
  'MEDICOS': 'HONORARIOS_MEDICOS',
  'HONORARIOS_MEDICOS': 'HONORARIOS_MEDICOS',
  'HONORARIOS': 'HONORARIOS_MEDICOS',
  'ASISTENCIA_SANITARIA': 'HONORARIOS_MEDICOS',
  'SERVICIOS_MEDICOS': 'HONORARIOS_MEDICOS',
  'CAJA_PREVISIONAL': 'CAJA_PREVISIONAL',
  'CAJAS_PREVISIONALES': 'CAJA_PREVISIONAL',
  'APORTES_CAJAS': 'CAJA_PREVISIONAL',
  'SGR': 'CAJA_PREVISIONAL',
  'CAJA_PROFESIONAL': 'CAJA_PREVISIONAL',
  'SEGURO_VIDA': 'SEGURO_VIDA',
  'VIDA': 'SEGURO_VIDA',
  'SEGUROS_VIDA': 'SEGURO_VIDA',
  'DONACIONES': 'DONACIONES',
  'DONACION': 'DONACIONES',
  'HIPOTECARIO': 'HIPOTECARIO',
  'CREDITO_HIPOTECARIO': 'HIPOTECARIO',
  'INTERESES_HIPOTECARIOS': 'HIPOTECARIO',
  'SEPELIO': 'SEPELIO',
  'GASTOS_SEPELIO': 'SEPELIO',
  'VIATICOS': 'VIATICOS',
  'MOVILIDAD': 'VIATICOS',
  'DOMESTICO': 'DOMESTICO',
  'CASAS_PARTICULARES': 'DOMESTICO',
  'SERVICIO_DOMESTICO': 'DOMESTICO',
  'ALQUILER': 'ALQUILER_INQUILINO',
  'ALQUILER_INQUILINO': 'ALQUILER_INQUILINO',
  'ALQUILER_CASA_HABITACION': 'ALQUILER_INQUILINO',
  'ALQUILER_DUENO': 'ALQUILER_DUENO',
  'ALQUILER_PROPIETARIO': 'ALQUILER_DUENO',
  'ALQUILER_LOCADOR': 'ALQUILER_DUENO',
  'SEGURO_RETIRO': 'SEGURO_RETIRO',
  'RETIRO': 'SEGURO_RETIRO',
  'FCI_RETIRO': 'SEGURO_RETIRO',
  'INDUMENTARIA': 'INDUMENTARIA',
  'EQUIPAMIENTO': 'INDUMENTARIA',
  'INDUMENTARIA_EQUIPAMIENTO': 'INDUMENTARIA',
  'EDUCACION': 'GASTOS_EDUCATIVOS',
  'GASTOS_EDUCATIVOS': 'GASTOS_EDUCATIVOS',
  'HERRAMIENTAS_EDUCATIVAS': 'GASTOS_EDUCATIVOS',
};

// Mapeo oficial de códigos de parentesco en SiRADIG
export const SIRADIG_KINSHIP_MAP = {
  '1': 'SPOUSE',           // Cónyuge
  '2': 'SPOUSE',           // Conviviente
  '3': 'CHILD',            // Hijo / Hija
  '30': 'DISABLED_CHILD',  // Hijo / Hija incapacitado/a para el trabajo
  '31': 'DISABLED_CHILD',  // Hijastro / Hijastra incapacitado/a para el trabajo
  '32': 'CHILD',           // Hijastro / Hijastra
  'CONYUGE': 'SPOUSE',
  'CONVIVIENTE': 'SPOUSE',
  'HIJO': 'CHILD',
  'HIJA': 'CHILD',
  'HIJO_INCAPACITADO': 'DISABLED_CHILD',
};

// Etiquetas descriptivas en español para visualización en UI y reportes
export const DEDUCTION_LABELS = {
  PREPAGA: 'Cuota Médico Asistencial (Prepaga)',
  HONORARIOS_MEDICOS: 'Honorarios Médicos y Asist. Sanitaria (40% computable)',
  CAJA_PREVISIONAL: 'Aportes Cajas Previsionales Provinciales / SGR',
  GASTOS_EDUCATIVOS: 'Servicios y Herramientas Educativas',
  ALQUILER_INQUILINO: 'Alquiler Casa Habitación (Inquilino)',
  ALQUILER_DUENO: 'Alquiler Casa Habitación (Propietario / Dueño)',
  DOMESTICO: 'Personal Casas Particulares (Servicio Doméstico)',
  SEGURO_VIDA: 'Seguro de Vida',
  SEGURO_RETIRO: 'Seguro de Retiro Privado',
  HIPOTECARIO: 'Intereses Crédito Hipotecario',
  SEPELIO: 'Gastos de Sepelio',
  DONACIONES: 'Donaciones a Entidades Exentas',
  INDUMENTARIA: 'Gastos de Indumentaria y Equipamiento',
  VIATICOS: 'Gastos de Movilidad y Viáticos',
  CARGA_FAMILIA_SPOUSE: 'Carga de Familia: Cónyuge / Conviviente',
  CARGA_FAMILIA_CHILD: 'Carga de Familia: Hijo/a menor de 18',
  CARGA_FAMILIA_DISABLED_CHILD: 'Carga de Familia: Hijo/a Incapacitado/a',
  OTRO: 'Otras Deducciones Generales',
};

/**
 * Clasifica y normaliza exhaustivamente el tipo de deducción general a partir del objeto/XML.
 */
export function classifySiradigDeduction(dBlock) {
  let dNode = dBlock;
  if (typeof dBlock === 'string') {
    const parsed = siradigXmlParser.parse(`<deduccionWrapper>${dBlock}</deduccionWrapper>`);
    dNode = parsed?.deduccionWrapper?.deduccion || parsed?.deduccionWrapper || {};
  } else if (dBlock && typeof dBlock === 'object' && ('innerXml' in dBlock || 'fullXml' in dBlock)) {
    const raw = dBlock.fullXml || `<deduccion ${dBlock.attributes || ''}>${dBlock.innerXml || ''}</deduccion>`;
    const parsed = siradigXmlParser.parse(`<deduccionWrapper>${raw}</deduccionWrapper>`);
    dNode = parsed?.deduccionWrapper?.deduccion?.[0] || parsed?.deduccionWrapper || {};
  }

  // 1. Extraer datos anidados de <detalles><detalle nombre="..." valor="..."/></detalles>
  let detailProviderName = null;
  let detailProviderCuit = null;
  let detailDesc = null;
  let detailMonth = null;
  const detallesParent = getNode(dNode, 'detalles');
  const detalleItems = detallesParent
    ? asArray(getNode(detallesParent, 'detalle'))
    : asArray(getNode(dNode, 'detalle'));

  for (const det of detalleItems) {
    const dName = (getField(det, 'nombre') || '').toLowerCase();
    const dVal = (getField(det, 'valor') || '').trim();
    if (/cuit/i.test(dName) && !detailProviderCuit) {
      detailProviderCuit = dVal;
    } else if (/razonsocial|denominacion|prestador|entidad|nombre/i.test(dName) && !detailProviderName) {
      detailProviderName = dVal;
    } else if (/concepto|motivo|descripcion|tipo/i.test(dName) && !detailDesc) {
      detailDesc = dVal;
    }
    if (dName === 'mes' && !detailMonth && dVal) {
      detailMonth = parseInt(dVal, 10);
    }
  }

  // 2. Buscar código o tipo en etiquetas internas y atributos (excluyendo tipoDoc)
  const rawTipo = getField(
    dNode,
    'tipoDeduccion',
    'codigoDeduccion',
    'tipo',
    'codigo',
    'codDeduccion',
    'tipoConcepto',
    'concepto'
  );

  const providerName =
    getField(dNode, 'denominacion', 'razonSocial', 'proveedor', 'entidad', 'nombre') ||
    detailProviderName;

  const descTipoDeduccion = getField(dNode, 'descTipoDeduccion') || '';
  const descBasica = getField(dNode, 'descBasica') || '';
  const descAdicional = getField(dNode, 'descAdicional') || '';

  const descriptionText =
    descTipoDeduccion ||
    descBasica ||
    descAdicional ||
    detailDesc ||
    getField(dNode, 'motivo', 'detalle', 'descripcion', 'observaciones') ||
    '';

  const cleanCode = (rawTipo || '').trim().replace(/^0+/, ''); // Normalizar '01' -> '1'
  const normalizedKey = cleanCode.toUpperCase();

  // 3. Coincidencia directa por mapa oficial de códigos
  let deductionType = SIRADIG_DEDUCTION_CODE_MAP[normalizedKey];

  // 4. Si no coincidió o vino como texto libre/código genérico (como 99), inferir por contenido semántico
  const fullText = `${descTipoDeduccion} ${descBasica} ${descAdicional} ${rawTipo || ''} ${providerName || ''} ${descriptionText}`.toLowerCase();

  if (/caja.*previs|previsional|caja.*profesional|cajas.*municipales|cajas.*provinciales/i.test(fullText)) {
    deductionType = 'CAJA_PREVISIONAL';
  } else if (!deductionType || deductionType === 'OTRO') {
    if (/honorario|asistencia\s*sanitaria|paramed|medico.*paramed/i.test(fullText)) {
      deductionType = 'HONORARIOS_MEDICOS';
    } else if (/prepaga|cuota.*medico|asistencial|osde|swiss|galeno|omint|medife|salud|hospital|clinica|sanatorio/i.test(fullText)) {
      deductionType = 'PREPAGA';
    } else if (/educa|colegio|universi|escolar|cuota\s*social.*esc|instituto|libro|material.*didactico/i.test(fullText)) {
      deductionType = 'GASTOS_EDUCATIVOS';
    } else if (/locador|dueño|propietario/i.test(fullText) && /alquiler/i.test(fullText)) {
      deductionType = 'ALQUILER_DUENO';
    } else if (/inquilino|locatario|inmueble.*inquilino/i.test(fullText) || /alquiler/i.test(fullText)) {
      deductionType = 'ALQUILER_INQUILINO';
    } else if (/domestico|casas\s*particulares|servicio\s*domestico|ley\s*26844|empleada\s*hogar/i.test(fullText)) {
      deductionType = 'DOMESTICO';
    } else if (/vida|muerte|fallecimiento/i.test(fullText)) {
      deductionType = 'SEGURO_VIDA';
    } else if (/retiro|jubilac.*privad|plan\s*pension|fci.*retiro/i.test(fullText)) {
      deductionType = 'SEGURO_RETIRO';
    } else if (/hipotec|credito.*hipo|mutuo.*hipo/i.test(fullText)) {
      deductionType = 'HIPOTECARIO';
    } else if (/sepelio|funer|cocheria/i.test(fullText)) {
      deductionType = 'SEPELIO';
    } else if (/donaci|fundacion|unicef|caritas|cruz\s*roja|entidad\s*benefica/i.test(fullText)) {
      deductionType = 'DONACIONES';
    } else if (/indumentaria|equipamiento|uniforme|herramienta.*trabajo/i.test(fullText)) {
      deductionType = 'INDUMENTARIA';
    } else if (/viatico|movilidad|kilometraje|pasaje/i.test(fullText)) {
      deductionType = 'VIATICOS';
    } else {
      deductionType = 'OTRO';
    }
  }

  // 5. Denominación por defecto si no vino nombre de entidad o prestador en el XML
  let finalProviderName = (providerName || '').trim();
  if (!finalProviderName) {
    const defaults = {
      PREPAGA: 'Entidad de Medicina Prepaga',
      HONORARIOS_MEDICOS: 'Prestador de Servicios Médicos / Sanitarios',
      CAJA_PREVISIONAL: 'Caja Previsional Provincial / Profesional',
      GASTOS_EDUCATIVOS: 'Institución / Establecimiento Educativo',
      ALQUILER_INQUILINO: 'Locador de Inmueble (Alquiler Casa Habitación)',
      ALQUILER_DUENO: 'Inquilino / Locatario (Alquiler Propietario)',
      DOMESTICO: 'Personal de Casas Particulares (Ley 26.844)',
      SEGURO_VIDA: 'Compañía de Seguros de Vida',
      SEGURO_RETIRO: 'Compañía de Seguros de Retiro Privado',
      HIPOTECARIO: 'Entidad Financiera (Crédito Hipotecario)',
      SEPELIO: 'Servicios de Sepelio',
      DONACIONES: 'Entidad Exenta Donataria',
      INDUMENTARIA: 'Equipamiento e Indumentaria Laboral',
      VIATICOS: 'Gastos de Movilidad y Viáticos',
      OTRO: 'Deducción Informada en SiRADIG',
    };
    finalProviderName = defaults[deductionType] || 'Deducción Informada';
  }

  return {
    rawTipo: rawTipo || cleanCode || 'S/D',
    deductionType,
    providerName: finalProviderName,
    providerCuit: detailProviderCuit,
    detailMonth,
    descTipoDeduccion,
  };
}

/**
 * Parsea el contenido XML de un archivo SiRADIG F. 572 Web mediante fast-xml-parser (seguro ante XXE y entidades).
 */
export function parseSiradigXml(xmlContent) {
  if (!xmlContent || typeof xmlContent !== 'string') {
    throw new Error('El contenido del archivo XML de SiRADIG es inválido o está vacío');
  }

  const parsedDoc = siradigXmlParser.parse(xmlContent);
  if (!parsedDoc || typeof parsedDoc !== 'object') {
    throw new Error('No se pudo interpretar la estructura XML del archivo SiRADIG');
  }

  const rootPresentations = asArray(getNode(parsedDoc, 'presentacion'));
  const presentations = rootPresentations.length > 0 ? rootPresentations : [parsedDoc];
  const rootPeriodo = getField(parsedDoc, 'periodo');
  const parsedPresentations = [];

  for (const presNode of presentations) {
    const rawPeriodo = getField(presNode, 'periodo') || rootPeriodo;
    const fiscalYear = parseInt(rawPeriodo || new Date().getFullYear(), 10);
    const nroPresentacion = getField(presNode, 'nroPresentacion', 'numeroPresentacion');
    const fechaPresentacionStr = getField(presNode, 'fechaPresentacion', 'fecha');
    const presentationDate = fechaPresentacionStr ? new Date(fechaPresentacionStr) : new Date();

    const empNode = getNode(presNode, 'empleado');
    const employeeCuil =
      getField(presNode, 'cuit', 'cuil') ||
      (empNode ? getField(empNode, 'cuit', 'cuil') : null);
    const cleanCuil = employeeCuil ? employeeCuil.replace(/\D/g, '') : null;

    // 1. Cargas de Familia
    const familyCharges = [];
    const cargasParent = getNode(presNode, 'cargasFamilia');
    const cargaItems = cargasParent ? asArray(getNode(cargasParent, 'cargaFamilia')) : [];
    for (const cNode of cargaItems) {
      const parentescoCode = (getField(cNode, 'parentesco', 'tipo') || '3').trim();
      const deductionType = SIRADIG_KINSHIP_MAP[parentescoCode] || 'CHILD';
      const docNum = (getField(cNode, 'nroDoc', 'documento') || '').replace(/\D/g, '');
      const lastName = getField(cNode, 'apellido') || '';
      const firstName = getField(cNode, 'nombre') || '';
      const rawBirthDate = getField(cNode, 'fechaNac', 'fechaNacimiento');
      const pctRaw = getField(cNode, 'porcentajeDeduccion', 'porcentaje');
      const deductionPercentage = pctRaw ? parseNumberEs(pctRaw, 100.0) : 100.0;
      const fromMonth = parseInt(getField(cNode, 'mesDesde') || '1', 10);
      const toMonth = parseInt(getField(cNode, 'mesHasta') || '12', 10);
      const isDisability = deductionType === 'DISABLED_CHILD' || getField(cNode, 'incapacidad') === '1';

      familyCharges.push({
        parentescoCode,
        deductionType,
        documentNumber: docNum,
        lastName,
        firstName,
        birthDate: rawBirthDate ? new Date(rawBirthDate) : null,
        deductionPercentage,
        fromMonth,
        toMonth,
        isDisability,
      });
    }

    // 2. Deducciones Generales con discriminación precisa
    const generalDeductions = [];
    const dedParent = getNode(presNode, 'deducciones');
    const dedItems = dedParent ? asArray(getNode(dedParent, 'deduccion')) : [];
    for (const dNode of dedItems) {
      const classified = classifySiradigDeduction(dNode);
      const providerCuit =
        getField(dNode, 'cuit', 'cuitDoc', 'nroDoc', 'numeroDoc') || classified.providerCuit;
      const monthRaw = getField(dNode, 'periodoDoc', 'mes', 'mesHasta') || classified.detailMonth;
      const defaultMonth = monthRaw ? parseInt(monthRaw, 10) : null;
      const totalAmount = parseNumberEs(getField(dNode, 'montoTotal', 'monto', 'importe'), 0.0);
      const voucherType = getField(dNode, 'tipoComprobante');
      const voucherNumber = getField(dNode, 'nroComprobante');

      const periodosParent = getNode(dNode, 'periodos');
      const periodoItems = periodosParent ? asArray(getNode(periodosParent, 'periodo')) : [];

      if (periodoItems.length > 0) {
        for (const pItem of periodoItems) {
          const pMes = getField(pItem, 'mes');
          const pMesDesde = getField(pItem, 'mesDesde');
          const pMesHasta = getField(pItem, 'mesHasta');
          const pAmount = parseNumberEs(getField(pItem, 'montoMensual', 'monto', 'importe'), 0.0);

          if (pMes) {
            const m = parseInt(pMes, 10);
            if (pAmount > 0) {
              generalDeductions.push({
                rawTipo: classified.rawTipo,
                deductionType: classified.deductionType,
                providerCuit: providerCuit ? providerCuit.replace(/\D/g, '') : null,
                providerName: classified.providerName,
                voucherType,
                voucherNumber,
                month: m,
                amount: pAmount,
              });
            }
          } else if (pMesDesde && pMesHasta) {
            const fromM = parseInt(pMesDesde, 10);
            const toM = parseInt(pMesHasta, 10);
            if (fromM === toM) {
              if (pAmount > 0) {
                generalDeductions.push({
                  rawTipo: classified.rawTipo,
                  deductionType: classified.deductionType,
                  providerCuit: providerCuit ? providerCuit.replace(/\D/g, '') : null,
                  providerName: classified.providerName,
                  voucherType,
                  voucherNumber,
                  month: fromM,
                  amount: pAmount,
                });
              }
            } else {
              const countMonths = Math.max(1, toM - fromM + 1);
              const monthlyAmount = Math.round((pAmount / countMonths) * 100) / 100;
              for (let m = fromM; m <= toM; m++) {
                if (monthlyAmount > 0) {
                  generalDeductions.push({
                    rawTipo: classified.rawTipo,
                    deductionType: classified.deductionType,
                    providerCuit: providerCuit ? providerCuit.replace(/\D/g, '') : null,
                    providerName: classified.providerName,
                    voucherType,
                    voucherNumber,
                    month: m,
                    amount: monthlyAmount,
                  });
                }
              }
            }
          } else if (pAmount > 0) {
            generalDeductions.push({
              rawTipo: classified.rawTipo,
              deductionType: classified.deductionType,
              providerCuit: providerCuit ? providerCuit.replace(/\D/g, '') : null,
              providerName: classified.providerName,
              voucherType,
              voucherNumber,
              month: defaultMonth,
              amount: pAmount,
            });
          }
        }
      } else if (totalAmount > 0) {
        generalDeductions.push({
          rawTipo: classified.rawTipo,
          deductionType: classified.deductionType,
          providerCuit: providerCuit ? providerCuit.replace(/\D/g, '') : null,
          providerName: classified.providerName,
          voucherType,
          voucherNumber,
          month: defaultMonth,
          amount: totalAmount,
        });
      }
    }

    // 3. Otros Empleadores (Pluriempleo)
    const otherIncomes = [];
    const otrosParent = getNode(presNode, 'otrosEmpleadores', 'pluriempleo');
    if (otrosParent) {
      const empItems = [
        ...asArray(getNode(otrosParent, 'empleador')),
        ...asArray(getNode(otrosParent, 'empresa')),
      ];
      for (const eNode of empItems) {
        const employerCuit = getField(eNode, 'cuit');
        const employerName = getField(eNode, 'denominacion', 'razonSocial') || 'Otro Empleador';
        const ingresosParent = getNode(eNode, 'ingresos') || eNode;
        const ingresos = asArray(getNode(ingresosParent, 'ingreso'));

        if (ingresos.length > 0) {
          for (const iNode of ingresos) {
            const m = parseInt(getField(iNode, 'mes') || '1', 10);
            const gross = parseNumberEs(getField(iNode, 'gananciaBruta', 'bruto'), 0);
            const sac = parseNumberEs(getField(iNode, 'sac'), 0);
            const pension = parseNumberEs(getField(iNode, 'jubilacion'), 0);
            const os = parseNumberEs(getField(iNode, 'obraSocial'), 0);
            const union = parseNumberEs(getField(iNode, 'cuotaSindical'), 0);
            const withheld = parseNumberEs(getField(iNode, 'retencionGanancias', 'retencion'), 0);

            otherIncomes.push({
              employerCuit: employerCuit ? employerCuit.replace(/\D/g, '') : null,
              employerName,
              month: m,
              grossIncome: gross + sac,
              pensionContrib: pension,
              healthInsuranceContrib: os,
              unionContrib: union,
              withheldTax: withheld,
            });
          }
        } else {
          const gross = parseNumberEs(getField(eNode, 'gananciaBruta', 'bruto', 'ingresosBrutos'), 0);
          const withheld = parseNumberEs(getField(eNode, 'retencionGanancias', 'retGanancias', 'retencion'), 0);
          const m = parseInt(getField(eNode, 'mes', 'mesHasta', 'mesDesde') || '10', 10);
          if (gross > 0) {
            otherIncomes.push({
              employerCuit: employerCuit ? employerCuit.replace(/\D/g, '') : null,
              employerName,
              month: m,
              grossIncome: gross,
              pensionContrib: 0,
              healthInsuranceContrib: 0,
              unionContrib: 0,
              withheldTax: withheld,
            });
          }
        }
      }
    }

    // 4. Pagos a Cuenta
    const paymentsOnAccount = [];
    const pagosParent = getNode(presNode, 'pagosACuenta', 'retenciones');
    if (pagosParent) {
      const pagoItems = [
        ...asArray(getNode(pagosParent, 'pagoACuenta')),
        ...asArray(getNode(pagosParent, 'retencion')),
      ];
      for (const pNode of pagoItems) {
        const paymentType = getField(pNode, 'tipo') || 'PERCEPCION_DIVISAS';
        const cuitAgent = getField(pNode, 'cuitAgente', 'cuit');
        const agentName = getField(pNode, 'denominacionAgente', 'agente');
        const month = parseInt(getField(pNode, 'mes') || '1', 10);
        const amount = parseNumberEs(getField(pNode, 'monto', 'importe'), 0);

        if (amount > 0) {
          paymentsOnAccount.push({
            paymentType,
            cuitAgent: cuitAgent ? cuitAgent.replace(/\D/g, '') : null,
            agentName,
            month,
            amount,
          });
        }
      }
    }

    if (cleanCuil) {
      parsedPresentations.push({
        fiscalYear,
        nroPresentacion,
        presentationDate,
        cleanCuil,
        familyCharges,
        generalDeductions,
        otherIncomes,
        paymentsOnAccount,
      });
    }
  }

  return parsedPresentations;
}

/**
 * Previsualiza el contenido del XML de SiRADIG y detecta parientes no empadronados en Personal.
 */
export async function previewSiradigPresentation(tenantPrisma, { xmlContent, fileContent }) {
  await ensureTenantIncomeTaxSchema(tenantPrisma);

  const content = xmlContent || fileContent;
  const presentations = parseSiradigXml(content);
  if (presentations.length === 0) {
    throw new Error('No se encontraron presentaciones de empleados válidas en el archivo XML provisto');
  }

  const fiscalYear = presentations[0].fiscalYear;
  const unregisteredRelatives = [];
  let totalDeductions = 0;
  let totalOtherIncomes = 0;
  let totalFamilyCharges = 0;
  let matchedEmployees = 0;
  const notFoundCuils = [];

  const uniqueCuils = [...new Set(presentations.map((p) => p.cleanCuil).filter(Boolean))];
  const employees = uniqueCuils.length > 0
    ? await tenantPrisma.employee.findMany({
        where: { cuil: { in: uniqueCuils }, deletedAt: null },
        include: { relatives: { where: { deletedAt: null } } },
      })
    : [];
  const empByCuil = new Map(employees.map((e) => [e.cuil, e]));

  for (const pres of presentations) {
    totalDeductions += pres.generalDeductions.length;
    totalOtherIncomes += pres.otherIncomes.length;
    totalFamilyCharges += pres.familyCharges.length;

    const employee = empByCuil.get(pres.cleanCuil);
    if (!employee) {
      notFoundCuils.push(pres.cleanCuil);
      continue;
    }

    matchedEmployees++;

    for (const fc of pres.familyCharges) {
      const cleanDoc = (fc.documentNumber || '').replace(/\D/g, '');
      const exists = employee.relatives.some((r) => {
        const rDoc = (r.documentNumber || '').replace(/\D/g, '');
        const rCuil = (r.cuil || '').replace(/\D/g, '');
        return cleanDoc && (rDoc === cleanDoc || rCuil === cleanDoc);
      });

      if (!exists) {
        unregisteredRelatives.push({
          employeeId: employee.id,
          employeeName: `${employee.lastName}, ${employee.firstName}`,
          employeeCuil: employee.cuil,
          relative: {
            ...fc,
            fullName: `${fc.lastName}, ${fc.firstName}`.trim() || 'Familiar S/D',
          },
        });
      }
    }
  }

  return {
    fiscalYear,
    totalPresentations: presentations.length,
    matchedEmployees,
    notFoundCuils,
    totalFamilyCharges,
    totalDeductions,
    totalOtherIncomes,
    unregisteredRelatives,
    hasUnregisteredRelatives: unregisteredRelatives.length > 0,
  };
}

/**
 * Importa y almacena en la base de datos las presentaciones de SiRADIG F. 572 Web dentro de $transaction batch.
 */
export async function importSiradigPresentation(
  tenantPrisma,
  { filename, xmlContent, fileContent, incorporateToPersonnel = false }
) {
  await ensureTenantIncomeTaxSchema(tenantPrisma);

  const content = xmlContent || fileContent;
  const presentations = parseSiradigXml(content);
  if (presentations.length === 0) {
    throw new Error('No se encontraron presentaciones de empleados válidas en el archivo XML provisto');
  }

  const defaultFiscalYear = presentations[0].fiscalYear;
  const siradigImportId = crypto.randomUUID();

  let processedCount = 0;
  let deductionsCount = 0;
  let otherIncomesCount = 0;
  let paymentsCount = 0;
  let familyChargesCount = 0;
  let incorporatedRelativesCount = 0;
  let fiscalOnlyRelativesCount = 0;
  const notFoundCuils = [];

  const uniqueCuils = [...new Set(presentations.map((p) => p.cleanCuil).filter(Boolean))];
  const [kinships, employees] = await Promise.all([
    tenantPrisma.kinship.findMany(),
    uniqueCuils.length > 0
      ? tenantPrisma.employee.findMany({
          where: { cuil: { in: uniqueCuils }, deletedAt: null },
          include: { relatives: { where: { deletedAt: null } } },
        })
      : [],
  ]);
  const empByCuil = new Map(employees.map((e) => [e.cuil, e]));

  const cleanupPairsByYear = new Map();
  const relativeUpdates = [];
  const newKinships = [];
  const kinshipsToRestore = new Set();
  const relativesToCreate = [];
  const deductionsToCreate = [];
  const otherIncomesToCreate = [];
  const paymentsToCreate = [];

  for (const pres of presentations) {
    const presYear = pres.fiscalYear || defaultFiscalYear;
    const employee = empByCuil.get(pres.cleanCuil);

    if (!employee) {
      notFoundCuils.push(pres.cleanCuil);
      continue;
    }

    processedCount++;
    if (!cleanupPairsByYear.has(presYear)) cleanupPairsByYear.set(presYear, new Set());
    cleanupPairsByYear.get(presYear).add(employee.id);

    // 1. Procesar Cargas de Familia
    for (const fc of pres.familyCharges) {
      familyChargesCount++;
      const cleanDoc = (fc.documentNumber || '').replace(/\D/g, '');

      const existingRelative = employee.relatives.find((r) => {
        const rDoc = (r.documentNumber || '').replace(/\D/g, '');
        const rCuil = (r.cuil || '').replace(/\D/g, '');
        return cleanDoc && (rDoc === cleanDoc || rCuil === cleanDoc);
      });

      if (existingRelative) {
        relativeUpdates.push({
          id: existingRelative.id,
          data: {
            appliesIncomeTax: true,
            incomeTaxDeductionType: fc.deductionType,
            deductionPercentage: fc.deductionPercentage,
            validFromMonth: fc.fromMonth,
            validToMonth: fc.toMonth,
            isDisability: fc.isDisability,
          },
        });
      } else if (incorporateToPersonnel) {
        let targetKinship = kinships.find((k) => {
          if (fc.deductionType === 'SPOUSE') {
            return k.code === 'CONYUGE' || k.code === 'CONVIVIENTE' || /c[oó]nyuge|conviv/i.test(k.name);
          }
          if (fc.deductionType === 'DISABLED_CHILD') {
            return k.code === 'HIJO_INCAPACITADO' || /incapac/i.test(k.name);
          }
          return k.code === 'HIJO_MENOR_21' || k.code === 'HIJO' || /hijo/i.test(k.name);
        });

        if (targetKinship && targetKinship.deletedAt) {
          kinshipsToRestore.add(targetKinship.id);
        }

        if (!targetKinship) {
          const newCode =
            fc.deductionType === 'SPOUSE'
              ? 'CONYUGE'
              : fc.deductionType === 'DISABLED_CHILD'
                ? 'HIJO_INCAPACITADO'
                : 'HIJO_MENOR_21';
          const newName =
            fc.deductionType === 'SPOUSE'
              ? 'Cónyuge'
              : fc.deductionType === 'DISABLED_CHILD'
                ? 'Hijo/a incapacitado/a para el trabajo'
                : 'Hijo/a menor de 21 años';
          targetKinship = {
            id: crypto.randomUUID(),
            code: newCode,
            name: newName,
          };
          kinships.push(targetKinship);
          newKinships.push(targetKinship);
        }

        relativesToCreate.push({
          id: crypto.randomUUID(),
          employeeId: employee.id,
          kinshipId: targetKinship.id,
          lastName: fc.lastName || employee.lastName,
          firstName: fc.firstName || 'Familiar',
          documentType: 'DNI',
          documentNumber: cleanDoc || '0',
          cuil: cleanDoc.length === 11 ? cleanDoc : null,
          birthDate: fc.birthDate || new Date(presYear - 10, 0, 1),
          isAdherent: false,
          appliesIncomeTax: true,
          incomeTaxDeductionType: fc.deductionType,
          deductionPercentage: fc.deductionPercentage,
          isDisability: fc.isDisability,
          hasNoIncomeOrBelowMni: true,
          validFromMonth: fc.fromMonth,
          validToMonth: fc.toMonth,
        });
        incorporatedRelativesCount++;
      } else {
        deductionsToCreate.push({
          id: crypto.randomUUID(),
          employeeId: employee.id,
          fiscalYear: presYear,
          deductionType: `CARGA_FAMILIA_${fc.deductionType}`,
          providerName: `${fc.lastName}, ${fc.firstName} (Carga SiRADIG F.572)`.trim(),
          voucherNumber: cleanDoc || null,
          month: fc.toMonth || 12,
          amount: 0,
          source: 'SIRADIG',
          siradigPresentationId: pres.nroPresentacion || siradigImportId,
          notes: JSON.stringify({
            documentNumber: cleanDoc,
            firstName: fc.firstName,
            lastName: fc.lastName,
            birthDate: fc.birthDate ? fc.birthDate.toISOString() : null,
            deductionPercentage: fc.deductionPercentage,
            fromMonth: fc.fromMonth,
            toMonth: fc.toMonth,
            isDisability: fc.isDisability,
            kinshipCode: fc.parentescoCode,
          }),
        });
        fiscalOnlyRelativesCount++;
      }
    }

    // 2. Deducciones Generales
    for (const d of pres.generalDeductions) {
      let notes = d.rawTipo ? `Código original SiRADIG: ${d.rawTipo}` : null;
      if (d.deductionType === 'HONORARIOS_MEDICOS') {
        const legal40 = Math.round(d.amount * 0.40 * 100) / 100;
        const noteText = `Facturado: $ ${Number(d.amount).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} - Cómputo legal 40%: $ ${Number(legal40).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        notes = notes ? `${notes} · ${noteText}` : noteText;
      }

      deductionsToCreate.push({
        id: crypto.randomUUID(),
        employeeId: employee.id,
        fiscalYear: presYear,
        deductionType: d.deductionType,
        providerCuit: d.providerCuit,
        providerName: d.providerName,
        voucherType: d.voucherType,
        voucherNumber: d.voucherNumber,
        month: d.month,
        amount: d.amount,
        source: 'SIRADIG',
        siradigPresentationId: pres.nroPresentacion || siradigImportId,
        notes,
      });
      deductionsCount++;
    }

    // 3. Otros Ingresos (Pluriempleo)
    for (const oi of pres.otherIncomes) {
      otherIncomesToCreate.push({
        id: crypto.randomUUID(),
        employeeId: employee.id,
        fiscalYear: presYear,
        month: oi.month,
        employerCuit: oi.employerCuit || '00000000000',
        employerName: oi.employerName || 'Otro Empleador',
        grossIncome: oi.grossIncome,
        pensionContrib: oi.pensionContrib,
        healthInsuranceContrib: oi.healthInsuranceContrib,
        unionContrib: oi.unionContrib,
        withheldTax: oi.withheldTax,
        source: 'SIRADIG',
      });
      otherIncomesCount++;
    }

    // 4. Pagos a Cuenta
    for (const p of pres.paymentsOnAccount) {
      paymentsToCreate.push({
        id: crypto.randomUUID(),
        employeeId: employee.id,
        fiscalYear: presYear,
        paymentType: p.paymentType,
        cuitAgent: p.cuitAgent,
        agentName: p.agentName,
        month: p.month,
        amount: p.amount,
        source: 'SIRADIG',
      });
      paymentsCount++;
    }
  }

  const importRecord = await tenantPrisma.$transaction(
    async (tx) => {
      // MED-12: preservar applySocialSecurityCap al re-importar otros ingresos SiRADIG
      const preservedCapMap = new Map();
      for (const [fy, empSet] of cleanupPairsByYear.entries()) {
        const empIds = [...empSet];
        if (empIds.length === 0) continue;
        const prevOtherIncomes = await tx.employeeOtherIncome.findMany({
          where: { employeeId: { in: empIds }, fiscalYear: fy, source: 'SIRADIG' },
          select: { employeeId: true, fiscalYear: true, month: true, employerCuit: true, applySocialSecurityCap: true },
        });
        for (const prevOi of prevOtherIncomes || []) {
          if (prevOi.applySocialSecurityCap) {
            preservedCapMap.set(`${prevOi.employeeId}::${prevOi.fiscalYear}::${prevOi.month}::${prevOi.employerCuit}`, true);
          }
        }
        await tx.employeeIncomeTaxDeduction.deleteMany({
          where: { employeeId: { in: empIds }, fiscalYear: fy, source: 'SIRADIG' },
        });
        await tx.employeeOtherIncome.deleteMany({
          where: { employeeId: { in: empIds }, fiscalYear: fy, source: 'SIRADIG' },
        });
        await tx.employeeIncomeTaxPaymentOnAccount.deleteMany({
          where: { employeeId: { in: empIds }, fiscalYear: fy, source: 'SIRADIG' },
        });
      }

      if (kinshipsToRestore.size > 0) {
        await tx.kinship.updateMany({
          where: { id: { in: [...kinshipsToRestore] } },
          data: { deletedAt: null },
        });
      }
      if (newKinships.length > 0) {
        await tx.kinship.createMany({ data: newKinships, skipDuplicates: true });
      }
      for (const upd of relativeUpdates) {
        await tx.employeeRelative.update({ where: { id: upd.id }, data: upd.data });
      }
      for (let i = 0; i < relativesToCreate.length; i += 500) {
        await tx.employeeRelative.createMany({ data: relativesToCreate.slice(i, i + 500) });
      }
      for (let i = 0; i < deductionsToCreate.length; i += 500) {
        await tx.employeeIncomeTaxDeduction.createMany({ data: deductionsToCreate.slice(i, i + 500) });
      }
      const mergedOtherIncomes = otherIncomesToCreate.map((oi) => {
        const capKey = `${oi.employeeId}::${oi.fiscalYear}::${oi.month}::${oi.employerCuit}`;
        return preservedCapMap.has(capKey) ? { ...oi, applySocialSecurityCap: true } : oi;
      });
      for (let i = 0; i < mergedOtherIncomes.length; i += 500) {
        await tx.employeeOtherIncome.createMany({ data: mergedOtherIncomes.slice(i, i + 500) });
      }
      for (let i = 0; i < paymentsToCreate.length; i += 500) {
        await tx.employeeIncomeTaxPaymentOnAccount.createMany({ data: paymentsToCreate.slice(i, i + 500) });
      }

      return tx.siradigImport.create({
        data: {
          id: siradigImportId,
          fiscalYear: defaultFiscalYear,
          filename: filename || `siradig_${defaultFiscalYear}.xml`,
          presentationDate: new Date(),
          totalRecords: presentations.length,
          processedEmployees: processedCount,
          status: 'PROCESSED',
          summary: {
            totalPresentations: presentations.length,
            processedEmployees: processedCount,
            deductionsCount,
            otherIncomesCount,
            paymentsCount,
            familyChargesCount,
            incorporatedRelativesCount,
            fiscalOnlyRelativesCount,
            notFoundCuils,
          },
        },
      });
    },
    { timeout: 60000 }
  );

  return {
    importId: importRecord.id,
    fiscalYear: defaultFiscalYear,
    totalPresentations: presentations.length,
    processedEmployees: processedCount,
    deductionsCount,
    otherIncomesCount,
    paymentsCount,
    familyChargesCount,
    incorporatedRelativesCount,
    fiscalOnlyRelativesCount,
    notFoundCuils,
    message: `SiRADIG procesado con éxito: ${processedCount} colaborador(es) actualizado(s), ${deductionsCount} deducción(es) discriminada(s), ${familyChargesCount} carga(s) de familia evaluada(s) y ${otherIncomesCount} pluriempleo(s) incorporado(s).`,
  };
}

/**
 * Historial de importaciones de SiRADIG.
 */
export async function listSiradigImports(tenantPrisma, { year } = {}) {
  await ensureTenantIncomeTaxSchema(tenantPrisma);
  const where = {};
  if (year) where.fiscalYear = parseInt(year, 10);

  return tenantPrisma.siradigImport.findMany({
    where,
    orderBy: { createdAt: 'desc' },
  });
}
