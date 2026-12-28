# Impuesto a las Ganancias — Tablas Art. 30, Art. 94 y Topes

**Ruta en App:** Barra superior → **Sueldos** → **Impuesto a las Ganancias** → **Tablas Impositivas**

Administra los parámetros normativos del ejercicio fiscal seleccionado en tres pestañas (*pills*): **Deducciones Personales (Art. 30)**, **Escala Progresiva (Art. 94)** y **Topes de Deducciones Generales**, e incluye un proyector/actualizador masivo por **Índice de Precios al Consumidor (IPC)**.

![Vista de Tablas Impositivas Ganancias](/img/screens/ganancias-tablas.png)

## Barra Superior y Botón de Actualización

- **Período Fiscal**: Ejercicio consultado.
- ![Botón Proyectar / Ajustar por IPC](/img/buttons/it-open-adjust-ipc.png) **Proyectar / Ajustar por IPC**: Abre [ventana de Proyección / Ajuste por IPC](#modal-income-tax-adjust-ipc) para clonar y actualizar tablas desde un año o tramo previo aplicando variación IPC semestral/anual.

---

## Sub-pestaña 1 — Deducciones Personales Art. 30 {#pill-tax-art30}

Muestra mes a mes los montos acumulados oficiales de: `Mes Acumulado`, `Ganancia No Imp. (MNI)`, `Deducción Especial`, `Cónyuge`, `Hijo` e `Hijo Incapacitado`.

## Sub-pestaña 2 — Escala Progresiva Art. 94 {#pill-tax-art94}

- Filtro **Mes Acumulado:** para inspeccionar los tramos acumulados de cada mes del año.
- Columnas: `Escalón`, `Desde ($)`, `Hasta ($)`, `Fijo ($)`, `Alícuota (%)` y `Fórmula / Tramo`.

## Sub-pestaña 3 — Topes de Deducciones Generales {#pill-tax-limits}

Detalle de los topes máximos deducibles por rubro F.572 Web (seguros de vida/retiro, medicina prepaga 5% GNSI, gastos médicos 5% / 40%, servicio doméstico hasta MNI, intereses hipotecarios, alquileres 10%/40%, gastos educativos 40% MNI, donaciones 5% GNSI, indumentaria/equipamiento). Columnas: `Concepto Deducible`, `Código`, `Tipo de Tope`, `Límite Aplicable` y `Fundamento / Detalle`.

---

## Modal Proyección / Ajuste por IPC {#modal-income-tax-adjust-ipc}

- **Campos:** `Año Base (Origen)`, `Año Destino` y `% Variación IPC a Aplicar`. El año base debe existir previamente en el sistema; si no posee tablas cargadas, la operación informará que no se encontraron datos de origen. Al confirmar, se actualizan atómicamente los valores Art. 30, la escala Art. 94 y los topes anuales actualizables por IPC (preservando fijos legales como intereses hipotecarios y gastos de sepelio).
- ![Botón Cancelar](/img/buttons/generic-cancel.png) **Cancelar** · ![Botón Proyectar y Actualizar Tablas](/img/buttons/it-submit-adjust-ipc.png) **Proyectar y Actualizar Tablas**.

::: warning Verificación Normativa Obligatoria
Los tramos Art. 94 y deducciones Art. 30 se actualizan semestralmente por IPC conforme Ley 27.743 y publicaciones oficiales de ARCA. Verificá siempre que los valores cargados coincidan con las tablas oficiales vigentes publicadas por el organismo fiscal antes de liquidar.
:::
