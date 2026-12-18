import crypto from 'crypto';

/**
 * Sincronización masiva en lote de conceptos de afiliación sindical o mutual dentro de una transacción.
 * Reemplaza los bucles N+1 de asignación/eliminación individual garantizando atomicidad e Opción B
 * (elimina asignación física solo si no existe recibo cerrado; si existe recibo cerrado, la desactiva).
 */
export async function batchSyncEmployeeAffiliationConcepts(
  tx,
  {
    employeeIds = [],
    entityName = 'Afiliación',
    addConceptIds = [],
    removeConceptIds = [],
  }
) {
  const empIds = Array.from(new Set((employeeIds || []).filter(Boolean)));
  const toAdd = Array.from(new Set((addConceptIds || []).filter(Boolean)));
  const toRemove = Array.from(new Set((removeConceptIds || []).filter((cid) => cid && !toAdd.includes(cid))));

  if (empIds.length === 0 || (toAdd.length === 0 && toRemove.length === 0)) {
    return { added: 0, reactivated: 0, removed: 0, deactivated: 0 };
  }

  let added = 0;
  let reactivated = 0;
  let removed = 0;
  let deactivated = 0;

  if (toAdd.length > 0) {
    const existingRows = await tx.employeeConcept.findMany({
      where: {
        employeeId: { in: empIds },
        conceptId: { in: toAdd },
      },
      select: { id: true, employeeId: true, conceptId: true, isActive: true },
    });

    const existingMap = new Map();
    const inactiveIds = [];
    for (const row of existingRows) {
      existingMap.set(`${row.employeeId}::${row.conceptId}`, row);
      if (!row.isActive) {
        inactiveIds.push(row.id);
      }
    }

    if (inactiveIds.length > 0) {
      for (let i = 0; i < inactiveIds.length; i += 500) {
        await tx.employeeConcept.updateMany({
          where: { id: { in: inactiveIds.slice(i, i + 500) } },
          data: { isActive: true },
        });
      }
      reactivated = inactiveIds.length;
    }

    const createRows = [];
    for (const employeeId of empIds) {
      for (const conceptId of toAdd) {
        if (!existingMap.has(`${employeeId}::${conceptId}`)) {
          createRows.push({
            id: crypto.randomUUID(),
            employeeId,
            conceptId,
            amount: null,
            units: null,
            notes: `Afiliación a ${entityName}`,
            isActive: true,
          });
        }
      }
    }

    if (createRows.length > 0) {
      for (let i = 0; i < createRows.length; i += 500) {
        await tx.employeeConcept.createMany({
          data: createRows.slice(i, i + 500),
          skipDuplicates: true,
        });
      }
      added = createRows.length;
    }
  }

  if (toRemove.length > 0) {
    const closedItems = await tx.paySlipItem.findMany({
      where: {
        conceptId: { in: toRemove },
        paySlip: {
          employeeId: { in: empIds },
          deletedAt: null,
          status: { in: ['ISSUED', 'SIGNED', 'CLOSED'] },
          payrollPeriod: { status: 'CLOSED' },
        },
      },
      select: {
        conceptId: true,
        paySlip: {
          select: { employeeId: true },
        },
      },
    });

    const lockedPairs = new Set();
    for (const it of closedItems || []) {
      const eId = it.paySlip?.employeeId;
      if (eId && it.conceptId) {
        lockedPairs.add(`${eId}::${it.conceptId}`);
      }
    }

    for (const conceptId of toRemove) {
      const empsToDeactivate = [];
      const empsToDelete = [];
      for (const empId of empIds) {
        if (lockedPairs.has(`${empId}::${conceptId}`)) {
          empsToDeactivate.push(empId);
        } else {
          empsToDelete.push(empId);
        }
      }

      for (let i = 0; i < empsToDeactivate.length; i += 500) {
        const res = await tx.employeeConcept.updateMany({
          where: {
            employeeId: { in: empsToDeactivate.slice(i, i + 500) },
            conceptId,
          },
          data: { isActive: false },
        });
        deactivated += res?.count || 0;
      }

      for (let i = 0; i < empsToDelete.length; i += 500) {
        const res = await tx.employeeConcept.deleteMany({
          where: {
            employeeId: { in: empsToDelete.slice(i, i + 500) },
            conceptId,
          },
        });
        removed += res?.count || 0;
      }
    }
  }

  return { added, reactivated, removed, deactivated };
}
