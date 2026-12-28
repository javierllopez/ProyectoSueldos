# Jornadas y Turnos de Trabajo

**Ruta en App:** Barra superior → **Personal** → **Estructura Organizacional** → **Jornadas y Horarios**

Modela regímenes semanales fijos, turnos rotativos por ciclo o jornadas parciales (Art. 92 ter LCT), calculando automáticamente horas diarias, semanales, mensuales, días al mes y porcentaje de jornada (`% Jorn.`) utilizado en fórmulas de liquidación.

![Vista de Jornadas y Turnos de Trabajo](/img/screens/turnos-de-trabajo.png)

## Controles Superiores, Tabla y Acciones

- **Buscador:** Filtra por denominación o código interno.
- **Contador:** Cantidad de jornadas configuradas.
- ![Botón Nueva Jornada](/img/buttons/pers-new-work-shift.png) **Nueva Jornada**: Abre [ventana de Jornada y Turno](#modal-work-shift-form).
- **Columnas de tabla:** `Jornada / Denominación` (incluye código interno, nombre, régimen semanal/rotativo/franquero y descripción), `% Jorn.`, `Carga Horaria` (horas por día, semana, mes y días/mes), `Personal` (botón ![Botón Filtrar Empleados](/img/buttons/pers-row-filter-users.png)) y `Acciones` (![Botón Editar](/img/buttons/pers-row-edit.png) **Editar Jornada**, ![Botón Eliminar](/img/buttons/pers-row-delete.png) **Eliminar Jornada**). Paginación `5 / 8 / 12 / 20` (con tope operativo de seguridad en consultas paginadas).

::: note Protección de Jornadas Asignadas
El sistema impide eliminar una jornada laboral mientras exista al menos un colaborador en estado **Activo** o **En licencia** asignado a ella. Reasignalos primero a otra jornada desde el legajo para poder darla de baja.
:::

---

## Modal Alta / Edición de Jornada {#modal-work-shift-form}

| Campo / Control | Descripción |
| :--- | :--- |
| **Denominación de la Jornada `*`** | Ej. *Comercio 48 hs Lun a Sáb* o *Part-Time 24 hs*. |
| **Código Interno (Opcional)** | Identificador breve. |
| **Tipo de Régimen / Ciclo `*`** | Alterna entre semana calendario fija (**Semanal fijo**) o ciclo rotativo N días (**Rotativo**). |
| **Hs. Diarias / Semanales / Mensuales / Días en Mes / % de la Jornada** | Parámetros numéricos consumidos por el motor de fórmulas (`[HORAS_MENSUALES_JORNADA]`, `[PORC_JORNADA]`, etc.). |
| ![Botón Recalcular desde Diagrama](/img/buttons/pers-sync-shift-totals.png) **Recalcular desde Diagrama** | Recalcula automáticamente los totales superiores a partir de las filas horarias cargadas abajo. |
| ![Botón Cargar Plantilla Rápida](/img/buttons/pers-shift-template-dropdown.png) **Cargar Plantilla Rápida** | Precarga esquemas horarios habituales (ej. 45h L-V, 48h L-S, Media Jornada) con un clic. |
| ![Botón Añadir Día al Ciclo](/img/buttons/pers-add-cycle-day.png) **Añadir Día al Ciclo** | Visible en regímenes rotativos para sumar tramos horarios; cada tramo puede eliminarse con su botón de cierre rojo. |

- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Jornada](/img/buttons/pers-save-work-shift.png) **Guardar Jornada**.
