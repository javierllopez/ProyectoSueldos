# Inicio de Sesión (pantalla de acceso)

**Ruta:** `/login.html` · **Acceso:** Público (redirige automáticamente al panel principal si ya existe una sesión activa)

Permite autenticarse con correo electrónico y contraseña para acceder al panel operativo multiempresa.

![Vista de Inicio de Sesión](/img/screens/login.png)

## Campos del Formulario y Controles de Acceso

| Control / Botón | Tipo / Atributo | Descripción y Validación |
|:--- |:--- |:--- |
| **Correo Electrónico** | Campo email obligatorio | Dirección de correo registrada del usuario o colaborador de cuenta. |
| **Contraseña** | Campo contraseña obligatorio | Clave personal de acceso. |
| ![Botón Mostrar Contraseña](/img/buttons/btn-login-toggle-password.png) **Mostrar/Ocultar contraseña** | Botón ojo dentro del campo | Alterna la visibilidad en texto claro u oculto de la contraseña ingresada. |
| ![Botón Iniciar Sesión](/img/buttons/btn-login-submit.png) **Iniciar Sesión** | Botón principal | Valida tus credenciales de acceso e ingresa al [Panel Principal](/01-primeros-pasos/panel-principal). Si los datos son incorrectos, muestra el aviso de error en pantalla. |
| **Cargar datos de Javier (Demo)** | Acceso rápido local | Completa automáticamente credenciales de evaluación en entornos locales configurados. |
| Enlace **Registrate aquí (14 días gratis)** | Pie del formulario | Navega a [`/register.html`](/01-primeros-pasos/registro). |
| Enlace **Manual de Usuario** | Pie del formulario | Abre `/manual/` en una nueva pestaña sin requerir inicio de sesión. |
| Enlace **Volver a la página principal** | Pie del formulario | Regresa a [`/`](/01-primeros-pasos/landing). |

## Errores Frecuentes

- **Credenciales inválidas o usuario inactivo:** Verificá que tu cuenta esté activa desde [Usuarios y Roles](/02-administracion/usuarios-y-roles) (consulta al Propietario o Administrador si tu acceso fue suspendido).
- **Expiración de sesión dentro de la app:** Si el token expira y no puede renovarse, el sistema limpia la sesión local y redirige a la pantalla de ingreso.
