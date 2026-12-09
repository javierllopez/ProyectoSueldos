# Liquidar Sueldos (`#pane-payroll-settlement`)

**Ruta en App:** Barra superior → **Sueldos** → [Períodos y Liquidaciones](/05-liquidacion/periodos-y-liquidaciones) → botón ![Botón Liquidar](/img/buttons/period-row-calc.png) en la fila de la liquidación deseada

Ejecuta el motor de cálculo de haberes sobre la liquidación seleccionada en tres modalidades: **Liquidación Individual**, **Selección / Lote** y **Liquidación General**.

![Vista de Liquidar Sueldos](/img/screens/liquidar-sueldos.png)

## Cabecera de Liquidación Activa y Botones Contextuales

| Control / Botón | ID | Función |
| :--- | :--- | :--- |
| ![Botón Asistente Liquidación Final](/img/buttons/settlement-final-assistant.png) **Asistente Liquidación Final** | `#btn-open-final-assistant` | Visible cuando la liquidación es de tipo **Liquidación Final**. Abre [`#modal-final-settlement-wizard`](#modal-final-settlement-wizard) para liquidar indemnizaciones y cese LCT. |
| ![Botón Volver a Períodos](/img/buttons/settlement-back.png) **Volver a Períodos y Liquidaciones** | `#btn-back-from-settlement` | Regresa al listado principal de períodos (`#pane-payroll-periods`). |
| ![Botón Ver Colaboradores Omitidos](/img/buttons/settlement-omitted.png) **Ver Colaboradores Omitidos** | `#btn-view-omitted-employees` | Abre [`#modal-omitted-employees`](#modal-omitted-employees) listando los legajos activos que no cumplieron criterios de inclusión en la última ejecución (por ejemplo, convenio excluyente o baja previa) y el motivo exacto. |

---

## Pestaña 1 — Liquidación Individual (`#tab-settlement-single`) {#tab-settlement-single}

Ideal para pruebas rápidas, corrección de un legajo puntual o recálculo tras modificar una novedad individual:
1. Seleccioná el colaborador en **Seleccione el colaborador a liquidar o reliquidar** (`#settlement-single-emp-select`).
2. Hacé clic en ![Botón Liquidar / Reliquidar Colaborador](/img/buttons/settlement-calc-single.png) **Liquidar / Reliquidar Colaborador** (`#btn-settlement-calc-single`).
3. El panel muestra de inmediato el resumen del recibo calculado y habilita ![Botón Ver Recibo Completo](/img/buttons/settlement-view-slip.png) **Ver Recibo Completo** (`#btn-settlement-single-view-slip`) para abrir [`#modal-view-payslip`](/05-liquidacion/recibos-y-acreditacion-bancaria#modal-view-payslip).

---

## Pestaña 2 — Selección / Lote (`#tab-settlement-batch`) {#tab-settlement-batch}

Permite seleccionar un subconjunto específico de trabajadores por sector, estado o búsqueda:
- **Filtros:** `Sector` (`#settlement-batch-dept-filter`), `Estado` (`#settlement-batch-status-filter`: sin liquidar / liquidados / todos) y **Buscador** (`#settlement-batch-search`).
- **Botones de selección:** Checkbox maestro `#settlement-batch-master-check`, ![Botón Todos](/img/buttons/settlement-batch-all.png) **Todos** (`#btn-settlement-batch-select-all`) y ![Botón Desmarcar](/img/buttons/settlement-batch-deselect.png) **Desmarcar** (`#btn-settlement-batch-deselect-all`).
- **Columnas de grilla:** `Legajo`, `Colaborador`, `CUIL`, `Sector`, `Estado` y `Neto Actual`.
- Hacé clic en ![Botón Liquidar Selección](/img/buttons/settlement-calc-batch.png) **Liquidar Selección** (`#btn-settlement-calc-batch`) para calcular únicamente los legajos tildados.

---

## Pestaña 3 — Liquidación General (`#tab-settlement-all`) {#tab-settlement-all}

Procesa simultáneamente **toda la nómina activa habilitada** para el período y tipo de liquidación:
- Hacé clic en ![Botón Iniciar Liquidación General](/img/buttons/settlement-calc-all.png) **Iniciar Liquidación General** (`#btn-settlement-calc-all`).
- El sistema despliega la confirmación [`#modal-confirm-general-settlement`](#modal-confirm-general-settlement) antes de ejecutar el procesamiento masivo.

---

## Modal Confirmación de Liquidación General (`#modal-confirm-general-settlement`) {#modal-confirm-general-settlement}

Verifica el nombre de la liquidación destino (`#modal-confirm-settlement-period-name`) y permite cancelar con ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** o disparar el motor masivo con ![Botón Iniciar](/img/buttons/settlement-confirm-general.png) **Iniciar** (`#btn-confirm-general-settlement-action`).

---

## Modal Colaboradores Omitidos (`#modal-omitted-employees`) {#modal-omitted-employees}

Lista `Legajo`, `Colaborador`, `Sector` y `Motivo` de exclusión (por ejemplo: colaborador inactivo antes del inicio del período, nómina exclusiva de pasantes/directores no incluida o error de configuración). Se cierra con ![Botón Entendido](/img/buttons/generic-understood.png) **Entendido**.

---

## Modal Asistente de Liquidación Final e Indemnizaciones (`#modal-final-settlement-wizard`) {#modal-final-settlement-wizard}

En cabecera dispone de ayuda contextual directa ![Botón Ayuda Liquidación Final](/img/buttons/modal-help-danger.png).

### Parámetros del Cese y Base Legal LCT

| Campo | ID | Regla Normativa |
| :--- | :--- | :--- |
| **Colaborador `*`** | `#final-ws-emp-select` | Legajo al que se practica la liquidación final. |
| **Fecha de Egreso Real `*`** | `#final-ws-term-date` | Fecha efectiva del distracto (determina antigüedad Art. 245, fracción > 3 meses = +1 año, SAC proporcional y vacaciones). |
| **Causal de Extinción `*`** | `#final-ws-cause-select` | Renuncia (Art. 240), Despido Sin Causa (Art. 245), Despido Con Causa (Art. 242), Mutuo Acuerdo (Art. 241), Fuerza Mayor / Falta de Trabajo (Art. 247 — 50%), Jubilación / Fallecimiento (Art. 248), Período de Prueba (Art. 92 bis). |
| **Período de Prueba (Art. 92 bis)** | `#final-ws-probation-months` | Duración legal aplicable según fecha de ingreso (Ley 27.742). |
| **Divisor Días Mes de Baja** | `#final-ws-divisor-mode` | Mes comercial `30` días vs. días calendario reales del mes (28/29/30/31). |
| **Vac. ya gozadas (año)** | `#final-ws-vacation-taken` | Descuenta días de licencia ordinaria ya tomados en el año calendario del cese antes de determinar Art. 156 LCT. |
| **Días ARCA LSD Reg. 02/04** | `#final-ws-worked-days-lsd` | Días declarados para Libro de Sueldos Digital en el mes del egreso. |
| **Incluir días del mes** | `#final-ws-include-worked-days` | Checkbox para incorporar o excluir el sueldo de los días trabajados del mes de baja si ya fueron liquidados en otra liquidación mensual. |
| **Override MRMNH ($)** / **Override Mejor Semestre SAC ($)** | `#final-ws-custom-mrmnh`, `#final-ws-custom-sem` | Permite sobrescribir manualmente la Mejor Remuneración Mensual, Normal y Habitual (calculada por el sistema examinando recibos previos mostrados en la tabla superior `Período`, `Liquidación(es) Ordinarias`, `Días`, `Total Remunerativo`) o el mejor semestre SAC. |
| **Tope CCT Art. 245 (opc.) + Vizzoti (67%)** | `#final-ws-cct-cap`, `#final-ws-apply-vizzoti` | Aplica tope de convenio 3x promedio y automáticamente el piso constitucional del 67% de la MRMNH (*fallo Vizzoti CSJN*). |
| **Gratificación p/ Cese ($)** / **Motivo de baja para legajo y cierre** | `#final-ws-gratification`, `#final-ws-reason-label` | Gratificación acordada y motivo textual que quedará asentado al cerrar la liquidación. |
| **Preaviso otorgado / trabajado** | `#final-ws-preaviso-given` | Si está marcado, exime indemnización sustitutiva de Preaviso (Art. 232) e Integración mes de despido (Art. 233). |
| **Cargo directivo / ejecutivo** | `#final-ws-is-executive` | Evalúa gravabilidad en Impuesto a las Ganancias 4ta Categoría sobre el excedente indemnizatorio respecto del Art. 245 (Art. 82 inc. e LIG / Dec. 976/2018). |

### Grilla de Rubros Calculados y Confirmación

Columnas editables/verificables: `Incluir`, `Concepto / Base Legal / Fórmula`, `Tratamiento SUSS y Ganancias`, `Cantidad / Unid.`, `Importe ($)`.  
Hacé clic en ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** o ![Botón Aplicar al Recibo y Calcular](/img/buttons/settlement-apply-final.png) **Aplicar al Recibo y Calcular** (`#btn-apply-final-settlement`).
