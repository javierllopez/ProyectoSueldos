# Colaboradores y Permisos RBAC

**Ruta en App:** Sub-navbar superior → **Colaboradores** (visible solo para `OWNER` y `ADMIN`) · **Roles:** `OWNER` y `ADMIN`

Gestiona a los usuarios operadores o contadores del estudio/empresa, su rol global y sus permisos específicos sobre cada empresa registrada.

![Vista de Usuarios y Roles](/img/screens/usuarios-y-roles.png)

## Métricas KPI, Filtros y Barra Superior

- **Tarjetas KPI:** `Total Colaboradores`, `Administradores`, `Operadores / Miembros` y `Cuentas Activas`.
- **Buscador:** Filtra por nombre, apellido, correo electrónico, cargo o CUIL.
- **Filtro por rol:** `Todos los roles`, `Propietarios (OWNER)`, `Administradores (ADMIN)` o `Operadores / Miembros (MEMBER)`.
- ![Botón Nuevo Colaborador](/img/buttons/adm-new-user.png) **Nuevo Colaborador**: Abre el modal [ventana de Colaborador](#modal-user-form) para dar de alta a un nuevo operador.

## Tabla Principal y Acciones por Fila

| Columna | Detalle |
|:--- |:--- |
| **Colaborador** | Nombre, apellido, email de acceso y cargo/función. |
| **Rol en Cuenta** | `OWNER`, `ADMIN` o `MEMBER` (Operador). |
| **Estado de Acceso** | Habilitado (`Activo`) o suspendido (`Inactivo`). |
| **Empresas Asignadas & Derechos** | Lista de empresas habilitadas y su nivel de permiso en cada una. |
| **Acciones** | ![Botón Editar Colaborador](/img/buttons/adm-edit-user.png) **Editar** (abre), ![Botón Suspender/Activar](/img/buttons/adm-toggle-user.png) (alterna acceso activo/inactivo) y ![Botón Eliminar Colaborador](/img/buttons/adm-delete-user.png) (elimina el acceso previa confirmación). |

---

## Modal Alta y Edición de Colaborador {#modal-user-form}

El formulario se divide en dos paneles:

### Columna Izquierda — Datos Personales y Acceso

| Campo | Obligatorio | Descripción |
| :--- | :---: | :--- |
| **Nombre** | Sí | Nombre del operador. |
| **Apellido** | Sí | Apellido del operador. |
| **Email de Acceso (Login)** | Sí | Correo con el que iniciará sesión en `/login.html`. |
| **CUIL / DNI** | No | 11 dígitos sin guiones. |
| **Teléfono** | No | Teléfono laboral de contacto. |
| **Cargo o Función** | No | Ej. *Liquidador de Sueldos*. |
| **Rol en la Cuenta** | Sí | `MEMBER` (Operador / Miembro: accede únicamente a las empresas marcadas a la derecha) o `ADMIN` (Administrador de Cuenta: control operativo total sobre todas las empresas). |
| **Contraseña Provisoria** | En alta sí (mín. 8 car.) | Obligatoria al crear el usuario; opcional al editar si no se desea cambiar la clave actual. |
| **Usuario Activo (Permite acceso al sistema)** | — | Switch visible al editar para habilitar o bloquear temporalmente el ingreso. |

### Columna Derecha — Asignación de Empresas y Derechos

- Si el rol elegido es `ADMIN`, se muestra el aviso confirmando acceso automático sobre todas las empresas.
- Si el rol es `MEMBER` lista todas las empresas de la cuenta para marcar con checkbox a cuáles puede ingresar y con qué atribución operativa (ej. operador, liquidador, solo lectura).

### Botones del Modal

- ![Botón Cancelar](/img/buttons/adm-cancel.png) **Cancelar**: Cierra el modal sin guardar cambios.
- ![Botón Guardar Colaborador](/img/buttons/adm-save-user.png) **Guardar Colaborador**: Crea o actualiza el usuario y su matriz RBAC por empresa.
