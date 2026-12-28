import crypto from 'crypto';
import {
  verifiedProfileClients,
  pendingProfileClients,
  verifiedPersonnelClients,
  pendingPersonnelClients,
  ensureSchemaWithMutex,
} from './schemaMutex.js';
import {
  DEFAULT_KINSHIPS,
  DEFAULT_PAYMENT_METHODS,
  getHealthInsurancesData,
} from './defaultCatalogs.js';
import { ensureTenantPayrollSchema } from './payroll.ensurer.js';

/**
 * Asegura de forma segura y no destructiva que la tabla company_profile de un tenant existente contenga todas las columnas.
 * @param {object} tenantClient - Cliente de Prisma del tenant.
 */
export async function ensureTenantProfileSchema(tenantClient, { force = false } = {}) {
  return ensureSchemaWithMutex(verifiedProfileClients, pendingProfileClients, tenantClient, force, async () => {
    const columnsToAdd = [
      { name: 'trade_name', def: 'VARCHAR(191) NULL' },
      { name: 'tax_condition', def: "VARCHAR(191) NULL DEFAULT 'RESPONSABLE_INSCRIPTO'" },
      { name: 'gross_income_number', def: 'VARCHAR(191) NULL' },
      { name: 'address', def: 'VARCHAR(191) NULL' },
      { name: 'city', def: 'VARCHAR(191) NULL' },
      { name: 'province', def: 'VARCHAR(191) NULL' },
      { name: 'postal_code', def: 'VARCHAR(191) NULL' },
      { name: 'phone', def: 'VARCHAR(191) NULL' },
      { name: 'email', def: 'VARCHAR(191) NULL' },
      { name: 'activity_start', def: 'DATETIME(3) NULL' },
      { name: 'activity_code', def: 'VARCHAR(10) NULL' },
      { name: 'activity_description', def: 'VARCHAR(500) NULL' },
      { name: 'art_name', def: 'VARCHAR(191) NULL' },
      { name: 'bank_name', def: 'VARCHAR(191) NULL' },
      { name: 'bank_cbu', def: 'VARCHAR(22) NULL' },
      { name: 'bank_account_number', def: 'VARCHAR(30) NULL' },
      { name: 'bank_branch_code', def: 'VARCHAR(15) NULL' },
      { name: 'bank_agreement_code', def: 'VARCHAR(30) NULL' },
    ];

    try {
      const existingCols = await tenantClient.$queryRawUnsafe(
        `SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'company_profile'`
      );
      const existingColSet = new Set(existingCols.map((c) => (c.COLUMN_NAME || c.column_name || '').toLowerCase()));

      for (const col of columnsToAdd) {
        if (!existingColSet.has(col.name.toLowerCase())) {
          await tenantClient.$executeRawUnsafe(
            `ALTER TABLE \`company_profile\` ADD COLUMN \`${col.name}\` ${col.def};`
          );
        }
      }
      return true;
    } catch (err) {
      console.warn('Aviso al verificar esquema de company_profile:', err.message);
      return false;
    }
  });
}

/**
 * Asegura que las tablas de Estructura, Afiliaciones y Personal existan con todas sus columnas en el tenant.
 * @param {object} tenantClient - Cliente de Prisma del tenant.
 */
export async function ensureTenantPersonnelSchema(tenantClient, { force = false } = {}) {
  return ensureSchemaWithMutex(verifiedPersonnelClients, pendingPersonnelClients, tenantClient, force, async () => {
    try {
    // 1. Crear tablas auxiliares si no existen
    await tenantClient.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`departments\` (
        \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
        \`name\` VARCHAR(191) NOT NULL,
        \`code\` VARCHAR(191) NULL,
        \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        \`deleted_at\` DATETIME(3) NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await tenantClient.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`job_positions\` (
        \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
        \`name\` VARCHAR(191) NOT NULL,
        \`code\` VARCHAR(191) NULL,
        \`cct_code\` VARCHAR(50) NULL,
        \`category_code\` VARCHAR(50) NULL,
        \`position_code\` VARCHAR(50) NULL,
        \`service_type_code\` VARCHAR(50) NULL,
        \`activity_code\` VARCHAR(10) NULL DEFAULT '049',
        \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        \`deleted_at\` DATETIME(3) NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Comprobar columnas clave en job_positions para migraciones no destructivas
    const jobPositionCols = [
      { name: 'cct_code', def: 'VARCHAR(50) NULL' },
      { name: 'category_code', def: 'VARCHAR(50) NULL' },
      { name: 'position_code', def: 'VARCHAR(50) NULL' },
      { name: 'service_type_code', def: 'VARCHAR(50) NULL' },
      { name: 'activity_code', def: "VARCHAR(10) NULL DEFAULT '049'" },
    ];
    const existingJobCols = await tenantClient.$queryRawUnsafe(
      `SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'job_positions'`
    );
    const existingJobColSet = new Set(existingJobCols.map((c) => (c.COLUMN_NAME || c.column_name || '').toLowerCase()));
    for (const col of jobPositionCols) {
      if (!existingJobColSet.has(col.name.toLowerCase())) {
        await tenantClient.$executeRawUnsafe(
          `ALTER TABLE \`job_positions\` ADD COLUMN \`${col.name}\` ${col.def};`
        );
      }
    }

    await tenantClient.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`health_insurances\` (
        \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
        \`name\` VARCHAR(191) NOT NULL,
        \`code\` VARCHAR(191) NULL,
        \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        \`deleted_at\` DATETIME(3) NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await tenantClient.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`unions\` (
        \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
        \`name\` VARCHAR(191) NOT NULL,
        \`code\` VARCHAR(191) NULL,
        \`concept_id\` VARCHAR(191) NULL,
        \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        \`deleted_at\` DATETIME(3) NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Comprobar columna concept_id en unions
    try {
      const existingUnionCols = await tenantClient.$queryRawUnsafe(
        `SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'unions'`
      );
      const existingUnionColSet = new Set(existingUnionCols.map((c) => (c.COLUMN_NAME || c.column_name || '').toLowerCase()));
      if (!existingUnionColSet.has('concept_id')) {
        await tenantClient.$executeRawUnsafe(
          `ALTER TABLE \`unions\` ADD COLUMN \`concept_id\` VARCHAR(191) NULL;`
        );
      }
    } catch (colErr) {
      if (!colErr.message.includes('Duplicate column')) {
        console.warn('Aviso al verificar concept_id en unions:', colErr.message);
      }
    }

    await tenantClient.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`mutuals\` (
        \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
        \`name\` VARCHAR(191) NOT NULL,
        \`code\` VARCHAR(191) NULL,
        \`concept_id\` VARCHAR(191) NULL,
        \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        \`deleted_at\` DATETIME(3) NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Comprobar columna concept_id en mutuals
    try {
      const existingMutualCols = await tenantClient.$queryRawUnsafe(
        `SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'mutuals'`
      );
      const existingMutualColSet = new Set(existingMutualCols.map((c) => (c.COLUMN_NAME || c.column_name || '').toLowerCase()));
      if (!existingMutualColSet.has('concept_id')) {
        await tenantClient.$executeRawUnsafe(
          `ALTER TABLE \`mutuals\` ADD COLUMN \`concept_id\` VARCHAR(191) NULL;`
        );
      }
    } catch (colErr) {
      if (!colErr.message.includes('Duplicate column')) {
        console.warn('Aviso al verificar concept_id en mutuals:', colErr.message);
      }
    }

    // Tablas intermedias N:M para conceptos múltiples en sindicatos y mutuales
    await tenantClient.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`union_concepts\` (
        \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
        \`union_id\` VARCHAR(191) NOT NULL,
        \`concept_id\` VARCHAR(191) NOT NULL,
        \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        UNIQUE KEY \`uniq_union_concept\` (\`union_id\`, \`concept_id\`),
        INDEX \`union_concepts_union_id_idx\` (\`union_id\`),
        INDEX \`union_concepts_concept_id_idx\` (\`concept_id\`),
        CONSTRAINT \`union_concepts_union_id_fkey\` FOREIGN KEY (\`union_id\`) REFERENCES \`unions\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT \`union_concepts_concept_id_fkey\` FOREIGN KEY (\`concept_id\`) REFERENCES \`concepts\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await tenantClient.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`mutual_concepts\` (
        \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
        \`mutual_id\` VARCHAR(191) NOT NULL,
        \`concept_id\` VARCHAR(191) NOT NULL,
        \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        UNIQUE KEY \`uniq_mutual_concept\` (\`mutual_id\`, \`concept_id\`),
        INDEX \`mutual_concepts_mutual_id_idx\` (\`mutual_id\`),
        INDEX \`mutual_concepts_concept_id_idx\` (\`concept_id\`),
        CONSTRAINT \`mutual_concepts_mutual_id_fkey\` FOREIGN KEY (\`mutual_id\`) REFERENCES \`mutuals\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT \`mutual_concepts_concept_id_fkey\` FOREIGN KEY (\`concept_id\`) REFERENCES \`concepts\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Migración idempotente: copiar concept_id histórico hacia tablas N:M si no están cargados
    try {
      await tenantClient.$executeRawUnsafe(`
        INSERT IGNORE INTO \`union_concepts\` (\`id\`, \`union_id\`, \`concept_id\`, \`created_at\`)
        SELECT UUID(), \`id\`, \`concept_id\`, NOW(3)
        FROM \`unions\`
        WHERE \`concept_id\` IS NOT NULL AND \`concept_id\` != ''
          AND \`id\` NOT IN (SELECT \`union_id\` FROM \`union_concepts\`);
      `);
    } catch (_) {}

    try {
      await tenantClient.$executeRawUnsafe(`
        INSERT IGNORE INTO \`mutual_concepts\` (\`id\`, \`mutual_id\`, \`concept_id\`, \`created_at\`)
        SELECT UUID(), \`id\`, \`concept_id\`, NOW(3)
        FROM \`mutuals\`
        WHERE \`concept_id\` IS NOT NULL AND \`concept_id\` != ''
          AND \`id\` NOT IN (SELECT \`mutual_id\` FROM \`mutual_concepts\`);
      `);
    } catch (_) {}

    await tenantClient.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`kinships\` (
        \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
        \`name\` VARCHAR(191) NOT NULL,
        \`code\` VARCHAR(191) NULL,
        \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        \`deleted_at\` DATETIME(3) NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await tenantClient.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`salary_scales\` (
        \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
        \`name\` VARCHAR(191) NOT NULL,
        \`code\` VARCHAR(50) NULL,
        \`cct_code\` VARCHAR(50) NULL,
        \`description\` TEXT NULL,
        \`amount\` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        \`is_intern_only\` BOOLEAN NOT NULL DEFAULT FALSE,
        \`is_director_only\` BOOLEAN NOT NULL DEFAULT FALSE,
        \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        \`deleted_at\` DATETIME(3) NULL,
        INDEX \`salary_scales_cct_code_idx\` (\`cct_code\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Comprobar columnas clave en salary_scales para migraciones no destructivas
    const salaryScaleCols = [
      { name: 'cct_code', def: 'VARCHAR(50) NULL' },
      { name: 'is_intern_only', def: 'BOOLEAN NOT NULL DEFAULT FALSE' },
      { name: 'is_director_only', def: 'BOOLEAN NOT NULL DEFAULT FALSE' },
    ];
    const existingScaleCols = await tenantClient.$queryRawUnsafe(
      `SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'salary_scales'`
    );
    const existingScaleColSet = new Set(existingScaleCols.map((c) => (c.COLUMN_NAME || c.column_name || '').toLowerCase()));
    for (const col of salaryScaleCols) {
      if (!existingScaleColSet.has(col.name.toLowerCase())) {
        await tenantClient.$executeRawUnsafe(
          `ALTER TABLE \`salary_scales\` ADD COLUMN \`${col.name}\` ${col.def};`
        );
      }
    }
    const existingScaleIdx = await tenantClient.$queryRawUnsafe(
      `SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'salary_scales' AND INDEX_NAME = 'salary_scales_cct_code_idx'`
    );
    if (!Array.isArray(existingScaleIdx) || existingScaleIdx.length === 0) {
      try {
        await tenantClient.$executeRawUnsafe(
          `CREATE INDEX \`salary_scales_cct_code_idx\` ON \`salary_scales\` (\`cct_code\`);`
        );
      } catch (idxErr) {
        // Ignorar si ya existe con otro estado concurrente
      }
    }

    await tenantClient.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`salary_scale_periods\` (
        \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
        \`salary_scale_id\` VARCHAR(191) NOT NULL,
        \`valid_from\` DATETIME(3) NOT NULL,
        \`valid_to\` DATETIME(3) NOT NULL,
        \`amount\` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        \`increase_type\` VARCHAR(30) NULL,
        \`increase_value\` DECIMAL(12, 2) NULL,
        \`rounding\` VARCHAR(30) NULL,
        \`batch_id\` VARCHAR(191) NULL,
        \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        INDEX \`salary_scale_periods_salary_scale_id_idx\` (\`salary_scale_id\`),
        INDEX \`salary_scale_periods_valid_from_valid_to_idx\` (\`valid_from\`, \`valid_to\`),
        CONSTRAINT \`salary_scale_periods_salary_scale_id_fkey\` FOREIGN KEY (\`salary_scale_id\`) REFERENCES \`salary_scales\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await tenantClient.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`work_shifts\` (
        \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
        \`name\` VARCHAR(191) NOT NULL,
        \`code\` VARCHAR(50) NULL,
        \`description\` TEXT NULL,
        \`cycle_type\` VARCHAR(30) NOT NULL DEFAULT 'SEMANAL',
        \`daily_hours\` DECIMAL(5, 2) NOT NULL DEFAULT 8.00,
        \`weekly_hours\` DECIMAL(5, 2) NOT NULL DEFAULT 48.00,
        \`monthly_hours\` DECIMAL(6, 2) NOT NULL DEFAULT 200.00,
        \`monthly_days\` DECIMAL(5, 2) NOT NULL DEFAULT 30.00,
        \`percentage\` DECIMAL(5, 2) NOT NULL DEFAULT 100.00,
        \`is_active\` BOOLEAN NOT NULL DEFAULT TRUE,
        \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        \`deleted_at\` DATETIME(3) NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await tenantClient.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`work_shift_details\` (
        \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
        \`work_shift_id\` VARCHAR(191) NOT NULL,
        \`day_of_week\` INT NULL,
        \`cycle_day_number\` INT NULL,
        \`day_name\` VARCHAR(50) NULL,
        \`is_work_day\` BOOLEAN NOT NULL DEFAULT TRUE,
        \`start_time\` VARCHAR(5) NULL,
        \`end_time\` VARCHAR(5) NULL,
        \`crosses_midnight\` BOOLEAN NOT NULL DEFAULT FALSE,
        \`break_minutes\` INT NOT NULL DEFAULT 0,
        \`net_hours\` DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
        \`notes\` VARCHAR(255) NULL,
        \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        INDEX \`idx_wsd_shift_id\` (\`work_shift_id\`),
        CONSTRAINT \`fk_wsd_work_shift\` FOREIGN KEY (\`work_shift_id\`) REFERENCES \`work_shifts\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);


    // Comprobar columna percentage en work_shifts para migraciones no destructivas
    const workShiftCols = [
      { name: 'percentage', def: 'DECIMAL(5, 2) NOT NULL DEFAULT 100.00' },
    ];
    const existingWorkShiftCols = await tenantClient.$queryRawUnsafe(
      `SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'work_shifts'`
    );
    const existingWorkShiftColSet = new Set(existingWorkShiftCols.map((c) => (c.COLUMN_NAME || c.column_name || '').toLowerCase()));
    for (const col of workShiftCols) {
      if (!existingWorkShiftColSet.has(col.name.toLowerCase())) {
        await tenantClient.$executeRawUnsafe(
          `ALTER TABLE \`work_shifts\` ADD COLUMN \`${col.name}\` ${col.def};`
        );
      }
    }

    // Tabla payment_methods (Formas de Pago - futuro Módulo de Pagos)
    await tenantClient.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`payment_methods\` (
        \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
        \`name\` VARCHAR(191) NOT NULL,
        \`description\` TEXT NULL,
        \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        \`deleted_at\` DATETIME(3) NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 2. Crear tabla principal employees si no existe
    await tenantClient.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`employees\` (
        \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
        \`file_number\` VARCHAR(191) NOT NULL UNIQUE,
        \`cuil\` VARCHAR(11) NOT NULL UNIQUE,
        \`first_name\` VARCHAR(191) NOT NULL,
        \`last_name\` VARCHAR(191) NOT NULL,
        \`photo\` LONGTEXT NULL,
        \`document_type\` VARCHAR(20) NOT NULL DEFAULT 'DNI',
        \`document_number\` VARCHAR(20) NOT NULL DEFAULT '',
        \`gender\` VARCHAR(20) NOT NULL DEFAULT 'M',
        \`birth_date\` DATETIME(3) NOT NULL,
        \`hire_date\` DATETIME(3) NOT NULL,
        \`termination_date\` DATETIME(3) NULL,
        \`termination_reason\` VARCHAR(255) NULL,
        \`status\` VARCHAR(191) NOT NULL DEFAULT 'ACTIVE',
        \`street\` VARCHAR(191) NULL,
        \`street_number\` VARCHAR(50) NULL,
        \`floor\` VARCHAR(20) NULL,
        \`apartment\` VARCHAR(20) NULL,
        \`city\` VARCHAR(191) NULL,
        \`postal_code\` VARCHAR(20) NULL,
        \`province\` VARCHAR(100) NULL,
        \`email\` VARCHAR(191) NULL,
        \`phone\` VARCHAR(191) NULL,
        \`department_id\` VARCHAR(191) NULL,
        \`job_position_id\` VARCHAR(191) NULL,
        \`category_code\` VARCHAR(50) NULL,
        \`health_insurance_id\` VARCHAR(191) NULL,
        \`union_id\` VARCHAR(191) NULL,
        \`mutual_id\` VARCHAR(191) NULL,
        \`work_shift_id\` VARCHAR(191) NULL,
        \`payment_method_id\` VARCHAR(191) NULL,
        \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        \`deleted_at\` DATETIME(3) NULL,
        INDEX \`employees_department_id_idx\` (\`department_id\`),
        INDEX \`employees_job_position_id_idx\` (\`job_position_id\`),
        INDEX \`employees_category_code_idx\` (\`category_code\`),
        INDEX \`employees_health_insurance_id_idx\` (\`health_insurance_id\`),
        INDEX \`employees_union_id_idx\` (\`union_id\`),
        INDEX \`employees_mutual_id_idx\` (\`mutual_id\`),
        INDEX \`employees_work_shift_id_idx\` (\`work_shift_id\`),
        INDEX \`employees_payment_method_id_idx\` (\`payment_method_id\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 3. Verificar columnas en employees para migraciones incrementales
    const employeeCols = [
      { name: 'photo', def: 'LONGTEXT NULL' },
      { name: 'document_type', def: "VARCHAR(20) NOT NULL DEFAULT 'DNI'" },
      { name: 'document_number', def: "VARCHAR(20) NOT NULL DEFAULT ''" },
      { name: 'gender', def: "VARCHAR(20) NOT NULL DEFAULT 'M'" },
      { name: 'street', def: 'VARCHAR(191) NULL' },
      { name: 'street_number', def: 'VARCHAR(50) NULL' },
      { name: 'floor', def: 'VARCHAR(20) NULL' },
      { name: 'apartment', def: 'VARCHAR(20) NULL' },
      { name: 'city', def: 'VARCHAR(191) NULL' },
      { name: 'postal_code', def: 'VARCHAR(20) NULL' },
      { name: 'province', def: 'VARCHAR(100) NULL' },
      { name: 'department_id', def: 'VARCHAR(191) NULL' },
      { name: 'job_position_id', def: 'VARCHAR(191) NULL' },
      { name: 'category_code', def: 'VARCHAR(50) NULL' },
      { name: 'health_insurance_id', def: 'VARCHAR(191) NULL' },
      { name: 'union_id', def: 'VARCHAR(191) NULL' },
      { name: 'mutual_id', def: 'VARCHAR(191) NULL' },
      { name: 'contract_modality_code', def: 'VARCHAR(50) NULL' },
      { name: 'salary_scale_id', def: 'VARCHAR(191) NULL' },
      { name: 'work_shift_id', def: 'VARCHAR(191) NULL' },
      { name: 'payment_method_id', def: 'VARCHAR(191) NULL' },
      { name: 'termination_date', def: 'DATETIME(3) NULL' },
      { name: 'termination_reason', def: 'VARCHAR(255) NULL' },
      { name: 'payroll_group', def: "VARCHAR(50) NOT NULL DEFAULT 'MENSUAL'" },
      { name: 'is_part_time', def: 'BOOLEAN NOT NULL DEFAULT FALSE' },
      { name: 'weekly_working_hours', def: 'DECIMAL(5, 2) NOT NULL DEFAULT 48.00' },
      { name: 'monthly_working_hours', def: 'DECIMAL(6, 2) NOT NULL DEFAULT 200.00' },
      { name: 'part_time_percentage', def: 'DECIMAL(5, 2) NOT NULL DEFAULT 100.00' },
      { name: 'basic_salary', def: 'DECIMAL(12, 2) NOT NULL DEFAULT 0.00' },
      { name: 'hourly_rate', def: 'DECIMAL(12, 2) NOT NULL DEFAULT 0.00' },
      { name: 'cbu', def: 'VARCHAR(22) NULL' },
      { name: 'bank_account_type', def: 'VARCHAR(30) NULL' },
    ];

    const existingEmpCols = await tenantClient.$queryRawUnsafe(
      `SELECT COLUMN_NAME, IS_NULLABLE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'employees'`
    );
    const existingEmpSet = new Set(existingEmpCols.map((c) => (c.COLUMN_NAME || c.column_name || '').toLowerCase()));

    for (const col of employeeCols) {
      if (!existingEmpSet.has(col.name.toLowerCase())) {
        await tenantClient.$executeRawUnsafe(
          `ALTER TABLE \`employees\` ADD COLUMN \`${col.name}\` ${col.def};`
        );
      }
    }

    // Tablas pivote N:M para múltiples categorías profesionales y nóminas habilitadas por puesto
    await tenantClient.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`job_position_categories\` (
        \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
        \`job_position_id\` VARCHAR(191) NOT NULL,
        \`category_code\` VARCHAR(50) NOT NULL,
        \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        UNIQUE KEY \`uniq_job_pos_category\` (\`job_position_id\`, \`category_code\`),
        INDEX \`job_position_categories_job_position_id_idx\` (\`job_position_id\`),
        INDEX \`job_position_categories_category_code_idx\` (\`category_code\`),
        CONSTRAINT \`job_position_categories_job_position_id_fkey\` FOREIGN KEY (\`job_position_id\`) REFERENCES \`job_positions\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await tenantClient.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`job_position_salary_scales\` (
        \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
        \`job_position_id\` VARCHAR(191) NOT NULL,
        \`salary_scale_id\` VARCHAR(191) NOT NULL,
        \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        UNIQUE KEY \`uniq_job_pos_salary_scale\` (\`job_position_id\`, \`salary_scale_id\`),
        INDEX \`job_position_salary_scales_job_position_id_idx\` (\`job_position_id\`),
        INDEX \`job_position_salary_scales_salary_scale_id_idx\` (\`salary_scale_id\`),
        CONSTRAINT \`job_position_salary_scales_job_position_id_fkey\` FOREIGN KEY (\`job_position_id\`) REFERENCES \`job_positions\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT \`job_position_salary_scales_salary_scale_id_fkey\` FOREIGN KEY (\`salary_scale_id\`) REFERENCES \`salary_scales\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    try {
      const existingCatIdx = await tenantClient.$queryRawUnsafe(
        `SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'employees' AND INDEX_NAME = 'employees_category_code_idx'`
      );
      if (!Array.isArray(existingCatIdx) || existingCatIdx.length === 0) {
        await tenantClient.$executeRawUnsafe(
          `CREATE INDEX \`employees_category_code_idx\` ON \`employees\` (\`category_code\`);`
        );
      }
    } catch (_) {}

    // Backfill idempotente: poblar job_position_categories y employees.category_code históricos
    try {
      await tenantClient.$executeRawUnsafe(`
        INSERT IGNORE INTO \`job_position_categories\` (\`id\`, \`job_position_id\`, \`category_code\`, \`created_at\`)
        SELECT UUID(), \`id\`, \`category_code\`, NOW(3)
        FROM \`job_positions\`
        WHERE \`category_code\` IS NOT NULL AND \`category_code\` != ''
          AND \`id\` NOT IN (SELECT DISTINCT \`job_position_id\` FROM \`job_position_categories\`);
      `);
    } catch (_) {}

    try {
      await tenantClient.$executeRawUnsafe(`
        UPDATE \`employees\` e
        INNER JOIN \`job_positions\` jp ON jp.\`id\` = e.\`job_position_id\`
        SET e.\`category_code\` = jp.\`category_code\`
        WHERE (e.\`category_code\` IS NULL OR e.\`category_code\` = '')
          AND jp.\`category_code\` IS NOT NULL AND jp.\`category_code\` != '';
      `);
    } catch (_) {}

    // 4. Relajar cualquier columna legacy que pudiera tener restricción NOT NULL en bases antiguas (sin MDL innecesario)
    const legacyNullableCols = [
      { name: 'base_salary', def: 'DECIMAL(12, 2) NULL DEFAULT 0.00' },
      { name: 'gross_salary', def: 'DECIMAL(12, 2) NULL DEFAULT 0.00' },
      { name: 'net_salary', def: 'DECIMAL(12, 2) NULL DEFAULT 0.00' },
    ];
    const existingEmpNullMap = new Map(
      existingEmpCols.map((c) => [
        String(c.COLUMN_NAME || c.column_name || '').toLowerCase(),
        String(c.IS_NULLABLE || c.is_nullable || '').toUpperCase(),
      ])
    );

    for (const legacyCol of legacyNullableCols) {
      const colKey = legacyCol.name.toLowerCase();
      if (existingEmpSet.has(colKey) && existingEmpNullMap.get(colKey) === 'NO') {
        try {
          await tenantClient.$executeRawUnsafe(
            `ALTER TABLE \`employees\` MODIFY COLUMN \`${legacyCol.name}\` ${legacyCol.def};`
          );
        } catch (e) {
          console.warn(`Aviso al modificar columna legacy ${legacyCol.name}:`, e.message);
        }
      }
    }

    // 4b. Migración automática: agrupar básicos existentes y asignar a nóminas según puesto de trabajo
    try {
      const unassignedEmps = await tenantClient.employee.findMany({
        where: { salaryScaleId: null, deletedAt: null },
        include: { jobPosition: true },
      });

      if (unassignedEmps.length > 0) {
        for (const emp of unassignedEmps) {
          const basic = Number(emp.basicSalary) || 0;
          const puestoName = emp.jobPosition?.name?.trim() || 'General';
          const scaleName = puestoName;
          const suffixedName = `${scaleName} ($${basic.toLocaleString('es-AR')})`;

          // 1. Buscar si ya existe una nómina con ese puesto y monto, o con el nombre sufijado
          let scale = await tenantClient.salaryScale.findFirst({
            where: {
              OR: [
                { name: scaleName, amount: basic },
                { name: suffixedName, amount: basic },
                { name: suffixedName },
              ],
              deletedAt: null,
            },
          });

          if (!scale) {
            const existingWithName = await tenantClient.salaryScale.findFirst({
              where: { name: scaleName, deletedAt: null },
            });
            const finalName = existingWithName ? suffixedName : scaleName;

            scale = await tenantClient.salaryScale.findFirst({
              where: { name: finalName, deletedAt: null },
            });

            if (!scale) {
              const isDirector = emp.contractModalityCode === '99' || /director/i.test(puestoName);
              const isIntern = emp.contractModalityCode === '27' || emp.contractModalityCode === '51';

              scale = await tenantClient.salaryScale.create({
                data: {
                  name: finalName,
                  code: emp.jobPosition?.code ? `${emp.jobPosition.code}-BAS` : null,
                  description: `Nómina inicial asignada a ${puestoName}`,
                  amount: basic,
                  isDirectorOnly: isDirector,
                  isInternOnly: isIntern,
                },
              });
            }
          }

          await tenantClient.employee.update({
            where: { id: emp.id },
            data: { salaryScaleId: scale.id },
          });
        }
      }
    } catch (migErr) {
      console.warn('Aviso en migración inicial de nóminas:', migErr.message);
    }

    // 5. Crear tabla employee_relatives si no existe
    await tenantClient.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`employee_relatives\` (
        \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
        \`employee_id\` VARCHAR(191) NOT NULL,
        \`kinship_id\` VARCHAR(191) NOT NULL,
        \`last_name\` VARCHAR(191) NOT NULL,
        \`first_name\` VARCHAR(191) NOT NULL,
        \`document_type\` VARCHAR(20) NOT NULL DEFAULT 'DNI',
        \`document_number\` VARCHAR(20) NOT NULL,
        \`cuil\` VARCHAR(11) NULL,
        \`birth_date\` DATETIME(3) NOT NULL,
        \`is_adherent\` BOOLEAN NOT NULL DEFAULT FALSE,
        \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        \`deleted_at\` DATETIME(3) NULL,
        INDEX \`employee_relatives_employee_id_idx\` (\`employee_id\`),
        INDEX \`employee_relatives_kinship_id_idx\` (\`kinship_id\`),
        CONSTRAINT \`employee_relatives_employee_id_fkey\` FOREIGN KEY (\`employee_id\`) REFERENCES \`employees\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT \`employee_relatives_kinship_id_fkey\` FOREIGN KEY (\`kinship_id\`) REFERENCES \`kinships\`(\`id\`) ON DELETE RESTRICT ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    try {
      const existingRelativeCols = await tenantClient.$queryRawUnsafe(
        `SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'employee_relatives'`
      );
      const existingRelativeSet = new Set(
        existingRelativeCols.map((c) => (c.COLUMN_NAME || c.column_name || '').toLowerCase())
      );
      const relativeColsToAdd = [
        { name: 'is_adherent', def: 'BOOLEAN NOT NULL DEFAULT FALSE' },
        { name: 'applies_income_tax', def: 'BOOLEAN NOT NULL DEFAULT FALSE' },
        { name: 'income_tax_deduction_type', def: 'VARCHAR(50) NULL' },
        { name: 'deduction_percentage', def: 'DECIMAL(5, 2) NOT NULL DEFAULT 100.00' },
        { name: 'is_disability', def: 'BOOLEAN NOT NULL DEFAULT FALSE' },
        { name: 'has_no_income_or_below_mni', def: 'BOOLEAN NOT NULL DEFAULT TRUE' },
        { name: 'valid_from_month', def: 'INT NULL DEFAULT 1' },
        { name: 'valid_to_month', def: 'INT NULL DEFAULT 12' },
      ];
      for (const col of relativeColsToAdd) {
        if (!existingRelativeSet.has(col.name.toLowerCase())) {
          await tenantClient.$executeRawUnsafe(
            `ALTER TABLE \`employee_relatives\` ADD COLUMN \`${col.name}\` ${col.def};`
          );
        }
      }
    } catch (_) {
      // Manejo silencioso defensivo
    }

    // 6. Precargar o actualizar Obras Sociales
    const hiCatalog = await getHealthInsurancesData();
    const countHi = await tenantClient.healthInsurance.count();
    if (countHi < hiCatalog.length && hiCatalog.length > 0) {
      const existingHis = await tenantClient.healthInsurance.findMany({
        select: { id: true, code: true, name: true },
      });

      const oldCodeMap = {
        '1-2620-4': '126205',
        '1-1200-5': '125707',
        '1-0540-8': '105408',
        '1-2100-3': '115300',
      };

      const existingCodes = new Set();
      for (const h of existingHis) {
        if (oldCodeMap[h.code]) {
          const targetCode = oldCodeMap[h.code];
          const match = hiCatalog.find((c) => c.code === targetCode);
          if (match) {
            await tenantClient.healthInsurance.update({
              where: { id: h.id },
              data: { code: match.code, name: match.name },
            });
            existingCodes.add(targetCode);
            continue;
          }
        }
        if (h.code) existingCodes.add(h.code);
      }

      const missingHis = hiCatalog.filter((hi) => !existingCodes.has(hi.code));
      if (missingHis.length > 0) {
        const recordsToInsert = missingHis.map((hi) => ({
          id: crypto.randomUUID(),
          code: hi.code,
          name: hi.name,
        }));
        await tenantClient.healthInsurance.createMany({
          data: recordsToInsert,
        });
      }
    }

    // 7. Precargar Parentescos si la tabla está vacía
    const countKin = await tenantClient.kinship.count();
    if (countKin === 0) {
      for (const kin of DEFAULT_KINSHIPS) {
        await tenantClient.kinship.create({
          data: {
            id: crypto.randomUUID(),
            ...kin,
          },
        });
      }
    }

    // 7b. Precargar Formas de Pago de prueba si la tabla está vacía
    try {
      const countPm = await tenantClient.paymentMethod.count();
      if (countPm === 0) {
        for (const pm of DEFAULT_PAYMENT_METHODS) {
          await tenantClient.paymentMethod.create({
            data: {
              id: crypto.randomUUID(),
              name: pm.name,
              description: pm.description,
            },
          });
        }
      }
    } catch (pmErr) {
      console.warn('Aviso al precargar payment_methods:', pmErr.message);
    }

    // 8. Soltar FKs legacy en tablas Tenant que apuntaban a tablas ARCA locales (hoy centralizadas en MASTER)
    try {
      const legacyFks = await tenantClient.$queryRawUnsafe(`
        SELECT TABLE_NAME, CONSTRAINT_NAME
        FROM information_schema.KEY_COLUMN_USAGE
        WHERE CONSTRAINT_SCHEMA = DATABASE()
          AND REFERENCED_TABLE_NAME IN (
            'arca_ccts',
            'arca_categories',
            'arca_positions',
            'arca_service_types',
            'arca_contract_modalities'
          )
      `);
      for (const fk of legacyFks || []) {
        const tbl = fk.TABLE_NAME || fk.table_name;
        const cname = fk.CONSTRAINT_NAME || fk.constraint_name;
        if (tbl && cname) {
          await tenantClient.$executeRawUnsafe(`ALTER TABLE \`${tbl}\` DROP FOREIGN KEY \`${cname}\`;`);
        }
      }
    } catch (fkErr) {
      console.warn('Aviso al soltar claves foráneas ARCA legacy:', fkErr.message);
    }

    // 9. Sincronizar y asegurar esquema del módulo de liquidación de sueldos
    await ensureTenantPayrollSchema(tenantClient);

    // 10. Crear tabla employee_career_history (PROP-08) y backfill inicial idempotente de INGRESO
    await tenantClient.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`employee_career_history\` (
        \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
        \`employee_id\` VARCHAR(191) NOT NULL,
        \`event_type\` VARCHAR(40) NOT NULL,
        \`source\` VARCHAR(40) NOT NULL,
        \`effective_date\` DATETIME(3) NOT NULL,
        \`reason\` VARCHAR(500) NULL,
        \`changes_json\` TEXT NOT NULL,
        \`department_id\` VARCHAR(191) NULL,
        \`department_name\` VARCHAR(191) NULL,
        \`job_position_id\` VARCHAR(191) NULL,
        \`job_position_name\` VARCHAR(191) NULL,
        \`cct_code\` VARCHAR(50) NULL,
        \`category_code\` VARCHAR(50) NULL,
        \`salary_scale_id\` VARCHAR(191) NULL,
        \`salary_scale_name\` VARCHAR(191) NULL,
        \`basic_salary\` DECIMAL(12, 2) NULL,
        \`work_shift_id\` VARCHAR(191) NULL,
        \`work_shift_name\` VARCHAR(191) NULL,
        \`is_part_time\` BOOLEAN NOT NULL DEFAULT FALSE,
        \`part_time_percentage\` DECIMAL(5, 2) NULL,
        \`weekly_working_hours\` DECIMAL(5, 2) NULL,
        \`monthly_working_hours\` DECIMAL(6, 2) NULL,
        \`contract_modality_code\` VARCHAR(50) NULL,
        \`status\` VARCHAR(30) NULL,
        \`salary_decreased\` BOOLEAN NOT NULL DEFAULT FALSE,
        \`status_record\` VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
        \`voided_reason\` VARCHAR(300) NULL,
        \`voided_at\` DATETIME(3) NULL,
        \`voided_by\` VARCHAR(191) NULL,
        \`reference_id\` VARCHAR(191) NULL,
        \`created_by_user_id\` VARCHAR(191) NULL,
        \`created_by_email\` VARCHAR(191) NULL,
        \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        INDEX \`idx_emp_career_emp_date\` (\`employee_id\`, \`effective_date\`),
        INDEX \`idx_emp_career_event_type\` (\`event_type\`),
        INDEX \`idx_emp_career_ref\` (\`reference_id\`),
        CONSTRAINT \`fk_emp_career_employee\` FOREIGN KEY (\`employee_id\`) REFERENCES \`employees\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    try {
      await tenantClient.$executeRawUnsafe(`
        INSERT INTO \`employee_career_history\` (
          \`id\`, \`employee_id\`, \`event_type\`, \`source\`, \`effective_date\`, \`reason\`, \`changes_json\`,
          \`department_id\`, \`department_name\`, \`job_position_id\`, \`job_position_name\`,
          \`cct_code\`, \`category_code\`, \`salary_scale_id\`, \`salary_scale_name\`, \`basic_salary\`,
          \`work_shift_id\`, \`work_shift_name\`, \`is_part_time\`, \`part_time_percentage\`,
          \`weekly_working_hours\`, \`monthly_working_hours\`, \`contract_modality_code\`, \`status\`,
          \`salary_decreased\`, \`status_record\`, \`created_by_email\`, \`created_at\`
        )
        SELECT
          UUID(), e.\`id\`, 'INGRESO', 'BACKFILL_INITIAL', e.\`hire_date\`,
          'Registro inicial de trayectoria laboral (alta histórica del legajo)', '[]',
          e.\`department_id\`, d.\`name\`, e.\`job_position_id\`, jp.\`name\`,
          jp.\`cct_code\`, COALESCE(e.\`category_code\`, jp.\`category_code\`), e.\`salary_scale_id\`, ss.\`name\`, e.\`basic_salary\`,
          e.\`work_shift_id\`, ws.\`name\`, e.\`is_part_time\`, e.\`part_time_percentage\`,
          e.\`weekly_working_hours\`, e.\`monthly_working_hours\`, e.\`contract_modality_code\`, e.\`status\`,
          FALSE, 'ACTIVE', 'system@backfill', NOW(3)
        FROM \`employees\` e
        LEFT JOIN \`departments\` d ON d.\`id\` = e.\`department_id\`
        LEFT JOIN \`job_positions\` jp ON jp.\`id\` = e.\`job_position_id\`
        LEFT JOIN \`salary_scales\` ss ON ss.\`id\` = e.\`salary_scale_id\`
        LEFT JOIN \`work_shifts\` ws ON ws.\`id\` = e.\`work_shift_id\`
        WHERE e.\`deleted_at\` IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM \`employee_career_history\` h WHERE h.\`employee_id\` = e.\`id\`
          );
      `);
    } catch (backfillErr) {
      console.warn('Aviso al inicializar historial laboral de legajos existentes:', backfillErr.message);
    }

    // Tablas aditivas de Documentación Requerida por Puesto de Trabajo
    await tenantClient.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`required_document_types\` (
        \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
        \`code\` VARCHAR(30) NULL,
        \`name\` VARCHAR(150) NOT NULL,
        \`description\` TEXT NULL,
        \`is_mandatory\` BOOLEAN NOT NULL DEFAULT TRUE,
        \`applies_to_all_positions\` BOOLEAN NOT NULL DEFAULT FALSE,
        \`requires_issue_date\` BOOLEAN NOT NULL DEFAULT TRUE,
        \`has_expiration\` BOOLEAN NOT NULL DEFAULT FALSE,
        \`requires_digital_copy\` BOOLEAN NOT NULL DEFAULT FALSE,
        \`is_sensitive_health_data\` BOOLEAN NOT NULL DEFAULT FALSE,
        \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        \`deleted_at\` DATETIME(3) NULL,
        INDEX \`idx_req_doc_type_active_global\` (\`deleted_at\`, \`applies_to_all_positions\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await tenantClient.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`job_position_document_requirements\` (
        \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
        \`job_position_id\` VARCHAR(191) NOT NULL,
        \`document_type_id\` VARCHAR(191) NOT NULL,
        \`is_mandatory_override\` BOOLEAN NULL,
        \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        UNIQUE KEY \`uniq_job_pos_req_doc\` (\`job_position_id\`, \`document_type_id\`),
        INDEX \`idx_jp_req_doc_pos\` (\`job_position_id\`),
        INDEX \`idx_jp_req_doc_type\` (\`document_type_id\`),
        CONSTRAINT \`fk_jp_req_doc_pos\` FOREIGN KEY (\`job_position_id\`) REFERENCES \`job_positions\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT \`fk_jp_req_doc_type\` FOREIGN KEY (\`document_type_id\`) REFERENCES \`required_document_types\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await tenantClient.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`employee_document_records\` (
        \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
        \`employee_id\` VARCHAR(191) NOT NULL,
        \`document_type_id\` VARCHAR(191) NOT NULL,
        \`issue_date\` DATETIME(3) NULL,
        \`expiration_date\` DATETIME(3) NULL,
        \`document_number\` VARCHAR(100) NULL,
        \`notes\` TEXT NULL,
        \`original_file_name\` VARCHAR(255) NULL,
        \`stored_path\` VARCHAR(500) NULL,
        \`mime_type\` VARCHAR(100) NULL,
        \`size_bytes\` INT NULL,
        \`file_hash_sha256\` VARCHAR(64) NULL,
        \`source_submission_id\` VARCHAR(191) NULL,
        \`uploaded_by_user_id\` VARCHAR(191) NULL,
        \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        \`deleted_at\` DATETIME(3) NULL,
        UNIQUE KEY \`uniq_emp_req_doc\` (\`employee_id\`, \`document_type_id\`),
        INDEX \`idx_emp_doc_emp_active\` (\`employee_id\`, \`deleted_at\`),
        INDEX \`idx_emp_doc_type_exp\` (\`document_type_id\`, \`expiration_date\`),
        CONSTRAINT \`fk_emp_doc_emp\` FOREIGN KEY (\`employee_id\`) REFERENCES \`employees\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT \`fk_emp_doc_type\` FOREIGN KEY (\`document_type_id\`) REFERENCES \`required_document_types\`(\`id\`) ON DELETE RESTRICT ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    return true;
  } catch (err) {
    console.warn('Aviso al verificar esquema de personal y afiliaciones:', err.message);
    return false;
  }
  });
}
