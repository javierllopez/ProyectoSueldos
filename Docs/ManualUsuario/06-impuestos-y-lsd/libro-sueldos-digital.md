# Libro de Sueldos Digital (ARCA F.931) (`#pane-payroll-lsd`)

**Ruta en App:** Barra superior → **Sueldos** → **Libro Digital (ARCA)**

Valida la consistencia legal y técnica de todos los recibos liquidados del mes frente al esquema oficial del **Libro de Sueldos Digital (ARCA)** y genera los dos archivos `.txt` posicionales requeridos para importar en el portal del organismo: **Conceptos ARCA (`.txt`)** y **Liquidación LSD Registros 01–04 (`.txt`)**.

![Vista de Libro de Sueldos Digital ARCA](/img/screens/libro-sueldos-digital.png)

## Controles Principales

| Control / Botón | ID | Descripción |
| :--- | :--- | :--- |
| **Selector `Período Mensual a Presentar (LSD - F.931):`** | `#lsd-period-select` | Selecciona el período fiscal mensual (año/mes) cuyas liquidaciones se consolidarán para ARCA. |
| ![Botón Auditar Consistencia ARCA](/img/buttons/lsd-validate.png) **Auditar Consistencia ARCA** | `#btn-validate-lsd` | Abre [`#modal-lsd-audit-confirm`](#modal-lsd-audit-confirm) para previsualizar el resumen del envío y correr la auditoría completa sobre los Registros 01, 02, 03 y 04. |
| ![Botón Ver y Exportar Errores](/img/buttons/lsd-view-errors.png) **Ver y Exportar Errores** | `#btn-open-lsd-errors-modal` | Habilitado tras la auditoría cuando existieron observaciones; abre [`#modal-lsd-audit-errors`](#modal-lsd-audit-errors). *(En el panel de estado también puede aparecer **Ver Lista Completa y Exportar a Excel**.)* |
| ![Botón Descargar Conceptos ARCA](/img/buttons/lsd-download-concepts.png) **Descargar Conceptos ARCA (.txt)** | `#btn-download-lsd-concepts` | Exporta la tabla maestra de asociación entre tus códigos propios de concepto y los códigos oficiales de ARCA, incluyendo sus 6 subsistemas de contribución/aporte. |
| ![Botón Descargar Libro de Sueldos Digital](/img/buttons/lsd-download-payroll.png) **Descargar Libro de Sueldos Digital (.txt)** | `#btn-download-lsd-payroll` | Descarga el archivo posicional oficial (`Registro 01` Cabecera, `Registro 02` Datos Generales del Trabajador y Días Trabajados, `Registro 03` Conceptos Liquidados y `Registro 04` Atributos/Bases Imponibles 1–10 F.931) en ancho fijo `195` / `999` caracteres según especificación ARCA. |

---

## Modal Previsualización y Auditoría ARCA (`#modal-lsd-audit-confirm`) {#modal-lsd-audit-confirm}

Antes de auditar o descargar, muestra una vista consolidada del mes seleccionado:
- Resumen superior: Período (`#modal-lsd-confirm-period`), cantidad de liquidaciones (`#modal-lsd-confirm-settlements-count`), empleados informados (`#modal-lsd-confirm-employees-count`), Total Bruto (`#modal-lsd-confirm-total-gross`), alertas de liquidaciones abiertas (`#modal-lsd-confirm-open-warning`), resumen de topes MOPRE aplicados (`#modal-lsd-confirm-caps-summary`), verificación de fecha de pago (`#modal-lsd-confirm-payment-date-info`) y detalle tabular de liquidaciones incluidas (`#modal-lsd-confirm-tbody`).
- Botones: ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Confirmar y Auditar Consistencia ARCA](/img/buttons/lsd-confirm-audit.png) **Confirmar y Auditar Consistencia ARCA** (`#btn-confirm-execute-lsd-audit`).

---

## Modal Errores e Inconsistencias LSD (`#modal-lsd-audit-errors`) {#modal-lsd-audit-errors}

Lista cada error o advertencia detectada (ej. CUIL inválido, CBU/Obra Social RNOS faltante, concepto sin código ARCA asignado, descuadre de centavos o días trabajados en cero).
- **Controles:** Buscador `#modal-lsd-audit-search`, filtro de severidad/tipo `#modal-lsd-audit-filter-type`, contador `#modal-lsd-audit-count` y tabla `#modal-lsd-audit-tbody`.
- **Botones:** ![Botón Exportar Excel](/img/buttons/lsd-export-excel.png) **Exportar a Excel (.xlsx)** (`#btn-export-lsd-errors-excel`) · ![Botón Cerrar](/img/buttons/generic-close.png) **Cerrar**.
