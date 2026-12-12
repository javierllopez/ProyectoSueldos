import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

const ROOT_DIR = path.resolve(import.meta.dirname, '../../..');
const MANUAL_DIR = path.resolve(ROOT_DIR, 'Docs/ManualUsuario');
const HELP_CTX_PATH = path.resolve(ROOT_DIR, 'public/js/utils/helpContext.js');

const errors = [];
const warnings = [];

function walk(dir, extFilter = null) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.vitepress', 'dist', 'cache', 'scripts'].includes(entry.name)) continue;
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(p, extFilter));
    else if (!extFilter || entry.name.endsWith(extFilter)) out.push(p);
  }
  return out;
}

function collectAnchors(mdContent) {
  const anchors = new Set();
  for (const m of mdContent.matchAll(/\{#([a-zA-Z0-9_-]+)\}/g)) {
    anchors.add(m[1]);
  }
  return anchors;
}

async function main() {
  // 1. Cargar mapas de helpContext.js
  const { MODAL_HELP_MAP, SUBPANE_HELP_MAP, PANE_HELP_MAP, VIEW_HELP_MAP } = await import(
    pathToFileURL(HELP_CTX_PATH).href
  );

  // 2. Auditar paridad DOM de parciales HTML vs helpContext.js
  const partialFiles = fs.readdirSync(path.join(ROOT_DIR, 'public/partials')).map((f) =>
    path.join(ROOT_DIR, 'public/partials', f)
  );

  const foundViews = new Set();
  const foundPanes = new Set();
  const foundSubpanes = new Set();
  const foundModals = new Set();

  for (const pf of partialFiles) {
    const html = fs.readFileSync(pf, 'utf8');
    for (const m of html.matchAll(/class="[^"]*\bapp-view\b[^"]*"[^>]*\bid="(view-[^"]+)"|\bid="(view-[^"]+)"[^>]*class="[^"]*\bapp-view\b/gi)) {
      foundViews.add(m[1] || m[2]);
    }
    for (const m of html.matchAll(/\bid="(pane-[^"]+)"/g)) {
      foundPanes.add(m[1]);
    }
    for (const m of html.matchAll(
      /\bid="(it-pane-[^"]+|subpane-[^"]+|tab-company-(?:fiscal|address|payroll)|tab-settlement-(?:single|batch|all)|pill-tax-(?:art30|art94|limits))"/g
    )) {
      foundSubpanes.add(m[1]);
    }
    for (const m of html.matchAll(/<div[^>]*\bclass="[^"]*\bmodal(?!-)[^"]*"[^>]*\bid="(modal-[^"]+)"/gi)) {
      foundModals.add(m[1]);
    }
  }

  for (const v of foundViews) {
    if (!VIEW_HELP_MAP[v]) errors.push(`Vista HTML no mapeada en VIEW_HELP_MAP: #${v}`);
  }
  for (const p of foundPanes) {
    if (!PANE_HELP_MAP[p]) errors.push(`Pane HTML no mapeado en PANE_HELP_MAP: #${p}`);
  }
  const subIds = new Set(SUBPANE_HELP_MAP.map((s) => s.id));
  for (const s of foundSubpanes) {
    if (!subIds.has(s)) errors.push(`Subpane/tab HTML no mapeado en SUBPANE_HELP_MAP: #${s}`);
  }
  for (const mod of foundModals) {
    if (!MODAL_HELP_MAP[mod]) errors.push(`Modal HTML no mapeado en MODAL_HELP_MAP: #${mod}`);
  }

  // 3. Indexar archivos Markdown y sus anclas
  const mdFiles = walk(MANUAL_DIR, '.md');
  const mdMap = new Map();
  for (const f of mdFiles) {
    const rel = path.relative(MANUAL_DIR, f).replace(/\\/g, '/').replace(/\.md$/i, '');
    const content = fs.readFileSync(f, 'utf8');
    mdMap.set(rel, { file: f, content, anchors: collectAnchors(content) });
  }

  function validateTarget(relWithHash, origin) {
    if (!relWithHash) return;
    const [rawPath, hash] = relWithHash.split('#');
    const normPath = rawPath.replace(/^\/+/, '');
    const entry = mdMap.get(normPath);
    if (!entry) {
      errors.push(`[${origin}] Ruta inexistente en ManualUsuario: "${relWithHash}"`);
      return;
    }
    if (hash && !entry.anchors.has(hash)) {
      errors.push(`[${origin}] Ancla "#${hash}" no declarada como {#${hash}} en ${normPath}.md`);
    }
  }

  // Validar todas las rutas de helpContext.js
  for (const [k, v] of Object.entries(VIEW_HELP_MAP)) validateTarget(v.path, `VIEW_HELP_MAP.${k}`);
  for (const [k, v] of Object.entries(PANE_HELP_MAP)) validateTarget(v.path, `PANE_HELP_MAP.${k}`);
  for (const s of SUBPANE_HELP_MAP) validateTarget(s.path, `SUBPANE_HELP_MAP.${s.id}`);
  for (const [k, v] of Object.entries(MODAL_HELP_MAP)) {
    validateTarget(v.path, `MODAL_HELP_MAP.${k}`);
    if (v.tabs) {
      for (const [tk, tv] of Object.entries(v.tabs)) {
        validateTarget(tv.path, `MODAL_HELP_MAP.${k}.tabs.${tk}`);
      }
    }
  }

  // Validar data-manual-path en app.html y partials
  const htmlFiles = [path.join(ROOT_DIR, 'public/app.html'), ...partialFiles];
  for (const hf of htmlFiles) {
    const txt = fs.readFileSync(hf, 'utf8');
    for (const m of txt.matchAll(/data-manual-path="([^"]+)"/g)) {
      validateTarget(m[1], `data-manual-path en ${path.basename(hf)}`);
    }
  }

  // 4. Validar imágenes y cobertura por archivo Markdown
  let buttonRefs = 0;
  let screenRefs = 0;
  for (const [rel, info] of mdMap.entries()) {
    const imgs = [...info.content.matchAll(/!\[[^\]]*\]\((\/img\/[^)]+)\)/g)].map((m) => m[1]);
    for (const imgPath of imgs) {
      const absImg = path.join(MANUAL_DIR, 'public', imgPath.replace(/^\//, ''));
      if (!fs.existsSync(absImg)) {
        errors.push(`[${rel}.md] Imagen inexistente: ${imgPath}`);
      } else if (fs.statSync(absImg).size <= 0) {
        errors.push(`[${rel}.md] Imagen vacía (0 bytes): ${imgPath}`);
      }
      if (imgPath.startsWith('/img/buttons/')) buttonRefs++;
      if (imgPath.startsWith('/img/screens/')) screenRefs++;
    }

    const isOperational = !rel.startsWith('08-referencia/') && rel !== 'index';
    if (isOperational) {
      const hasScreen = imgs.some((i) => i.startsWith('/img/screens/'));
      if (!hasScreen) errors.push(`[${rel}.md] Falta captura panorámica /img/screens/...`);
      if (rel !== '01-primeros-pasos/mi-cuenta') {
        const hasBtn = imgs.some((i) => i.startsWith('/img/buttons/'));
        if (!hasBtn) errors.push(`[${rel}.md] Falta referencia con imagen real /img/buttons/...`);
      }
    }

    // 4B. Lenguaje orientado al usuario final (0 IDs #... visibles, 0 columnas ID, 0 tecnicismos internos)
    const lines = info.content.split(/\r?\n/);
    lines.forEach((line, idx) => {
      const noAnchorsOrUrls = line.replace(/\{#[a-zA-Z0-9_-]+\}/g, '').replace(/\]\([^)]*\)/g, ']');
      const noHeadingHashes = noAnchorsOrUrls.replace(/^\s{0,3}#{1,6}\s+/, '');
      for (const hm of noHeadingHashes.matchAll(/#[a-zA-Z][a-zA-Z0-9_-]{2,}/g)) {
        errors.push(`[${rel}.md:${idx + 1}] Identificador técnico visible prohibido: ${hm[0]}`);
      }
      if (/^\s*\|/.test(line)) {
        const cells = line
          .trim()
          .slice(1, -1)
          .split('|')
          .map((c) => c.trim());
        if (cells.some((c) => /^(?:ID|ID\s*\/\s*Tipo|Identificador DOM)$/i.test(c))) {
          errors.push(`[${rel}.md:${idx + 1}] Columna técnica de ID prohibida en tabla`);
        }
      }
      if (/\(\s*\)/.test(noAnchorsOrUrls)) {
        errors.push(`[${rel}.md:${idx + 1}] Paréntesis vacíos residuales "()"`);
      }
      if (/(?:POST|PUT|PATCH|DELETE)\s+\/api\/v1\/|\b(?:incomeTaxTreatment|calculationOrder|formulaExplanation|employee_other_incomes|Identificador DOM)\b/.test(noAnchorsOrUrls)) {
        errors.push(`[${rel}.md:${idx + 1}] Tecnicismo interno expuesto al usuario final`);
      }
    });
  }

  // 4C. Verificación opcional sobre el HTML compilado en .vitepress/dist (--check-dist)
  let distPagesChecked = 0;
  if (process.argv.includes('--check-dist')) {
    const distDir = path.join(MANUAL_DIR, '.vitepress/dist');
    if (!fs.existsSync(distDir)) {
      errors.push('Falta .vitepress/dist para --check-dist (ejecutá npm run docs:build primero).');
    } else {
      const stack = [distDir];
      while (stack.length) {
        const cur = stack.pop();
        for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
          const full = path.join(cur, entry.name);
          if (entry.isDirectory()) stack.push(full);
          else if (entry.name.endsWith('.html')) {
            distPagesChecked++;
            const html = fs.readFileSync(full, 'utf8');
            const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
            const scope = (mainMatch ? mainMatch[1] : html)
              .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
              .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
              .replace(/<[^>]+>/g, ' ')
              .replace(/&[a-z0-9#]+;/gi, ' ');
            const relHtml = path.relative(distDir, full).replace(/\\/g, '/');
            for (const m of scope.matchAll(/#[a-zA-Z][a-zA-Z0-9_-]{2,}/g)) {
              errors.push(`[dist/${relHtml}] Identificador visible en HTML compilado: ${m[0]}`);
            }
          }
        }
      }
    }
  }

  // 5. Resumen
  console.log(`=== AUDITORÍA MANUAL Y CONTEXTO ===`);
  console.log(`Vistas DOM mapeadas: ${foundViews.size} | Panes: ${foundPanes.size} | Subpanes: ${foundSubpanes.size} | Modales: ${foundModals.size}`);
  console.log(`Archivos Markdown: ${mdFiles.length}`);
  console.log(`Referencias verificadas -> Botones PNG: ${buttonRefs} | Capturas pantalla: ${screenRefs}`);
  if (process.argv.includes('--check-dist')) {
    console.log(`HTML compilados verificados (--check-dist): ${distPagesChecked}`);
  }
  if (warnings.length) {
    console.warn(`Advertencias (${warnings.length}):\n - ` + warnings.join('\n - '));
  }
  if (errors.length) {
    console.error(`ERRORES (${errors.length}):\n - ` + errors.join('\n - '));
    process.exit(1);
  }
  console.log(`AUDITORÍA 100% APROBADA (0 errores).`);
}

main().catch((err) => {
  console.error('Error fatal en auditoría:', err);
  process.exit(1);
});
