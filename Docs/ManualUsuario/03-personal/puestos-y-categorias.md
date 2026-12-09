# Puestos y Categorías ARCA (`#pane-personnel-job-positions`)

**Ruta en App:** Barra superior → **Personal** → **Estructura Organizacional** → **Puestos de Trabajo**

Define los puestos laborales internos y los vincula con los **nomencladores oficiales ARCA (F.883)**: Convenio Colectivo (CCT), Categoría Profesional, Puesto/Ocupación, Tipo de Servicio y Código de Actividad T03 del trabajador.

![Vista de Puestos de Trabajo](/img/screens/puestos-y-categorias.png)

## Barra Superior y Tabla Principal

| Control / Botón | ID / Tipo | Función |
| :--- | :--- | :--- |
| **Buscador** | `#job-position-search-input` | Busca por denominación o código interno del puesto. |
| **Contador** | `#job-positions-count-label` | Total de puestos registrados. |
| ![Botón Importar](/img/buttons/pers-import-outline.png) **Importar** | `#btn-open-import-job-positions-modal` | Abre [`#modal-import-job-positions`](#modal-import-job-positions). |
| ![Botón Nuevo Puesto](/img/buttons/pers-new-job-position.png) **Nuevo Puesto** | `#btn-open-new-job-position-modal` | Abre [`#modal-job-position-form`](#modal-job-position-form). |

- **Columnas de grilla:** `Código`, `Nombre de Puesto`, `Convenio (CCT)` y `Acciones` (paginación `5 / 8 / 12 / 20`).
- **Acciones por fila:** ![Botón Editar](/img/buttons/pers-row-edit.png) **Editar** y ![Botón Eliminar](/img/buttons/pers-row-delete.png) **Eliminar**.

---

## Modal Alta / Edición de Puesto (`#modal-job-position-form`) {#modal-job-position-form}

| Campo | ID | Descripción e Impacto ARCA LSD |
| :--- | :--- | :--- |
| **Nombre del Puesto `*`** | `#job-position-input-name` | Denominación visible en legajo, recibo A4 e informes. |
| **Código Interno (Opcional)** | `#job-position-input-code` | Identificador interno del cargo. |
| **Convenio Colectivo (CCT)** | `#job-position-cct-search-input` | Buscador sobre padrón CCT ARCA (ej. `0130/75 - Empleados de Comercio`). Incluye botón ![Botón Cambiar CCT](/img/buttons/pers-change-cct.png) **Cambiar** (`#btn-change-cct`) para limpiar o sustituir el convenio elegido. |
| **Categoría Profesional** | `#job-position-category-search-input` | Se filtra automáticamente según el CCT elegido. Incluye ![Botón Cambiar Categoría](/img/buttons/pers-change-category.png) **Cambiar** (`#btn-change-category`). |
| **Puesto / Ocupación ARCA (F.883)** | `#job-position-input-arca-position` | Código de puesto desempeñado informado en Registro 02 del Libro de Sueldos Digital. |
| **Tipo de Servicio (Seguridad Social)** | `#job-position-input-service-type` | Código de tipo de servicio previsional (ej. Común vs. Diferencial). |
| **Código de Actividad del Trabajador (ARCA T03)** | `#job-position-input-activity` | Actividad tabla T03 ARCA asignada al puesto. |

- **Botones del modal:** ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Puesto](/img/buttons/pers-save-job-position.png) **Guardar Puesto** (`#btn-save-job-position`).

---

## Importación Masiva de Puestos (`#modal-import-job-positions` y `#modal-import-job-positions-summary`) {#modal-import-job-positions}

- Hacé clic en ![Botón Descargar Plantilla](/img/buttons/pers-download-template-xlsx.png) **Descargar Plantilla (.xlsx)** (`#btn-download-job-position-template`), cargá el archivo en `#job-position-import-file` y ejecutá ![Botón Confirmar e Importar](/img/buttons/pers-confirm-import.png) **Confirmar e Importar** (`#btn-confirm-import-job-positions`).
- El resumen de altas y errores se muestra en `#modal-import-job-positions-summary` {#modal-import-job-positions-summary} con cierre ![Botón Aceptar](/img/buttons/pers-accept-summary.png) **Aceptar**.
