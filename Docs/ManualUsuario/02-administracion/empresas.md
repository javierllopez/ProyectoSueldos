# Empresas Registradas (`#view-companies`)

**Ruta en App:** Sub-navbar superior → **Empresas** (o menú de perfil → **Empresas**) · **Roles:** Todos visualizan sus empresas asignadas; solo `OWNER` crea nuevas razones sociales

Administra el portafolio multiempresa de la cuenta. Cada empresa registrada dispone de su propia base de datos MySQL físicamente aislada.

![Vista de Empresas Registradas](/img/screens/empresas.png)

## Métricas KPI, Barra de Búsqueda y Botón de Alta

- **Tarjetas KPI:** `Total Empresas` (`#adm-kpi-total-companies`), `Empresa en Foco` (`#adm-kpi-active-company`), `Cupo Disponible` (`#adm-kpi-quota-companies`) y `Bases Aprovisionadas` (`#adm-kpi-db-status`).
- **Buscador (`#companies-search-input`):** Filtra instantáneamente por razón social, nombre de fantasía o CUIT.
- **Filtro de estado (`#companies-status-filter`):** Permite elegir `Todas las empresas`, `Solo activas` o `Con actividad CLAE`.
- ![Botón Nueva Empresa](/img/buttons/adm-new-company.png) **Nueva Empresa** (`#btn-open-new-company-form`, visible solo para `OWNER`): Abre [Mi Empresa](/02-administracion/mi-empresa) en modo alta para completar Razón Social, CUIT, datos fiscales/bancarios y aprovisionar automáticamente la base de datos dedicada. Si la tabla aún está vacía, se ofrece **Crear Primera Empresa**.

## Tabla Principal y Acciones por Fila

| Columna | Contenido |
| :--- | :--- |
| **Empresa / Razón Social** | Razón social oficial y nombre de fantasía. |
| **CUIT** | Chip con CUIT formateado + ![Botón Copiar CUIT](/img/buttons/adm-copy-cuit.png) para copiar los dígitos al portapapeles. |
| **Actividad (CLAE)** | Código y descripción CLAE F.883 configurado. |
| **Estado & Base de Datos** | Estado activo y esquema MySQL aprovisionado. |
| **Contexto Operativo** | Indica si es la empresa actualmente seleccionada en sesión. |
| **Acciones** | Botones de conmutación, ficha y menú contextual detallados abajo. |

### Botones de Acción por Fila

| Botón | Función |
| :--- | :--- |
| ![Botón Activar Empresa](/img/buttons/adm-select-company.png) **Activar** | Selecciona esa razón social como empresa activa en toda la aplicación y recarga el contexto de datos. |
| ![Botón Ficha de Empresa](/img/buttons/adm-open-profile.png) **Ficha** | Abre [Mi Empresa](/02-administracion/mi-empresa) en modo visualización/edición para esa empresa. |
| ![Botón Más Opciones](/img/buttons/adm-more-actions.png) **Más opciones** | Despliega acciones adicionales: **Datos y Ficha Fiscal**, **Modificar Razón Social** y **Dar de Baja** (confirmación requerida en `#modal-confirm-delete`). |
