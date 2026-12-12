# Períodos y Liquidaciones (**Períodos y Liquidaciones**)

**Ruta en App:** Barra superior → **Sueldos** → **Períodos y Liquidaciones**

Es el centro de control cronológico de toda la nómina. Organiza **Períodos Fiscales mensuales** (ej. *Octubre 2026*) y las distintas **Liquidaciones** dentro de cada mes (Mensual, SAC, Quincenal, Final, Retroactiva), centralizando auditoría de variaciones, informe resumen, cierre definitivo inmutable y acreditación bancaria consolidada.

![Vista de Períodos y Liquidaciones](/img/screens/periodos-y-liquidaciones.png)

## Cabecera de Período Fiscal, Filtros y Controles Superiores

- **Banner de Período Habilitado:** Indica si existe un Período Fiscal mensual abierto o advierte si debés habilitar uno.
- ![Botón Abrir Período Fiscal](/img/buttons/period-new-fiscal.png) **Abrir Nuevo Período Fiscal**: Abre [ventana de Nuevo Período Fiscal](#modal-fiscal-period-form).
- ![Botón Cerrar Período Fiscal](/img/buttons/period-close-fiscal.png) **Cerrar Período Fiscal Activo**: Abre [ventana de Confirmación de Cierre](#modal-payroll-close-confirm) con alcance consolidado de todo el mes (bloquea recibos, depura novedades y aplica bajas de liquidaciones finales).
- ![Botón Historial de Actas de Cierre](/img/buttons/period-closing-audits.png) **Historial de Actas de Cierre**: Abre [Historial de Actas de Cierre](#modal-closing-audits).
- ![Botón Nueva Liquidación](/img/buttons/pay-icon-plus.png) **Nueva Liquidación de Sueldos**: Abre [ventana de Nueva Liquidación](#modal-payroll-period-form).
- **Buscador:** Filtra por denominación o tipo de liquidación.
- **Filtro de Tipo ** y **Filtro de Estado:** Filtra por `En Curso / Abierta`, `Cerradas`, etc.

## Tabla Jerárquica y Acciones de Período y de Renglón

Columnas: `Período` (con botón ![Botón Expandir/Colapsar](/img/buttons/period-toggle-all.png) para desplegar/colapsar todos los grupos), `Liquidación`, `Tipo`, `Recibos`, `Total Bruto`, `Total Neto`, `Estado` y `Acciones`. Paginación inferior `5 / 8 / 12 / 20`.

### Acciones Consolidadas en la Fila Cabecera del Período Mensual

| Botón | Función |
|:--- |:--- |
| ![Botón Acreditación Consolidada](/img/buttons/period-fiscal-bank.png) **Acreditación** | Abre [ventana de Acreditación Bancaria](/05-liquidacion/recibos-y-acreditacion-bancaria#modal-bank-accreditation) en modo **Consolidado del Período Fiscal**, sumando netos de múltiples liquidaciones del mes por colaborador. |
| ![Botón Auditar Variaciones](/img/buttons/period-fiscal-variance.png) **Auditar variaciones** | Abre [Auditoría de Variaciones Intermensuales](#modal-payroll-variance-audit) comparando el mes completo contra el mes anterior. |
| ![Botón Informe Resumen](/img/buttons/period-fiscal-summary.png) **Informe resumen de período** | Abre [Informe Resumen de Período](#modal-payroll-period-summary) con el consolidado contable por concepto de todas las liquidaciones del mes. |

### Acciones por Fila Individual de Liquidación (en 2 filas compactas)

| Botón | Función |
|:--- |:--- |
| ![Botón Asistente Liquidación Final](/img/buttons/period-row-final.png) | *(Solo en tipo Liquidación Final)* Abre [Asistente de Liquidación Final e Indemnizaciones](#modal-final-settlement-wizard). |
| ![Botón Cargar y Liquidar](/img/buttons/period-row-calc.png) | Salta a [Liquidar Sueldos](/05-liquidacion/liquidar-sueldos) para procesar colaboradores en forma individual, por lote o general. |
| ![Botón Ver Recibos](/img/buttons/period-row-slips.png) | Abre [Recibos y Acreditación Bancaria](/05-liquidacion/recibos-y-acreditacion-bancaria) filtrado en esta liquidación. |
| ![Botón Acreditación Bancaria](/img/buttons/period-row-bank.png) | *(Habilitado si hay recibos > 0)* Abre [ventana de Acreditación Bancaria](/05-liquidacion/recibos-y-acreditacion-bancaria#modal-bank-accreditation) sobre esta liquidación puntual. |
| ![Botón Auditar Variaciones](/img/buttons/period-row-variance.png) | *(Habilitado si hay recibos > 0)* Abre [Auditoría de Variaciones Intermensuales](#modal-payroll-variance-audit) sobre esta liquidación. |
| ![Botón Informe Resumen](/img/buttons/period-row-summary.png) | Abre [Informe Resumen de Período](#modal-payroll-period-summary) para exportar a Excel o imprimir en A4. |
| ![Botón Cerrar Liquidación](/img/buttons/period-row-close.png) | *(Solo en abiertas)* Abre [ventana de Confirmación de Cierre](#modal-payroll-close-confirm) para cerrar esta liquidación puntualmente. |
| ![Botón Eliminar Liquidación](/img/buttons/generic-delete-icon.png) | Elimina una liquidación abierta (confirmación en la ventana de confirmación). |

---

## Modal Nuevo Período Fiscal {#modal-fiscal-period-form}

- **Año**, **Mes** (bloquea automáticamente meses ya cerrados con acta formal) y **Notas u Observaciones**.
- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Habilitar Período](/img/buttons/period-save-fiscal.png) **Habilitar Período**.

---

## Modal Nueva Liquidación {#modal-payroll-period-form}

| Campo | Detalle Legal Art. 140 LCT y LSD |
| :--- | :--- |
| **Año** / **Mes** | Período fiscal devengado al que imputa el comprobante. |
| **Tipo de Período** | Selecciona un tipo de [Tipos de Liquidación](/07-configuracion-y-reportes/tipos-de-liquidacion) (Mensual, SAC, Quincena, Final, etc.). |
| **Denominación de la Liquidación** | Título descriptivo (ej. *Mensual Octubre 2026*). |
| **Fecha de Liquidación** | Fecha contable del cálculo. |
| **Fecha de Pago** | **Crítica para Libro de Sueldos Digital (Registro 01) y Ganancias 4ta Categoría (criterio percibido).** |
| **Lugar de Pago** | Localidad de pago impresa en recibos oficiales. |
| **Fecha de Depósito de Aportes Jubilatorios** / **Banco del Depósito** | Constancia obligatoria del último depósito previsional F.931 (Art. 12 Ley 17.250 / Art. 140 inc. g LCT). |
| **Fecha de Rúbrica (Opcional)** | Fecha de rúbrica ante Ministerio / Libro Ley. |

- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Crear Liquidación](/img/buttons/period-save-payroll.png) **Crear Liquidación**.

---

## Modal Informe Resumen de Período {#modal-payroll-period-summary}

Presenta el asiento resumen contable consolidado por código de concepto (Remunerativos, No Remunerativos, Deducciones, Contribuciones Patronales y Neto).
- ![Botón Descargar Excel](/img/buttons/summary-export-excel.png) **Descargar Excel** · ![Botón Imprimir / PDF A4](/img/buttons/summary-print-pdf.png) **Imprimir / PDF A4** · ![Botón Cerrar](/img/buttons/generic-close.png) **Cerrar**.

---

## Modal Auditoría de Variaciones Intermensuales {#modal-payroll-variance-audit}

Compara la liquidación o período mensual actual contra el período inmediato anterior (o referencia elegida) para detectar errores antes de cerrar o acreditar sueldos. Incluye acceso directo al manual ![Botón Ayuda Variaciones](/img/buttons/modal-help-purple.png).

### Filtros Superiores y Exportación

- **Comparar contra**, **Umbral Var. (%)**, **Materialidad ($)**, **Tope Ret. (%)**, switch **Excluir SAC/Final/Retro**, buscador de texto y botón ![Botón Auditar](/img/buttons/variance-reload.png) **Auditar**.
- Salidas: ![Botón Exportar Excel 3 Hojas](/img/buttons/variance-export-excel.png) **Exportar Excel (3 Hojas)**, ![Botón Imprimir PDF A4](/img/buttons/variance-print-a4.png) **Imprimir / PDF A4** y ![Botón Cerrar](/img/buttons/generic-close.png) **Cerrar**.

### 4 Pestañas Analíticas

#### 1. Anomalías {#var-tab-anomalies}
Legajos con neto negativo, cero, retenciones superiores al umbral o alertas legales (`Legajo`, `Colaborador`, `Bruto`, `Deducciones`, `Neto`, `Alerta / Encuadre Legal`).

#### 2. Desvíos {#var-tab-deviations}
Variaciones intermensuales por empleado que superan el `%` y `$` de materialidad (`Legajo`, `Colaborador`, `Bruto Ant.`, `Bruto Act.`, `Neto Ant.`, `Neto Act.`, `Δ Neto (%)`, `Principales Causas`, con botón desplegable por concepto).

#### 3. Omitidos {#var-tab-omitted}
Colaboradores liquidados el mes anterior que no poseen recibo este mes (`Legajo`, `Colaborador`, `CUIL`, `Sector`, `Estado`, `Neto Mes Ant.`, `Acción / Control F.931`).

#### 4. Conceptos {#var-tab-concepts}
Variación agregada por código de concepto (`Código`, `Concepto`, `Tipo`, `Empl. (Ant → Act)`, `Total Ant.`, `Total Act.`, `Δ ($)`, `Δ (%)`).

---

## Modal Confirmación de Cierre y Actas {#modal-payroll-close-confirm}

### Modal Cierre Definitivo

Antes de congelar definitivamente una liquidación o el período fiscal completo, el sistema ejecuta auditorías previas:
1. Muestra el acceso ![Botón Abrir Tablero Comparador](/img/buttons/close-open-variance.png) **Abrir Tablero Comparador** para revisar anomalías previas al cierre.
2. Lista recibos en borrador o alertas de novedades no aplicadas, la tabla de liquidaciones afectadas (`Liquidación`, `Tipo`, `Recibos`, `Neto Total`, `Nov.`) y, si existen **Liquidaciones Finales**, la tabla de egresos pendientes de aplicar en legajos (`Legajo`, `Colaborador`, `Liq. Final Origen`, `Fecha de Baja`, `Motivo de Baja`) con asignador rápido `Motivo general rápido` + ![Botón Aplicar Motivo](/img/buttons/close-apply-default-reason.png) **Aplicar a filas sin motivo**.
3. Opciones configurables al cerrar:
 - Casilla de cierre: Desactivar conceptos persistentes por legajo con vigencia vencida (con fecha de fin anterior o igual al cierre del período).
 - Casilla de cierre: Suspender embargos judiciales activos en colaboradores dados de baja por Liquidación Final.
 - Campo **Notas / Acta de Cierre (Opcional)**.
4. ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Confirmar Cierre Definitivo](/img/buttons/close-confirm-btn.png) **Confirmar Cierre Definitivo**.

::: danger Acción Irreversible
Cerrar una liquidación o período fiscal vuelve **inmutables** todos sus recibos y registra un acta hash SHA-256 auditable. Para corregir salarios posteriormente sobre meses cerrados, debés utilizar el **Asistente Retroactivo** o una liquidación complementaria.
:::

### Modal Historial de Actas de Cierre {#modal-closing-audits}

Exhibe cada cierre ejecutado (`Fecha Cierre`, `Alcance`, `Período`, `Recibos`, `Nov. Depuradas`, `Bajas`, `Total Neto`, `Responsable / Hash`), cerrándose con ![Botón Cerrar](/img/buttons/generic-close.png) **Cerrar**.

---

## Modal Asistente Retroactivo Paritario {#modal-retroactive-settlement}

Recalcula diferencias salariales por acuerdos paritarios aplicados retroactivamente sobre períodos **cerrados** y las vuelca como novedades a una **liquidación abierta destino**. Cuenta con 2 pestañas: **Asistente de Cálculo** e **Historial de Aplicaciones**.

### Campos de Configuración del Cálculo

- **Rango y Destino:** `Convenio Colectivo (CCT)`, `Mes Desde` / `Año Desde`, `Mes Hasta` / `Año Hasta` y `Liquidación Abierta Destino *`.
- **Regla de Ajuste:** `Fuente de Nuevos Valores`, `Tipo de Incremento`, `Valor`, `Carácter Legal`, `Redondeo`, `Etiqueta del Acuerdo`.
- **Opciones:** Checkbox `Guardar escala`, checkbox `Recalcular automáticamente diferencias de SAC si existe cuota cerrada en el semestre (Arts. 121–122 LCT)`, switch `Ignorar liquidaciones de inactivos` y control de duplicados.
- **Mapeo de Conceptos Destino:** `Básico Retroactivo`, `Adicionales Retroactivos`, `Horas Extras Retroactivas`, `Vacaciones Retroactivas`, `Dif. Retroactiva SAC`, `No Remunerativo Paritario`.

### Previsualización y Aplicación

1. Hacé clic en ![Botón Calcular Preview](/img/buttons/retro-calc-preview.png) **Calcular Preview**.
2. Alterná entre los sub-tabs `Activos` e `Inactivos / Egresados`, utilizá el buscador de legajos, revisá el detalle por período/concepto y exportá con **Exportar Excel**.
3. Presioná ![Botón Aplicar Novedades a Liquidación Destino](/img/buttons/retro-apply.png) **Aplicar Novedades a Liquidación Destino**.

#### Control de seguridad para egresados {#modal-retroactive-ignore-inactive-confirm}
Si activaste omitir egresados habiendo diferencias a favor de ex-empleados en meses cerrados, se abrirá una confirmación modal obligatoria de segundo nivel con ![Botón Volver e Incluir Egresados](/img/buttons/retro-cancel-ignore.png) **Volver e Incluir Egresados** y ![Botón Confirmar Omisión](/img/buttons/retro-confirm-ignore.png) **Confirmar Omisión bajo mi Responsabilidad**.

---

## Modal Asistente de Liquidación Final e Indemnizaciones {#modal-final-settlement-wizard}

Calcula indemnizaciones por cese laboral (Art. 232 Preaviso, Art. 233 Integración Mes Despido, Art. 245 Antigüedad con Tope CCT y fallo *Vizzoti* 67%, Art. 156 Vacaciones No Gozadas + SAC s/ Vacaciones, SAC Proporcional Art. 123 LCT, días trabajados del mes y exenciones Ganancias / SUSS). Ver descripción detallada también en [Liquidar Sueldos](/05-liquidacion/liquidar-sueldos#modal-final-settlement-wizard).
