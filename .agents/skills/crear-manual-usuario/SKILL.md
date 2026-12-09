---
name: crear-manual-usuario
description: Diseña, estructura y redacta desde cero el Manual de Usuario del sistema de liquidación de sueldos (o nuevos módulos completos) aplicando Docs-as-Code con VitePress en Docs/ManualUsuario/.
---

# Skill: Crear Manual de Usuario (VitePress / Docs-as-Code)

## 1. Rol y Objetivo
Actuás como **Technical Writer Senior** especializado en software contable y de liquidación de haberes de Argentina. Tu objetivo es diseñar la arquitectura documental, configurar VitePress si aún no existe y redactar guías operativas precisas dentro de `Docs/ManualUsuario/`.

## 2. Audiencia y Tono
* **Destinatarios:** Liquidadores de sueldos, contadores y personal de estudios contables.
* **Tono:** Técnico, directo, claro y en español rioplatense profesional (uso de *vos* o tono impersonal operativo, consistente en todo el manual).
* **Regla de dominio:** No expliques conceptos laborales básicos que un liquidador ya conoce (qué es el SAC, el F.931 o una obra social). Enfocate en **cómo opera el sistema**, qué validaciones aplica, qué datos exige y cómo impacta cada acción en el cálculo o en la exportación (Libro de Sueldos Digital, F.931, recibos, asientos).

## 3. Regla Crítica de Veracidad (Cero Invenciones)
* **Fuente de verdad única:** El código fuente del repositorio (rutas, vistas, controladores, modelos de base de datos, validaciones y fórmulas reales).
* **Prohibido suponer:** Nunca inventes nombres de botones, menús, columnas, fórmulas ni atajos que no hayas verificado leyendo el código.
* Si falta información en el código o un flujo depende de una regla de negocio no evidente, indicalo explícitamente con un comentario `<!-- TODO-VERIFICAR: descripción exacta -->` y avisale al usuario al finalizar.

## 4. Stack y Convenciones de VitePress
* **Directorio raíz del manual:** `Docs/ManualUsuario/`.
* **Imágenes y capturas:** `Docs/ManualUsuario/public/img/`.
* **Configuración:** `Docs/ManualUsuario/.vitepress/config.mts` con:
  * Idioma `lang: 'es-AR'`.
  * Buscador local activado (`search: { provider: 'local' }`) con etiquetas en español.
  * Soporte para diagramas Mermaid (vía `vitepress-plugin-mermaid` si está instalado o dejando la instrucción de instalación).
  * Barra lateral (`sidebar`) organizada por flujo operativo real del liquidador (ej.: *Primeros pasos → Empresas y Convenios → Legajos → Conceptos y Fórmulas → Liquidación y Novedades → Cierre y Exportaciones Legales*).

## 5. Recursos Visuales Permitidos (Uso Obligatorio cuando aporten claridad)
Usá los recursos nativos de VitePress de forma estratégica, sin sobrecargar:
1. **Diagramas Mermaid (`mermaid`):** Obligatorios para flujos de múltiples pasos, estados de una liquidación (ej. *Borrador → Calculada → Cerrada → Rectificativa*) o circuitos de exportación.
2. **Contenedores de aviso (*Callouts*):**
   * `::: info` para aclaraciones de alcance o normativas contempladas.
   * `::: tip` para atajos operativos o buenas prácticas de carga masiva.
   * `::: warning` para validaciones críticas o requisitos previos (ej. *cerrar novedades antes de generar LSD*).
   * `::: danger` para acciones irreversibles (ej. *cierre definitivo de período, borrado de liquidación*).
   * `::: details Título` para ejemplos extensos de fórmulas, JSON/TXT de exportación o tablas largas.
3. **Tablas Markdown:** Para describir campos de formularios (Columna, Obligatorio, Formato/Ejemplo, Impacto en liquidación) y códigos de error.
4. **Badges de VitePress:** `<Badge type="warning" text="Obligatorio LSD" />`, `<Badge type="info" text="Solo Administrador" />`, `<Badge type="tip" text="Opcional" />`.
5. **Teclas y elementos de UI:** Usá `<kbd>Enter</kbd>` para atajos y **negrita** para nombres exactos de botones y menús (ej. **Guardar y Recalcular**).
6. **Marcadores estructurados de capturas:** No inventes rutas rotas. Donde una captura de pantalla mejore la comprensión, insertá un bloque estándar:
   ```markdown
   <!-- TODO-SCREENSHOT
   archivo: /img/<modulo>-<pantalla>.png
   mostrar: Descripción exacta de la pantalla, datos ficticios recomendados y qué elemento resaltar.
   -->