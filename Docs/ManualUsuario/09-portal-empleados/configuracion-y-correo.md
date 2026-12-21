# Configuración del Portal y Correo {#pane-portal-settings}

Desde **Configuración** administrás las reglas automáticas del Portal del Personal para la empresa activa y verificás la salida de correos electrónicos.

## Parámetros de la Empresa

![Pantalla de Configuración del Portal y Correo](/img/screens/portal-configuracion.png)

- **Invitar automáticamente al dar de alta un empleado con email en Personal:** cuando está activo, cada nuevo legajo registrado con correo electrónico recibe automáticamente el mail de bienvenida con instrucciones y enlace para generar su primera contraseña.
- **Publicar recibos automáticamente al cerrar una liquidación:** al cerrar legalmente una liquidación, genera de manera inmediata los snapshots inmutables y avisa por correo a los colaboradores.
- **Días de acceso post-egreso (solo lectura):** define por cuántos días un colaborador egresado puede seguir ingresando para descargar sus recibos y constancias históricas (por defecto **90 días**).
- **Email de respuesta (Reply-To):** casilla institucional a la que responderán los empleados.
- **Mensaje de bienvenida personalizado:** texto breve que se agrega en los correos de onboarding.
- **Leyenda legal en recibos digitales y portal:** texto informativo visible al pie de los recibos PDF y en la pantalla de firma.

Guardá los cambios con ![Botón Guardar Configuración](/img/buttons/portal-save-config.png) **Guardar Configuración**.

## Prueba SMTP y Registro de Correos

Podés enviar un correo de prueba a cualquier casilla para confirmar que el servidor SMTP responde correctamente. En la tabla inferior **Registro de Correos Emitidos** se auditan los últimos envíos y su estado (`Enviado`, `Dev Log` en entornos de desarrollo sin SMTP o `Fallido` con el detalle del error).
