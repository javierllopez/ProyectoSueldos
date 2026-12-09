# Registro de Nueva Cuenta (`/register.html`)

**Ruta:** `/register.html` · **Acceso:** Público

Crea una cuenta nueva de estudio contable o empresa empleadora y asigna automáticamente al usuario creador el rol superior **`OWNER`** (Propietario de Cuenta).

![Vista de Registro de Cuenta](/img/screens/register.png)

## Campos Obligatorios y Validaciones

| Control / Botón | Regla de Validación | Descripción |
| :--- | :--- | :--- |
| **Nombre de la Cuenta o Estudio** (`#accountName`) | Obligatorio | Denominación comercial del estudio contable o grupo empresario que agrupará las empresas. |
| **Nombre** (`#firstName`) | Obligatorio | Nombre de pila del usuario Propietario titular. |
| **Apellido** (`#lastName`) | Obligatorio | Apellido del usuario Propietario titular. |
| **Correo Electrónico** (`#email`) | Obligatorio, formato email único | Identificador de acceso (`login`) del Propietario. No puede repetirse con otro usuario existente. |
| **Contraseña** (`#password`) | Obligatoria, mínimo `8` caracteres | Clave privada de acceso. |
| **Confirmar Contraseña** (`#confirmPassword`) | Obligatoria, mínimo `8` caracteres | Debe coincidir exactamente con el campo **Contraseña**; de lo contrario, se bloquea el envío y se muestra la alerta `#register-alert`. |
| ![Botón Crear Cuenta](/img/buttons/btn-register-submit.png) **Crear Cuenta** | Submit principal | Registra la cuenta, inicia sesión automáticamente y abre el [Panel Principal](/01-primeros-pasos/panel-principal). |
| Enlace **Inicia sesión** / **Volver al inicio** | Navegación inferior | Vuelve a [Ingreso](/01-primeros-pasos/ingreso) o [Landing](/01-primeros-pasos/landing). |

::: tip Próximo paso tras registrarte
Una vez dentro de la aplicación, dirigite a [Empresas](/02-administracion/empresas) para crear tu primera razón social (CUIT) y aprovisionar su base de datos MySQL aislada.
:::
