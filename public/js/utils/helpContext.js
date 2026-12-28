/**
 * helpContext.js
 * Motor declarativo y seguimiento vivo de ayuda contextual para el Manual de Usuario (VitePress en /manual/).
 * Prioridad determinista:
 *   1) Modal visible superior ordenado por (zIndex, secuencia de apertura, DOM) + pestaña interna activa
 *   2) Subpestaña o pill anidada activa y visible (#pill-tax-*, #it-pane-*, #subpane-disc-*, #tab-*)
 *   3) Pane principal activo y visible (#pane-*)
 *   4) Vista activa (#view-*)
 */

export const MANUAL_BASE = '/manual/';
const FOLLOW_NAV_STORAGE_KEY = 'ps_manual_follow_nav';

const MODAL_HELP_MAP = {
  // === CORE / USUARIOS ===
  'modal-user-form': {
    path: '02-administracion/usuarios-y-roles#modal-user-form',
    label: 'Modal: Nuevo / Editar Colaborador (RBAC)',
  },
  'modal-confirm-delete': {
    path: '07-configuracion-y-reportes/constructor-reportes#modal-confirm-delete',
    label: 'Confirmación de Eliminación',
  },

  // === PERSONAL Y LEGAJOS ===
  'modal-employee-form': {
    path: '03-personal/colaboradores#modal-employee-form',
    label: 'Legajo de Personal',
    tabs: {
      'tab-pane-emp-personal': {
        path: '03-personal/colaboradores#tab-pane-emp-personal',
        label: 'Legajo: Datos Personales',
      },
      'tab-pane-emp-job': {
        path: '03-personal/colaboradores#tab-pane-emp-job',
        label: 'Legajo: Laboral y Encuadre',
      },
      'tab-pane-emp-contact': {
        path: '03-personal/colaboradores#tab-pane-emp-contact',
        label: 'Legajo: Contacto y Domicilio',
      },
      'tab-pane-emp-family': {
        path: '03-personal/colaboradores#tab-pane-emp-family',
        label: 'Legajo: Grupo Familiar',
      },
      'tab-pane-emp-payroll': {
        path: '03-personal/colaboradores#tab-pane-emp-payroll',
        label: 'Legajo: Liquidación y Bancos',
      },
      'tab-pane-emp-disciplinary': {
        path: '03-personal/colaboradores#tab-pane-emp-disciplinary',
        label: 'Legajo: Historial Disciplinario',
      },
      'tab-pane-emp-career': {
        path: '03-personal/colaboradores#tab-pane-emp-career',
        label: 'Legajo: Historial de Carrera',
      },
    },
  },
  'modal-employee-relative-form': {
    path: '03-personal/colaboradores#modal-employee-relative-form',
    label: 'Modal: Familiar del Colaborador',
  },
  'modal-assign-employee-concept': {
    path: '03-personal/colaboradores#modal-assign-employee-concept',
    label: 'Modal: Concepto Fijo en Legajo',
  },
  'modal-import-employees': {
    path: '03-personal/colaboradores#modal-import-employees',
    label: 'Modal: Importar Legajos Excel',
  },
  'modal-import-employees-summary': {
    path: '03-personal/colaboradores#modal-import-employees-summary',
    label: 'Resumen: Importación de Legajos',
  },
  'modal-department-form': {
    path: '03-personal/departamentos#modal-department-form',
    label: 'Modal: Sector / Departamento',
  },
  'modal-import-departments': {
    path: '03-personal/departamentos#modal-import-departments',
    label: 'Modal: Importar Sectores Excel',
  },
  'modal-import-departments-summary': {
    path: '03-personal/departamentos#modal-import-departments-summary',
    label: 'Resumen: Importación de Sectores',
  },
  'modal-job-position-form': {
    path: '03-personal/puestos-y-categorias#modal-job-position-form',
    label: 'Modal: Puesto de Trabajo',
  },
  'modal-import-job-positions': {
    path: '03-personal/puestos-y-categorias#modal-import-job-positions',
    label: 'Modal: Importar Puestos Excel',
  },
  'modal-import-job-positions-summary': {
    path: '03-personal/puestos-y-categorias#modal-import-job-positions-summary',
    label: 'Resumen: Importación de Puestos',
  },
  'modal-work-shift-form': {
    path: '03-personal/turnos-de-trabajo#modal-work-shift-form',
    label: 'Modal: Jornada y Turno',
  },
  'modal-health-insurance-form': {
    path: '03-personal/obras-sociales#modal-health-insurance-form',
    label: 'Modal: Obra Social (RNOS)',
  },
  'modal-union-form': {
    path: '03-personal/sindicatos#modal-union-form',
    label: 'Modal: Sindicato',
  },
  'modal-mutual-form': {
    path: '03-personal/mutuales#modal-mutual-form',
    label: 'Modal: Mutual',
  },
  'modal-kinship-form': {
    path: '03-personal/parentescos#modal-kinship-form',
    label: 'Modal: Parentesco',
  },
  'modal-disc-incident-type': {
    path: '03-personal/tablas-disciplinarias#modal-disc-incident-type',
    label: 'Modal: Tipo de Incidente',
  },
  'modal-disc-sanction-type': {
    path: '03-personal/tablas-disciplinarias#modal-disc-sanction-type',
    label: 'Modal: Tipo de Sanción',
  },
  'modal-disc-incident': {
    path: '03-personal/incidentes-y-sanciones#modal-disc-incident',
    label: 'Modal: Registrar Incidente',
  },
  'modal-disc-sanction': {
    path: '03-personal/incidentes-y-sanciones#modal-disc-sanction',
    label: 'Modal: Registrar Sanción',
  },
  'modal-disc-attachments': {
    path: '03-personal/incidentes-y-sanciones#modal-disc-attachments',
    label: 'Visor de Adjuntos Disciplinarios',
  },
  'modal-doc-type-form': {
    path: '03-personal/documentacion-requerida#modal-doc-type-form',
    label: 'Modal: Tipo de Documentación',
  },
  'modal-employee-doc-form': {
    path: '03-personal/documentacion-requerida#modal-employee-doc-form',
    label: 'Modal: Cargar / Renovar Documentación',
  },

  // === PORTAL DEL PERSONAL ===
  'modal-portal-publish-payslips': {
    path: '09-portal-empleados/recibos-y-firmas#modal-portal-publish-payslips',
    label: 'Modal: Publicar Recibos en el Portal',
  },
  'modal-portal-notification-form': {
    path: '09-portal-empleados/notificaciones-y-documentacion#modal-portal-notification-form',
    label: 'Modal: Nueva Notificación',
  },
  'modal-portal-notification-recipients': {
    path: '09-portal-empleados/notificaciones-y-documentacion#modal-portal-notification-recipients',
    label: 'Trazabilidad de Lecturas y Acuses',
  },
  'modal-portal-document-review': {
    path: '09-portal-empleados/notificaciones-y-documentacion#modal-portal-document-review',
    label: 'Revisión de Documentación Fehaciente',
  },
  'modal-portal-dev-link': {
    path: '09-portal-empleados/panel-y-cuentas#modal-portal-dev-link',
    label: 'Enlace de Acceso (Modo Desarrollo)',
  },

  // === ESCALAS, NOVEDADES Y EMBARGOS ===
  'modal-salary-scale': {
    path: '04-novedades/escalas-salariales#modal-salary-scale',
    label: 'Modal: Nómina / Escala Salarial',
  },
  'modal-mass-scale-increase': {
    path: '04-novedades/escalas-salariales#modal-mass-scale-increase',
    label: 'Modal: Aumento Masivo por CCT',
  },
  'modal-mass-wage-increase': {
    path: '04-novedades/escalas-salariales#modal-mass-wage-increase',
    label: 'Modal: Aumento Masivo Directo',
  },
  'modal-assign-persistent-concept': {
    path: '04-novedades/persistentes-por-empleado#modal-assign-persistent-concept',
    label: 'Modal: Asignar Concepto Persistente',
  },
  'modal-simulate-payslip': {
    path: '04-novedades/persistentes-por-empleado#modal-simulate-payslip',
    label: 'Simulador de Recibo en Vivo',
    tabs: {
      'sim-tab-items': {
        path: '04-novedades/persistentes-por-empleado#sim-tab-items',
        label: 'Simulador: Conceptos del Recibo',
      },
      'sim-tab-employer': {
        path: '04-novedades/persistentes-por-empleado#sim-tab-employer',
        label: 'Simulador: Contribuciones Patronales',
      },
    },
  },
  'modal-assign-pers-concept-cct': {
    path: '04-novedades/persistentes-por-concepto#modal-assign-pers-concept-cct',
    label: 'Modal: Asignación por Convenio (CCT)',
  },
  'modal-import-pers-concept-excel': {
    path: '04-novedades/persistentes-por-concepto#modal-import-pers-concept-excel',
    label: 'Modal: Importar Persistentes Excel',
  },
  'modal-payroll-embargo-form': {
    path: '04-novedades/embargos-judiciales#modal-payroll-embargo-form',
    label: 'Modal: Oficio de Embargo Judicial',
  },
  'modal-payroll-embargo-history': {
    path: '04-novedades/embargos-judiciales#modal-payroll-embargo-history',
    label: 'Historial de Retenciones Judiciales',
  },
  'modal-period-novelty-form': {
    path: '04-novedades/no-persistentes-por-empleado#modal-period-novelty-form',
    label: 'Modal: Novedad del Período',
  },
  'modal-nov-carryover': {
    path: '04-novedades/no-persistentes-por-empleado#modal-nov-carryover',
    label: 'Asistente: Arrastre de Novedades',
  },
  'modal-novelty-batch-sheet': {
    path: '04-novedades/no-persistentes-por-concepto#modal-novelty-batch-sheet',
    label: 'Planilla Ágil de Novedades',
  },
  'modal-novelties-import-matrix-excel': {
    path: '04-novedades/no-persistentes-por-concepto#modal-novelties-import-matrix-excel',
    label: 'Importar Excel Multiconcepto',
  },

  // === PERÍODOS, LIQUIDACIÓN, CIERRE, RECIBOS Y BANCOS ===
  'modal-fiscal-period-form': {
    path: '05-liquidacion/periodos-y-liquidaciones#modal-fiscal-period-form',
    label: 'Modal: Habilitar Período Fiscal',
  },
  'modal-payroll-period-form': {
    path: '05-liquidacion/periodos-y-liquidaciones#modal-payroll-period-form',
    label: 'Modal: Nueva Liquidación',
  },
  'modal-payroll-period-summary': {
    path: '05-liquidacion/periodos-y-liquidaciones#modal-payroll-period-summary',
    label: 'Informe Resumen de Período',
  },
  'modal-payroll-variance-audit': {
    path: '05-liquidacion/periodos-y-liquidaciones#modal-payroll-variance-audit',
    label: 'Auditoría de Variaciones',
    tabs: {
      'var-tab-anomalies': {
        path: '05-liquidacion/periodos-y-liquidaciones#var-tab-anomalies',
        label: 'Auditoría Variaciones: Anomalías',
      },
      'var-tab-deviations': {
        path: '05-liquidacion/periodos-y-liquidaciones#var-tab-deviations',
        label: 'Auditoría Variaciones: Desvíos',
      },
      'var-tab-omitted': {
        path: '05-liquidacion/periodos-y-liquidaciones#var-tab-omitted',
        label: 'Auditoría Variaciones: Omitidos',
      },
      'var-tab-concepts': {
        path: '05-liquidacion/periodos-y-liquidaciones#var-tab-concepts',
        label: 'Auditoría Variaciones: Conceptos',
      },
    },
  },
  'modal-payroll-close-confirm': {
    path: '05-liquidacion/periodos-y-liquidaciones#modal-payroll-close-confirm',
    label: 'Confirmación de Cierre Definitivo',
  },
  'modal-closing-audits': {
    path: '05-liquidacion/periodos-y-liquidaciones#modal-closing-audits',
    label: 'Historial de Actas de Cierre',
  },
  'modal-retroactive-settlement': {
    path: '05-liquidacion/periodos-y-liquidaciones#modal-retroactive-settlement',
    label: 'Asistente de Retroactivos Paritarios',
  },
  'modal-retroactive-ignore-inactive-confirm': {
    path: '05-liquidacion/periodos-y-liquidaciones#modal-retroactive-ignore-inactive-confirm',
    label: 'Confirmar Omisión de Egresados (Retroactivos)',
  },
  'modal-final-settlement-wizard': {
    path: '05-liquidacion/liquidar-sueldos#modal-final-settlement-wizard',
    label: 'Asistente de Liquidación Final',
  },
  'modal-omitted-employees': {
    path: '05-liquidacion/liquidar-sueldos#modal-omitted-employees',
    label: 'Colaboradores Omitidos',
  },
  'modal-confirm-general-settlement': {
    path: '05-liquidacion/liquidar-sueldos#modal-confirm-general-settlement',
    label: 'Confirmar Liquidación General',
  },
  'modal-view-payslip': {
    path: '05-liquidacion/recibos-y-acreditacion-bancaria#modal-view-payslip',
    label: 'Visor de Recibo Oficial',
    tabs: {
      'tab-payslip-official': {
        path: '05-liquidacion/recibos-y-acreditacion-bancaria#tab-payslip-official',
        label: 'Recibo Oficial A4',
      },
      'tab-payslip-audit': {
        path: '05-liquidacion/recibos-y-acreditacion-bancaria#tab-payslip-audit',
        label: 'Auditoría Pericial del Recibo',
      },
    },
  },
  'modal-bank-accreditation': {
    path: '05-liquidacion/recibos-y-acreditacion-bancaria#modal-bank-accreditation',
    label: 'Acreditación Bancaria (TXT + Tesorería)',
    tabs: {
      'bank-acc-tab-ready': {
        path: '05-liquidacion/recibos-y-acreditacion-bancaria#bank-acc-tab-ready',
        label: 'Acreditación Bancaria: Acreditables',
      },
      'bank-acc-tab-excluded': {
        path: '05-liquidacion/recibos-y-acreditacion-bancaria#bank-acc-tab-excluded',
        label: 'Acreditación Bancaria: Excluidos',
      },
      'bank-acc-tab-banks': {
        path: '05-liquidacion/recibos-y-acreditacion-bancaria#bank-acc-tab-banks',
        label: 'Acreditación Bancaria: Por Banco',
      },
      'bank-acc-tab-batches': {
        path: '05-liquidacion/recibos-y-acreditacion-bancaria#bank-acc-tab-batches',
        label: 'Acreditación Bancaria: Historial Lotes',
      },
    },
  },

  // === IMPUESTO A LAS GANANCIAS Y ARCA LSD ===
  'modal-income-tax-export-payroll': {
    path: '06-impuestos-y-lsd/ganancias-mensual#modal-income-tax-export-payroll',
    label: 'Exportar Ganancias a Nómina',
  },
  'modal-income-tax-row-detail': {
    path: '06-impuestos-y-lsd/ganancias-mensual#modal-income-tax-row-detail',
    label: 'Desglose Analítico Ganancias',
  },
  'modal-income-tax-profile-detail': {
    path: '06-impuestos-y-lsd/ganancias-perfil-fiscal#modal-income-tax-profile-detail',
    label: 'Detalle Legajo Fiscal 360°',
  },
  'modal-siradig-unregistered-relatives': {
    path: '06-impuestos-y-lsd/ganancias-siradig#modal-siradig-unregistered-relatives',
    label: 'Familiares Detectados en SiRADIG',
  },
  'modal-income-tax-adjust-ipc': {
    path: '06-impuestos-y-lsd/ganancias-tablas#modal-income-tax-adjust-ipc',
    label: 'Proyectar Tablas por IPC',
  },
  'modal-lsd-audit-confirm': {
    path: '06-impuestos-y-lsd/libro-sueldos-digital#modal-lsd-audit-confirm',
    label: 'Previsualización y Auditoría LSD ARCA',
  },
  'modal-lsd-audit-errors': {
    path: '06-impuestos-y-lsd/libro-sueldos-digital#modal-lsd-audit-errors',
    label: 'Errores de Consistencia LSD ARCA',
  },

  // === CONCEPTOS, MATRICES, VALORES FIJOS, TIPOS Y REPORTES ===
  'modal-concept-form': {
    path: '07-configuracion-y-reportes/conceptos-y-depurador#modal-concept-form',
    label: 'Editor de Concepto y Depurador',
  },
  'modal-mass-assign-concept': {
    path: '07-configuracion-y-reportes/conceptos-y-depurador#modal-mass-assign-concept',
    label: 'Asignación Masiva de Concepto',
  },
  'modal-matrix-form': {
    path: '07-configuracion-y-reportes/matrices#modal-matrix-form',
    label: 'Editor de Matriz de Liquidación',
  },
  'modal-fixed-value-form': {
    path: '07-configuracion-y-reportes/valores-fijos#modal-fixed-value-form',
    label: 'Editor de Valor Fijo Global',
  },
  'modal-delete-fixed-value-confirm': {
    path: '07-configuracion-y-reportes/valores-fijos#modal-delete-fixed-value-confirm',
    label: 'Confirmar Baja de Valor Fijo',
  },
  'modal-settlement-type-form': {
    path: '07-configuracion-y-reportes/tipos-de-liquidacion#modal-settlement-type-form',
    label: 'Editor de Tipo de Liquidación',
  },
  'modal-report-runner-params': {
    path: '07-configuracion-y-reportes/generador-reportes#modal-report-runner-params',
    label: 'Parámetros de Emisión de Informe',
  },
  'modal-report-wizard': {
    path: '07-configuracion-y-reportes/constructor-reportes#modal-report-wizard',
    label: 'Asistente Diseñador de Plantilla',
  },
};

// Subpestañas y pills internos dentro de una vista o pane (evaluados de más específico a menos específico)
const SUBPANE_HELP_MAP = [
  // Pills de Tablas Impositivas Ganancias
  { id: 'pill-tax-art30', path: '06-impuestos-y-lsd/ganancias-tablas#pill-tax-art30', label: 'Ganancias: Deducciones Art. 30' },
  { id: 'pill-tax-art94', path: '06-impuestos-y-lsd/ganancias-tablas#pill-tax-art94', label: 'Ganancias: Escala Art. 94' },
  { id: 'pill-tax-limits', path: '06-impuestos-y-lsd/ganancias-tablas#pill-tax-limits', label: 'Ganancias: Topes Generales' },

  // 5 Pestañas de Impuesto a las Ganancias
  { id: 'it-pane-monthly', path: '06-impuestos-y-lsd/ganancias-mensual', label: 'Ganancias: Liquidación Mensual' },
  { id: 'it-pane-profile', path: '06-impuestos-y-lsd/ganancias-perfil-fiscal', label: 'Ganancias: Legajo Fiscal 360°' },
  { id: 'it-pane-siradig', path: '06-impuestos-y-lsd/ganancias-siradig', label: 'Ganancias: SiRADIG (F. 572)' },
  { id: 'it-pane-tables', path: '06-impuestos-y-lsd/ganancias-tablas', label: 'Ganancias: Tablas Impositivas' },
  { id: 'it-pane-annual', path: '06-impuestos-y-lsd/ganancias-anual-f1359', label: 'Ganancias: Anual y F.1359' },

  // Subpestañas de Régimen Disciplinario
  { id: 'subpane-disc-incident-types', path: '03-personal/tablas-disciplinarias#subpane-disc-incident-types', label: 'Tablas Disciplinarias: Tipos de Incidentes' },
  { id: 'subpane-disc-sanction-types', path: '03-personal/tablas-disciplinarias#subpane-disc-sanction-types', label: 'Tablas Disciplinarias: Tipos de Sanciones' },
  { id: 'subpane-disc-incidents-record', path: '03-personal/incidentes-y-sanciones#subpane-disc-incidents-record', label: 'Disciplinario: Registro de Incidentes' },
  { id: 'subpane-disc-sanctions-record', path: '03-personal/incidentes-y-sanciones#subpane-disc-sanctions-record', label: 'Disciplinario: Registro de Sanciones' },

  // Subpestañas de Liquidar Sueldos
  { id: 'tab-settlement-single', path: '05-liquidacion/liquidar-sueldos#tab-settlement-single', label: 'Liquidación Individual' },
  { id: 'tab-settlement-batch', path: '05-liquidacion/liquidar-sueldos#tab-settlement-batch', label: 'Liquidación por Lote / Selección' },
  { id: 'tab-settlement-all', path: '05-liquidacion/liquidar-sueldos#tab-settlement-all', label: 'Liquidación General' },

  // Subpestañas de Mi Empresa
  { id: 'tab-company-fiscal', path: '02-administracion/mi-empresa#tab-company-fiscal', label: 'Mi Empresa: Identificación y Fiscal' },
  { id: 'tab-company-address', path: '02-administracion/mi-empresa#tab-company-address', label: 'Mi Empresa: Domicilio y Contacto' },
  { id: 'tab-company-payroll', path: '02-administracion/mi-empresa#tab-company-payroll', label: 'Mi Empresa: Laboral y Bancario' },
];

const PANE_HELP_MAP = {
  // Personal (11 panes)
  'pane-personnel-employees': { path: '03-personal/colaboradores', label: 'Nómina de Personal y Legajos' },
  'pane-personnel-departments': { path: '03-personal/departamentos', label: 'Sectores y Departamentos' },
  'pane-personnel-job-positions': { path: '03-personal/puestos-y-categorias', label: 'Puestos y Categorías ARCA' },
  'pane-personnel-work-shifts': { path: '03-personal/turnos-de-trabajo', label: 'Jornadas y Turnos de Trabajo' },
  'pane-personnel-health-insurances': { path: '03-personal/obras-sociales', label: 'Obras Sociales (RNOS)' },
  'pane-personnel-unions': { path: '03-personal/sindicatos', label: 'Sindicatos y Gremios' },
  'pane-personnel-mutuals': { path: '03-personal/mutuales', label: 'Mutuales' },
  'pane-personnel-kinships': { path: '03-personal/parentescos', label: 'Tabla de Parentescos' },
  'pane-personnel-disc-tables': { path: '03-personal/tablas-disciplinarias', label: 'Tablas Disciplinarias' },
  'pane-personnel-disc-records': { path: '03-personal/incidentes-y-sanciones', label: 'Incidentes y Sanciones' },
  'pane-personnel-disc-reports': { path: '03-personal/reportes-disciplinarios', label: 'Informes Disciplinarios' },
  'pane-personnel-doc-types': { path: '03-personal/documentacion-requerida', label: 'Tipos de Documentación Requerida' },
  'pane-personnel-doc-reports': { path: '03-personal/informe-documentacion', label: 'Informes y Vencimientos Documentales' },

  // Sueldos y Reportes (18 panes)
  'pane-payroll-salary-scales': { path: '04-novedades/escalas-salariales', label: 'Escalas Salariales y Básicos' },
  'pane-nov-pers-emp': { path: '04-novedades/persistentes-por-empleado', label: 'Persistentes por Empleado' },
  'pane-nov-pers-con': { path: '04-novedades/persistentes-por-concepto', label: 'Persistentes por Concepto' },
  'pane-payroll-embargoes': { path: '04-novedades/embargos-judiciales', label: 'Embargos Judiciales' },
  'pane-nov-nopers-emp': { path: '04-novedades/no-persistentes-por-empleado', label: 'No Persistentes por Empleado' },
  'pane-nov-nopers-con': { path: '04-novedades/no-persistentes-por-concepto', label: 'No Persistentes por Concepto' },
  'pane-payroll-periods': { path: '05-liquidacion/periodos-y-liquidaciones', label: 'Períodos y Liquidaciones' },
  'pane-payroll-settlement': { path: '05-liquidacion/liquidar-sueldos', label: 'Liquidar Sueldos' },
  'pane-payroll-slips': { path: '05-liquidacion/recibos-y-acreditacion-bancaria', label: 'Recibos y Acreditación Bancaria' },
  'pane-payroll-lsd': { path: '06-impuestos-y-lsd/libro-sueldos-digital', label: 'Libro de Sueldos Digital (ARCA)' },
  'pane-payroll-income-tax': { path: '06-impuestos-y-lsd/ganancias-mensual', label: 'Impuesto a las Ganancias' },
  'pane-payroll-concepts': { path: '07-configuracion-y-reportes/conceptos-y-depurador', label: 'Conceptos y Depurador' },
  'pane-payroll-matrices': { path: '07-configuracion-y-reportes/matrices', label: 'Matrices de Liquidación' },
  'pane-payroll-fixed-values': { path: '07-configuracion-y-reportes/valores-fijos', label: 'Valores Fijos Globales' },
  'pane-payroll-settlement-types': { path: '07-configuracion-y-reportes/tipos-de-liquidacion', label: 'Tipos de Liquidación' },
  'pane-payroll-settings': { path: '07-configuracion-y-reportes/parametros-liquidacion', label: 'Alícuotas Patronales y Topes' },
  'pane-reports-runner': { path: '07-configuracion-y-reportes/generador-reportes', label: 'Emisión de Informes' },
  'pane-reports-builder': { path: '07-configuracion-y-reportes/constructor-reportes', label: 'Diseñador de Plantillas' },

  // Portal del Personal (6 panes)
  'pane-portal-dashboard': { path: '09-portal-empleados/panel-y-cuentas', label: 'Portal: Resumen' },
  'pane-portal-accounts': { path: '09-portal-empleados/panel-y-cuentas#pane-portal-accounts', label: 'Portal: Cuentas y Onboarding' },
  'pane-portal-payslips': { path: '09-portal-empleados/recibos-y-firmas', label: 'Portal: Recibos y Firmas' },
  'pane-portal-notifications': { path: '09-portal-empleados/notificaciones-y-documentacion', label: 'Portal: Notificaciones' },
  'pane-portal-documents': { path: '09-portal-empleados/notificaciones-y-documentacion#pane-portal-documents', label: 'Portal: Documentación Fehaciente' },
  'pane-portal-branding': { path: '09-portal-empleados/diseno-y-marca', label: 'Portal: Diseño y Marca' },
  'pane-portal-settings': { path: '09-portal-empleados/configuracion-y-correo', label: 'Portal: Configuración y Correo' },
};

const VIEW_HELP_MAP = {
  'view-dashboard': { path: '01-primeros-pasos/panel-principal', label: 'Panel Principal' },
  'view-account': { path: '01-primeros-pasos/mi-cuenta', label: 'Mi Cuenta y Suscripción' },
  'view-company-profile': { path: '02-administracion/mi-empresa', label: 'Mi Empresa (Ficha Fiscal)' },
  'view-companies': { path: '02-administracion/empresas', label: 'Empresas Registradas' },
  'view-users': { path: '02-administracion/usuarios-y-roles', label: 'Colaboradores y Permisos RBAC' },
  'view-employees': { path: '03-personal/colaboradores', label: 'Módulo Personal' },
  'view-payroll': { path: '05-liquidacion/periodos-y-liquidaciones', label: 'Módulo Sueldos' },
  'view-portal': { path: '09-portal-empleados/panel-y-cuentas', label: 'Portal del Personal' },
};

let modalOpenCounter = 0;
const modalOpenOrder = new WeakMap();
let contextSyncTimer = null;

function isEffectivelyVisible(el) {
  if (!el || !el.isConnected) return false;
  let curr = el;
  while (curr && curr !== document.documentElement) {
    if (curr.classList?.contains('d-none')) return false;
    if (curr.classList?.contains('modal') && !curr.classList.contains('show')) return false;
    if (curr.classList?.contains('tab-pane') && !curr.classList.contains('active')) return false;
    const style = window.getComputedStyle(curr);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    curr = curr.parentElement;
  }
  return true;
}

function getEffectiveZIndex(el) {
  if (!el) return 0;
  const z = parseFloat(window.getComputedStyle(el).zIndex);
  return Number.isFinite(z) ? z : 1050;
}

function normalizeDocUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl, window.location.origin);
    let p = parsed.pathname.replace(/\.html$/i, '');
    if (p !== MANUAL_BASE && p.endsWith('/') && p.length > MANUAL_BASE.length) {
      p = p.slice(0, -1);
    }
    return `${p}${parsed.hash || ''}`;
  } catch {
    return String(rawUrl || '');
  }
}

function resolveModalContext() {
  const openModals = Array.from(document.querySelectorAll('.modal.show')).filter(isEffectivelyVisible);
  if (!openModals.length) return null;

  openModals.sort((a, b) => {
    const zDiff = getEffectiveZIndex(b) - getEffectiveZIndex(a);
    if (zDiff !== 0) return zDiff;
    const seqDiff = (modalOpenOrder.get(b) || 0) - (modalOpenOrder.get(a) || 0);
    if (seqDiff !== 0) return seqDiff;
    return 0;
  });

  for (const modalEl of openModals) {
    const cfg = MODAL_HELP_MAP[modalEl.id];
    if (!cfg) continue;

    if (cfg.tabs) {
      const activeTabPanes = Array.from(modalEl.querySelectorAll('.tab-pane.active')).filter(isEffectivelyVisible);
      for (const tp of activeTabPanes) {
        if (cfg.tabs[tp.id]) {
          return { ...cfg.tabs[tp.id], source: `modal-tab:${modalEl.id}:${tp.id}` };
        }
      }
    }
    return { path: cfg.path, label: cfg.label, source: `modal:${modalEl.id}` };
  }

  return null;
}

export function resolveCurrentManualContext() {
  if (typeof document === 'undefined') {
    return { path: '', label: 'Portada del Manual', source: 'fallback' };
  }

  // 1. Prioridad máxima: modal visible superior (resuelto por zIndex y orden de apertura)
  const modalCtx = resolveModalContext();
  if (modalCtx) return modalCtx;

  // 2. Vista activa en el workspace
  const activeView = Array.from(document.querySelectorAll('.app-view:not(.d-none)')).find(isEffectivelyVisible);
  if (activeView) {
    // 2A. Subpestaña / pill anidado visible dentro de la vista activa
    for (const sub of SUBPANE_HELP_MAP) {
      const subEl = document.getElementById(sub.id);
      if (subEl && activeView.contains(subEl) && isEffectivelyVisible(subEl)) {
        return { path: sub.path, label: sub.label, source: `subpane:${sub.id}` };
      }
    }

    // 2B. Pane principal activo y visible (#pane-*)
    const activePanes = Array.from(activeView.querySelectorAll('.tab-pane.active[id^="pane-"]')).filter(
      isEffectivelyVisible
    );
    for (const pane of activePanes) {
      if (PANE_HELP_MAP[pane.id]) {
        return { ...PANE_HELP_MAP[pane.id], source: `pane:${pane.id}` };
      }
    }

    // 2C. Fallback por vista raíz (#view-*)
    if (VIEW_HELP_MAP[activeView.id]) {
      return { ...VIEW_HELP_MAP[activeView.id], source: `view:${activeView.id}` };
    }
  }

  return { path: '', label: 'Portada del Manual', source: 'default' };
}

export function resolveCurrentManualPath() {
  return resolveCurrentManualContext().path;
}

export function buildManualUrl(relPath = '') {
  const clean = String(relPath || '').replace(/^\/+/, '');
  return clean ? `${MANUAL_BASE}${clean}` : MANUAL_BASE;
}

function updateContextHeaderUi(label, url) {
  const badge = document.getElementById('manual-context-badge');
  if (badge && label) {
    badge.textContent = label;
    badge.title = label;
  }
  const newTabLink = document.getElementById('btn-manual-open-new-tab');
  if (newTabLink && url) {
    newTabLink.setAttribute('href', url);
  }
}

function navigateManualIframe(iframeEl, url, { force = false } = {}) {
  const targetNorm = normalizeDocUrl(url);
  const currentAttr = iframeEl.getAttribute('src');

  if (!currentAttr) {
    iframeEl.setAttribute('src', url);
    iframeEl.dataset.resolvedUrl = targetNorm;
    return;
  }

  let currentNorm = '';
  let samePathOnlyHashDiff = false;
  try {
    const winLoc = iframeEl.contentWindow?.location;
    if (winLoc && winLoc.href && winLoc.href !== 'about:blank') {
      currentNorm = normalizeDocUrl(winLoc.href);
      const curUrl = new URL(winLoc.href);
      const tgtUrl = new URL(url, window.location.origin);
      const curPath = curUrl.pathname.replace(/\.html$/i, '').replace(/\/+$/, '') || '/';
      const tgtPath = tgtUrl.pathname.replace(/\.html$/i, '').replace(/\/+$/, '') || '/';
      samePathOnlyHashDiff = curPath === tgtPath && Boolean(tgtUrl.hash);
    }
  } catch {
    currentNorm = normalizeDocUrl(iframeEl.dataset.resolvedUrl || currentAttr);
  }

  if (!force && currentNorm === targetNorm) {
    return;
  }

  iframeEl.dataset.resolvedUrl = targetNorm;

  try {
    const win = iframeEl.contentWindow;
    if (win && win.location && win.location.href !== 'about:blank') {
      if (samePathOnlyHashDiff) {
        const tgtHash = new URL(url, window.location.origin).hash;
        win.location.hash = tgtHash;
        const targetId = decodeURIComponent(tgtHash.replace(/^#/, ''));
        const anchorEl = win.document?.getElementById(targetId);
        if (anchorEl) {
          anchorEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        return;
      }
      win.location.assign(new URL(url, window.location.origin).href);
      return;
    }
  } catch {
    // Fallback al atributo src si aún no inicializó
  }

  iframeEl.setAttribute('src', url);
}

export function openManualHelp(explicitPath = null, { newTab = false, label = null, force = false } = {}) {
  const ctx =
    explicitPath !== null && explicitPath !== undefined
      ? {
          path: explicitPath,
          label: label || (explicitPath ? 'Sección seleccionada' : 'Portada del Manual'),
        }
      : resolveCurrentManualContext();

  const url = buildManualUrl(ctx.path);

  if (newTab || typeof document === 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
    return url;
  }

  const offcanvasEl = document.getElementById('offcanvas-user-manual');
  const iframeEl = document.getElementById('manual-offcanvas-iframe');

  if (!offcanvasEl || !iframeEl || !window.bootstrap?.Offcanvas) {
    window.open(url, '_blank', 'noopener,noreferrer');
    return url;
  }

  updateContextHeaderUi(ctx.label, url);
  navigateManualIframe(iframeEl, url, { force });

  window.bootstrap.Offcanvas.getOrCreateInstance(offcanvasEl).show();
  return url;
}

function isFollowNavEnabled() {
  const toggle = document.getElementById('toggle-manual-follow-nav');
  if (toggle) return Boolean(toggle.checked);
  try {
    return localStorage.getItem(FOLLOW_NAV_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

function syncManualIfOpen() {
  const ctx = resolveCurrentManualContext();
  const url = buildManualUrl(ctx.path);
  const offcanvasEl = document.getElementById('offcanvas-user-manual');
  const iframeEl = document.getElementById('manual-offcanvas-iframe');

  if (!offcanvasEl || !iframeEl) return;
  updateContextHeaderUi(ctx.label, url);

  if (offcanvasEl.classList.contains('show') && isFollowNavEnabled()) {
    navigateManualIframe(iframeEl, url, { force: false });
  }
}

function scheduleContextSync() {
  if (contextSyncTimer) clearTimeout(contextSyncTimer);
  contextSyncTimer = setTimeout(syncManualIfOpen, 80);
}

export function initContextualHelp() {
  if (typeof document === 'undefined' || document._manualHelpBound) return;
  document._manualHelpBound = true;

  // Inicializar estado del interruptor Seguir
  const followToggle = document.getElementById('toggle-manual-follow-nav');
  if (followToggle) {
    try {
      const saved = localStorage.getItem(FOLLOW_NAV_STORAGE_KEY);
      if (saved === 'false') followToggle.checked = false;
    } catch {
      // Ignorar restricciones de storage
    }
    followToggle.addEventListener('change', () => {
      try {
        localStorage.setItem(FOLLOW_NAV_STORAGE_KEY, String(followToggle.checked));
      } catch {
        // Ignorar
      }
      if (followToggle.checked) {
        syncManualIfOpen();
      }
    });
  }

  // Botón ? Ayuda de la navbar superior
  document.getElementById('btn-open-contextual-manual')?.addEventListener('click', (e) => {
    e.preventDefault();
    openManualHelp(null, { newTab: e.ctrlKey || e.metaKey, force: true });
  });

  // Botón Sincronizar del Offcanvas
  document.getElementById('btn-manual-sync-context')?.addEventListener('click', (e) => {
    e.preventDefault();
    openManualHelp(null, { force: true });
  });

  // Botones internos del Offcanvas (Portada y Errores Frecuentes)
  document.getElementById('btn-manual-nav-home')?.addEventListener('click', () => {
    openManualHelp('', { label: 'Portada del Manual', force: true });
  });
  document.getElementById('btn-manual-nav-errors')?.addEventListener('click', () => {
    openManualHelp('08-referencia/validaciones-y-solucion-problemas', {
      label: 'Validaciones y Solución de Problemas',
      force: true,
    });
  });

  // Delegación global para cualquier enlace/botón con data-manual-path
  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-manual-path]');
    if (!trigger) return;
    e.preventDefault();
    const targetPath = trigger.getAttribute('data-manual-path') ?? '';
    const customLabel = trigger.getAttribute('title') || trigger.textContent?.trim() || null;
    openManualHelp(targetPath, { newTab: e.ctrlKey || e.metaKey, label: customLabel, force: true });
  });

  // Atajo global F1 para abrir ayuda contextual
  document.addEventListener('keydown', (e) => {
    if (e.key === 'F1') {
      e.preventDefault();
      openManualHelp(null, { newTab: e.ctrlKey || e.metaKey, force: true });
    }
  });

  // Tracking de orden de apertura de modales y cambios de pestaña / vista
  document.addEventListener('shown.bs.modal', (e) => {
    const modalEl = e.target?.closest?.('.modal');
    if (modalEl) {
      modalOpenCounter += 1;
      modalOpenOrder.set(modalEl, modalOpenCounter);
    }
    scheduleContextSync();
  });

  document.addEventListener('hidden.bs.modal', scheduleContextSync);
  document.addEventListener('shown.bs.tab', scheduleContextSync);
  document.addEventListener('app:context-changed', scheduleContextSync);

  const viewsContainer = document.getElementById('app-views-container');
  const observer =
    viewsContainer && typeof MutationObserver !== 'undefined'
      ? new MutationObserver((mutations) => {
          for (const m of mutations) {
            if (m.type === 'attributes' && m.attributeName === 'class') {
              scheduleContextSync();
              break;
            }
          }
        })
      : null;

  const offcanvasEl = document.getElementById('offcanvas-user-manual');
  if (offcanvasEl) {
    offcanvasEl.addEventListener('shown.bs.offcanvas', () => {
      const ctx = resolveCurrentManualContext();
      updateContextHeaderUi(ctx.label, buildManualUrl(ctx.path));
      if (observer && viewsContainer) {
        observer.observe(viewsContainer, { subtree: true, attributes: true, attributeFilter: ['class'] });
      }
    });

    offcanvasEl.addEventListener('hidden.bs.offcanvas', () => {
      observer?.disconnect();
    });
  }
}

export { MODAL_HELP_MAP, SUBPANE_HELP_MAP, PANE_HELP_MAP, VIEW_HELP_MAP };
