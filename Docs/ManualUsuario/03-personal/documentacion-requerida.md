# Documentación Requerida por Puesto {#pane-personnel-doc-types}

**Ruta en App:** Barra superior → **Personal** → **Documentación** → **Tipos de Documentación** · **Roles:** `OWNER`, `ADMIN` y `OPERATOR` habilitados sobre la empresa

Administra el catálogo maestro de documentación exigible a los colaboradores (licencias de conducir, matrículas profesionales, certificados de antecedentes, aptos médicos preocupacionales o periódicos, cursos habilitantes y cualquier respaldo laboral obligatorio u opcional).

Desde esta misma tabla se definen las reglas de obligatoriedad, alcance global, registro de fechas y necesidad de copia digital escaneada, que luego se aplican automáticamente en los **Puestos de Trabajo**, en la **Ficha de Personal / Legajo**, en el **Informe de Vencimientos** y en el **Portal del Personal**.

![Vista de Tipos de Documentación Requerida](/img/screens/documentacion-requerida.png)

## Barra Superior y Tabla Principal

| Control / Botón | Función |
| :--- | :--- |
| **Buscador** | Filtra en tiempo real por código, denominación o descripción. |
| **Filtro por alcance** | Permite mostrar `Todos`, `Globales (todos los puestos)`, `Obligatorios` o `Con vencimiento`. |
| ![Botón Nuevo Tipo](/img/buttons/pers-new-doc-type.png) **Nuevo Tipo** | Abre la [ventana de alta o edición de tipo de documentación](#modal-doc-type-form). |

- **Columnas de la tabla:**
  - `Código`: Identificador corto en mayúsculas (opcional).
  - `Denominación`: Nombre visible y descripción breve del documento.
  - `Reglas`: Etiquetas compactas con obligatoriedad (`Oblig.` / `Opc.`), alcance (`Global`), registro de `Emisión`, control de `Vto.`, necesidad de `Escaneo` y resguardo `Salud (25.326)` cuando corresponde.
  - `Puestos`: Cantidad de puestos que lo exigen (`Todos` si aplica de forma global).
  - `Registros`: Cantidad de legajos que ya tienen este documento cargado.
  - `Acciones`: Editar tipo o dar de baja (bloqueado si posee registros históricos en legajos).

---

## Ventana Alta / Edición de Tipo de Documentación {#modal-doc-type-form}

| Campo | Descripción y Efecto |
| :--- | :--- |
| **Código Interno (Opcional)** | Abreviatura única en mayúsculas (por ejemplo, `LIC_COND`, `MAT_MED`). |
| **Denominación `*`** | Nombre del documento que verán RR.HH. y el colaborador en el Portal. |
| **Descripción** | Indicaciones de validez, autoridad emisora o requisitos de presentación. |
| **Es obligatoria** | Si está activa, la falta de carga en un colaborador activo dispara alertas en el padrón, en el Informe y en el Portal del Personal. |
| **Aplica a todos los puestos** | Precarga automáticamente este requisito al crear nuevos puestos de trabajo. Al activarlo también aparece la opción **Aplicar también a puestos existentes** para vincularlo de inmediato a los cargos ya cargados. |
| **Registra fecha de emisión** | Exige completar la fecha de emisión al cargar o renovar el documento. |
| **Tiene vencimiento** | Habilita el semáforo automático de control (`Vigente`, `Por vencer` dentro de 30 días y `Vencida`). |
| **Necesita guardar versión escaneada** | Obliga a adjuntar una copia digital (PDF, PNG, JPG o WebP de hasta 10 MB, validada por contenido real y protegida fuera de carpetas públicas). |
| **Dato sensible de salud (Ley 25.326)** | Marca el documento con resguardo reforzado: excluye por completo su visualización, listado, informe y descarga para el rol **Lector** (solo accesible para **Propietario**, **Administrador** y **Operador**), omite detalles clínicos en avisos y correos, y **siempre lo excluye del Certificado Art. 80 LCT**. |

- **Botones del modal:** ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Tipo](/img/buttons/pers-save-doc-type.png) **Guardar Tipo**.

---

## Carga y Renovación en el Legajo {#modal-employee-doc-form}

Dentro de la pestaña **1. Datos Personales** de la [Ficha de Personal / Legajo](/03-personal/colaboradores#tab-pane-emp-personal) se muestra el bloque **Documentación Requerida por Puesto** con el estado actual de cada requisito.

Al presionar **Cargar** o **Renovar / Editar** se abre esta ventana para:

- Registrar **Fecha de emisión**, **Fecha de vencimiento**, **Número / Matrícula / Referencia** y **Observaciones**.
- Adjuntar o reemplazar la **copia digital escaneada** (PDF, PNG, JPG o WebP hasta 10 MB). Si dejás el selector vacío al renovar, se conserva el archivo anterior.
- Cada **alta**, **renovación**, **baja** o **incorporación validada desde el Portal** genera automáticamente un asiento inmutable en la pestaña **Historial Laboral y Carrera** del colaborador.

> **Seguridad y trazabilidad:** Los archivos digitales se guardan fuera del directorio público con verificación de firma real (magic bytes) y huella criptográfica SHA-256. La descarga se realiza únicamente mediante sesión autenticada.
