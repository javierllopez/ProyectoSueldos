# Impuesto a las Ganancias — Importación SiRADIG F.572 Web (`#it-pane-siradig`)

**Ruta en App:** Barra superior → **Sueldos** → **Impuesto a las Ganancias** → **SiRADIG (F. 572)**

Importa los archivos **XML** descargados por los trabajadores desde el servicio **ARCA SiRADIG Trabajador** (en lotes ZIP o XML individuales), procesa deducciones generales, percepciones RG 4815, pluriempleo, pagos a cuenta y cargas de familia, manteniendo un historial auditable de presentaciones.

![Vista de Ganancias SiRADIG F.572](/img/screens/ganancias-siradig.png)

## Carga de Archivos y Controles

| Control / Botón | ID | Descripción |
| :--- | :--- | :--- |
| **Período Fiscal** (cabecera) | `#it-global-year-select` | Ejercicio fiscal al que corresponde el F.572 Web. |
| **Selector de Archivo XML/ZIP** | `#siradig-file-input` | Permite adjuntar el archivo descargado desde SiRADIG Web. |
| ![Botón Procesar F. 572 Web](/img/buttons/it-siradig-process.png) **Procesar F. 572 Web** | `#btn-siradig-process` | Valida el XML contra el CUIL del colaborador, detecta novedades nuevas vs. rectificativas y persiste las deducciones del ejercicio. |

## Historial de Presentaciones Procesadas

Tabla inferior con columnas: `Archivo`, `Período Fiscal`, `Fecha Presentación`, `Colaboradores` y `Estado`.

---

## Modal Familiares Detectados en SiRADIG No Registrados en Personal (`#modal-siradig-unregistered-relatives`) {#modal-siradig-unregistered-relatives}

Cuando un F.572 Web informa cargas de familia (cónyuge o hijos) que aún **no existen** en la pestaña [Grupo Familiar](/03-personal/colaboradores#tab-pane-emp-family) del legajo del trabajador, el sistema detiene la importación para mostrarte la tabla comparativa (`Colaborador`, `Familiar Declarado`, `DNI / Doc`, `Vínculo / Tipo`, `% Deducción`, `Período`) y ofrecer tres caminos explícitos:

- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar Importación**: Aborta el procesamiento del XML sin realizar cambios.
- ![Botón Computar solo en Ganancias](/img/buttons/it-siradig-only-tax.png) **No, computar solo en Ganancias** (`#btn-siradig-relatives-only-tax`): Importa las cargas únicamente para la liquidación de Ganancias sin modificar el padrón de Personal.
- ![Botón Incorporar a Personal](/img/buttons/it-siradig-add-relatives.png) **Sí, incorporar a Familiares de Personal** (`#btn-siradig-relatives-add-all`): Da de alta automáticamente los familiares en Personal e importa el SiRADIG completo.
