# Panel Principal y Navegación (`#view-dashboard`)

**Ruta en App:** Barra superior → **Inicio** (`#view-dashboard`) · **Roles:** Todos los usuarios autenticados (`OWNER`, `ADMIN`, `OPERATOR` / `MEMBER`)

Es el tablero central de operaciones desde el cual alternás de empresa activa, accedés a los módulos principales y supervisás la configuración de tu cuenta.

![Vista del Panel Principal](/img/screens/panel-principal.png)

## Barra Superior Permanente (Header y Sub-Navbar)

Estos controles permanecen visibles en todas las pantallas de `app.html`:

| Control / Botón | Descripción funcional |
| :--- | :--- |
| Logo **PS ProyectoSueldos** | Regresa al inicio de la aplicación (`/app.html`). |
| ![Selector Empresa Activa](/img/buttons/active-company-btn.png) **Selector de Empresa Activa** (`#active-company-btn`) | Despliega todas las razones sociales a las que tenés acceso. Al elegir otra empresa, cambia el contexto de base de datos MySQL aislado y recarga la vista actual. |
| ![Botón Ayuda](/img/buttons/btn-open-contextual-manual.png) **Ayuda** (`#btn-open-contextual-manual`) | Abre el panel lateral del **Manual de Usuario** (`#offcanvas-user-manual`) apuntando exactamente a la interfaz o modal visible. También responde a <kbd>F1</kbd> (y <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + clic para abrir en nueva pestaña). |
| Menú de Perfil (avatar derecho) | Muestra tu nombre, rol y cuenta, con accesos rápidos a **Empresas**, **Usuarios y Permisos** (solo Admins/Owner), **Mi Cuenta**, **Manual de Usuario**, **Errores Frecuentes** y **Cerrar Sesión**. |
| Sub-navbar de módulos (`Inicio`, `Personal`, `Sueldos`, `Empresas`, `Colaboradores`) | Navega entre las vistas principales. El ítem `Colaboradores` solo se muestra a roles `OWNER` / `ADMIN`. |

## Métricas KPI y Centros Operativos del Tablero

1. **Tarjetas de Métricas:**
   - **Empresas Registradas (`#stat-companies-count`):** Total de razones sociales disponibles en tu cuenta.
   - **Colaboradores en Cuenta (`#stat-users-count`):** Total de operadores y administradores dados de alta.
   - **Estado Normativo:** Indicador de compatibilidad **ARCA LSD • F.931 OK**.
   - **Píldora Empresa Activa (`#stat-active-company`):** Confirma la razón social cuyo esquema MySQL está en foco.
2. **Centros Operativos Primarios:**
   - ![Botón Liquidación de Sueldos](/img/buttons/dash-go-payroll.png) **Ingresar a Liquidación de Sueldos** → abre el módulo de [Períodos y Liquidaciones](/05-liquidacion/periodos-y-liquidaciones).
   - ![Botón Personal y Nómina](/img/buttons/dash-go-personnel.png) **Gestionar Personal y Nómina** → abre [Colaboradores y Legajos](/03-personal/colaboradores).
3. **Gobernanza y Configuración de Cuenta (Accesos Directos):**
   - **Empresas Registradas** → [`#view-companies`](/02-administracion/empresas)
   - **Operadores y Roles RBAC** (solo Admin/Owner) → [`#view-users`](/02-administracion/usuarios-y-roles)
   - **Perfil de Empresa Activa** → [`#view-company-profile`](/02-administracion/mi-empresa)
   - **Mi Cuenta y Suscripción** → [`#view-account`](/01-primeros-pasos/mi-cuenta) (muestra nombre del plan en `#stat-plan-name`).

## Consola Lateral Derecha y Centro de Ayuda

| Botón lateral | Acción |
| :--- | :--- |
| ![Botón Configurar Datos de Empresa](/img/buttons/dash-side-company.png) **Configurar Datos de Empresa** | Abre la ficha fiscal, de domicilio y bancaria en [Mi Empresa](/02-administracion/mi-empresa). |
| ![Botón Administrar Colaboradores](/img/buttons/dash-side-users.png) **Administrar Colaboradores** *(solo Admin/Owner)* | Abre la gestión de operadores y permisos RBAC en [Usuarios y Roles](/02-administracion/usuarios-y-roles). |
| ![Botón Abrir Manual de Usuario](/img/buttons/dash-side-manual.png) **Abrir Manual de Usuario** | Abre la portada del Manual en el panel lateral contextual. |
| ![Botón Guía de Liquidación y Cierre](/img/buttons/dash-side-settlement-guide.png) **Guía de Liquidación y Cierre** | Abre directamente la guía operativa de [Períodos y Liquidaciones](/05-liquidacion/periodos-y-liquidaciones). |
| ![Botón Errores Frecuentes](/img/buttons/dash-side-errors.png) **Errores Frecuentes** | Abre la guía de [Validaciones y Solución de Problemas](/08-referencia/validaciones-y-solucion-problemas). |

## Controles del Panel Lateral de Ayuda (`#offcanvas-user-manual`) {#offcanvas-user-manual}

El panel lateral es **no bloqueante** (*docked* sin backdrop oscuro) para que puedas operar el sistema mientras consultás las instrucciones:

- **Badge de contexto actual (`#manual-context-badge`):** Muestra en tiempo real el nombre de la interfaz, pestaña o modal que el motor contextual detectó.
- **Interruptor `Seguir` (`#toggle-manual-follow-nav`):** Activo por defecto; actualiza automáticamente el capítulo del manual cuando cambiás de vista, subpestaña o modal. Desactivalo si querés leer otro capítulo fijo mientras operás.
- ![Botón Sincronizar](/img/buttons/btn-manual-sync-context.png) **Sincronizar** (`#btn-manual-sync-context`): Fuerza la navegación del panel hacia la guía exacta de la pantalla o modal abierto en ese instante.
- ![Botón Portada](/img/buttons/btn-manual-nav-home.png) (`#btn-manual-nav-home`): Vuelve a la portada del manual.
- ![Botón Lifebuoy](/img/buttons/btn-manual-nav-errors.png) (`#btn-manual-nav-errors`): Abre [Validaciones y Solución de Problemas](/08-referencia/validaciones-y-solucion-problemas).
- ![Botón Nueva Pestaña](/img/buttons/btn-manual-open-new-tab.png) **Nueva pestaña** (`#btn-manual-open-new-tab`): Abre la página actual del manual en una pestaña independiente del navegador.
