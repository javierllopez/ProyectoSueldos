# Diseñador de Plantillas de Informes (`#pane-reports-builder`)

**Ruta en App:** Barra superior → **Sueldos** → **Generador de Informes** → **Diseñador de Plantillas**

Permite construir plantillas reutilizables combinando campos de legajo, fórmulas de sumas/restas de conceptos y totales de liquidación, niveles de subtotales y gráficos ApexCharts.

![Vista de Constructor de Reportes](/img/screens/constructor-reportes.png)

## Controles de Pantalla

- ![Botón Abrir Asistente de Nueva Plantilla](/img/buttons/report-launch-wizard.png) **Abrir Asistente de Nueva Plantilla** (`#btn-launch-wizard-from-pane`): Abre el asistente paso a paso [`#modal-report-wizard`](#modal-report-wizard).
- ![Botón Ir a Emisión de Informes](/img/buttons/report-go-runner.png) **Ir a Emisión de Informes** (`#btn-cancel-report-builder`): Regresa al emisor (`#pane-reports-runner`).

---

## Modal Asistente Diseñador de Plantilla (`#modal-report-wizard`) {#modal-report-wizard}

El asistente guía la creación o edición en pasos estructurados:

### Paso 1 — Columnas de Personal y Columnas Calculadas de Nómina

- **Campos de Legajo / RR. HH.:** Seleccioná e incorporá columnas (`Incluir →`), reordenalas con flechas subir/bajar o quitalas (`×`).
- **Constructor de Columnas de Nómina (`#rw-paycol-title`, `#rw-paycol-format`):**
  - Elegí entre **Totales Liquidación** (`#rw-tab-totals`) o **Conceptos Individuales** (`#rw-tab-concepts`, con buscador `#rw-concept-search`).
  - Combiná múltiples rubros en una misma columna usando ![Botón Sumar](/img/buttons/rw-term-sum.png) **+ Sumar**, ![Botón Restar](/img/buttons/rw-term-sub.png) **- Restar** o agregá una columna directa en un clic con ![Botón Directo](/img/buttons/rw-term-direct.png) **⚡ Directo**.
  - Vacía términos con **Vaciar** (`#btn-rw-clear-terms`), cancelá edición de columna con `#btn-rw-cancel-edit-col` o agregá la columna armada con ![Botón Guardar Columna](/img/buttons/rw-save-paycol.png) **Guardar Columna en el Informe** (`#btn-rw-save-paycol`).
  - En las columnas ya añadidas podés alternar signo (`+`/`-`), editar, subir/bajar orden o eliminar.

### Paso 2 — Agrupaciones y Subtotales

- Definí **Nivel 1 — Agrupar principalmente por** (`#rw-group-level-1`) y **Nivel 2 — Sub-agrupar internamente por** (`#rw-group-level-2`), o usá accesos rápidos **`+ Departamento`**, **`+ Convenio (CCT)`**, **`+ Puesto / Cargo`**.
- Elegí **Ubicación de la fila de Subtotales** (`Al Pie del Grupo` vs. `En el Encabezado`) y si querés **Mostrar % sobre el Total General en la misma línea** (`#rw-group-show-pct`).

### Paso 3 — Gráficos Comparativos (Opcional)

- Activá **Mostrar Gráfico en el Informe** (`#rw-chart-enabled`).
- Configurá: **1. Tipo de Gráfico** (`Barras`, `Anillo / Dona`, `Torta (Pie)`, `Líneas`), **2. Título del Gráfico** (`#rw-chart-title`), **3. Eje X / Categoría** (`#rw-chart-x`) y **4. Serie / Eje Y** (`#rw-chart-y`).

### Paso 4 — Identidad y Guardado

- Completá **Nombre a mostrar en Emisión de Informes `*`** (`#rw-tpl-name`), **Título del Informe a mostrar en el documento `*`** (`#rw-tpl-report-title`), **Categoría** (`#rw-tpl-category`) y **Descripción Breve** (`#rw-tpl-desc`).

### Navegación del Asistente y Eliminación Segura (`#modal-confirm-delete`) {#modal-confirm-delete}

- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Anterior](/img/buttons/rw-prev.png) **Anterior** (`#btn-rw-prev`) · ![Botón Siguiente Paso](/img/buttons/rw-next.png) **Siguiente Paso** (`#btn-rw-next`) · ![Botón Confirmar y Guardar Plantilla](/img/buttons/rw-save-confirm.png) **Confirmar y Guardar Plantilla** (`#btn-rw-save-confirm`).
- Cualquier eliminación confirmada desde éste u otros listados utiliza el cuadro transversal `#modal-confirm-delete` con ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** y ![Botón Eliminar](/img/buttons/generic-confirm-delete.png) **Eliminar** (`#btn-confirm-delete-action`).
