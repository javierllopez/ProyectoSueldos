# Matrices de Liquidación (`#pane-payroll-matrices`)

**Ruta en App:** Barra superior → **Sueldos** → **Conceptos y Fórmulas** → **Matrices**

Define tablas de tramos por rango o coincidencia exacta (por ejemplo: escalas de antigüedad CCT, tramos de adicional por título o viáticos escalonados según días trabajados) reutilizables en cualquier fórmula mediante `[MATRIZ_CODIGO]`.

![Vista de Matrices de Liquidación](/img/screens/matrices.png)

## Barra Superior, Tabla y Acciones

- **Buscador (`#matrices-search-input`):** Filtra por código, denominación o concepto driver asignado.
- **Filtro de modalidad (`#matrices-type-filter`):** Filtra por tipo de matriz (`RANGE` o `EXACT`).
- ![Botón Nueva Matriz](/img/buttons/matrix-new.png) **Nueva Matriz** (`#btn-open-new-matrix-modal`): Abre [`#modal-matrix-form`](#modal-matrix-form).
- **Columnas de grilla:** `Código`, `Denominación y Descripción`, `Concepto Asignado (Entrada)`, `Modalidad`, `Valores Fijos`, `Estado` y `Acciones` (![Botón Editar](/img/buttons/generic-edit-icon.png) **Editar matriz y valores** y ![Botón Eliminar](/img/buttons/generic-delete-icon.png) **Eliminar matriz**). Paginación `5 / 8 / 12 / 20` (`#matrices-page-size-select`).

---

## Modal Alta / Edición de Matriz (`#modal-matrix-form`) {#modal-matrix-form}

| Campo | ID | Descripción |
| :--- | :--- | :--- |
| **Código de Matriz `*`** | `#matrix-input-code` | Identificador en mayúsculas sin espacios (ej. `MAT_ANTIG_CCT`) para invocar en fórmulas. |
| **Nombre / Denominación `*`** | `#matrix-input-name` | Título descriptivo de la tabla. |
| **Concepto Driver `*`** | `#matrix-input-concept` | Variable o concepto de entrada evaluado contra los tramos (ej. años de antigüedad o cantidad de unidades). |
| **Tipo Coincidencia `*`** | `#matrix-input-match-type` | `Por Rango (Desde - Hasta)` vs. `Coincidencia Exacta`. |
| **Valor Devuelto `*`** | `#matrix-input-return-type` | Define si la tabla devuelve importe fijo (`$`), porcentaje o coeficiente numérico. |
| **Defecto** | `#matrix-input-default-value` | Valor devuelto si ninguna fila coincide con el valor de entrada. |
| **Descripción / Observaciones (Opcional)** | `#matrix-input-description` | Documentación interna o referencia paritaria. |
| **Filas / Tramos** | — | Hacé clic en ![Botón Agregar Fila](/img/buttons/matrix-add-row.png) **Agregar Fila** (`#btn-matrix-add-row`) para añadir reglas (`Desde`, `Hasta`, `Valor`) y eliminá reglas sobrantes con ![Botón Eliminar Fila](/img/buttons/generic-delete-icon.png). |

- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Matriz](/img/buttons/matrix-save.png) **Guardar Matriz** (`#btn-save-payroll-matrix`).
