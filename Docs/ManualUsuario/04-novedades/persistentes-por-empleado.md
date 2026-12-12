# Novedades Persistentes por Empleado

**Ruta en App:** Barra superior → **Sueldos** → **Novedades persistentes** → **Conceptos por empleado**

Consulta y administra todos los conceptos **fijos y recurrentes** asignados a un colaborador específico (adicionales fijos, vales, cuota sindical, conceptos generales habilitados) e incluye acceso directo al **Simulador de Recibo en Vivo**.

![Vista de Novedades Persistentes por Empleado](/img/screens/persistentes-por-empleado.png)

## Barra de Selección y Botones

| Control / Botón | Función |
| :--- | :--- |
| **Selector `Colaborador:`** | Selecciona el legajo activo para visualizar sus conceptos persistentes y generales. |
| ![Botón Simular Recibo](/img/buttons/nov-simulate-icon.png) **Simular Recibo Provisorio en Vivo** | Abre [Simulador de Recibo en Vivo](#modal-simulate-payslip) precargado con este colaborador. |
| ![Botón Asignar Concepto](/img/buttons/pay-icon-plus.png) **Asignar concepto persistente** | Abre [ventana de Concepto Persistente](#modal-assign-persistent-concept) para asignar o modificar un concepto recurrente en este legajo. |

## Tabla Principal y Acciones por Fila

- **Columnas:** `Código`, `Concepto`, `Tipo` (Remunerativo / No Remunerativo / Deducción / Patronal), `Ámbito` (General de nómina vs. Asignación individual), `Valor Asignado` y `Acciones`.
- **Acciones por fila:**
 - ![Botón Bloqueado Concepto General](/img/buttons/nov-row-lock.png) (deshabilitado): Indica que el concepto es de alcance **General** y se administra desde [Conceptos y Depurador](/07-configuracion-y-reportes/conceptos-y-depurador).
 - ![Botón Modificar](/img/buttons/nov-row-edit.png) **Modificar asignación**: Abre [ventana de Concepto Persistente](#modal-assign-persistent-concept).
 - ![Botón Eliminar](/img/buttons/nov-row-del.png) **Eliminar asignación**: Quita la asignación persistente del legajo previa confirmación.

---

## Modal Asignar / Editar Concepto Persistente {#modal-assign-persistent-concept}

- **Campos:** `Colaborador *`, `Concepto Persistente *`, tarjeta informativa de código/tipo/tipo de entrada, **Control Dinámico de Entrada** según tipo de concepto (Importe $, Cantidad/Unidades, Porcentaje o Hora `HH:MM`), `Vigente Desde`, `Vigente Hasta`, `Observaciones / Justificación` y switch **Concepto Activo para Liquidación**.
- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Concepto](/img/buttons/nov-save-persistent.png) **Guardar Concepto**.

---

## Modal Simulador de Recibo Provisorio en Vivo {#modal-simulate-payslip}

Ejecuta una **simulación 100% en memoria** sin modificar la base de datos (incluso cuando la liquidación de referencia está cerrada) y permite realizar pruebas *What-If*. En la cabecera dispone de ayuda directa ![Botón Ayuda Simulador](/img/buttons/modal-help-teal.png).

### Cabecera de Simulación y Panel *What-If*

| Control / Botón | Función |
| :--- | :--- |
| **Liquidación de Referencia** | Selecciona el período real contra el cual resolver topes, básicos y novedades base. |
| **Días Trab. *What-If*** | Permite probar proporcionalidades por ausencias o ingreso/egreso sin editar novedades. |
| ![Botón Recalcular](/img/buttons/sim-recalculate.png) **Recalcular simulación** | Re-ejecuta el motor de fórmulas en memoria reflejando los cambios realizados. |
| **Panel *What-If* (Novedades temporales)** | Permite inyectar temporalmente un concepto, unidades o importe sin guardarlos en el período. Confirmá con ![Botón Aplicar What-If](/img/buttons/sim-whatif-add.png) **Aplicar What-If** o limpiá con ![Botón Restablecer](/img/buttons/sim-whatif-reset.png) **Restablecer**. |

### Pestañas de Resultado del Simulador

#### Sección 1 — Ítems del Recibo {#sim-tab-items}
Columnas: `Cód.`, `Concepto`, `Unidades`, `Remunerativo`, `No Remun.`, `Retención`. Cada renglón incluye un botón desplegable para inspeccionar la explicación paso a paso de la fórmula, variables resueltas y pasos evaluados.

#### Sección 2 — Contribuciones Patronales Art. 140 inc. j LCT {#sim-tab-employer}
Columnas: `Cód.`, `Subsistema Patronal (Ley 27.802 / Dec. 407/2026)`, `Base Imp.`, `Alíc. / Tipo`, `Importe`. Muestra el costo laboral patronal calculado sobre la simulación.

### Botones de Pie del Simulador

- ![Botón Cerrar](/img/buttons/generic-close.png) **Cerrar**
- ![Botón Imprimir Borrador A4](/img/buttons/sim-print-draft.png) **Imprimir Borrador A4**: Genera vista imprimible no oficial con marca de agua *BORRADOR DE SIMULACIÓN*.
- ![Botón Aplicar y Guardar Recibo Real](/img/buttons/sim-persist-real.png) **Aplicar y Guardar Recibo Real** (visible cuando la liquidación está abierta y se permite persistir): Guarda novedades *What-If* y recalcula el recibo real.
- ![Botón Ir a Liquidar este Empleado](/img/buttons/sim-go-settle.png) **Ir a Liquidar este Empleado**: Salta directamente a [Liquidar Sueldos (Individual)](/05-liquidacion/liquidar-sueldos#tab-settlement-single) con el colaborador seleccionado.
