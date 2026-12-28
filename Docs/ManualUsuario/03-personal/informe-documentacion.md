# Informe de Cumplimiento y Vencimientos {#pane-personnel-doc-reports}

**Ruta en App:** Barra superior → **Personal** → **Documentación** → **Informes y Vencimientos** · **Roles:** `OWNER`, `ADMIN` y `OPERATOR` habilitados sobre la empresa

Permite auditar de forma ágil qué colaboradores tienen documentación **vencida**, **obligatoria no presentada** o **próxima a vencer**, emitir el listado imprimible o en PDF A4 y enviar recordatorios preventivos al Portal del Personal y por correo electrónico.

![Vista del Informe de Cumplimiento y Vencimientos Documentales](/img/screens/informe-documentacion.png)

## Filtros de Auditoría

| Filtro | Opciones y Uso |
| :--- | :--- |
| **Tipo de Documentación** | `Todos los tipos` o un documento específico (por ejemplo, `Licencia de conducir` o `Matrícula profesional`). |
| **Estado** | `Vencida o No presentada` (predeterminado), `Solo Vencidas`, `Solo No presentadas`, `Por vencer`, `Cualquier alerta` o `Todos`. |
| **Sector / Puesto** | Filtra por departamento o cargo laboral. |
| **Estado del Empleado** | `Solo Activos` (predeterminado), `Con Licencia` o `Todos`. |
| **Umbral "Por vencer" (días)** | Ventana preventiva en días calendario (por defecto **30 días**). |

Hacé clic en ![Botón Generar Informe](/img/buttons/pers-doc-report-run.png) **Generar Informe** para evaluar el cumplimiento según la fecha calendario vigente en Argentina (`America/Argentina/Buenos_Aires`).

## Indicadores Resumen y Salidas Disponibles

Al ejecutar el informe se muestran cinco indicadores: **Evaluados**, **Vencidos**, **No presentados**, **Por vencer** y **Vigentes**. Debajo aparece la tabla detallada con legajo, colaborador, puesto/sector, documento, emisión, vencimiento y estado (indicando además si existe una presentación `En Portal` pendiente de validación por RR.HH.).

| Acción | Descripción |
| :--- | :--- |
| ![Botón Imprimir A4](/img/buttons/pers-doc-report-print.png) **Imprimir A4** | Abre la vista de impresión optimizada en hoja A4 (oculta filtros y controles de pantalla). |
| ![Botón Descargar PDF A4](/img/buttons/pers-doc-report-pdf.png) **Descargar PDF A4** | Genera un archivo PDF institucional listo para archivo o auditoría interna. |
| ![Botón Notificar seleccionados](/img/buttons/pers-doc-report-notify.png) **Notificar seleccionados** | Envía un recordatorio preventivo a los colaboradores tildados en la tabla. |

> **Aviso legal y regla anti-spam:** Las notificaciones combinan un aviso interno en el **Portal del Personal** con un correo electrónico neutral (sin incluir diagnósticos ni datos sensibles de salud, conforme **Ley 25.326**) e incluyen una **protección de 24 horas** que omite automáticamente a quienes ya fueron notificados en el último día. El informe utiliza lenguaje preventivo orientativo (*requiere renovación / intimación previa*), ya que conforme el **Art. 63 LCT** no sustituye una intimación formal fehaciente.

## Semáforo de Cumplimiento

- **Vigente:** Documentación presentada y dentro de fecha (o sin vencimiento).
- **Por vencer:** Presentada con vencimiento dentro de la ventana preventiva configurada (30 días por defecto).
- **Vencida:** Fecha de vencimiento anterior a hoy; mantiene alerta activa en RR.HH. hasta que se cargue la renovación o se apruebe el trámite del Portal.
- **No presentada:** Requisito sin registro activo en el legajo.
