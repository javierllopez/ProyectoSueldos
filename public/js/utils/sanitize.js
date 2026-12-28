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

/**
 * Sanitizador HTML enriquecido centralizado (defensa en profundidad XSS — MED-13).
 * Elimina tags peligrosos (incluyendo meta, form, svg), valida href/src y fuerza
 * rel="noopener noreferrer" en enlaces externos.
 */
export function sanitizeRichHtml(rawHtml) {
  if (!rawHtml) return '';
  const doc = new DOMParser().parseFromString(String(rawHtml), 'text/html');
  doc.querySelectorAll('script,style,iframe,object,embed,meta,form,svg,base,link,textarea,input,button').forEach((n) => n.remove());

  const isSafeHref = (val) => {
    const clean = String(val || '').trim();
    if (!clean) return false;
    return /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(clean);
  };
  const isSafeImgSrc = (val) => {
    const clean = String(val || '').trim();
    if (!clean) return false;
    return /^(https?:\/\/|\/(?!\/)|blob:)/i.test(clean) || /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(clean);
  };

  doc.querySelectorAll('*').forEach((el) => {
    const tag = el.tagName.toLowerCase();
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on') || name === 'srcdoc' || name === 'formaction') {
        el.removeAttribute(attr.name);
        continue;
      }
      if (name === 'href') {
        if (!isSafeHref(attr.value)) el.removeAttribute(attr.name);
        continue;
      }
      if (name === 'src') {
        if (tag !== 'img' || !isSafeImgSrc(attr.value)) {
          el.removeAttribute(attr.name);
        }
        continue;
      }
      if (name === 'style') {
        const lowerStyle = String(attr.value || '').toLowerCase();
        if (/expression\s*\(|javascript:|url\s*\(|@import|behavior\s*:/i.test(lowerStyle)) {
          el.removeAttribute(attr.name);
        }
      }
    }
    if (tag === 'a' && el.hasAttribute('href')) {
      el.setAttribute('target', '_blank');
      el.setAttribute('rel', 'noopener noreferrer');
    }
  });

  return doc.body.innerHTML;
}
