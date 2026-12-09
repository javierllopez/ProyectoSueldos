# Impuesto a las Ganancias — Liquidación Anual y F.1359 (`#it-pane-annual`)

**Ruta en App:** Barra superior → **Sueldos** → **Impuesto a las Ganancias** → **Anual & F. 1359**

Ejecuta el cierre anual definitivo de 4ta Categoría para el ejercicio fiscal (RG AFIP/ARCA 4003-E / F.1359), consolidando remuneraciones gravadas, exentas y no alcanzadas de todo el año, deducciones reales computadas (eliminando el prorrateo 1/12 de SAC contra el SAC real abonado), impuesto determinado anual e importes ya retenidos, y genera el archivo oficial de posición larga **F.1359 (`.txt`)**.

![Vista de Ganancias Liquidación Anual F.1359](/img/screens/ganancias-anual-f1359.png)

## Controles de Acción

| Control / Botón | ID | Descripción |
| :--- | :--- | :--- |
| **Período Fiscal** (cabecera) | `#it-global-year-select` | Selecciona el ejercicio fiscal anual a cerrar y exportar. |
| ![Botón Calcular Liquidación Anual](/img/buttons/it-calc-annual.png) **Calcular Liquidación Anual** | `#btn-it-calc-annual` | Procesa la liquidación anual definitiva comparando impuesto determinado total contra retenciones acumuladas para determinar saldo a retener o a devolver en el período de ajuste (abril del año siguiente). |
| ![Botón Descargar F.1359](/img/buttons/it-download-f1359.png) **Descargar F.1359 (.txt)** | `#btn-it-download-f1359` | Genera y descarga el archivo posicional oficial F.1359 (Registros 01 a 06) con detalle de remuneraciones gravadas/exentas, deducciones Art. 30, SiRADIG y retenciones netas para presentar ante ARCA. |

::: tip Exportación ante Distractos
Para empleados egresados durante el ejercicio, el F.1359 informativo/final también refleja el cierre anticipado al mes de cese conforme RG 4003-E.
:::
