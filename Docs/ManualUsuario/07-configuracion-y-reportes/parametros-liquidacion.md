# Alícuotas Patronales y Parámetros de Liquidación (`#pane-payroll-settings`)

**Ruta en App:** Barra superior → **Sueldos** → **Alícuotas Patronales**

Configura los porcentajes legales de contribuciones patronales (SUSS Decreto 814/2001 / Ley 27.541, Obra Social Ley 23.660, ART Ley 24.557, Seguro de Vida Obligatorio Decreto 1567/74), la detracción previsional Art. 22 Ley 27.541, los topes mínimo y máximo imponibles ANSES / SIPA (Art. 9 Ley 24.241) y la carga horaria estándar mensual/semanal de la empresa.

![Vista de Alícuotas Patronales y Parámetros](/img/screens/parametros-liquidacion.png)

## Parámetros Configurables por Sección

| Bloque / Campo | ID | Marco Normativo y Uso en Cálculo |
| :--- | :--- | :--- |
| **Tipo de Empleador** | `#settings-employer-type` | Encuadramiento patronal Ley 27.541 Art. 19 (PyMEs Servicios/Comercio `18,00%` vs. Grandes Empresas `20,40%`, etc.). |
| **Detracción Art. 22 ($)** | `#settings-detraction-base` | Mínimo no imponible patronal general aplicable a contribuciones SUSS según normativa vigente. |
| **Tabla de Subsistemas Patronales** (`Subsistema de Seguridad Social`, `Marco Legal`, `Alícuota`):<br>- SIPA (Jubilación Patronal)<br>- INSSJyP (PAMI)<br>- FNE (Fondo Nacional de Empleo)<br>- AAFF (Asignaciones Familiares)<br>- Obra Social Patronal (Ley 23.660) | `#settings-sipa-rate`<br>`#settings-inssjyp-rate`<br>`#settings-fne-rate`<br>`#settings-aaff-rate`<br>`#settings-os-rate` | Porcentajes patronales reflejados automáticamente en la Sección 2 de recibos A4 (Ley 27.802) y auditoría patronal. |
| **Alícuota ART (%)** y **Cuota Fija ART ($)** | `#settings-art-rate`, `#settings-art-fixed` | Porcentaje variable sobre remuneración imponible + suma fija por trabajador (LRT + Fondo Fiduciario de Enfermedades Profesionales). |
| **Seguro SCVO ($)** | `#settings-scvo-fee` | Prima mensual por trabajador del Seguro Colectivo de Vida Obligatorio (Decreto 1567/74). |
| **Base Mínima ANSES ($)** y **Base Máxima ANSES ($)** | `#settings-anses-min`, `#settings-anses-max` | **Art. 9 Ley 24.241 (actualización trimestral/mensual IPC ANSES):** límites inferior y superior de base imponible mensual para **Aportes Personales** (Jubilación 11%, INSSJyP 3%, Obra Social 3%, con control unificado mensual entre múltiples liquidaciones del mes y cálculo proporcional en SAC 50%). |
| **Horas Semanales (`HH:MM`)** y **Horas Mensuales (`HH:MM`)** | `#settings-standard-weekly-hours`, `#settings-standard-monthly-hours` | Parámetros base estándar (ej. `48:00` y `200:00`) usados cuando un colaborador no tiene jornada diferenciada asignada. |

## Botón de Guardado

- Hacé clic en ![Botón Guardar Parámetros](/img/buttons/settings-save.png) **Guardar Parámetros y Alícuotas** (`#btn-save-payroll-settings`) para actualizar la configuración vigente de la empresa activa.

::: warning Actualización Mensual de Topes ANSES (Art. 9 Ley 24.241)
Por disposición del Decreto 274/2024, los límites mínimo y máximo imponibles previsionales y el SCVO se actualizan mensualmente según variación del IPC/SMVM publicado por ANSES/ARCA. Verificá estos topes antes de iniciar la liquidación de cada nuevo período mensual; los valores precargados son de referencia y requieren validación del profesional actuante.
:::
