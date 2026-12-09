# Mi Cuenta y Suscripción (`#view-account`)

**Ruta en App:** Menú de perfil superior derecho → **Mi Cuenta** (o acceso directo en Dashboard) · **Roles:** Todos los usuarios autenticados

Muestra el estado de licenciamiento de la cuenta titular, el cupo de empresas disponibles y las garantías de aislamiento multi-tenant de la plataforma.

![Vista de Mi Cuenta y Suscripción](/img/screens/mi-cuenta.png)

## Panel Izquierdo — Datos del Titular

| Elemento visible | Identificador DOM | Información mostrada |
| :--- | :--- | :--- |
| **Plan / Licencia vigente** | `#account-view-plan` | Nivel de suscripción actual de la cuenta (ej. `TRIAL`, `ESTUDIO`, `CORPORATIVO`) y badge de estado **`Licencia Conforme`**. |
| **Nombre de la Cuenta o Estudio Contable** | `#account-view-name` | Denominación registrada al crear la cuenta. |
| **Cupo de Empresas Registradas** | `#account-view-limit`, `#account-view-quota-bar`, `#account-view-quota-text`, `#account-view-quota-pct` | Cantidad de empresas creadas respecto al límite máximo del plan y barra de progreso porcentual. |
| **ID de Cuenta / Tenant Master** | `#account-view-tenant-id` | Identificador maestro de la cuenta en el servidor. |

## Panel Derecho — Arquitectura & Seguridad

Resume los tres pilares técnicos de la plataforma:
1. **Base de Datos Física Independiente por Empresa:** Cada razón social opera en un esquema MySQL aislado sin cruce de tablas salariales.
2. **Conformidad Legal y Previsional (ARCA / AFIP LSD):** Compatibilidad con Libro de Sueldos Digital (F.931) y Ley N.º 20.744 / Ley 27.742.
3. **Control RBAC Granular por Empresa:** Administración de privilegios por empresa desde [Usuarios y Roles](/02-administracion/usuarios-y-roles).

::: tip ¿Necesitás ampliar el cupo de empresas?
Si la barra `#account-view-quota-bar` alcanza el 100%, el botón **Nueva Empresa** en [Empresas](/02-administracion/empresas) bloqueará nuevas altas hasta actualizar el plan de suscripción.
:::
