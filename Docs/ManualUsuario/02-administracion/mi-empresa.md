# Ficha de Mi Empresa (`#view-company-profile`)

**Ruta en App:** [Empresas](/02-administracion/empresas) → botón **Ficha** (o Dashboard → **Perfil de Empresa Activa**) · **Roles:** `OWNER` edita; otros roles visualizan en modo solo lectura (`#profile-readonly-notice`)

Configura todos los datos fiscales, de domicilio y parámetros laborales/bancarios de la empresa activa que alimentan los recibos de haberes, el Libro de Sueldos Digital (ARCA) y las transferencias bancarias TXT.

![Vista de Ficha de Mi Empresa](/img/screens/mi-empresa.png)

## Controles de Cabecera y Navegación de Ficha

| Control / Botón | Función |
| :--- | :--- |
| ![Botón Volver a Empresas](/img/buttons/adm-back-companies.png) **Volver a Empresas** | Regresa al listado multiempresa (`#view-companies`). |
| Pestañas superiores (`1. Identificación y Fiscal`, `2. Domicilio y Contacto`, `3. Laboral y Bancario`) | Conmutan entre los tres bloques de la ficha sin perder los datos completados en las otras pestañas. |
| ![Botón Anterior](/img/buttons/adm-tab-prev.png) **Anterior** (`#btn-company-tab-prev`) / ![Botón Siguiente](/img/buttons/adm-tab-next.png) **Siguiente** (`#btn-company-tab-next`) | Avanzan o retroceden secuencialmente por las pestañas del formulario en el pie de la tarjeta. |
| ![Botón Guardar Datos de la Empresa](/img/buttons/adm-save-profile.png) **Guardar Datos de la Empresa** (`#btn-save-profile`) | Valida campos obligatorios y persiste toda la ficha mediante `PUT /api/v1/companies/profile` (o `POST /api/v1/companies` cuando se está dando de alta una nueva empresa). |

---

## Pestaña 1 — Identificación y Fiscal (`#tab-company-fiscal`) {#tab-company-fiscal}

| Campo | ID | Obligatorio | Detalle y Validación |
| :--- | :--- | :---: | :--- |
| **Razón Social** | `#profile-legal-name` | Sí | Nombre legal completo impreso en la cabecera de recibos A4 y actas. |
| **Nombre de Fantasía** | `#profile-trade-name` | No | Nombre comercial abreviado visible en selectores de empresa. |
| **CUIT (AFIP/ARCA)** | `#profile-cuit` | Sí | 11 dígitos numéricos sin guiones. El sistema valida el dígito verificador módulo 11 en `#profile-cuit-status` / `#profile-cuit-feedback`. |
| **Condición frente al IVA** | `#profile-tax-condition` | Sí | Opciones: `IVA Responsable Inscripto`, `Monotributo`, `IVA Exento`. |
| **N° de Inscripción en Ingresos Brutos (IIBB)** | `#profile-gross-income` | No | Número local o de Convenio Multilateral. |
| **Actividad Económica Principal (Código CLAE - AFIP / ARCA)** | `#profile-activity-input` | No | Autocompletado sobre nomenclador CLAE F.883 buscando por código (ej. `620100`) o palabra clave. Al seleccionar se muestra la ficha `#profile-activity-badge`. Usá ![Botón Limpiar CLAE](/img/buttons/adm-clear-clae.png) (`#btn-clear-clae`) para limpiar la selección actual. |

---

## Pestaña 2 — Domicilio y Contacto (`#tab-company-address`) {#tab-company-address}

| Campo | ID | Descripción |
| :--- | :--- | :--- |
| **Dirección (Calle, N° y Piso/Depto)** | `#profile-address` | Domicilio legal del empleador impreso en el encabezado de cada recibo oficial de sueldo (Art. 140 LCT). |
| **Ciudad / Localidad** | `#profile-city` | Localidad del establecimiento. |
| **Código Postal** | `#profile-postal-code` | Código postal para documentación legal y planillas bancarias. |
| **Provincia** | `#profile-province` | Desplegable con las 24 jurisdicciones de la República Argentina. |
| **Teléfono de Contacto** | `#profile-phone` | Teléfono administrativo o de RR. HH. |
| **Email de RRHH / Contacto** | `#profile-email` | Casilla institucional para comunicaciones de nómina. |

---

## Pestaña 3 — Laboral y Bancario (`#tab-company-payroll`) {#tab-company-payroll}

| Campo | ID | Descripción e Impacto Operativo |
| :--- | :--- | :--- |
| **Fecha de Inicio de Actividades** | `#profile-activity-start` | Fecha histórica de inicio empleador (dato informativo/legal). |
| **Aseguradora de Riesgos del Trabajo (ART)** | `#profile-art-name` | Selector con sugerencias (`Prevención ART`, `Provincia ART`, `La Segunda ART`, `Galeno ART`, `Asociart ART`, `Experta ART`, `Swiss Medical ART`, `Federación Patronal ART`, `Berkley ART` o texto libre). |
| **Banco para Pago de Haberes** | `#profile-bank-name` | Entidad pagadora de haberes (`Banco de la Nación Argentina`, `Banco Santander`, `Banco Galicia`, `Banco BBVA`, etc.). Define qué colaboradores pertenecen al mismo banco o van por cámara compensadora/Interbanking al emitir [Acreditación Bancaria](/05-liquidacion/recibos-y-acreditacion-bancaria#modal-bank-accreditation). |
| **CBU de la Cuenta Sueldos (22 dígitos)** | `#profile-bank-cbu` | Clave Bancaria Uniforme de origen (exactamente 22 dígitos con validación BCRA) empleada en archivos TXT bancarios (BNA, Santander, Galicia, BBVA, Macro, Provincia, Interbanking). |

## Reglas de Permisos y Errores Frecuentes

- **Campos bloqueados (`Modo de solo lectura`):** Únicamente el rol `OWNER` puede modificar estos campos o crear nuevas empresas. Los roles `ADMIN` y `OPERATOR` pueden consultar la configuración sin alterarla.
- **CBU inválido o CUIT erróneo:** Si el dígito verificador del CUIT o la longitud de 22 dígitos del CBU fallan, el formulario muestra alerta en `#profile-alert` y no envía la actualización al servidor.
