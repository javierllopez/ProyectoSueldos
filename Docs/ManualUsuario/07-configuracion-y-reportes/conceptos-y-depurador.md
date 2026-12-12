# Conceptos de Nómina y Depurador

**Ruta en App:** Barra superior → **Sueldos** → **Conceptos y Fórmulas** → **Conceptos**

Administra el diccionario completo de haberes remunerativos, no remunerativos, deducciones, contribuciones patronales y conceptos auxiliares (cálculos intermedios ocultos en recibo), su homologación ARCA (LSD Registros 03 y 04), tipificación frente a Impuesto a las Ganancias 4ta Categoría y el **Depurador Contextual de Fórmulas en Vivo**.

![Vista de Conceptos de Nómina](/img/screens/conceptos-y-depurador.png)

## Barra de Filtros, Acciones y Grilla Principal

| Control / Botón | Función |
| :--- | :--- |
| **Buscador** | Filtra por código interno, denominación o código ARCA. |
| **Tipo** | Remunerativo, No Remunerativo, Deducción, Contribución Patronal, Auxiliar. |
| **Liquidación** | Filtra por tipo de liquidación (`SU`, `SA`, `VA`, `FI`, etc.). |
| **Persistencia** | Todos, Persistentes o No Persistentes. |
| **Ganancias 4ta** | Filtra por tratamiento impositivo en 4ta Categoría (criterio frente a Ganancias). |
| ![Botón Asignar](/img/buttons/concept-mass-assign.png) **Asignar** | Abre [ventana de Asignación Masiva de Concepto](#modal-mass-assign-concept) para asignar un concepto individual a un grupo o sector completo. |
| ![Botón Nuevo](/img/buttons/concept-new.png) **Nuevo** | Abre [Editor de Concepto y Depurador](#modal-concept-form) para crear un nuevo concepto. |

### Columnas de Tabla y Acciones por Fila

Columnas: `Código`, `Denominación`, `Tipo`, `Alcance`, `Liquidación`, `Persistencia`, `Cálculo`, `Estado` y `Acciones`. Paginación `5 / 8 / 12 / 20`. *(Podés seguir filtrando por tratamiento impositivo desde el selector superior **Ganancias 4ta**).*

- **Acciones por fila:** ![Botón Editar Concepto](/img/buttons/generic-edit-icon.png) **Editar / Modificar fórmula** y ![Botón Eliminar Concepto](/img/buttons/generic-delete-icon.png) **Eliminar concepto**.

---

## Modal Editor de Concepto, Fórmulas, ARCA LSD y Depurador {#modal-concept-form}

En la cabecera ofrece acceso directo al manual ![Botón Ayuda Conceptos](/img/buttons/modal-help-purple.png).

### Bloque 1 — Identificación, Cálculo y Taxonomía Legal

| Campo | Descripción e Impacto |
| :--- | :--- |
| **Tipo de Liquidación** | Vincula el concepto a un tipo (`SU` Mensual, `SA` SAC, `VA` Vacaciones, `FI` Final, etc.), generando su prefijo. |
| **N° Concepto** / **Código Final** | Numeración interna y código completo resultante que define el **orden secuencial de evaluación** al liquidar. |
| **Denominación** | Leyenda exacta impresa en el recibo oficial de haberes. |
| **Tipo de Haber** | **Remunerativo**, **No Remunerativo**, **Deducción / Retención**, **Contribución Patronal** o **Auxiliar** (cálculo intermedio oculto en el recibo A4). |
| **Alcance** | `General` (se evalúa automáticamente para toda la nómina aplicable) vs. `Individual` (requiere asignación en legajo o novedad). |
| **Modalidad de Cálculo** | `Fórmula / Expresión`, `Porcentaje`, `Importe Fijo`, `Valor Fijo Global`, `Matriz / Tabla` o `Valor Informado en Novedad`. |
| **Dato de Novedad** | Tipo de control que se renderizará al cargar novedades: Importe (`$`), Cantidad numérica, Porcentaje (`%`) u Horas (`HH:MM`). |
| **Origen de Cantidad / Unidades (Recibo y Auditoría)** y **Expresión** | Define qué valor figura en la columna *Unidades / Cant.* del recibo oficial A4 (unidades cargadas, porcentaje o resultado de fórmula auxiliar). |
| **Código ARCA (Libro de Sueldos Digital)** | Código oficial ARCA (`110000`, `120000`, `810000`, etc.) exigido para exportar el Registro 03 de LSD. |
| **Persistencia** / **Valor Base ($)** / **Embargo Judicial** | Define si la novedad se repite mes a mes, valor base opcional y si participa en lógica judicial de embargos. |
| **Tratamiento Ganancias 4ta Cat. (RG 4003 / Ley 27.743)** | Tipifica el concepto impositivamente: Gravado Habitual, Gravado No Habitual (prorrateo 20% Art. 24 LIG / RG 4003), SAC (prorrateo 1/12), Exento / No Alcanzado, Horas Extras Gravadas o Exentas, Deducción Obligatoria, Retención / Devolución Ganancias, o Indemnización Exenta Art. 245. |

### Bloque 2 — Diseñador de Fórmulas, Matriz y Subsistemas ARCA

- **Insertadores rápidos (`1.` a `5.`):** `1. Concepto o Variable`, `2. Métrica Histórica` (ej. `MEJOR_6M`), `3. Matriz de Liquidación`, `4. Valor Fijo Global` y `5. Escala Salarial (CCT)`. Cada combo incluye su botón `+` para insertar el token `[...]` directamente en el editor de fórmula. Si necesitás una matriz nueva al vuelo, usá ![Botón Crear Nueva Matriz](/img/buttons/concept-quick-matrix.png) **Crear Nueva Matriz**.
- **Paleta de operadores y funciones (`+`, `-`, `*`, `/`, `(`, `)`, `SI(...)`, `TOPE_MAX(...)`, `TOPE_MIN(...)`, `LIMITAR(...)`, `REDONDEAR(...)`, `MIN(...)`, `MAX(...)`, `DIF_DIAS(...)`, `DIF_MESES(...)`, `DIF_ANIOS(...)`, `DIF_FECHA(...)`):** Ver sintaxis y ejemplos en [Funciones y Fórmulas](/08-referencia/funciones-y-formulas).
- **Matriz asignada:** Selector y campo de matriz cuando la modalidad de cálculo es Matriz.
- **Subsistemas ARCA (R1 a R10):** Casillas **R1** a **R10** que determinan en qué subsistemas previsionales/patronales aporta o contribuye el concepto (SIPA Aportes/Contribuciones, INSSJyP, FNE, AAFF, Obra Social, Regímenes Diferenciales/Especiales, LRT, Detracción). El botón ![Botón Restablecer ARCA](/img/buttons/concept-reset-arca.png) **Restablecer sugeridos ARCA** restaura la combinación normativa recomendada para el código ARCA elegido.

### Bloque 3 — Depurador Contextual de Fórmulas en Vivo

1. Hacé clic en ![Botón Abrir Depurador](/img/buttons/concept-debugger-toggle.png) **Abrir Depurador** para desplegar el panel de pruebas sin salir del editor ni guardar cambios todavía.
2. Elegí un **Colaborador Real `*`**, una **Liquidación / Período** y opcionalmente ingresá **Unidades prueba** e **Importe prueba**.
3. Hacé clic en ![Botón Ejecutar Depurador](/img/buttons/concept-debugger-run.png): el motor evalúa en memoria los conceptos previos según el orden de cálculo configurado (resolviendo `[TOTAL_REMUNERATIVO]`, `[1000]`, `[MEJOR_6M_...]`, etc.) y exhibe la tabla de tokens resueltos (`Token`, `Categoría`, `Valor`, `Detalle / Fuente Histórica`), los pasos evaluados de funciones, la expresión matemática sustituida y el **Resultado Final**.

### Pie del Modal

- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Guardar Concepto](/img/buttons/concept-save.png) **Guardar Concepto**.

---

## Modal Asignación Masiva de Concepto {#modal-mass-assign-concept}

Asigna un concepto individual con su **Importe Fijo ($)**, **Unidades / Cantidad**, vigencia filtrando destinatarios por **Sector** o **Nómina / Grupo**.
Confirmá con ![Botón Asignar Concepto Masivamente](/img/buttons/concept-save-mass-assign.png) **Asignar Concepto Masivamente** o cerrá con ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar**.
