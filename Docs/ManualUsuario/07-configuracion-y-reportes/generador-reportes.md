# Emisión de Informes Personalizados

**Ruta en App:** Barra superior → **Sueldos** → **Generador de Informes** → **Emisión de Informes**

Ejecuta plantillas de reportes gerenciales, contables o por centro de costos sobre uno o múltiples períodos de liquidación, mostrando tablas dinámicas con subtotales, gráficos comparativos y exportación inmediata a **Excel (`.xlsx`)**, **PDF** o **Impresión A4**.

![Vista de Emisión de Informes](/img/screens/generador-reportes.png)

## Controles de la Pantalla Principal

| Control / Botón | Función |
| :--- | :--- |
| ![Botón Configurar / Emitir Informe](/img/buttons/report-config-run.png) **Configurar / Emitir Informe** | Abre [ventana de Configuración de Emisión](#modal-report-runner-params) para elegir plantilla, rango de períodos, filtros de agrupación y rango de legajos. |
| ![Botón Diseñar Nueva Plantilla](/img/buttons/report-new-tpl.png) **Diseñar Nueva Plantilla** | Abre el asistente creador en [Constructor de Reportes](/07-configuracion-y-reportes/constructor-reportes#modal-report-wizard). |
| ![Botón Editar Plantilla Actual](/img/buttons/report-edit-tpl.png) **Editar Plantilla Actual** | Carga la plantilla actualmente seleccionada en el asistente para editar sus columnas, agrupaciones o gráficos. |
| **Selectores sincronizados** | Mantienen sincronizada la plantilla y período elegidos en el visor y permiten re-ejecutar desde el panel. |
| ![Botón Exportar a Excel](/img/buttons/report-export-excel.png) **Exportar a Excel (.xlsx)** | Descarga la tabla resultante completa con formatos numéricos nativos en Excel. |
| ![Botón Exportar a PDF](/img/buttons/report-export-pdf.png) **Exportar a PDF** | Emite PDF formal con encabezado de la empresa activa y totales. |
| ![Botón Imprimir](/img/buttons/report-print.png) **Imprimir** | Envía el informe a la cola de impresión A4 del navegador. |

---

## Modal Configuración de Emisión {#modal-report-runner-params}

Se abre automáticamente al ingresar al módulo o al pulsar **Configurar / Emitir Informe**:

1. **1. Informe a Emitir**: Elegí una plantilla del sistema o personalizada.
2. **2. Rango de Períodos de Liquidación (a):** Seleccioná un período único o un rango multiperíodo (ej. *Enero a Diciembre*), eligiendo el criterio de consolidación:
 - **Sumar datos de los períodos:** Consolida en una fila por colaborador los totales del rango.
 - **Agrupar por Período:** Muestra cada período como nivel agrupador superior.
3. **3. Filtro por Grupo de Selección:** Filtra por Sector, CCT o Puesto cuando la plantilla tiene agrupaciones definidas.
4. **4. Rango de Legajos (a):** Acotá un tramo de legajos o restaurá todos con **Incluir Todos los Legajos**.

- Botones: ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Emitir Informe](/img/buttons/rr-execute.png) **Emitir Informe**.

::: info Precisión en Fechas, Días Trabajados y Gráficos
Los filtros comparativos y rangos sobre campos de fecha (como fecha de ingreso) se evalúan en orden cronológico real. En liquidaciones sin días ordinarios (ej. SAC, vacaciones o ajustes con **0** días trabajados), el informe conserva el valor `0` exacto sin reemplazarlo por `30`. Los gráficos comparativos se calculan siempre sobre los importes originales, incluso cuando la tabla muestra columnas en porcentaje del grupo o del total.
:::
