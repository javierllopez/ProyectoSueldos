import * as organizationService from './organization.service.js';
import * as workShiftService from './workShift.service.js';

// --- SECTORES ---

export async function listDepartments(req, res) {
  const departments = await organizationService.listDepartments(req.tenantPrisma);
  return res.status(200).json({ data: departments });
}

export async function getDepartmentById(req, res) {
  const department = await organizationService.getDepartmentById(req.tenantPrisma, req.params.id);
  return res.status(200).json({ data: department });
}

export async function createDepartment(req, res) {
  const department = await organizationService.createDepartment(req.tenantPrisma, req.body);
  return res.status(201).json({
    data: department,
    message: 'Sector creado exitosamente',
  });
}

export async function importDepartments(req, res) {
  const result = await organizationService.importDepartments(req.tenantPrisma, req.body.departments);
  return res.status(200).json({
    data: result,
    message: result.createdCount > 0
      ? `Se importaron ${result.createdCount} sector(es) exitosamente`
      : 'No se agregaron nuevos sectores',
  });
}

export async function updateDepartment(req, res) {
  const department = await organizationService.updateDepartment(req.tenantPrisma, req.params.id, req.body);
  return res.status(200).json({
    data: department,
    message: 'Sector actualizado exitosamente',
  });
}

export async function deleteDepartment(req, res) {
  await organizationService.deleteDepartment(req.tenantPrisma, req.params.id);
  return res.status(200).json({ message: 'Sector eliminado exitosamente' });
}

// --- PUESTOS DE TRABAJO ---

export async function listJobPositions(req, res) {
  const positions = await organizationService.listJobPositions(req.tenantPrisma);
  return res.status(200).json({ data: positions });
}

export async function getJobPositionById(req, res) {
  const position = await organizationService.getJobPositionById(req.tenantPrisma, req.params.id);
  return res.status(200).json({ data: position });
}

export async function createJobPosition(req, res) {
  const position = await organizationService.createJobPosition(req.tenantPrisma, req.body);
  return res.status(201).json({
    data: position,
    message: 'Puesto de trabajo creado exitosamente',
  });
}

export async function importJobPositions(req, res) {
  const result = await organizationService.importJobPositions(req.tenantPrisma, req.body.jobPositions);
  return res.status(200).json({
    data: result,
    message: result.createdCount > 0
      ? `Se importaron ${result.createdCount} puesto(s) exitosamente`
      : 'No se agregaron nuevos puestos',
  });
}

export async function updateJobPosition(req, res) {
  const actor = { userId: req.user?.id || null, email: req.user?.email || null };
  const position = await organizationService.updateJobPosition(req.tenantPrisma, req.params.id, req.body, actor);
  return res.status(200).json({
    data: position,
    message: 'Puesto de trabajo actualizado exitosamente',
  });
}

export async function deleteJobPosition(req, res) {
  await organizationService.deleteJobPosition(req.tenantPrisma, req.params.id);
  return res.status(200).json({ message: 'Puesto de trabajo eliminado exitosamente' });
}

// --- CATÁLOGOS ARCA ---

export async function listArcaCcts(req, res) {
  const { search, limit } = req.query;
  const ccts = await organizationService.listArcaCcts(req.tenantPrisma, { search, limit });
  return res.status(200).json({ data: ccts });
}

export async function listArcaCategories(req, res) {
  const { search, limit, cctCode } = req.query;
  const categories = await organizationService.listArcaCategories(req.tenantPrisma, { search, limit, cctCode });
  return res.status(200).json({ data: categories });
}

export async function listArcaPositions(req, res) {
  const { search, limit, cctCode } = req.query;
  const positions = await organizationService.listArcaPositions(req.tenantPrisma, { search, limit, cctCode });
  return res.status(200).json({ data: positions });
}

export async function listArcaServiceTypes(req, res) {
  const serviceTypes = await organizationService.listArcaServiceTypes(req.tenantPrisma);
  return res.status(200).json({ data: serviceTypes });
}

export async function listArcaContractModalities(req, res) {
  const { search, onlyActive } = req.query;
  const modalities = await organizationService.listArcaContractModalities(req.tenantPrisma, {
    search,
    onlyActive: onlyActive === 'true' || onlyActive === '1',
  });
  return res.status(200).json({ data: modalities });
}

export async function listArcaActivities(req, res) {
  const activities = await organizationService.listArcaActivities();
  return res.status(200).json({ data: activities });
}

// --- FORMAS DE PAGO (FUTURO MÓDULO DE PAGOS) ---

export async function listPaymentMethods(req, res) {
  const paymentMethods = await organizationService.listPaymentMethods(req.tenantPrisma);
  return res.status(200).json({ data: paymentMethods });
}

// --- JORNADAS DE TRABAJO ---

export async function listWorkShifts(req, res) {
  const result = await workShiftService.listWorkShifts(req.tenantPrisma, req.query);
  return res.status(200).json(result);
}

export async function getWorkShiftById(req, res) {
  const shift = await workShiftService.getWorkShiftById(req.tenantPrisma, req.params.id);
  return res.status(200).json({ data: shift });
}

export async function createWorkShift(req, res) {
  const shift = await workShiftService.createWorkShift(req.tenantPrisma, req.body);
  return res.status(201).json({
    data: shift,
    message: 'Jornada de trabajo creada exitosamente',
  });
}

export async function updateWorkShift(req, res) {
  const actor = { userId: req.user?.id || null, email: req.user?.email || null };
  const shift = await workShiftService.updateWorkShift(req.tenantPrisma, req.params.id, req.body, actor);
  return res.status(200).json({
    data: shift,
    message: 'Jornada de trabajo actualizada exitosamente',
  });
}

export async function deleteWorkShift(req, res) {
  const result = await workShiftService.deleteWorkShift(req.tenantPrisma, req.params.id);
  return res.status(200).json(result);
}


