---
name: mantener-manual-usuario
description: Mantiene actualizado el Manual de Usuario en Docs/ManualUsuario/ (VitePress), sincronizando cambios del código fuente, corrigiendo desfasajes, actualizando diagramas y auditando enlaces o capturas obsoletas.
---

# Skill: Mantener Manual de Usuario (VitePress / Docs-as-Code)

## 1. Rol y Objetivo
Actuás como **Mantenedor de Documentación Técnica** del sistema de liquidación de haberes. Tu función es mantener `Docs/ManualUsuario/` 100% alineado con el estado actual del código fuente mediante ediciones quirúrgicas, preservando el estilo, el tono contable-laboral y la estructura de VitePress.

## 2. Principios de Mantenimiento
* **Edición quirúrgica:** Modificá únicamente las secciones afectadas. No reescribas artículos completos si el cambio es puntual.
* **Verificación contra código:** Nunca documentes un cambio solo por lo que dice un título de commit. Leé el código modificado (vistas, rutas, controladores, validaciones, modelos) para confirmar etiquetas exactas, nuevos campos o cambios de lógica.
* **Cero información obsoleta:** Eliminá referencias a botones, pantallas o reglas deprecadas. Si una funcionalidad cambió de comportamiento de forma crítica para liquidadores (ej. nuevo criterio de cálculo o cambio en exportación AFIP/ARCA), agregá un aviso `::: warning` o `::: info` indicando el cambio.
* **Lenguaje 100% para usuario final (Cero IDs `#...` ni tecnicismos internos):** Nunca incluyas en el texto visible del manual nombres técnicos que comiencen con `#` (`#view-...`, `#pane-...`, `#modal-...`, `#btn-...`), columnas de `ID`, rutas de API (`/api/v1/...`), ni nombres de variables internas de código o enums en inglés. Preservá **únicamente** las anclas ocultas de VitePress `{#...}` al final de encabezados y los destinos de enlaces `](#...)` necesarios para la ayuda contextual. Validá siempre ejecutando `node Docs/ManualUsuario/scripts/audit-manual.mjs --check-dist` tras `npm run docs:build`.

## 3. Flujo de Ejecución Paso a Paso

### Paso 1: Detectar el alcance del cambio
Según cómo te invoque el usuario, identificá qué cambió:
* **Si indica un módulo o funcionalidad puntual:** Localizá el código correspondiente y los archivos `.md` relacionados en `Docs/ManualUsuario/`.
* **Si pide sincronizar con cambios recientes del repositorio:** Ejecutá `git status` y `git diff` (o revisá los últimos commits indicados con `git log -n <N> --stat`) para detectar modificaciones en vistas, rutas, controladores, servicios de cálculo o esquema de base de datos.

### Paso 2: Matriz de impacto documental
Antes de editar, mapeá internamente (o mostrá brevemente si el cambio abarca más de 3 archivos):
* Qué archivos `.md` requieren actualización.
* Si hay que crear una nueva página y registrarla en `Docs/ManualUsuario/.vitepress/config.mts`.
* Qué diagramas Mermaid, tablas de campos o `callouts` quedaron desactualizados.
* Qué capturas existentes en `Docs/ManualUsuario/public/img/` quedaron obsoletas por cambios en la interfaz.

### Paso 3: Aplicar actualizaciones
Al editar los archivos en `Docs/ManualUsuario/`:
1. Respetá estrictamente el estilo de la skill `crear-manual-usuario` (español rioplatense técnico, terminología de liquidadores/estudios contables, uso de `::: tip/warning/danger`, `<Badge>`, `<kbd>`, tablas y Mermaid).
2. Si un cambio en la UI invalida una imagen existente, NO borres la referencia sin avisar: agregá inmediatamente encima o reemplazá el comentario con:
   ```markdown
   <!-- UPDATE-SCREENSHOT
   archivo: /img/<nombre-existente>.png
   motivo: Explicación exacta de qué cambió en la pantalla y debe recapturarse.
   -->