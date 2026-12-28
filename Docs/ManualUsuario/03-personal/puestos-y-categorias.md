# Puestos y Categorías ARCA

**Ruta en App:** Barra superior → **Personal** → **Estructura Organizacional** → **Puestos de Trabajo**

Define los puestos laborales internos y los vincula con los **nomencladores oficiales ARCA (F.883)**: Convenio Colectivo (CCT), Categoría Profesional, Puesto/Ocupación, Tipo de Servicio y Código de Actividad T03 del trabajador.

![Vista de Puestos de Trabajo](/img/screens/puestos-y-categorias.png)

## Barra Superior y Tabla Principal

| Control / Botón | Función |
| :--- | :--- |
| **Buscador** | Busca por denominación o código interno del puesto. |
| **Contador** | Total de puestos registrados. |
| ![Botón Importar](/img/buttons/pers-import-outline.png) **Importar** | Abre [ventana de Importación Masiva de Puestos](#modal-import-job-positions). |
| ![Botón Nuevo Puesto](/img/buttons/pers-new-job-position.png) **Nuevo Puesto** | Abre [ventana de Puesto de Trabajo](#modal-job-position-form). |

- **Columnas de grilla:** `Código`, `Nombre de Puesto`, `Convenio, Categorías y Nóminas` y `Acciones` (paginación `5 / 8 / 12 / 20`). La tercera columna resume el CCT, la primera categoría profesional asignada (con contador `+N` si posee varias) y las nóminas habilitadas del puesto.
- **Acciones por fila:** ![Botón Editar](/img/buttons/pers-row-edit.png) **Editar** y ![Botón Eliminar](/img/buttons/pers-row-delete.png) **Eliminar**.

---

## Modal Alta / Edición de Puesto {#modal-job-position-form}

| Campo | Descripción e Impacto ARCA LSD |
| :--- | :--- |
| **Nombre del Puesto `*`** | Denominación visible en legajo, recibo A4 e informes. |
| **Código Interno (Opcional)** | Identificador interno del cargo. |
| **Convenio Colectivo (CCT)** | Buscador sobre padrón CCT ARCA (ej. `0130/75 - Empleados de Comercio`). Incluye botón ![Botón Cambiar CCT](/img/buttons/pers-change-cct.png) **Cambiar** para limpiar o sustituir el convenio elegido. |
| **Categorías Profesionales** | Permite buscar y asignar **una o varias** categorías profesionales del padrón oficial ARCA (filtradas automáticamente según el CCT elegido), visualizándolas como etiquetas removibles e incluyendo la opción **Quitar todas**. Si alguna categoría ya está asignada a un colaborador activo del puesto, el sistema impide quitarla hasta reasignar primero al colaborador. |
| **Nóminas / Escalas Salariales Habilitadas** | Permite vincular **una o múltiples** nóminas habilitadas para este puesto (sugiriendo por defecto las compatibles con el CCT seleccionado y generales, con interruptor **Mostrar todas** para incluir otros convenios o regímenes especiales). Cuando un puesto tiene nóminas asignadas, el legajo del empleado restringe la elección exclusivamente a ese conjunto. Si ya está asignada a un colaborador activo, su remoción queda bloqueada hasta reasignar al empleado. |
| **Documentación Requerida del Puesto** | Permite asignar los documentos exigibles para este cargo desde [Tipos de Documentación](/03-personal/documentacion-requerida). Al dar de alta un puesto nuevo, los documentos marcados como **Aplica a todos los puestos** se precargan automáticamente y pueden complementarse con requisitos específicos (por ejemplo, licencia profesional o matrícula). |
| **Puesto / Ocupación ARCA (F.883)** | Código de puesto desempeñado informado en Registro 02 del Libro de Sueldos Digital. |
| **Tipo de Servicio (Seguridad Social)** | Código de tipo de servicio previsional (ej. Común vs. Diferencial). |
| **Código de Actividad del Trabajador (ARCA T03)** | Actividad tabla T03 ARCA asignada al puesto. |

- **Botones del modal:** ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Puesto](/img/buttons/pers-save-job-position.png) **Guardar Puesto**.

---

## Importación Masiva de Puestos {#modal-import-job-positions}

- Hacé clic en ![Botón Descargar Plantilla](/img/buttons/pers-download-template-xlsx.png) **Descargar Plantilla (.xlsx)**, cargá el archivo en el selector de archivo y ejecutá ![Botón Confirmar e Importar](/img/buttons/pers-confirm-import.png) **Confirmar e Importar**.
- Los códigos cargados como números en Excel (por ejemplo, `100` o `0130`) se normalizan automáticamente a texto y cada puesto nuevo recibe de forma automática los documentos marcados como **Aplica a todos los puestos**.

### Ventana Resumen de Importación {#modal-import-job-positions-summary}

Muestra el detalle de puestos creados y errores detectados, cerrándose con ![Botón Aceptar](/img/buttons/pers-accept-summary.png) **Aceptar**.
