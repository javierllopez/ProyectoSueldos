# Emisión de Informes Personalizados (`#pane-reports-runner`)

**Ruta en App:** Barra superior → **Sueldos** → **Generador de Informes** → **Emisión de Informes**

Ejecuta plantillas de reportes gerenciales, contables o por centro de costos sobre uno o múltiples períodos de liquidación, mostrando tablas dinámicas con subtotales, gráficos comparativos y exportación inmediata a **Excel (`.xlsx`)**, **PDF** o **Impresión A4**.

![Vista de Emisión de Informes](/img/screens/generador-reportes.png)

## Controles de la Pantalla Principal

| Control / Botón | ID | Función |
| :--- | :--- | :--- |
| ![Botón Configurar / Emitir Informe](/img/buttons/report-config-run.png) **Configurar / Emitir Informe** | `#btn-open-report-runner-modal` | Abre [`#modal-report-runner-params`](#modal-report-runner-params) para elegir plantilla, rango de períodos, filtros de agrupación y rango de legajos. |
| ![Botón Diseñar Nueva Plantilla](/img/buttons/report-new-tpl.png) **Diseñar Nueva Plantilla** | `#btn-reports-runner-new-template` | Abre el asistente creador en [Constructor de Reportes](/07-configuracion-y-reportes/constructor-reportes#modal-report-wizard). |
| ![Botón Editar Plantilla Actual](/img/buttons/report-edit-tpl.png) **Editar Plantilla Actual** | `#btn-reports-runner-edit-template` | Carga la plantilla actualmente seleccionada en el asistente para editar sus columnas, agrupaciones o gráficos. |
| **Selectores sincronizados** | `#reports-runner-template-select`, `#reports-runner-period-select` | Mantienen sincronizada la plantilla y período elegidos en el visor y permiten re-ejecutar con `#btn-reports-runner-execute`. |
| ![Botón Exportar a Excel](/img/buttons/report-export-excel.png) **Exportar a Excel (.xlsx)** | `#btn-reports-runner-export-excel` | Descarga la tabla resultante completa con formatos numéricos nativos en Excel. |
| ![Botón Exportar a PDF](/img/buttons/report-export-pdf.png) **Exportar a PDF** | `#btn-reports-runner-export-pdf` | Emite PDF formal con encabezado de la empresa activa y totales. |
| ![Botón Imprimir](/img/buttons/report-print.png) **Imprimir** | `#btn-reports-runner-print` | Envía el informe a la cola de impresión A4 del navegador. |

---

## Modal Configuración de Emisión (`#modal-report-runner-params`) {#modal-report-runner-params}

Se abre automáticamente al ingresar al módulo o al pulsar **Configurar / Emitir Informe**:

1. **1. Informe a Emitir** (`#rr-modal-template-select`): Elegí una plantilla del sistema o personalizada.
2. **2. Rango de Períodos de Liquidación (`#rr-modal-period-from` a `#rr-modal-period-to`):** Seleccioná un período único o un rango multiperíodo (ej. *Enero a Diciembre*), eligiendo el criterio de consolidación:
   - **Sumar datos de los períodos:** Consolida en una fila por colaborador los totales del rango.
   - **Agrupar por Período:** Muestra cada período como nivel agrupador superior.
3. **3. Filtro por Grupo de Selección (`#rr-modal-group1-select`, `#rr-modal-group2-select`):** Filtra por Sector, CCT o Puesto cuando la plantilla tiene agrupaciones definidas.
4. **4. Rango de Legajos (`#rr-modal-emp-from` a `#rr-modal-emp-to`):** Acotá un tramo de legajos o restaurá todos con **Incluir Todos los Legajos** (`#btn-rr-modal-emp-reset-all`).

- Botones: ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Emitir Informe](/img/buttons/rr-execute.png) **Emitir Informe** (`#btn-rr-modal-execute`).
