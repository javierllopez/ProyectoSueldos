# Notificaciones y Documentación Fehaciente

El Portal del Personal centraliza la comunicación interna trazable y la recepción segura de documentación laboral presentada por los colaboradores.

## Notificaciones al Personal {#pane-portal-notifications}

![Pantalla de Notificaciones al Personal](/img/screens/portal-notificaciones-docs.png)

Permite enviar comunicados generales, segmentados (por sector, puesto o sindicato) o individuales, con métricas de entrega, lectura y acuse de recibo.

> **Advertencia legal:** Las notificaciones del Portal acreditan lectura electrónica para comunicaciones internas y avisos informativos (como recordatorios de carga SiRADIG). **No sustituyen telegrama colacionado ni carta documento** para despidos, renuncias (Art. 240 LCT) ni sanciones disciplinarias impugnables (Art. 67 LCT).

### Nueva Notificación {#modal-portal-notification-form}

El compositor permite elegir entre **dos modalidades de publicación** y verificar el resultado antes de enviar:

1. Presioná ![Botón Nueva Notificación](/img/buttons/portal-new-notification.png) **Nueva Notificación**.
2. Completá título, categoría, prioridad y alcance (`Todo el personal activo`, `Por sector`, `Por puesto`, `Por sindicato` o `Colaboradores específicos`).
3. Elegí el **Modo de contenido**:
   - **Comunicado Enriquecido:** editor visual completo con títulos, tamaños de texto, negrita, cursiva, subrayado, tachado, colores de texto y fondo, alineación, listas, citas, enlaces seguros e inserción de hasta **8 imágenes internas** (PNG, JPG o WebP de hasta 8 MB cada una).
   - **Banner / Imagen Única:** pensado para piezas gráficas diseñadas en Canva u otras herramientas. Permite subir una imagen principal mediante clic o arrastrar y soltar (PNG, JPG o WebP hasta 8 MB; no se admite SVG por seguridad), indicar un **texto alternativo** accesible y dejar el cuerpo de texto vacío si la pieza se explica por sí sola.
4. De forma opcional, agregá un **botón de acción (CTA)** indicando etiqueta y enlace `https://` o `http://`.
5. Usá la pestaña **Vista Previa** para controlar cómo lo verá el colaborador tanto en **Escritorio** como en **Móvil**.
6. Opcionalmente activá **Solicitar acuse de lectura** y/o **Avisar por correo electrónico**, y confirmá la publicación.

> **Seguridad de contenido e imágenes:** Todo formato enriquecido se sanitiza automáticamente en el servidor para impedir código malicioso. Las imágenes se almacenan fuera de las carpetas públicas con verificación real de formato y huella SHA-256, y únicamente pueden visualizarlas los colaboradores destinatarios autenticados.

### Trazabilidad de Lecturas y Acuses {#modal-portal-notification-recipients}

Desde el ícono de verificación de cada fila podés consultar la fecha de entrega, primera lectura y confirmación de acuse por colaborador.

## Bandeja de Documentación Fehaciente {#pane-portal-documents}

Reúne los certificados médicos (Art. 209/210 LCT), constancias familiares, comprobantes de domicilio, constancias CBU, respaldos SiRADIG y otros documentos remitidos por el personal.

> **Confidencialidad (Ley 25.326):** Los certificados médicos y los tipos de documentación marcados como **datos sensibles de salud** están protegidos por restricción de roles. Los usuarios con rol **Lector** no pueden abrir el detalle, descargar los archivos adjuntos ni generar la constancia PDF de estos trámites; únicamente pueden acceder **Propietario**, **Administrador** y **Operador**. Los archivos se almacenan fuera de las carpetas públicas con verificación de integridad SHA-256 y no se adjuntan en correos electrónicos.

### Revisión de Documentación {#modal-portal-document-review}

Al abrir un trámite podés:

- Consultar los datos declarados (incluyendo fechas de reposo y aviso de contingencia en soporte papel bajo Res. MSAL 1959/2024 cuando aplique).
- Descargar de forma segura cada archivo adjunto y la **Constancia PDF** fehaciente.
- En trámites de **Documentación de Puesto**, revisar los datos actuales del legajo y verificar o corregir la **Fecha de emisión**, **Fecha de vencimiento** y **Número / Referencia** declarados por el colaborador antes de presionar **Aprobar e incorporar al legajo**. Al aprobar, el documento se actualiza automáticamente en el legajo y se registra el movimiento en el **Historial Laboral y Carrera**.
- Cambiar el estado a **En revisión**, **Aprobado**, **Observado** o **Rechazar trámite completo** (para observaciones o rechazos es obligatorio redactar el motivo, mínimo 5 caracteres). Al rechazar, el legajo no se modifica y el colaborador vuelve a ver el motivo en su Portal con la opción de presentar nuevamente el documento corregido.
