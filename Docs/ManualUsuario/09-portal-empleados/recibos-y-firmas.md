# Recibos Digitales y Firma Electrónica {#pane-portal-payslips}

Desde **Recibos y Firmas** podés poner a disposición de los colaboradores los recibos de liquidaciones cerradas y monitorear en tiempo real su visualización y firma electrónica conforme **Arts. 138 a 140 LCT (Ley 27.802 / Dec. 407/2026)** y **Res. MTEySS 346/2019**.

## Publicar una Liquidación Cerrada {#modal-portal-publish-payslips}

![Pantalla de Recibos Publicados y Firmas Electrónicas](/img/screens/portal-recibos-firmas.png)

1. Presioná ![Botón Publicar Liquidación](/img/buttons/portal-open-publish.png) **Publicar Liquidación**.
2. Seleccioná una liquidación en estado **Cerrada**.
3. Opcionalmente mantené activo el aviso por correo electrónico a cada colaborador (por confidencialidad, el correo no adjunta el recibo ni importes).
4. Confirmá la publicación.

Al publicar, el sistema congela una copia inmutable del recibo respetando el **formato oficial idéntico al módulo de Haberes** (encabezado legal del empleador y trabajador, detalle de conceptos ordenado de forma creciente por bloque —**Remunerativos → No Remunerativos → Retenciones**— y código numérico, tres subtotales y neto en letras, contribuciones patronales con gráfico de distribución del costo laboral total al 100 %, y firmas con evidencia criptográfica) y calcula una huella de integridad **SHA-256**. Por seguridad legal, una liquidación con recibos publicados o firmados no puede eliminarse.

## Seguimiento de Estados de Firma

En la tabla de recibos publicados podés filtrar por liquidación, estado o colaborador:

- **Sin ver:** el recibo está disponible, pero el empleado aún no lo abrió.
- **Visto sin firmar:** se registró la primera fecha de visualización.
- **Firmado Conforme:** el colaborador confirmó su contraseña y firmó en conformidad.
- **Disconformidad:** el colaborador dejó constancia de recepción asentando sus observaciones obligatorias.

Desde cada fila podés descargar el **PDF A4 oficial**, que replica visualmente el recibo del módulo de Haberes (6 bloques oficiales, tabla con conceptos en orden numérico creciente y gráfico circular de costo laboral total) e incorpora en el bloque final el sello de firma electrónica, fecha y hora argentina, método de verificación, hashes SHA-256 y la leyenda de no renuncia de derechos laborales (Arts. 12 y 145 LCT).

> **Vista rápida en celular vs. documento oficial:** En el Portal del Empleado, el botón **Ver detalle** muestra una vista simplificada optimizada para pantallas pequeñas (neto, subtotales, conceptos agrupados en orden creciente y acordeón de información adicional), manteniendo el formato legal completo exclusivamente en el **PDF A4 oficial** descargable.

## Recordatorios de Firma

Seleccionando una liquidación específica en el filtro superior y presionando ![Botón Recordar Pendientes](/img/buttons/portal-remind-unsigned.png) **Recordar Pendientes**, el sistema reenvía un aviso por correo únicamente a quienes todavía no registraron firma.
