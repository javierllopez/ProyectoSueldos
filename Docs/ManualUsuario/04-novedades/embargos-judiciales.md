# Embargos Judiciales

**Ruta en App:** Barra superior → **Sueldos** → **Novedades persistentes** → **Embargos Judiciales**

Administra los oficios judiciales de retención salarial (Embargos Comerciales Decreto 484/87 o Cuotas Alimentarias Art. 550 CCyC), vinculándolos con conceptos de retención según el tipo de liquidación (`SU`, `SA`, `VA`, `FI`) y llevando trazabilidad completa de deuda, prelación y montos amortizados.

![Vista de Embargos Judiciales](/img/screens/embargos-judiciales.png)

## Barra de Filtros, Tabla Principal y Acciones

| Control / Botón | Descripción |
| :--- | :--- |
| **Buscador** | Filtra por autos/carátula, juzgado o legajo. |
| **Filtro de estado** | Filtra por `Todos`, `Activos`, `Suspendidos`, `Completados` o `Anulados`. |
| ![Botón Registrar Embargo](/img/buttons/pay-icon-plus.png) **Registrar Embargo Judicial** | Abre [ventana de Oficio Judicial](#modal-payroll-embargo-form). *(Si aún no hay embargos cargados, se muestra **Registrar Primer Embargo**.)* |

### Columnas y Acciones por Fila

Columnas: `Colaborador`, `Juicio / Carátula y Juzgado`, `Tipo / Conceptos`, `Deuda y Amortización`, `Estado` y `Acciones`. Paginación con controles anterior/siguiente.

| Botón por fila | Acción |
|:--- |:--- |
| ![Botón Suspender](/img/buttons/embargo-row-pause.png) **Suspender retención** | Pasa el oficio a estado **Suspendido** sin borrar su historial acumulado. |
| ![Botón Reanudar](/img/buttons/embargo-row-resume.png) **Reanudar retención activa** | Reactiva un embargo activo. |
| ![Botón Historial](/img/buttons/embargo-row-history.png) **Ver historial de retenciones** | Abre [Historial de Retenciones Judiciales](#modal-payroll-embargo-history). |
| ![Botón Editar Oficio](/img/buttons/generic-edit-icon.png) **Editar oficio judicial** | Abre [ventana de Oficio Judicial](#modal-payroll-embargo-form) para modificar datos o conceptos vinculados. |
| ![Botón Eliminar Embargo](/img/buttons/generic-delete-icon.png) **Eliminar / Anular embargo** | Solicita confirmación en la ventana de confirmación. |

---

## Modal Alta / Edición de Oficio Judicial {#modal-payroll-embargo-form}

| Campo | Descripción y Regla Legal |
| :--- | :--- |
| **Colaborador / Legajo** | Legajo destinatario del oficio. |
| **Autos / Carátula Judicial** | Carátula exacta del expediente. |
| **N° Expte. / Oficio**, **Juzgado**, **Secretaría**, **Depto. Judicial** | Datos identificatorios del oficio judicial recibido. |
| **Naturaleza del Embargo** | Comercial/Ejecutivo (sujeto a topes Decreto 484/87 sobre SMVM) o Alimentario (porcentaje/fijo ordenado por juez sin tope automático de Decreto 484/87). |
| **Tiene Tope de Deuda** / **Monto Total Oficio ($)** | Si tiene tope de capital/intereses, el sistema consolida el saldo amortizado y marca el embargo como **Completado** únicamente al **cerrar definitivamente** la liquidación que alcanza el 100% (mientras el período permanezca abierto, recalcular conserva intacta la última cuota). |
| **Prelación** | Orden de prioridad ante concurrencia de múltiples oficios sobre un mismo legajo. |
| **Conceptos por Tipo de Liquidación (`SU`, `SA`, `VA`, `FI`)** | Asigna el concepto de retención para Sueldo Mensual/Quincenal (`SU`), Aguinaldo SAC (`SA`), Adelanto Vacaciones (`VA`) y Liquidación Final (`FI`). Botón ![Botón Autocompletar Similares](/img/buttons/embargo-autocomplete.png) **Autocompletar similares**. |
| **Estado**, **Fecha Notificación**, **Observaciones / Criterio Judicial** | Vigencia operativa, fecha de recepción y CBU judicial / pautas del oficio. |

- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Embargo](/img/buttons/embargo-save.png) **Guardar Embargo**.

---

## Modal Historial de Retenciones Judiciales {#modal-payroll-embargo-history}

Exhibe cuota por cuota el monto retenido en cada liquidación cerrada o calculada, saldo pendiente y progreso porcentual de amortización. Incluye ![Botón Imprimir Informe PDF](/img/buttons/embargo-print-history.png) **Imprimir Informe PDF** para emitir constancia judicial en hoja A4 y ![Botón Cerrar](/img/buttons/generic-close.png) **Cerrar**.

::: warning Aviso Normativo (Decreto 484/87 LCT)
Los embargos por deudas comerciales comunes respetan la inembargabilidad hasta 1 SMVM y los tramos del 10% (hasta 2 SMVM) o 20% (sobre el excedente de 2 SMVM). Para cuotas alimentarias y litis expensas, el porcentaje responde estrictamente a lo dispuesto en el oficio judicial.
:::
