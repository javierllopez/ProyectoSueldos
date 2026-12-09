# Novedades No Persistentes por Empleado (`#pane-nov-nopers-emp`)

**Ruta en App:** Barra superior → **Sueldos** → **Novedades no persistentes** → **Conceptos por empleado**

Carga variables puntuales válidas únicamente para una **liquidación específica** (horas extras al 50%/100%, inasistencias, feriados trabajados, premios eventuales, adelantos de sueldo o días de licencia) enfocando legajo por legajo.

![Vista de Novedades No Persistentes por Empleado](/img/screens/no-persistentes-por-empleado.png)

## Barra de Selección y Botones

| Control / Botón | ID | Función |
| :--- | :--- | :--- |
| **Selector `Liquidación / Período:`** | `#nov-nopers-emp-period-select` | Selecciona la liquidación abierta donde impactarán las novedades. Si está cerrada, las acciones de edición permanecen bloqueadas. |
| **Selector `Colaborador:`** | `#nov-nopers-emp-select` | Filtra y enfoca el legajo sobre el que se cargan las novedades del período. |
| ![Botón Simular Recibo](/img/buttons/nov-simulate-icon.png) **Calcular y ver recibo provisorio en vivo** | `#btn-nov-nopers-emp-simulate` | Abre [`#modal-simulate-payslip`](/04-novedades/persistentes-por-empleado#modal-simulate-payslip) precargado con este período y colaborador. |
| ![Botón Agregar Novedad](/img/buttons/pay-icon-plus.png) **Agregar novedad individual** | `#btn-nov-nopers-emp-add` | Abre [`#modal-period-novelty-form`](#modal-period-novelty-form). |

## Tabla Principal y Acciones por Fila

- **Columnas:** `Código`, `Concepto`, `Tipo`, `Valor Novedad` y `Acciones`.
- **Acciones por fila:** ![Botón Editar](/img/buttons/nov-row-edit.png) **Editar** (abre [`#modal-period-novelty-form`](#modal-period-novelty-form)) y ![Botón Eliminar](/img/buttons/nov-row-del.png) **Eliminar**.

---

## Modal Alta / Edición de Novedad del Período (`#modal-period-novelty-form`) {#modal-period-novelty-form}

- **Campos:** Selector de Colaborador (cuando se abre por concepto), Selector de Concepto No Persistente (muestra resumen en `#period-novelty-hint` con código, tipo y tipo de entrada esperada), **Control Dinámico Único** (`#period-novelty-dynamic-container`: cantidad numérica, horario `HH:MM`, porcentaje o importe en pesos según el concepto) y **Observaciones / Aclaraciones** (`#period-novelty-notes`, hasta 255 caracteres).
- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Novedad](/img/buttons/nov-save-period.png) **Guardar Novedad** (`#btn-save-period-novelty`).

---

## Modal Arrastre de Novedades de Período Anterior (`#modal-nov-carryover`) {#modal-nov-carryover}

Accesible desde la Planilla Ágil ([`#modal-novelty-batch-sheet`](/04-novedades/no-persistentes-por-concepto#modal-novelty-batch-sheet)) para traer novedades desde una liquidación previa sin reescribir manualmente los legajos:
1. Elegí **Liquidación Origen** (`#nov-carryover-source-period`).
2. Seleccioná el modo de arrastre:
   - **Solo legajos con valor en 0 (Plantilla)** (`#nov-carryover-mode-zero`): Resalta quiénes tuvieron novedades sin copiar importes ni horas previas.
   - **Clonar unidades / importes como borrador** (`#nov-carryover-mode-clone`): Precarga valores previos editables en memoria antes de guardar.
3. Opcionalmente activá **Incluir observaciones previas** (`#nov-carryover-include-notes`).
4. Definí política de conflicto: **Completar solo celdas vacías** (`#nov-carryover-conflict-empty`) vs. **Reemplazar valores existentes** (`#nov-carryover-conflict-overwrite`).
5. Confirmá con ![Botón Aplicar a la Planilla](/img/buttons/nov-carryover-apply.png) **Aplicar a la Planilla (Borrador)** (`#btn-apply-nov-carryover`) o cerrá con ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar**.
