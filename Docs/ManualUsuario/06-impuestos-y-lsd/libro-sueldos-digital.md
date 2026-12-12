# Libro de Sueldos Digital (ARCA F.931)

**Ruta en App:** Barra superior → **Sueldos** → **Libro Digital (ARCA)**

Valida la consistencia legal y técnica de todos los recibos liquidados del mes frente al esquema oficial del **Libro de Sueldos Digital (ARCA)** y genera los dos archivos `.txt` posicionales requeridos para importar en el portal del organismo: **Conceptos ARCA (`.txt`)** y **Liquidación LSD Registros 01–04 (`.txt`)**.

![Vista de Libro de Sueldos Digital ARCA](/img/screens/libro-sueldos-digital.png)

## Controles Principales

| Control / Botón | Descripción |
| :--- | :--- |
| **Selector `Período Mensual a Presentar (LSD - F.931):`** | Selecciona el período fiscal mensual (año/mes) cuyas liquidaciones se consolidarán para ARCA. |
| ![Botón Auditar Consistencia ARCA](/img/buttons/lsd-validate.png) **Auditar Consistencia ARCA** | Abre [ventana de Previsualización y Auditoría ARCA](#modal-lsd-audit-confirm) para previsualizar el resumen del envío y correr la auditoría completa sobre los Registros 01, 02, 03 y 04. |
| ![Botón Ver y Exportar Errores](/img/buttons/lsd-view-errors.png) **Ver y Exportar Errores** | Habilitado tras la auditoría cuando existieron observaciones; abre [ventana de Errores e Inconsistencias LSD](#modal-lsd-audit-errors). *(En el panel de estado también puede aparecer **Ver Lista Completa y Exportar a Excel**.)* |
| ![Botón Descargar Conceptos ARCA](/img/buttons/lsd-download-concepts.png) **Descargar Conceptos ARCA (.txt)** | Exporta la tabla maestra de asociación entre tus códigos propios de concepto y los códigos oficiales de ARCA, incluyendo sus 6 subsistemas de contribución/aporte. |
| ![Botón Descargar Libro de Sueldos Digital](/img/buttons/lsd-download-payroll.png) **Descargar Libro de Sueldos Digital (.txt)** | Descarga el archivo posicional oficial (`Registro 01` Cabecera, `Registro 02` Datos Generales del Trabajador y Días Trabajados, `Registro 03` Conceptos Liquidados y `Registro 04` Atributos/Bases Imponibles 1–10 F.931) en ancho fijo `195` / `999` caracteres según especificación ARCA. |

---

## Modal Previsualización y Auditoría ARCA {#modal-lsd-audit-confirm}

Antes de auditar o descargar, muestra una vista consolidada del mes seleccionado:
- Resumen superior: Período, cantidad de liquidaciones, empleados informados, Total Bruto, alertas de liquidaciones abiertas, resumen de topes MOPRE aplicados, verificación de fecha de pago y detalle tabular de liquidaciones incluidas.
- Botones: ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Confirmar y Auditar Consistencia ARCA](/img/buttons/lsd-confirm-audit.png) **Confirmar y Auditar Consistencia ARCA**.

---

## Modal Errores e Inconsistencias LSD {#modal-lsd-audit-errors}

Lista cada error o advertencia detectada (ej. CUIL inválido, CBU/Obra Social RNOS faltante, concepto sin código ARCA asignado, descuadre de centavos o días trabajados en cero).
- **Controles:** Buscador de texto, filtro de severidad/tipo, contador de hallazgos y tabla de inconsistencias.
- **Botones:** ![Botón Exportar Excel](/img/buttons/lsd-export-excel.png) **Exportar a Excel (.xlsx)** · ![Botón Cerrar](/img/buttons/generic-close.png) **Cerrar**.
