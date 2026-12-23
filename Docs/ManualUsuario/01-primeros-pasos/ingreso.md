# Inicio de Sesión (pantalla de acceso)

**Ruta:** `/login.html` · **Acceso:** Público (redirige automáticamente al panel principal si ya existe una sesión activa)

Permite autenticarse con correo electrónico y contraseña para acceder al panel operativo multiempresa de **Nómina Activa**.

![Vista de Inicio de Sesión](/img/screens/login.png)

## Campos del Formulario y Controles de Acceso

| Control / Botón | Ubicación | Descripción y Validación |
|:--- |:--- |:--- |
| Logo **Nómina Activa** | Encabezado de tarjeta | Regresa a la [Página de Inicio Pública](/01-primeros-pasos/landing) (`/`). |
| **Correo electrónico** | Campo obligatorio | Dirección de correo registrada del usuario o colaborador de cuenta. |
| **Contraseña** | Campo obligatorio | Clave personal de acceso. |
| ![Botón Mostrar Contraseña](/img/buttons/btn-login-toggle-password.png) **Mostrar/Ocultar contraseña** | Interior derecho del campo contraseña | Alterna la visibilidad en texto claro u oculto de la contraseña ingresada. |
| ![Botón Iniciar Sesión](/img/buttons/btn-login-submit.png) **Iniciar Sesión** | Botón principal | Valida tus credenciales de acceso e ingresa al [Panel Principal](/01-primeros-pasos/panel-principal). Si los datos son incorrectos, muestra el aviso de error en la tarjeta. |
| Enlace **Solicitá una demo** | Pie de tarjeta | Dirige a la sección de solicitud de demostración en la [Página de Inicio](/01-primeros-pasos/landing). |
| Enlace **Portal del Personal** | Pie de tarjeta | Accede al portal de autogestión para colaboradores (`/portal.html`). |
| Enlace **Volver al inicio** | Pie de tarjeta | Regresa a [`/`](/01-primeros-pasos/landing). |

## Errores Frecuentes

- **Credenciales inválidas o usuario inactivo:** Verificá que tu cuenta esté activa desde [Usuarios y Roles](/02-administracion/usuarios-y-roles) (consultá al Propietario o Administrador si tu acceso fue suspendido).
- **Expiración de sesión dentro de la app:** La sesión persiste de forma segura mediante cookie protegida; si la cookie expira o es revocada, el sistema limpia el estado en memoria y redirige a esta pantalla de ingreso.
