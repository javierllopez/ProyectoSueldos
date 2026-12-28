import crypto from 'crypto';
import {
  verifiedPortalClients,
  pendingPortalClients,
  ensureSchemaWithMutex,
} from './schemaMutex.js';

export const PORTAL_TABLE_DEFINITIONS = [
  `CREATE TABLE IF NOT EXISTS \`portal_configs\` (
    \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
    \`auto_invite_on_hire\` BOOLEAN NOT NULL DEFAULT TRUE,
    \`auto_publish_on_close\` BOOLEAN NOT NULL DEFAULT FALSE,
    \`post_termination_days\` INT NOT NULL DEFAULT 90,
    \`legal_notice_text\` TEXT NULL,
    \`reply_to_email\` VARCHAR(191) NULL,
    \`portal_welcome_note\` TEXT NULL,
    \`branding_json\` JSON NULL,
    \`logo_stored_path\` VARCHAR(500) NULL,
    \`logo_mime_type\` VARCHAR(100) NULL,
    \`logo_hash_sha256\` VARCHAR(64) NULL,
    \`updated_by_user_id\` VARCHAR(191) NULL,
    \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`portal_payslip_publications\` (
    \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
    \`pay_slip_id\` VARCHAR(191) NOT NULL,
    \`payroll_period_id\` VARCHAR(191) NOT NULL,
    \`employee_id\` VARCHAR(191) NOT NULL,
    \`status\` VARCHAR(30) NOT NULL DEFAULT 'PUBLISHED',
    \`snapshot_json\` JSON NOT NULL,
    \`document_hash_sha256\` VARCHAR(64) NOT NULL,
    \`published_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`published_by_user_id\` VARCHAR(191) NULL,
    \`first_viewed_at\` DATETIME(3) NULL,
    \`signed_at\` DATETIME(3) NULL,
    \`signature_conformity\` BOOLEAN NULL,
    \`employee_observation\` TEXT NULL,
    \`signature_verification_method\` VARCHAR(30) NULL,
    \`signature_hash_sha256\` VARCHAR(64) NULL,
    \`signer_ip\` VARCHAR(64) NULL,
    \`signer_user_agent\` VARCHAR(500) NULL,
    \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    UNIQUE KEY \`portal_payslip_publications_pay_slip_id_key\` (\`pay_slip_id\`),
    INDEX \`idx_portal_pub_period_status\` (\`payroll_period_id\`, \`status\`),
    INDEX \`idx_portal_pub_emp_date\` (\`employee_id\`, \`published_at\`),
    CONSTRAINT \`fk_portal_pub_slip\` FOREIGN KEY (\`pay_slip_id\`) REFERENCES \`pay_slips\`(\`id\`) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT \`fk_portal_pub_period\` FOREIGN KEY (\`payroll_period_id\`) REFERENCES \`payroll_periods\`(\`id\`) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT \`fk_portal_pub_employee\` FOREIGN KEY (\`employee_id\`) REFERENCES \`employees\`(\`id\`) ON DELETE RESTRICT ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`portal_notifications\` (
    \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
    \`title\` VARCHAR(200) NOT NULL,
    \`body\` TEXT NOT NULL,
    \`content_mode\` VARCHAR(20) NOT NULL DEFAULT 'PLAIN_TEXT',
    \`body_html\` LONGTEXT NULL,
    \`banner_media_id\` VARCHAR(191) NULL,
    \`banner_alt_text\` VARCHAR(300) NULL,
    \`cta_label\` VARCHAR(80) NULL,
    \`cta_url\` VARCHAR(500) NULL,
    \`category\` VARCHAR(30) NOT NULL DEFAULT 'GENERAL',
    \`priority\` VARCHAR(20) NOT NULL DEFAULT 'INFO',
    \`target_scope\` VARCHAR(30) NOT NULL DEFAULT 'ALL_ACTIVE',
    \`target_ref_ids\` JSON NULL,
    \`requires_acknowledgement\` BOOLEAN NOT NULL DEFAULT FALSE,
    \`published_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`expires_at\` DATETIME(3) NULL,
    \`created_by_user_id\` VARCHAR(191) NULL,
    \`created_by_name\` VARCHAR(191) NULL,
    \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    \`deleted_at\` DATETIME(3) NULL,
    INDEX \`idx_portal_notif_active_date\` (\`deleted_at\`, \`published_at\`),
    INDEX \`idx_portal_notif_category\` (\`category\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`portal_notification_media\` (
    \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
    \`notification_id\` VARCHAR(191) NULL,
    \`original_file_name\` VARCHAR(255) NOT NULL,
    \`stored_path\` VARCHAR(500) NOT NULL,
    \`mime_type\` VARCHAR(100) NOT NULL,
    \`size_bytes\` INT NOT NULL,
    \`file_hash_sha256\` VARCHAR(64) NOT NULL,
    \`created_by_user_id\` VARCHAR(191) NULL,
    \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX \`idx_portal_notif_media_nid\` (\`notification_id\`),
    CONSTRAINT \`fk_portal_notif_media_nid\` FOREIGN KEY (\`notification_id\`) REFERENCES \`portal_notifications\`(\`id\`) ON DELETE SET NULL ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`portal_notification_recipients\` (
    \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
    \`notification_id\` VARCHAR(191) NOT NULL,
    \`employee_id\` VARCHAR(191) NOT NULL,
    \`delivered_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`read_at\` DATETIME(3) NULL,
    \`acknowledged_at\` DATETIME(3) NULL,
    \`ack_ip\` VARCHAR(64) NULL,
    \`ack_user_agent\` VARCHAR(500) NULL,
    UNIQUE KEY \`uniq_portal_notif_emp\` (\`notification_id\`, \`employee_id\`),
    INDEX \`idx_portal_nr_emp_read\` (\`employee_id\`, \`read_at\`),
    CONSTRAINT \`fk_portal_nr_notif\` FOREIGN KEY (\`notification_id\`) REFERENCES \`portal_notifications\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT \`fk_portal_nr_emp\` FOREIGN KEY (\`employee_id\`) REFERENCES \`employees\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`portal_document_submissions\` (
    \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
    \`tracking_code\` VARCHAR(32) NOT NULL,
    \`employee_id\` VARCHAR(191) NOT NULL,
    \`required_document_type_id\` VARCHAR(191) NULL,
    \`document_type\` VARCHAR(40) NOT NULL,
    \`title\` VARCHAR(200) NOT NULL,
    \`notes\` TEXT NULL,
    \`metadata_json\` JSON NULL,
    \`status\` VARCHAR(30) NOT NULL DEFAULT 'SUBMITTED',
    \`submission_hash_sha256\` VARCHAR(64) NOT NULL,
    \`submitted_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`submitter_ip\` VARCHAR(64) NULL,
    \`submitter_user_agent\` VARCHAR(500) NULL,
    \`reviewed_at\` DATETIME(3) NULL,
    \`reviewed_by_user_id\` VARCHAR(191) NULL,
    \`reviewed_by_name\` VARCHAR(191) NULL,
    \`review_notes\` TEXT NULL,
    \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    UNIQUE KEY \`portal_document_submissions_tracking_code_key\` (\`tracking_code\`),
    INDEX \`idx_portal_doc_emp_date\` (\`employee_id\`, \`submitted_at\`),
    INDEX \`idx_portal_doc_status_type\` (\`status\`, \`document_type\`),
    INDEX \`idx_portal_doc_emp_req_status\` (\`employee_id\`, \`required_document_type_id\`, \`status\`),
    CONSTRAINT \`fk_portal_doc_emp\` FOREIGN KEY (\`employee_id\`) REFERENCES \`employees\`(\`id\`) ON DELETE RESTRICT ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`portal_document_files\` (
    \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
    \`submission_id\` VARCHAR(191) NOT NULL,
    \`original_file_name\` VARCHAR(255) NOT NULL,
    \`stored_path\` VARCHAR(500) NOT NULL,
    \`mime_type\` VARCHAR(100) NOT NULL,
    \`size_bytes\` INT NOT NULL,
    \`file_hash_sha256\` VARCHAR(64) NOT NULL,
    \`uploaded_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX \`idx_portal_doc_file_sub\` (\`submission_id\`),
    CONSTRAINT \`fk_portal_doc_file_sub\` FOREIGN KEY (\`submission_id\`) REFERENCES \`portal_document_submissions\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`portal_document_events\` (
    \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
    \`submission_id\` VARCHAR(191) NOT NULL,
    \`event_type\` VARCHAR(40) NOT NULL,
    \`from_status\` VARCHAR(30) NULL,
    \`to_status\` VARCHAR(30) NULL,
    \`actor_type\` VARCHAR(20) NOT NULL,
    \`actor_id\` VARCHAR(191) NULL,
    \`actor_name\` VARCHAR(191) NULL,
    \`notes\` TEXT NULL,
    \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX \`idx_portal_doc_ev_sub\` (\`submission_id\`, \`created_at\`),
    CONSTRAINT \`fk_portal_doc_ev_sub\` FOREIGN KEY (\`submission_id\`) REFERENCES \`portal_document_submissions\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS \`portal_email_logs\` (
    \`id\` VARCHAR(191) NOT NULL PRIMARY KEY,
    \`employee_id\` VARCHAR(191) NULL,
    \`recipient_email\` VARCHAR(191) NOT NULL,
    \`template\` VARCHAR(40) NOT NULL,
    \`subject\` VARCHAR(255) NULL,
    \`status\` VARCHAR(20) NOT NULL,
    \`error_message\` TEXT NULL,
    \`sent_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX \`idx_portal_email_emp\` (\`employee_id\`, \`sent_at\`),
    INDEX \`idx_portal_email_status\` (\`status\`, \`sent_at\`),
    CONSTRAINT \`fk_portal_email_emp\` FOREIGN KEY (\`employee_id\`) REFERENCES \`employees\`(\`id\`) ON DELETE SET NULL ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,
];

export const DEFAULT_LEGAL_NOTICE_TEXT =
  'La firma electrónica del recibo digital acredita su entrega y recepción conforme a los Arts. 138 a 140 LCT (Ley N° 27.802 / Dec. N° 407/2026) y Res. MTEySS N° 346/2019, sin implicar renuncia a derechos laborales (Arts. 12 y 145 LCT). Las notificaciones de este portal no sustituyen telegrama colacionado ni carta documento para actos extintivos o sanciones impugnables.';

/**
 * Asegura de forma idempotente la existencia de las tablas del Portal del Personal en un tenant.
 */
export async function ensureTenantPortalSchema(tenantClient, { force = false } = {}) {
  return ensureSchemaWithMutex(verifiedPortalClients, pendingPortalClients, tenantClient, force, async () => {
    try {
      for (const ddl of PORTAL_TABLE_DEFINITIONS) {
        await tenantClient.$executeRawUnsafe(ddl);
      }

      // Migración idempotente de columnas nuevas en portal_notifications para tenants existentes
      const existingColsRows = await tenantClient.$queryRawUnsafe(`
        SELECT COLUMN_NAME
        FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'portal_notifications'
      `);
      const existingCols = new Set(
        (existingColsRows || []).map((r) => String(r.COLUMN_NAME || r.column_name || '').toLowerCase())
      );
      const alterColumns = [
        ['content_mode', `ALTER TABLE \`portal_notifications\` ADD COLUMN \`content_mode\` VARCHAR(20) NOT NULL DEFAULT 'PLAIN_TEXT' AFTER \`body\``],
        ['body_html', `ALTER TABLE \`portal_notifications\` ADD COLUMN \`body_html\` LONGTEXT NULL AFTER \`content_mode\``],
        ['banner_media_id', `ALTER TABLE \`portal_notifications\` ADD COLUMN \`banner_media_id\` VARCHAR(191) NULL AFTER \`body_html\``],
        ['banner_alt_text', `ALTER TABLE \`portal_notifications\` ADD COLUMN \`banner_alt_text\` VARCHAR(300) NULL AFTER \`banner_media_id\``],
        ['cta_label', `ALTER TABLE \`portal_notifications\` ADD COLUMN \`cta_label\` VARCHAR(80) NULL AFTER \`banner_alt_text\``],
        ['cta_url', `ALTER TABLE \`portal_notifications\` ADD COLUMN \`cta_url\` VARCHAR(500) NULL AFTER \`cta_label\``],
      ];
      for (const [colName, alterSql] of alterColumns) {
        if (!existingCols.has(colName)) {
          await tenantClient.$executeRawUnsafe(alterSql);
        }
      }

      // Migración idempotente de columnas de branding en portal_configs para tenants existentes
      const existingCfgColsRows = await tenantClient.$queryRawUnsafe(`
        SELECT COLUMN_NAME
        FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'portal_configs'
      `);
      const existingCfgCols = new Set(
        (existingCfgColsRows || []).map((r) => String(r.COLUMN_NAME || r.column_name || '').toLowerCase())
      );
      const alterCfgColumns = [
        ['branding_json', `ALTER TABLE \`portal_configs\` ADD COLUMN \`branding_json\` JSON NULL AFTER \`portal_welcome_note\``],
        ['logo_stored_path', `ALTER TABLE \`portal_configs\` ADD COLUMN \`logo_stored_path\` VARCHAR(500) NULL AFTER \`branding_json\``],
        ['logo_mime_type', `ALTER TABLE \`portal_configs\` ADD COLUMN \`logo_mime_type\` VARCHAR(100) NULL AFTER \`logo_stored_path\``],
        ['logo_hash_sha256', `ALTER TABLE \`portal_configs\` ADD COLUMN \`logo_hash_sha256\` VARCHAR(64) NULL AFTER \`logo_mime_type\``],
      ];
      for (const [colName, alterSql] of alterCfgColumns) {
        if (!existingCfgCols.has(colName)) {
          await tenantClient.$executeRawUnsafe(alterSql);
        }
      }

      // Migración idempotente de required_document_type_id en portal_document_submissions
      const existingSubColsRows = await tenantClient.$queryRawUnsafe(`
        SELECT COLUMN_NAME
        FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'portal_document_submissions'
      `);
      const existingSubCols = new Set(
        (existingSubColsRows || []).map((r) => String(r.COLUMN_NAME || r.column_name || '').toLowerCase())
      );
      if (!existingSubCols.has('required_document_type_id')) {
        await tenantClient.$executeRawUnsafe(
          `ALTER TABLE \`portal_document_submissions\` ADD COLUMN \`required_document_type_id\` VARCHAR(191) NULL AFTER \`employee_id\``
        );
      }
      try {
        const existingSubIdx = await tenantClient.$queryRawUnsafe(`
          SELECT INDEX_NAME
          FROM INFORMATION_SCHEMA.STATISTICS
          WHERE TABLE_SCHEMA = DATABASE()
            AND TABLE_NAME = 'portal_document_submissions'
            AND INDEX_NAME = 'idx_portal_doc_emp_req_status'
        `);
        if (!Array.isArray(existingSubIdx) || existingSubIdx.length === 0) {
          await tenantClient.$executeRawUnsafe(
            `CREATE INDEX \`idx_portal_doc_emp_req_status\` ON \`portal_document_submissions\` (\`employee_id\`, \`required_document_type_id\`, \`status\`)`
          );
        }
      } catch (_) {}

      // FK idempotente required_document_type_id -> required_document_types(id) ON DELETE SET NULL (ALT-05)
      try {
        const reqTableRows = await tenantClient.$queryRawUnsafe(`
          SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'required_document_types'
          LIMIT 1
        `);
        if (Array.isArray(reqTableRows) && reqTableRows.length > 0) {
          const fkRows = await tenantClient.$queryRawUnsafe(`
            SELECT CONSTRAINT_NAME FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'portal_document_submissions'
              AND CONSTRAINT_TYPE = 'FOREIGN KEY'
              AND CONSTRAINT_NAME = 'fk_portal_doc_req_type'
            LIMIT 1
          `);
          if (!Array.isArray(fkRows) || fkRows.length === 0) {
            await tenantClient.$executeRawUnsafe(`
              UPDATE \`portal_document_submissions\`
              SET \`required_document_type_id\` = NULL
              WHERE \`required_document_type_id\` IS NOT NULL
                AND \`required_document_type_id\` NOT IN (SELECT \`id\` FROM \`required_document_types\`)
            `);
            await tenantClient.$executeRawUnsafe(`
              ALTER TABLE \`portal_document_submissions\`
              ADD CONSTRAINT \`fk_portal_doc_req_type\`
              FOREIGN KEY (\`required_document_type_id\`) REFERENCES \`required_document_types\`(\`id\`)
              ON DELETE SET NULL ON UPDATE CASCADE
            `);
          }
        }
      } catch (_) {}

      const existingCfg = await tenantClient.portalConfig.findFirst();
      if (!existingCfg) {
        await tenantClient.portalConfig.create({
          data: {
            id: crypto.randomUUID(),
            autoInviteOnHire: true,
            autoPublishOnClose: false,
            postTerminationDays: 90,
            legalNoticeText: DEFAULT_LEGAL_NOTICE_TEXT,
          },
        });
      }
      return true;
    } catch (err) {
      console.warn('Aviso al verificar esquema del Portal del Personal:', err.message);
      return false;
    }
  });
}
