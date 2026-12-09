# Nómina de Personal y Legajos (`#pane-personnel-employees`)

**Ruta en App:** Barra superior → **Personal** → **Nómina de Personal** · **Roles:** `OWNER`, `ADMIN` y `OPERATOR` habilitados sobre la empresa

Es el padrón maestro de colaboradores de la empresa activa. Concentra las altas individuales, importaciones masivas desde Excel y las 8 pestañas del legajo laboral, previsional, bancario, familiar, disciplinario e historial de carrera.

![Vista de Nómina de Personal y Legajos](/img/screens/colaboradores.png)

## Barra Superior de Filtros y Acciones

| Control / Botón | ID / Tipo | Descripción |
| :--- | :--- | :--- |
| **Buscador de colaborador** | `#employee-search-input` | Filtra en tiempo real por Apellido, Nombre, N.º de Legajo, DNI o CUIL. |
| **Filtro por sector** | `#employee-filter-department` | Desplegable (`Todos los Sectores` o un sector específico). También se preselecciona automáticamente al hacer clic en el contador de empleados desde [Departamentos](/03-personal/departamentos) u otras tablas auxiliares. |
| **Filtro por estado laboral** | `#employee-filter-status` | Opciones: `Todos los Estados`, `Solo Activos` (predeterminado), `Inactivos / Bajas` y `Con Licencia`. |
| ![Botón Importar Excel](/img/buttons/pers-import-employees-icon.png) **Importar Excel** | `#btn-open-import-employees-modal` | Abre [`#modal-import-employees`](#modal-import-employees) para cargar o actualizar legajos masivamente desde `.xlsx`, `.xls` o `.csv`. |
| ![Botón Nuevo Legajo](/img/buttons/pers-new-employee.png) **Nuevo Legajo** | `#btn-open-new-employee-modal` | Abre [`#modal-employee-form`](#modal-employee-form) para dar de alta un nuevo colaborador. |

## Tabla Principal, Paginación y Acciones por Fila

| Columna | Detalle |
| :--- | :--- |
| **Legajo** | Código o número interno del colaborador. |
| **Colaborador / Foto** | Iniciales o foto del legajo (con zoom flotante al pasar el cursor), Apellido y Nombre, y email. |
| **Doc / CUIL** | Tipo y número de documento y CUIL formateado. |
| **Sector / Puesto** | Departamento asignado y puesto de trabajo / categoría. |
| **Ingreso** | Fecha de alta laboral (`F. Ingreso`). |
| **Estado** | Badge visual (`Activo`, `Baja`, `Con Licencia`). |
| **Acciones** | Botones por renglón detallados abajo. |

- **Paginación inferior:** Selector de cantidad por página (`5`, `8`, `12`, `20`), contador `#employees-pagination-info` y controles de página anterior/siguiente.
- **Acciones por fila:**
  - ![Botón Modificar Ficha](/img/buttons/pers-edit-employee.png) **Modificar Ficha**: Abre [`#modal-employee-form`](#modal-employee-form) con los datos y pestañas completas del colaborador.
  - ![Botón Dar de Baja](/img/buttons/pers-delete-employee.png) **Dar de Baja**: Abre confirmación `#modal-confirm-delete` para registrar baja o eliminación del legajo según historial existente.

---

## Modal Ficha de Personal / Legajo (`#modal-employee-form`) {#modal-employee-form}

Cuenta con cabecera de carga rápida de fotografía — ![Botón Subir Foto](/img/buttons/pers-upload-photo.png) **Subir** (`#btn-upload-employee-photo`) y ![Botón Quitar Foto](/img/buttons/pers-remove-photo.png) (`#btn-remove-employee-photo`) — y **8 pestañas internas**:

### Pestaña 1 — Datos Personales (`#tab-pane-emp-personal`) {#tab-pane-emp-personal}

| Campo | ID | Obligatorio | Descripción y Validación |
| :--- | :--- | :---: | :--- |
| **N° Legajo** | `#employee-input-file-number` | Sí | Código identificador único del trabajador en la empresa (usado también en Libro de Sueldos Digital e importaciones Excel). |
| **Apellido(s)** / **Nombre(s)** | `#employee-input-last-name`, `#employee-input-first-name` | Sí | Nombres legales que figuran en recibos A4 y F.931. |
| **F. Ingreso** | `#employee-input-hire-date` | Sí | Fecha de ingreso real (base para cálculo de antigüedad, SAC proporcional y vacaciones LCT). |
| **Tipo Doc.** / **Número de Documento** | `#employee-input-doc-type`, `#employee-input-doc-number` | Sí | DNI, LE, LC o Pasaporte y su número sin puntos. |
| **CUIL** | `#employee-input-cuil` | Sí | 11 dígitos con validación módulo 11. Incluye el asistente ![Botón Sugerir CUIL](/img/buttons/pers-suggest-cuil.png) **Sugerir por DNI** (`#btn-emp-suggest-cuil`) que calcula el prefijo y dígito verificador automáticamente según DNI y Género. |
| **Género** / **F. Nacimiento** | `#employee-input-gender`, `#employee-input-birth-date` | No | Datos demográficos del trabajador. |

### Pestaña 2 — Datos Laborales (`#tab-pane-emp-job`) {#tab-pane-emp-job}

- **Sector de Empresa** (`#employee-input-department`) y **Puesto de Trabajo** (`#employee-input-job-position`): Al seleccionar un puesto asociado a una categoría/escala o CCT, ayuda a encuadrar el básico y el nomenclador ARCA.
- **Estado Laboral** (`#employee-input-status`): `ACTIVE` (Activo), `INACTIVE` (Baja), `ON_LEAVE` (Con Licencia). Si se elige baja, se habilitan **Fecha de Baja** (`#employee-input-termination-date`) y **Motivo de Baja** (`#employee-input-termination-reason`, códigos ARCA).
- **Auditoría de cambios críticos (PROP-08):** Si modificás puesto, sector, básico, jornada o estado de un legajo ya existente, se despliega la sección de vigencia del cambio (`#employee-input-career-effective-date` y `#employee-input-career-reason`) para asentar el hito en el Historial de Carrera.

### Pestaña 3 — Previsional y Contratación (`#tab-pane-emp-contract`) {#tab-pane-emp-contract}

- **Obra Social / Cobertura** (`#employee-input-health-insurance`): Código RNOS de [Obras Sociales](/03-personal/obras-sociales) para Registro 02 del LSD.
- **Sindicato (Opcional)** (`#employee-input-union`) y **Mutual (Opcional)** (`#employee-input-mutual`): Vinculaciones gremiales/mutuales que pueden traer conceptos de retención automática.
- **Modalidad de Contratación (ARCA Simplificación Registral) `*`** (`#employee-input-contract-modality`): Código oficial de contrato ARCA requerido para generar correctamente el Libro de Sueldos Digital.

### Pestaña 4 — Contacto y Domicilio (`#tab-pane-emp-contact`) {#tab-pane-emp-contact}

- Campos de domicilio (`#employee-input-street`, `#employee-input-street-number`, `#employee-input-floor`, `#employee-input-apartment`, `#employee-input-postal-code`, `#employee-input-city`, `#employee-input-province`) más **Email** (`#employee-input-email`) y **Teléfono** (`#employee-input-phone`).
- Vista previa geográfica integrada con ![Botón Actualizar Mapa](/img/buttons/pers-refresh-map.png) **Actualizar** (`#btn-refresh-employee-map`) y ![Botón Ver en Maps](/img/buttons/pers-view-maps.png) **Ver en Maps** (`#employee-map-open-link`).

### Pestaña 5 — Grupo Familiar (`#tab-pane-emp-family`) {#tab-pane-emp-family}

Administra cónyuge e hijos/as para Obra Social (Ley 23.660) y deducciones de Ganancias 4ta Categoría (Art. 30 inc. b LIG):
- ![Botón Administrar Parentescos](/img/buttons/pers-manage-kinships.png) **Administrar Parentescos** (`#btn-manage-kinships-quick`) → acceso rápido a [Parentescos](/03-personal/parentescos).
- ![Botón Agregar Familiar](/img/buttons/pers-add-relative.png) **Agregar Familiar** (`#btn-add-employee-relative`) → abre [`#modal-employee-relative-form`](#modal-employee-relative-form).
- En la grilla de familiares cargados: ![Botón Editar](/img/buttons/generic-edit-icon.png) y ![Botón Eliminar](/img/buttons/generic-delete-icon.png).

### Pestaña 6 — Liquidación y Bancos (`#tab-pane-emp-payroll`) {#tab-pane-emp-payroll}

- **Nómina / Grupo** (`#employee-input-payroll-group`) y **Jornada Asignada** (`#employee-select-work-shift`), con cálculo automático o manual de **Días en el Mes** (`#employee-input-monthly-days`), **Horas en el Día** (`#employee-input-daily-hours`) e indicador de jornada parcial (`#employee-input-is-part-time`).
- **Nómina / Básico Asignado `*`** (`#employee-select-salary-scale`) y **Valor Hora** (`#employee-input-hourly-rate`).
- **Forma de Pago Asignada** (`#employee-select-payment-method`) y **Tipo de Cuenta Bancaria** (`#employee-select-account-type`).
- **C.B.U. (Clave Bancaria Uniforme) (22 dígitos)** (`#employee-input-cbu`): Validado contra dígito verificador BCRA. Si se carga un CVU de billetera virtual (`000...`), se requiere marcar el checkbox auditado **Confirmar excepción de acreditación en CVU (PSP) bajo responsabilidad del empleador** (`#employee-input-allow-cvu-exception`, Art. 124 LCT / Ley 27.802).
- **Conceptos Fijos Asignados al Legajo:** Tabla de conceptos persistentes propios del empleado con botones de alta/edición (`#modal-assign-employee-concept`) y baja.

### Pestaña 7 — Historial Disciplinario (`#tab-pane-emp-disciplinary`) {#tab-pane-emp-disciplinary}

Muestra la línea histórica de incidentes y sanciones del colaborador (ver [Incidentes y Sanciones](/03-personal/incidentes-y-sanciones)) con botones de adjuntos ![Botón Adjuntos](/img/buttons/disc-att-badge.png) y exportación:
- ![Botón Imprimir A4](/img/buttons/generic-print-a4.png) **Imprimir A4** (`#btn-emp-disc-history-print`)
- ![Botón Generar PDF A4](/img/buttons/generic-pdf-a4.png) **Generar PDF A4** (`#btn-emp-disc-history-pdf`)

### Pestaña 8 — Historial Laboral y Carrera (`#tab-pane-emp-career`) {#tab-pane-emp-career}

Trazabilidad cronológica inalterable de ingresos, cambios de puesto/básico, aumentos paritarios, suspensiones y egresos:
- Filtro **Tipo de Evento** (`#emp-career-filter-type`) y switch **Incluir Sindicato/Mutual en A4** (`#emp-career-print-include-affiliations`).
- ![Botón Hito Histórico](/img/buttons/pers-career-add-hito.png) **Hito Histórico** (`#btn-emp-career-add-manual`) → despliega formulario para registrar hitos manuales (`Fecha Vigencia *`, `Tipo de Registro`, `Sub-naturaleza Histórica`, `Puesto / Categoría Ref.`, `Básico Ref.`, `Sector / Entidad Ref.`, `Motivo / Referencia Documental *`) y confirmar con **Guardar Hito** (`#btn-emp-career-manual-save`). Los hitos manuales pueden anularse con ![Botón Anular Hito](/img/buttons/pers-career-void-hito.png).
- ![Botón Imprimir A4](/img/buttons/generic-print-a4.png) **Imprimir A4** (`#btn-emp-career-print`) y ![Botón PDF A4 Art. 80](/img/buttons/pers-career-pdf-art80.png) **PDF A4 (Art. 80)** (`#btn-emp-career-pdf`) para emitir constancia laboral de respaldo Art. 80 LCT.

### Botones de Pie de `#modal-employee-form`

- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar**: Descarta cambios no guardados.
- ![Botón Guardar Legajo](/img/buttons/pers-save-employee.png) **Guardar Legajo** (`#btn-save-employee`): Valida todas las pestañas y guarda el colaborador.

---

## Modal Familiar / Carga de Familia (`#modal-employee-relative-form`) {#modal-employee-relative-form}

| Campo | ID | Detalle |
| :--- | :--- | :--- |
| **Parentesco / Vínculo `*`** | `#relative-input-kinship` | Selecciona vínculo de [Parentescos](/03-personal/parentescos). |
| **Apellido(s) `*` / Nombre(s) `*`** | `#relative-input-last-name`, `#relative-input-first-name` | Identidad completa del familiar. |
| **Tipo Doc. / Número `*`** | `#relative-input-doc-type`, `#relative-input-doc-number` | Documento para validar duplicidad e integración SiRADIG. |
| **CUIL (Opcional)** | `#relative-input-cuil` | Con asistentes rápidos ![Botón Sugerir M](/img/buttons/pers-suggest-cuil-m.png) **Sugerir M (20)** y ![Botón Sugerir F](/img/buttons/pers-suggest-cuil-f.png) **Sugerir F (27)**. |
| **Fecha de Nacimiento `*`** | `#relative-input-birth-date` | Usada para controlar límite etario de hijos en Ganancias. |
| **Adherente a Obra Social (Ley 23.660)** | `#relative-input-is-adherent` | Marca inclusión en cobertura médica. |
| **Carga de Familia para Ganancias 4ta Cat.** | `#relative-input-applies-income-tax` | Habilita campos fiscales: **Tipo de Deducción** (`#relative-input-tax-type`), **% Deducción Computable** (`50%` o `100%`), **Incapacidad laboral (Deducción 200%)**, **Sin ingresos propios superiores al MNI**, **Mes Inicio** y **Mes Fin de Cómputo**. |

- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Confirmar Familiar](/img/buttons/pers-save-relative.png) **Confirmar Familiar** (`#btn-save-employee-relative`).

---

## Modal Asignación de Concepto en Legajo (`#modal-assign-employee-concept`) {#modal-assign-employee-concept}

Permite asignar un concepto fijo desde la pestaña 6 del legajo:
- Campos: **Concepto a Asignar `*`** (`#emp-concept-select`), **Importe Fijo ($)** (`#emp-concept-amount`), **Cantidad / Unidades** (`#emp-concept-units`), **Vigente Desde** (`#emp-concept-valid-from`), **Vigente Hasta** (`#emp-concept-valid-to`), **Notas / Justificación** (`#emp-concept-notes`) y switch **Concepto Activo para Liquidación** (`#emp-concept-is-active`).
- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Asignación](/img/buttons/pers-save-employee-concept.png) **Guardar Asignación** (`#btn-save-employee-concept`).

---

## Modal Importación Masiva de Legajos (`#modal-import-employees` y `#modal-import-employees-summary`) {#modal-import-employees}

1. Hacé clic en ![Botón Descargar Plantilla](/img/buttons/pers-download-template-xlsx.png) **Descargar Plantilla (.xlsx)** (`#btn-download-employee-template`) para obtener el formato oficial de columnas.
2. Seleccioná tu archivo `.xlsx`, `.xls` o `.csv` en `#employee-import-file`.
3. Hacé clic en ![Botón Confirmar e Importar](/img/buttons/pers-confirm-import.png) **Confirmar e Importar** (`#btn-confirm-import-employees`).
4. Al finalizar, se abre **Resumen de Importación (`#modal-import-employees-summary`)** {#modal-import-employees-summary} detallando creados, actualizados y filas rechazadas, que se cierra con ![Botón Aceptar](/img/buttons/pers-accept-summary.png) **Aceptar**.
