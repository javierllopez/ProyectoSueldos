import crypto from 'crypto';
import { ensureTenantPersonnelSchema } from '../../services/tenantProvisioner.service.js';
import { recordBulkWorkShiftCareerEvents } from '../employees/services/employeeCareerHistory.service.js';

/**
 * Lista las jornadas de trabajo registradas en la empresa con soporte de búsqueda y conteo de empleados asignados.
 */
export async function listWorkShifts(tenantPrisma, query = {}) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const { page = 1, limit = 50, search = '', cycleType = 'ALL', isActive } = query;
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(Math.max(1, Number(limit) || 50), 200);
  const skip = (safePage - 1) * safeLimit;

  const where = {
    deletedAt: null,
  };

  if (search && search.trim() !== '') {
    const s = search.trim();
    where.OR = [
      { name: { contains: s } },
      { code: { contains: s } },
      { description: { contains: s } },
    ];
  }

  if (cycleType && cycleType !== 'ALL') {
    where.cycleType = cycleType;
  }

  if (isActive !== undefined && isActive !== 'ALL') {
    where.isActive = String(isActive) === 'true' || isActive === true;
  }

  const [shifts, total] = await Promise.all([
    tenantPrisma.workShift.findMany({
      where,
      skip,
      take: safeLimit,
      orderBy: [{ name: 'asc' }],
      include: {
        _count: {
          select: {
            employees: {
              where: { deletedAt: null },
            },
          },
        },
      },
    }),
    tenantPrisma.workShift.count({ where }),
  ]);

  const formattedShifts = shifts.map((s) => ({
    ...s,
    dailyHours: Number(s.dailyHours || 0),
    weeklyHours: Number(s.weeklyHours || 0),
    monthlyHours: Number(s.monthlyHours || 0),
    monthlyDays: Number(s.monthlyDays || 0),
    percentage: Number(s.percentage !== undefined && s.percentage !== null ? s.percentage : 100.00),
    employeeCount: s._count?.employees || 0,
    assignedEmployeesCount: s._count?.employees || 0,
  }));

  return {
    data: formattedShifts,
    meta: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
}

/**
 * Obtiene el detalle completo de una jornada de trabajo con su diagrama de horarios.
 */
export async function getWorkShiftById(tenantPrisma, id) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const shift = await tenantPrisma.workShift.findFirst({
    where: { id, deletedAt: null },
    include: {
      details: {
        orderBy: [
          { dayOfWeek: 'asc' },
          { cycleDayNumber: 'asc' },
        ],
      },
      _count: {
        select: {
          employees: {
            where: { deletedAt: null },
          },
        },
      },
    },
  });

  if (!shift) {
    const err = new Error('Jornada de trabajo no encontrada');
    err.status = 404;
    throw err;
  }

  return {
    ...shift,
    dailyHours: Number(shift.dailyHours || 0),
    weeklyHours: Number(shift.weeklyHours || 0),
    monthlyHours: Number(shift.monthlyHours || 0),
    monthlyDays: Number(shift.monthlyDays || 0),
    percentage: Number(shift.percentage !== undefined && shift.percentage !== null ? shift.percentage : 100.00),
    employeeCount: shift._count?.employees || 0,
    assignedEmployeesCount: shift._count?.employees || 0,
    details: (shift.details || []).map((d) => ({
      ...d,
      netHours: Number(d.netHours || 0),
    })),
  };
}

/**
 * Crea una nueva jornada de trabajo junto con su diagrama de horarios en una transacción atómica.
 */
export async function createWorkShift(tenantPrisma, data) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const { details = [], ...headerData } = data;

  const newShift = await tenantPrisma.$transaction(async (tx) => {
    const shift = await tx.workShift.create({
      data: {
        name: headerData.name.trim(),
        code: headerData.code ? headerData.code.trim() : null,
        description: headerData.description ? headerData.description.trim() : null,
        cycleType: headerData.cycleType || 'SEMANAL',
        dailyHours: Number(headerData.dailyHours || 8.00),
        weeklyHours: Number(headerData.weeklyHours || 48.00),
        monthlyHours: Number(headerData.monthlyHours || 200.00),
        monthlyDays: Number(headerData.monthlyDays || 30.00),
        percentage: Number(headerData.percentage !== undefined && headerData.percentage !== null ? headerData.percentage : 100.00),
        isActive: headerData.isActive !== false,
      },
    });

    if (Array.isArray(details) && details.length > 0) {
      const detailsData = details.map((d) => ({
        id: crypto.randomUUID(),
        workShiftId: shift.id,
        dayOfWeek: d.dayOfWeek !== undefined && d.dayOfWeek !== null ? Number(d.dayOfWeek) : null,
        cycleDayNumber: d.cycleDayNumber !== undefined && d.cycleDayNumber !== null ? Number(d.cycleDayNumber) : null,
        dayName: d.dayName ? String(d.dayName).trim() : null,
        isWorkDay: d.isWorkDay !== false,
        startTime: d.startTime ? String(d.startTime).trim() : null,
        endTime: d.endTime ? String(d.endTime).trim() : null,
        crossesMidnight: d.crossesMidnight === true,
        breakMinutes: Number(d.breakMinutes || 0),
        netHours: Number(d.netHours || 0),
        notes: d.notes ? String(d.notes).trim() : null,
      }));

      await tx.workShiftDetail.createMany({
        data: detailsData,
      });
    }

    return shift;
  });

  return getWorkShiftById(tenantPrisma, newShift.id);
}

/**
 * Actualiza una jornada de trabajo y su diagrama de horarios de forma atómica.
 */
export async function updateWorkShift(tenantPrisma, id, data, actor = null) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const existing = await tenantPrisma.workShift.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    const err = new Error('Jornada de trabajo no encontrada');
    err.status = 404;
    throw err;
  }

  const { details, ...headerData } = data;

  await tenantPrisma.$transaction(async (tx) => {
    const updatePayload = {};
    if (headerData.name !== undefined) updatePayload.name = headerData.name.trim();
    if (headerData.code !== undefined) updatePayload.code = headerData.code ? headerData.code.trim() : null;
    if (headerData.description !== undefined) updatePayload.description = headerData.description ? headerData.description.trim() : null;
    if (headerData.cycleType !== undefined) updatePayload.cycleType = headerData.cycleType;
    if (headerData.dailyHours !== undefined) updatePayload.dailyHours = Number(headerData.dailyHours);
    if (headerData.weeklyHours !== undefined) updatePayload.weeklyHours = Number(headerData.weeklyHours);
    if (headerData.monthlyHours !== undefined) updatePayload.monthlyHours = Number(headerData.monthlyHours);
    if (headerData.monthlyDays !== undefined) updatePayload.monthlyDays = Number(headerData.monthlyDays);
    if (headerData.percentage !== undefined) updatePayload.percentage = Number(headerData.percentage);
    if (headerData.isActive !== undefined) updatePayload.isActive = Boolean(headerData.isActive);

    let updatedShift = existing;
    if (Object.keys(updatePayload).length > 0) {
      updatedShift = await tx.workShift.update({
        where: { id },
        data: updatePayload,
      });
    }

    // Si se enviaron detalles, reemplazar los anteriores con la nueva definición
    if (Array.isArray(details)) {
      await tx.workShiftDetail.deleteMany({
        where: { workShiftId: id },
      });

      if (details.length > 0) {
        const detailsData = details.map((d) => ({
          id: crypto.randomUUID(),
          workShiftId: id,
          dayOfWeek: d.dayOfWeek !== undefined && d.dayOfWeek !== null ? Number(d.dayOfWeek) : null,
          cycleDayNumber: d.cycleDayNumber !== undefined && d.cycleDayNumber !== null ? Number(d.cycleDayNumber) : null,
          dayName: d.dayName ? String(d.dayName).trim() : null,
          isWorkDay: d.isWorkDay !== false,
          startTime: d.startTime ? String(d.startTime).trim() : null,
          endTime: d.endTime ? String(d.endTime).trim() : null,
          crossesMidnight: d.crossesMidnight === true,
          breakMinutes: Number(d.breakMinutes || 0),
          netHours: Number(d.netHours || 0),
          notes: d.notes ? String(d.notes).trim() : null,
        }));

        await tx.workShiftDetail.createMany({
          data: detailsData,
        });
      }
    }

    const hoursChanged =
      Math.abs(Number(existing.weeklyHours || 48) - Number(updatedShift.weeklyHours || 48)) > 0.01 ||
      Math.abs(Number(existing.monthlyHours || 200) - Number(updatedShift.monthlyHours || 200)) > 0.01 ||
      Math.abs(Number(existing.percentage || 100) - Number(updatedShift.percentage || 100)) > 0.01;

    const shiftContractChanged =
      hoursChanged ||
      (existing.name || '') !== (updatedShift.name || '') ||
      Math.abs(Number(existing.dailyHours || 0) - Number(updatedShift.dailyHours || 0)) > 0.01 ||
      (existing.cycleType || '') !== (updatedShift.cycleType || '');

    if (shiftContractChanged) {
      const affectedEmployees = await tx.employee.findMany({
        where: { workShiftId: id, deletedAt: null, status: { not: 'INACTIVE' } },
        include: {
          department: { select: { id: true, name: true } },
          jobPosition: { select: { id: true, name: true, cctCode: true, categoryCode: true } },
          salaryScale: { select: { id: true, name: true } },
        },
      });

      if (affectedEmployees.length > 0) {
        if (hoursChanged) {
          const wHours = Number(updatedShift.weeklyHours || 48);
          const mHours = Number(updatedShift.monthlyHours || 200);
          const pct = Number(updatedShift.percentage ?? Math.min(100, Math.round((wHours / 48) * 10000) / 100));
          await tx.employee.updateMany({
            where: { id: { in: affectedEmployees.map((e) => e.id) } },
            data: {
              weeklyWorkingHours: wHours,
              monthlyWorkingHours: mHours,
              isPartTime: wHours < 48,
              partTimePercentage: pct,
            },
          });
        }

        await recordBulkWorkShiftCareerEvents(tx, {
          employeesBefore: affectedEmployees,
          prevShift: existing,
          nextShift: updatedShift,
          actor,
        });
      }
    }
  });

  return getWorkShiftById(tenantPrisma, id);
}

/**
 * Elimina lógicamente una jornada de trabajo con verificación de integridad referencial.
 * Si tiene empleados activos asignados, bloquea la acción para preservar consistencia.
 */
export async function deleteWorkShift(tenantPrisma, id) {
  await ensureTenantPersonnelSchema(tenantPrisma);

  const existing = await tenantPrisma.workShift.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    const err = new Error('Jornada de trabajo no encontrada');
    err.status = 404;
    throw err;
  }

  // Verificar si hay empleados activos o con licencia asociados a esta jornada (MED-10)
  const activeAssignedEmployees = await tenantPrisma.employee.count({
    where: {
      workShiftId: id,
      deletedAt: null,
      status: { not: 'INACTIVE' },
    },
  });

  if (activeAssignedEmployees > 0) {
    const err = new Error(
      `No es posible eliminar la jornada "${existing.name}" porque se encuentra asignada a ${activeAssignedEmployees} colaborador(es) activo(s) o con licencia. Por favor, reasigne a los colaboradores a otra jornada antes de eliminarla.`
    );
    err.status = 400;
    throw err;
  }

  await tenantPrisma.workShift.update({
    where: { id },
    data: {
      deletedAt: new Date(),
      isActive: false,
    },
  });

  return { message: `Jornada "${existing.name}" eliminada correctamente` };
}
