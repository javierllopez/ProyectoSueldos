# Sectores y Departamentos (`#pane-personnel-departments`)

**Ruta en App:** Barra superior → **Personal** → **Estructura Organizacional** → **Sectores de Empresa**

Organiza la nómina por áreas, centros de costos o sucursales. Los sectores se usan luego para filtrar en nómina, liquidar en lote, agrupar recibos A4 y emitir informes personalizados.

![Vista de Sectores y Departamentos](/img/screens/departamentos.png)

## Barra Superior y Controles

| Control / Botón | ID / Tipo | Función |
| :--- | :--- | :--- |
| **Buscador** | `#department-search-input` | Filtra por nombre o código interno del sector. |
| **Contador** | `#departments-count-label` | Total de sectores registrados en la empresa activa. |
| ![Botón Importar](/img/buttons/pers-import-outline.png) **Importar** | `#btn-open-import-departments-modal` | Abre [`#modal-import-departments`](#modal-import-departments) para carga masiva Excel/CSV. |
| ![Botón Nuevo Sector](/img/buttons/pers-new-department.png) **Nuevo Sector** | `#btn-open-new-department-modal` | Abre [`#modal-department-form`](#modal-department-form) para crear un sector. |

## Tabla de Sectores, Paginación y Acciones por Fila

Columnas: **Código**, **Nombre del Sector**, **Empleados Asignados** y **Acciones** (paginación `5 / 8 / 12 / 20` debajo).

- **Empleados Asignados:** Muestra el botón ![Botón Filtrar Empleados](/img/buttons/pers-row-filter-users.png). Al hacer clic, salta automáticamente a [Colaboradores](/03-personal/colaboradores) filtrado por ese sector.
- ![Botón Editar](/img/buttons/pers-row-edit.png) **Editar**: Abre [`#modal-department-form`](#modal-department-form) con los datos cargados.
- ![Botón Eliminar](/img/buttons/pers-row-delete.png) **Eliminar**: Solicita confirmación en `#modal-confirm-delete`. No se permite eliminar un sector si posee empleados asignados.

---

## Modal Alta / Edición de Sector (`#modal-department-form`) {#modal-department-form}

- **Nombre del Sector `*`** (`#department-input-name`): Denominación visible en legajos, recibos e informes.
- **Código Interno (Opcional)** (`#department-input-code`): Código alfanumérico de centro de costos.
- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Sector](/img/buttons/pers-save-department.png) **Guardar Sector** (`#btn-save-department`).

---

## Modales de Importación Masiva de Sectores (`#modal-import-departments` y `#modal-import-departments-summary`) {#modal-import-departments}

- Descargá el formato modelo con ![Botón Descargar Plantilla](/img/buttons/pers-download-template-xlsx.png) **Descargar Plantilla (.xlsx)** (`#btn-download-department-template`), cargá el archivo en `#department-import-file` y confirmá con ![Botón Confirmar e Importar](/img/buttons/pers-confirm-import.png) **Confirmar e Importar** (`#btn-confirm-import-departments`).
- El resultado consolidado se muestra en `#modal-import-departments-summary` {#modal-import-departments-summary}, cerrándose con ![Botón Aceptar](/img/buttons/pers-accept-summary.png) **Aceptar**.
