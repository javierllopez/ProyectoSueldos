# Obras Sociales (`#pane-personnel-health-insurances`)

**Ruta en App:** Barra superior → **Personal** → **Afiliaciones y Coberturas** → **Obras Sociales**

Mantiene el catálogo de Obras Sociales y su código oficial **RNOS** (Registro Nacional de Obras Sociales) exigido por ARCA tanto en el Registro 02 del Libro de Sueldos Digital (LSD) como en la declaración F.931 (Ley 23.660).

![Vista de Obras Sociales](/img/screens/obras-sociales.png)

## Barra Superior, Tabla y Acciones

- **Buscador (`#health-insurance-search-input`):** Filtra por denominación o código RNOS de 6 dígitos.
- **Contador (`#health-insurances-count-label`):** Cantidad total de obras sociales cargadas.
- ![Botón Nueva Obra Social](/img/buttons/pers-new-health-insurance.png) **Nueva Obra Social** (`#btn-open-new-health-insurance-modal`): Abre [`#modal-health-insurance-form`](#modal-health-insurance-form).
- **Columnas de tabla:** `Código RNOS`, `Denominación / Razón Social`, `Empleados Afiliados` (botón ![Botón Filtrar Empleados](/img/buttons/pers-row-filter-users.png)) y `Acciones` (![Botón Editar](/img/buttons/pers-row-edit.png) **Editar**, ![Botón Eliminar](/img/buttons/pers-row-delete.png) **Eliminar**). Paginación `5 / 8 / 12 / 20`.

---

## Modal Alta / Edición de Obra Social (`#modal-health-insurance-form`) {#modal-health-insurance-form}

- **Denominación / Razón Social `*`** (`#health-insurance-input-name`): Nombre oficial de la obra social (ej. *OSECAC*).
- **Código RNOS / Registro (Opcional)** (`#health-insurance-input-code`): Código oficial de 6 dígitos ante la Superintendencia de Servicios de Salud / ARCA (ej. `126205`). Es indispensable si los colaboradores deben validarse en Libro de Sueldos Digital.
- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Obra Social](/img/buttons/pers-save-health-insurance.png) **Guardar Obra Social** (`#btn-save-health-insurance`).
