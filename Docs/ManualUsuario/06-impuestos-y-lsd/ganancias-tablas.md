# Impuesto a las Ganancias — Tablas Art. 30, Art. 94 y Topes (`#it-pane-tables`)

**Ruta en App:** Barra superior → **Sueldos** → **Impuesto a las Ganancias** → **Tablas Impositivas**

Administra los parámetros normativos del ejercicio fiscal seleccionado en tres pestañas (*pills*): **Deducciones Personales (Art. 30)**, **Escala Progresiva (Art. 94)** y **Topes de Deducciones Generales**, e incluye un proyector/actualizador masivo por **Índice de Precios al Consumidor (IPC)**.

![Vista de Tablas Impositivas Ganancias](/img/screens/ganancias-tablas.png)

## Barra Superior y Botón de Actualización

- **Período Fiscal** (`#it-global-year-select`): Ejercicio consultado.
- ![Botón Proyectar / Ajustar por IPC](/img/buttons/it-open-adjust-ipc.png) **Proyectar / Ajustar por IPC** (`#btn-it-open-adjust-ipc-modal`): Abre [`#modal-income-tax-adjust-ipc`](#modal-income-tax-adjust-ipc) para clonar y actualizar tablas desde un año o tramo previo aplicando variación IPC semestral/anual.

---

## Sub-pestaña 1 — Deducciones Personales Art. 30 (`#pill-tax-art30`) {#pill-tax-art30}

Muestra mes a mes los montos acumulados oficiales de: `Mes Acumulado`, `Ganancia No Imp. (MNI)`, `Deducción Especial`, `Cónyuge`, `Hijo` e `Hijo Incapacitado`.

## Sub-pestaña 2 — Escala Progresiva Art. 94 (`#pill-tax-art94`) {#pill-tax-art94}

- Filtro **Mes Acumulado:** (`#it-tables-art94-month-select`) para inspeccionar los tramos acumulados de cada mes del año.
- Columnas: `Escalón`, `Desde ($)`, `Hasta ($)`, `Fijo ($)`, `Alícuota (%)` y `Fórmula / Tramo`.

## Sub-pestaña 3 — Topes de Deducciones Generales (`#pill-tax-limits`) {#pill-tax-limits}

Detalle de los topes máximos deducibles por rubro F.572 Web (seguros de vida/retiro, medicina prepaga 5% GNSI, gastos médicos 5% / 40%, servicio doméstico hasta MNI, intereses hipotecarios, alquileres 10%/40%, gastos educativos 40% MNI, donaciones 5% GNSI, indumentaria/equipamiento). Columnas: `Concepto Deducible`, `Código`, `Tipo de Tope`, `Límite Aplicable` y `Fundamento / Detalle`.

---

## Modal Proyección / Ajuste por IPC (`#modal-income-tax-adjust-ipc`) {#modal-income-tax-adjust-ipc}

- **Campos:** `Año Base (Origen)` (`#it-ipc-source-year`), `Año Destino` (`#it-ipc-target-year`) y `% Variación IPC a Aplicar` (`#it-ipc-percentage`).
- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Proyectar y Actualizar Tablas](/img/buttons/it-submit-adjust-ipc.png) **Proyectar y Actualizar Tablas** (`#btn-submit-adjust-ipc`).

::: warning Verificación Normativa Obligatoria
Los tramos Art. 94 y deducciones Art. 30 se actualizan semestralmente por IPC conforme Ley 27.743 y publicaciones oficiales de ARCA. Verificá siempre que los valores cargados coincidan con las tablas oficiales vigentes publicadas por el organismo fiscal antes de liquidar.
:::
