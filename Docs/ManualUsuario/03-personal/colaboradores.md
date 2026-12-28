# Nómina de Personal y Legajos

**Ruta en App:** Barra superior → **Personal** → **Nómina de Personal** · **Roles:** `OWNER`, `ADMIN` y `OPERATOR` habilitados sobre la empresa

Es el padrón maestro de colaboradores de la empresa activa. Concentra las altas individuales, importaciones masivas desde Excel y las 8 pestañas del legajo laboral, previsional, bancario, familiar, disciplinario e historial de carrera.

![Vista de Nómina de Personal y Legajos](/img/screens/colaboradores.png)

## Barra Superior de Filtros y Acciones

| Control / Botón | Descripción |
| :--- | :--- |
| **Buscador de colaborador** | Filtra en tiempo real por Apellido, Nombre, N.º de Legajo, DNI o CUIL. |
| **Filtro por sector** | Desplegable (`Todos los Sectores` o un sector específico). También se preselecciona automáticamente al hacer clic en el contador de empleados desde [Departamentos](/03-personal/departamentos) u otras tablas auxiliares. |
| **Filtro por estado laboral** | Opciones: `Todos los Estados`, `Solo Activos` (predeterminado), `Inactivos / Bajas` y `Con Licencia`. |
| **Filtro por alertas documentales** | Permite filtrar rápidamente colaboradores con **Cualquier alerta**, **Documentación vencida**, **Obligatoria faltante**, **Por vencer (30 días)** o **Pendiente de validar en Portal**. |
| ![Botón Importar Excel](/img/buttons/pers-import-employees-icon.png) **Importar Excel** | Abre [ventana de Importación Masiva de Legajos](#modal-import-employees) para cargar o actualizar legajos masivamente desde `.xlsx`, `.xls` o `.csv`. |
| ![Botón Nuevo Legajo](/img/buttons/pers-new-employee.png) **Nuevo Legajo** | Abre [Ficha de Personal / Legajo](#modal-employee-form) para dar de alta un nuevo colaborador. |

## Tabla Principal, Paginación y Acciones por Fila

| Columna | Detalle |
|:--- |:--- |
| **Legajo** | Código o número interno del colaborador. |
| **Colaborador / Foto** | Iniciales o foto del legajo (con zoom flotante al pasar el cursor), Apellido y Nombre, íconos de alerta documental cuando corresponda y email. Los íconos indican documentación vencida (rojo), obligatoria faltante (ámbar), próxima a vencer (celeste) o trámite pendiente en el Portal (naranja); al posar el cursor muestran únicamente el nombre del documento sin exponer diagnósticos clínicos (Ley 25.326). |
| **Doc / CUIL** | Tipo y número de documento y CUIL formateado. |
| **Sector / Puesto** | Departamento asignado y puesto de trabajo / categoría. |
| **Ingreso** | Fecha de alta laboral (`F. Ingreso`). |
| **Estado** | Badge visual (`Activo`, `Baja`, `Con Licencia`). |
| **Acciones** | Botones por renglón detallados abajo. |

- **Paginación inferior:** Selector de cantidad por página (`5`, `8`, `12`, `20`), contador y controles de página anterior/siguiente.
- **Acciones por fila:**
 - ![Botón Modificar Ficha](/img/buttons/pers-edit-employee.png) **Modificar Ficha**: Abre [Ficha de Personal / Legajo](#modal-employee-form) con los datos y pestañas completas del colaborador.
 - ![Botón Dar de Baja](/img/buttons/pers-delete-employee.png) **Dar de Baja**: Abre ventana de confirmación de eliminación para dar de baja lógica el legajo. Cuando se elimina un legajo desde esta acción, su cuenta del **Portal del Personal** y sus sesiones activas se **revocan de inmediato** (a diferencia de un egreso laboral real marcado como estado Inactivo, que conserva la ventana post-egreso de solo lectura). Asimismo, si se actualiza el correo electrónico o CUIL del colaborador, el cambio se sincroniza automáticamente con su acceso al Portal.

---

## Modal Ficha de Personal / Legajo {#modal-employee-form}

Cuenta con cabecera de carga rápida de fotografía — ![Botón Subir Foto](/img/buttons/pers-upload-photo.png) **Subir** y ![Botón Quitar Foto](/img/buttons/pers-remove-photo.png) — y **7 pestañas internas**:

### Pestaña 1 — Datos Personales {#tab-pane-emp-personal}

| Campo | Obligatorio | Descripción y Validación |
| :--- | :---: | :--- |
| **N° Legajo** | Sí | Código identificador único del trabajador en la empresa (usado también en Libro de Sueldos Digital e importaciones Excel). |
| **Apellido(s)** / **Nombre(s)** | Sí | Nombres legales que figuran en recibos A4 y F.931. |
| **F. Ingreso** | Sí | Fecha de ingreso real (base para cálculo de antigüedad, SAC proporcional y vacaciones LCT). |
| **Tipo Doc.** / **Número de Documento** | Sí | DNI, LE, LC o Pasaporte y su número sin puntos. |
| **CUIL** | Sí | 11 dígitos con validación módulo 11. Incluye el asistente ![Botón Sugerir CUIL](/img/buttons/pers-suggest-cuil.png) **Sugerir por DNI** que calcula el prefijo y dígito verificador automáticamente según DNI y Género. |
| **Género** / **F. Nacimiento** | No | Datos demográficos del trabajador. |

Debajo de los datos personales se ubica el bloque **Documentación Requerida por Puesto** (visible una vez guardado el legajo): lista los documentos globales y específicos exigidos por el puesto actual, su estado (`Vigente`, `Por vencer`, `Vencida` o `No presentada`), si existe un envío **En Portal** pendiente de validación y las acciones **Cargar / Renovar**, **Descargar copia escaneada** y **Dar de baja**. Ver detalle completo en [Documentación Requerida](/03-personal/documentacion-requerida#modal-employee-doc-form).

### Pestaña 2 — Laboral y Encuadre {#tab-pane-emp-job}

Reúne en tres bloques compactos la estructura laboral, la cobertura médica/sindical y el encuadre normativo derivado:

- **Estructura Laboral y Contratación:**
  - **Sector de Empresa**, **Puesto de Trabajo** y **Categoría Profesional**: Al elegir un puesto en [Puestos de Trabajo](/03-personal/puestos-y-categorias), el selector **Categoría Profesional** se filtra automáticamente mostrando **únicamente las categorías asignadas a ese puesto**. Si el puesto tiene una única categoría habilitada, se asigna automáticamente; si tiene múltiples, debés elegir la que corresponde al trabajador (quedando registrada también en su historial laboral y en el recibo de haberes).
  - **Estado Laboral**: **Activo**, **Inactivo / Baja** o **Con Licencia**. Si se elige baja, se habilitan **Fecha de Baja** y **Motivo de Baja** (códigos ARCA).
  - **Modalidad de Contratación (ARCA Simplificación Registral) `*`**: Código oficial de contrato ARCA requerido para generar correctamente el Libro de Sueldos Digital (por defecto `8 - Tiempo completo indeterminado`).
- **Cobertura Médica y Afiliaciones:**
  - **Obra Social / Cobertura `*`**: Código RNOS de [Obras Sociales](/03-personal/obras-sociales) para Registro 02 del LSD.
  - **Sindicato (Opcional)** y **Mutual (Opcional)**: Vinculaciones gremiales/mutuales que pueden agregar automáticamente conceptos de retención sindical o cuota mutual en la pestaña **5. Haberes y Cobro**.
- **Encuadre Normativo Derivado (Solo Lectura):** Muestra automáticamente **Convenio Colectivo (CCT)**, **Actividad Trabajador (ARCA T03)** y **Actividad Empresa (CLAE)** derivados del puesto y de la ficha de empresa, sin duplicar campos ya editables.
- **Auditoría de cambios críticos (PROP-08):** Si modificás puesto, categoría, sector, básico, jornada o estado de un legajo ya existente, se despliega la sección de vigencia del cambio para asentar el hito en el Historial de Carrera.

### Pestaña 3 — Contacto y Domicilio {#tab-pane-emp-contact}

- Campos de domicilio más **Email** y **Teléfono**.
- Vista previa geográfica integrada con ![Botón Actualizar Mapa](/img/buttons/pers-refresh-map.png) **Actualizar** y ![Botón Ver en Maps](/img/buttons/pers-view-maps.png) **Ver en Maps**.

### Pestaña 4 — Grupo Familiar {#tab-pane-emp-family}

Administra cónyuge e hijos/as para Obra Social (Ley 23.660) y deducciones de Ganancias 4ta Categoría (Art. 30 inc. b LIG):
- ![Botón Administrar Parentescos](/img/buttons/pers-manage-kinships.png) **Administrar Parentescos** → acceso rápido a [Parentescos](/03-personal/parentescos).
- ![Botón Agregar Familiar](/img/buttons/pers-add-relative.png) **Agregar Familiar** → abre [ventana de Familiar / Carga de Familia](#modal-employee-relative-form).
- En la grilla de familiares cargados: ![Botón Editar](/img/buttons/generic-edit-icon.png) y ![Botón Eliminar](/img/buttons/generic-delete-icon.png).

### Pestaña 5 — Haberes y Cobro {#tab-pane-emp-payroll}

- **Nómina / Grupo** y **Jornada Asignada**, con cálculo automático o manual de **Días en el Mes**, **Horas en el Día** e indicador de jornada parcial.
- **Nómina / Básico Asignado `*`** y **Valor Hora**: Cuando el **Puesto de Trabajo** tiene nóminas habilitadas configuradas, el desplegable lista **exclusivamente** esas nóminas (auto-seleccionando si existe una única nómina). Si el puesto aún no posee nóminas específicas asignadas, se mantiene temporalmente el filtrado por Convenio Colectivo (CCT) y por modalidad contractual (aislando automáticamente nóminas exclusivas de Pasantías Ley 26.427 y Directores LRT).
- **Forma de Pago Asignada** y **Tipo de Cuenta Bancaria**.
- **C.B.U. (Clave Bancaria Uniforme) (22 dígitos)**: Validado contra dígito verificador BCRA. Si se carga un CVU de billetera virtual (`000...`), se requiere marcar el checkbox auditado **Confirmar excepción de acreditación en CVU (PSP) bajo responsabilidad del empleador** (Art. 124 LCT / Ley 27.802).
- **Conceptos Fijos Asignados al Legajo:** Tabla de conceptos persistentes propios del empleado con botones de alta/edición y baja.

### Pestaña 6 — Historial Disciplinario {#tab-pane-emp-disciplinary}

Muestra la línea histórica de incidentes y sanciones del colaborador (ver [Incidentes y Sanciones](/03-personal/incidentes-y-sanciones)) con botones de adjuntos ![Botón Adjuntos](/img/buttons/disc-att-badge.png) y exportación:
- ![Botón Imprimir A4](/img/buttons/generic-print-a4.png) **Imprimir A4**
- ![Botón Generar PDF A4](/img/buttons/generic-pdf-a4.png) **Generar PDF A4**

### Pestaña 7 — Historial Laboral y Carrera {#tab-pane-emp-career}

Trazabilidad cronológica inalterable de ingresos, cambios de puesto/básico, aumentos paritarios, suspensiones y egresos:
- Filtro **Tipo de Evento** y switch **Incluir Sindicato/Mutual en A4**.
- ![Botón Hito Histórico](/img/buttons/pers-career-add-hito.png) **Hito Histórico** → despliega formulario para registrar hitos manuales (`Fecha Vigencia *`, `Tipo de Registro`, `Sub-naturaleza Histórica`, `Puesto / Categoría Ref.`, `Básico Ref.`, `Sector / Entidad Ref.`, `Motivo / Referencia Documental *`) y confirmar con **Guardar Hito**. Los hitos manuales pueden anularse con ![Botón Anular Hito](/img/buttons/pers-career-void-hito.png).
- ![Botón Imprimir A4](/img/buttons/generic-print-a4.png) **Imprimir A4** y ![Botón PDF A4 Art. 80](/img/buttons/pers-career-pdf-art80.png) **PDF A4 (Art. 80)** para emitir constancia laboral de respaldo Art. 80 LCT. Los movimientos de documentación sensible de salud (Ley 25.326) quedan asentados en la trazabilidad interna pero **siempre se excluyen del Certificado Art. 80 PDF**.

### Botones de Pie de la Ficha de Personal / Legajo

- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar**: Descarta cambios no guardados.
- ![Botón Guardar Legajo](/img/buttons/pers-save-employee.png) **Guardar Legajo**: Valida todas las pestañas y guarda el colaborador.

---

## Modal Familiar / Carga de Familia {#modal-employee-relative-form}

| Campo | Detalle |
| :--- | :--- |
| **Parentesco / Vínculo `*`** | Selecciona vínculo de [Parentescos](/03-personal/parentescos). |
| **Apellido(s) `*` / Nombre(s) `*`** | Identidad completa del familiar. |
| **Tipo Doc. / Número `*`** | Documento para validar duplicidad e integración SiRADIG. |
| **CUIL (Opcional)** | Con asistentes rápidos ![Botón Sugerir M](/img/buttons/pers-suggest-cuil-m.png) **Sugerir M (20)** y ![Botón Sugerir F](/img/buttons/pers-suggest-cuil-f.png) **Sugerir F (27)**. |
| **Fecha de Nacimiento `*`** | Usada para controlar límite etario de hijos en Ganancias. |
| **Adherente a Obra Social (Ley 23.660)** | Marca inclusión en cobertura médica. |
| **Carga de Familia para Ganancias 4ta Cat.** | Habilita campos fiscales: **Tipo de Deducción**, **% Deducción Computable** (`50%` o `100%`), **Incapacidad laboral (Deducción 200%)**, **Sin ingresos propios superiores al MNI**, **Mes Inicio** y **Mes Fin de Cómputo**. |

- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Confirmar Familiar](/img/buttons/pers-save-relative.png) **Confirmar Familiar**.

---

## Modal Asignación de Concepto en Legajo {#modal-assign-employee-concept}

Permite asignar un concepto fijo desde la pestaña 6 del legajo:
- Campos: **Concepto a Asignar `*`**, **Importe Fijo ($)**, **Cantidad / Unidades**, **Vigente Desde**, **Vigente Hasta**, **Notas / Justificación** y switch **Concepto Activo para Liquidación**.
- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Asignación](/img/buttons/pers-save-employee-concept.png) **Guardar Asignación**.

---

## Modal Importación Masiva de Legajos {#modal-import-employees}

1. Hacé clic en ![Botón Descargar Plantilla](/img/buttons/pers-download-template-xlsx.png) **Descargar Plantilla (.xlsx)** para obtener el formato oficial de columnas.
2. Seleccioná tu archivo `.xlsx`, `.xls` o `.csv` en el selector de archivo.
3. Hacé clic en ![Botón Confirmar e Importar](/img/buttons/pers-confirm-import.png) **Confirmar e Importar**.
### Ventana Resumen de Importación {#modal-import-employees-summary}

Al finalizar la importación, se abre esta ventana detallando filas creadas, actualizadas y rechazadas, cerrándose con ![Botón Aceptar](/img/buttons/pers-accept-summary.png) **Aceptar**.

## Invitación Automática al Portal del Personal

Al registrar un nuevo colaborador con correo electrónico en la pestaña **Contacto y Domicilio**, la opción **Enviar invitación al Portal del Personal al guardar** aparece marcada por defecto. Si la empresa mantiene activa la invitación automática en [Configuración del Portal](/09-portal-empleados/configuracion-y-correo), el sistema remite un correo de bienvenida con instrucciones y enlace seguro para crear la primera contraseña sin bloquear el alta en caso de contingencia SMTP.
