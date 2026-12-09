# Embargos Judiciales (`#pane-payroll-embargoes`)

**Ruta en App:** Barra superior → **Sueldos** → **Novedades persistentes** → **Embargos Judiciales**

Administra los oficios judiciales de retención salarial (Embargos Comerciales Decreto 484/87 o Cuotas Alimentarias Art. 550 CCyC), vinculándolos con conceptos de retención según el tipo de liquidación (`SU`, `SA`, `VA`, `FI`) y llevando trazabilidad completa de deuda, prelación y montos amortizados.

![Vista de Embargos Judiciales](/img/screens/embargos-judiciales.png)

## Barra de Filtros, Tabla Principal y Acciones

| Control / Botón | ID | Descripción |
| :--- | :--- | :--- |
| **Buscador** | `#embargoes-search-input` | Filtra por autos/carátula, juzgado o legajo. |
| **Filtro de estado** | `#embargoes-filter-status` | Filtra por `Todos`, `Activos`, `Suspendidos`, `Completados` o `Anulados`. |
| ![Botón Registrar Embargo](/img/buttons/pay-icon-plus.png) **Registrar Embargo Judicial** | `#btn-new-embargo` | Abre [`#modal-payroll-embargo-form`](#modal-payroll-embargo-form). *(Si aún no hay embargos cargados, se muestra **Registrar Primer Embargo**.)* |

### Columnas y Acciones por Fila

Columnas: `Colaborador`, `Juicio / Carátula y Juzgado`, `Tipo / Conceptos`, `Deuda y Amortización`, `Estado` y `Acciones`. Paginación con controles anterior/siguiente.

| Botón por fila | Acción |
| :--- | :--- |
| ![Botón Suspender](/img/buttons/embargo-row-pause.png) **Suspender retención** | Pasa el oficio a estado `SUSPENDED` sin borrar su historial acumulado. |
| ![Botón Reanudar](/img/buttons/embargo-row-resume.png) **Reanudar retención activa** | Reactiva un embargo suspendido (`ACTIVE`). |
| ![Botón Historial](/img/buttons/embargo-row-history.png) **Ver historial de retenciones** | Abre [`#modal-payroll-embargo-history`](#modal-payroll-embargo-history). |
| ![Botón Editar Oficio](/img/buttons/generic-edit-icon.png) **Editar oficio judicial** | Abre [`#modal-payroll-embargo-form`](#modal-payroll-embargo-form) para modificar datos o conceptos vinculados. |
| ![Botón Eliminar Embargo](/img/buttons/generic-delete-icon.png) **Eliminar / Anular embargo** | Solicita confirmación en `#modal-confirm-delete`. |

---

## Modal Alta / Edición de Oficio Judicial (`#modal-payroll-embargo-form`) {#modal-payroll-embargo-form}

| Campo | ID | Descripción y Regla Legal |
| :--- | :--- | :--- |
| **Colaborador / Legajo** | `#embargo-input-employee-id` | Legajo destinatario del oficio. |
| **Autos / Carátula Judicial** | `#embargo-input-case-title` | Carátula exacta del expediente. |
| **N° Expte. / Oficio**, **Juzgado**, **Secretaría**, **Depto. Judicial** | `#embargo-input-dossier`, `#embargo-input-court`, `#embargo-input-secretary`, `#embargo-input-judicial-district` | Datos identificatorios del oficio judicial recibido. |
| **Naturaleza del Embargo** | `#embargo-input-type` | Comercial/Ejecutivo (sujeto a topes Decreto 484/87 sobre SMVM) o Alimentario (porcentaje/fijo ordenado por juez sin tope automático de Decreto 484/87). |
| **Tiene Tope de Deuda** / **Monto Total Oficio ($)** | `#embargo-input-has-cap`, `#embargo-input-total-amount` | Si tiene tope de capital/intereses, el sistema detiene la retención automáticamente al alcanzar el 100% amortizado. |
| **Prelación** | `#embargo-input-priority` | Orden de prioridad ante concurrencia de múltiples oficios sobre un mismo legajo. |
| **Conceptos por Tipo de Liquidación (`SU`, `SA`, `VA`, `FI`)** | `#embargo-select-concept-monthly`, `#embargo-select-concept-sac`, `#embargo-select-concept-vacations`, `#embargo-select-concept-final` | Asigna el concepto de retención para Sueldo Mensual/Quincenal (`SU`), Aguinaldo SAC (`SA`), Adelanto Vacaciones (`VA`) y Liquidación Final (`FI`). Botón ![Botón Autocompletar Similares](/img/buttons/embargo-autocomplete.png) **Autocompletar similares** (`#btn-embargo-autocomplete-concepts`). |
| **Estado**, **Fecha Notificación**, **Observaciones / Criterio Judicial** | `#embargo-input-status`, `#embargo-input-start-date`, `#embargo-input-notes` | Vigencia operativa, fecha de recepción y CBU judicial / pautas del oficio. |

- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Embargo](/img/buttons/embargo-save.png) **Guardar Embargo** (`#btn-save-embargo`).

---

## Modal Historial de Retenciones Judiciales (`#modal-payroll-embargo-history`) {#modal-payroll-embargo-history}

Exhibe cuota por cuota el monto retenido en cada liquidación cerrada o calculada, saldo pendiente y progreso porcentual de amortización. Incluye ![Botón Imprimir Informe PDF](/img/buttons/embargo-print-history.png) **Imprimir Informe PDF** (`#btn-print-embargo-history`) para emitir constancia judicial en hoja A4 y ![Botón Cerrar](/img/buttons/generic-close.png) **Cerrar**.

::: warning Aviso Normativo (Decreto 484/87 LCT)
Los embargos por deudas comerciales comunes respetan la inembargabilidad hasta 1 SMVM y los tramos del 10% (hasta 2 SMVM) o 20% (sobre el excedente de 2 SMVM). Para cuotas alimentarias y litis expensas, el porcentaje responde estrictamente a lo dispuesto en el oficio judicial.
:::
