import { defineConfig } from 'vitepress';
import { withMermaid } from 'vitepress-plugin-mermaid';

export default withMermaid(
  defineConfig({
    lang: 'es-AR',
    base: '/manual/',
    title: 'Manual de Usuario — Nómina Activa',
    description:
      'Guía operativa exhaustiva 1-a-1 para liquidación de haberes, Libro de Sueldos Digital (ARCA), Ganancias 4ta Categoría, Acreditación Bancaria y Tesorería',
    cleanUrls: true,
    lastUpdated: globalThis.process?.env?.VITEPRESS_NO_GIT !== 'true',
    ignoreDeadLinks: ['/volver-app'],

    mermaid: {
      theme: 'default',
    },

    themeConfig: {
      siteTitle: 'Nómina Activa • Manual',
      nav: [
        { text: 'Inicio', link: '/' },
        { text: 'Primeros Pasos', link: '/01-primeros-pasos/panel-principal' },
        { text: 'Personal', link: '/03-personal/colaboradores' },
        { text: 'Novedades', link: '/04-novedades/escalas-salariales' },
        { text: 'Liquidación', link: '/05-liquidacion/periodos-y-liquidaciones' },
        { text: 'Ganancias & LSD', link: '/06-impuestos-y-lsd/ganancias-mensual' },
        { text: 'Configuración', link: '/07-configuracion-y-reportes/conceptos-y-depurador' },
        { text: 'Errores Frecuentes', link: '/08-referencia/validaciones-y-solucion-problemas' },
        { text: 'Volver a la App', link: '/volver-app', target: '_self' },
      ],

      sidebar: [
        {
          text: '1. Primeros Pasos y Acceso',
          collapsed: false,
          items: [
            { text: 'Página de Inicio (Landing)', link: '/01-primeros-pasos/landing' },
            { text: 'Inicio de Sesión', link: '/01-primeros-pasos/ingreso' },
            { text: 'Registro de Nueva Cuenta', link: '/01-primeros-pasos/registro' },
            { text: 'Panel Principal y Ayuda', link: '/01-primeros-pasos/panel-principal' },
            { text: 'Mi Cuenta y Suscripción', link: '/01-primeros-pasos/mi-cuenta' },
          ],
        },
        {
          text: '2. Administración y Multiempresa',
          collapsed: true,
          items: [
            { text: 'Mi Empresa (Ficha Fiscal y CBU)', link: '/02-administracion/mi-empresa' },
            { text: 'Empresas Registradas', link: '/02-administracion/empresas' },
            { text: 'Colaboradores y Roles RBAC', link: '/02-administracion/usuarios-y-roles' },
          ],
        },
        {
          text: '3. Personal, Legajos y Disciplinario',
          collapsed: true,
          items: [
            { text: 'Colaboradores y Legajos', link: '/03-personal/colaboradores' },
            { text: 'Sectores y Departamentos', link: '/03-personal/departamentos' },
            { text: 'Puestos y Categorías ARCA', link: '/03-personal/puestos-y-categorias' },
            { text: 'Jornadas y Turnos de Trabajo', link: '/03-personal/turnos-de-trabajo' },
            { text: 'Obras Sociales (RNOS)', link: '/03-personal/obras-sociales' },
            { text: 'Sindicatos y Gremios', link: '/03-personal/sindicatos' },
            { text: 'Mutuales', link: '/03-personal/mutuales' },
            { text: 'Tabla de Parentescos', link: '/03-personal/parentescos' },
            { text: 'Tablas Disciplinarias', link: '/03-personal/tablas-disciplinarias' },
            { text: 'Incidentes y Sanciones', link: '/03-personal/incidentes-y-sanciones' },
            { text: 'Reportes Disciplinarios', link: '/03-personal/reportes-disciplinarios' },
            { text: 'Documentación Requerida', link: '/03-personal/documentacion-requerida' },
            { text: 'Informes y Vencimientos', link: '/03-personal/informe-documentacion' },
          ],
        },
        {
          text: '4. Escalas, Novedades y Embargos',
          collapsed: true,
          items: [
            { text: 'Escalas Salariales y Aumentos', link: '/04-novedades/escalas-salariales' },
            { text: 'Persistentes por Empleado + Simulador', link: '/04-novedades/persistentes-por-empleado' },
            { text: 'Persistentes por Concepto (Excel/CCT)', link: '/04-novedades/persistentes-por-concepto' },
            { text: 'Embargos Judiciales', link: '/04-novedades/embargos-judiciales' },
            { text: 'No Persistentes por Empleado', link: '/04-novedades/no-persistentes-por-empleado' },
            { text: 'No Persistentes por Concepto + Lotes', link: '/04-novedades/no-persistentes-por-concepto' },
          ],
        },
        {
          text: '5. Períodos, Liquidación, Recibos y Bancos',
          collapsed: true,
          items: [
            { text: 'Períodos, Auditoría y Cierre', link: '/05-liquidacion/periodos-y-liquidaciones' },
            { text: 'Liquidar Sueldos y Liquidación Final', link: '/05-liquidacion/liquidar-sueldos' },
            { text: 'Recibos A4 y Acreditación Bancaria', link: '/05-liquidacion/recibos-y-acreditacion-bancaria' },
          ],
        },
        {
          text: '6. Ganancias 4ta Cat. y ARCA LSD',
          collapsed: true,
          items: [
            { text: 'Ganancias — Liquidación Mensual', link: '/06-impuestos-y-lsd/ganancias-mensual' },
            { text: 'Ganancias — Legajo Fiscal 360°', link: '/06-impuestos-y-lsd/ganancias-perfil-fiscal' },
            { text: 'Ganancias — SiRADIG F.572 Web', link: '/06-impuestos-y-lsd/ganancias-siradig' },
            { text: 'Ganancias — Tablas Art. 30 y Art. 94', link: '/06-impuestos-y-lsd/ganancias-tablas' },
            { text: 'Ganancias — Liquidación Anual F.1359', link: '/06-impuestos-y-lsd/ganancias-anual-f1359' },
            { text: 'Libro de Sueldos Digital (ARCA)', link: '/06-impuestos-y-lsd/libro-sueldos-digital' },
          ],
        },
        {
          text: '7. Motor de Fórmulas, Parámetros y Reportes',
          collapsed: true,
          items: [
            { text: 'Conceptos y Depurador de Fórmulas', link: '/07-configuracion-y-reportes/conceptos-y-depurador' },
            { text: 'Matrices de Liquidación', link: '/07-configuracion-y-reportes/matrices' },
            { text: 'Valores Fijos Globales', link: '/07-configuracion-y-reportes/valores-fijos' },
            { text: 'Tipos de Liquidación', link: '/07-configuracion-y-reportes/tipos-de-liquidacion' },
            { text: 'Alícuotas Patronales y Topes ANSES', link: '/07-configuracion-y-reportes/parametros-liquidacion' },
            { text: 'Emisión de Informes Personalizados', link: '/07-configuracion-y-reportes/generador-reportes' },
            { text: 'Constructor de Plantillas', link: '/07-configuracion-y-reportes/constructor-reportes' },
          ],
        },
        {
          text: '8. Referencia Normativa y Soluciones',
          collapsed: true,
          items: [
            { text: 'Funciones y Tokens de Fórmulas', link: '/08-referencia/funciones-y-formulas' },
            { text: 'Validaciones y Solución de Problemas', link: '/08-referencia/validaciones-y-solucion-problemas' },
          ],
        },
        {
          text: '9. Portal del Personal',
          collapsed: true,
          items: [
            { text: 'Resumen y Cuentas', link: '/09-portal-empleados/panel-y-cuentas' },
            { text: 'Recibos y Firma Electrónica', link: '/09-portal-empleados/recibos-y-firmas' },
            { text: 'Notificaciones y Documentación', link: '/09-portal-empleados/notificaciones-y-documentacion' },
            { text: 'Diseño y Marca', link: '/09-portal-empleados/diseno-y-marca' },
            { text: 'Configuración y Correo', link: '/09-portal-empleados/configuracion-y-correo' },
            { text: 'Guía del Colaborador', link: '/09-portal-empleados/guia-del-colaborador' },
          ],
        },
      ],

      search: {
        provider: 'local',
        options: {
          translations: {
            button: {
              buttonText: 'Buscar en el manual',
              buttonAriaLabel: 'Buscar en el manual',
            },
            modal: {
              noResultsText: 'No se encontraron resultados para',
              resetButtonTitle: 'Limpiar búsqueda',
              footer: {
                selectText: 'para seleccionar',
                navigateText: 'para navegar',
                closeText: 'para cerrar',
              },
            },
          },
        },
      },

      footer: {
        message:
          'Guía operativa técnica de Nómina Activa. La validación normativa definitiva de encuadres CCT, alícuotas y presentaciones ante ARCA/BCRA corresponde al profesional habilitado.',
        copyright: 'Nómina Activa — Manual de Usuario',
      },

      outline: {
        level: [2, 3],
        label: 'En esta página',
      },
      docFooter: {
        prev: 'Anterior',
        next: 'Siguiente',
      },
      lastUpdated: {
        text: 'Última actualización',
      },
      returnToTopLabel: 'Volver arriba',
      sidebarMenuLabel: 'Menú del manual',
      darkModeSwitchLabel: 'Apariencia',
      lightModeSwitchTitle: 'Cambiar a tema claro',
      darkModeSwitchTitle: 'Cambiar a tema oscuro',
    },
  })
);
