# Informes y Estadísticas Disciplinarias (`#pane-personnel-disc-reports`)

**Ruta en App:** Barra superior → **Personal** → **Régimen Disciplinario** → **Informes**

Genera listados analíticos y gráficos estadísticos de incidentes y sanciones entre fechas, listos para consulta en pantalla, impresión A4 o descarga PDF.

![Vista de Reportes Disciplinarios](/img/screens/reportes-disciplinarios.png)

## Parámetros de Emisión y Controles

| Control / Botón | ID | Descripción |
| :--- | :--- | :--- |
| **1. Seleccione el Informe a Emitir `*`** | `#disc-report-type-select` | 4 reportes disponibles:<br>1) Detalle de incidentes registrados entre fechas (Agrupado por tipo)<br>2) Cantidades totales y estadísticas de incidentes (Gráficos)<br>3) Detalle de sanciones registradas entre fechas (Agrupado por tipo)<br>4) Cantidades totales y estadísticas de sanciones (Gráficos) |
| **2. Fecha Desde `*`** / **3. Fecha Hasta `*`** | `#disc-report-date-from`, `#disc-report-date-to` | Rango cronológico obligatorio para filtrar eventos. |
| **4. Colaborador** | `#disc-report-employee-select` | `Todos los Colaboradores` o un legajo particular. |
| ![Botón Emitir](/img/buttons/pers-disc-emit.png) **Emitir** | `#btn-disc-report-execute` | Ejecuta la consulta y renderiza tablas o gráficos ApexCharts en `#disc-reports-results-container`. |
| ![Botón Imprimir A4](/img/buttons/generic-print-a4.png) **Imprimir A4** | `#btn-disc-report-print` | Se habilita en cabecera al emitir el informe para impresión limpia A4. |
| ![Botón Descargar PDF A4](/img/buttons/generic-pdf-a4.png) **Descargar PDF A4** | `#btn-disc-report-pdf` | Genera documento PDF A4 descargable. |
