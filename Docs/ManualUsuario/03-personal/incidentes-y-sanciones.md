# Novedades: Registro de Incidentes y Sanciones (`#pane-personnel-disc-records`)

**Ruta en App:** Barra superior → **Personal** → **Régimen Disciplinario** → **Novedades**

Permite asentar hechos disciplinarios (incidentes), vincularlos opcionalmente con medidas sancionatorias formales (apercibimientos o suspensiones) y resguardar constancias fotográficas o PDF firmadas.

![Vista de Incidentes y Sanciones](/img/screens/incidentes-y-sanciones.png)

## Sub-pestaña 1 — Registro de Incidentes (`#subpane-disc-incidents-record`) {#subpane-disc-incidents-record}

### Filtros y Barra Superior

- **Colaborador** (`#disc-filter-incident-emp`), **Tipo de Incidente** (`#disc-filter-incident-type`), **Estado Sanción** (`#disc-filter-incident-status`: `Todos`, `Sin sancionar`, `Sancionados`) y rango **Desde / Hasta** (`#disc-filter-incident-from`, `#disc-filter-incident-to`).
- ![Botón Nuevo Incidente](/img/buttons/pers-new-disc-inc.png) **Nuevo Incidente** (`#btn-new-disc-incident`): Abre [`#modal-disc-incident`](#modal-disc-incident).

### Tabla y Acciones

Columnas: `Fecha`, `Legajo`, `Colaborador / Sector`, `Tipo de Incidente`, `Observaciones`, `Adjuntos` (badge ![Botón Adjuntos](/img/buttons/disc-att-badge.png) que abre [`#modal-disc-attachments`](#modal-disc-attachments)), `Estado` y `Acciones` (![Botón Editar](/img/buttons/disc-icon-edit.png) y ![Botón Eliminar](/img/buttons/generic-delete-icon.png)).

### Modal Registrar / Editar Incidente (`#modal-disc-incident`) {#modal-disc-incident}

- Campos: **Fecha del Incidente `*`** (`#disc-incident-date`), **Colaborador `*`** (`#disc-incident-employee`), **Tipo de Incidente `*`** (`#disc-incident-type`), **Observaciones / Descripción del Hecho** (`#disc-incident-observations`).
- Carga de respaldo: ![Botón Adjuntar Fotos / PDF](/img/buttons/disc-add-file.png) **Adjuntar Fotos / PDF** (`#btn-disc-incident-add-file` + `#disc-incident-file-input`).
- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Incidente](/img/buttons/disc-save-incident.png) **Guardar Incidente** (`#btn-save-disc-incident`).

---

## Sub-pestaña 2 — Registro de Sanciones (`#subpane-disc-sanctions-record`) {#subpane-disc-sanctions-record}

### Filtros y Barra Superior

- **Colaborador** (`#disc-filter-sanction-emp`), **Tipo de Sanción** (`#disc-filter-sanction-type`), **Desde** (`#disc-filter-sanction-from`) y **Hasta** (`#disc-filter-sanction-to`).
- ![Botón Nueva Sanción](/img/buttons/pers-new-disc-sanc.png) **Nueva Sanción** (`#btn-new-disc-sanction`): Abre [`#modal-disc-sanction`](#modal-disc-sanction).

### Tabla y Acciones

Columnas: `Fecha`, `Legajo`, `Colaborador / Sector`, `Tipo de Sanción`, `Incidentes Asociados`, `Observaciones`, `Adjuntos` (![Botón Adjuntos](/img/buttons/disc-att-badge.png)) y `Acciones` (![Botón Editar](/img/buttons/disc-icon-edit.png) y ![Botón Eliminar](/img/buttons/generic-delete-icon.png)).

### Modal Registrar / Editar Sanción (`#modal-disc-sanction`) {#modal-disc-sanction}

- Campos: **Fecha de Sanción `*`** (`#disc-sanction-date`), **Colaborador `*`** (`#disc-sanction-employee`), **Tipo de Sanción `*`** (`#disc-sanction-type`), **Días de Suspensión** (`#disc-sanction-susp-days`, habilitado si el tipo elegido implica suspensión), **Incidentes que originan la Sanción (Opcional)** y **Observaciones / Fundamento de la Medida** (`#disc-sanction-observations`).
- Adjuntos: ![Botón Adjuntar Fotos / PDF](/img/buttons/disc-add-file.png) **Adjuntar Fotos / PDF** (`#btn-disc-sanction-add-file`).
- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Sanción](/img/buttons/disc-save-sanction.png) **Guardar Sanción** (`#btn-save-disc-sanction`).

---

## Modal Visor de Adjuntos Disciplinarios (`#modal-disc-attachments`) {#modal-disc-attachments}

Muestra la vista previa o enlaces de descarga de cada imagen o documento PDF adjunto al incidente o sanción (`Descargar`), y se cierra con ![Botón Cerrar](/img/buttons/generic-close.png) **Cerrar**.

::: warning Criterio Laboral (Arts. 67 y 218 LCT)
La sanción debe mantener contemporaneidad, proporcionalidad y notificación fehaciente escrita para ser oponible. Cada sanción asentada queda vinculada automáticamente al historial del legajo ([Pestaña Disciplinaria](/03-personal/colaboradores#tab-pane-emp-disciplinary)).
:::
