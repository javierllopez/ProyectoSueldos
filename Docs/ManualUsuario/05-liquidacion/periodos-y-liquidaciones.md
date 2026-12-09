# Períodos y Liquidaciones (`#pane-payroll-periods`)

**Ruta en App:** Barra superior → **Sueldos** → **Períodos y Liquidaciones**

Es el centro de control cronológico de toda la nómina. Organiza **Períodos Fiscales mensuales** (ej. *Octubre 2026*) y las distintas **Liquidaciones** dentro de cada mes (Mensual, SAC, Quincenal, Final, Retroactiva), centralizando auditoría de variaciones, informe resumen, cierre definitivo inmutable y acreditación bancaria consolidada.

![Vista de Períodos y Liquidaciones](/img/screens/periodos-y-liquidaciones.png)

## Cabecera de Período Fiscal, Filtros y Controles Superiores

- **Banner de Período Habilitado:** Indica si existe un Período Fiscal mensual abierto (`#active-fiscal-period-title`) o advierte si debés habilitar uno.
- ![Botón Abrir Período Fiscal](/img/buttons/period-new-fiscal.png) **Abrir Nuevo Período Fiscal** (`#btn-new-fiscal-period`): Abre [`#modal-fiscal-period-form`](#modal-fiscal-period-form).
- ![Botón Cerrar Período Fiscal](/img/buttons/period-close-fiscal.png) **Cerrar Período Fiscal Activo** (`#btn-close-fiscal-period`): Abre [`#modal-payroll-close-confirm`](#modal-payroll-close-confirm) con alcance consolidado de todo el mes (bloquea recibos, depura novedades y aplica bajas de liquidaciones finales).
- ![Botón Historial de Actas de Cierre](/img/buttons/period-closing-audits.png) **Historial de Actas de Cierre** (`#btn-open-closing-audits`): Abre [`#modal-closing-audits`](#modal-closing-audits).
- ![Botón Nueva Liquidación](/img/buttons/pay-icon-plus.png) **Nueva Liquidación de Sueldos** (`#btn-new-period-header`): Abre [`#modal-payroll-period-form`](#modal-payroll-period-form).
- **Buscador (`#payroll-period-search`):** Filtra por denominación o tipo de liquidación.
- **Filtro de Tipo (`#payroll-period-type-filter`)** y **Filtro de Estado (`#payroll-period-status-filter`):** Filtra por `En Curso / Abierta`, `Cerradas`, etc.

## Tabla Jerárquica y Acciones de Período y de Renglón

Columnas: `Período` (con botón ![Botón Expandir/Colapsar](/img/buttons/period-toggle-all.png) para desplegar/colapsar todos los grupos), `Liquidación`, `Tipo`, `Recibos`, `Total Bruto`, `Total Neto`, `Estado` y `Acciones`. Paginación inferior `5 / 8 / 12 / 20` con `#payroll-periods-page-size-select`.

### Acciones Consolidadas en la Fila Cabecera del Período Mensual

| Botón | Función |
| :--- | :--- |
| ![Botón Acreditación Consolidada](/img/buttons/period-fiscal-bank.png) **Acreditación** | Abre [`#modal-bank-accreditation`](/05-liquidacion/recibos-y-acreditacion-bancaria#modal-bank-accreditation) en modo **Consolidado del Período Fiscal**, sumando netos de múltiples liquidaciones del mes por colaborador. |
| ![Botón Auditar Variaciones](/img/buttons/period-fiscal-variance.png) **Auditar variaciones** | Abre [`#modal-payroll-variance-audit`](#modal-payroll-variance-audit) comparando el mes completo contra el mes anterior. |
| ![Botón Informe Resumen](/img/buttons/period-fiscal-summary.png) **Informe resumen de período** | Abre [`#modal-payroll-period-summary`](#modal-payroll-period-summary) con el consolidado contable por concepto de todas las liquidaciones del mes. |

### Acciones por Fila Individual de Liquidación (en 2 filas compactas)

| Botón | Función |
| :--- | :--- |
| ![Botón Asistente Liquidación Final](/img/buttons/period-row-final.png) | *(Solo en tipo Liquidación Final)* Abre [`#modal-final-settlement-wizard`](#modal-final-settlement-wizard). |
| ![Botón Cargar y Liquidar](/img/buttons/period-row-calc.png) | Salta a [Liquidar Sueldos](/05-liquidacion/liquidar-sueldos) para procesar colaboradores en forma individual, por lote o general. |
| ![Botón Ver Recibos](/img/buttons/period-row-slips.png) | Abre [Recibos y Acreditación Bancaria](/05-liquidacion/recibos-y-acreditacion-bancaria) filtrado en esta liquidación. |
| ![Botón Acreditación Bancaria](/img/buttons/period-row-bank.png) | *(Habilitado si hay recibos > 0)* Abre [`#modal-bank-accreditation`](/05-liquidacion/recibos-y-acreditacion-bancaria#modal-bank-accreditation) sobre esta liquidación puntual. |
| ![Botón Auditar Variaciones](/img/buttons/period-row-variance.png) | *(Habilitado si hay recibos > 0)* Abre [`#modal-payroll-variance-audit`](#modal-payroll-variance-audit) sobre esta liquidación. |
| ![Botón Informe Resumen](/img/buttons/period-row-summary.png) | Abre [`#modal-payroll-period-summary`](#modal-payroll-period-summary) para exportar a Excel o imprimir en A4. |
| ![Botón Cerrar Liquidación](/img/buttons/period-row-close.png) | *(Solo en abiertas)* Abre [`#modal-payroll-close-confirm`](#modal-payroll-close-confirm) para cerrar esta liquidación puntualmente. |
| ![Botón Eliminar Liquidación](/img/buttons/generic-delete-icon.png) | Elimina una liquidación abierta (confirmación en `#modal-confirm-delete`). |

---

## Modal Nuevo Período Fiscal (`#modal-fiscal-period-form`) {#modal-fiscal-period-form}

- **Año** (`#fiscal-period-input-year`), **Mes** (`#fiscal-period-input-month`: bloquea automáticamente meses ya cerrados con acta formal) y **Notas u Observaciones** (`#fiscal-period-input-notes`).
- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Habilitar Período](/img/buttons/period-save-fiscal.png) **Habilitar Período** (`#btn-save-fiscal-period`).

---

## Modal Nueva Liquidación (`#modal-payroll-period-form`) {#modal-payroll-period-form}

| Campo | ID | Detalle Legal Art. 140 LCT y LSD |
| :--- | :--- | :--- |
| **Año** / **Mes** | `#period-input-year`, `#period-input-month` | Período fiscal devengado al que imputa el comprobante. |
| **Tipo de Período** | `#period-input-type` | Selecciona un tipo de [Tipos de Liquidación](/07-configuracion-y-reportes/tipos-de-liquidacion) (Mensual, SAC, Quincena, Final, etc.). |
| **Denominación de la Liquidación** | `#period-input-name` | Título descriptivo (ej. *Mensual Octubre 2026*). |
| **Fecha de Liquidación** | `#period-input-liquidation-date` | Fecha contable del cálculo. |
| **Fecha de Pago** | `#period-input-payment-date` | **Crítica para Libro de Sueldos Digital (Registro 01) y Ganancias 4ta Categoría (criterio percibido).** |
| **Lugar de Pago** | `#period-input-payment-place` | Localidad de pago impresa en recibos oficiales. |
| **Fecha de Depósito de Aportes Jubilatorios** / **Banco del Depósito** | `#period-input-deposit-date`, `#period-input-deposit-bank` | Constancia obligatoria del último depósito previsional F.931 (Art. 12 Ley 17.250 / Art. 140 inc. g LCT). |
| **Fecha de Rúbrica (Opcional)** | `#period-input-rubric-date` | Fecha de rúbrica ante Ministerio / Libro Ley. |

- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Crear Liquidación](/img/buttons/period-save-payroll.png) **Crear Liquidación** (`#btn-save-payroll-period`).

---

## Modal Informe Resumen de Período (`#modal-payroll-period-summary`) {#modal-payroll-period-summary}

Presenta el asiento resumen contable consolidado por código de concepto (Remunerativos, No Remunerativos, Deducciones, Contribuciones Patronales y Neto).
- ![Botón Descargar Excel](/img/buttons/summary-export-excel.png) **Descargar Excel** (`#btn-export-period-summary-excel`) · ![Botón Imprimir / PDF A4](/img/buttons/summary-print-pdf.png) **Imprimir / PDF A4** (`#btn-print-period-summary-pdf`) · ![Botón Cerrar](/img/buttons/generic-close.png) **Cerrar**.

---

## Modal Auditoría de Variaciones Intermensuales (`#modal-payroll-variance-audit`) {#modal-payroll-variance-audit}

Compara la liquidación o período mensual actual contra el período inmediato anterior (o referencia elegida) para detectar errores antes de cerrar o acreditar sueldos. Incluye acceso directo al manual ![Botón Ayuda Variaciones](/img/buttons/modal-help-purple.png).

### Filtros Superiores y Exportación

- **Comparar contra** (`#variance-compare-target`), **Umbral Var. (%)** (`#variance-threshold-pct`), **Materialidad ($)** (`#variance-min-delta`), **Tope Ret. (%)** (`#variance-deduction-ratio`), switch **Excluir SAC/Final/Retro** (`#variance-exclude-extraordinary`), buscador `#variance-search-input` y botón ![Botón Auditar](/img/buttons/variance-reload.png) **Auditar** (`#btn-variance-reload`).
- Salidas: ![Botón Exportar Excel 3 Hojas](/img/buttons/variance-export-excel.png) **Exportar Excel (3 Hojas)** (`#btn-variance-export-excel`), ![Botón Imprimir PDF A4](/img/buttons/variance-print-a4.png) **Imprimir / PDF A4** (`#btn-variance-print-a4`) y ![Botón Cerrar](/img/buttons/generic-close.png) **Cerrar**.

### 4 Pestañas Analíticas

1. **Anomalías (`#var-tab-anomalies`):** {#var-tab-anomalies}
   Legajos con neto negativo, cero, retenciones superiores al umbral o alertas legales (`Legajo`, `Colaborador`, `Bruto`, `Deducciones`, `Neto`, `Alerta / Encuadre Legal`).
2. **Desvíos (`#var-tab-deviations`):** {#var-tab-deviations}
   Variaciones intermensuales por empleado que superan el `%` y `$` de materialidad (`Legajo`, `Colaborador`, `Bruto Ant.`, `Bruto Act.`, `Neto Ant.`, `Neto Act.`, `Δ Neto (%)`, `Principales Causas`, con botón desplegable por concepto).
3. **Omitidos (`#var-tab-omitted`):** {#var-tab-omitted}
   Colaboradores liquidados el mes anterior que no poseen recibo este mes (`Legajo`, `Colaborador`, `CUIL`, `Sector`, `Estado`, `Neto Mes Ant.`, `Acción / Control F.931`).
4. **Conceptos (`#var-tab-concepts`):** {#var-tab-concepts}
   Variación agregada por código de concepto (`Código`, `Concepto`, `Tipo`, `Empl. (Ant → Act)`, `Total Ant.`, `Total Act.`, `Δ ($)`, `Δ (%)`).

---

## Modal Confirmación de Cierre y Actas (`#modal-payroll-close-confirm` y `#modal-closing-audits`) {#modal-payroll-close-confirm}

### Modal Cierre Definitivo (`#modal-payroll-close-confirm`)

Antes de congelar definitivamente una liquidación o el período fiscal completo, el sistema ejecuta auditorías previas:
1. Muestra el acceso ![Botón Abrir Tablero Comparador](/img/buttons/close-open-variance.png) **Abrir Tablero Comparador** (`#btn-open-variance-from-close`) para revisar anomalías previas al cierre.
2. Lista recibos en borrador o alertas de novedades no aplicadas, la tabla de liquidaciones afectadas (`Liquidación`, `Tipo`, `Recibos`, `Neto Total`, `Nov.`) y, si existen **Liquidaciones Finales**, la tabla de egresos pendientes de aplicar en legajos (`Legajo`, `Colaborador`, `Liq. Final Origen`, `Fecha de Baja`, `Motivo de Baja`) con asignador rápido `Motivo general rápido` (`#payroll-close-default-termination-reason`) + ![Botón Aplicar Motivo](/img/buttons/close-apply-default-reason.png) **Aplicar a filas sin motivo** (`#btn-apply-default-termination-reason`).
3. Opciones configurables al cerrar:
   - Checkbox `#payroll-close-opt-expired-concepts`: Desactivar conceptos persistentes por legajo con vigencia vencida (`validTo <= fin de período`).
   - Checkbox `#payroll-close-opt-suspend-embargoes`: Suspender embargos judiciales activos en colaboradores dados de baja por Liquidación Final.
   - Campo **Notas / Acta de Cierre (Opcional)** (`#payroll-close-notes`).
4. ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Confirmar Cierre Definitivo](/img/buttons/close-confirm-btn.png) **Confirmar Cierre Definitivo** (`#btn-confirm-payroll-close`).

::: danger Acción Irreversible
Cerrar una liquidación o período fiscal vuelve **inmutables** todos sus recibos y registra un acta hash SHA-256 auditable. Para corregir salarios posteriormente sobre meses cerrados, debés utilizar el **Asistente Retroactivo (`#modal-retroactive-settlement`)** o una liquidación complementaria.
:::

### Modal Historial de Actas de Cierre (`#modal-closing-audits`) {#modal-closing-audits}

Exhibe cada cierre ejecutado (`Fecha Cierre`, `Alcance`, `Período`, `Recibos`, `Nov. Depuradas`, `Bajas`, `Total Neto`, `Responsable / Hash`), cerrándose con ![Botón Cerrar](/img/buttons/generic-close.png) **Cerrar**.

---

## Modal Asistente Retroactivo Paritario (`#modal-retroactive-settlement` y `#modal-retroactive-ignore-inactive-confirm`) {#modal-retroactive-settlement}

Recalcula diferencias salariales por acuerdos paritarios aplicados retroactivamente sobre períodos **cerrados** y las vuelca como novedades a una **liquidación abierta destino**. Cuenta con 2 pestañas: **Asistente de Cálculo (`#retro-tab-btn-wizard`)** e **Historial de Aplicaciones (`#retro-tab-btn-history`)**.

### Campos de Configuración del Cálculo

- **Rango y Destino:** `Convenio Colectivo (CCT)` (`#retro-cct-select`), `Mes Desde` / `Año Desde`, `Mes Hasta` / `Año Hasta` y `Liquidación Abierta Destino *` (`#retro-target-period-select`).
- **Regla de Ajuste:** `Fuente de Nuevos Valores` (`#retro-source-mode`), `Tipo de Incremento` (`#retro-rule-type`), `Valor` (`#retro-rule-value`), `Carácter Legal` (`#retro-rule-treatment`), `Redondeo` (`#retro-rule-rounding`), `Etiqueta del Acuerdo` (`#retro-agreement-label`).
- **Opciones:** Checkbox `Guardar escala` (`#retro-update-scales-check`), checkbox `Recalcular automáticamente diferencias de SAC si existe cuota cerrada en el semestre (Arts. 121–122 LCT)` (`#retro-include-sac-check`), switch `Ignorar liquidaciones de inactivos` (`#retro-ignore-inactive-switch`) y control de duplicados (`#retro-duplicate-strategy`, `#retro-allow-duplicate-check`).
- **Mapeo de Conceptos Destino:** `Básico Retroactivo` (`#retro-map-BASIC`), `Adicionales Retroactivos` (`#retro-map-ADDITIONALS`), `Horas Extras Retroactivas` (`#retro-map-OVERTIME`), `Vacaciones Retroactivas` (`#retro-map-VACATIONS`), `Dif. Retroactiva SAC` (`#retro-map-SAC`), `No Remunerativo Paritario` (`#retro-map-NON_REMUNERATIVE`).

### Previsualización y Aplicación

1. Hacé clic en ![Botón Calcular Preview](/img/buttons/retro-calc-preview.png) **Calcular Preview** (`#btn-retro-run-preview`).
2. Alterná entre los sub-tabs `Activos` (`#retro-subtab-active`) e `Inactivos / Egresados` (`#retro-subtab-inactive`), buscá con `#retro-preview-search`, revisá el detalle por período/concepto y exportá con **Exportar Excel** (`#btn-retro-export-excel`).
3. Presioná ![Botón Aplicar Novedades a Liquidación Destino](/img/buttons/retro-apply.png) **Aplicar Novedades a Liquidación Destino** (`#btn-retro-apply`).
4. **Control de seguridad para egresados (`#modal-retroactive-ignore-inactive-confirm`):** {#modal-retroactive-ignore-inactive-confirm} Si activaste omitir egresados habiendo diferencias a favor de ex-empleados en meses cerrados, se abrirá una confirmación modal obligatoria de segundo nivel con ![Botón Volver e Incluir Egresados](/img/buttons/retro-cancel-ignore.png) **Volver e Incluir Egresados** (`#btn-retro-cancel-ignore-inactive`) y ![Botón Confirmar Omisión](/img/buttons/retro-confirm-ignore.png) **Confirmar Omisión bajo mi Responsabilidad** (`#btn-retro-confirm-ignore-inactive`).

---

## Modal Asistente de Liquidación Final e Indemnizaciones (`#modal-final-settlement-wizard`) {#modal-final-settlement-wizard}

Calcula indemnizaciones por cese laboral (Art. 232 Preaviso, Art. 233 Integración Mes Despido, Art. 245 Antigüedad con Tope CCT y fallo *Vizzoti* 67%, Art. 156 Vacaciones No Gozadas + SAC s/ Vacaciones, SAC Proporcional Art. 123 LCT, días trabajados del mes y exenciones Ganancias / SUSS). Ver descripción detallada también en [Liquidar Sueldos](/05-liquidacion/liquidar-sueldos#modal-final-settlement-wizard).
