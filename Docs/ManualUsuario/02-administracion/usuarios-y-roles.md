# Colaboradores y Permisos RBAC (`#view-users`)

**Ruta en App:** Sub-navbar superior → **Colaboradores** (visible solo para `OWNER` y `ADMIN`) · **Roles:** `OWNER` y `ADMIN`

Gestiona a los usuarios operadores o contadores del estudio/empresa, su rol global y sus permisos específicos sobre cada empresa registrada.

![Vista de Usuarios y Roles](/img/screens/usuarios-y-roles.png)

## Métricas KPI, Filtros y Barra Superior

- **Tarjetas KPI:** `Total Colaboradores` (`#adm-kpi-total-users`), `Administradores` (`#adm-kpi-admin-users`), `Operadores / Miembros` (`#adm-kpi-operator-users`) y `Cuentas Activas` (`#adm-kpi-active-users`).
- **Buscador (`#users-search-input`):** Filtra por nombre, apellido, correo electrónico, cargo o CUIL.
- **Filtro por rol (`#users-role-filter`):** `Todos los roles`, `Propietarios (OWNER)`, `Administradores (ADMIN)` o `Operadores / Miembros (MEMBER)`.
- ![Botón Nuevo Colaborador](/img/buttons/adm-new-user.png) **Nuevo Colaborador** (`#btn-open-new-user-modal`): Abre el modal [`#modal-user-form`](#modal-user-form) para dar de alta a un nuevo operador.

## Tabla Principal y Acciones por Fila

| Columna | Detalle |
| :--- | :--- |
| **Colaborador** | Nombre, apellido, email de acceso y cargo/función. |
| **Rol en Cuenta** | `OWNER`, `ADMIN` o `MEMBER` (Operador). |
| **Estado de Acceso** | Habilitado (`Activo`) o suspendido (`Inactivo`). |
| **Empresas Asignadas & Derechos** | Lista de empresas habilitadas y su nivel de permiso en cada una. |
| **Acciones** | ![Botón Editar Colaborador](/img/buttons/adm-edit-user.png) **Editar** (abre `#modal-user-form`), ![Botón Suspender/Activar](/img/buttons/adm-toggle-user.png) (alterna acceso activo/inactivo) y ![Botón Eliminar Colaborador](/img/buttons/adm-delete-user.png) (elimina el acceso previa confirmación). |

---

## Modal Alta y Edición de Colaborador (`#modal-user-form`) {#modal-user-form}

El formulario se divide en dos paneles:

### Columna Izquierda — Datos Personales y Acceso

| Campo | ID | Obligatorio | Descripción |
| :--- | :--- | :---: | :--- |
| **Nombre** | `#user-input-firstname` | Sí | Nombre del operador. |
| **Apellido** | `#user-input-lastname` | Sí | Apellido del operador. |
| **Email de Acceso (Login)** | `#user-input-email` | Sí | Correo con el que iniciará sesión en `/login.html`. |
| **CUIL / DNI** | `#user-input-cuil` | No | 11 dígitos sin guiones (`#user-cuil-feedback`). |
| **Teléfono** | `#user-input-phone` | No | Teléfono laboral de contacto. |
| **Cargo o Función** | `#user-input-position` | No | Ej. *Liquidador de Sueldos*. |
| **Rol en la Cuenta** | `#user-input-role` | Sí | `MEMBER` (Operador / Miembro: accede únicamente a las empresas marcadas a la derecha) o `ADMIN` (Administrador de Cuenta: control operativo total sobre todas las empresas). |
| **Contraseña Provisoria** | `#user-input-password` | En alta sí (mín. 8 car.) | Obligatoria al crear el usuario; opcional al editar si no se desea cambiar la clave actual. |
| **Usuario Activo (Permite acceso al sistema)** | `#user-input-is-active` | — | Switch visible al editar para habilitar o bloquear temporalmente el ingreso. |

### Columna Derecha — Asignación de Empresas y Derechos

- Si el rol elegido es `ADMIN`, se muestra el aviso `#user-admin-role-notice` confirmando acceso automático sobre todas las empresas.
- Si el rol es `MEMBER`, `#user-companies-matrix-list` lista todas las empresas de la cuenta para marcar con checkbox a cuáles puede ingresar y con qué atribución operativa (ej. operador, liquidador, solo lectura).

### Botones del Modal

- ![Botón Cancelar](/img/buttons/adm-cancel.png) **Cancelar**: Cierra el modal sin guardar cambios.
- ![Botón Guardar Colaborador](/img/buttons/adm-save-user.png) **Guardar Colaborador** (`#btn-save-user`): Crea o actualiza el usuario y su matriz RBAC por empresa.
