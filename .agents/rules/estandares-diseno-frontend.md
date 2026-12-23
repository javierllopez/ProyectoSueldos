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

## 5. Identidad Visual de Marca y Landing Page — Nómina Activa (Paleta 01: Corporativa Original)
La marca comercial pública del producto es **Nómina Activa — Recursos Humanos y Nómina** (*"Confianza, estabilidad y solidez"*). Toda modificación futura sobre la landing page (`public/index.html`, `public/css/landing.css`, `public/js/landing.js`), la pantalla de ingreso (`public/login.html`, `public/css/login.css`, `public/js/login.page.js`) y piezas públicas de marca debe respetar obligatoriamente este estándar:

- **Logo oficial:**
  - Archivo máster (conservar intacto): `public/img/Logo Nomina Activa.png` (`2720×1530`, RGBA transparente).
  - Derivados web obligatorios (recortados al bounding box útil, `< 50 KB`): `public/img/logo-nomina-activa-web.png` (header y footer) y `public/img/logo-nomina-activa-icon.png` (favicon `192×192`).
  - Por ser de texto **Azul Marino `#0F1E36`**, el logo debe ubicarse siempre sobre **Blanco `#FFFFFF`** (o dentro de una pastilla blanca `.footer-brand-badge` si se coloca sobre bloques oscuros `#0F1E36`).
- **Tokens oficiales de Paleta 01:**
  - `--color-primary: #0F1E36` (`RGB 15, 30, 54`) — Azul Marino: títulos H1–H4, bloques de autoridad (Marquee, Diagrama Multi-Tenant, CTA final, Footer), texto sobre Verde Claro.
  - `--color-secondary: #14854E` (`RGB 20, 133, 78`) — Verde Esmeralda: botón primario (`hover #0F6B3E`), enlaces, estados activos y de éxito.
  - `--color-accent: #42B883` (`RGB 66, 184, 131`) — Verde Claro: énfasis, acentos e íconos sobre `#0F1E36`, bordes activos.
  - `--color-background: #FFFFFF` (`RGB 255, 255, 255`) — Fondo principal, tarjetas y header claro.
  - `--color-neutral-bg: #F4F7F6` — Fondos alternos de secciones y superficies secundarias.
  - `--color-body: #2D3748` — Cuerpo de texto principal.
  - `--color-text-muted: #4A5568` — Texto secundario y párrafos de apoyo.
  - `--color-border: #E2E8F0` — Divisores, bordes de tarjetas y líneas de tabla.
- **Jerarquía tipográfica:** `Plus Jakarta Sans` (títulos `H1`–`H4`, bold/extrabold `#0F1E36`) + `Inter` (cuerpo `#0F1E36 / #2D3748`, links/accent `#14854E`).
- **Regla estricta de contraste WCAG AA (`>= 4.5:1`):**
  - **Prohibido** usar texto blanco `#FFFFFF` sobre Verde Claro `#42B883` (`2.55:1`, reprueba AA). Todo botón, badge o pill con fondo `#42B883` debe usar texto **Azul Marino `#0F1E36`** (`6.48:1`).
  - Cuando se requiera texto blanco en botones primarios o ribbons, usar **Verde Esmeralda `#14854E`** (`4.64:1`) o su hover `#0F6B3E` (`> 6.3:1`).
- **Layout público sin scroll horizontal:** `html, body` con `overflow-x: clip`, contenedor fluido `max-width: 1200px`, menú hamburguesa responsive activado desde `<= 1140px`, sin `transform: scale()` que desborde grillas y sin handlers `onclick=`/`onchange=` ni `<script>` inline (lógica en `public/js/landing.js`).
- **Alcance y convivencia:** la Paleta 01 rige para la **landing page, pantalla de ingreso, navbar global (`#0F1E36`) + sub-navbar (`#FFFFFF` con pestaña activa `#14854E`), Dashboard (Inicio) y módulo Administración/Empresas (`#view-companies`, `#view-company-profile`, `#view-users`, `#view-account`, `#modal-user-form`)**. Los módulos operativos internos (`personnel`, `payroll`, `portal`) mantienen sus paletas diferenciadas por ámbito y el estándar de botones `G1`–`G6` de `public/css/buttons.css`.
