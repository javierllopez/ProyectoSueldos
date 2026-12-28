# Alícuotas Patronales y Parámetros de Liquidación

**Ruta en App:** Barra superior → **Sueldos** → **Alícuotas Patronales**

Configura los porcentajes legales de contribuciones patronales (SUSS Decreto 814/2001 / Ley 27.541, Obra Social Ley 23.660, ART Ley 24.557, Seguro de Vida Obligatorio Decreto 1567/74), la detracción previsional Art. 22 Ley 27.541, los topes mínimo y máximo imponibles ANSES / SIPA (Art. 9 Ley 24.241) y la carga horaria estándar mensual/semanal de la empresa.

![Vista de Alícuotas Patronales y Parámetros](/img/screens/parametros-liquidacion.png)

## Parámetros Configurables por Sección

| Bloque / Campo | Marco Normativo y Uso en Cálculo |
| :--- | :--- |
| **Tipo de Empleador** | Encuadramiento patronal Ley 27.541 Art. 19 (PyMEs Servicios/Comercio `18,00%` vs. Grandes Empresas `20,40%`, etc.). |
| **Detracción Art. 22 ($)** | Mínimo no imponible patronal general aplicable a contribuciones SUSS según normativa vigente. |
| **Tabla de Subsistemas Patronales** (`Subsistema de Seguridad Social`, `Marco Legal`, `Alícuota`):<br>- SIPA (Jubilación Patronal)<br>- INSSJyP (PAMI)<br>- FNE (Fondo Nacional de Empleo)<br>- AAFF (Asignaciones Familiares)<br>- Obra Social Patronal (Ley 23.660) | Porcentajes patronales reflejados automáticamente en la Sección 2 de recibos A4 (Ley 27.802) y auditoría patronal. |
| **Alícuota ART (%)** y **Cuota Fija ART ($)** | Porcentaje variable sobre remuneración imponible + suma fija por trabajador (LRT + Fondo Fiduciario de Enfermedades Profesionales). La cuota fija se devenga **una sola vez por mes calendario y por trabajador** aunque se emitan múltiples liquidaciones en el mismo mes. |
| **Seguro SCVO ($)** | Prima mensual por trabajador del Seguro Colectivo de Vida Obligatorio (Decreto 1567/74). Se computa **una sola vez por mes calendario y por trabajador** entre las liquidaciones del mismo período. |
| **Base Mínima ANSES ($)** y **Base Máxima ANSES ($)** | **Art. 9 Ley 24.241 (actualización trimestral/mensual IPC ANSES):** límites inferior y superior de base imponible mensual aplicables **exclusivamente a Aportes Personales de Seguridad Social y Obra Social** (Jubilación 11%, INSSJyP 3%, Obra Social 3%, con control unificado mensual entre múltiples liquidaciones del mes y cálculo proporcional en SAC 50%). No limitan cuotas sindicales, aportes solidarios ni mutuales. |
| **Horas Semanales (`HH:MM`)** y **Horas Mensuales (`HH:MM`)** | Parámetros base estándar (ej. `48:00` y `200:00`) usados cuando un colaborador no tiene jornada diferenciada asignada. |

## Botón de Guardado

- Hacé clic en ![Botón Guardar Parámetros](/img/buttons/settings-save.png) **Guardar Parámetros y Alícuotas** para actualizar la configuración vigente de la empresa activa.

::: warning Actualización Mensual de Topes ANSES (Art. 9 Ley 24.241)
Por disposición del Decreto 274/2024, los límites mínimo y máximo imponibles previsionales y el SCVO se actualizan mensualmente según variación del IPC/SMVM publicado por ANSES/ARCA. Verificá estos topes antes de iniciar la liquidación de cada nuevo período mensual; los valores precargados son de referencia y requieren validación del profesional actuante.
:::
