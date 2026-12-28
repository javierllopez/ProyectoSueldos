# Liquidar Sueldos

**Ruta en App:** Barra superior → **Sueldos** → [Períodos y Liquidaciones](/05-liquidacion/periodos-y-liquidaciones) → botón ![Botón Liquidar](/img/buttons/period-row-calc.png) en la fila de la liquidación deseada

Ejecuta el motor de cálculo de haberes sobre la liquidación seleccionada en tres modalidades: **Liquidación Individual**, **Selección / Lote** y **Liquidación General**.

![Vista de Liquidar Sueldos](/img/screens/liquidar-sueldos.png)

## Cabecera de Liquidación Activa y Botones Contextuales

| Control / Botón | Función |
| :--- | :--- |
| ![Botón Asistente Liquidación Final](/img/buttons/settlement-final-assistant.png) **Asistente Liquidación Final** | Visible cuando la liquidación es de tipo **Liquidación Final**. Abre [Asistente de Liquidación Final e Indemnizaciones](#modal-final-settlement-wizard) para liquidar indemnizaciones y cese LCT. |
| ![Botón Volver a Períodos](/img/buttons/settlement-back.png) **Volver a Períodos y Liquidaciones** | Regresa al listado principal de períodos (**Períodos y Liquidaciones**). |
| ![Botón Ver Colaboradores Omitidos](/img/buttons/settlement-omitted.png) **Ver Colaboradores Omitidos** | Abre [ventana de Colaboradores Omitidos](#modal-omitted-employees) listando los legajos activos que no cumplieron criterios de inclusión en la última ejecución (por ejemplo, convenio excluyente o baja previa) y el motivo exacto. |

---

## Pestaña 1 — Liquidación Individual {#tab-settlement-single}

Ideal para pruebas rápidas, corrección de un legajo puntual o recálculo tras modificar una novedad individual:
1. Seleccioná el colaborador en **Seleccione el colaborador a liquidar o reliquidar**.
2. Hacé clic en ![Botón Liquidar / Reliquidar Colaborador](/img/buttons/settlement-calc-single.png) **Liquidar / Reliquidar Colaborador**.
3. El panel muestra de inmediato el resumen del recibo calculado y habilita ![Botón Ver Recibo Completo](/img/buttons/settlement-view-slip.png) **Ver Recibo Completo** para abrir [Visor y Auditoría de Recibo](/05-liquidacion/recibos-y-acreditacion-bancaria#modal-view-payslip).

---

## Pestaña 2 — Selección / Lote {#tab-settlement-batch}

Permite seleccionar un subconjunto específico de trabajadores por sector, estado o búsqueda:
- **Filtros:** `Sector`, `Estado` (sin liquidar / liquidados / todos) y **Buscador**.
- **Botones de selección:** Casilla de selección masiva en cabecera, ![Botón Todos](/img/buttons/settlement-batch-all.png) **Todos** y ![Botón Desmarcar](/img/buttons/settlement-batch-deselect.png) **Desmarcar**.
- **Columnas de grilla:** `Legajo`, `Colaborador`, `CUIL`, `Sector`, `Estado` y `Neto Actual`.
- Hacé clic en ![Botón Liquidar Selección](/img/buttons/settlement-calc-batch.png) **Liquidar Selección** para calcular únicamente los legajos tildados.

---

## Pestaña 3 — Liquidación General {#tab-settlement-all}

Procesa simultáneamente **toda la nómina activa habilitada** para el período y tipo de liquidación:
- Hacé clic en ![Botón Iniciar Liquidación General](/img/buttons/settlement-calc-all.png) **Iniciar Liquidación General**.
- El sistema despliega la confirmación [confirmación de Liquidación General](#modal-confirm-general-settlement) antes de ejecutar el procesamiento masivo.

---

## Modal Confirmación de Liquidación General {#modal-confirm-general-settlement}

Verifica el nombre de la liquidación destino y permite cancelar con ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** o disparar el motor masivo con ![Botón Iniciar](/img/buttons/settlement-confirm-general.png) **Iniciar**.

---

## Modal Colaboradores Omitidos {#modal-omitted-employees}

Lista `Legajo`, `Colaborador`, `Sector` y `Motivo` de exclusión (por ejemplo: colaborador inactivo antes del inicio del período, nómina exclusiva de pasantes/directores no incluida o error de configuración). Se cierra con ![Botón Entendido](/img/buttons/generic-understood.png) **Entendido**.

---

## Modal Asistente de Liquidación Final e Indemnizaciones {#modal-final-settlement-wizard}

En cabecera dispone de ayuda contextual directa ![Botón Ayuda Liquidación Final](/img/buttons/modal-help-danger.png).

### Parámetros del Cese y Base Legal LCT

| Campo | Regla Normativa |
| :--- | :--- |
| **Colaborador `*`** | Legajo al que se practica la liquidación final. |
| **Fecha de Egreso Real `*`** | Fecha efectiva del distracto (determina antigüedad Art. 245, fracción > 3 meses = +1 año, SAC proporcional y vacaciones). |
| **Causal de Extinción `*`** | Renuncia (Art. 240), Despido Sin Causa (Art. 245), Despido Con Causa (Art. 242), Mutuo Acuerdo (Art. 241), Fuerza Mayor / Falta de Trabajo (Art. 247 — 50%), Jubilación / Fallecimiento (Art. 248), Período de Prueba (Art. 92 bis). |
| **Período de Prueba (Art. 92 bis)** | Duración legal aplicable según fecha de ingreso (Ley 27.742). |
| **Divisor Días Mes de Baja** | Mes comercial `30` días vs. días calendario reales del mes (28/29/30/31). |
| **Vac. ya gozadas (año)** | Descuenta días de licencia ordinaria ya tomados en el año calendario del cese antes de determinar Art. 156 LCT. |
| **Días ARCA LSD Reg. 02/04** | Días declarados para Libro de Sueldos Digital en el mes del egreso. |
| **Incluir días del mes** | Checkbox para incorporar o excluir el sueldo de los días trabajados del mes de baja si ya fueron liquidados en otra liquidación mensual. |
| **Override MRMNH ($)** / **Override Mejor Semestre SAC ($)** | Permite sobrescribir manualmente la Mejor Remuneración Mensual, Normal y Habitual (calculada por el sistema examinando recibos previos mostrados en la tabla superior `Período`, `Liquidación(es) Ordinarias`, `Días`, `Total Remunerativo`) o el mejor semestre SAC. |
| **Tope CCT Art. 245 (opc.) + Vizzoti (67%)** | Aplica tope de convenio 3x promedio y automáticamente el piso constitucional del 67% de la MRMNH (*fallo Vizzoti CSJN*). |
| **Gratificación p/ Cese ($)** / **Motivo de baja para legajo y cierre** | Gratificación acordada y motivo textual que quedará asentado al cerrar la liquidación. |
| **Preaviso otorgado / trabajado** | Si está marcado, exime indemnización sustitutiva de Preaviso (Art. 232) e Integración mes de despido (Art. 233). |
| **Cargo directivo / ejecutivo** | Evalúa gravabilidad en Impuesto a las Ganancias 4ta Categoría sobre el excedente indemnizatorio respecto del Art. 245 (Art. 82 inc. e LIG / Dec. 976/2018). |

### Grilla de Rubros Calculados y Confirmación

Columnas editables/verificables: `Incluir`, `Concepto / Base Legal / Fórmula`, `Tratamiento SUSS y Ganancias`, `Cantidad / Unid.`, `Importe ($)`.
Hacé clic en ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** o ![Botón Aplicar al Recibo y Calcular](/img/buttons/settlement-apply-final.png) **Aplicar al Recibo y Calcular**.

::: info Regla de Topes ANSES y Cuotas Fijas Mensuales
Los topes mínimo y máximo de base imponible ANSES (Art. 9 Ley 24.241) rigen **exclusivamente** para aportes de Seguridad Social y Obra Social (SIPA, INSSJyP, Obra Social y FSR). Las deducciones porcentuales no legales —como **cuota sindical** o **mutuales**— se calculan siempre sobre la remuneración real sujeta al convenio o estatuto, sin aplicar pisos ni topes previsionales (respetando el límite global del Art. 133 LCT). Además, cuando emitís más de una liquidación en el mismo mes calendario (ej. primera y segunda quincena, mensual y SAC), las cuotas fijas de **ART** y **SCVO** se devengan una sola vez por trabajador y por mes.
:::
