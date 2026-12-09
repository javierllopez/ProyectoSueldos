# Valores Fijos Globales (`#pane-payroll-fixed-values`)

**Ruta en App:** Barra superior → **Sueldos** → **Conceptos y Fórmulas** → **Valores Fijos**

Almacena constantes numéricas parametrizables de vigencia mensual o periódica (por ejemplo `SMVM_VIGENTE`, `TOPE_PREVISIONAL`, `VALOR_HORA_NOCTURNA`, `VIATICO_DIARIO_CCT`) para actualizarlas en un único punto sin editar docenas de fórmulas individuales.

![Vista de Valores Fijos Globales](/img/screens/valores-fijos.png)

## Barra Superior, Tabla y Acciones

- **Buscador (`#fixed-values-search-input`):** Filtra por código de variable, denominación o descripción.
- **Filtro de estado (`#fixed-values-status-filter`):** Todos, Activos o Inactivos.
- ![Botón Nuevo Valor Fijo](/img/buttons/fixed-value-new.png) **Nuevo Valor Fijo** (`#btn-open-new-fixed-value-modal`): Abre [`#modal-fixed-value-form`](#modal-fixed-value-form).
- **Columnas de grilla:** `Código`, `Denominación y Descripción`, `Valor Numérico`, `Unidad`, `Estado` y `Acciones` (![Botón Editar](/img/buttons/generic-edit-icon.png) **Editar valor fijo** y ![Botón Eliminar](/img/buttons/generic-delete-icon.png) **Eliminar valor fijo**, que confirma en [`#modal-delete-fixed-value-confirm`](#modal-delete-fixed-value-confirm)). Paginación `5 / 8 / 12 / 20` (`#fixed-values-page-size-select`).

---

## Modal Alta / Edición de Valor Fijo (`#modal-fixed-value-form`) {#modal-fixed-value-form}

- **Campos:** `Código de Variable` (`#fixed-value-input-code`, usado entre corchetes `[CODIGO]` en fórmulas), `Denominación` (`#fixed-value-input-name`), `Valor Numérico` (`#fixed-value-input-value`), `Unidad de Medida` (`#fixed-value-input-unit`: `$`, `%`, `Horas`, etc.), `Descripción / Marco Normativo` (`#fixed-value-input-desc`) y switch **Valor Fijo Activo (disponible para liquidaciones)** (`#fixed-value-input-active`).
- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Valor Fijo](/img/buttons/fixed-value-save.png) **Guardar Valor Fijo** (`#btn-save-fixed-value`).

---

## Modal Confirmación de Eliminación (`#modal-delete-fixed-value-confirm`) {#modal-delete-fixed-value-confirm}

Advierte el impacto si alguna fórmula de concepto referencia el código a eliminar. Confirmá con ![Botón Eliminar](/img/buttons/generic-confirm-delete.png) **Eliminar** (`#btn-confirm-delete-fixed-value`) o abortá con ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar**.
