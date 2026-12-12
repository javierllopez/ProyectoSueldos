# Novedades No Persistentes por Concepto

**Ruta en App:** Barra superior → **Sueldos** → **Novedades no persistentes** → **Empleados por concepto**

Optimizada para carga masiva de un mismo concepto sobre toda la nómina en una liquidación puntual, tanto en grilla rápida en pantalla (*Planilla Ágil*) como mediante importación de matrices Excel multiconcepto.

![Vista de Novedades No Persistentes por Concepto](/img/screens/no-persistentes-por-concepto.png)

## Barra Superior de Controles

| Control / Botón | Función |
| :--- | :--- |
| **Selector `Liquidación / Período:`** | Define el período destino abierto. |
| **Selector `Concepto No Persistente:`** | Selecciona el concepto variable a cargar. |
| ![Botón Importar Excel Multiconcepto](/img/buttons/nov-import-matrix-icon.png) **Importar Excel Multiconcepto** | Abre [ventana de Importación Excel Multiconcepto](#modal-novelties-import-matrix-excel) (Columna 1 = Legajo, encabezados = Códigos de Concepto). |
| ![Botón Planilla Ágil](/img/buttons/nov-batch-sheet-icon.png) **Abrir Planilla Ágil** | Abre [Planilla Ágil de Carga Rápida](#modal-novelty-batch-sheet) para carga tipo Excel en línea. |
| ![Botón Agregar Novedad Individual](/img/buttons/nov-add-user-icon.png) **Agregar novedad individual** | Abre [ventana de Novedad del Período](/04-novedades/no-persistentes-por-empleado#modal-period-novelty-form) con el concepto y período preseleccionados. |

## Tabla Principal y Acciones por Fila

- **Columnas:** `Legajo`, `Colaborador`, `CUIL`, `Sector`, `Valor Novedad` y `Acciones`.
- **Acciones por fila:** ![Botón Editar](/img/buttons/nov-row-edit.png) **Editar** y ![Botón Eliminar](/img/buttons/nov-row-del.png) **Eliminar**.

---

## Modal Planilla Ágil de Carga Rápida {#modal-novelty-batch-sheet}

Permite tipear o pegar valores con teclado (<kbd>Tab</kbd> / <kbd>Enter</kbd>) directamente sobre toda la nómina activa:
- **Filtros:** Buscador rápido y checkbox **Solo arrastre ant.**.
- **Herramientas superiores:**
 - ![Botón Copiar de Período Anterior](/img/buttons/nov-batch-carryover.png) **Copiar de período anterior** → abre [Asistente de Arrastre de Período Anterior](/04-novedades/no-persistentes-por-empleado#modal-nov-carryover).
 - ![Botón Deshacer](/img/buttons/nov-batch-undo.png) **Deshacer** → revierte el último cambio o pegado en memoria.
 - ![Botón Limpiar Campos Vacíos](/img/buttons/nov-batch-clear-zeros.png) **Limpiar Campos Vacíos** → limpia ceros o vacíos sin impacto.
- **Columnas editables:** `Legajo`, `Colaborador`, `CUIL`, `Sector`, `Valor a Asignar`, `Observaciones`, `Estado` (indica borrador o arrastrado).
- **Pie del modal:** ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Lote de Novedades](/img/buttons/nov-batch-save.png) **Guardar Lote de Novedades**.

---

## Modal Importar Excel Multiconcepto {#modal-novelties-import-matrix-excel}

1. Hacé clic en ![Botón Descargar Plantilla](/img/buttons/nov-matrix-template.png) **Descargar Plantilla.xlsx**.
2. Cargá tu matriz en el selector de archivo donde la primera columna sea el N.º de Legajo y las columnas siguientes tengan los códigos de concepto (ej. `2010`, `2020`).
3. Marcá o desmarcá **Omitir filas con legajo inactivo/inexistente/duplicado y celdas con error** y confirmá con ![Botón Importar al Período](/img/buttons/nov-matrix-import-submit.png) **Importar al Período**.
