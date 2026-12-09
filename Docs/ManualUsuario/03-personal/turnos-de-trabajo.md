# Jornadas y Turnos de Trabajo (`#pane-personnel-work-shifts`)

**Ruta en App:** Barra superior → **Personal** → **Estructura Organizacional** → **Jornadas y Horarios**

Modela regímenes semanales fijos, turnos rotativos por ciclo o jornadas parciales (Art. 92 ter LCT), calculando automáticamente horas diarias, semanales, mensuales, días al mes y porcentaje de jornada (`% Jorn.`) utilizado en fórmulas de liquidación.

![Vista de Jornadas y Turnos de Trabajo](/img/screens/turnos-de-trabajo.png)

## Controles Superiores, Tabla y Acciones

- **Buscador (`#work-shift-search-input`):** Filtra por denominación o código interno.
- **Contador (`#work-shifts-count-label`):** Cantidad de jornadas configuradas.
- ![Botón Nueva Jornada](/img/buttons/pers-new-work-shift.png) **Nueva Jornada** (`#btn-open-new-work-shift-modal`): Abre [`#modal-work-shift-form`](#modal-work-shift-form).
- **Columnas de tabla:** `Código`, `Denominación`, `Régimen`, `% Jorn.`, `Hs. Día`, `Hs. Sem.`, `Hs. Mes`, `Días/M`, `Empleados` (botón ![Botón Filtrar Empleados](/img/buttons/pers-row-filter-users.png)) y `Acciones` (![Botón Editar](/img/buttons/pers-row-edit.png) **Editar**, ![Botón Eliminar](/img/buttons/pers-row-delete.png) **Eliminar**). Paginación `5 / 8 / 12 / 20`.

---

## Modal Alta / Edición de Jornada (`#modal-work-shift-form`) {#modal-work-shift-form}

| Campo / Control | ID | Descripción |
| :--- | :--- | :--- |
| **Denominación de la Jornada `*`** | `#work-shift-input-name` | Ej. *Comercio 48 hs Lun a Sáb* o *Part-Time 24 hs*. |
| **Código Interno (Opcional)** | `#work-shift-input-code` | Identificador breve. |
| **Tipo de Régimen / Ciclo `*`** | `#work-shift-select-cycle-type` | Alterna entre semana calendario fija (`WEEKLY`) o ciclo rotativo N días (`ROTATING`). |
| **Hs. Diarias / Semanales / Mensuales / Días en Mes / % de la Jornada** | `#work-shift-input-daily-hours`, `#work-shift-input-weekly-hours`, `#work-shift-input-monthly-hours`, `#work-shift-input-monthly-days`, `#work-shift-input-percentage` | Parámetros numéricos consumidos por el motor de fórmulas (`[HORAS_MENSUALES_JORNADA]`, `[PORC_JORNADA]`, etc.). |
| ![Botón Recalcular desde Diagrama](/img/buttons/pers-sync-shift-totals.png) **Recalcular desde Diagrama** | `#btn-sync-shift-totals` | Recalcula automáticamente los totales superiores a partir de las filas horarias cargadas abajo. |
| ![Botón Cargar Plantilla Rápida](/img/buttons/pers-shift-template-dropdown.png) **Cargar Plantilla Rápida** | Menú desplegable | Precarga esquemas horarios habituales (ej. 45h L-V, 48h L-S, Media Jornada) con un clic. |
| ![Botón Añadir Día al Ciclo](/img/buttons/pers-add-cycle-day.png) **Añadir Día al Ciclo** | `#btn-add-cycle-day` | Visible en regímenes rotativos para sumar tramos horarios; cada tramo puede eliminarse con su botón de cierre rojo. |

- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Jornada](/img/buttons/pers-save-work-shift.png) **Guardar Jornada** (`#btn-save-work-shift`).
