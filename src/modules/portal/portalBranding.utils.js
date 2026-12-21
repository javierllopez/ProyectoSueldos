export const BRANDING_PRESETS = Object.freeze({
  copper_slate: Object.freeze({
    key: 'copper_slate',
    label: 'Copper Slate',
    primaryColor: '#b45309',
    headerBgColor: '#2c1508',
    headerStyle: 'gradient',
    surfaceBgColor: '#f8fafc',
    fontPreset: 'modern_jakarta',
    borderRadius: 'md',
  }),
  corporate_blue: Object.freeze({
    key: 'corporate_blue',
    label: 'Azul Corporativo',
    primaryColor: '#1d4ed8',
    headerBgColor: '#0f172a',
    headerStyle: 'gradient',
    surfaceBgColor: '#f8fafc',
    fontPreset: 'modern_jakarta',
    borderRadius: 'md',
  }),
  emerald_health: Object.freeze({
    key: 'emerald_health',
    label: 'Esmeralda Salud',
    primaryColor: '#047857',
    headerBgColor: '#064e3b',
    headerStyle: 'gradient',
    surfaceBgColor: '#f0fdf4',
    fontPreset: 'geometric_dm',
    borderRadius: 'lg',
  }),
  slate_noir: Object.freeze({
    key: 'slate_noir',
    label: 'Pizarra Nocturna',
    primaryColor: '#334155',
    headerBgColor: '#0f172a',
    headerStyle: 'solid',
    surfaceBgColor: '#f1f5f9',
    fontPreset: 'system_native',
    borderRadius: 'sm',
  }),
  burgundy_classic: Object.freeze({
    key: 'burgundy_classic',
    label: 'Borgoña Clásico',
    primaryColor: '#9f1239',
    headerBgColor: '#4c0519',
    headerStyle: 'gradient',
    surfaceBgColor: '#fff1f2',
    fontPreset: 'classic_serif',
    borderRadius: 'md',
  }),
});

export const FONT_PRESETS = Object.freeze(['modern_jakarta', 'geometric_dm', 'classic_serif', 'system_native']);
export const BORDER_RADII = Object.freeze(['sm', 'md', 'lg']);
export const HEADER_STYLES = Object.freeze(['gradient', 'solid']);
export const PRESET_KEYS = Object.freeze([...Object.keys(BRANDING_PRESETS), 'custom']);

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export const DEFAULT_PORTAL_BRANDING = Object.freeze({
  presetKey: 'copper_slate',
  primaryColor: '#b45309',
  headerBgColor: '#2c1508',
  headerStyle: 'gradient',
  surfaceBgColor: '#f8fafc',
  fontPreset: 'modern_jakarta',
  borderRadius: 'md',
  portalTitle: 'Portal del Personal',
  portalSubtitle: 'Autogestión de recibos, notificaciones y documentación',
  showCompanyNameWithLogo: true,
});

function safeHex(val, fallback) {
  const s = String(val || '').trim();
  return HEX_COLOR_RE.test(s) ? s.toLowerCase() : fallback;
}

/**
 * Normaliza y sanea cualquier JSON almacenado de branding contra enums y regex #RRGGBB.
 * Garantiza cero CSS crudo o valores fuera de contrato.
 */
export function normalizePortalBranding(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const presetKey = PRESET_KEYS.includes(src.presetKey) ? src.presetKey : DEFAULT_PORTAL_BRANDING.presetKey;
  const headerStyle = HEADER_STYLES.includes(src.headerStyle) ? src.headerStyle : DEFAULT_PORTAL_BRANDING.headerStyle;
  const fontPreset = FONT_PRESETS.includes(src.fontPreset) ? src.fontPreset : DEFAULT_PORTAL_BRANDING.fontPreset;
  const borderRadius = BORDER_RADII.includes(src.borderRadius) ? src.borderRadius : DEFAULT_PORTAL_BRANDING.borderRadius;

  const titleRaw = typeof src.portalTitle === 'string' ? src.portalTitle.trim() : '';
  const subtitleRaw = typeof src.portalSubtitle === 'string' ? src.portalSubtitle.trim() : '';

  return {
    presetKey,
    primaryColor: safeHex(src.primaryColor, DEFAULT_PORTAL_BRANDING.primaryColor),
    headerBgColor: safeHex(src.headerBgColor, DEFAULT_PORTAL_BRANDING.headerBgColor),
    headerStyle,
    surfaceBgColor: safeHex(src.surfaceBgColor, DEFAULT_PORTAL_BRANDING.surfaceBgColor),
    fontPreset,
    borderRadius,
    portalTitle: titleRaw ? titleRaw.slice(0, 60) : DEFAULT_PORTAL_BRANDING.portalTitle,
    portalSubtitle:
      typeof src.portalSubtitle === 'string' ? subtitleRaw.slice(0, 120) : DEFAULT_PORTAL_BRANDING.portalSubtitle,
    showCompanyNameWithLogo:
      typeof src.showCompanyNameWithLogo === 'boolean'
        ? src.showCompanyNameWithLogo
        : DEFAULT_PORTAL_BRANDING.showCompanyNameWithLogo,
  };
}

export function formatBrandingResponse(cfg, companyName = null) {
  return {
    ...normalizePortalBranding(cfg?.brandingJson),
    hasLogo: Boolean(cfg?.logoStoredPath),
    logoMimeType: cfg?.logoMimeType || null,
    logoHashSha256: cfg?.logoHashSha256 || null,
    companyName: companyName || null,
  };
}

