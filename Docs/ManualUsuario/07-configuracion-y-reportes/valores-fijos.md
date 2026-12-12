# Valores Fijos Globales

**Ruta en App:** Barra superior → **Sueldos** → **Conceptos y Fórmulas** → **Valores Fijos**

Almacena constantes numéricas parametrizables de vigencia mensual o periódica (por ejemplo `SMVM_VIGENTE`, `TOPE_PREVISIONAL`, `VALOR_HORA_NOCTURNA`, `VIATICO_DIARIO_CCT`) para actualizarlas en un único punto sin editar docenas de fórmulas individuales.

![Vista de Valores Fijos Globales](/img/screens/valores-fijos.png)

## Barra Superior, Tabla y Acciones

- **Buscador:** Filtra por código de variable, denominación o descripción.
- **Filtro de estado:** Todos, Activos o Inactivos.
- ![Botón Nuevo Valor Fijo](/img/buttons/fixed-value-new.png) **Nuevo Valor Fijo**: Abre [ventana de Valor Fijo](#modal-fixed-value-form).
- **Columnas de grilla:** `Código`, `Denominación y Descripción`, `Valor Numérico`, `Unidad`, `Estado` y `Acciones` (![Botón Editar](/img/buttons/generic-edit-icon.png) **Editar valor fijo** y ![Botón Eliminar](/img/buttons/generic-delete-icon.png) **Eliminar valor fijo**, que confirma en [confirmación de Eliminación de Valor Fijo](#modal-delete-fixed-value-confirm)). Paginación `5 / 8 / 12 / 20`.

---

## Modal Alta / Edición de Valor Fijo {#modal-fixed-value-form}

- **Campos:** `Código de Variable` (usado entre corchetes `[CODIGO]` en fórmulas), `Denominación`, `Valor Numérico`, `Unidad de Medida` (`$`, `%`, `Horas`, etc.), `Descripción / Marco Normativo` y switch **Valor Fijo Activo (disponible para liquidaciones)**.
- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Valor Fijo](/img/buttons/fixed-value-save.png) **Guardar Valor Fijo**.

---

## Modal Confirmación de Eliminación {#modal-delete-fixed-value-confirm}

Advierte el impacto si alguna fórmula de concepto referencia el código a eliminar. Confirmá con ![Botón Eliminar](/img/buttons/generic-confirm-delete.png) **Eliminar** o abortá con ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar**.
