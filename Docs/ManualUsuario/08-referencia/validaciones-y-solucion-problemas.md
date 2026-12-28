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
| **Ya existe una presentación en revisión para este documento (409)** | El colaborador intentó enviar nuevamente un documento requerido del puesto que ya tiene un trámite pendiente de validación por RR.HH. | Aguardá a que RR.HH. apruebe, observe o rechace el trámite previo desde [Documentación Fehaciente](/09-portal-empleados/notificaciones-y-documentacion). |
| **Un documento obligatorio exige archivo o fechas al cargar** | El tipo configurado en [Documentación Requerida](/03-personal/documentacion-requerida) requiere fecha de emisión, vencimiento o copia digital escaneada. | Completá los campos obligatorios marcados con asterisco (`*`) y adjuntá un archivo PDF, PNG, JPG o WebP real (máximo 10 MB). |
| **Algunas personas fueron omitidas al notificar desde el Informe** | El sistema aplica una ventana anti-spam de **24 horas** para evitar correos repetidos al mismo colaborador o bien el empleado no tiene alertas activas. | Es una protección normal. Volvé a notificar una vez transcurridas 24 horas o revisá el estado del documento en el legajo. |
| **No puedo descargar o ver un documento sensible de salud** | Los certificados médicos y los documentos marcados como dato sensible de salud (Ley 25.326) están completamente excluidos para el rol **Lector** en el Portal, el Legajo, el Informe de Cumplimiento y el Historial Laboral. | Ingresá con un usuario **Propietario**, **Administrador** u **Operador** habilitado sobre la empresa. |
| **No puedo editar las credenciales de un usuario que administra otra empresa** | Un Administrador solo puede editar datos personales, clave o estado de usuarios cuyo acceso se limita a sus propias empresas administradas. | Solicitá el cambio al **Propietario** de la cuenta o ajustá únicamente los permisos dentro de tus empresas. |
| **El enlace de activación fue rechazado tras suspender o revocar la cuenta** | Por seguridad, al suspender o revocar una cuenta del Portal se invalidan de inmediato todos sus enlaces pendientes y sesiones activas. | Si corresponde rehabilitar al colaborador, activá nuevamente la cuenta desde [Cuentas y Onboarding](/09-portal-empleados/panel-y-cuentas) y enviá una nueva invitación. |
| **Demasiados intentos de verificación de contraseña en el Portal (429)** | El Portal limita la cantidad de intentos consecutivos de firma de recibo, cambio de clave y renovación de sesión para proteger tu cuenta. | Aguardá unos minutos antes de volver a intentarlo. |
| **La liquidación fue cerrada concurrentemente (409)** | Otro usuario cerró la liquidación o el período fiscal mientras se guardaba el cálculo o una modificación. | Recargá la pantalla para visualizar el estado definitivo actualizado. |
| **Una imagen del comunicado ya fue utilizada (400 / 409)** | Cada imagen subida al compositor de notificaciones solo puede vincularse a un único comunicado por motivos de privacidad entre destinatarios. | Volvé a subir la imagen desde tu equipo para el nuevo comunicado. |
| **El auto-registro público está deshabilitado** | En producción, el alta de nuevas cuentas se gestiona de forma controlada mediante demo guiada. | Solicitá una demo desde la portada principal o iniciá sesión con una cuenta ya habilitada. |
| **No tenés acceso activo a la empresa seleccionada (Portal)** | El cambio de empresa en el Portal solo permite alternar entre empleadores activos de la misma cuenta vinculados al mismo CUIL y correo electrónico verificado. | Verificá con Recursos Humanos que tu correo electrónico coincida en ambas empresas y que la relación laboral siga activa o dentro de la ventana post-egreso. |
| **Formato de adjunto bloqueado por seguridad (Incidentes y Sanciones)** | El visor de adjuntos solo permite visualizar imágenes reales (PNG, JPG, WebP o GIF) y documentos PDF válidos. | Volvé a adjuntar la evidencia en formato PDF o imagen estándar (PNG/JPG/WebP) sin contenido activo ni HTML. |
| **Código de actividad CLAE/ARCA inválido en Ficha de Empresa** | El código ingresado en [Mi Empresa](/02-administracion/mi-empresa) no existe en el nomenclador oficial vigente. | Seleccioná la actividad desde el buscador desplegable de actividades oficiales antes de guardar los cambios. |
| **El envío de correo aparece como Dev Log o Fallido** | El servidor SMTP no está configurado o rechazó la conexión. | Revisá la configuración SMTP del servidor y validá con **Probar Envío SMTP** en [Configuración y Correo](/09-portal-empleados/configuracion-y-correo). |

## 7. Seguridad de Cuenta, Carga de Archivos y Resiliencia Operativa

| Situación / Mensaje | Causa | Cómo resolverlo |
|:--- |:--- |:--- |
| **Cuenta bloqueada temporalmente tras 5 intentos fallidos (423)** | Como medida de protección ante intentos no autorizados, el acceso al sistema se bloquea durante 15 minutos después de 5 contraseñas incorrectas consecutivas. | Aguardá 15 minutos y volvé a ingresar con la clave correcta, o pedí asistencia al Propietario de la cuenta. |
| **Tu sesión fue invalidada y te pidió volver a ingresar (401)** | Cuando se cambia o restablece una contraseña, se desactiva un usuario o se suspende una cuenta del Portal, todas las sesiones y tokens emitidos previamente se revocan de inmediato. | Iniciá sesión nuevamente con las credenciales vigentes. |
| **Foto de legajo rechazada por formato o tamaño (400)** | La foto del colaborador solo admite imágenes **JPG, PNG o WebP** válidas y no puede superar **512 KB**. | Redimensioná o exportá la imagen en formato JPG/PNG/WebP liviano antes de guardarla en el legajo. |
| **El sistema informa alta demanda temporal (503)** | Se alcanzó momentáneamente la capacidad disponible del pool de conexiones de base de datos. | Aguardá unos segundos y reintentá la operación. |
| **Este trámite ya fue resuelto o modificado por otro usuario (409)** | Dos usuarios intentaron aprobar, observar o rechazar simultáneamente la misma presentación documental del Portal. | Actualizá el listado para revisar el estado definitivo registrado por el primer operador. |
| **No se puede aplicar un aumento masivo sobre un mes cerrado (409)** | Las vigencias elegidas incluyen uno o más meses cuyos recibos ya están cerrados y deben preservarse intactos por auditoría legal (Art. 143 LCT). | Utilizá el [Asistente Retroactivo Paritario](/05-liquidacion/periodos-y-liquidaciones#modal-retroactive-settlement) para calcular diferencias sin alterar tramos históricos. |
| **Carga rechazada por tamaño máximo de envío (413)** | Los envíos operativos estándar admiten hasta **2 MB**, las importaciones masivas (legajos, sectores, puestos, novedades y SiRADIG) admiten hasta **10 MB**, y el registro de incidentes/sanciones con adjuntos hasta **15 MB**. | Dividí la planilla en lotes más pequeños o reducí el peso de los archivos adjuntos antes de reintentar. |
| **No puedo eliminar una jornada asignada a un colaborador en licencia** | La jornada laboral no puede darse de baja mientras esté asignada a empleados **Activos** o **En licencia**. | Reasigná primero esos colaboradores a otra jornada vigente desde [Colaboradores y Legajos](/03-personal/colaboradores#tab-pane-emp-job) y luego eliminá la jornada. |
| **El Portal rechaza un envío genérico de Documentación de Puesto** | Los documentos exigidos por el puesto deben presentarse desde la tarjeta **Documentación Requerida** para vincularlos al requisito correcto, validar fechas de emisión/vencimiento y registrar el historial. | Ingresá a la sección de documentación requerida dentro de tu Portal del Personal y usá el botón de carga del documento correspondiente. |
| **Adjunto disciplinario rechazado al guardar (400)** | El sistema valida el contenido real del archivo (no solo la extensión) y bloquea archivos ejecutables, HTML, SVG o texto con scripts embebidos. | Adjuntá evidencia válida en formato PDF, imagen (PNG, JPG, WebP, GIF), Office (DOC/DOCX/XLS/XLSX) o texto plano limpio. |
