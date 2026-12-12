# Mutuales

**Ruta en App:** Barra superior → **Personal** → **Afiliaciones y Coberturas** → **Mutuales**

Gestiona las asociaciones mutuales adheridas y su concepto de retención asociado (Art. 132 LCT / códigos ARCA correspondientes), con propagación opcional hacia los colaboradores ya afiliados.

![Vista de Mutuales](/img/screens/mutuales.png)

## Barra Superior, Tabla y Acciones

- **Buscador:** Filtra por denominación o código de registro.
- **Contador:** Total de mutuales configuradas.
- ![Botón Nueva Mutual](/img/buttons/pers-new-mutual.png) **Nueva Mutual**: Abre [ventana de Mutual](#modal-mutual-form).
- **Columnas de tabla:** `Código de Registro`, `Nombre de la Asociación Mutual`, `Concepto de Descuento (ARCA)`, `Empleados Afiliados` (botón ![Botón Filtrar Empleados](/img/buttons/pers-row-filter-users.png)) y `Acciones` (![Botón Editar](/img/buttons/pers-row-edit.png) **Editar**, ![Botón Eliminar](/img/buttons/pers-row-delete.png) **Eliminar**). Paginación `5 / 8 / 12 / 20`.

---

## Modal Alta / Edición de Mutual {#modal-mutual-form}

- **Nombre de la Mutual**: Obligatorio.
- **Código de Registro / Matrícula (Opcional)**.
- **Conceptos de Descuento (ARCA) (Opcional)**: Vincula el concepto de descuento mutual aplicable en nómina.
- **Actualizar conceptos en empleados ya asignados**: Checkbox para aplicar la actualización retroactiva de conceptos fijos en los legajos afiliados.
- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Mutual](/img/buttons/pers-save-mutual.png) **Guardar Mutual**.
