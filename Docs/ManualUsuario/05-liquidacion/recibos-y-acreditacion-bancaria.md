# Recibos y Acreditación Bancaria (`#pane-payroll-slips`)

**Ruta en App:** Barra superior → **Sueldos** → [Períodos y Liquidaciones](/05-liquidacion/periodos-y-liquidaciones) → botón ![Botón Ver Recibos](/img/buttons/period-row-slips.png) (también accesible desde un colaborador recién liquidado)

Visualiza, audita, imprime en lote A4 todos los recibos oficiales generados (Ley N.º 20.744 Art. 140 y Ley N.º 27.802 / Dec. 407/2026 con Sección 2 de Contribuciones Patronales) y emite los archivos **TXT de Acreditación Bancaria** junto con planillas de control para Tesorería.

![Vista de Recibos de Sueldo](/img/screens/recibos-y-acreditacion-bancaria.png)

## Barra Superior, Filtros y Acciones Masivas

| Control / Botón | ID | Función |
| :--- | :--- | :--- |
| **Filtro `Sector:`** | `#slips-department-filter` | Filtra los recibos por departamento. |
| **Buscador `Buscar:`** | `#slips-search-input` | Filtra en tiempo real por Legajo, Apellido, Nombre o CUIL. |
| ![Botón Volver a Períodos](/img/buttons/settlement-back.png) **Volver a Períodos y Liquidaciones** | `#btn-back-from-slips` | Vuelve a [`#pane-payroll-periods`](/05-liquidacion/periodos-y-liquidaciones). |
| ![Botón Acreditación Bancaria](/img/buttons/slips-bank-accreditation.png) **Acreditación Bancaria** | `#btn-open-bank-accreditation-from-slips` | Abre [`#modal-bank-accreditation`](#modal-bank-accreditation) para emitir el TXT de transferencias de haberes. |
| ![Botón Imprimir Lote](/img/buttons/slips-print-batch.png) **Imprimir Lote** | `#btn-export-slips-batch` | Genera un único PDF / cola de impresión A4 con todos los recibos filtrados listos para firma. |

## Tabla de Recibos y Acciones por Fila

Columnas: `Colaborador / Legajo` (con acceso directo de edición de días LSD Reg. 02 usando ![Botón Editar Días LSD](/img/buttons/slip-row-edit-days.png)), `Sector / Puesto`, `Bruto / Ret. ($)`, `Neto a Cobrar ($)`, `Estado` y `Acción`. Paginación `5 / 8 / 12 / 20` con `#slips-page-size-select`.

| Botón por fila | Función |
| :--- | :--- |
| ![Botón Ver Recibo](/img/buttons/slip-row-view.png) **Ver e imprimir recibo oficial** | Abre [`#modal-view-payslip`](#modal-view-payslip) en la pestaña del comprobante oficial A4. |
| ![Botón Auditoría Recibo](/img/buttons/slip-row-audit.png) **Auditoría de liquidación** | Abre [`#modal-view-payslip`](#tab-payslip-audit) directamente en la pestaña pericial de todos los conceptos, variables y auxiliares. |
| ![Botón Eliminar Recibo](/img/buttons/generic-delete-icon.png) **Eliminar recibo** | Elimina un recibo si la liquidación aún está abierta. Cuando la liquidación fue cerrada definitivamente, aparece bloqueado (inmutable). |

---

## Modal Visor y Auditoría de Recibo (`#modal-view-payslip`) {#modal-view-payslip}

1. **Pestaña 1 — Recibo Oficial A4 (`#tab-payslip-official`):** {#tab-payslip-official}
   Formato legal completo con datos de empleador/trabajador (Art. 140 LCT), detalle de haberes y retenciones, neto en números y letras, Sección 2 de **Contribuciones Patronales Detalladas** (Art. 140 inc. j LCT / Ley 27.802 / Dec. 407/2026) y bloque de firmas. Incluye botón ![Botón Imprimir / Guardar en PDF](/img/buttons/slip-modal-print-pdf.png) **Imprimir / Guardar en PDF** (`#btn-print-payslip`).
2. **Pestaña 2 — Auditoría Pericial (`#tab-payslip-audit`):** {#tab-payslip-audit}
   Desglosa todos los conceptos evaluados (incluidos los conceptos auxiliares `AUXILIAR` que no imprimen en el recibo), fórmulas aplicadas paso a paso, topes aplicados y bases imponibles LSD.

---

## Modal Acreditación Bancaria de Haberes (`#modal-bank-accreditation`) {#modal-bank-accreditation}

Prepara el lote de pagos bancarios con conciliación contable exacta (`Total Liquidado = Lote TXT + Excluidos`), prevención de doble pago por SHA-256 y planillas de Tesorería en Excel y PDF. En cabecera dispone de ayuda directa ![Botón Ayuda Acreditación](/img/buttons/modal-help-teal.png).

### Parámetros de Cabecera y Excepciones Legales

| Control / Campo | ID | Regla Operativa y Legal |
| :--- | :--- | :--- |
| **Canal / Layout Bancario** | `#bank-acc-channel` | Selecciona formato oficial de destino (Banco Nación BNA Haberes, Santander, Galicia, BBVA, Macro, Banco Provincia, Interbanking / SNP Genérico CSV-TXT). |
| **Fecha Acreditación** | `#bank-acc-date` | Fecha valor en que el banco debe acreditar los sueldos. |
| **Concepto** / **Banco Destino** / **N° Envío / Lote** | `#bank-acc-concept`, `#bank-acc-dest-filter`, `#bank-acc-sequence` | Filtro opcional para emitir archivo separado solo para cuentas del mismo banco vs. resto por cámara compensadora, y número de secuencia del envío en el día. |
| **Permitir CVU (000...) excepcionalmente** | `#bank-acc-allow-cvu` | Por defecto **bloquea CVUs de billeteras virtuales** (`000...`) conforme **Art. 124 LCT / Ley 27.802**. Tildar este checkbox exige confirmación explícita y deja constancia auditada en el historial del lote. |
| **Datos bancarios de empresa pagadora** | `#bank-acc-company-bankname`, `#bank-acc-company-cbu`, `#bank-acc-company-account`, `#bank-acc-company-branch`, `#bank-acc-company-agreement`, `#bank-acc-save-company-params` | Permite revisar o completar CBU de débito, número de cuenta, sucursal y código de convenio empresa; marcando **Guardar datos bancarios en Empresa** los persiste para futuros pagos. |
| **Confirmación de liquidación abierta** | `#bank-acc-confirm-open-period` | Requerido cuando se exporta antes del cierre definitivo (`DRAFT`/`CALCULATED`), dejando marca visible para Tesorería. |
| ![Botón Recalcular Pre-validación](/img/buttons/bank-acc-reload.png) **Recalcular pre-validación** | `#btn-bank-acc-reload` | Re-ejecuta las validaciones BCRA/duplicados tras cambiar parámetros. |

### 4 Pestañas de Conciliación y Tesorería

1. **Acreditables (`#bank-acc-tab-btn-ready` / `#bank-acc-tab-ready`):** {#bank-acc-tab-ready}
   Nómina válida lista para incluir en el TXT (`Inc.`, `Legajo`, `Colaborador / CUIL`, `Banco Destino`, `CBU (22 dígitos)`, `Neto a Transferir`, `Observaciones`). Buscador `#bank-acc-search-input`.
2. **Excluidos (`#bank-acc-tab-btn-excluded` / `#bank-acc-tab-excluded`):** {#bank-acc-tab-excluded}
   Colaboradores excluidos automáticamente con su causa exacta (`CBU faltante`, `CBU inválido`, `CBU duplicado`, `CVU 000... bloqueado`, `Neto <= 0`): `Legajo`, `Colaborador / CUIL`, `CBU Registrada`, `Neto`, `Motivo de Exclusión` y botón ![Botón Incluir](/img/buttons/bank-acc-include-emp.png) **Incluir** cuando la exclusión es subsanable/manual.
3. **Por Banco (`#bank-acc-tab-btn-banks` / `#bank-acc-tab-banks`):** {#bank-acc-tab-banks}
   Distribución estadística por entidad BCRA destino (`Código BCRA`, `Entidad Bancaria Destino`, `Cantidad`, `Total a Transferir`, `% del Lote`).
4. **Historial Lotes (`#bank-acc-tab-btn-batches` / `#bank-acc-tab-batches`):** {#bank-acc-tab-batches}
   Bitácora auditable de envíos emitidos (`Fecha / Hora`, `Canal / Archivo`, `Sec.`, `F. Acred.`, `Reg.`, `Total Transferido`, `SHA-256 / Usuario`) para impedir pagos duplicados accidentales.

### Botones de Salida en Pie del Modal

- ![Botón Planilla Excel](/img/buttons/bank-acc-excel.png) **Planilla Tesorería (Excel)** (`#btn-bank-acc-export-excel`): Descarga `.xlsx` multi-hoja con acreditables, excluidos y conciliación.
- ![Botón Planilla PDF A4](/img/buttons/bank-acc-pdf.png) **Planilla Tesorería (PDF A4)** (`#btn-bank-acc-print-a4`): Genera informe imprimible A4 con bloque de firmas de aprobación de Tesorería/RR. HH.
- ![Botón Descargar TXT Bancario](/img/buttons/bank-acc-download-txt.png) **Descargar TXT Bancario** (`#btn-bank-acc-download-txt`): Genera y registra el lote `.txt` oficial listo para subir al *Home Banking* o portal corporativo del banco.
- ![Botón Cerrar](/img/buttons/generic-close.png) **Cerrar**.
