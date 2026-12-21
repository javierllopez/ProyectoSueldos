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

## 6. Portal del Personal

| Situación / Mensaje | Causa | Cómo resolverlo |
|:--- |:--- |:--- |
| **El enlace de activación o recuperación no es válido o expiró** | Los enlaces de onboarding vencen a las 72 horas, los de recuperación a los 60 minutos y son de un solo uso. | Solicitá un reenvío desde [Cuentas y Onboarding](/09-portal-empleados/panel-y-cuentas) o usá **¿Olvidaste tu contraseña?** en la pantalla de ingreso. |
| **Archivo rechazado al presentar documentación** | El archivo no corresponde a un PDF, PNG o JPG real o supera el límite de 10 MB / 5 archivos. | Verificá que el documento esté exportado en formato válido (sin extensiones renombradas) y volvé a adjuntarlo. |
| **Imagen rechazada al crear una notificación o banner** | El archivo es SVG, tiene una extensión renombrada que no coincide con su contenido real, supera los 8 MB o el comunicado incluye más de 8 imágenes. | Exportá la pieza desde Canva u otro editor como **PNG, JPG o WebP** real (menor a 8 MB) y respetá el máximo de 8 imágenes por comunicado enriquecido. |
| **No puedo publicar una notificación con botón de enlace (CTA)** | Se completó el texto del botón sin enlace o la dirección no comienza con `https://` o `http://`. | Completá ambos campos usando una dirección web segura (`https://...`) o dejalos vacíos si no necesitás botón. |
| **Logo rechazado en Diseño y Marca** | El archivo es SVG, tiene una extensión renombrada que no coincide con su contenido real o supera los 2 MB. | Subí un logo en formato **PNG, JPG o WebP** real menor a 2 MB desde [Diseño y Marca](/09-portal-empleados/diseno-y-marca). |
| **El sistema cambió a texto oscuro sobre mi color elegido** | El color seleccionado no alcanza el contraste mínimo legible con texto blanco. | Es una protección automática de accesibilidad (WCAG AA). Elegí un tono más oscuro si preferís texto blanco. |
| **No puedo eliminar una liquidación con recibos publicados** | Existen recibos ya publicados o firmados en el Portal del Personal para ese período. | Por resguardo legal y trazabilidad (Art. 143 LCT), la liquidación permanece inmutable. |
| **El colaborador egresado no puede subir documentación** | Al pasar a estado Inactivo, la cuenta opera en modo solo lectura durante la ventana configurada. | Es el comportamiento esperado para permitir la descarga de recibos y constancias históricas. |
| **El envío de correo aparece como Dev Log o Fallido** | El servidor SMTP no está configurado o rechazó la conexión. | Revisá la configuración SMTP del servidor y validá con **Probar Envío SMTP** en [Configuración y Correo](/09-portal-empleados/configuracion-y-correo). |
