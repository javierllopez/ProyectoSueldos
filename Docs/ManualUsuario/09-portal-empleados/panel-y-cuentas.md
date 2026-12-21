# Resumen y Cuentas del Portal del Personal

El módulo **Portal del Personal** permite administrar desde la empresa la plataforma independiente de autogestión donde los colaboradores consultan y firman recibos de haberes, leen notificaciones internas y presentan documentación fehaciente.

## Resumen del Portal {#pane-portal-dashboard}

Al ingresar a la pestaña **Portal** desde la barra superior se muestran indicadores consolidados de la empresa activa:

- **Cuentas Activas:** cantidad de colaboradores que ya activaron su contraseña sobre la dotación activa total.
- **Invitaciones Pendientes:** legajos invitados que todavía no crearon su primera contraseña.
- **Tasa de Firma de Recibos:** porcentaje de recibos publicados que ya cuentan con firma electrónica.
- **Disconformidades / Documentos:** recibos firmados en disconformidad y trámites documentales pendientes de revisión.

En la parte inferior se listan los **Últimos Envíos Fehacientes** y los **Últimos Correos Emitidos**.

## Cuentas y Onboarding {#pane-portal-accounts}

![Pantalla de Cuentas y Onboarding del Portal del Personal](/img/screens/portal-panel-cuentas.png)

Desde esta sección podés consultar el estado de acceso de cada colaborador, filtrar por estado o texto y ejecutar acciones individuales o masivas:

- ![Botón Invitar Pendientes](/img/buttons/portal-bulk-invite.png) **Invitar Pendientes:** envía invitaciones de bienvenida en lote a los colaboradores activos con correo electrónico válido que aún no activaron su cuenta.
- **Invitar / Reenviar invitación (ícono de correo por fila):** genera un enlace de un solo uso válido por 72 horas para que el empleado cree su primera contraseña.
- **Recuperar contraseña (ícono de llave por fila):** envía un enlace seguro para restablecer la contraseña a un colaborador con cuenta activa.
- **Suspender / Reactivar acceso:** bloquea o rehabilita el ingreso al portal revocando sesiones abiertas en caso de suspensión.

## Enlace de Acceso en Modo Desarrollo {#modal-portal-dev-link}

Cuando el servidor de correo electrónico no se encuentra configurado en entornos de prueba, al generar una invitación o recuperación se muestra esta ventana con el enlace temporal listo para copiar y probar el ingreso del colaborador. En entornos productivos este aviso nunca expone enlaces fuera del correo.

> **Importante:** Al dar de baja un legajo (estado Inactivo), su cuenta pasa automáticamente a modo **solo lectura** durante la cantidad de días configurada por la empresa para permitir la descarga de recibos históricos (Art. 143 LCT).
