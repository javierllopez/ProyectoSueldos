---
description: Estándar obligatorio de diseño visual, UX, accesibilidad, rendimiento y resiliencia frontend en ProyectoSueldos (adaptado de plan-mejora-fontend al stack Vanilla ES Modules + Bootstrap/Tabler).
---

# Estándar Obligatorio de Diseño Frontend

Toda modificación o nueva interfaz en `ProyectoSueldos` (stack real: **Vanilla JS ES Modules + Bootstrap 5 + Tabler + TomSelect**, sin React) debe cumplir las siguientes directivas de diseño, derivadas de `.agents/skills/plan-mejora-fontend/SKILL.md` y armonizadas con `.agents/rules/estandares-botones-ui.md` (`public/css/buttons.css`) y `CLAUDE.md`:

## 1. Estética, Grilla y Accesibilidad (Métricas de Diseño)
- **Sistema de grilla estricto de 4px:** todo `padding`, `margin` y `gap` artesanal debe ser múltiplo exacto de `4px` (`4, 8, 12, 16, 20, 24, 32px`, alineado con las utilidades de Bootstrap/Tabler). Prohibido usar valores arbitrarios como `10px`, `15px` o `18px`.
- **Tipografía acotada:** máximo **2 familias tipográficas** (`Inter` / `Plus Jakarta Sans` o fuente del sistema) y **4 niveles de tamaño/peso** consistentes por vista, evitando micro-textos ilegibles (`< 0.72rem`).
- **Accesibilidad (a11y — WCAG AA):** contraste mínimo **`4.5:1`** en textos y controles (incluidos temas oscuros como Administración). Todo elemento interactivo debe definir estados visibles de `:hover` y `:focus-visible`.
- **Sistema de botones unificado:** aplicar sin excepción la escala `G1`–`G6` de `.agents/rules/estandares-botones-ui.md` y `public/css/buttons.css` (`36px` cabeceras/modales, `32px` toolbars, `28×28px` `.ui-row-btn`, ampliación automática a `>= 40px` solo vía `@media (pointer: coarse)`).

## 2. Contexto Sueldos Argentina y Casos Extremos
- **Resiliencia inflacionaria:** todo importe monetario debe soportar hasta **12 dígitos enteros + 2 decimales** (ej. `$ 999.999.999.999,99`) sin romper el layout ni partir líneas (`white-space: nowrap`, alineación derecha `.text-end`, `font-variant-numeric: tabular-nums`).
- **Nombres extensos:** textos largos (razones sociales, sindicatos, obras sociales, convenios, categorías, conceptos) deben truncarse a **1 línea** con `text-overflow: ellipsis` / `.text-truncate` y exponer el texto completo mediante `title="..."` (escapado con `escapeHtml`).
- **Identidad multitenant:** el tenant/empresa cliente activa debe permanecer **explícitamente visible** en la interfaz del workspace autenticado para evitar cargas o liquidaciones en la empresa equivocada.
- **Sin scroll horizontal en browses:** diseñar columnas compactas, cabeceras concisas y botones `.ui-row-actions` homogéneos en una sola línea (priorizando evitar desbordamiento horizontal en escritorio).

## 3. Rendimiento y Feedback de UI
- **Carga de datos en volumen (`> 50` ítems):** listas y grillas extensas (legajos, recibos, novedades, F.931, auditorías) deben usar **paginación** (servidor o cliente) o carga incremental/virtualización; prohibido renderizar listados masivos sin límite en un único `map().join('')`.
- **Tres estados explícitos de UI:** toda vista o acción asíncrona debe manejar de forma explícita:
  1. **Loading:** skeleton/spinner y bloqueo contra doble envío mediante `withSubmitLock()`.
  2. **Success:** datos actualizados o estado vacío amigable con acción sugerida cuando no hay resultados.
  3. **Error:** mensaje claro en español y opción de reintento, sin fallos silenciosos.
- **Actualizaciones eficientes y limpieza de recursos:** actualizar solo el contenedor DOM afectado en lugar de re-renderizar vistas completas; cancelar requests en vuelo al cambiar de empresa mediante `getTenantSignal()` (`AbortController`) y reutilizar instancias con `getBootstrapModal()` / `getBootstrapTab()`.

## 4. Arquitectura Frontend, Seguridad y Convenciones del Stack
- **0% lógica contable/previsional definitiva en vistas:** cálculos de retenciones, aportes, topes, SAC, Ganancias y redondeos fiscales se delegan al backend; el frontend solo presenta, valida formato y previsualiza.
- **Modularidad limpia:** mantener funciones enfocadas (**objetivo ≤ ~70 líneas lógicas por función**; extraer helpers a `public/js/utils/` o submódulos del dominio cuando crezcan). Si una función o renderizador necesita **más de 4 parámetros**, agruparlos en un objeto de opciones.
- **Seguridad XSS y CSP:** escapar todo dato dinámico proveniente de API, XML o usuario con `escapeHtml()` / `html` / `sanitizeImageUrl()` de `public/js/utils/sanitize.js`. Prohibido usar handlers inline `onclick="..."`, `javascript:`, CDNs `@latest` sin SRI o almacenar tokens de autenticación en `localStorage`.
- **Combos y cache-busting:** todo `<select>` de selección de entidades debe usar **TomSelect** mediante los helpers universales de `app.js`, y todo cambio en módulos ES bajo `public/js/` debe mantener sincronizados los query strings `?v=` de importación.
