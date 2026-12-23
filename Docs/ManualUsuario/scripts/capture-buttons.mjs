import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { chromium } = require('../../../node_modules/playwright/index.js');

const ROOT_DIR = path.resolve(import.meta.dirname, '../../..');
const OUT_DIR = path.resolve(ROOT_DIR, 'Docs/ManualUsuario/public/img/buttons');
const BASE_URL = process.env.MANUAL_APP_URL || 'http://localhost:3000';

/**
 * Catálogo completo de botones reales del sistema Nómina Activa.
 * Cada entrada renderiza el HTML + clases reales sobre los CSS servidos por localhost:3000.
 */
export const BUTTON_CATALOG = [
  // === NAVBAR, OFFCANVAS Y ACCESO ===
  {
    slug: 'btn-open-contextual-manual',
    darkBg: true,
    html: `<button type="button" class="btn btn-sm btn-outline-light d-flex align-items-center gap-1 text-nowrap"><i class="ti ti-help-circle"></i><span>Ayuda</span></button>`,
  },
  {
    slug: 'btn-manual-nav-home',
    html: `<button type="button" class="btn manual-header-btn"><i class="ti ti-home"></i></button>`,
  },
  {
    slug: 'btn-manual-nav-errors',
    html: `<button type="button" class="btn manual-header-btn"><i class="ti ti-lifebuoy"></i></button>`,
  },
  {
    slug: 'btn-manual-sync-context',
    html: `<button type="button" class="btn manual-header-btn"><i class="ti ti-target-arrow"></i></button>`,
  },
  {
    slug: 'btn-manual-open-new-tab',
    html: `<a href="#" class="btn manual-header-btn"><i class="ti ti-external-link"></i></a>`,
  },
  {
    slug: 'active-company-btn',
    darkBg: true,
    html: `<button class="btn company-selector-btn-luxury dropdown-toggle company-selector-btn" type="button"><i class="ti ti-building me-1"></i> Empresa Demo S.A.</button>`,
  },
  {
    slug: 'btn-login-submit',
    html: `<button type="button" style="display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:12px 24px;border-radius:8px;background:#14854E;color:#FFFFFF;font-family:'Plus Jakarta Sans','Inter',sans-serif;font-weight:700;font-size:15px;border:1.5px solid #14854E;">Iniciar Sesión</button>`,
  },
  {
    slug: 'btn-login-toggle-password',
    html: `<button type="button" style="width:36px;height:36px;display:inline-flex;align-items:center;justify-content:center;border:1px solid #E2E8F0;border-radius:4px;background:#FFFFFF;color:#4A5568;font-size:18px;"><i class="ti ti-eye"></i></button>`,
  },
  {
    slug: 'btn-register-submit',
    html: `<button type="button" class="btn btn-primary px-4">Crear Cuenta</button>`,
  },
  {
    slug: 'btn-landing-start',
    html: `<button type="button" style="display:inline-flex;align-items:center;gap:8px;min-height:40px;padding:8px 20px;border-radius:8px;background:#14854E;color:#FFFFFF;font-family:'Plus Jakarta Sans','Inter',sans-serif;font-weight:700;font-size:14px;border:1.5px solid #14854E;">Solicitar una demo</button>`,
  },
  {
    slug: 'btn-landing-login',
    html: `<a href="#" style="display:inline-flex;align-items:center;min-height:40px;padding:8px 12px;border-radius:4px;background:#FFFFFF;color:#4A5568;font-family:'Inter',sans-serif;font-weight:600;font-size:14px;text-decoration:none;">Ingresar</a>`,
  },
  {
    slug: 'btn-landing-explore',
    html: `<a href="#" style="display:inline-flex;align-items:center;min-height:48px;padding:12px 28px;border-radius:8px;background:#FFFFFF;color:#0F1E36;font-family:'Plus Jakarta Sans','Inter',sans-serif;font-weight:700;font-size:15px;text-decoration:none;border:1.5px solid #CBD5E1;">Ver cómo funciona</a>`,
  },
  {
    slug: 'btn-landing-demo-cta',
    darkBg: true,
    html: `<button type="button" style="display:inline-flex;align-items:center;min-height:48px;padding:12px 28px;border-radius:8px;background:#42B883;color:#0F1E36;font-family:'Plus Jakarta Sans','Inter',sans-serif;font-weight:700;font-size:15px;border:1.5px solid #42B883;">Agendar mi demo gratuita</button>`,
  },

  // === DASHBOARD Y ADMINISTRACIÓN (core-views.html + admin.view.js) ===
  {
    slug: 'dash-go-payroll',
    html: `<button type="button" class="dash-card-action-btn btn-action-payroll"><i class="ti ti-calculator"></i> Ingresar a Liquidación de Sueldos</button>`,
  },
  {
    slug: 'dash-go-personnel',
    html: `<button type="button" class="dash-card-action-btn btn-action-personnel"><i class="ti ti-users"></i> Gestionar Personal y Nómina</button>`,
  },
  {
    slug: 'dash-side-company',
    html: `<button type="button" class="btn-sidebar-action" style="width:240px;"><i class="ti ti-edit"></i> Configurar Datos de Empresa</button>`,
  },
  {
    slug: 'dash-side-users',
    html: `<button type="button" class="btn-sidebar-action" style="width:240px;"><i class="ti ti-user-plus"></i> Administrar Colaboradores</button>`,
  },
  {
    slug: 'dash-side-manual',
    html: `<button type="button" class="btn-sidebar-action" style="width:240px;"><i class="ti ti-book-2"></i> Abrir Manual de Usuario</button>`,
  },
  {
    slug: 'dash-side-settlement-guide',
    html: `<button type="button" class="btn-sidebar-action" style="width:240px;"><i class="ti ti-calculator"></i> Guía de Liquidación y Cierre</button>`,
  },
  {
    slug: 'dash-side-errors',
    html: `<button type="button" class="btn-sidebar-action" style="width:240px;"><i class="ti ti-lifebuoy"></i> Errores Frecuentes</button>`,
  },
  {
    slug: 'adm-new-company',
    html: `<button type="button" class="adm-btn-primary"><i class="ti ti-plus"></i> Nueva Empresa</button>`,
  },
  {
    slug: 'adm-new-user',
    html: `<button type="button" class="adm-btn-primary"><i class="ti ti-user-plus"></i> Nuevo Colaborador</button>`,
  },
  {
    slug: 'adm-back-companies',
    html: `<button type="button" class="adm-btn-secondary"><i class="ti ti-arrow-left"></i> Volver a Empresas</button>`,
  },
  {
    slug: 'adm-clear-clae',
    html: `<button type="button" class="adm-btn-secondary" title="Limpiar selección"><i class="ti ti-x"></i></button>`,
  },
  {
    slug: 'adm-tab-prev',
    html: `<button type="button" class="adm-btn-secondary"><i class="ti ti-arrow-left"></i> Anterior</button>`,
  },
  {
    slug: 'adm-tab-next',
    html: `<button type="button" class="adm-btn-secondary">Siguiente <i class="ti ti-arrow-right"></i></button>`,
  },
  {
    slug: 'adm-save-profile',
    html: `<button type="button" class="adm-btn-primary"><i class="ti ti-device-floppy"></i> Guardar Datos de la Empresa</button>`,
  },
  {
    slug: 'adm-save-user',
    html: `<button type="button" class="adm-btn-primary"><i class="ti ti-device-floppy"></i> Guardar Colaborador</button>`,
  },
  {
    slug: 'adm-cancel',
    html: `<button type="button" class="adm-btn-secondary">Cancelar</button>`,
  },
  {
    slug: 'adm-copy-cuit',
    html: `<button type="button" class="adm-copy-btn"><i class="ti ti-copy"></i></button>`,
  },
  {
    slug: 'adm-select-company',
    html: `<button type="button" class="adm-action-btn adm-action-btn-primary"><i class="ti ti-check"></i> Activar</button>`,
  },
  {
    slug: 'adm-open-profile',
    html: `<button type="button" class="adm-action-btn"><i class="ti ti-file-text"></i> Ficha</button>`,
  },
  {
    slug: 'adm-more-actions',
    html: `<button type="button" class="adm-action-icon-btn"><i class="ti ti-dots-vertical"></i></button>`,
  },
  {
    slug: 'adm-edit-user',
    html: `<button type="button" class="adm-action-btn adm-action-btn-primary"><i class="ti ti-edit"></i> Editar</button>`,
  },
  {
    slug: 'adm-toggle-user',
    html: `<button type="button" class="adm-action-icon-btn"><i class="ti ti-user-off"></i></button>`,
  },
  {
    slug: 'adm-delete-user',
    html: `<button type="button" class="adm-action-icon-btn adm-action-btn-danger"><i class="ti ti-trash"></i></button>`,
  },

  // === PERSONAL Y DISCIPLINARIO ===
  {
    slug: 'pers-import-employees-icon',
    html: `<button type="button" class="btn-pers-icon"><i class="ti ti-file-spreadsheet"></i></button>`,
  },
  {
    slug: 'pers-new-employee',
    html: `<button type="button" class="btn-pers-primary"><i class="ti ti-user-plus"></i> Nuevo Legajo</button>`,
  },
  {
    slug: 'pers-edit-employee',
    html: `<button type="button" class="pers-action-btn pers-action-btn-edit"><i class="ti ti-edit"></i></button>`,
  },
  {
    slug: 'pers-delete-employee',
    html: `<button type="button" class="pers-action-btn pers-action-btn-delete"><i class="ti ti-user-x"></i></button>`,
  },
  {
    slug: 'pers-import-outline',
    html: `<button type="button" class="btn-pers-outline"><i class="ti ti-file-spreadsheet"></i> Importar</button>`,
  },
  {
    slug: 'pers-new-department',
    html: `<button type="button" class="btn-pers-primary"><i class="ti ti-plus"></i> Nuevo Sector</button>`,
  },
  {
    slug: 'pers-new-job-position',
    html: `<button type="button" class="btn-pers-primary"><i class="ti ti-plus"></i> Nuevo Puesto</button>`,
  },
  {
    slug: 'pers-new-work-shift',
    html: `<button type="button" class="btn-pers-primary"><i class="ti ti-plus"></i> Nueva Jornada</button>`,
  },
  {
    slug: 'pers-new-health-insurance',
    html: `<button type="button" class="btn-pers-primary"><i class="ti ti-plus"></i> Nueva Obra Social</button>`,
  },
  {
    slug: 'pers-new-union',
    html: `<button type="button" class="btn-pers-primary"><i class="ti ti-plus"></i> Nuevo Sindicato</button>`,
  },
  {
    slug: 'pers-new-mutual',
    html: `<button type="button" class="btn-pers-primary"><i class="ti ti-plus"></i> Nueva Mutual</button>`,
  },
  {
    slug: 'pers-new-kinship',
    html: `<button type="button" class="btn-pers-primary"><i class="ti ti-plus"></i> Nuevo Parentesco</button>`,
  },
  {
    slug: 'pers-new-disc-inc-type',
    html: `<button type="button" class="btn-pers-primary"><i class="ti ti-plus"></i> Nuevo Tipo de Incidente</button>`,
  },
  {
    slug: 'pers-new-disc-sanc-type',
    html: `<button type="button" class="btn-pers-primary"><i class="ti ti-plus"></i> Nuevo Tipo de Sanción</button>`,
  },
  {
    slug: 'pers-new-disc-inc',
    html: `<button type="button" class="btn-pers-primary"><i class="ti ti-plus"></i> Nuevo Incidente</button>`,
  },
  {
    slug: 'pers-new-disc-sanc',
    html: `<button type="button" class="btn-pers-primary"><i class="ti ti-plus"></i> Nueva Sanción</button>`,
  },
  {
    slug: 'pers-disc-emit',
    html: `<button type="button" class="btn-pers-primary"><i class="ti ti-player-play"></i> Emitir</button>`,
  },
  {
    slug: 'pers-row-filter-users',
    html: `<button type="button" class="btn btn-sm btn-outline-teal py-0 px-2"><i class="ti ti-users me-1"></i><strong>12</strong> empleados</button>`,
  },
  {
    slug: 'pers-row-edit',
    html: `<button type="button" class="btn btn-sm btn-outline-primary"><i class="ti ti-edit me-1"></i>Editar</button>`,
  },
  {
    slug: 'pers-row-delete',
    html: `<button type="button" class="btn btn-sm btn-outline-danger"><i class="ti ti-trash"></i></button>`,
  },
  {
    slug: 'pers-upload-photo',
    html: `<button type="button" class="btn btn-sm btn-ghost-secondary px-1 py-0"><i class="ti ti-upload"></i> Subir</button>`,
  },
  {
    slug: 'pers-remove-photo',
    html: `<button type="button" class="btn btn-sm btn-ghost-danger px-1 py-0"><i class="ti ti-trash"></i></button>`,
  },
  {
    slug: 'pers-suggest-cuil',
    html: `<button type="button" class="btn btn-link btn-sm p-0 text-teal"><i class="ti ti-wand me-1"></i>Sugerir por DNI</button>`,
  },
  {
    slug: 'pers-suggest-cuil-m',
    html: `<button type="button" class="btn btn-link btn-sm p-0 text-teal">Sugerir M (20)</button>`,
  },
  {
    slug: 'pers-suggest-cuil-f',
    html: `<button type="button" class="btn btn-link btn-sm p-0 text-teal">Sugerir F (27)</button>`,
  },
  {
    slug: 'pers-refresh-map',
    html: `<button type="button" class="btn btn-sm btn-outline-secondary py-0 px-2"><i class="ti ti-refresh me-1"></i>Actualizar</button>`,
  },
  {
    slug: 'pers-view-maps',
    html: `<a href="#" class="btn btn-sm btn-outline-teal py-0 px-2"><i class="ti ti-external-link me-1"></i>Ver en Maps</a>`,
  },
  {
    slug: 'pers-manage-kinships',
    html: `<button type="button" class="btn btn-sm btn-outline-teal"><i class="ti ti-settings me-1"></i>Administrar Parentescos</button>`,
  },
  {
    slug: 'pers-add-relative',
    html: `<button type="button" class="btn btn-sm btn-personnel"><i class="ti ti-user-plus me-1"></i>Agregar Familiar</button>`,
  },
  {
    slug: 'pers-career-add-hito',
    html: `<button type="button" class="btn btn-outline-teal btn-sm"><i class="ti ti-plus me-1"></i>Hito Histórico</button>`,
  },
  {
    slug: 'pers-career-pdf-art80',
    html: `<button type="button" class="btn btn-outline-danger btn-sm"><i class="ti ti-file-type-pdf me-1"></i>PDF A4 (Art. 80)</button>`,
  },
  {
    slug: 'pers-career-void-hito',
    html: `<button type="button" class="btn btn-outline-danger btn-sm btn-icon"><i class="ti ti-ban"></i></button>`,
  },
  {
    slug: 'pers-save-employee',
    html: `<button type="button" class="btn btn-personnel"><i class="ti ti-device-floppy me-1"></i>Guardar Legajo</button>`,
  },
  {
    slug: 'pers-save-department',
    html: `<button type="button" class="btn btn-personnel"><i class="ti ti-device-floppy me-1"></i>Guardar Sector</button>`,
  },
  {
    slug: 'pers-save-work-shift',
    html: `<button type="button" class="btn btn-personnel"><i class="ti ti-device-floppy me-1"></i>Guardar Jornada</button>`,
  },
  {
    slug: 'pers-sync-shift-totals',
    html: `<button type="button" class="btn btn-sm btn-outline-primary py-0 px-2"><i class="ti ti-refresh me-1"></i>Recalcular desde Diagrama</button>`,
  },
  {
    slug: 'pers-shift-template-dropdown',
    html: `<button type="button" class="btn btn-sm btn-outline-teal dropdown-toggle py-0 px-2"><i class="ti ti-wand me-1"></i>Cargar Plantilla Rápida</button>`,
  },
  {
    slug: 'pers-add-cycle-day',
    html: `<button type="button" class="btn btn-sm btn-outline-secondary py-0 px-2"><i class="ti ti-plus me-1"></i>Añadir Día al Ciclo</button>`,
  },
  {
    slug: 'pers-save-job-position',
    html: `<button type="button" class="btn btn-personnel"><i class="ti ti-device-floppy me-1"></i>Guardar Puesto</button>`,
  },
  {
    slug: 'pers-change-cct',
    html: `<button type="button" class="btn btn-sm btn-outline-indigo py-0 px-2 text-nowrap"><i class="ti ti-x me-1"></i>Cambiar</button>`,
  },
  {
    slug: 'pers-change-category',
    html: `<button type="button" class="btn btn-sm btn-outline-teal py-0 px-2 text-nowrap"><i class="ti ti-x me-1"></i>Cambiar</button>`,
  },
  {
    slug: 'pers-save-health-insurance',
    html: `<button type="button" class="btn btn-personnel"><i class="ti ti-device-floppy me-1"></i>Guardar Obra Social</button>`,
  },
  {
    slug: 'pers-save-union',
    html: `<button type="button" class="btn btn-personnel"><i class="ti ti-device-floppy me-1"></i>Guardar Sindicato</button>`,
  },
  {
    slug: 'pers-save-mutual',
    html: `<button type="button" class="btn btn-personnel"><i class="ti ti-device-floppy me-1"></i>Guardar Mutual</button>`,
  },
  {
    slug: 'pers-save-kinship',
    html: `<button type="button" class="btn btn-personnel"><i class="ti ti-device-floppy me-1"></i>Guardar Parentesco</button>`,
  },
  {
    slug: 'pers-save-relative',
    html: `<button type="button" class="btn btn-personnel"><i class="ti ti-check me-1"></i>Confirmar Familiar</button>`,
  },
  {
    slug: 'pers-save-employee-concept',
    html: `<button type="button" class="btn btn-personnel"><i class="ti ti-check me-1"></i>Guardar Asignación</button>`,
  },
  {
    slug: 'pers-download-template-xlsx',
    html: `<button type="button" class="btn btn-sm btn-outline-teal"><i class="ti ti-download me-1"></i>Descargar Plantilla (.xlsx)</button>`,
  },
  {
    slug: 'pers-confirm-import',
    html: `<button type="button" class="btn btn-personnel"><i class="ti ti-upload me-1"></i>Confirmar e Importar</button>`,
  },
  {
    slug: 'pers-accept-summary',
    html: `<button type="button" class="btn btn-personnel"><i class="ti ti-check me-1"></i>Aceptar</button>`,
  },
  {
    slug: 'disc-icon-edit',
    html: `<button type="button" class="btn btn-sm btn-icon btn-outline-teal"><i class="ti ti-edit"></i></button>`,
  },
  {
    slug: 'disc-att-badge',
    html: `<button type="button" class="btn btn-xs btn-outline-teal"><i class="ti ti-paperclip me-1"></i>2 adj.</button>`,
  },
  {
    slug: 'disc-add-file',
    html: `<button type="button" class="btn btn-outline-teal btn-sm"><i class="ti ti-upload me-1"></i>Adjuntar Fotos / PDF</button>`,
  },
  {
    slug: 'disc-save-inc-type',
    html: `<button type="button" class="btn btn-personnel"><i class="ti ti-device-floppy me-1"></i>Guardar Tipo de Incidente</button>`,
  },
  {
    slug: 'disc-save-sanc-type',
    html: `<button type="button" class="btn btn-personnel"><i class="ti ti-device-floppy me-1"></i>Guardar Tipo de Sanción</button>`,
  },
  {
    slug: 'disc-save-incident',
    html: `<button type="button" class="btn btn-personnel"><i class="ti ti-device-floppy me-1"></i>Guardar Incidente</button>`,
  },
  {
    slug: 'disc-save-sanction',
    html: `<button type="button" class="btn btn-personnel"><i class="ti ti-device-floppy me-1"></i>Guardar Sanción</button>`,
  },

  // === ESCALAS, NOVEDADES, SIMULADOR Y EMBARGOS ===
  {
    slug: 'pay-scale-retroactive',
    html: `<button type="button" class="btn btn-outline-purple btn-sm btn-icon"><i class="ti ti-history"></i></button>`,
  },
  {
    slug: 'pay-scale-mass-increase',
    html: `<button type="button" class="btn btn-outline-teal btn-sm btn-icon"><i class="ti ti-trending-up"></i></button>`,
  },
  {
    slug: 'pay-icon-plus',
    html: `<button type="button" class="btn btn-payroll btn-sm btn-icon"><i class="ti ti-plus"></i></button>`,
  },
  {
    slug: 'pay-save-salary-scale',
    html: `<button type="button" class="btn btn-payroll fw-bold"><i class="ti ti-device-floppy me-1"></i>Guardar Nómina</button>`,
  },
  {
    slug: 'pay-scale-quitar-cct',
    html: `<button type="button" class="btn btn-sm btn-outline-indigo py-0 px-2 text-nowrap"><i class="ti ti-x me-1"></i>Quitar</button>`,
  },
  {
    slug: 'pay-preview-mass-increase',
    html: `<button type="button" class="btn btn-primary btn-sm px-3"><i class="ti ti-eye me-1"></i>Previsualizar Impacto</button>`,
  },
  {
    slug: 'pay-apply-mass-increase',
    html: `<button type="button" class="btn btn-payroll px-4"><i class="ti ti-check me-1"></i>Confirmar y Aplicar Aumento Masivo</button>`,
  },
  {
    slug: 'pay-mass-scale-items',
    html: `<button type="button" class="btn btn-sm btn-outline-secondary text-nowrap"><i class="ti ti-checklist me-1"></i>Elegir ítems puntuales</button>`,
  },
  {
    slug: 'pay-mass-scale-add-period',
    html: `<button type="button" class="btn btn-sm btn-payroll fw-bold"><i class="ti ti-plus me-1"></i>Agregar período</button>`,
  },
  {
    slug: 'pay-mass-scale-preview',
    html: `<button type="button" class="btn btn-outline-teal fw-bold"><i class="ti ti-eye me-1"></i>Previsualizar</button>`,
  },
  {
    slug: 'pay-mass-scale-apply',
    html: `<button type="button" class="btn btn-teal fw-bold"><i class="ti ti-check me-1"></i>Confirmar y Aplicar Aumento Masivo</button>`,
  },
  {
    slug: 'nov-simulate-icon',
    html: `<button type="button" class="btn btn-outline-success btn-sm btn-icon"><i class="ti ti-receipt"></i></button>`,
  },
  {
    slug: 'nov-excel-icon',
    html: `<button type="button" class="btn btn-outline-success btn-sm btn-icon"><i class="ti ti-file-spreadsheet"></i></button>`,
  },
  {
    slug: 'nov-cct-icon',
    html: `<button type="button" class="btn btn-outline-primary btn-sm btn-icon"><i class="ti ti-certificate"></i></button>`,
  },
  {
    slug: 'nov-add-user-icon',
    html: `<button type="button" class="btn btn-payroll btn-sm btn-icon"><i class="ti ti-user-plus"></i></button>`,
  },
  {
    slug: 'nov-import-matrix-icon',
    html: `<button type="button" class="btn btn-outline-success btn-sm btn-icon"><i class="ti ti-file-import"></i></button>`,
  },
  {
    slug: 'nov-batch-sheet-icon',
    html: `<button type="button" class="btn btn-outline-primary btn-sm btn-icon"><i class="ti ti-table-shortcut"></i></button>`,
  },
  {
    slug: 'nov-row-lock',
    html: `<button type="button" class="btn btn-sm btn-icon btn-ghost-secondary" disabled><i class="ti ti-lock"></i></button>`,
  },
  {
    slug: 'nov-row-edit',
    html: `<button type="button" class="btn btn-sm btn-icon btn-ghost-primary"><i class="ti ti-edit"></i></button>`,
  },
  {
    slug: 'nov-row-del',
    html: `<button type="button" class="btn btn-sm btn-icon btn-ghost-danger"><i class="ti ti-trash"></i></button>`,
  },
  {
    slug: 'nov-save-persistent',
    html: `<button type="button" class="btn btn-payroll"><i class="ti ti-device-floppy me-1"></i>Guardar Concepto</button>`,
  },
  {
    slug: 'nov-save-period',
    html: `<button type="button" class="btn btn-payroll"><i class="ti ti-device-floppy me-1"></i>Guardar Novedad</button>`,
  },
  {
    slug: 'nov-pers-excel-template',
    html: `<button type="button" class="btn btn-outline-success btn-sm text-nowrap"><i class="ti ti-download me-1"></i>Descargar Plantilla (.xlsx)</button>`,
  },
  {
    slug: 'nov-pers-excel-submit',
    html: `<button type="button" class="btn btn-success"><i class="ti ti-upload me-1"></i>Procesar e Importar Novedades</button>`,
  },
  {
    slug: 'nov-pers-cct-submit',
    html: `<button type="button" class="btn btn-primary"><i class="ti ti-check me-1"></i>Asignar a Colaboradores</button>`,
  },
  {
    slug: 'nov-matrix-template',
    html: `<button type="button" class="btn btn-sm btn-outline-success text-nowrap"><i class="ti ti-file-download me-1"></i>Descargar Plantilla .xlsx</button>`,
  },
  {
    slug: 'nov-matrix-import-submit',
    html: `<button type="button" class="btn btn-success"><i class="ti ti-upload me-1"></i>Importar al Período</button>`,
  },
  {
    slug: 'nov-batch-carryover',
    html: `<button type="button" class="btn btn-outline-indigo btn-sm text-nowrap"><i class="ti ti-copy me-1"></i>Copiar de período anterior</button>`,
  },
  {
    slug: 'nov-batch-undo',
    html: `<button type="button" class="btn btn-outline-secondary btn-sm text-nowrap"><i class="ti ti-arrow-back-up me-1"></i>Deshacer</button>`,
  },
  {
    slug: 'nov-batch-clear-zeros',
    html: `<button type="button" class="btn btn-outline-secondary btn-sm text-nowrap"><i class="ti ti-eraser me-1"></i>Limpiar Campos Vacíos</button>`,
  },
  {
    slug: 'nov-batch-save',
    html: `<button type="button" class="btn btn-primary"><i class="ti ti-device-floppy me-1"></i>Guardar Lote de Novedades</button>`,
  },
  {
    slug: 'nov-carryover-apply',
    html: `<button type="button" class="btn btn-indigo"><i class="ti ti-check me-1"></i>Aplicar a la Planilla (Borrador)</button>`,
  },
  {
    slug: 'sim-whatif-reset',
    html: `<button type="button" class="btn btn-sm btn-outline-secondary py-0 px-2"><i class="ti ti-refresh me-1"></i>Restablecer</button>`,
  },
  {
    slug: 'sim-whatif-add',
    html: `<button type="button" class="btn btn-sm btn-outline-teal"><i class="ti ti-plus me-1"></i>Aplicar What-If</button>`,
  },
  {
    slug: 'sim-recalculate',
    html: `<button type="button" class="btn btn-teal"><i class="ti ti-refresh"></i></button>`,
  },
  {
    slug: 'sim-print-draft',
    html: `<button type="button" class="btn btn-outline-dark"><i class="ti ti-printer me-1"></i>Imprimir Borrador A4</button>`,
  },
  {
    slug: 'sim-persist-real',
    html: `<button type="button" class="btn btn-success"><i class="ti ti-device-floppy me-1"></i>Aplicar y Guardar Recibo Real</button>`,
  },
  {
    slug: 'sim-go-settle',
    html: `<button type="button" class="btn btn-primary"><i class="ti ti-calculator me-1"></i>Ir a Liquidar este Empleado</button>`,
  },
  {
    slug: 'embargo-row-pause',
    html: `<button type="button" class="ui-row-btn ui-row-btn--warn"><i class="ti ti-player-pause"></i></button>`,
  },
  {
    slug: 'embargo-row-resume',
    html: `<button type="button" class="ui-row-btn ui-row-btn--success"><i class="ti ti-player-play"></i></button>`,
  },
  {
    slug: 'embargo-row-history',
    html: `<button type="button" class="ui-row-btn"><i class="ti ti-history"></i></button>`,
  },
  {
    slug: 'embargo-autocomplete',
    html: `<button type="button" class="btn btn-outline-primary btn-sm py-0 px-2"><i class="ti ti-wand me-1"></i>Autocompletar similares</button>`,
  },
  {
    slug: 'embargo-save',
    html: `<button type="button" class="btn btn-payroll"><i class="ti ti-device-floppy me-1"></i>Guardar Embargo</button>`,
  },
  {
    slug: 'embargo-print-history',
    html: `<button type="button" class="btn btn-outline-primary btn-sm text-nowrap"><i class="ti ti-printer me-1"></i>Imprimir Informe PDF</button>`,
  },

  // === PERÍODOS, LIQUIDACIÓN, CIERRE, RETROACTIVOS, VARIACIONES, RECIBOS Y BANCOS ===
  {
    slug: 'period-new-fiscal',
    html: `<button type="button" class="btn btn-outline-secondary btn-sm btn-icon"><i class="ti ti-calendar-plus"></i></button>`,
  },
  {
    slug: 'period-close-fiscal',
    html: `<button type="button" class="btn btn-outline-danger btn-sm btn-icon"><i class="ti ti-lock-check"></i></button>`,
  },
  {
    slug: 'period-closing-audits',
    html: `<button type="button" class="btn btn-outline-info btn-sm btn-icon"><i class="ti ti-shield-check"></i></button>`,
  },
  {
    slug: 'period-toggle-all',
    html: `<button type="button" class="btn btn-sm btn-ghost-secondary p-0 px-1"><i class="ti ti-chevrons-down"></i></button>`,
  },
  {
    slug: 'period-fiscal-bank',
    html: `<button type="button" class="btn btn-sm period-fiscal-action-btn"><i class="ti ti-building-bank"></i></button>`,
  },
  {
    slug: 'period-fiscal-variance',
    html: `<button type="button" class="btn btn-sm period-fiscal-action-btn"><i class="ti ti-activity"></i></button>`,
  },
  {
    slug: 'period-fiscal-summary',
    html: `<button type="button" class="btn btn-sm period-fiscal-action-btn"><i class="ti ti-file-analytics"></i></button>`,
  },
  {
    slug: 'period-row-final',
    html: `<button type="button" class="btn btn-sm period-row-action-btn period-row-action-btn--danger"><i class="ti ti-scale"></i></button>`,
  },
  {
    slug: 'period-row-calc',
    html: `<button type="button" class="btn btn-sm period-row-action-btn"><i class="ti ti-calculator"></i></button>`,
  },
  {
    slug: 'period-row-slips',
    html: `<button type="button" class="btn btn-sm period-row-action-btn"><i class="ti ti-receipt-2"></i></button>`,
  },
  {
    slug: 'period-row-bank',
    html: `<button type="button" class="btn btn-sm period-row-action-btn"><i class="ti ti-building-bank"></i></button>`,
  },
  {
    slug: 'period-row-variance',
    html: `<button type="button" class="btn btn-sm period-row-action-btn"><i class="ti ti-activity"></i></button>`,
  },
  {
    slug: 'period-row-summary',
    html: `<button type="button" class="btn btn-sm period-row-action-btn"><i class="ti ti-file-analytics"></i></button>`,
  },
  {
    slug: 'period-row-close',
    html: `<button type="button" class="btn btn-sm period-row-action-btn period-row-action-btn--warning"><i class="ti ti-lock-check"></i></button>`,
  },
  {
    slug: 'period-save-fiscal',
    html: `<button type="button" class="btn btn-success"><i class="ti ti-check me-1"></i>Habilitar Período</button>`,
  },
  {
    slug: 'period-save-payroll',
    html: `<button type="button" class="btn btn-payroll"><i class="ti ti-check me-1"></i>Crear Liquidación</button>`,
  },
  {
    slug: 'close-open-variance',
    html: `<button type="button" class="btn btn-sm btn-outline-purple text-nowrap"><i class="ti ti-zoom-check me-1"></i>Abrir Tablero Comparador</button>`,
  },
  {
    slug: 'close-apply-default-reason',
    html: `<button type="button" class="btn btn-outline-danger text-nowrap"><i class="ti ti-copy-check me-1"></i>Aplicar a filas sin motivo</button>`,
  },
  {
    slug: 'close-confirm-btn',
    html: `<button type="button" class="btn btn-danger"><i class="ti ti-lock-check me-1"></i>Confirmar Cierre Definitivo</button>`,
  },
  {
    slug: 'retro-calc-preview',
    html: `<button type="button" class="btn btn-purple btn-sm fw-bold"><i class="ti ti-calculator me-1"></i>Calcular Preview</button>`,
  },
  {
    slug: 'retro-apply',
    html: `<button type="button" class="btn btn-payroll fw-bold"><i class="ti ti-check me-1"></i>Aplicar Novedades a Liquidación Destino</button>`,
  },
  {
    slug: 'retro-confirm-ignore',
    html: `<button type="button" class="btn btn-warning fw-bold text-dark"><i class="ti ti-alert-triangle me-1"></i>Confirmar Omisión bajo mi Responsabilidad</button>`,
  },
  {
    slug: 'retro-cancel-ignore',
    html: `<button type="button" class="btn btn-outline-secondary"><i class="ti ti-arrow-back-up me-1"></i>Volver e Incluir Egresados</button>`,
  },
  {
    slug: 'variance-reload',
    html: `<button type="button" class="btn btn-sm btn-purple text-nowrap"><i class="ti ti-refresh me-1"></i>Auditar</button>`,
  },
  {
    slug: 'variance-export-excel',
    html: `<button type="button" class="btn btn-outline-success btn-sm"><i class="ti ti-file-spreadsheet me-1"></i>Exportar Excel (3 Hojas)</button>`,
  },
  {
    slug: 'variance-print-a4',
    html: `<button type="button" class="btn btn-outline-danger btn-sm"><i class="ti ti-printer me-1"></i>Imprimir / PDF A4</button>`,
  },
  {
    slug: 'settlement-final-assistant',
    html: `<button type="button" class="btn btn-outline-danger btn-sm text-nowrap"><i class="ti ti-scale me-1"></i>Asistente Liquidación Final</button>`,
  },
  {
    slug: 'settlement-apply-final',
    html: `<button type="button" class="btn btn-danger"><i class="ti ti-check me-1"></i>Aplicar al Recibo y Calcular</button>`,
  },
  {
    slug: 'settlement-back',
    html: `<button type="button" class="btn btn-outline-secondary btn-sm text-nowrap"><i class="ti ti-arrow-left me-1"></i>Volver a Períodos y Liquidaciones</button>`,
  },
  {
    slug: 'settlement-omitted',
    html: `<button type="button" class="btn btn-outline-primary btn-sm py-0 px-2"><i class="ti ti-list-details me-1"></i>Ver Colaboradores Omitidos (0)</button>`,
  },
  {
    slug: 'settlement-calc-single',
    html: `<button type="button" class="btn btn-payroll"><i class="ti ti-calculator me-1"></i>Liquidar / Reliquidar Colaborador</button>`,
  },
  {
    slug: 'settlement-view-slip',
    html: `<button type="button" class="btn btn-outline-primary btn-sm"><i class="ti ti-file-text me-1"></i>Ver Recibo Completo</button>`,
  },
  {
    slug: 'settlement-batch-all',
    html: `<button type="button" class="btn btn-outline-secondary btn-sm"><i class="ti ti-checks me-1"></i>Todos</button>`,
  },
  {
    slug: 'settlement-batch-deselect',
    html: `<button type="button" class="btn btn-outline-secondary btn-sm">Desmarcar</button>`,
  },
  {
    slug: 'settlement-calc-batch',
    html: `<button type="button" class="btn btn-payroll shadow-sm"><i class="ti ti-calculator me-1"></i>Liquidar Selección</button>`,
  },
  {
    slug: 'settlement-calc-all',
    html: `<button type="button" class="btn btn-payroll px-4"><i class="ti ti-calculator me-2"></i>Iniciar Liquidación General</button>`,
  },
  {
    slug: 'settlement-confirm-general',
    html: `<button type="button" class="btn btn-payroll"><i class="ti ti-check me-1"></i>Iniciar</button>`,
  },
  {
    slug: 'slips-bank-accreditation',
    html: `<button type="button" class="btn btn-outline-teal btn-sm text-nowrap"><i class="ti ti-building-bank me-1"></i>Acreditación Bancaria</button>`,
  },
  {
    slug: 'slips-print-batch',
    html: `<button type="button" class="btn btn-outline-primary btn-sm text-nowrap"><i class="ti ti-printer me-1"></i>Imprimir Lote</button>`,
  },
  {
    slug: 'slip-row-view',
    html: `<button type="button" class="ui-row-btn"><i class="ti ti-eye"></i></button>`,
  },
  {
    slug: 'slip-row-audit',
    html: `<button type="button" class="ui-row-btn"><i class="ti ti-report-analytics"></i></button>`,
  },
  {
    slug: 'slip-row-edit-days',
    html: `<button type="button" class="btn btn-sm btn-icon btn-ghost-secondary"><i class="ti ti-pencil"></i></button>`,
  },
  {
    slug: 'slip-modal-print-pdf',
    html: `<button type="button" class="btn btn-primary btn-sm"><i class="ti ti-printer me-1"></i>Imprimir / Guardar en PDF</button>`,
  },
  {
    slug: 'bank-acc-reload',
    html: `<button type="button" class="btn btn-teal"><i class="ti ti-refresh"></i></button>`,
  },
  {
    slug: 'bank-acc-excel',
    html: `<button type="button" class="btn btn-outline-success btn-sm"><i class="ti ti-file-spreadsheet me-1"></i>Planilla Tesorería (Excel)</button>`,
  },
  {
    slug: 'bank-acc-pdf',
    html: `<button type="button" class="btn btn-outline-danger btn-sm"><i class="ti ti-printer me-1"></i>Planilla Tesorería (PDF A4)</button>`,
  },
  {
    slug: 'bank-acc-download-txt',
    html: `<button type="button" class="btn btn-teal fw-bold"><i class="ti ti-download me-1"></i>Descargar TXT Bancario</button>`,
  },
  {
    slug: 'bank-acc-include-emp',
    html: `<button type="button" class="btn btn-xs btn-outline-teal">Incluir</button>`,
  },
  {
    slug: 'summary-export-excel',
    html: `<button type="button" class="btn btn-outline-success btn-sm text-nowrap"><i class="ti ti-file-spreadsheet me-1"></i>Descargar Excel</button>`,
  },
  {
    slug: 'summary-print-pdf',
    html: `<button type="button" class="btn btn-outline-primary btn-sm text-nowrap"><i class="ti ti-printer me-1"></i>Imprimir / PDF A4</button>`,
  },

  // === GANANCIAS Y LSD ===
  {
    slug: 'lsd-validate',
    html: `<button type="button" class="btn btn-primary"><i class="ti ti-checkup-list me-1"></i>Auditar Consistencia ARCA</button>`,
  },
  {
    slug: 'lsd-view-errors',
    html: `<button type="button" class="btn btn-outline-danger btn-sm"><i class="ti ti-list-details me-1"></i>Ver y Exportar Errores (0)</button>`,
  },
  {
    slug: 'lsd-download-concepts',
    html: `<button type="button" class="btn btn-outline-primary"><i class="ti ti-download me-1"></i>Descargar Conceptos ARCA (.txt)</button>`,
  },
  {
    slug: 'lsd-download-payroll',
    html: `<button type="button" class="btn btn-payroll"><i class="ti ti-download me-1"></i>Descargar Libro de Sueldos Digital (.txt)</button>`,
  },
  {
    slug: 'lsd-confirm-audit',
    html: `<button type="button" class="btn btn-primary btn-sm px-3"><i class="ti ti-shield-check me-1"></i>Confirmar y Auditar Consistencia ARCA</button>`,
  },
  {
    slug: 'lsd-export-excel',
    html: `<button type="button" class="btn btn-outline-success btn-sm"><i class="ti ti-file-spreadsheet me-1"></i>Exportar a Excel (.xlsx)</button>`,
  },
  {
    slug: 'it-calc-monthly',
    html: `<button type="button" class="btn btn-outline-primary btn-sm py-1 px-2 text-nowrap"><i class="ti ti-calculator me-1"></i>Calcular</button>`,
  },
  {
    slug: 'it-open-export',
    html: `<button type="button" class="btn btn-primary btn-sm py-1 px-2 text-nowrap"><i class="ti ti-file-upload me-1"></i>Exportar</button>`,
  },
  {
    slug: 'it-export-confirm',
    html: `<button type="button" class="btn btn-primary"><i class="ti ti-check me-1"></i>Confirmar e Impactar en Novedades</button>`,
  },
  {
    slug: 'it-row-detail',
    html: `<button type="button" class="btn btn-sm btn-ghost-primary btn-icon rounded-circle p-0" style="width:28px;height:28px;"><i class="ti ti-file-analytics fs-3"></i></button>`,
  },
  {
    slug: 'it-detail-pdf',
    html: `<button type="button" class="btn btn-outline-danger btn-sm py-1 px-2"><i class="ti ti-file-type-pdf me-1"></i>Imprimir PDF (A4)</button>`,
  },
  {
    slug: 'it-profile-open-detail',
    html: `<button type="button" class="btn btn-outline-primary btn-sm py-1 px-2"><i class="ti ti-file-text me-1"></i>Ver Detalle</button>`,
  },
  {
    slug: 'it-siradig-process',
    html: `<button type="button" class="btn btn-azure"><i class="ti ti-checkup-list me-1"></i>Procesar F. 572 Web</button>`,
  },
  {
    slug: 'it-siradig-only-tax',
    html: `<button type="button" class="btn btn-outline-primary"><i class="ti ti-calculator me-1"></i>No, computar solo en Ganancias</button>`,
  },
  {
    slug: 'it-siradig-add-relatives',
    html: `<button type="button" class="btn btn-primary"><i class="ti ti-user-plus me-1"></i>Sí, incorporar a Familiares de Personal</button>`,
  },
  {
    slug: 'it-open-adjust-ipc',
    html: `<button type="button" class="btn btn-outline-primary btn-sm py-1 px-2"><i class="ti ti-adjustments-alt me-1"></i>Proyectar / Ajustar por IPC</button>`,
  },
  {
    slug: 'it-submit-adjust-ipc',
    html: `<button type="button" class="btn btn-indigo"><i class="ti ti-refresh me-1"></i>Proyectar y Actualizar Tablas</button>`,
  },
  {
    slug: 'it-calc-annual',
    html: `<button type="button" class="btn btn-warning"><i class="ti ti-calculator me-1"></i>Calcular Liquidación Anual</button>`,
  },
  {
    slug: 'it-download-f1359',
    html: `<button type="button" class="btn btn-outline-warning"><i class="ti ti-download me-1"></i>Descargar F.1359 (.txt)</button>`,
  },

  // === CONCEPTOS, MATRICES, VALORES FIJOS, TIPOS, PARÁMETROS Y REPORTES ===
  {
    slug: 'concept-mass-assign',
    html: `<button type="button" class="btn btn-outline-payroll text-nowrap"><i class="ti ti-users-plus me-1"></i>Asignar</button>`,
  },
  {
    slug: 'concept-new',
    html: `<button type="button" class="btn btn-payroll text-nowrap"><i class="ti ti-plus me-1"></i>Nuevo</button>`,
  },
  {
    slug: 'concept-save-mass-assign',
    html: `<button type="button" class="btn btn-payroll px-4"><i class="ti ti-check me-1"></i>Asignar Concepto Masivamente</button>`,
  },
  {
    slug: 'concept-debugger-toggle',
    html: `<button type="button" class="btn btn-sm btn-outline-purple py-0 px-2"><i class="ti ti-player-play me-1"></i>Abrir Depurador</button>`,
  },
  {
    slug: 'concept-debugger-run',
    html: `<button type="button" class="btn btn-sm btn-purple"><i class="ti ti-player-play"></i></button>`,
  },
  {
    slug: 'concept-quick-matrix',
    html: `<button type="button" class="btn btn-sm btn-outline-indigo py-0 px-2"><i class="ti ti-plus me-1"></i>Crear Nueva Matriz</button>`,
  },
  {
    slug: 'concept-reset-arca',
    html: `<button type="button" class="btn btn-sm btn-link p-0 text-muted small text-decoration-none"><i class="ti ti-refresh me-1"></i>Restablecer sugeridos ARCA</button>`,
  },
  {
    slug: 'concept-save',
    html: `<button type="button" class="btn btn-payroll"><i class="ti ti-device-floppy me-1"></i>Guardar Concepto</button>`,
  },
  {
    slug: 'matrix-new',
    html: `<button type="button" class="btn btn-payroll text-nowrap"><i class="ti ti-plus me-1"></i>Nueva Matriz</button>`,
  },
  {
    slug: 'matrix-add-row',
    html: `<button type="button" class="btn btn-sm btn-outline-indigo"><i class="ti ti-plus me-1"></i>Agregar Fila</button>`,
  },
  {
    slug: 'matrix-save',
    html: `<button type="button" class="btn btn-payroll"><i class="ti ti-device-floppy me-1"></i>Guardar Matriz</button>`,
  },
  {
    slug: 'fixed-value-new',
    html: `<button type="button" class="btn btn-payroll text-nowrap"><i class="ti ti-plus me-1"></i>Nuevo Valor Fijo</button>`,
  },
  {
    slug: 'fixed-value-save',
    html: `<button type="button" class="btn btn-payroll"><i class="ti ti-device-floppy me-1"></i>Guardar Valor Fijo</button>`,
  },
  {
    slug: 'settlement-type-new',
    html: `<button type="button" class="btn btn-primary btn-sm text-nowrap"><i class="ti ti-plus me-1"></i>Nuevo Tipo de Liquidación</button>`,
  },
  {
    slug: 'settlement-type-save',
    html: `<button type="button" class="btn btn-primary"><i class="ti ti-device-floppy me-1"></i>Guardar Tipo de Liquidación</button>`,
  },
  {
    slug: 'settings-save',
    html: `<button type="button" class="btn btn-payroll px-4 py-1"><i class="ti ti-device-floppy me-1"></i>Guardar Parámetros y Alícuotas</button>`,
  },
  {
    slug: 'report-config-run',
    html: `<button type="button" class="btn btn-primary btn-sm fw-bold"><i class="ti ti-adjustments-horizontal me-1"></i>Configurar / Emitir Informe</button>`,
  },
  {
    slug: 'report-new-tpl',
    html: `<button type="button" class="btn btn-outline-primary btn-sm"><i class="ti ti-plus me-1"></i>Diseñar Nueva Plantilla</button>`,
  },
  {
    slug: 'report-edit-tpl',
    html: `<button type="button" class="btn btn-outline-secondary btn-sm"><i class="ti ti-edit me-1"></i>Editar Plantilla Actual</button>`,
  },
  {
    slug: 'report-export-excel',
    html: `<button type="button" class="btn btn-success btn-sm"><i class="ti ti-file-spreadsheet me-1"></i>Exportar a Excel (.xlsx)</button>`,
  },
  {
    slug: 'report-export-pdf',
    html: `<button type="button" class="btn btn-danger btn-sm"><i class="ti ti-file-text me-1"></i>Exportar a PDF</button>`,
  },
  {
    slug: 'report-print',
    html: `<button type="button" class="btn btn-secondary btn-sm"><i class="ti ti-printer me-1"></i>Imprimir</button>`,
  },
  {
    slug: 'report-launch-wizard',
    html: `<button type="button" class="btn btn-primary btn-sm"><i class="ti ti-wand me-1"></i>Abrir Asistente de Nueva Plantilla</button>`,
  },
  {
    slug: 'report-go-runner',
    html: `<button type="button" class="btn btn-outline-secondary btn-sm"><i class="ti ti-arrow-left me-1"></i>Ir a Emisión de Informes</button>`,
  },
  {
    slug: 'rw-save-paycol',
    html: `<button type="button" class="btn btn-primary btn-sm py-0 px-2"><i class="ti ti-plus me-1"></i>Guardar Columna en el Informe</button>`,
  },
  {
    slug: 'rw-term-sum',
    html: `<button type="button" class="btn btn-xs btn-outline-success py-0 px-2">+ Sumar</button>`,
  },
  {
    slug: 'rw-term-sub',
    html: `<button type="button" class="btn btn-xs btn-outline-danger py-0 px-2">- Restar</button>`,
  },
  {
    slug: 'rw-term-direct',
    html: `<button type="button" class="btn btn-xs btn-indigo py-0 px-2">⚡ Directo</button>`,
  },
  {
    slug: 'rw-next',
    html: `<button type="button" class="btn btn-primary btn-sm">Siguiente Paso <i class="ti ti-arrow-right ms-1"></i></button>`,
  },
  {
    slug: 'rw-prev',
    html: `<button type="button" class="btn btn-outline-primary btn-sm"><i class="ti ti-arrow-left me-1"></i>Anterior</button>`,
  },
  {
    slug: 'rw-save-confirm',
    html: `<button type="button" class="btn btn-success btn-sm"><i class="ti ti-device-floppy me-1"></i>Confirmar y Guardar Plantilla</button>`,
  },
  {
    slug: 'rr-execute',
    html: `<button type="button" class="btn btn-payroll"><i class="ti ti-player-play me-1"></i>Emitir Informe</button>`,
  },

  // === GENÉRICOS REUTILIZABLES (EDICIÓN, ELIMINACIÓN, PAGINACIÓN, AYUDA MODAL) ===
  {
    slug: 'generic-edit-icon',
    html: `<button type="button" class="ui-row-btn"><i class="ti ti-edit"></i></button>`,
  },
  {
    slug: 'generic-delete-icon',
    html: `<button type="button" class="ui-row-btn ui-row-btn--danger"><i class="ti ti-trash"></i></button>`,
  },
  {
    slug: 'generic-confirm-delete',
    html: `<button type="button" class="btn btn-danger"><i class="ti ti-trash me-1"></i>Eliminar</button>`,
  },
  {
    slug: 'generic-cancel',
    html: `<button type="button" class="btn btn-outline-secondary">Cancelar</button>`,
  },
  {
    slug: 'generic-close',
    html: `<button type="button" class="btn btn-secondary">Cerrar</button>`,
  },
  {
    slug: 'generic-understood',
    html: `<button type="button" class="btn btn-primary btn-sm">Entendido</button>`,
  },
  {
    slug: 'generic-print-a4',
    html: `<button type="button" class="btn btn-outline-secondary btn-sm"><i class="ti ti-printer me-1"></i>Imprimir A4</button>`,
  },
  {
    slug: 'generic-pdf-a4',
    html: `<button type="button" class="btn btn-outline-danger btn-sm"><i class="ti ti-file-type-pdf me-1"></i>Generar PDF A4</button>`,
  },
  {
    slug: 'generic-prev-next',
    html: `<div class="btn-group btn-group-sm"><button type="button" class="btn btn-outline-secondary"><i class="ti ti-chevron-left"></i></button><button type="button" class="btn btn-outline-secondary"><i class="ti ti-chevron-right"></i></button></div>`,
  },
  {
    slug: 'modal-help-purple',
    html: `<button type="button" class="btn btn-sm btn-icon btn-outline-purple"><i class="ti ti-help-circle"></i></button>`,
  },
  {
    slug: 'modal-help-teal',
    html: `<button type="button" class="btn btn-sm btn-icon btn-outline-teal"><i class="ti ti-help-circle"></i></button>`,
  },
  {
    slug: 'modal-help-danger',
    html: `<button type="button" class="btn btn-sm btn-icon btn-outline-danger"><i class="ti ti-help-circle"></i></button>`,
  },
];

async function run() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();

  const inferUiModule = (slug) => {
    if (slug.startsWith('adm-')) return 'admin';
    if (slug.startsWith('pers-') || slug.startsWith('disc-')) return 'personnel';
    if (/^(pay|nov|embargo|period|variance|settlement|slips?|bank|lsd|it|concept|matrix|report|rw|rr|sim|close|retro)-/.test(slug)) {
      return 'payroll';
    }
    return '';
  };

  const cardsHtml = BUTTON_CATALOG.map((b) => {
    const mod = b.module || inferUiModule(b.slug);
    const modAttr = mod ? ` data-ui-module="${mod}"` : '';
    return `
    <div class="capture-row ${b.darkBg ? 'dark-surface' : 'light-surface'}"${modAttr}>
      <div class="capture-target" data-slug="${b.slug}">${b.html}</div>
    </div>`;
  }).join('\n');

  const studioHtml = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Button Studio</title>
  <link rel="stylesheet" href="${BASE_URL}/vendor/tabler/css/tabler.min.css">
  <link rel="stylesheet" href="${BASE_URL}/vendor/tabler-icons/tabler-icons.min.css">
  <link rel="stylesheet" href="${BASE_URL}/css/custom.css">
  <link rel="stylesheet" href="${BASE_URL}/css/dashboard.css">
  <link rel="stylesheet" href="${BASE_URL}/css/personnel.css">
  <link rel="stylesheet" href="${BASE_URL}/css/admin.css">
  <link rel="stylesheet" href="${BASE_URL}/css/payroll.css">
  <link rel="stylesheet" href="${BASE_URL}/css/buttons.css">
  <style>
    body { margin: 0; padding: 16px; background: #ffffff; }
    .capture-row { padding: 10px; display: inline-flex; align-items: center; margin: 6px; border-radius: 8px; }
    .light-surface { background: #ffffff; }
    .dark-surface { background: #0F1E36; }
    .capture-target { display: inline-flex; align-items: center; padding: 3px; border-radius: 6px; }
  </style>
</head>
<body>
  ${cardsHtml}
</body>
</html>`;

  await page.route(`${BASE_URL}/__manual-button-studio`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'text/html; charset=utf-8',
      body: studioHtml,
    });
  });

  await page.goto(`${BASE_URL}/__manual-button-studio`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(200);

  let ok = 0;
  for (const b of BUTTON_CATALOG) {
    const loc = page.locator(`.capture-target[data-slug="${b.slug}"]`);
    const outFile = path.join(OUT_DIR, `${b.slug}.png`);
    await loc.screenshot({ path: outFile });
    ok++;
  }

  await browser.close();
  console.log(`Capturados ${ok} botones 2x en ${OUT_DIR}`);
}

run().catch((err) => {
  console.error('Error capturando botones:', err);
  process.exit(1);
});
