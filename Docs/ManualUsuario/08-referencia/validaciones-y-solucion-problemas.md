# Validaciones y Solución de Problemas Frecuentes

Guía rápida de diagnóstico ante bloqueos normativos, rechazos en exportaciones oficiales ARCA/BCRA o dudas durante el cierre de períodos.

## 1. Períodos, Liquidación y Cierre

| Situación / Mensaje | Causa | Cómo resolverlo |
|:--- |:--- |:--- |
| **No puedo editar novedades o eliminar un recibo** | La liquidación o el período fiscal se encuentra en estado **Cerrada**. | Los períodos cerrados son inmutables por auditoría legal. Si necesitás abonar diferencias paritarias sobre un mes cerrado, usá el [Asistente Retroactivo](/05-liquidacion/periodos-y-liquidaciones#modal-retroactive-settlement). |
| **Un colaborador no aparece al liquidar** | Fue dado de baja antes del período, pertenece a una nómina exclusiva (Pasante/Director) no incluida o su estado no está Activo. | Verificá el botón **Ver Colaboradores Omitidos** en [Liquidar Sueldos](/05-liquidacion/liquidar-sueldos#modal-omitted-employees) y revisá la pestaña laboral de su [Legajo](/03-personal/colaboradores#tab-pane-emp-job). |
| **Alerta de días trabajados / ausencias al cerrar** | Existen novedades cargadas o inconsistencias previas al congelar el período. | Abrí el [Tablero Comparador de Variaciones](/05-liquidacion/periodos-y-liquidaciones#modal-payroll-variance-audit) desde el mismo modal de cierre para auditar desvíos y netos negativos antes de confirmar. |

## 2. Libro de Sueldos Digital (ARCA) y Ganancias

| Situación / Mensaje | Causa | Cómo resolverlo |
|:--- |:--- |:--- |
| **Error en Auditoría LSD: Falta código ARCA / RNOS / Modalidad** | Algún concepto utilizado no tiene código ARCA (`110000`–`999999`), o un colaborador carece de Obra Social con código RNOS o Modalidad de Contratación ARCA. | Descargá el detalle desde [ventana de Errores e Inconsistencias LSD](/06-impuestos-y-lsd/libro-sueldos-digital#modal-lsd-audit-errors) en Excel, completá los datos faltantes en [Puestos](/03-personal/puestos-y-categorias), [Obras Sociales](/03-personal/obras-sociales) o [Conceptos](/07-configuracion-y-reportes/conceptos-y-depurador) y re-auditá. |
| **No me deja exportar Ganancias a Nómina** | No existe ninguna liquidación **abierta** para el mismo año y mes fiscal que la liquidación mensual de Ganancias calculada. | Creá o reabrí/verificá una liquidación abierta en [Períodos y Liquidaciones](/05-liquidacion/periodos-y-liquidaciones) para ese mes y volvé a presionar **Exportar**. |
| **SiRADIG informa familiares no cargados** | El trabajador declaró en su F.572 Web cónyuge o hijos ausentes en Personal. | En el modal [aviso de Familiares Detectados en SiRADIG](/06-impuestos-y-lsd/ganancias-siradig#modal-siradig-unregistered-relatives) elegí **Sí, incorporar a Familiares de Personal** o **No, computar solo en Ganancias**. |

## 3. Acreditación Bancaria (TXT + Tesorería)

| Situación / Mensaje | Causa | Cómo resolverlo |
|:--- |:--- |:--- |
| **Colaborador aparece en la pestaña Excluidos** | CBU faltante, dígito verificador BCRA inválido, CBU duplicado con otro empleado o neto `<= 0`. | Corregí la CBU de 22 dígitos en la pestaña [Liquidación y Bancos del Legajo](/03-personal/colaboradores#tab-pane-emp-payroll) y presioná ![Botón Recalcular](/img/buttons/bank-acc-reload.png) **Recalcular pre-validación**. |
| **CVU (`000...`) bloqueado por defecto** | Conforme **Art. 124 LCT / Ley 27.802**, los pagos de haberes requieren cuenta sueldo bancaria (CBU) salvo consentimiento/excepción expresa. | Si corresponde excepcionalmente acreditar en CVU bajo responsabilidad del empleador, tildá `Permitir CVU (000...) excepcionalmente` en [ventana de Acreditación Bancaria](/05-liquidacion/recibos-y-acreditacion-bancaria#modal-bank-accreditation) (requiere tener habilitada la excepción en el legajo). |

## 4. Puestos, Categorías y Nóminas en Personal

| Situación / Mensaje | Causa | Cómo resolverlo |
|:--- |:--- |:--- |
| **No puedo quitar una categoría o nómina de un Puesto de Trabajo** | Existen colaboradores activos o con licencia asignados a ese puesto que utilizan actualmente esa categoría o nómina. | Reasigná primero la categoría o nómina de esos colaboradores desde [Colaboradores y Legajos](/03-personal/colaboradores#tab-pane-emp-job) y luego volvé a editar el puesto. |
| **En el legajo no aparece la Categoría o Nómina que busco** | El selector está restringido a las categorías profesionales y nóminas habilitadas en el puesto seleccionado (o por la modalidad contractual de Pasante/Director). | Abrí [Puestos de Trabajo](/03-personal/puestos-y-categorias#modal-job-position-form), editá el puesto correspondiente y agregá allí la categoría o nómina faltante. |

## 5. Permisos y Panel de Ayuda Contextual

- **Modo de solo lectura en Mi Empresa:** Solo el usuario `OWNER` puede editar Razón Social, CUIT y parámetros globales de la empresa.
- **El manual lateral quedó en una pantalla vieja mientras navegás:** Asegurate de tener tildado **`Seguir`** en la cabecera del panel lateral de ayuda, o presioná ![Botón Sincronizar](/img/buttons/btn-manual-sync-context.png) **Sincronizar** / <kbd>F1</kbd>.
