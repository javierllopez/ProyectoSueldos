# Tipos de Liquidación

**Ruta en App:** Barra superior → **Sueldos** → **Tipos de Liquidación**

Define las distintas naturalezas de liquidación que pueden crearse dentro de un período fiscal (por ejemplo: Mensual Normal `SU`, SAC `SA`, Adelanto Vacaciones `VA`, Liquidación Final `FI`, Retroactivo Paritario `RE` o Primera/Segunda Quincena), controlando prefijos de conceptos, días base por defecto, exportación a ARCA LSD y baja automática del colaborador al cerrar.

![Vista de Tipos de Liquidación](/img/screens/tipos-de-liquidacion.png)

## Barra Superior, Tabla y Acciones

- **Buscador:** Filtra por nombre, código interno o prefijo.
- ![Botón Nuevo Tipo de Liquidación](/img/buttons/settlement-type-new.png) **Nuevo Tipo de Liquidación**: Abre [ventana de Tipo de Liquidación](#modal-settlement-type-form).
- **Columnas de grilla:** `Denominación y Código`, `Prefijo`, `LSD ARCA`, `Días`, `Aportes`, `Retro.`, `Baja`, `Uso` (liquidaciones emitidas), `Estado` y `Acciones` (![Botón Editar](/img/buttons/generic-edit-icon.png) **Editar** y ![Botón Eliminar](/img/buttons/generic-delete-icon.png) **Eliminar**, deshabilitado si es un tipo de sistema en uso). Paginación `10 /...`.

---

## Modal Alta / Edición de Tipo de Liquidación {#modal-settlement-type-form}

| Campo / Switch | Comportamiento en Liquidación y Cierre |
| :--- | :--- |
| **Denominación** / **Prefijo de Conceptos** / **Código Interno** / **Descripción** | Identifican el tipo y agrupan automáticamente los conceptos asociados por prefijo. |
| **Incluye en Libro de Sueldos Digital (ARCA)** | Si está activo, las liquidaciones de este tipo se consolidan al generar el Archivo LSD F.931 del mes. |
| **Tipo ARCA (Reg. 01)** | Código oficial ARCA para el Registro 01 (`M`, `Q`, `S`, `F`, etc.). |
| **Días Base por Defecto** | Cantidad estándar de días asignada al crear recibos de este tipo (ej. `30` mensual, `15` quincenal). |
| **Calcula Contribuciones Patronales y Ganancias** | Activa el cálculo de Sección 2 patronal y retención/acumulación en Ganancias 4ta Categoría. |
| **Genera baja del legajo al cerrar** | Marca liquidaciones de tipo Final/Egreso para dar de baja al legajo en Personal al confirmar el cierre del período. |
| **Activo** | Habilita su selección en *Nueva Liquidación*. |
| **Puede usarse para liquidar Retroactivos Paritarios** | Habilita el tipo como destino elegible en [Asistente Retroactivo Paritario](/05-liquidacion/periodos-y-liquidaciones#modal-retroactive-settlement), con la opción adicional **Crear automáticamente conceptos específicos de retroactivo y deducciones de ley para este prefijo si faltan**. |

- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Tipo de Liquidación](/img/buttons/settlement-type-save.png) **Guardar Tipo de Liquidación**.
