# Impuesto a las Ganancias — Liquidación Mensual (`#it-pane-monthly`)

**Ruta en App:** Barra superior → **Sueldos** → **Impuesto a las Ganancias** → **Liquidación Mensual**

Determina mensualmente de forma acumulativa (criterio de lo percibido, Art. 24 LIG y RG AFIP/ARCA 4003-E) la retención o reintegro de Impuesto a las Ganancias 4ta Categoría para toda la nómina, computando remuneraciones habituales, prorrateo 1/12 de SAC, regla del 20% para conceptos no habituales, deducciones personales Art. 30, cargas de familia, pluriempleo y deducciones generales SiRADIG F.572 Web.

![Vista de Ganancias Liquidación Mensual](/img/screens/ganancias-mensual.png)

## Barra Global, Filtros y Controles Superiores

| Control / Botón | ID | Descripción |
| :--- | :--- | :--- |
| **Período Fiscal** (cabecera) | `#it-global-year-select` | Selecciona el ejercicio fiscal (ej. `2026`) compartido por las 5 pestañas de Ganancias. |
| **Mes** | `#it-monthly-month-select` | Mes del ejercicio a consultar, calcular o exportar a nómina. |
| **Buscador** | `#it-monthly-search-employee` | Filtra por apellido, nombre, legajo o CUIL. |
| **Switch `Solo con saldo`** | `#it-monthly-filter-withholding-only` | Muestra únicamente colaboradores con retención o devolución neta en el mes. |
| **KPIs del mes** | — | Estado (`Calculado` / `Sin calcular`), cantidad evaluada, suma de Retenciones (`Ret.`), suma de Reintegros (`Reint.`) y cantidad `Con Saldo`. |
| ![Botón Calcular](/img/buttons/it-calc-monthly.png) **Calcular** | `#btn-it-calculate-monthly` | Procesa la determinación acumulativa hasta el mes elegido considerando pagos realizados dentro del mes y topes vigentes. |
| ![Botón Exportar](/img/buttons/it-open-export.png) **Exportar** | `#btn-it-open-export-modal` | Abre [`#modal-income-tax-export-payroll`](#modal-income-tax-export-payroll) para volcar las retenciones y reintegros como novedades del período en Sueldos. |

## Tabla de Liquidación Mensual, Paginación y Detalle por Renglón

Columnas: `Colaborador`, `Remuneraciones`, `Deduc. Ley / Gral`, `Deduc. Art. 30`, `Base Imponible`, `Impuesto / Prev.`, `Saldo Mes`.  
Al pie: selector de tamaño de página (`#it-monthly-page-size`) y botones ![Botón Anterior / Siguiente](/img/buttons/generic-prev-next.png) (`#btn-it-monthly-prev`, `#btn-it-monthly-next`).

En cada renglón aparece el botón analítico ![Botón Ver Desglose Analítico](/img/buttons/it-row-detail.png), que abre [`#modal-income-tax-row-detail`](#modal-income-tax-row-detail).

---

## Modal Exportar Retenciones a Nómina del Período (`#modal-income-tax-export-payroll`) {#modal-income-tax-export-payroll}

Vuelca el saldo positivo (retención) o negativo (reintegro) del mes directamente en las novedades de una liquidación abierta compatible:
- **Período de Sueldos Destino** (`#it-export-period-select`): Solo lista liquidaciones **no cerradas** correspondientes al mismo mes y año fiscal.
- **Concepto para Retención (Percepción)** (`#it-export-withholding-concept`): Concepto de deducción (ARCA `810008` / retención 4ta categoría).
- **Concepto para Devolución / Reintegro** (`#it-export-refund-concept`): Concepto de devolución para saldos a favor del trabajador.
- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Confirmar e Impactar en Novedades](/img/buttons/it-export-confirm.png) **Confirmar e Impactar en Novedades** (`#btn-submit-export-payroll`).

---

## Modal Desglose Analítico del Colaborador (`#modal-income-tax-row-detail`) {#modal-income-tax-row-detail}

Exhibe la planilla papel de trabajo completa del trabajador hasta el mes analizado: remuneraciones gravadas habituales y diferimientos del 20% no habituales, 1/12 de SAC y ajuste semestral, pluriempleo cargado, aportes obligatorios + SiRADIG con topes anuales, MNI + Deducción Especial + Cargas de Familia Art. 30, tramo de escala Art. 94 aplicada, impuesto determinado acumulado menos retenciones previas y saldo final del mes.

- Incluye botones ![Botón Imprimir PDF A4](/img/buttons/it-detail-pdf.png) **Imprimir PDF (A4)** (`#btn-it-detail-print-pdf`, `#btn-it-detail-print-pdf-footer`) y ![Botón Cerrar](/img/buttons/generic-close.png) **Cerrar**.

::: info Alcance Normativo
La determinación respeta la tipificación impositiva asignada a cada concepto (`incomeTaxTreatment`: Habitual, No Habitual 20%, SAC, Exento, Indemnización Art. 245, etc.). Verificá la correcta tipificación de tus conceptos en [Conceptos y Depurador](/07-configuracion-y-reportes/conceptos-y-depurador).
:::
