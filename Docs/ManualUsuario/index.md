---
layout: home

hero:
  name: "Manual de Usuario — ProyectoSueldos"
  text: "Guía Operativa Exhaustiva 1-a-1"
  tagline: "Documentación completa de cada pantalla, filtro, grilla, modal y botón de acción para liquidación de haberes, ARCA LSD F.931, Ganancias 4ta Categoría y acreditación bancaria."
  actions:
    - theme: brand
      text: "Panel Principal y Navegación"
      link: /01-primeros-pasos/panel-principal
    - theme: alt
      text: "Períodos y Liquidaciones"
      link: /05-liquidacion/periodos-y-liquidaciones
    - theme: alt
      text: "Errores Frecuentes"
      link: /08-referencia/validaciones-y-solucion-problemas

features:
  - title: "1. Primeros Pasos y Multiempresa"
    details: "Landing, ingreso seguro, registro de cuenta, tablero de mando, selector de empresa activa y mi cuenta."
    link: /01-primeros-pasos/panel-principal
  - title: "2. Administración y Empresa"
    details: "Ficha fiscal CLAE/ART/CBU, alta de empresas aisladas en MySQL y permisos RBAC por operador."
    link: /02-administracion/mi-empresa
  - title: "3. Personal, Legajos y Disciplinario"
    details: "Censo de colaboradores, 8 pestañas del legajo, estructura organizacional, afiliaciones y régimen disciplinario."
    link: /03-personal/colaboradores
  - title: "4. Escalas, Novedades y Embargos"
    details: "Escalas salariales, aumentos masivos, novedades persistentes y del período, simulador What-If y embargos."
    link: /04-novedades/escalas-salariales
  - title: "5. Liquidación, Recibos y Bancos"
    details: "Ciclo completo de períodos, liquidación individual/lote/general, cierre definitivo, recibos A4 y TXT bancario."
    link: /05-liquidacion/periodos-y-liquidaciones
  - title: "6. Ganancias 4ta Categoría y ARCA LSD"
    details: "Resumen mensual, legajo fiscal 360°, SiRADIG F.572, tablas Art. 94/30, F.1359 anual y exportación LSD F.931."
    link: /06-impuestos-y-lsd/ganancias-mensual
  - title: "7. Motor de Fórmulas y Reportes"
    details: "Editor y depurador de conceptos, matrices, valores fijos, parámetros patronales, emisor y constructor de informes."
    link: /07-configuracion-y-reportes/conceptos-y-depurador
  - title: "8. Referencia Normativa y Soluciones"
    details: "Diccionario completo de tokens y funciones del motor de fórmulas, topes vigentes y guía de solución de errores."
    link: /08-referencia/funciones-y-formulas
---

## Cómo usar la Ayuda Contextual dentro de la Aplicación {#ayuda-contextual}

En cualquier pantalla o modal dentro de **ProyectoSueldos**:

- Hacé clic en ![Botón Ayuda](/img/buttons/btn-open-contextual-manual.png) **Ayuda** en la barra superior o presioná la tecla <kbd>F1</kbd> para abrir este manual en el panel lateral derecho sobre exactamente la interfaz o modal activo.
- Activá el interruptor **Seguir** en la cabecera del panel lateral para que la guía acompañe automáticamente cada cambio de módulo, pestaña o modal que abras, o usá ![Botón Sincronizar](/img/buttons/btn-manual-sync-context.png) **Sincronizar** si navegaste libremente por el manual y querés regresar al capítulo de la pantalla actual.
- Usá ![Botón Portada](/img/buttons/btn-manual-nav-home.png) para volver a esta portada, ![Botón Errores Frecuentes](/img/buttons/btn-manual-nav-errors.png) para consultar validaciones frecuentes y ![Botón Nueva Pestaña](/img/buttons/btn-manual-open-new-tab.png) **Nueva pestaña** para abrir la guía a pantalla completa.

::: info Privacidad y Carácter Ilustrativo de Ejemplos (Ley 25.326)
Todas las capturas y ejemplos numéricos de este manual utilizan **exclusivamente datos sintéticos ficticios** (`Empresa Demo S.A.`, CUIT `30-71000001-9` y legajos modelo). Los parámetros tributarios, topes previsionales (Art. 9 Ley 24.241) y escalas de Ganancias (Art. 94 LIG) exhibidos son **ilustrativos** y deben contrastarse con los valores vigentes cargados en cada tenant.
:::
