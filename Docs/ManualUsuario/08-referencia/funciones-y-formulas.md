# Referencia del Motor de Fórmulas y Funciones

Esta guía de referencia resume la sintaxis oficial admitida en el campo de expresión de [Conceptos y Depurador](/07-configuracion-y-reportes/conceptos-y-depurador#modal-concept-form) y probada en tiempo real desde su **Depurador Contextual**.

## 1. Tokens y Variables Disponibles (`[...]`)

| Categoría | Ejemplos de Token | Descripción |
| :--- | :--- | :--- |
| **Variables del Legajo** | `[SUELDO_BASICO]`, `[VALOR_HORA]`, `[DIAS_TRABAJADOS]`, `[ANIOS_ANTIGUEDAD]`, `[MESES_ANTIGUEDAD]`, `[PORC_JORNADA]`, `[HORAS_MENSUALES_JORNADA]` | Resueltos dinámicamente desde la escala salarial, ficha del trabajador, jornada asignada y días reales de la liquidación. |
| **Códigos de Concepto** | `[1000]`, `[1020]`, `[SU_1000]` | Importe ya calculado de un concepto anterior (`calculationOrder` menor). |
| **Acumuladores de Liquidación** | `[TOTAL_REMUNERATIVO]`, `[TOTAL_NO_REMUNERATIVO]`, `[TOTAL_HABERES]`, `[TOTAL_DEDUCCIONES]`, `[SUELDO_NETO]` | Totales acumulados evaluados hasta el orden del concepto actual. |
| **Parámetros Previsionales** | `[BASE_MIN_ANSES]`, `[TOPE_MAX_ANSES]`, `[TOPES_UNIFICADOS_MES_DISPONIBLE]` | Topes mínimo/máximo Art. 9 Ley 24.241 configurados en [Alícuotas Patronales](/07-configuracion-y-reportes/parametros-liquidacion) con control unificado mensual. |
| **Valores Fijos Globales** | `[SMVM_VIGENTE]`, `[TOPE_PREVISIONAL]` | Constantes creadas en [Valores Fijos Globales](/07-configuracion-y-reportes/valores-fijos). |
| **Matrices de Tramos** | `[MAT_ANTIG_CCT]` | Evalúa automáticamente la tabla configurada en [Matrices de Liquidación](/07-configuracion-y-reportes/matrices) usando su concepto *driver*. |
| **Métricas Históricas** | `[MEJOR_6M_REM]`, `[PROM_6M_...]` | Calcula mejor remuneración o promedio histórico de los últimos 6 meses (base SAC / Vacaciones). |
| **Novedad del Período** | `[UNIDADES]`, `[IMPORTE_NOVEDAD]` | Cantidad de horas/días/unidades o monto ingresado en Novedades o en el panel de pruebas del Depurador. |

## 2. Funciones Incorporadas y Operadores

| Función / Operador | Sintaxis | Uso Típico en Liquidación Argentina |
| :--- | :--- | :--- |
| **Operadores aritméticos** | `+`, `-`, `*`, `/`, `( )` | Cálculo proporcional: `([SUELDO_BASICO] / 30) * [DIAS_TRABAJADOS]`. |
| **Comparadores lógicos** | `=`, `!=`, `>`, `>=`, `<`, `<=`, `Y`, `O` | Condiciones compuestas en condicionales `SI(...)`. |
| **Condicional `SI`** | `SI(condicion, valor_si_v, valor_si_f)` | `SI([ANIOS_ANTIGUEDAD] >= 1, [1000] * 0.01 * [ANIOS_ANTIGUEDAD], 0)` |
| **Topes `TOPE_MAX` / `TOPE_MIN` / `LIMITAR`** | `TOPE_MAX(x, max)`, `TOPE_MIN(x, min)`, `LIMITAR(x, min, max)` | Aplica tope máximo/mínimo de base imponible SIPA Art. 9 Ley 24.241: `LIMITAR([TOTAL_REMUNERATIVO], [BASE_MIN_ANSES], [TOPE_MAX_ANSES]) * 0.11`. |
| **Redondeo y Extremos** | `REDONDEAR(x, dec)`, `MIN(a, b)`, `MAX(a, b)` | Redondeo financiero a 2 decimales (`REDONDEAR(..., 2)`) o comparación entre mínimos/máximos. |
| **Diferencias de Fechas** | `DIF_DIAS(f1, f2)`, `DIF_MESES(f1, f2)`, `DIF_ANIOS(f1, f2)`, `DIF_FECHA(f1, f2, "D"\|"M"\|"Y")` | Cálculo exacto de antigüedad entre fecha de ingreso (`[FECHA_INGRESO]`) y cierre de período (`[FECHA_FIN_PERIODO]`). |

::: tip Buenas Prácticas con el Depurador
Antes de guardar un concepto nuevo con fórmulas complejas, abrí el **Depurador Contextual** dentro de [`#modal-concept-form`](/07-configuracion-y-reportes/conceptos-y-depurador#modal-concept-form), elegí un colaborador real y revisá la tabla de **Tokens Resueltos** para confirmar que no haya divisiones por cero ni referencias circulares de orden de cálculo.
:::
