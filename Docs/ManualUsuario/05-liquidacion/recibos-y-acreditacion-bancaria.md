# Recibos y Acreditación Bancaria

**Ruta en App:** Barra superior → **Sueldos** → [Períodos y Liquidaciones](/05-liquidacion/periodos-y-liquidaciones) → botón ![Botón Ver Recibos](/img/buttons/period-row-slips.png) (también accesible desde un colaborador recién liquidado)

Visualiza, audita, imprime en lote A4 todos los recibos oficiales generados (Ley N.º 20.744 Art. 140 y Ley N.º 27.802 / Dec. 407/2026 con Sección 2 de Contribuciones Patronales) y emite los archivos **TXT de Acreditación Bancaria** junto con planillas de control para Tesorería.

![Vista de Recibos de Sueldo](/img/screens/recibos-y-acreditacion-bancaria.png)

## Barra Superior, Filtros y Acciones Masivas

| Control / Botón | Función |
| :--- | :--- |
| **Filtro `Sector:`** | Filtra los recibos por departamento. |
| **Buscador `Buscar:`** | Filtra en tiempo real por Legajo, Apellido, Nombre o CUIL. |
| ![Botón Volver a Períodos](/img/buttons/settlement-back.png) **Volver a Períodos y Liquidaciones** | Vuelve a [Períodos y Liquidaciones](/05-liquidacion/periodos-y-liquidaciones). |
| ![Botón Acreditación Bancaria](/img/buttons/slips-bank-accreditation.png) **Acreditación Bancaria** | Abre [ventana de Acreditación Bancaria](#modal-bank-accreditation) para emitir el TXT de transferencias de haberes. |
| ![Botón Imprimir Lote](/img/buttons/slips-print-batch.png) **Imprimir Lote** | Genera un único PDF / cola de impresión A4 con todos los recibos filtrados listos para firma. |

## Tabla de Recibos y Acciones por Fila

Columnas: `Colaborador / Legajo` (con acceso directo de edición de días LSD Reg. 02 usando ![Botón Editar Días LSD](/img/buttons/slip-row-edit-days.png)), `Sector / Puesto`, `Bruto / Ret. ($)`, `Neto a Cobrar ($)`, `Estado` y `Acción`. Paginación `5 / 8 / 12 / 20`.

| Botón por fila | Función |
|:--- |:--- |
| ![Botón Ver Recibo](/img/buttons/slip-row-view.png) **Ver e imprimir recibo oficial** | Abre [Visor y Auditoría de Recibo](#modal-view-payslip) en la pestaña del comprobante oficial A4. |
| ![Botón Auditoría Recibo](/img/buttons/slip-row-audit.png) **Auditoría de liquidación** | Abre [Visor y Auditoría de Recibo](#tab-payslip-audit) directamente en la pestaña pericial de todos los conceptos, variables y auxiliares. |
| ![Botón Eliminar Recibo](/img/buttons/generic-delete-icon.png) **Eliminar recibo** | Elimina un recibo si la liquidación aún está abierta. Cuando la liquidación fue cerrada definitivamente, aparece bloqueado (inmutable). |

---

## Modal Visor y Auditoría de Recibo {#modal-view-payslip}

### Pestaña 1 — Recibo Oficial A4 {#tab-payslip-official}
Formato legal completo con datos de empleador/trabajador (Art. 140 LCT, incluyendo puesto y categoría profesional individual asignada al colaborador), detalle de haberes y retenciones, neto en números y letras, Sección 2 de **Contribuciones Patronales Detalladas** (Art. 140 inc. j LCT / Ley 27.802 / Dec. 407/2026) y bloque de firmas. Incluye botón ![Botón Imprimir / Guardar en PDF](/img/buttons/slip-modal-print-pdf.png) **Imprimir / Guardar en PDF**.

### Pestaña 2 — Auditoría Pericial {#tab-payslip-audit}
Desglosa todos los conceptos evaluados (incluidos los conceptos auxiliares internos que no imprimen en el recibo), fórmulas aplicadas paso a paso, topes aplicados y bases imponibles LSD.

---

## Modal Acreditación Bancaria de Haberes {#modal-bank-accreditation}

Prepara el lote de pagos bancarios con conciliación contable exacta (`Total Liquidado = Lote TXT + Excluidos`), prevención de doble pago por SHA-256 y planillas de Tesorería en Excel y PDF. En cabecera dispone de ayuda directa ![Botón Ayuda Acreditación](/img/buttons/modal-help-teal.png).

### Parámetros de Cabecera y Excepciones Legales

| Control / Campo | Regla Operativa y Legal |
| :--- | :--- |
| **Canal / Layout Bancario** | Selecciona formato oficial de destino (Banco Nación BNA Haberes, Santander, Galicia, BBVA, Macro, Banco Provincia, Interbanking / SNP Genérico CSV-TXT). |
| **Fecha Acreditación** | Fecha valor en que el banco debe acreditar los sueldos. |
| **Concepto** / **Banco Destino** / **N° Envío / Lote** | Filtro opcional para emitir archivo separado solo para cuentas del mismo banco vs. resto por cámara compensadora, y número de secuencia del envío en el día. |
| **Permitir CVU (000...) excepcionalmente** | Por defecto **bloquea CVUs de billeteras virtuales** (`000...`) conforme **Art. 124 LCT / Ley 27.802**. Tildar este checkbox exige confirmación explícita y deja constancia auditada en el historial del lote. |
| **Datos bancarios de empresa pagadora** | Permite revisar o completar CBU de débito, número de cuenta, sucursal y código de convenio empresa; marcando **Guardar datos bancarios en Empresa** los persiste para futuros pagos. |
| **Confirmación de liquidación abierta** | Requerido cuando se exporta antes del cierre definitivo (**Borrador** o **Calculada**), dejando marca visible para Tesorería. |
| ![Botón Recalcular Pre-validación](/img/buttons/bank-acc-reload.png) **Recalcular pre-validación** | Re-ejecuta las validaciones BCRA/duplicados tras cambiar parámetros. |

### 4 Pestañas de Conciliación y Tesorería

#### 1. Acreditables {#bank-acc-tab-ready}
Nómina válida lista para incluir en el TXT (`Inc.`, `Legajo`, `Colaborador / CUIL`, `Banco Destino`, `CBU (22 dígitos)`, `Neto a Transferir`, `Observaciones`). Buscador de legajos.

#### 2. Excluidos {#bank-acc-tab-excluded}
Colaboradores excluidos automáticamente con su causa exacta (`CBU faltante`, `CBU inválido`, `CBU duplicado`, `CVU 000... bloqueado`, `Neto <= 0`): `Legajo`, `Colaborador / CUIL`, `CBU Registrada`, `Neto`, `Motivo de Exclusión` y botón ![Botón Incluir](/img/buttons/bank-acc-include-emp.png) **Incluir** cuando la exclusión es subsanable/manual.

#### 3. Por Banco {#bank-acc-tab-banks}
Distribución estadística por entidad BCRA destino (`Código BCRA`, `Entidad Bancaria Destino`, `Cantidad`, `Total a Transferir`, `% del Lote`).

#### 4. Historial Lotes {#bank-acc-tab-batches}
Bitácora auditable de envíos emitidos (`Fecha / Hora`, `Canal / Archivo`, `Sec.`, `F. Acred.`, `Reg.`, `Total Transferido`, `SHA-256 / Usuario`) para impedir pagos duplicados accidentales.

### Botones de Salida en Pie del Modal

- ![Botón Planilla Excel](/img/buttons/bank-acc-excel.png) **Planilla Tesorería (Excel)**: Descarga `.xlsx` multi-hoja con acreditables, excluidos y conciliación.
- ![Botón Planilla PDF A4](/img/buttons/bank-acc-pdf.png) **Planilla Tesorería (PDF A4)**: Genera informe imprimible A4 con bloque de firmas de aprobación de Tesorería/RR. HH.
- ![Botón Descargar TXT Bancario](/img/buttons/bank-acc-download-txt.png) **Descargar TXT Bancario**: Genera y registra el lote `.txt` oficial listo para subir al *Home Banking* o portal corporativo del banco.
- ![Botón Cerrar](/img/buttons/generic-close.png) **Cerrar**.
