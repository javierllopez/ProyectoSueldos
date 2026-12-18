/**
 * public/js/utils/sanitize.js
 * Utilidades centralizadas de sanitización HTML / XSS y validación de URLs embebidas.
 */

const RAW_HTML_BRAND = Symbol('RAW_HTML');

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function rawHtml(str) {
  return {
    [RAW_HTML_BRAND]: true,
    value: str === null || str === undefined ? '' : String(str),
  };
}

export function html(strings, ...values) {
  let out = '';
  for (let i = 0; i < strings.length; i += 1) {
    out += strings[i];
    if (i < values.length) {
      const v = values[i];
      if (v && typeof v === 'object' && v[RAW_HTML_BRAND]) {
        out += v.value;
      } else if (Array.isArray(v)) {
        out += v
          .map((item) =>
            item && typeof item === 'object' && item[RAW_HTML_BRAND] ? item.value : escapeHtml(item)
          )
          .join('');
      } else {
        out += escapeHtml(v);
      }
    }
  }
  return out;
}

export function sanitizeImageUrl(url) {
  if (!url) return '';
  const clean = String(url).trim();
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(clean)) {
    return clean;
  }
  if (/^\/[A-Za-z0-9_./-]+$/.test(clean)) {
    return clean;
  }
  return '';
}
