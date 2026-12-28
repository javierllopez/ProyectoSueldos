/**
 * Utilidad de migraciones idempotentes y lock cooperativo por base de datos tenant (`ALT-05`).
 * Evita race conditions DDL y MDL locks repetidos en cold-starts concurrentes de Cloud Run.
 */

export async function ensureTenantMigrationsTable(tenantClient) {
  await tenantClient.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS \`tenant_schema_migrations\` (
      \`version\` VARCHAR(64) NOT NULL,
      \`applied_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      PRIMARY KEY (\`version\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);
}

export async function withTenantMigrationLock(tenantClient, fn, timeoutSec = 15) {
  let lockAcquired = false;
  try {
    const rows = await tenantClient.$queryRawUnsafe(
      `SELECT GET_LOCK(CONCAT('schema_mig_', LEFT(DATABASE(), 48)), ${Number(timeoutSec) || 15}) AS acquired`
    );
    lockAcquired = Number(rows?.[0]?.acquired || 0) === 1;
    if (!lockAcquired) {
      throw new Error('No se pudo adquirir lock de migración de esquema tenant (timeout)');
    }
    return await fn();
  } finally {
    if (lockAcquired) {
      await tenantClient
        .$queryRawUnsafe(`SELECT RELEASE_LOCK(CONCAT('schema_mig_', LEFT(DATABASE(), 48)))`)
        .catch(() => {});
    }
  }
}

export async function runOnceMigration(tenantClient, version, fn) {
  await ensureTenantMigrationsTable(tenantClient);
  const existing = await tenantClient.$queryRawUnsafe(
    `SELECT \`version\` FROM \`tenant_schema_migrations\` WHERE \`version\` = ? LIMIT 1`,
    version
  );
  if (Array.isArray(existing) && existing.length > 0) {
    return { skipped: true, version };
  }
  await fn();
  await tenantClient.$executeRawUnsafe(
    `INSERT IGNORE INTO \`tenant_schema_migrations\` (\`version\`) VALUES (?)`,
    version
  );
  return { skipped: false, version };
}

export async function getColumnMeta(tenantClient, tableName, columnName) {
  const rows = await tenantClient.$queryRawUnsafe(
    `SELECT DATA_TYPE AS dataType,
            COLUMN_TYPE AS columnType,
            CHARACTER_MAXIMUM_LENGTH AS charMaxLen,
            NUMERIC_PRECISION AS numPrecision,
            NUMERIC_SCALE AS numScale,
            IS_NULLABLE AS isNullable,
            COLUMN_DEFAULT AS columnDefault
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?
     LIMIT 1`,
    tableName,
    columnName
  );
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}
