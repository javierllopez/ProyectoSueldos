import prisma from '../config/prisma.js';
import { seedArcaMaster } from '../scripts/seedArca.js';

let masterArcaSeedVerified = false;
let pendingMasterArcaSeed = null;

/**
 * Garantiza que los catálogos oficiales de ARCA en la base MASTER tengan datos cargados.
 * Usa un mutex de promesa en memoria para evitar carreras en arranque en frío.
 */
export async function ensureMasterArcaSeeded() {
  if (masterArcaSeedVerified) return;
  if (pendingMasterArcaSeed) return pendingMasterArcaSeed;

  pendingMasterArcaSeed = (async () => {
    try {
      const counts = await Promise.all([
        prisma.arcaCct.count(),
        prisma.arcaCategory.count(),
        prisma.arcaPosition.count(),
        prisma.arcaServiceType.count(),
        prisma.arcaCctCategoryPosition.count(),
        prisma.arcaContractModality.count(),
      ]);
      if (counts.some((c) => c === 0)) {
        await seedArcaMaster({ verbose: false });
      }
      masterArcaSeedVerified = true;
    } finally {
      pendingMasterArcaSeed = null;
    }
  })();

  return pendingMasterArcaSeed;
}

/**
 * Resuelve en lote (sin queries N+1) mapas de códigos ARCA desde la base MASTER.
 */
export async function fetchArcaLookups({
  cctCodes = [],
  categoryCodes = [],
  positionCodes = [],
  serviceTypeCodes = [],
  contractModalityCodes = [],
} = {}) {
  await ensureMasterArcaSeeded();

  const uniq = (arr) => Array.from(new Set(arr.filter((v) => v !== null && v !== undefined && String(v).trim() !== '').map((v) => String(v).trim())));

  const uCcts = uniq(cctCodes);
  const uCats = uniq(categoryCodes);
  const uPos = uniq(positionCodes);
  const uServ = uniq(serviceTypeCodes);
  const uMods = uniq(contractModalityCodes);

  const [ccts, categories, positions, serviceTypes, modalities] = await Promise.all([
    uCcts.length > 0
      ? prisma.arcaCct.findMany({
          where: { code: { in: uCcts } },
          select: { code: true, name: true, sector: true },
        })
      : Promise.resolve([]),
    uCats.length > 0
      ? prisma.arcaCategory.findMany({
          where: { code: { in: uCats } },
          select: { code: true, name: true, cct: true },
        })
      : Promise.resolve([]),
    uPos.length > 0
      ? prisma.arcaPosition.findMany({
          where: { code: { in: uPos } },
          select: { code: true, name: true, groupName: true },
        })
      : Promise.resolve([]),
    uServ.length > 0
      ? prisma.arcaServiceType.findMany({
          where: { code: { in: uServ } },
          select: { code: true, name: true, regime: true },
        })
      : Promise.resolve([]),
    uMods.length > 0
      ? prisma.arcaContractModality.findMany({
          where: { code: { in: uMods } },
        })
      : Promise.resolve([]),
  ]);

  return {
    cctMap: new Map(ccts.map((c) => [c.code, c])),
    categoryMap: new Map(categories.map((c) => [c.code, c])),
    positionMap: new Map(positions.map((p) => [p.code, p])),
    serviceTypeMap: new Map(serviceTypes.map((s) => [s.code, s])),
    modalityMap: new Map(modalities.map((m) => [m.code, m])),
  };
}

function extractJobPositionCategoryCodes(pos) {
  const fromRel = Array.isArray(pos?.categories)
    ? pos.categories
        .map((c) => (typeof c === 'string' ? c : c?.categoryCode || c?.code))
        .filter((v) => v !== null && v !== undefined && String(v).trim() !== '')
        .map((v) => String(v).trim())
    : [];
  if (fromRel.length > 0) {
    return Array.from(new Set(fromRel));
  }
  if (pos?.categoryCode && String(pos.categoryCode).trim() !== '') {
    return [String(pos.categoryCode).trim()];
  }
  return [];
}

function normalizeJobPositionSalaryScales(pos) {
  if (!Array.isArray(pos?.salaryScales)) return undefined;
  const scales = pos.salaryScales
    .map((rel) => rel?.salaryScale || rel)
    .filter((s) => s && s.id && !s.deletedAt)
    .map((s) => ({
      id: s.id,
      name: s.name,
      code: s.code || null,
      cctCode: s.cctCode || null,
      amount: s.amount !== undefined && s.amount !== null ? Number(s.amount) : 0,
      isInternOnly: Boolean(s.isInternOnly),
      isDirectorOnly: Boolean(s.isDirectorOnly),
    }));
  const seen = new Set();
  return scales.filter((s) => {
    if (seen.has(s.id)) return false;
    seen.add(s.id);
    return true;
  });
}

function attachJobPositionLookups(pos, lookups) {
  if (!pos) return null;
  const cct = pos.cctCode ? lookups.cctMap.get(pos.cctCode) || null : null;
  const categoryCodes = extractJobPositionCategoryCodes(pos);
  const categories = categoryCodes.map((code) => {
    const found = lookups.categoryMap.get(code) || null;
    return found
      ? { code: found.code, name: found.name, cct: found.cct || null }
      : { code, name: code, cct: null };
  });
  const primaryCategoryCode = pos.categoryCode || categoryCodes[0] || null;
  const primaryCatObj = primaryCategoryCode ? lookups.categoryMap.get(primaryCategoryCode) || null : null;
  const arcaPosition = pos.positionCode ? lookups.positionMap.get(pos.positionCode) || null : null;
  const serviceType = pos.serviceTypeCode ? lookups.serviceTypeMap.get(pos.serviceTypeCode) || null : null;
  const normalizedScales = normalizeJobPositionSalaryScales(pos);

  return {
    ...pos,
    categoryCode: primaryCategoryCode,
    categoryCodes,
    categories,
    ...(normalizedScales !== undefined
      ? {
          salaryScaleIds: normalizedScales.map((s) => s.id),
          salaryScales: normalizedScales,
        }
      : {}),
    cct: cct ? { code: cct.code, name: cct.name, sector: cct.sector || null } : null,
    category: primaryCatObj
      ? { code: primaryCatObj.code, name: primaryCatObj.name, cct: primaryCatObj.cct || null }
      : (categories[0] || null),
    arcaPosition: arcaPosition ? { code: arcaPosition.code, name: arcaPosition.name, groupName: arcaPosition.groupName || null } : null,
    serviceType: serviceType ? { code: serviceType.code, name: serviceType.name, regime: serviceType.regime || null } : null,
  };
}

export async function hydrateJobPositions(positions) {
  if (!Array.isArray(positions) || positions.length === 0) return positions || [];
  const allCatCodes = [];
  for (const p of positions) {
    allCatCodes.push(...extractJobPositionCategoryCodes(p));
    if (p?.categoryCode) allCatCodes.push(p.categoryCode);
  }
  const lookups = await fetchArcaLookups({
    cctCodes: positions.map((p) => p?.cctCode),
    categoryCodes: allCatCodes,
    positionCodes: positions.map((p) => p?.positionCode),
    serviceTypeCodes: positions.map((p) => p?.serviceTypeCode),
  });
  return positions.map((p) => attachJobPositionLookups(p, lookups));
}

export async function hydrateJobPosition(position) {
  if (!position) return null;
  const [hydrated] = await hydrateJobPositions([position]);
  return hydrated;
}

export async function hydrateSalaryScales(scales) {
  if (!Array.isArray(scales) || scales.length === 0) return scales || [];
  const lookups = await fetchArcaLookups({
    cctCodes: scales.map((s) => s?.cctCode),
  });
  return scales.map((s) => {
    const cct = s?.cctCode ? lookups.cctMap.get(s.cctCode) || null : null;
    return {
      ...s,
      cct: cct ? { code: cct.code, name: cct.name, sector: cct.sector || null } : null,
    };
  });
}

export async function hydrateSalaryScale(scale) {
  if (!scale) return null;
  const [hydrated] = await hydrateSalaryScales([scale]);
  return hydrated;
}

export async function hydrateEmployees(employees) {
  if (!Array.isArray(employees) || employees.length === 0) return employees || [];

  const cctCodes = [];
  const categoryCodes = [];
  const positionCodes = [];
  const serviceTypeCodes = [];
  const modalityCodes = [];

  for (const emp of employees) {
    if (!emp) continue;
    if (emp.contractModalityCode) modalityCodes.push(emp.contractModalityCode);
    if (emp.categoryCode) categoryCodes.push(emp.categoryCode);
    if (emp.jobPosition) {
      if (emp.jobPosition.cctCode) cctCodes.push(emp.jobPosition.cctCode);
      if (emp.jobPosition.categoryCode) categoryCodes.push(emp.jobPosition.categoryCode);
      categoryCodes.push(...extractJobPositionCategoryCodes(emp.jobPosition));
      if (emp.jobPosition.positionCode) positionCodes.push(emp.jobPosition.positionCode);
      if (emp.jobPosition.serviceTypeCode) serviceTypeCodes.push(emp.jobPosition.serviceTypeCode);
    }
    if (emp.salaryScale?.cctCode) {
      cctCodes.push(emp.salaryScale.cctCode);
    }
  }

  const lookups = await fetchArcaLookups({
    cctCodes,
    categoryCodes,
    positionCodes,
    serviceTypeCodes,
    contractModalityCodes: modalityCodes,
  });

  return employees.map((emp) => {
    if (!emp) return emp;
    const contractModality = emp.contractModalityCode
      ? lookups.modalityMap.get(emp.contractModalityCode) || null
      : null;

    const jobPosition = emp.jobPosition ? attachJobPositionLookups(emp.jobPosition, lookups) : emp.jobPosition;
    const effCategoryCode = emp.categoryCode || jobPosition?.categoryCode || null;
    const empCatObj = effCategoryCode ? lookups.categoryMap.get(effCategoryCode) || null : null;
    const category = empCatObj
      ? { code: empCatObj.code, name: empCatObj.name, cct: empCatObj.cct || null }
      : (effCategoryCode ? { code: effCategoryCode, name: effCategoryCode, cct: null } : null);

    let salaryScale = emp.salaryScale;
    if (salaryScale) {
      const scaleCct = salaryScale.cctCode ? lookups.cctMap.get(salaryScale.cctCode) || null : null;
      salaryScale = {
        ...salaryScale,
        cct: scaleCct ? { code: scaleCct.code, name: scaleCct.name, sector: scaleCct.sector || null } : null,
      };
    }

    return {
      ...emp,
      categoryCode: effCategoryCode,
      category,
      contractModality,
      jobPosition,
      salaryScale,
    };
  });
}

export async function hydrateEmployee(employee) {
  if (!employee) return null;
  const [hydrated] = await hydrateEmployees([employee]);
  return hydrated;
}

export async function hydratePaySlips(slips) {
  if (!Array.isArray(slips) || slips.length === 0) return slips || [];
  const employees = slips.map((s) => s?.employee).filter(Boolean);
  const jobPositions = employees.map((e) => e?.jobPosition).filter(Boolean);
  if (employees.length === 0 && jobPositions.length === 0) return slips;

  const catCodes = [];
  for (const emp of employees) {
    if (emp?.categoryCode) catCodes.push(emp.categoryCode);
  }
  for (const jp of jobPositions) {
    if (jp?.categoryCode) catCodes.push(jp.categoryCode);
    catCodes.push(...extractJobPositionCategoryCodes(jp));
  }

  const lookups = await fetchArcaLookups({
    cctCodes: jobPositions.map((jp) => jp.cctCode),
    categoryCodes: catCodes,
    positionCodes: jobPositions.map((jp) => jp.positionCode),
    serviceTypeCodes: jobPositions.map((jp) => jp.serviceTypeCode),
  });

  return slips.map((slip) => {
    if (!slip?.employee) return slip;
    const jobPosition = slip.employee.jobPosition
      ? attachJobPositionLookups(slip.employee.jobPosition, lookups)
      : slip.employee.jobPosition;
    const effCategoryCode = slip.employee.categoryCode || jobPosition?.categoryCode || null;
    const empCatObj = effCategoryCode ? lookups.categoryMap.get(effCategoryCode) || null : null;
    const category = empCatObj
      ? { code: empCatObj.code, name: empCatObj.name, cct: empCatObj.cct || null }
      : (effCategoryCode ? { code: effCategoryCode, name: effCategoryCode, cct: null } : null);
    return {
      ...slip,
      employee: {
        ...slip.employee,
        categoryCode: effCategoryCode,
        category,
        jobPosition,
      },
    };
  });
}

const MAX_ARCA_CATALOG_LIMIT = 200;

function normalizeArcaLimit(limit, defaultLimit = MAX_ARCA_CATALOG_LIMIT) {
  const num = Number(limit);
  if (!Number.isFinite(num) || num <= 0) return defaultLimit;
  return Math.min(Math.floor(num), MAX_ARCA_CATALOG_LIMIT);
}

export async function listMasterArcaCcts({ search = '', limit = MAX_ARCA_CATALOG_LIMIT } = {}) {
  await ensureMasterArcaSeeded();
  const where = {};
  if (search && search.trim()) {
    const q = search.trim();
    where.OR = [
      { code: { contains: q } },
      { name: { contains: q } },
      { sector: { contains: q } },
      { description: { contains: q } },
    ];
  }
  return prisma.arcaCct.findMany({
    where,
    orderBy: [{ code: 'asc' }],
    take: normalizeArcaLimit(limit),
  });
}

export async function listMasterArcaCategories({ search = '', limit = MAX_ARCA_CATALOG_LIMIT, cctCode } = {}) {
  await ensureMasterArcaSeeded();
  const conditions = [];

  if (cctCode && cctCode.trim()) {
    const trimmedCct = cctCode.trim();
    if (trimmedCct.toUpperCase() === 'FC') {
      conditions.push({
        OR: [
          { code: { startsWith: 'FC' } },
          { name: { contains: 'Fuera de Convenio' } },
        ],
      });
    } else {
      const relations = await prisma.arcaCctCategoryPosition.findMany({
        where: { cctCode: trimmedCct },
        select: { categoryCode: true },
        distinct: ['categoryCode'],
      });
      const categoryCodes = relations.map((r) => r.categoryCode);
      if (categoryCodes.length > 0) {
        conditions.push({ code: { in: categoryCodes } });
      } else {
        conditions.push({
          OR: [
            { cct: { contains: trimmedCct } },
            { code: { in: [] } },
          ],
        });
      }
    }
  }

  if (search && search.trim()) {
    const q = search.trim();
    conditions.push({
      OR: [
        { code: { contains: q } },
        { name: { contains: q } },
        { cct: { contains: q } },
        { description: { contains: q } },
      ],
    });
  }

  const where = conditions.length === 1 ? conditions[0] : conditions.length > 1 ? { AND: conditions } : {};
  const queryOptions = {
    where,
    orderBy: [{ code: 'asc' }],
    take: normalizeArcaLimit(limit),
  };

  return prisma.arcaCategory.findMany(queryOptions);
}

export async function listMasterArcaPositions({ search = '', limit = MAX_ARCA_CATALOG_LIMIT, cctCode } = {}) {
  await ensureMasterArcaSeeded();
  const conditions = [];

  if (cctCode && cctCode.trim()) {
    const trimmedCct = cctCode.trim();
    if (trimmedCct.toUpperCase() !== 'FC') {
      const relations = await prisma.arcaCctCategoryPosition.findMany({
        where: { cctCode: trimmedCct },
        select: { positionCode: true },
        distinct: ['positionCode'],
      });
      const positionCodes = relations.map((r) => r.positionCode);
      if (positionCodes.length > 0) {
        conditions.push({ code: { in: positionCodes } });
      }
    }
  }

  if (search && search.trim()) {
    const q = search.trim();
    conditions.push({
      OR: [
        { code: { contains: q } },
        { name: { contains: q } },
        { groupName: { contains: q } },
        { description: { contains: q } },
      ],
    });
  }

  const where = conditions.length === 1 ? conditions[0] : conditions.length > 1 ? { AND: conditions } : {};
  return prisma.arcaPosition.findMany({
    where,
    orderBy: [{ groupCode: 'asc' }, { name: 'asc' }],
    take: normalizeArcaLimit(limit),
  });
}

export async function listMasterArcaServiceTypes() {
  await ensureMasterArcaSeeded();
  return prisma.arcaServiceType.findMany({
    orderBy: { code: 'asc' },
  });
}

export async function listMasterArcaContractModalities({ search = '', onlyActive = false } = {}) {
  await ensureMasterArcaSeeded();
  const conditions = [];

  if (onlyActive) {
    conditions.push({ isActive: true });
  }

  if (search && search.trim()) {
    const q = search.trim();
    conditions.push({
      OR: [
        { code: { contains: q } },
        { name: { contains: q } },
        { description: { contains: q } },
      ],
    });
  }

  const where = conditions.length === 1 ? conditions[0] : conditions.length > 1 ? { AND: conditions } : {};
  return prisma.arcaContractModality.findMany({
    where,
    orderBy: [{ isActive: 'desc' }, { code: 'asc' }],
  });
}

export async function assertMasterArcaCctExists(rawCctCode) {
  if (rawCctCode === undefined) return undefined;
  const trimmed = rawCctCode !== null ? String(rawCctCode).trim() : '';
  if (!trimmed || trimmed === 'NO_CCT' || trimmed === 'ALL') return null;

  await ensureMasterArcaSeeded();
  const found = await prisma.arcaCct.findUnique({
    where: { code: trimmed },
    select: { code: true },
  });
  if (!found) {
    const err = new Error(`El Convenio Colectivo "${trimmed}" no existe en el catálogo ARCA.`);
    err.status = 400;
    throw err;
  }
  return found.code;
}

export async function assertMasterArcaContractModalityExists(rawCode) {
  if (!rawCode || !String(rawCode).trim()) return null;
  await ensureMasterArcaSeeded();
  const trimmed = String(rawCode).trim();
  const modality = await prisma.arcaContractModality.findFirst({
    where: { code: trimmed },
    select: { code: true },
  });
  if (!modality) {
    const error = new Error('La modalidad de contratación seleccionada no existe');
    error.status = 400;
    throw error;
  }
  return modality.code;
}

export async function validateArcaCodesExist({
  cctCodes = [],
  categoryCodes = [],
  positionCodes = [],
  serviceTypeCodes = [],
} = {}) {
  await ensureMasterArcaSeeded();

  const uniq = (arr) =>
    Array.from(
      new Set(
        (arr || [])
          .filter((v) => v !== null && v !== undefined && String(v).trim() !== '')
          .map((v) => String(v).trim())
      )
    );

  const uCcts = uniq(cctCodes);
  const uCats = uniq(categoryCodes);
  const uPos = uniq(positionCodes);
  const uServ = uniq(serviceTypeCodes);

  const [ccts, categories, arcaPositions, serviceTypes] = await Promise.all([
    uCcts.length > 0
      ? prisma.arcaCct.findMany({ where: { code: { in: uCcts } }, select: { code: true } })
      : Promise.resolve([]),
    uCats.length > 0
      ? prisma.arcaCategory.findMany({ where: { code: { in: uCats } }, select: { code: true } })
      : Promise.resolve([]),
    uPos.length > 0
      ? prisma.arcaPosition.findMany({ where: { code: { in: uPos } }, select: { code: true } })
      : Promise.resolve([]),
    uServ.length > 0
      ? prisma.arcaServiceType.findMany({ where: { code: { in: uServ } }, select: { code: true } })
      : Promise.resolve([]),
  ]);

  return {
    validCctCodes: new Set(ccts.map((c) => c.code.toLowerCase())),
    validCategoryCodes: new Set(categories.map((c) => c.code.toLowerCase())),
    validArcaPosCodes: new Set(arcaPositions.map((p) => p.code.toLowerCase())),
    validServiceTypeCodes: new Set(serviceTypes.map((s) => s.code.toLowerCase())),
    cctOriginalMap: new Map(ccts.map((c) => [c.code.toLowerCase(), c.code])),
    categoryOriginalMap: new Map(categories.map((c) => [c.code.toLowerCase(), c.code])),
    posOriginalMap: new Map(arcaPositions.map((p) => [p.code.toLowerCase(), p.code])),
    servOriginalMap: new Map(serviceTypes.map((s) => [s.code.toLowerCase(), s.code])),
  };
}

export async function getMasterArcaValidationSets() {
  await ensureMasterArcaSeeded();
  const [ccts, categories, arcaPositions, serviceTypes] = await Promise.all([
    prisma.arcaCct.findMany({ select: { code: true } }),
    prisma.arcaCategory.findMany({ select: { code: true } }),
    prisma.arcaPosition.findMany({ select: { code: true } }),
    prisma.arcaServiceType.findMany({ select: { code: true } }),
  ]);

  return {
    validCctCodes: new Set(ccts.map((c) => c.code.toLowerCase())),
    validCategoryCodes: new Set(categories.map((c) => c.code.toLowerCase())),
    validArcaPosCodes: new Set(arcaPositions.map((p) => p.code.toLowerCase())),
    validServiceTypeCodes: new Set(serviceTypes.map((s) => s.code.toLowerCase())),
    cctOriginalMap: new Map(ccts.map((c) => [c.code.toLowerCase(), c.code])),
    categoryOriginalMap: new Map(categories.map((c) => [c.code.toLowerCase(), c.code])),
    posOriginalMap: new Map(arcaPositions.map((p) => [p.code.toLowerCase(), p.code])),
    servOriginalMap: new Map(serviceTypes.map((s) => [s.code.toLowerCase(), s.code])),
  };
}

