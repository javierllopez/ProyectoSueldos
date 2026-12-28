import crypto from 'crypto';
import { ensureTenantPersonnelSchema, getArcaActivitiesData } from '../../services/tenantProvisioner.service.js';
import { recordBulkJobPositionCareerEvents } from '../employees/services/employeeCareerHistory.service.js';
import {
  hydrateJobPosition,
  hydrateJobPositions,
  validateArcaCodesExist,
  listMasterArcaCcts,
  listMasterArcaCategories,
  listMasterArcaPositions,
  listMasterArcaServiceTypes,
  listMasterArcaContractModalities,
} from '../../services/arcaCatalog.service.js';

// --- SECTORES (DEPARTMENTS) ---

export async function listDepartments(tenantPrisma) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const departments = await tenantPrisma.department.findMany({
    where: { deletedAt: null },
    include: {
      _count: {
        select: { employees: { where: { deletedAt: null } } },
      },
    },
    orderBy: { name: 'asc' },
  });

  return departments.map((d) => ({
    id: d.id,
    name: d.name,
    code: d.code,
    employeeCount: d._count.employees,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  }));
}

export async function getDepartmentById(tenantPrisma, id) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const department = await tenantPrisma.department.findFirst({
    where: { id, deletedAt: null },
    include: {
      _count: {
        select: { employees: { where: { deletedAt: null } } },
      },
    },
  });

  if (!department) {
    const error = new Error('Sector no encontrado');
    error.status = 404;
    throw error;
  }

  return {
    ...department,
    employeeCount: department._count.employees,
  };
}

export async function createDepartment(tenantPrisma, data) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  return tenantPrisma.department.create({
    data: {
      id: crypto.randomUUID(),
      name: data.name,
      code: data.code || null,
    },
  });
}

/**
 * Importa sectores masivamente desde un listado (ej. Excel).
 * Agrega sectores nuevos y omite los que ya existen en la base de datos o en el lote.
 */
export async function importDepartments(tenantPrisma, departments) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  if (!Array.isArray(departments) || departments.length === 0) {
    const error = new Error('No se enviaron sectores para importar');
    error.status = 400;
    throw error;
  }

  // 1. Obtener todos los sectores existentes activos
  const existingDepartments = await tenantPrisma.department.findMany({
    where: { deletedAt: null },
    select: { id: true, name: true, code: true },
  });

  const existingNamesSet = new Set(
    existingDepartments.map((d) => (d.name || '').trim().toLowerCase())
  );
  const existingCodesSet = new Set(
    existingDepartments
      .filter((d) => d.code && d.code.trim())
      .map((d) => d.code.trim().toLowerCase())
  );

  const toCreate = [];
  const skipped = [];
  const batchNamesSet = new Set();
  const batchCodesSet = new Set();

  for (const item of departments) {
    const name = (item.name || '').trim();
    const code = (item.code || '').trim() || null;

    if (!name || name.length < 2) {
      skipped.push({
        name: name || '(Sin descripción)',
        code: code || '-',
        reason: 'Nombre o descripción inválida (debe tener al menos 2 caracteres)',
      });
      continue;
    }

    const nameLower = name.toLowerCase();
    const codeLower = code ? code.toLowerCase() : null;

    // Verificar si ya existe en base de datos
    if (existingNamesSet.has(nameLower)) {
      skipped.push({
        name,
        code: code || '-',
        reason: 'Ya se encuentra registrado en el sistema con este nombre',
      });
      continue;
    }

    if (codeLower && existingCodesSet.has(codeLower)) {
      skipped.push({
        name,
        code,
        reason: `Ya se encuentra registrado en el sistema con el código "${code}"`,
      });
      continue;
    }

    // Verificar duplicados dentro del mismo lote del archivo
    if (batchNamesSet.has(nameLower)) {
      skipped.push({
        name,
        code: code || '-',
        reason: 'Repetido dentro del mismo archivo Excel',
      });
      continue;
    }

    if (codeLower && batchCodesSet.has(codeLower)) {
      skipped.push({
        name,
        code,
        reason: `Código "${code}" repetido dentro del mismo archivo Excel`,
      });
      continue;
    }

    batchNamesSet.add(nameLower);
    if (codeLower) batchCodesSet.add(codeLower);

    toCreate.push({
      id: crypto.randomUUID(),
      name,
      code,
    });
  }

  // 2. Insertar los nuevos sectores en una transacción
  if (toCreate.length > 0) {
    await tenantPrisma.$transaction(
      toCreate.map((d) =>
        tenantPrisma.department.create({
          data: {
            id: d.id,
            name: d.name,
            code: d.code,
          },
        })
      )
    );
  }

  return {
    totalProcessed: departments.length,
    createdCount: toCreate.length,
    skippedCount: skipped.length,
    created: toCreate,
    skipped,
  };
}

export async function updateDepartment(tenantPrisma, id, data) {
  await ensureTenantPersonnelSchema(tenantPrisma);
  await getDepartmentById(tenantPrisma, id);

  return tenantPrisma.department.update({
    where: { id },
    data: {
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.code !== undefined ? { code: data.code } : {}),
    },
  });
}

export async function deleteDepartment(tenantPrisma, id) {
  await ensureTenantPersonnelSchema(tenantPrisma);
  const dept = await getDepartmentById(tenantPrisma, id);
  if (dept.employeeCount > 0) {
    const error = new Error(`No es posible eliminar el sector "${dept.name}" porque tiene ${dept.employeeCount} empleado(s) asignado(s). Por favor reasigna los empleados antes de darlo de baja.`);
    error.status = 400;
    throw error;
  }

  return tenantPrisma.department.update({
    where: { id },
    data: { deletedAt: new Date() },
  });
}

// --- PUESTOS DE TRABAJO (JOB POSITIONS) ---

const JOB_POSITION_INCLUDE = {
  _count: {
    select: { employees: { where: { deletedAt: null } } },
  },
  categories: {
    orderBy: { createdAt: 'asc' },
  },
  salaryScales: {
    where: { salaryScale: { deletedAt: null } },
    include: {
      salaryScale: {
        select: {
          id: true,
          name: true,
          code: true,
          cctCode: true,
          amount: true,
          isInternOnly: true,
          isDirectorOnly: true,
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  },
  requiredDocuments: {
    where: { documentType: { deletedAt: null } },
    include: {
      documentType: {
        select: {
          id: true,
          code: true,
          name: true,
          isMandatory: true,
          appliesToAllPositions: true,
          requiresIssueDate: true,
          hasExpiration: true,
          requiresDigitalCopy: true,
          isSensitiveHealthData: true,
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  },
};

function dedupeStrings(arr) {
  const out = [];
  const seen = new Set();
  for (const item of arr || []) {
    if (item === null || item === undefined) continue;
    const val = String(item).trim();
    if (!val || seen.has(val)) continue;
    seen.add(val);
    out.push(val);
  }
  return out;
}

function resolveCategoryCodesPayload(data) {
  if (data.categoryCodes !== undefined) {
    return dedupeStrings(data.categoryCodes);
  }
  if (data.categoryCode !== undefined) {
    return data.categoryCode && String(data.categoryCode).trim()
      ? [String(data.categoryCode).trim()]
      : [];
  }
  return undefined;
}

function resolveSalaryScaleIdsPayload(data) {
  if (data.salaryScaleIds !== undefined) {
    return dedupeStrings(data.salaryScaleIds);
  }
  return undefined;
}

async function validateJobPositionAssignments(tenantPrisma, { categoryCodes, salaryScaleIds }) {
  let canonicalCategories = categoryCodes;
  if (Array.isArray(categoryCodes) && categoryCodes.length > 0) {
    const { validCategoryCodes, categoryOriginalMap } = await validateArcaCodesExist({ categoryCodes });
    const invalidCats = [];
    canonicalCategories = [];
    for (const code of categoryCodes) {
      const lower = code.toLowerCase();
      if (!validCategoryCodes.has(lower)) {
        invalidCats.push(code);
      } else {
        canonicalCategories.push(categoryOriginalMap.get(lower));
      }
    }
    if (invalidCats.length > 0) {
      const err = new Error(`Las siguientes categorías profesionales no existen en el catálogo oficial ARCA: ${invalidCats.join(', ')}`);
      err.status = 400;
      throw err;
    }
    canonicalCategories = dedupeStrings(canonicalCategories);
  }

  let validScaleIds = salaryScaleIds;
  if (Array.isArray(salaryScaleIds) && salaryScaleIds.length > 0) {
    const foundScales = await tenantPrisma.salaryScale.findMany({
      where: { id: { in: salaryScaleIds }, deletedAt: null },
      select: { id: true },
    });
    const foundSet = new Set(foundScales.map((s) => s.id));
    const missing = salaryScaleIds.filter((id) => !foundSet.has(id));
    if (missing.length > 0) {
      const err = new Error('Una o más nóminas seleccionadas no existen o fueron dadas de baja en la empresa');
      err.status = 400;
      throw err;
    }
    validScaleIds = dedupeStrings(salaryScaleIds);
  }

  return {
    categoryCodes: canonicalCategories,
    salaryScaleIds: validScaleIds,
  };
}

function serializeJobPosition(p) {
  return {
    id: p.id,
    name: p.name,
    code: p.code,
    cctCode: p.cctCode,
    cct: p.cct ? { code: p.cct.code, name: p.cct.name, sector: p.cct.sector } : null,
    categoryCode: p.categoryCode,
    categoryCodes: p.categoryCodes || [],
    categories: p.categories || [],
    category: p.category ? { code: p.category.code, name: p.category.name, cct: p.category.cct } : null,
    salaryScaleIds: p.salaryScaleIds || [],
    salaryScales: p.salaryScales || [],
    requiredDocumentTypeIds: Array.isArray(p.requiredDocuments)
      ? p.requiredDocuments.map((rd) => rd.documentType?.id || rd.documentTypeId).filter(Boolean)
      : [],
    requiredDocuments: Array.isArray(p.requiredDocuments)
      ? p.requiredDocuments
          .filter((rd) => rd.documentType)
          .map((rd) => ({
            ...rd.documentType,
            isMandatoryOverride: rd.isMandatoryOverride,
          }))
      : [],
    positionCode: p.positionCode,
    arcaPosition: p.arcaPosition ? { code: p.arcaPosition.code, name: p.arcaPosition.name, groupName: p.arcaPosition.groupName } : null,
    serviceTypeCode: p.serviceTypeCode,
    serviceType: p.serviceType ? { code: p.serviceType.code, name: p.serviceType.name, regime: p.serviceType.regime } : null,
    activityCode: p.activityCode || '049',
    employeeCount: p._count?.employees || 0,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

export async function listJobPositions(tenantPrisma) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const rawPositions = await tenantPrisma.jobPosition.findMany({
    where: { deletedAt: null },
    include: JOB_POSITION_INCLUDE,
    orderBy: { name: 'asc' },
  });

  const positions = await hydrateJobPositions(rawPositions);
  return positions.map(serializeJobPosition);
}

export async function getJobPositionById(tenantPrisma, id) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const rawPosition = await tenantPrisma.jobPosition.findFirst({
    where: { id, deletedAt: null },
    include: JOB_POSITION_INCLUDE,
  });

  if (!rawPosition) {
    const error = new Error('Puesto de trabajo no encontrado');
    error.status = 404;
    throw error;
  }

  const position = await hydrateJobPosition(rawPosition);
  return serializeJobPosition(position);
}

export async function createJobPosition(tenantPrisma, data) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const rawCats = resolveCategoryCodesPayload(data) || [];
  const rawScales = resolveSalaryScaleIdsPayload(data) || [];
  const reqDocTypeIds = data.requiredDocumentTypeIds !== undefined ? dedupeStrings(data.requiredDocumentTypeIds) : undefined;
  const { categoryCodes, salaryScaleIds } = await validateJobPositionAssignments(tenantPrisma, {
    categoryCodes: rawCats,
    salaryScaleIds: rawScales,
  });

  if (Array.isArray(reqDocTypeIds) && reqDocTypeIds.length > 0) {
    const validDocs = await tenantPrisma.requiredDocumentType.findMany({
      where: { id: { in: reqDocTypeIds }, deletedAt: null },
      select: { id: true },
    });
    if (validDocs.length !== reqDocTypeIds.length) {
      const err = new Error('Uno o más tipos de documentación seleccionados no existen o fueron dados de baja.');
      err.status = 400;
      throw err;
    }
  }

  const created = await tenantPrisma.$transaction(async (tx) => {
    const jp = await tx.jobPosition.create({
      data: {
        id: crypto.randomUUID(),
        name: data.name,
        code: data.code || null,
        cctCode: data.cctCode || null,
        categoryCode: categoryCodes[0] || null,
        positionCode: data.positionCode || null,
        serviceTypeCode: data.serviceTypeCode || null,
        activityCode: data.activityCode || '049',
      },
    });

    if (categoryCodes.length > 0) {
      await tx.jobPositionCategory.createMany({
        data: categoryCodes.map((code) => ({
          id: crypto.randomUUID(),
          jobPositionId: jp.id,
          categoryCode: code,
        })),
        skipDuplicates: true,
      });
    }

    if (salaryScaleIds.length > 0) {
      await tx.jobPositionSalaryScale.createMany({
        data: salaryScaleIds.map((scaleId) => ({
          id: crypto.randomUUID(),
          jobPositionId: jp.id,
          salaryScaleId: scaleId,
        })),
        skipDuplicates: true,
      });
    }

    // Si el cliente no envía explícitamente la lista, precargar los tipos globales
    let docsToAssign = reqDocTypeIds;
    if (docsToAssign === undefined) {
      const globals = await tx.requiredDocumentType.findMany({
        where: { deletedAt: null, appliesToAllPositions: true },
        select: { id: true },
      });
      docsToAssign = globals.map((g) => g.id);
    }
    if (docsToAssign.length > 0) {
      await tx.jobPositionDocumentRequirement.createMany({
        data: docsToAssign.map((docTypeId) => ({
          id: crypto.randomUUID(),
          jobPositionId: jp.id,
          documentTypeId: docTypeId,
        })),
        skipDuplicates: true,
      });
    }

    return tx.jobPosition.findFirst({
      where: { id: jp.id },
      include: JOB_POSITION_INCLUDE,
    });
  });

  const hydrated = await hydrateJobPosition(created);
  return serializeJobPosition(hydrated);
}

/**
 * Importa puestos de trabajo masivamente desde un listado (ej. Excel).
 * Obligatorio: código y nombre del puesto.
 * Opcionales: cctCode, categoryCode, positionCode, serviceTypeCode.
 * Agrega puestos nuevos y omite los que ya existen en la base de datos o en el lote.
 */
export async function importJobPositions(tenantPrisma, jobPositions) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  if (!Array.isArray(jobPositions) || jobPositions.length === 0) {
    const error = new Error('No se enviaron puestos de trabajo para importar');
    error.status = 400;
    throw error;
  }

  // 1. Obtener todos los puestos existentes activos
  const existingPositions = await tenantPrisma.jobPosition.findMany({
    where: { deletedAt: null },
    select: { id: true, name: true, code: true },
  });

  const existingNamesSet = new Set(
    existingPositions.map((p) => (p.name || '').trim().toLowerCase())
  );
  const existingCodesSet = new Set(
    existingPositions
      .filter((p) => p.code && p.code.trim())
      .map((p) => p.code.trim().toLowerCase())
  );

  // 2. Pre-cargar exclusivamente los códigos ARCA candidatos en lote desde MASTER
  const candidateCcts = [];
  const candidateCats = [];
  const candidatePositions = [];
  const candidateServiceTypes = [];
  for (const item of jobPositions) {
    if (item.cctCode) candidateCcts.push(String(item.cctCode).trim());
    if (item.categoryCode) {
      for (const tok of String(item.categoryCode).split(/[,;]/)) {
        const cleanTok = tok.trim();
        if (cleanTok) candidateCats.push(cleanTok);
      }
    }
    if (item.positionCode) candidatePositions.push(String(item.positionCode).trim());
    if (item.serviceTypeCode) candidateServiceTypes.push(String(item.serviceTypeCode).trim());
  }

  const {
    validCctCodes,
    validCategoryCodes,
    validArcaPosCodes,
    validServiceTypeCodes,
    cctOriginalMap,
    categoryOriginalMap,
    posOriginalMap,
    servOriginalMap,
  } = await validateArcaCodesExist({
    cctCodes: candidateCcts,
    categoryCodes: candidateCats,
    positionCodes: candidatePositions,
    serviceTypeCodes: candidateServiceTypes,
  });

  const toCreate = [];
  const skipped = [];
  const batchNamesSet = new Set();
  const batchCodesSet = new Set();

  for (const item of jobPositions) {
    const code = String(item.code ?? '').trim();
    const name = String(item.name ?? '').trim();
    const rawCct = String(item.cctCode ?? '').trim() || null;
    const rawCat = String(item.categoryCode ?? '').trim() || null;
    const rawPos = String(item.positionCode ?? '').trim() || null;
    const rawServ = String(item.serviceTypeCode ?? '').trim() || null;

    // Validación: Código obligatorio
    if (!code) {
      skipped.push({
        code: '-',
        name: name || '(Sin denominación)',
        reason: 'El código del puesto es obligatorio',
      });
      continue;
    }

    // Validación: Nombre obligatorio (mínimo 2 caracteres)
    if (!name || name.length < 2) {
      skipped.push({
        code: code || '-',
        name: name || '(Sin denominación)',
        reason: 'El nombre del puesto es obligatorio y debe tener al menos 2 caracteres',
      });
      continue;
    }

    const nameLower = name.toLowerCase();
    const codeLower = code.toLowerCase();

    // Verificar si ya existe en base de datos por código
    if (existingCodesSet.has(codeLower)) {
      skipped.push({
        code,
        name,
        reason: `Ya se encuentra registrado en el sistema con el código "${code}"`,
      });
      continue;
    }

    // Verificar si ya existe en base de datos por nombre
    if (existingNamesSet.has(nameLower)) {
      skipped.push({
        code,
        name,
        reason: `Ya se encuentra registrado en el sistema con el nombre "${name}"`,
      });
      continue;
    }

    // Verificar duplicados dentro del mismo lote del archivo
    if (batchCodesSet.has(codeLower)) {
      skipped.push({
        code,
        name,
        reason: `Código "${code}" repetido dentro del mismo archivo Excel`,
      });
      continue;
    }

    if (batchNamesSet.has(nameLower)) {
      skipped.push({
        code,
        name,
        reason: `Nombre "${name}" repetido dentro del mismo archivo Excel`,
      });
      continue;
    }

    // Validar claves foráneas opcionales si vienen informadas
    let finalCct = null;
    if (rawCct) {
      if (!validCctCodes.has(rawCct.toLowerCase())) {
        skipped.push({
          code,
          name,
          reason: `El código de convenio CCT "${rawCct}" no existe en el catálogo oficial ARCA`,
        });
        continue;
      }
      finalCct = cctOriginalMap.get(rawCct.toLowerCase());
    }

    let finalCats = [];
    if (rawCat) {
      const catTokens = dedupeStrings(rawCat.split(/[,;]/));
      let invalidCat = null;
      for (const token of catTokens) {
        if (!validCategoryCodes.has(token.toLowerCase())) {
          invalidCat = token;
          break;
        }
        finalCats.push(categoryOriginalMap.get(token.toLowerCase()));
      }
      if (invalidCat) {
        skipped.push({
          code,
          name,
          reason: `El código de categoría "${invalidCat}" no existe en el catálogo oficial ARCA`,
        });
        continue;
      }
      finalCats = dedupeStrings(finalCats);
    }

    let finalPos = null;
    if (rawPos) {
      if (!validArcaPosCodes.has(rawPos.toLowerCase())) {
        skipped.push({
          code,
          name,
          reason: `El código de puesto ARCA "${rawPos}" no existe en el catálogo oficial`,
        });
        continue;
      }
      finalPos = posOriginalMap.get(rawPos.toLowerCase());
    }

    let finalServ = null;
    if (rawServ) {
      if (!validServiceTypeCodes.has(rawServ.toLowerCase())) {
        skipped.push({
          code,
          name,
          reason: `El código de tipo de servicio ARCA "${rawServ}" no existe en el catálogo oficial`,
        });
        continue;
      }
      finalServ = servOriginalMap.get(rawServ.toLowerCase());
    }

    batchCodesSet.add(codeLower);
    batchNamesSet.add(nameLower);

    toCreate.push({
      id: crypto.randomUUID(),
      code: code.toUpperCase(),
      name,
      cctCode: finalCct,
      categoryCode: finalCats[0] || null,
      categoryCodes: finalCats,
      positionCode: finalPos,
      serviceTypeCode: finalServ,
      activityCode: item.activityCode !== undefined && item.activityCode !== null && String(item.activityCode).trim()
        ? String(item.activityCode).trim()
        : '049',
    });
  }

  // 3. Insertar nuevos puestos, categorías y documentos globales obligatorios en lote (MED-10)
  if (toCreate.length > 0) {
    const globalDocTypes = tenantPrisma.requiredDocumentType?.findMany
      ? await tenantPrisma.requiredDocumentType.findMany({
          where: { deletedAt: null, appliesToAllPositions: true },
          select: { id: true },
        })
      : [];

    await tenantPrisma.$transaction(async (tx) => {
      await tx.jobPosition.createMany({
        data: toCreate.map((p) => ({
          id: p.id,
          code: p.code,
          name: p.name,
          cctCode: p.cctCode,
          categoryCode: p.categoryCode,
          positionCode: p.positionCode,
          serviceTypeCode: p.serviceTypeCode,
          activityCode: p.activityCode || '049',
        })),
      });

      const catRows = [];
      for (const p of toCreate) {
        for (const catCode of p.categoryCodes) {
          catRows.push({
            id: crypto.randomUUID(),
            jobPositionId: p.id,
            categoryCode: catCode,
          });
        }
      }
      if (catRows.length > 0) {
        await tx.jobPositionCategory.createMany({ data: catRows, skipDuplicates: true });
      }

      if (globalDocTypes.length > 0 && tx.jobPositionDocumentRequirement?.createMany) {
        const docReqRows = [];
        for (const p of toCreate) {
          for (const dt of globalDocTypes) {
            docReqRows.push({
              id: crypto.randomUUID(),
              jobPositionId: p.id,
              documentTypeId: dt.id,
            });
          }
        }
        await tx.jobPositionDocumentRequirement.createMany({ data: docReqRows, skipDuplicates: true });
      }
    });
  }

  return {
    totalProcessed: jobPositions.length,
    createdCount: toCreate.length,
    skippedCount: skipped.length,
    created: toCreate,
    skipped,
  };
}


export async function updateJobPosition(tenantPrisma, id, data, actor = null) {
  await ensureTenantPersonnelSchema(tenantPrisma);
  const existing = await getJobPositionById(tenantPrisma, id);

  const requestedCats = resolveCategoryCodesPayload(data);
  const requestedScales = resolveSalaryScaleIdsPayload(data);
  const validated = await validateJobPositionAssignments(tenantPrisma, {
    categoryCodes: requestedCats,
    salaryScaleIds: requestedScales,
  });

  // Decisión 2A: Bloquear desasignación de categorías o nóminas en uso por empleados activos o con licencia
  if (validated.categoryCodes !== undefined) {
    const nextCatSet = new Set(validated.categoryCodes);
    const removedCategories = (existing.categoryCodes || []).filter((c) => !nextCatSet.has(c));
    if (removedCategories.length > 0) {
      const empsUsingCats = await tenantPrisma.employee.findMany({
        where: {
          jobPositionId: id,
          deletedAt: null,
          status: { in: ['ACTIVE', 'ON_LEAVE'] },
          categoryCode: { in: removedCategories },
        },
        select: { fileNumber: true, lastName: true, firstName: true, categoryCode: true },
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      });
      if (empsUsingCats.length > 0) {
        const usedCodes = dedupeStrings(empsUsingCats.map((e) => e.categoryCode));
        const sample = empsUsingCats
          .slice(0, 5)
          .map((e) => `[${e.fileNumber}] ${e.lastName}, ${e.firstName} (Cat. ${e.categoryCode})`)
          .join('; ');
        const extra = empsUsingCats.length > 5 ? ` y ${empsUsingCats.length - 5} más` : '';
        const err = new Error(
          `No es posible quitar la(s) categoría(s) profesional(es) [${usedCodes.join(', ')}] porque está(n) asignada(s) a ${empsUsingCats.length} colaborador(es) activo(s): ${sample}${extra}. Reasigná primero su categoría en Personal.`
        );
        err.status = 400;
        throw err;
      }
    }
  }

  if (validated.salaryScaleIds !== undefined) {
    const nextScaleSet = new Set(validated.salaryScaleIds);
    const removedScaleIds = (existing.salaryScaleIds || []).filter((sId) => !nextScaleSet.has(sId));
    if (removedScaleIds.length > 0) {
      const empsUsingScales = await tenantPrisma.employee.findMany({
        where: {
          jobPositionId: id,
          deletedAt: null,
          status: { in: ['ACTIVE', 'ON_LEAVE'] },
          salaryScaleId: { in: removedScaleIds },
        },
        select: {
          fileNumber: true,
          lastName: true,
          firstName: true,
          salaryScale: { select: { name: true } },
        },
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      });
      if (empsUsingScales.length > 0) {
        const scaleNames = dedupeStrings(empsUsingScales.map((e) => e.salaryScale?.name || 'Nómina'));
        const sample = empsUsingScales
          .slice(0, 5)
          .map((e) => `[${e.fileNumber}] ${e.lastName}, ${e.firstName}`)
          .join('; ');
        const extra = empsUsingScales.length > 5 ? ` y ${empsUsingScales.length - 5} más` : '';
        const err = new Error(
          `No es posible quitar la(s) nómina(s) [${scaleNames.join(', ')}] porque está(n) asignada(s) a ${empsUsingScales.length} colaborador(es) activo(s): ${sample}${extra}. Reasigná primero su nómina en Personal.`
        );
        err.status = 400;
        throw err;
      }
    }
  }

  const nextPrimaryCatCode =
    validated.categoryCodes !== undefined
      ? (validated.categoryCodes[0] || null)
      : (existing.categoryCode || null);

  const updated = await tenantPrisma.$transaction(async (tx) => {
    const upd = await tx.jobPosition.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.code !== undefined ? { code: data.code } : {}),
        ...(data.cctCode !== undefined ? { cctCode: data.cctCode || null } : {}),
        ...(validated.categoryCodes !== undefined ? { categoryCode: nextPrimaryCatCode } : {}),
        ...(data.positionCode !== undefined ? { positionCode: data.positionCode || null } : {}),
        ...(data.serviceTypeCode !== undefined ? { serviceTypeCode: data.serviceTypeCode || null } : {}),
        ...(data.activityCode !== undefined ? { activityCode: data.activityCode || '049' } : {}),
      },
    });

    if (validated.categoryCodes !== undefined) {
      await tx.jobPositionCategory.deleteMany({ where: { jobPositionId: id } });
      if (validated.categoryCodes.length > 0) {
        await tx.jobPositionCategory.createMany({
          data: validated.categoryCodes.map((code) => ({
            id: crypto.randomUUID(),
            jobPositionId: id,
            categoryCode: code,
          })),
          skipDuplicates: true,
        });
      }
    }

    if (validated.salaryScaleIds !== undefined) {
      await tx.jobPositionSalaryScale.deleteMany({ where: { jobPositionId: id } });
      if (validated.salaryScaleIds.length > 0) {
        await tx.jobPositionSalaryScale.createMany({
          data: validated.salaryScaleIds.map((scaleId) => ({
            id: crypto.randomUUID(),
            jobPositionId: id,
            salaryScaleId: scaleId,
          })),
          skipDuplicates: true,
        });
      }
    }

    if (data.requiredDocumentTypeIds !== undefined) {
      const nextReqDocs = dedupeStrings(data.requiredDocumentTypeIds);
      if (nextReqDocs.length > 0) {
        const validDocs = await tx.requiredDocumentType.findMany({
          where: { id: { in: nextReqDocs }, deletedAt: null },
          select: { id: true },
        });
        if (validDocs.length !== nextReqDocs.length) {
          const err = new Error('Uno o más tipos de documentación seleccionados no existen o fueron dados de baja.');
          err.status = 400;
          throw err;
        }
      }
      await tx.jobPositionDocumentRequirement.deleteMany({ where: { jobPositionId: id } });
      if (nextReqDocs.length > 0) {
        await tx.jobPositionDocumentRequirement.createMany({
          data: nextReqDocs.map((docTypeId) => ({
            id: crypto.randomUUID(),
            jobPositionId: id,
            documentTypeId: docTypeId,
          })),
          skipDuplicates: true,
        });
      }
    }

    const jobChanged =
      (existing.name || '') !== (upd.name || '') ||
      (existing.cctCode || null) !== (upd.cctCode || null) ||
      (existing.categoryCode || null) !== (upd.categoryCode || null) ||
      (existing.positionCode || null) !== (upd.positionCode || null);

    if (jobChanged) {
      const affectedEmployees = await tx.employee.findMany({
        where: { jobPositionId: id, deletedAt: null, status: { not: 'INACTIVE' } },
        include: {
          department: { select: { id: true, name: true } },
          salaryScale: { select: { id: true, name: true } },
          workShift: { select: { id: true, name: true } },
        },
      });
      if (affectedEmployees.length > 0) {
        await recordBulkJobPositionCareerEvents(tx, {
          employeesBefore: affectedEmployees,
          prevJob: existing,
          nextJob: upd,
          actor,
        });
      }
    }

    return tx.jobPosition.findFirst({
      where: { id },
      include: JOB_POSITION_INCLUDE,
    });
  });

  const hydrated = await hydrateJobPosition(updated);
  return serializeJobPosition(hydrated);
}

export async function deleteJobPosition(tenantPrisma, id) {
  await ensureTenantPersonnelSchema(tenantPrisma);
  const pos = await getJobPositionById(tenantPrisma, id);
  if (pos.employeeCount > 0) {
    const error = new Error(`No es posible eliminar el puesto "${pos.name}" porque tiene ${pos.employeeCount} empleado(s) asignado(s). Por favor reasigna los empleados antes de darlo de baja.`);
    error.status = 400;
    throw error;
  }

  return tenantPrisma.jobPosition.update({
    where: { id },
    data: { deletedAt: new Date() },
  });
}

// --- CATÁLOGOS ARCA (SIMPLIFICACIÓN REGISTRAL DESDE MASTER DB) ---

export async function listArcaCcts(_tenantPrisma, opts = {}) {
  return listMasterArcaCcts(opts);
}

export async function listArcaCategories(_tenantPrisma, opts = {}) {
  return listMasterArcaCategories(opts);
}

export async function listArcaPositions(_tenantPrisma, opts = {}) {
  return listMasterArcaPositions(opts);
}

export async function listArcaServiceTypes(_tenantPrisma) {
  return listMasterArcaServiceTypes();
}

export async function listArcaContractModalities(_tenantPrisma, opts = {}) {
  return listMasterArcaContractModalities(opts);
}

export async function listArcaActivities() {
  return getArcaActivitiesData();
}

// --- FORMAS DE PAGO (TABLA DE PRUEBA / FUTURO MÓDULO DE PAGOS) ---

export async function listPaymentMethods(tenantPrisma) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  return tenantPrisma.paymentMethod.findMany({
    where: { deletedAt: null },
    orderBy: { name: 'asc' },
  });
}


