/**
 * Cargador compartido y acotado de contexto histórico de recibos para liquidación, simulación y liquidación final.
 * Limita la consulta a la ventana móvil de 12 meses para evitar descargas masivas O(años × empleados) en RAM.
 */

export async function loadBoundedHistoricalSlips(tenantPrisma, { employeeIds = [], year, month, excludePeriodId = null } = {}) {
  const y = Number(year);
  const m = Number(month);
  if (!Number.isFinite(y) || !Number.isFinite(m)) return [];

  // Ventana móvil de 12 meses hacia atrás desde el mes liquidado (inclusive meses anteriores del período actual)
  const startDate = new Date(Date.UTC(y, m - 13, 1));
  const minYear = startDate.getUTCFullYear();
  const minMonth = startDate.getUTCMonth() + 1;

  const where = {
    deletedAt: null,
    ...(Array.isArray(employeeIds) && employeeIds.length > 0 ? { employeeId: { in: employeeIds } } : {}),
    ...(excludePeriodId ? { payrollPeriodId: { not: excludePeriodId } } : {}),
    payrollPeriod: {
      AND: [
        { OR: [{ year: { gt: minYear } }, { year: minYear, month: { gte: minMonth } }] },
        { OR: [{ year: { lt: y } }, { year: y, month: { lte: m } }] },
      ],
    },
  };

  return tenantPrisma.paySlip.findMany({
    where,
    select: {
      id: true,
      employeeId: true,
      payrollPeriodId: true,
      remunerativeSalary: true,
      nonRemunerative: true,
      totalDeductions: true,
      grossSalary: true,
      workedDays: true,
      payrollPeriod: {
        select: {
          id: true,
          year: true,
          month: true,
          periodType: true,
          status: true,
          settlementNumber: true,
        },
      },
      items: {
        select: {
          conceptCode: true,
          conceptName: true,
          type: true,
          units: true,
          amount: true,
          arcaConceptCode: true,
        },
      },
    },
    orderBy: [
      { payrollPeriod: { year: 'desc' } },
      { payrollPeriod: { month: 'desc' } },
      { payrollPeriod: { settlementNumber: 'desc' } },
    ],
  });
}
