# Escalas Salariales y Básicos (`#pane-payroll-salary-scales`)

**Ruta en App:** Barra superior → **Sueldos** → **Nómina (Sueldos Básicos)**

Administra las nóminas o escalas de sueldo básico vinculadas opcionalmente a Convenios Colectivos de Trabajo (CCT), permite aplicar aumentos paritarios masivos con redondeo configurable y dispara la liquidación retroactiva de diferencias salariales sobre períodos ya cerrados.

![Vista de Escalas Salariales](/img/screens/escalas-salariales.png)

## Barra Superior de Filtros y Herramientas

| Control / Botón | ID / Tipo | Descripción |
| :--- | :--- | :--- |
| **Buscador** | `#payroll-scale-search` | Filtra por denominación de nómina, código interno, código CCT o descripción. |
| **Filtro por Convenio (CCT)** | `#payroll-scale-cct-filter` | Filtra las escalas por convenio colectivo asignado. |
| **Checkbox `Agrupar por CCT`** | `#payroll-scale-group-by-cct` | Agrupa visualmente las filas bajo encabezados por convenio colectivo. |
| ![Botón Liquidación Retroactiva](/img/buttons/pay-scale-retroactive.png) **Liquidar Retroactivos Paritarios** | `#btn-open-retroactive-wizard` | Abre [`#modal-retroactive-settlement`](/05-liquidacion/periodos-y-liquidaciones#modal-retroactive-settlement) para calcular diferencias salariales de aumentos retroactivos sobre meses cerrados. |
| ![Botón Actualización Masiva](/img/buttons/pay-scale-mass-increase.png) **Actualización Masiva de Sueldos Básicos** | `#btn-open-mass-scale-increase` | Abre [`#modal-mass-scale-increase`](#modal-mass-scale-increase) para ajustar porcentualmente o por suma fija varias escalas a la vez. |
| ![Botón Nueva Nómina](/img/buttons/pay-icon-plus.png) **Nueva Nómina de Sueldo Básico** | `#btn-open-new-scale-modal` | Abre [`#modal-salary-scale`](#modal-salary-scale) para crear una nueva escala salarial. |

## Tabla Principal, Paginación y Acciones

- **Columnas:** `Nómina / Denominación`, `Código`, `Convenio (CCT)`, `Descripción`, `Sueldo Básico ($)`, `Colaboradores` y `Acciones`. Paginación `5 / 8 / 12 / 20` con `#payroll-scales-page-size-select`.
- **Acciones por fila:** Botón ![Botón Más Opciones](/img/buttons/adm-more-actions.png) con menú desplegable: **Editar Nómina** (abre [`#modal-salary-scale`](#modal-salary-scale) — al actualizar el valor del básico se propaga a los colaboradores encuadrados en la escala) y **Dar de Baja**.

---

## Modal Alta / Edición de Nómina (`#modal-salary-scale`) {#modal-salary-scale}

| Campo | ID | Descripción |
| :--- | :--- | :--- |
| **Denominación / Nombre de la Nómina** | `#scale-input-name` | Ej. *Administrativo Cat. A — CCT 130/75*. |
| **Código Identificador** | `#scale-input-code` | Código de referencia único. |
| **Sueldo Básico Mensual ($)** | `#scale-input-amount` | Monto bruto base mensual vigente de la escala. |
| **Convenio Colectivo de Trabajo (CCT)** | `#scale-cct-search-input` | Buscador sobre padrón ARCA CCT (o sin convenio / fuera de convenio). Botón ![Botón Quitar CCT](/img/buttons/pay-scale-quitar-cct.png) **Quitar** (`#btn-change-scale-cct`). |
| **Nómina exclusiva para Pasantes (Ley 26.427)** | `#scale-input-is-intern-only` | Marca tratamiento especial para asignación estímulo de pasantía educativa (sin aportes previsionales SIPA, cobertura de obra social Ley 23.660 y ART). |
| **Nómina exclusiva para Directores S.A. / LRT (Modalidad 099)** | `#scale-input-is-director-only` | Marca encuadre específico para directores en relación de dependencia / autónomos opcionales. |
| **Descripción / Alcance** | `#scale-input-description` | Notas internas sobre paritaria o alcance. |

- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Nómina](/img/buttons/pay-save-salary-scale.png) **Guardar Nómina** (`#btn-save-salary-scale`).

---

## Modal Actualización Masiva de Escalas (`#modal-mass-scale-increase`) {#modal-mass-scale-increase}

Permite proyectar tramos paritarios por convenio colectivo:
1. Seleccioná el **Convenio Colectivo de Trabajo (CCT) a Actualizar** (`#mass-scale-cct-filter`) o usá ![Botón Elegir ítems puntuales](/img/buttons/pay-mass-scale-items.png) **Elegir ítems puntuales** (`#btn-toggle-mass-scale-items`, con selección rápida **Todos** / **Ninguno**).
2. Definí uno o más períodos en la grilla (`Fecha desde *`, `Fecha hasta *`, `Tipo de Aumento` [Porcentaje o Suma Fija], `Base de Cálculo`, `Valor a Aplicar *`, `Redondeo`, `Acción` con botón ![Botón Quitar Período](/img/buttons/generic-delete-icon.png)). Sumá tramos adicionales con ![Botón Agregar Período](/img/buttons/pay-mass-scale-add-period.png) **Agregar período** (`#btn-add-mass-scale-period`).
3. Hacé clic en ![Botón Previsualizar](/img/buttons/pay-mass-scale-preview.png) **Previsualizar** (`#btn-preview-mass-scale-increase`) para revisar la tabla comparativa (`Nómina`, `Básico Actual`, `Básico Nuevo`, `Aumento`, `Colaboradores`).
4. Aplicá con ![Botón Confirmar y Aplicar Aumento Masivo](/img/buttons/pay-mass-scale-apply.png) **Confirmar y Aplicar Aumento Masivo** (`#btn-apply-mass-scale-increase`).

---

## Modal Aumento Masivo Directo por Colaborador (`#modal-mass-wage-increase`) {#modal-mass-wage-increase}

Ajusta importes individuales filtrando por área o grupo:
- **Campos:** `Tipo de Aumento` (`#mass-increase-type`), `Valor del Aumento (%)` (`#mass-increase-val`), `Redondeo del Resultado` (`#mass-increase-rounding`), checkboxes **Impactar Sobre:** `Sueldo Básico` (`#mass-increase-target-basic`), `Valor Hora` (`#mass-increase-target-hourly`), `Conceptos Fijos Asignados` (`#mass-increase-target-concepts`), y filtros `Filtrar por Sector / Área` (`#mass-increase-filter-dept`) y `Filtrar por Nómina / Grupo` (`#mass-increase-filter-group`).
- Hacé clic en ![Botón Previsualizar Impacto](/img/buttons/pay-preview-mass-increase.png) **Previsualizar Impacto** (`#btn-preview-mass-increase`) para revisar columnas `Legajo`, `Colaborador`, `Sector`, `Nómina`, `Básico Actual`, `Básico Nuevo`, `Valor Hora Act.`, `Valor Hora Nvo.`, y confirmá con ![Botón Confirmar y Aplicar Aumento Masivo](/img/buttons/pay-apply-mass-increase.png) **Confirmar y Aplicar Aumento Masivo** (`#btn-apply-mass-increase`).

::: info Nota Paritaria
Las escalas y porcentajes ingresados deben respetar el mínimo del Convenio Colectivo de Trabajo aplicable y las actas paritarias homologadas vigentes al período liquidado.
:::
