---
description: Estándar obligatorio de diseño, tamaño, ubicación y color de botones en Nómina Activa (public/css/buttons.css y CLAUDE.md).
---

# Estándar Obligatorio del Sistema de Botones (`G1`–`G6`)

Toda modificación o nueva pantalla en el workspace autenticado de `Nómina Activa` debe cumplir las siguientes reglas establecidas y asentadas en `CLAUDE.md` y `public/css/buttons.css`:

1. **Agrupación por ubicación y tamaño exacto en escritorio (`pointer: fine`):**
   - **G1 — Encabezado de Vista / Pane:** `36px` de alto, `border-radius: 8px`, `padding: 0 16px` (`0 14px` secundarios).
   - **G2 — Barra de Herramientas, Filtros, Tarjetas y Navbar:** `32px` de alto (`32×32px` solo ícono), `border-radius: 6px`.
   - **G3 — Renglón de Browse / Tabla:** contenedor `.ui-row-actions` + botones `.ui-row-btn` de **`28×28px`** (`28px` de alto con `.ui-row-btn--label`), `border-radius: 6px`, estilo *Crisp Surface* (superficie limpia con borde sutil + acento del módulo en hover). En la tabla ultra-densa de Períodos de Liquidación y cabecera del Manual se mantiene `26×26px`.
   - **G4 — Pie de Modal y Formulario:** `36px` de alto, `border-radius: 8px`. Cancelar/Cerrar a la izquierda en tono neutro; confirmar principal del módulo (o semántico `btn-danger`/`btn-success`/`btn-warning`) a la derecha (`ms-auto`). Prohibido mezclar `.btn-sm` en `.modal-footer`.
   - **G5 — Controles Embebidos / `.btn-xs`:** `26px` de alto, `border-radius: 6px` (sin alterar `.btn-close`, `.btn-token-formula`, `.page-link`).
   - **Accesibilidad táctil:** la ampliación a `>= 40px` se aplica exclusivamente mediante `@media (pointer: coarse)` en `public/css/buttons.css`. Está prohibido agregar `min-height: 44px !important` global sobre `.btn` en hojas modulares.

2. **Paleta por módulo (heredada automáticamente vía CSS Custom Properties en `public/css/buttons.css`):**
   - **Administración / Empresas / Usuarios (Paleta 01 Corporativa Clara):** Verde Esmeralda (`#14854E` → `#0F6B3E`) con neutros Azul Marino (`#0F1E36`) sobre `#FFFFFF` / `#F4F7F6`.
   - **Personal y Disciplinario (Emerald Titanium):** Esmeralda (`#059669` → `#047857`).
   - **Sueldos, Ganancias y Reportes (Royal Indigo):** Índigo (`#4f46e5` → `#4338ca`).
   - **Portal del Personal (Copper Slate):** Terracota (`#b45309` → `#9a3412`).
   - **Semántica estricta de excepción:** usar únicamente Verde (`--ui-row-btn--success` / `btn-success`), Ámbar (`--ui-row-btn--warn` / `btn-warning`) y Rojo (`--ui-row-btn--danger` / `btn-danger`) para acciones de activación, advertencia/suspensión y baja/eliminación/cierre con contraste WCAG AA (`>= 4.5:1`).

3. **Hooks JS y Documentación:**
   - Jamás eliminar ni renombrar clases funcionales de eventos JS (`.btn-edit-*`, `.btn-del-*`, `.btn-view-*`, etc.) al aplicar `.ui-row-btn`.
   - Todo nuevo modal debe quedar cubierto por el scope de módulo en `public/css/buttons.css` (o llevar `data-ui-module="admin|personnel|payroll"`).
   - Si cambia la apariencia de botones documentados, actualizar `Docs/ManualUsuario/scripts/capture-buttons.mjs`, regenerar los PNG 2x y ejecutar `npm run docs:build` + `node Docs/ManualUsuario/scripts/audit-manual.mjs --check-dist`.
