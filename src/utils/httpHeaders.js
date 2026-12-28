const SAFE_INLINE_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

/**
 * Construye un header HTTP Content-Disposition seguro (RFC 5987).
 * - Sanitiza caracteres de control, comillas, backslashes y punto y coma.
 * - Incluye fallback ASCII + filename*=UTF-8'' para nombres con acentos/ñ.
 * - Fuerza `attachment` si el MIME no es PDF ni imagen segura.
 */
export function buildContentDisposition(mode = 'attachment', fileName = 'archivo', mimeType = '') {
  const cleanMime = String(mimeType || '').split(';')[0].trim().toLowerCase();
  const effectiveMode =
    mode === 'inline' && SAFE_INLINE_MIMES.has(cleanMime) ? 'inline' : 'attachment';

  const stripped = String(fileName || 'archivo')
    .replace(/[\x00-\x1f\x7f"\\;]/g, '_')
    .trim() || 'archivo';

  const asciiFallback = stripped
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e]/g, '_')
    .slice(0, 180) || 'archivo';

  const encoded = encodeURIComponent(stripped)
    .replace(/['()]/g, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`)
    .replace(/\*/g, '%2A');

  return `${effectiveMode}; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}
