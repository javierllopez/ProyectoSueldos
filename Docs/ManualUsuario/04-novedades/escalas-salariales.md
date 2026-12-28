# Escalas Salariales y Básicos

**Ruta en App:** Barra superior → **Sueldos** → **Nómina (Sueldos Básicos)**

Administra las nóminas o escalas de sueldo básico vinculadas opcionalmente a Convenios Colectivos de Trabajo (CCT), permite aplicar aumentos paritarios masivos con redondeo configurable y dispara la liquidación retroactiva de diferencias salariales sobre períodos ya cerrados.

![Vista de Escalas Salariales](/img/screens/escalas-salariales.png)

## Barra Superior de Filtros y Herramientas

| Control / Botón | Descripción |
| :--- | :--- |
| **Buscador** | Filtra por denominación de nómina, código interno, código CCT o descripción. |
| **Filtro por Convenio (CCT)** | Filtra las escalas por convenio colectivo asignado. |
| **Checkbox `Agrupar por CCT`** | Agrupa visualmente las filas bajo encabezados por convenio colectivo. |
| ![Botón Liquidación Retroactiva](/img/buttons/pay-scale-retroactive.png) **Liquidar Retroactivos Paritarios** | Abre [Asistente Retroactivo Paritario](/05-liquidacion/periodos-y-liquidaciones#modal-retroactive-settlement) para calcular diferencias salariales de aumentos retroactivos sobre meses cerrados. |
| ![Botón Actualización Masiva](/img/buttons/pay-scale-mass-increase.png) **Actualización Masiva de Sueldos Básicos** | Abre [ventana de Actualización Masiva de Escalas](#modal-mass-scale-increase) para ajustar porcentualmente o por suma fija varias escalas a la vez. |
| ![Botón Nueva Nómina](/img/buttons/pay-icon-plus.png) **Nueva Nómina de Sueldo Básico** | Abre [ventana de Nómina / Escala Salarial](#modal-salary-scale) para crear una nueva escala salarial. |

## Tabla Principal, Paginación y Acciones

- **Columnas:** `Nómina / Denominación` (código interno, nombre, modalidades especiales y descripción), `Convenio (CCT)`, `Sueldo Básico ($)`, `Personal` y `Acciones`. Paginación `5 / 8 / 12 / 20`.
- **Acciones por fila:** Botones directos ![Botón Editar](/img/buttons/generic-edit-icon.png) **Editar Nómina** (abre [ventana de Nómina / Escala Salarial](#modal-salary-scale) — al actualizar el valor del básico se propaga a los colaboradores encuadrados en la escala) y ![Botón Eliminar](/img/buttons/generic-delete-icon.png) **Dar de Baja**.

---

## Modal Alta / Edición de Nómina {#modal-salary-scale}

| Campo | Descripción |
| :--- | :--- |
| **Denominación / Nombre de la Nómina** | Ej. *Administrativo Cat. A — CCT 130/75*. |
| **Código Identificador** | Código de referencia único. |
| **Sueldo Básico Mensual ($)** | Monto bruto base mensual vigente de la escala. |
| **Convenio Colectivo de Trabajo (CCT)** | Buscador sobre padrón ARCA CCT (o sin convenio / fuera de convenio). Botón ![Botón Quitar CCT](/img/buttons/pay-scale-quitar-cct.png) **Quitar**. |
| **Nómina exclusiva para Pasantes (Ley 26.427)** | Marca tratamiento especial para asignación estímulo de pasantía educativa (sin aportes previsionales SIPA, cobertura de obra social Ley 23.660 y ART). |
| **Nómina exclusiva para Directores S.A. / LRT (Modalidad 099)** | Marca encuadre específico para directores en relación de dependencia / autónomos opcionales. |
| **Descripción / Alcance** | Notas internas sobre paritaria o alcance. |

- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Nómina](/img/buttons/pay-save-salary-scale.png) **Guardar Nómina**.

---

## Modal Actualización Masiva de Escalas {#modal-mass-scale-increase}

Permite proyectar tramos paritarios por convenio colectivo:
1. Seleccioná el **Convenio Colectivo de Trabajo (CCT) a Actualizar** o usá ![Botón Elegir ítems puntuales](/img/buttons/pay-mass-scale-items.png) **Elegir ítems puntuales** (con selección rápida **Todos** / **Ninguno**).
2. Definí uno o más períodos en la grilla (`Fecha desde *`, `Fecha hasta *`, `Tipo de Aumento` [Porcentaje o Suma Fija], `Base de Cálculo`, `Valor a Aplicar *`, `Redondeo`, `Acción` con botón ![Botón Quitar Período](/img/buttons/generic-delete-icon.png)). Sumá tramos adicionales con ![Botón Agregar Período](/img/buttons/pay-mass-scale-add-period.png) **Agregar período**.
3. Hacé clic en ![Botón Previsualizar](/img/buttons/pay-mass-scale-preview.png) **Previsualizar** para revisar la tabla comparativa (`Nómina`, `Básico Actual`, `Básico Nuevo`, `Aumento`, `Colaboradores`).
4. Aplicá con ![Botón Confirmar y Aplicar Aumento Masivo](/img/buttons/pay-mass-scale-apply.png) **Confirmar y Aplicar Aumento Masivo**.

---

## Modal Aumento Masivo Directo por Colaborador {#modal-mass-wage-increase}

Ajusta importes individuales filtrando por área o grupo:
- **Campos:** `Tipo de Aumento`, `Valor del Aumento (%)`, `Redondeo del Resultado`, checkboxes **Impactar Sobre:** `Sueldo Básico`, `Valor Hora`, `Conceptos Fijos Asignados`, y filtros `Filtrar por Sector / Área` y `Filtrar por Nómina / Grupo`.
- Hacé clic en ![Botón Previsualizar Impacto](/img/buttons/pay-preview-mass-increase.png) **Previsualizar Impacto** para revisar columnas `Legajo`, `Colaborador`, `Sector`, `Nómina`, `Básico Actual`, `Básico Nuevo`, `Valor Hora Act.`, `Valor Hora Nvo.`, y confirmá con ![Botón Confirmar y Aplicar Aumento Masivo](/img/buttons/pay-apply-mass-increase.png) **Confirmar y Aplicar Aumento Masivo**.

::: info Nota Paritaria
Las escalas y porcentajes ingresados deben respetar el mínimo del Convenio Colectivo de Trabajo aplicable y las actas paritarias homologadas vigentes al período liquidado. Al aplicar un aumento masivo sobre tramos abiertos parcialmente superpuestos, el sistema **recorta y preserva** las vigencias previas y posteriores no solapadas en lugar de eliminarlas, y bloquea cualquier intento de modificar meses ya cerrados (Art. 143 LCT). En los retroactivos multi-mes, cada sub-tramo se recalcula sobre su escala original vigente tomando el historial real de recibos previos.
:::
