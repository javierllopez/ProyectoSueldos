/**
 * public/js/utils/lazyVendor.js
 * Carga bajo demanda y deduplicada de librerías vendor pesadas (ALT-21):
 * - xlsx (~861 KB)
 * - apexcharts (~527 KB)
 * - quill (~204 KB + CSS)
 */

const _scriptPromises = new Map();
const _stylePromises = new Map();

function loadScriptOnce(src) {
  if (_scriptPromises.has(src)) return _scriptPromises.get(src);
  const existing = document.querySelector(`script[src="${src}"]`);
  if (existing && existing.dataset.loaded === '1') {
    return Promise.resolve();
  }
  const p = new Promise((resolve, reject) => {
    const el = existing || document.createElement('script');
    if (!existing) {
      el.src = src;
      el.async = true;
    }
    el.addEventListener(
      'load',
      () => {
        el.dataset.loaded = '1';
        resolve();
      },
      { once: true }
    );
    el.addEventListener(
      'error',
      () => {
        _scriptPromises.delete(src);
        reject(new Error(`No se pudo cargar el recurso ${src}`));
      },
      { once: true }
    );
    if (!existing) document.head.appendChild(el);
  });
  _scriptPromises.set(src, p);
  return p;
}

function loadStyleOnce(href) {
  if (_stylePromises.has(href)) return _stylePromises.get(href);
  const existing = document.querySelector(`link[rel="stylesheet"][href="${href}"]`);
  if (existing) {
    const resolved = Promise.resolve();
    _stylePromises.set(href, resolved);
    return resolved;
  }
  const p = new Promise((resolve, reject) => {
    const el = document.createElement('link');
    el.rel = 'stylesheet';
    el.href = href;
    el.addEventListener('load', () => resolve(), { once: true });
    el.addEventListener(
      'error',
      () => {
        _stylePromises.delete(href);
        reject(new Error(`No se pudo cargar la hoja de estilo ${href}`));
      },
      { once: true }
    );
    document.head.appendChild(el);
  });
  _stylePromises.set(href, p);
  return p;
}

export async function ensureXlsx() {
  if (window.XLSX) return window.XLSX;
  await loadScriptOnce('/vendor/xlsx/xlsx.full.min.js');
  if (!window.XLSX) {
    throw new Error('No se pudo inicializar la librería Excel (XLSX).');
  }
  return window.XLSX;
}

export async function ensureApexCharts() {
  if (window.ApexCharts) return window.ApexCharts;
  await loadScriptOnce('/vendor/tabler/libs/apexcharts/dist/apexcharts.min.js');
  if (!window.ApexCharts) {
    throw new Error('No se pudo inicializar la librería de gráficos (ApexCharts).');
  }
  return window.ApexCharts;
}

export async function ensureQuill() {
  await loadStyleOnce('/vendor/quill/quill.snow.css');
  if (window.Quill) return window.Quill;
  await loadScriptOnce('/vendor/quill/quill.js');
  if (!window.Quill) {
    throw new Error('No se pudo inicializar el editor enriquecido (Quill).');
  }
  return window.Quill;
}
