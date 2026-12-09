# Tabla de Parentescos (`#pane-personnel-kinships`)

**Ruta en App:** Barra superior → **Personal** → **Familia y Vínculos** → **Tabla de Parentescos** (también accesible desde la pestaña *Grupo Familiar* del legajo)

Define los vínculos familiares válidos (`Cónyuge / Conviviente`, `Hijo/a menor de 18 años`, `Hijo/a incapacitado para el trabajo`, etc.) usados en la pestaña [Grupo Familiar](/03-personal/colaboradores#tab-pane-emp-family), en Obra Social y en el cruce con **SiRADIG F.572 Web** de Ganancias.

![Vista de Tabla de Parentescos](/img/screens/parentescos.png)

## Barra Superior, Tabla y Acciones

- **Buscador (`#kinship-search-input`):** Filtra por nombre o código del parentesco.
- **Contador (`#kinships-count-label`):** Total de parentescos configurados.
- ![Botón Nuevo Parentesco](/img/buttons/pers-new-kinship.png) **Nuevo Parentesco** (`#btn-open-new-kinship-modal`): Abre [`#modal-kinship-form`](#modal-kinship-form).
- **Columnas de tabla:** `Código`, `Tipo de Parentesco / Vínculo`, `Familiares Asignados` y `Acciones` (![Botón Editar](/img/buttons/pers-row-edit.png) **Editar**, ![Botón Eliminar](/img/buttons/pers-row-delete.png) **Eliminar**). Paginación `5 / 8 / 12 / 20`.

---

## Modal Alta / Edición de Parentesco (`#modal-kinship-form`) {#modal-kinship-form}

- **Denominación del Parentesco `*`** (`#kinship-input-name`): Ej. *Cónyuge*, *Hijo/a*.
- **Código / Sigla (Opcional)** (`#kinship-input-code`): Ej. `01`, `03`.
- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Parentesco](/img/buttons/pers-save-kinship.png) **Guardar Parentesco** (`#btn-save-kinship`).
