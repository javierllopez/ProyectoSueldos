# Diseñador de Plantillas de Informes

**Ruta en App:** Barra superior → **Sueldos** → **Generador de Informes** → **Diseñador de Plantillas**

Permite construir plantillas reutilizables combinando campos de legajo, fórmulas de sumas/restas de conceptos y totales de liquidación, niveles de subtotales y gráficos ApexCharts.

![Vista de Constructor de Reportes](/img/screens/constructor-reportes.png)

## Controles de Pantalla

- ![Botón Abrir Asistente de Nueva Plantilla](/img/buttons/report-launch-wizard.png) **Abrir Asistente de Nueva Plantilla**: Abre el asistente paso a paso [Asistente Diseñador de Plantilla](#modal-report-wizard).
- ![Botón Ir a Emisión de Informes](/img/buttons/report-go-runner.png) **Ir a Emisión de Informes**: Regresa al emisor.

---

## Modal Asistente Diseñador de Plantilla {#modal-report-wizard}

El asistente guía la creación o edición en pasos estructurados:

### Paso 1 — Columnas de Personal y Columnas Calculadas de Nómina

- **Campos de Legajo / RR. HH.:** Seleccioná e incorporá columnas (`Incluir →`), reordenalas con flechas subir/bajar o quitalas (`×`).
- **Constructor de Columnas de Nómina:**
 - Elegí entre **Totales Liquidación** o **Conceptos Individuales** (con buscador de conceptos).
 - Combiná múltiples rubros en una misma columna usando ![Botón Sumar](/img/buttons/rw-term-sum.png) **+ Sumar**, ![Botón Restar](/img/buttons/rw-term-sub.png) **- Restar** o agregá una columna directa en un clic con ![Botón Directo](/img/buttons/rw-term-direct.png) **⚡ Directo**.
 - Vacía términos con **Vaciar**, cancelá edición de columna con el botón **Cancelar edición** o agregá la columna armada con ![Botón Guardar Columna](/img/buttons/rw-save-paycol.png) **Guardar Columna en el Informe**.
 - En las columnas ya añadidas podés alternar signo (`+`/`-`), editar, subir/bajar orden o eliminar.

### Paso 2 — Agrupaciones y Subtotales

- Definí **Nivel 1 — Agrupar principalmente por** y **Nivel 2 — Sub-agrupar internamente por**, o usá accesos rápidos **`+ Departamento`**, **`+ Convenio (CCT)`**, **`+ Puesto / Cargo`**.
- Elegí **Ubicación de la fila de Subtotales** (`Al Pie del Grupo` vs. `En el Encabezado`) y si querés **Mostrar % sobre el Total General en la misma línea**.

### Paso 3 — Gráficos Comparativos (Opcional)

- Activá **Mostrar Gráfico en el Informe**.
- Configurá: **1. Tipo de Gráfico** (`Barras`, `Anillo / Dona`, `Torta (Pie)`, `Líneas`), **2. Título del Gráfico**, **3. Eje X / Categoría** y **4. Serie / Eje Y**.

### Paso 4 — Identidad y Guardado

- Completá **Nombre a mostrar en Emisión de Informes `*`**, **Título del Informe a mostrar en el documento `*`**, **Categoría** y **Descripción Breve**.

### Navegación del Asistente y Eliminación Segura (**Confirmar Eliminación**) {#modal-confirm-delete}

- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Anterior](/img/buttons/rw-prev.png) **Anterior** · ![Botón Siguiente Paso](/img/buttons/rw-next.png) **Siguiente Paso** · ![Botón Confirmar y Guardar Plantilla](/img/buttons/rw-save-confirm.png) **Confirmar y Guardar Plantilla**.
- Cualquier eliminación confirmada desde éste u otros listados utiliza el cuadro de confirmación de eliminación con ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** y ![Botón Eliminar](/img/buttons/generic-confirm-delete.png) **Eliminar**.
