# Alta de Nueva Cuenta (acceso controlado)

**Ruta:** `/register.html` · **Acceso:** Habilitado solo en entornos autorizados

En **producción**, el alta de nuevas cuentas de estudio contable o empresa empleadora se realiza mediante **demo guiada** para acompañar la implementación y resguardar la seguridad de la plataforma. Al ingresar a esta pantalla se muestra el aviso de acceso controlado con acceso directo a **Solicitar una demo** en la portada principal, a **Iniciar sesión** y al **Portal del Personal**.

En entornos de prueba o desarrollo donde el auto-registro esté habilitado, esta misma pantalla muestra el formulario para crear una cuenta nueva y asignar automáticamente al creador el rol superior de **Propietario**.

![Vista de Registro de Cuenta](/img/screens/register.png)

## Opciones Disponibles en Pantalla

| Control / Enlace | Cuándo aparece | Descripción |
|:--- |:--- |:--- |
| **Solicitar una demo** | Producción (alta controlada) | Redirige al formulario de solicitud de demo en la página principal para coordinar la activación de tu cuenta. |
| **Iniciar sesión** | Siempre | Abre la pantalla de [Ingreso](/01-primeros-pasos/ingreso) para usuarios ya habilitados. |
| **Portal del Personal** / **Volver al inicio** | Siempre | Navegación directa hacia el portal de colaboradores o la portada. |

## Campos Obligatorios (solo si el auto-registro está habilitado)

| Control / Botón | Regla de Validación | Descripción |
|:--- |:--- |:--- |
| **Nombre de la Cuenta o Estudio** | Obligatorio | Denominación comercial del estudio contable o grupo empresario que agrupará las empresas. |
| **Nombre** | Obligatorio | Nombre de pila del usuario Propietario titular. |
| **Apellido** | Obligatorio | Apellido del usuario Propietario titular. |
| **Correo Electrónico** | Obligatorio, formato email único | Identificador de acceso del Propietario. No puede repetirse con otro usuario existente. |
| **Contraseña** | Obligatoria, mínimo `8` caracteres | Clave privada de acceso. |
| **Confirmar Contraseña** | Obligatoria, mínimo `8` caracteres | Debe coincidir exactamente con el campo **Contraseña**; de lo contrario, se bloquea el envío y se muestra el aviso de error en pantalla. |
| ![Botón Crear Cuenta](/img/buttons/btn-register-submit.png) **Crear Cuenta** | Envío principal | Registra la cuenta, inicia sesión automáticamente y abre el [Panel Principal](/01-primeros-pasos/panel-principal). |

::: tip Próximo paso tras activar tu cuenta
Una vez dentro de la aplicación, dirigite a [Empresas](/02-administracion/empresas) para crear tu primera razón social (CUIT) y aprovisionar su base de datos aislada.
:::
