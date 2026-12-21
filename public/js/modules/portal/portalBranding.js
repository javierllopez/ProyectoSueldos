import { apiRequest, apiRequestBlob, showToast } from '../../api.js?v=2.2';
import { escapeHtml } from '../../utils/sanitize.js?v=sanitize-1.0';
import { withSubmitLock } from '../../utils/helpers.js?v=helpers-2.1';

const PRESETS = {
  copper_slate: {
    presetKey: 'copper_slate',
    primaryColor: '#b45309',
    headerBgColor: '#2c1508',
    headerStyle: 'gradient',
    surfaceBgColor: '#f8fafc',
    fontPreset: 'modern_jakarta',
    borderRadius: 'md',
  },
  corporate_blue: {
    presetKey: 'corporate_blue',
    primaryColor: '#1d4ed8',
    headerBgColor: '#0f172a',
    headerStyle: 'gradient',
    surfaceBgColor: '#f8fafc',
    fontPreset: 'modern_jakarta',
    borderRadius: 'md',
  },
  emerald_health: {
    presetKey: 'emerald_health',
    primaryColor: '#047857',
    headerBgColor: '#064e3b',
    headerStyle: 'gradient',
    surfaceBgColor: '#f0fdf4',
    fontPreset: 'geometric_dm',
    borderRadius: 'lg',
  },
  slate_noir: {
    presetKey: 'slate_noir',
    primaryColor: '#334155',
    headerBgColor: '#0f172a',
    headerStyle: 'solid',
    surfaceBgColor: '#f1f5f9',
    fontPreset: 'system_native',
    borderRadius: 'sm',
  },
  burgundy_classic: {
    presetKey: 'burgundy_classic',
    primaryColor: '#9f1239',
    headerBgColor: '#4c0519',
    headerStyle: 'gradient',
    surfaceBgColor: '#fff1f2',
    fontPreset: 'classic_serif',
    borderRadius: 'md',
  },
};

const RADIUS_MAP = {
  sm: { card: '6px', btn: '4px' },
  md: { card: '12px', btn: '8px' },
  lg: { card: '16px', btn: '12px' },
};

const FONT_MAP = {
  modern_jakarta: { heading: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif", body: "'Inter', system-ui, sans-serif" },
  geometric_dm: { heading: "'DM Sans', 'Inter', system-ui, sans-serif", body: "'Inter', system-ui, sans-serif" },
  classic_serif: { heading: "'Merriweather', Georgia, serif", body: "'Inter', system-ui, sans-serif" },
  system_native: { heading: 'system-ui, -apple-system, sans-serif', body: 'system-ui, -apple-system, sans-serif' },
};

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function hexToRgb(hex) {
  const clean = HEX_RE.test(hex) ? hex.slice(1) : 'b45309';
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function relativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const norm = [r, g, b].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * norm[0] + 0.7152 * norm[1] + 0.0722 * norm[2];
}

function contrastRatio(hex1, hex2) {
  const l1 = relativeLuminance(hex1);
  const l2 = relativeLuminance(hex2);
  const light = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (light + 0.05) / (dark + 0.05);
}

function pickReadableTextColor(bgHex) {
  const whiteRatio = contrastRatio(bgHex, '#ffffff');
  const darkRatio = contrastRatio(bgHex, '#0f172a');
  if (whiteRatio >= darkRatio) return { color: '#ffffff', ratio: whiteRatio, adjusted: whiteRatio < 4.5 };
  return { color: '#0f172a', ratio: darkRatio, adjusted: false, usedDark: true };
}

function lightenHex(hex, amount = 0.16) {
  const { r, g, b } = hexToRgb(hex);
  const mix = (c) => Math.min(255, Math.round(c + (255 - c) * amount));
  return `#${[mix(r), mix(g), mix(b)].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

let _brandingLogoBlobUrl = null;
let _currentPresetKey = 'copper_slate';

function revokeBrandingLogoUrl() {
  if (_brandingLogoBlobUrl) {
    try { URL.revokeObjectURL(_brandingLogoBlobUrl); } catch {}
    _brandingLogoBlobUrl = null;
  }
}

function renderWcagBadge(elId, bgHex) {
  const el = document.getElementById(elId);
  if (!el || !HEX_RE.test(bgHex)) return;
  const whiteRatio = contrastRatio(bgHex, '#ffffff');
  const best = pickReadableTextColor(bgHex);
  if (whiteRatio >= 4.5) {
    el.innerHTML = `<span class="badge bg-success-lt text-success">✓ ${whiteRatio.toFixed(1)}:1 AA</span>`;
  } else {
    el.innerHTML = `<span class="badge bg-warning-lt text-warning">⚠ Texto oscuro (${best.ratio.toFixed(1)}:1)</span>`;
  }
}

export function registerPortalBranding(proto) {
  proto.isPortalBrandingEditable = function () {
    const r = this.user?.role || this.activeCompany?.role || '';
    return r === 'OWNER' || r === 'ADMIN';
  };

  proto.getPortalBrandingFormValues = function () {
    const p = document.getElementById('portal-brand-primary')?.value.trim() || '#b45309';
    const h = document.getElementById('portal-brand-header-bg')?.value.trim() || '#2c1508';
    const s = document.getElementById('portal-brand-surface')?.value.trim() || '#f8fafc';
    return {
      presetKey: _currentPresetKey || 'custom',
      primaryColor: HEX_RE.test(p) ? p.toLowerCase() : '#b45309',
      headerBgColor: HEX_RE.test(h) ? h.toLowerCase() : '#2c1508',
      headerStyle: document.getElementById('portal-brand-header-style')?.value || 'gradient',
      surfaceBgColor: HEX_RE.test(s) ? s.toLowerCase() : '#f8fafc',
      fontPreset: document.getElementById('portal-brand-font')?.value || 'modern_jakarta',
      borderRadius: document.getElementById('portal-brand-radius')?.value || 'md',
      portalTitle: document.getElementById('portal-brand-title')?.value.trim() || 'Portal del Personal',
      portalSubtitle: document.getElementById('portal-brand-subtitle')?.value.trim() || '',
      showCompanyNameWithLogo: Boolean(document.getElementById('portal-brand-show-name')?.checked),
    };
  };

  proto.populatePortalBrandingForm = function (b) {
    _currentPresetKey = b.presetKey || 'copper_slate';
    const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
    setVal('portal-brand-primary', b.primaryColor);
    setVal('portal-brand-primary-picker', b.primaryColor);
    setVal('portal-brand-header-bg', b.headerBgColor);
    setVal('portal-brand-header-bg-picker', b.headerBgColor);
    setVal('portal-brand-surface', b.surfaceBgColor);
    setVal('portal-brand-surface-picker', b.surfaceBgColor);
    setVal('portal-brand-header-style', b.headerStyle);
    setVal('portal-brand-font', b.fontPreset);
    setVal('portal-brand-radius', b.borderRadius);
    setVal('portal-brand-title', b.portalTitle || 'Portal del Personal');
    setVal('portal-brand-subtitle', b.portalSubtitle || '');
    const chk = document.getElementById('portal-brand-show-name');
    if (chk) chk.checked = b.showCompanyNameWithLogo !== false;

    document.querySelectorAll('#portal-brand-presets .port-brand-preset-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.preset === _currentPresetKey);
    });
    this.updatePortalBrandingPreview();
  };

  proto.updatePortalBrandingPreview = function () {
    const v = this.getPortalBrandingFormValues();
    const primaryText = pickReadableTextColor(v.primaryColor).color;
    const headerText = pickReadableTextColor(v.headerBgColor).color;
    const headerEnd = lightenHex(v.headerBgColor, 0.16);
    const radii = RADIUS_MAP[v.borderRadius] || RADIUS_MAP.md;
    const fonts = FONT_MAP[v.fontPreset] || FONT_MAP.modern_jakarta;

    renderWcagBadge('portal-brand-wcag-primary', v.primaryColor);
    renderWcagBadge('portal-brand-wcag-header', v.headerBgColor);

    const headerEl = document.getElementById('portal-brand-prev-header');
    if (headerEl) {
      headerEl.style.background =
        v.headerStyle === 'solid'
          ? v.headerBgColor
          : `linear-gradient(135deg, ${v.headerBgColor} 0%, ${headerEnd} 100%)`;
      headerEl.style.color = headerText;
    }

    const bodyEl = document.getElementById('portal-brand-prev-body');
    if (bodyEl) {
      bodyEl.style.background = v.surfaceBgColor;
      bodyEl.style.fontFamily = fonts.body;
    }

    const titleEl = document.getElementById('portal-brand-prev-title');
    if (titleEl) {
      titleEl.textContent = v.portalTitle || 'Portal del Personal';
      titleEl.style.fontFamily = fonts.heading;
    }

    const compEl = document.getElementById('portal-brand-prev-company');
    if (compEl) {
      compEl.textContent = this.activeCompany?.name || 'Empresa Demo S.A.';
      compEl.classList.toggle('d-none', Boolean(_brandingLogoBlobUrl) && !v.showCompanyNameWithLogo);
    }

    const activeTab = document.getElementById('portal-brand-prev-tab-active');
    if (activeTab) {
      activeTab.style.background = v.primaryColor;
      activeTab.style.borderColor = v.primaryColor;
      activeTab.style.color = primaryText;
      activeTab.style.borderRadius = radii.btn;
    }

    const cardEl = document.getElementById('portal-brand-prev-card');
    if (cardEl) cardEl.style.borderRadius = radii.card;

    const ctaEl = document.getElementById('portal-brand-prev-cta');
    if (ctaEl) {
      ctaEl.style.background = v.primaryColor;
      ctaEl.style.color = primaryText;
      ctaEl.style.borderRadius = radii.btn;
    }

    const subNote = document.getElementById('portal-brand-prev-subtitle-note');
    if (subNote) subNote.textContent = v.portalSubtitle || '';

    const hasLogo = Boolean(_brandingLogoBlobUrl);
    const prevLogo = document.getElementById('portal-brand-prev-logo');
    const prevMono = document.getElementById('portal-brand-prev-monogram');
    if (prevLogo) {
      prevLogo.classList.toggle('d-none', !hasLogo);
      if (hasLogo) prevLogo.src = _brandingLogoBlobUrl;
    }
    prevMono?.classList.toggle('d-none', hasLogo);

    const shareEl = document.getElementById('portal-brand-share-url');
    if (shareEl && this.activeCompany?.id) {
      shareEl.textContent = `${window.location.origin}/portal.html?c=${this.activeCompany.id}`;
    }
  };

  proto.applyLogoPreviewState = function (blobUrl) {
    revokeBrandingLogoUrl();
    _brandingLogoBlobUrl = blobUrl || null;
    const img = document.getElementById('portal-brand-logo-img');
    const empty = document.getElementById('portal-brand-logo-empty');
    const delBtn = document.getElementById('btn-portal-brand-logo-delete');
    const editable = this.isPortalBrandingEditable();

    if (img) {
      img.classList.toggle('d-none', !_brandingLogoBlobUrl);
      if (_brandingLogoBlobUrl) img.src = _brandingLogoBlobUrl;
      else img.removeAttribute('src');
    }
    empty?.classList.toggle('d-none', Boolean(_brandingLogoBlobUrl));
    delBtn?.classList.toggle('d-none', !(_brandingLogoBlobUrl && editable));
    this.updatePortalBrandingPreview();
  };

  proto.loadPortalBranding = async function () {
    const editable = this.isPortalBrandingEditable();
    document.getElementById('portal-brand-readonly-alert')?.classList.toggle('d-none', editable);
    document.querySelectorAll('#form-portal-branding input, #form-portal-branding select, #form-portal-branding button').forEach((el) => {
      if (el.id === 'btn-portal-brand-copy-url') return;
      el.disabled = !editable;
    });

    try {
      const res = await apiRequest('/portal-admin/config', { signal: this.getTenantSignal?.() });
      const cfg = res?.data;
      if (!cfg) return;
      if (cfg.branding) this.populatePortalBrandingForm(cfg.branding);

      if (cfg.hasLogo) {
        try {
          const { blob } = await apiRequestBlob('/portal-admin/branding/logo');
          this.applyLogoPreviewState(URL.createObjectURL(blob));
        } catch {
          this.applyLogoPreviewState(null);
        }
      } else {
        this.applyLogoPreviewState(null);
      }
    } catch (err) {
      if (err.name === 'AbortError') return;
      showToast(err.message || 'No se pudo cargar el diseño del Portal', 'danger');
    }
  };

  proto.savePortalBranding = async function () {
    const btn = document.getElementById('btn-portal-save-branding');
    await withSubmitLock(btn, async () => {
      const payload = this.getPortalBrandingFormValues();
      try {
        const res = await apiRequest('/portal-admin/branding', {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        if (res?.data) this.populatePortalBrandingForm(res.data);
        showToast(res?.message || 'Diseño y marca guardados.', 'success');
      } catch (err) {
        showToast(err.message || 'No se pudo guardar el diseño', 'danger');
      }
    });
  };

  proto.uploadPortalBrandingLogoFile = async function (file) {
    if (!file) return;
    const fd = new FormData();
    fd.append('logo', file);
    try {
      showToast('Subiendo logo institucional...', 'info');
      await apiRequest('/portal-admin/branding/logo', { method: 'POST', body: fd });
      const { blob } = await apiRequestBlob('/portal-admin/branding/logo');
      this.applyLogoPreviewState(URL.createObjectURL(blob));
      showToast('Logo institucional actualizado.', 'success');
    } catch (err) {
      showToast(err.message || 'No se pudo subir el logo', 'danger');
    } finally {
      const inp = document.getElementById('portal-brand-logo-input');
      if (inp) inp.value = '';
    }
  };

  proto.deletePortalBrandingLogoAction = async function () {
    if (!confirm('¿Quitar el logo institucional del Portal del Personal?')) return;
    try {
      await apiRequest('/portal-admin/branding/logo', { method: 'DELETE' });
      this.applyLogoPreviewState(null);
      showToast('Logo eliminado correctamente.', 'success');
    } catch (err) {
      showToast(err.message || 'No se pudo eliminar el logo', 'danger');
    }
  };

  proto.resetPortalBrandingAction = async function () {
    if (!confirm('¿Restablecer los colores y tipografía al estilo predeterminado Copper Slate?')) return;
    const btn = document.getElementById('btn-portal-brand-reset');
    await withSubmitLock(btn, async () => {
      try {
        const res = await apiRequest('/portal-admin/branding/reset', {
          method: 'POST',
          body: JSON.stringify({ removeLogo: false }),
        });
        if (res?.data) this.populatePortalBrandingForm(res.data);
        showToast(res?.message || 'Diseño restablecido.', 'success');
      } catch (err) {
        showToast(err.message || 'No se pudo restablecer el diseño', 'danger');
      }
    });
  };

  proto.bindPortalBrandingEvents = function () {
    if (this._portalBrandingBound) return;
    this._portalBrandingBound = true;

    document.querySelectorAll('#portal-brand-presets .port-brand-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = PRESETS[btn.dataset.preset];
        if (!preset) return;
        const cur = this.getPortalBrandingFormValues();
        this.populatePortalBrandingForm({ ...cur, ...preset });
      });
    });

    const pairColor = (textId, pickerId) => {
      const textEl = document.getElementById(textId);
      const pickerEl = document.getElementById(pickerId);
      pickerEl?.addEventListener('input', () => {
        if (textEl) textEl.value = pickerEl.value;
        _currentPresetKey = 'custom';
        document.querySelectorAll('#portal-brand-presets .port-brand-preset-btn').forEach((b) => b.classList.remove('active'));
        this.updatePortalBrandingPreview();
      });
      textEl?.addEventListener('input', () => {
        if (HEX_RE.test(textEl.value.trim()) && pickerEl) pickerEl.value = textEl.value.trim();
        _currentPresetKey = 'custom';
        document.querySelectorAll('#portal-brand-presets .port-brand-preset-btn').forEach((b) => b.classList.remove('active'));
        this.updatePortalBrandingPreview();
      });
    };
    pairColor('portal-brand-primary', 'portal-brand-primary-picker');
    pairColor('portal-brand-header-bg', 'portal-brand-header-bg-picker');
    pairColor('portal-brand-surface', 'portal-brand-surface-picker');

    [
      'portal-brand-header-style',
      'portal-brand-font',
      'portal-brand-radius',
      'portal-brand-title',
      'portal-brand-subtitle',
      'portal-brand-show-name',
    ].forEach((id) => {
      const el = document.getElementById(id);
      el?.addEventListener('input', () => this.updatePortalBrandingPreview());
      el?.addEventListener('change', () => this.updatePortalBrandingPreview());
    });

    document.getElementById('portal-brand-logo-input')?.addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (f) this.uploadPortalBrandingLogoFile(f);
    });
    document.getElementById('btn-portal-brand-logo-delete')?.addEventListener('click', () => this.deletePortalBrandingLogoAction());
    document.getElementById('btn-portal-brand-reset')?.addEventListener('click', () => this.resetPortalBrandingAction());
    document.getElementById('form-portal-branding')?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.savePortalBranding();
    });

    document.getElementById('btn-portal-brand-copy-url')?.addEventListener('click', async () => {
      const url = this.activeCompany?.id
        ? `${window.location.origin}/portal.html?c=${this.activeCompany.id}`
        : `${window.location.origin}/portal.html`;
      try {
        await navigator.clipboard.writeText(url);
        showToast('Enlace con marca copiado al portapapeles.', 'success');
      } catch {
        showToast(`Copiá manualmente: ${escapeHtml(url)}`, 'info');
      }
    });

    document.getElementById('btn-portal-brand-prev-desktop')?.addEventListener('click', () => {
      document.getElementById('btn-portal-brand-prev-desktop')?.classList.add('active');
      document.getElementById('btn-portal-brand-prev-mobile')?.classList.remove('active');
      document.getElementById('portal-brand-preview-frame')?.classList.remove('is-mobile');
    });
    document.getElementById('btn-portal-brand-prev-mobile')?.addEventListener('click', () => {
      document.getElementById('btn-portal-brand-prev-mobile')?.classList.add('active');
      document.getElementById('btn-portal-brand-prev-desktop')?.classList.remove('active');
      document.getElementById('portal-brand-preview-frame')?.classList.add('is-mobile');
    });
  };
}

