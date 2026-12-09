# Novedades Persistentes por Concepto (`#pane-nov-pers-con`)

**Ruta en App:** Barra superior → **Sueldos** → **Novedades persistentes** → **Empleados por concepto**

Administra qué colaboradores tienen asignado un determinado concepto recurrente y habilita operaciones masivas por **Excel** o por **Convenio Colectivo de Trabajo (CCT)**.

![Vista de Novedades Persistentes por Concepto](/img/screens/persistentes-por-concepto.png)

## Barra Superior de Controles

| Control / Botón | ID | Función |
| :--- | :--- | :--- |
| **Selector `Concepto Persistente:`** | `#nov-pers-con-select` | Elige el concepto fijo a inspeccionar y administrar. |
| ![Botón Importar Excel](/img/buttons/nov-excel-icon.png) **Importar novedades desde archivo Excel** | `#btn-nov-pers-con-excel` | Abre [`#modal-import-pers-concept-excel`](#modal-import-pers-concept-excel) para asignar este concepto masivamente mediante plantilla Excel. |
| ![Botón Asignar por CCT](/img/buttons/nov-cct-icon.png) **Asignar concepto a todo un Convenio Colectivo** | `#btn-nov-pers-con-cct` | Abre [`#modal-assign-pers-concept-cct`](#modal-assign-pers-concept-cct). |
| ![Botón Asignar a Colaboradores](/img/buttons/nov-add-user-icon.png) **Asignar a colaborador(es) específico(s)** | `#btn-nov-pers-con-add` | Abre [`#modal-assign-persistent-concept`](/04-novedades/persistentes-por-empleado#modal-assign-persistent-concept) con el concepto preseleccionado. |

## Tabla Principal y Acciones por Fila

- **Columnas:** `Legajo`, `Colaborador`, `CUIL`, `Sector`, `Valor Asignado` y `Acciones`.
- **Acciones por fila:** ![Botón Modificar](/img/buttons/nov-row-edit.png) **Modificar asignación** y ![Botón Eliminar](/img/buttons/nov-row-del.png) **Eliminar asignación**.

---

## Modal Asignación por Convenio Colectivo (`#modal-assign-pers-concept-cct`) {#modal-assign-pers-concept-cct}

Asigna el concepto persistente en foco a todos los legajos activos pertenecientes a un convenio o categoría:
- **Campos:** `Convenio Colectivo de Trabajo / Condición *` (`#pers-cct-select`), Control Dinámico de Valor (Importe / Unidades / Porcentaje / Hora), `Vigente Desde` (`#pers-cct-valid-from`), `Vigente Hasta` (`#pers-cct-valid-to`) y `Observaciones / Justificación` (`#pers-cct-notes`).
- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Asignar a Colaboradores](/img/buttons/nov-pers-cct-submit.png) **Asignar a Colaboradores** (`#btn-pers-cct-submit`).

---

## Modal Importar Concepto Persistente desde Excel (`#modal-import-pers-concept-excel`) {#modal-import-pers-concept-excel}

1. Descargá el modelo con ![Botón Descargar Plantilla](/img/buttons/nov-pers-excel-template.png) **Descargar Plantilla (.xlsx)** (`#btn-pers-excel-download-template`). Las columnas esperadas son `Legajo`, `Valor`, `Vig. Desde` y `Vig. Hasta`.
2. Cargá tu archivo `.xlsx`, `.xls` o `.csv` en `#pers-concept-excel-file`. El modal muestra previsualización y reporta filas omitidas (`Legajo`, `Valor Informado`, `Motivo de Omisión`).
3. Ejecutá ![Botón Procesar e Importar Novedades](/img/buttons/nov-pers-excel-submit.png) **Procesar e Importar Novedades** (`#btn-pers-excel-submit`) o cerrá con ![Botón Cerrar](/img/buttons/generic-close.png) **Cerrar**.
