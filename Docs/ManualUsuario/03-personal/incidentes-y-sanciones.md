# Novedades: Registro de Incidentes y Sanciones

**Ruta en App:** Barra superior → **Personal** → **Régimen Disciplinario** → **Novedades**

Permite asentar hechos disciplinarios (incidentes), vincularlos opcionalmente con medidas sancionatorias formales (apercibimientos o suspensiones) y resguardar constancias fotográficas o PDF firmadas.

![Vista de Incidentes y Sanciones](/img/screens/incidentes-y-sanciones.png)

## Sub-pestaña 1 — Registro de Incidentes {#subpane-disc-incidents-record}

### Filtros y Barra Superior

- **Colaborador**, **Tipo de Incidente**, **Estado Sanción** (`Todos`, `Sin sancionar`, `Sancionados`) y rango **Desde / Hasta**.
- ![Botón Nuevo Incidente](/img/buttons/pers-new-disc-inc.png) **Nuevo Incidente**: Abre [ventana de Registro de Incidente](#modal-disc-incident).

### Tabla y Acciones

Columnas: `Fecha`, `Legajo`, `Colaborador / Sector`, `Tipo de Incidente`, `Observaciones`, `Adjuntos` (badge ![Botón Adjuntos](/img/buttons/disc-att-badge.png) que abre [Visor de Adjuntos Disciplinarios](#modal-disc-attachments)), `Estado` y `Acciones` (![Botón Editar](/img/buttons/disc-icon-edit.png) y ![Botón Eliminar](/img/buttons/generic-delete-icon.png)).

### Modal Registrar / Editar Incidente {#modal-disc-incident}

- Campos: **Fecha del Incidente `*`**, **Colaborador `*`**, **Tipo de Incidente `*`**, **Observaciones / Descripción del Hecho**.
- Carga de respaldo: ![Botón Adjuntar Fotos / PDF](/img/buttons/disc-add-file.png) **Adjuntar Fotos / PDF**.
- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Incidente](/img/buttons/disc-save-incident.png) **Guardar Incidente**.

---

## Sub-pestaña 2 — Registro de Sanciones {#subpane-disc-sanctions-record}

### Filtros y Barra Superior

- **Colaborador**, **Tipo de Sanción**, **Desde** y **Hasta**.
- ![Botón Nueva Sanción](/img/buttons/pers-new-disc-sanc.png) **Nueva Sanción**: Abre [ventana de Registro de Sanción](#modal-disc-sanction).

### Tabla y Acciones

Columnas: `Fecha`, `Legajo`, `Colaborador / Sector`, `Tipo de Sanción`, `Incidentes Asociados`, `Observaciones`, `Adjuntos` (![Botón Adjuntos](/img/buttons/disc-att-badge.png)) y `Acciones` (![Botón Editar](/img/buttons/disc-icon-edit.png) y ![Botón Eliminar](/img/buttons/generic-delete-icon.png)).

### Modal Registrar / Editar Sanción {#modal-disc-sanction}

- Campos: **Fecha de Sanción `*`**, **Colaborador `*`**, **Tipo de Sanción `*`**, **Días de Suspensión** (habilitado si el tipo elegido implica suspensión), **Incidentes que originan la Sanción (Opcional)** y **Observaciones / Fundamento de la Medida**.
- Adjuntos: ![Botón Adjuntar Fotos / PDF](/img/buttons/disc-add-file.png) **Adjuntar Fotos / PDF**.
- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Sanción](/img/buttons/disc-save-sanction.png) **Guardar Sanción**.

---

## Modal Visor de Adjuntos Disciplinarios {#modal-disc-attachments}

Muestra la vista previa o enlaces de descarga de cada imagen o documento PDF adjunto al incidente o sanción (`Descargar`), y se cierra con ![Botón Cerrar](/img/buttons/generic-close.png) **Cerrar**.

Para mantener ágil la pantalla principal, los archivos adjuntos se descargan **bajo demanda** únicamente cuando abrís el visor o editás el registro (el listado muestra solo la cantidad de adjuntos). Al guardar, el sistema verifica el contenido real de cada archivo y admite PDF, imágenes estándar (PNG, JPG, WebP, GIF), documentos Office y texto plano limpio, preservando intactos los adjuntos previos si no fueron modificados.

::: warning Criterio Laboral (Arts. 67 y 218 LCT)
La sanción debe mantener contemporaneidad, proporcionalidad y notificación fehaciente escrita para ser oponible. Cada sanción asentada queda vinculada automáticamente al historial del legajo ([Pestaña Disciplinaria](/03-personal/colaboradores#tab-pane-emp-disciplinary)).
:::
