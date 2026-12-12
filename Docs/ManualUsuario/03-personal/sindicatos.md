# Sindicatos y Convenios Gremiales

**Ruta en App:** Barra superior → **Personal** → **Afiliaciones y Coberturas** → **Sindicatos**

Administra los gremios o sindicatos y permite vincularlos con conceptos de retención sindical del módulo de Sueldos (cuota sindical o aporte solidario) para asignarlos a los afiliados.

![Vista de Sindicatos](/img/screens/sindicatos.png)

## Barra Superior, Tabla y Acciones

- **Buscador:** Filtra por nombre del sindicato o código/CCT.
- **Contador:** Total de sindicatos registrados.
- ![Botón Nuevo Sindicato](/img/buttons/pers-new-union.png) **Nuevo Sindicato**: Abre [ventana de Sindicato](#modal-union-form).
- **Columnas de tabla:** `Convenio / Cód.`, `Nombre del Sindicato / Gremio`, `Concepto de Descuento (ARCA)`, `Empleados Afiliados` (botón ![Botón Filtrar Empleados](/img/buttons/pers-row-filter-users.png)) y `Acciones` (![Botón Editar](/img/buttons/pers-row-edit.png) **Editar**, ![Botón Eliminar](/img/buttons/pers-row-delete.png) **Eliminar**). Paginación `5 / 8 / 12 / 20`.

---

## Modal Alta / Edición de Sindicato {#modal-union-form}

- **Nombre del Sindicato / Gremio**: Obligatorio.
- **Código / Convenio Colectivo (Opcional)**: Ej. `130/75`.
- **Conceptos de Descuento (ARCA) (Opcional)**: Permite asociar uno o más conceptos de retención sindical existentes en [Conceptos y Depurador](/07-configuracion-y-reportes/conceptos-y-depurador).
- **Actualizar conceptos en empleados ya asignados**: Checkbox que propaga automáticamente los conceptos elegidos a los legajos que ya tengan este sindicato vinculado.
- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Sindicato](/img/buttons/pers-save-union.png) **Guardar Sindicato**.
