import sanitizeHtml from 'sanitize-html';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SAFE_COLOR_REGEX = /^(#[0-9a-fA-F]{3,6}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\))$/;
const SAFE_ALIGN_REGEX = /^(left|center|right|justify)$/;
const SAFE_FONT_SIZE_REGEX = /^\d{1,2}(\.\d+)?(px|rem|em)$/;

/**
 * Sanitiza el HTML enriquecido del compositor Quill 2 para prevenir XSS (Ley 25.326).
 * Solo permite imágenes internas referenciadas mediante data-media-id (UUID).
 */
export function sanitizeNotificationHtml(rawHtml) {
  if (!rawHtml || typeof rawHtml !== 'string') return '';

  return sanitizeHtml(rawHtml, {
    allowedTags: [
      'h1', 'h2', 'h3', 'h4', 'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's',
      'blockquote', 'ul', 'ol', 'li', 'span', 'div', 'a', 'img',
    ],
    allowedAttributes: {
      '*': ['class', 'style'],
      a: ['href', 'target', 'rel'],
      img: ['data-media-id', 'alt', 'class', 'style'],
    },
    allowedClasses: {
      '*': [/^ql-align-(left|center|right|justify)$/, /^ql-size-(small|large|huge)$/, /^ql-indent-[1-8]$/, /^ep-notif-inline-img$/],
    },
    allowedStyles: {
      '*': {
        color: [SAFE_COLOR_REGEX],
        'background-color': [SAFE_COLOR_REGEX],
        'text-align': [SAFE_ALIGN_REGEX],
        'font-size': [SAFE_FONT_SIZE_REGEX],
      },
      img: {
        width: [/^\d{1,3}%$/],
        'max-width': [/^100%$/],
      },
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesByTag: {
      a: ['http', 'https', 'mailto'],
      img: [],
    },
    exclusiveFilter(frame) {
      if (frame.tag === 'img') {
        const mediaId = String(frame.attribs?.['data-media-id'] || '').trim();
        return !UUID_REGEX.test(mediaId);
      }
      return false;
    },
    transformTags: {
      a: (tagName, attribs) => ({
        tagName,
        attribs: {
          ...attribs,
          target: '_blank',
          rel: 'noopener noreferrer',
        },
      }),
      img: (tagName, attribs) => ({
        tagName,
        attribs: {
          'data-media-id': String(attribs['data-media-id'] || '').trim(),
          alt: String(attribs.alt || 'Imagen del comunicado').slice(0, 200),
          class: 'ep-notif-inline-img',
        },
      }),
    },
  });
}

export function extractMediaIdsFromHtml(sanitizedHtml) {
  if (!sanitizedHtml || typeof sanitizedHtml !== 'string') return [];
  const ids = new Set();
  const re = /data-media-id="([0-9a-f-]{36})"/gi;
  let m;
  while ((m = re.exec(sanitizedHtml)) !== null) {
    ids.add(m[1]);
  }
  return [...ids];
}

export function htmlToPlainTextSummary(html, maxLen = 500) {
  const plain = sanitizeHtml(String(html || ''), { allowedTags: [], allowedAttributes: {} })
    .replace(/\s+/g, ' ')
    .trim();
  return plain.slice(0, maxLen);
}
