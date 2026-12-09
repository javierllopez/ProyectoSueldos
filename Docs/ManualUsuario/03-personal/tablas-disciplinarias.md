# Tablas del Régimen Disciplinario (`#pane-personnel-disc-tables`)

**Ruta en App:** Barra superior → **Personal** → **Régimen Disciplinario** → **Tablas**

Configura los catálogos tipificados de **Tipos de Incidentes** y **Tipos de Sanciones** que luego se seleccionan al registrar novedades disciplinarias en el legajo (Art. 67 y 218–223 LCT).

![Vista de Tablas Disciplinarias](/img/screens/tablas-disciplinarias.png)

## Sub-pestaña 1 — Tipos de Incidentes (`#subpane-disc-incident-types`) {#subpane-disc-incident-types}

- **Buscador (`#disc-incident-type-search`):** Filtra por código o nombre del incidente.
- ![Botón Nuevo Tipo de Incidente](/img/buttons/pers-new-disc-inc-type.png) **Nuevo Tipo de Incidente** (`#btn-new-disc-incident-type`): Abre [`#modal-disc-incident-type`](#modal-disc-incident-type).
- **Columnas de grilla:** `Código`, `Denominación del Incidente`, `Descripción`, `Gravedad`, `Incidentes` (uso registrado), `Estado` y `Acciones` (![Botón Editar](/img/buttons/disc-icon-edit.png) y ![Botón Eliminar](/img/buttons/generic-delete-icon.png)).

### Modal Tipo de Incidente (`#modal-disc-incident-type`) {#modal-disc-incident-type}

- **Código `*`** (`#disc-incident-type-code`), **Gravedad `*`** (`#disc-incident-type-severity`: Leve / Media / Grave), **Denominación `*`** (`#disc-incident-type-name`), **Descripción / Encuadre** (`#disc-incident-type-desc`) y switch **Tipo de incidente activo para nuevas cargas** (`#disc-incident-type-active`).
- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Tipo de Incidente](/img/buttons/disc-save-inc-type.png) **Guardar Tipo de Incidente** (`#btn-save-disc-incident-type`).

---

## Sub-pestaña 2 — Tipos de Sanciones (`#subpane-disc-sanction-types`) {#subpane-disc-sanction-types}

- **Buscador (`#disc-sanction-type-search`):** Filtra por código o nombre de sanción.
- ![Botón Nuevo Tipo de Sanción](/img/buttons/pers-new-disc-sanc-type.png) **Nuevo Tipo de Sanción** (`#btn-new-disc-sanction-type`): Abre [`#modal-disc-sanction-type`](#modal-disc-sanction-type).
- **Columnas de grilla:** `Código`, `Denominación de la Sanción`, `Descripción`, `Gravedad`, `¿Días Susp.?`, `Sanciones`, `Estado` y `Acciones` (![Botón Editar](/img/buttons/disc-icon-edit.png) y ![Botón Eliminar](/img/buttons/generic-delete-icon.png)).

### Modal Tipo de Sanción (`#modal-disc-sanction-type`) {#modal-disc-sanction-type}

- **Código `*`** (`#disc-sanction-type-code`), **Gravedad `*`** (`#disc-sanction-type-severity`), **Denominación `*`** (`#disc-sanction-type-name`), **Descripción / Encuadre Legal (Art. 67 y 218 LCT)** (`#disc-sanction-type-desc`).
- **Implica días de suspensión disciplinaria (Art. 220 LCT)** (`#disc-sanction-type-req-days`): Habilita la carga obligatoria de días de suspensión cuando se emita esta sanción (recordá el límite legal de 30 días anuales según Art. 220 LCT).
- **Tipo de sanción activo para nuevas emisiones** (`#disc-sanction-type-active`).
- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Tipo de Sanción](/img/buttons/disc-save-sanc-type.png) **Guardar Tipo de Sanción** (`#btn-save-disc-sanction-type`).
