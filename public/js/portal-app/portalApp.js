import { escapeHtml, sanitizeRichHtml } from '../utils/sanitize.js?v=sanitize-1.1';
import { bootstrapPortalSession, portalRequest, portalRequestBlob, setPortalToken } from './portalApi.js?v=ep-1.0';

const DOC_TYPE_LABELS = {
  JOB_REQUIRED_DOCUMENT: 'Documentación de Puesto',
  MEDICAL_CERTIFICATE: 'Certificado Médico',
  FAMILY_CERTIFICATE: 'Carga de Familia',
  ADDRESS_PROOF: 'Domicilio',
  BANK_CBU: 'CBU Bancario',
  SIRADIG_SUPPORT: 'Respaldo SiRADIG',
  UNION_AFFILIATION: 'Afiliación Sindical',
  OTHER: 'Otro',
};

const REQ_DOC_STATUS_BADGES = {
  VALID: '<span class="badge bg-success-lt text-success"><i class="ti ti-circle-check me-1"></i>Vigente</span>',
  EXPIRING_SOON: '<span class="badge bg-azure-lt text-azure"><i class="ti ti-clock-exclamation me-1"></i>Por vencer</span>',
  EXPIRED: '<span class="badge bg-danger-lt text-danger"><i class="ti ti-alert-triangle me-1"></i>Vencida</span>',
  MISSING: '<span class="badge bg-warning-lt text-warning"><i class="ti ti-file-alert me-1"></i>No presentada</span>',
  PENDING_REVIEW: '<span class="badge bg-orange-lt text-orange"><i class="ti ti-clock me-1"></i>En revisión por RR.HH.</span>',
};

let _requiredDocsCache = [];

const DOC_STATUS_BADGES = {
  SUBMITTED: '<span class="badge bg-info-lt text-info">Recibido</span>',
  IN_REVIEW: '<span class="badge bg-warning-lt text-warning">En revisión</span>',
  APPROVED: '<span class="badge bg-success-lt text-success">Aprobado</span>',
  OBSERVED: '<span class="badge bg-warning-lt text-warning">Observado</span>',
  REJECTED: '<span class="badge bg-danger-lt text-danger">Rechazado</span>',
};

function fmtMoney(val) {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(val || 0));
}

function fmtDate(val) {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
}

function fmtDateTime(val) {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function showAuthAlert(msg, type = 'danger') {
  const el = document.getElementById('ep-auth-alert');
  if (!el) return;
  el.className = `alert alert-${type}`;
  el.textContent = msg;
}

function hideAuthAlert() {
  document.getElementById('ep-auth-alert')?.classList.add('d-none');
}

function showWorkspaceNotice(msg, type = 'success') {
  const zone = document.getElementById('ep-toast-zone');
  if (!zone) return;
  zone.innerHTML = `<div class="alert alert-${escapeHtml(type)} alert-dismissible fade show mb-0" role="alert">
    ${escapeHtml(msg)}
    <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Cerrar"></button>
  </div>`;
}

function showAuthForm(mode) {
  hideAuthAlert();
  ['login', 'activate', 'forgot', 'reset'].forEach((m) => {
    document.getElementById(`ep-form-${m}`)?.classList.toggle('d-none', m !== mode);
  });
}

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const TYPE_PRIORITY = {
  REMUNERATIVE: 1,
  NON_REMUNERATIVE: 2,
  DEDUCTION: 3,
};

function sortOfficialPayslipItems(items) {
  return (Array.isArray(items) ? items : [])
    .filter((it) => it && it.type !== 'AUXILIARY' && it.type !== 'EMPLOYER_CONTRIBUTION')
    .slice()
    .sort((a, b) => {
      const pA = TYPE_PRIORITY[a.type] || 99;
      const pB = TYPE_PRIORITY[b.type] || 99;
      if (pA !== pB) return pA - pB;
      return String(a.conceptCode || '').localeCompare(String(b.conceptCode || ''), undefined, { numeric: true });
    });
}

const DEFAULT_BRANDING = {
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
};

const BRAND_RADIUS_MAP = {
  sm: { card: '6px', btn: '4px' },
  md: { card: '12px', btn: '8px' },
  lg: { card: '16px', btn: '12px' },
};

const BRAND_FONT_MAP = {
  modern_jakarta: {
    heading: "'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif",
    body: "'Inter', system-ui, -apple-system, sans-serif",
    googleHref: null,
  },
  geometric_dm: {
    heading: "'DM Sans', 'Inter', system-ui, -apple-system, sans-serif",
    body: "'Inter', system-ui, -apple-system, sans-serif",
    googleHref: 'https://fonts.googleapis.com/css2?family=DM+Sans:wght@500;700&display=swap',
  },
  classic_serif: {
    heading: "'Merriweather', Georgia, serif",
    body: "'Inter', system-ui, -apple-system, sans-serif",
    googleHref: 'https://fonts.googleapis.com/css2?family=Merriweather:wght@700&display=swap',
  },
  system_native: {
    heading: 'system-ui, -apple-system, sans-serif',
    body: 'system-ui, -apple-system, sans-serif',
    googleHref: null,
  },
};

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function hexToRgb(hex) {
  const clean = HEX_COLOR_RE.test(hex) ? hex.slice(1) : 'b45309';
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
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function pickReadableText(bgHex) {
  return contrastRatio(bgHex, '#ffffff') >= contrastRatio(bgHex, '#0f172a') ? '#ffffff' : '#0f172a';
}

function mixHex(hex, targetHex, ratio) {
  const a = hexToRgb(hex);
  const b = hexToRgb(targetHex);
  const mix = (c1, c2) => Math.max(0, Math.min(255, Math.round(c1 + (c2 - c1) * ratio)));
  return `#${[mix(a.r, b.r), mix(a.g, b.g), mix(a.b, b.b)].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

let _activeBrandingLogoUrl = null;
let _preLoginBrandingCompanyId = null;

function revokeBrandingLogoUrl() {
  if (_activeBrandingLogoUrl && _activeBrandingLogoUrl.startsWith('blob:')) {
    try { URL.revokeObjectURL(_activeBrandingLogoUrl); } catch {}
  }
  _activeBrandingLogoUrl = null;
}

function ensureDynamicFontLink(googleHref) {
  const existing = document.getElementById('ep-dynamic-font');
  if (!googleHref) {
    existing?.remove();
    return;
  }
  if (existing && existing.getAttribute('href') === googleHref) return;
  const link = existing || document.createElement('link');
  link.id = 'ep-dynamic-font';
  link.rel = 'stylesheet';
  link.href = googleHref;
  if (!existing) document.head.appendChild(link);
}

function setLogoElements(logoUrl, showCompanyWithLogo) {
  const pairs = [
    ['ep-auth-brand-logo', 'ep-auth-brand-monogram'],
    ['ep-top-brand-logo', 'ep-top-brand-monogram'],
  ];
  for (const [imgId, monoId] of pairs) {
    const imgEl = document.getElementById(imgId);
    const monoEl = document.getElementById(monoId);
    if (imgEl) {
      imgEl.classList.toggle('d-none', !logoUrl);
      if (logoUrl) imgEl.src = logoUrl;
      else imgEl.removeAttribute('src');
    }
    monoEl?.classList.toggle('d-none', Boolean(logoUrl));
  }
  const topCompany = document.getElementById('ep-top-company');
  if (topCompany) {
    topCompany.classList.toggle('d-none', Boolean(logoUrl) && !showCompanyWithLogo);
  }
}

function applyPortalBranding(rawBranding, { logoUrl = null } = {}) {
  const b = { ...DEFAULT_BRANDING, ...(rawBranding || {}) };
  const primary = HEX_COLOR_RE.test(b.primaryColor) ? b.primaryColor : DEFAULT_BRANDING.primaryColor;
  const headerBg = HEX_COLOR_RE.test(b.headerBgColor) ? b.headerBgColor : DEFAULT_BRANDING.headerBgColor;
  const surfaceBg = HEX_COLOR_RE.test(b.surfaceBgColor) ? b.surfaceBgColor : DEFAULT_BRANDING.surfaceBgColor;
  const onPrimary = pickReadableText(primary);
  const onHeader = pickReadableText(headerBg);
  const primaryHover = mixHex(primary, '#000000', 0.16);
  const headerEnd = mixHex(headerBg, '#ffffff', 0.16);
  const headerSub = onHeader === '#ffffff' ? mixHex(headerBg, '#ffffff', 0.78) : mixHex(headerBg, '#0f172a', 0.65);
  const shellDark = mixHex(headerBg, '#000000', 0.4);
  const accentBg = mixHex(primary, '#ffffff', 0.92);
  const accentBorder = mixHex(primary, '#ffffff', 0.68);
  const radii = BRAND_RADIUS_MAP[b.borderRadius] || BRAND_RADIUS_MAP.md;
  const font = BRAND_FONT_MAP[b.fontPreset] || BRAND_FONT_MAP.modern_jakarta;

  const root = document.documentElement.style;
  root.setProperty('--ep-primary', primary);
  root.setProperty('--ep-primary-hover', primaryHover);
  root.setProperty('--ep-on-primary', onPrimary);
  root.setProperty('--ep-header-bg', headerBg);
  root.setProperty('--ep-header-bg-end', headerEnd);
  root.setProperty(
    '--ep-header-gradient',
    b.headerStyle === 'solid'
      ? headerBg
      : `linear-gradient(135deg, ${headerBg} 0%, ${headerEnd} 100%)`
  );
  root.setProperty(
    '--ep-auth-shell-bg',
    b.headerStyle === 'solid'
      ? headerBg
      : `radial-gradient(circle at top left, ${headerEnd} 0%, ${headerBg} 52%, ${shellDark} 100%)`
  );
  root.setProperty('--ep-on-header', onHeader);
  root.setProperty('--ep-header-sub', headerSub);
  root.setProperty('--ep-accent-bg', accentBg);
  root.setProperty('--ep-accent-border', accentBorder);
  root.setProperty('--ep-page-bg', surfaceBg);
  root.setProperty('--ep-font-heading', font.heading);
  root.setProperty('--ep-font-body', font.body);
  root.setProperty('--ep-radius-card', radii.card);
  root.setProperty('--ep-radius-btn', radii.btn);

  ensureDynamicFontLink(font.googleHref);

  const authTitle = document.getElementById('ep-auth-title');
  const authSub = document.getElementById('ep-auth-subtitle');
  if (authTitle) authTitle.textContent = b.portalTitle || DEFAULT_BRANDING.portalTitle;
  if (authSub) authSub.textContent = b.portalSubtitle || '';
  document.title = `${b.portalTitle || 'Portal del Personal'}${b.companyName ? ` — ${b.companyName}` : ''}`;

  setLogoElements(logoUrl, b.showCompanyNameWithLogo !== false);
}

async function loadPublicPreLoginBranding(companyId) {
  if (!companyId) return;
  _preLoginBrandingCompanyId = companyId;
  try {
    const res = await portalRequest(`/auth/branding?c=${encodeURIComponent(companyId)}`);
    const data = res?.data;
    if (!data?.matched || !data.branding) return;

    let logoUrl = null;
    if (data.branding.hasLogo) {
      try {
        const logoRes = await fetch(`/api/v1/portal/auth/branding/logo?c=${encodeURIComponent(companyId)}`);
        if (logoRes.ok) {
          const blob = await logoRes.blob();
          revokeBrandingLogoUrl();
          _activeBrandingLogoUrl = URL.createObjectURL(blob);
          logoUrl = _activeBrandingLogoUrl;
        }
      } catch {}
    }
    applyPortalBranding(data.branding, { logoUrl });
  } catch {}
}

function formatCuit(raw) {
  const clean = String(raw || '').replace(/\D/g, '');
  if (clean.length !== 11) return String(raw || '—');
  return `${clean.slice(0, 2)}-${clean.slice(2, 10)}-${clean.slice(10)}`;
}

function fmtMoneyPlain(val) {
  return Number(val || 0).toLocaleString('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function fmtDateIsoShort(val) {
  if (!val) return '-';
  const s = typeof val === 'string' ? val : new Date(val).toISOString();
  return s.includes('T') ? s.split('T')[0] : s;
}

let activeProfile = null;
let currentActionToken = null;
let currentDetailPubId = null;
let _notifHydrateGen = 0;
const _activeNotifBlobUrls = [];

function revokeNotificationBlobUrls() {
  while (_activeNotifBlobUrls.length > 0) {
    try { URL.revokeObjectURL(_activeNotifBlobUrls.pop()); } catch {}
  }
}

function resetPortalSessionState() {
  _notifHydrateGen += 1;
  revokeNotificationBlobUrls();
  _requiredDocsCache = [];
  activeProfile = null;
  currentDetailPubId = null;
  const lbImg = document.getElementById('ep-lightbox-img');
  if (lbImg) lbImg.removeAttribute('src');
  document.querySelectorAll('.modal.show').forEach((m) => {
    try { window.bootstrap?.Modal?.getInstance(m)?.hide(); } catch {}
  });
}

async function withLock(btn, fn) {
  if (!btn) return fn();
  if (btn.disabled) return;
  const prev = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Procesando...';
  try {
    return await fn();
  } finally {
    btn.disabled = false;
    btn.innerHTML = prev;
  }
}

async function enterWorkspace() {
  document.getElementById('ep-auth-screen')?.classList.add('d-none');
  document.getElementById('ep-workspace')?.classList.remove('d-none');
  await loadProfile();
  await Promise.all([loadPayslips(), loadNotifications(), loadRequiredDocuments(), loadDocuments()]);
}

async function loadProfile() {
  const res = await portalRequest('/me/profile');
  activeProfile = res.data;
  const u = activeProfile.user;

  document.getElementById('ep-top-company').textContent = u.companyName;
  document.getElementById('ep-top-user').textContent = `${u.lastName}, ${u.firstName} (Leg. ${u.fileNumber})`;
  document.getElementById('ep-readonly-badge')?.classList.toggle('d-none', !u.readOnlyMode);
  document.getElementById('ep-doc-form-card')?.classList.toggle('d-none', Boolean(u.readOnlyMode));
  document.getElementById('ep-change-pwd-card')?.classList.toggle('d-none', Boolean(u.readOnlyMode));

  // Aplicar marca institucional de la empresa activa (post-login y cambio de empresa)
  let logoUrl = null;
  revokeBrandingLogoUrl();
  if (activeProfile.branding?.hasLogo) {
    try {
      const { blob } = await portalRequestBlob('/me/branding/logo');
      _activeBrandingLogoUrl = URL.createObjectURL(blob);
      logoUrl = _activeBrandingLogoUrl;
    } catch {}
  }
  applyPortalBranding(activeProfile.branding || DEFAULT_BRANDING, { logoUrl });

  const legalBox = document.getElementById('ep-legal-notice-box');
  if (legalBox && activeProfile.legalNoticeText) {
    legalBox.textContent = activeProfile.legalNoticeText;
  }

  const unsigned = activeProfile.counters?.unsignedPayslips || 0;
  const unsignedBadge = document.getElementById('ep-badge-unsigned');
  if (unsignedBadge) {
    unsignedBadge.textContent = String(unsigned);
    unsignedBadge.classList.toggle('d-none', unsigned <= 0);
  }
  const unread = activeProfile.counters?.unreadNotifications || 0;
  const unreadBadge = document.getElementById('ep-badge-unread');
  if (unreadBadge) {
    unreadBadge.textContent = String(unread);
    unreadBadge.classList.toggle('d-none', unread <= 0);
  }

  const switcher = document.getElementById('ep-company-switcher');
  if (switcher && activeProfile.companies?.length > 1) {
    switcher.classList.remove('d-none');
    switcher.innerHTML = activeProfile.companies
      .map((c) => `<option value="${escapeHtml(c.portalAccountId)}" ${c.isCurrent ? 'selected' : ''}>${escapeHtml(c.companyName)}</option>`)
      .join('');
  } else {
    switcher?.classList.add('d-none');
  }

  const profileEl = document.getElementById('ep-profile-details');
  if (profileEl) {
    profileEl.innerHTML = `
      <div><strong>Nombre y Apellido:</strong> ${escapeHtml(u.lastName)}, ${escapeHtml(u.firstName)}</div>
      <div><strong>Legajo:</strong> ${escapeHtml(u.fileNumber)}</div>
      <div><strong>CUIL:</strong> ${escapeHtml(u.cuil)}</div>
      <div><strong>Correo:</strong> ${escapeHtml(u.email)}</div>
      <div><strong>Empresa:</strong> ${escapeHtml(u.companyName)} (${escapeHtml(u.companyCuit)})</div>
      <div><strong>Sector / Puesto:</strong> ${escapeHtml(u.department || '—')} / ${escapeHtml(u.jobPosition || '—')}</div>
      <div><strong>Estado del legajo:</strong> ${escapeHtml(u.employeeStatus === 'INACTIVE' ? 'Egresado (solo lectura)' : 'Activo')}</div>
    `;
  }
}

async function loadPayslips() {
  const container = document.getElementById('ep-payslips-list');
  if (!container) return;
  try {
    const res = await portalRequest('/me/payslips?limit=24');
    const items = res?.data || [];
    if (items.length === 0) {
      container.innerHTML = '<div class="col-12"><div class="ep-card p-4 text-center text-muted">Todavía no tenés recibos publicados.</div></div>';
      return;
    }

    container.innerHTML = items
      .map((p) => {
        const isSigned = Boolean(p.signedAt);
        const statusBadge = isSigned
          ? p.signatureConformity
            ? '<span class="badge bg-success-lt text-success">Firmado en Conformidad</span>'
            : '<span class="badge bg-warning-lt text-warning">Firmado en Disconformidad</span>'
          : '<span class="badge bg-info-lt text-info">Pendiente de firma</span>';

        const signActions = isSigned
          ? `<span class="small text-muted">Firmado el ${escapeHtml(fmtDateTime(p.signedAt))}</span>`
          : `<div class="d-flex flex-wrap gap-2">
               <button type="button" class="btn btn-sm ep-btn-primary btn-ep-sign" data-id="${escapeHtml(p.id)}" data-conform="true">
                 <i class="ti ti-check me-1"></i> Firmar en Conformidad
               </button>
               <button type="button" class="btn btn-sm btn-outline-warning btn-ep-sign" data-id="${escapeHtml(p.id)}" data-conform="false">
                 <i class="ti ti-alert-triangle me-1"></i> Firmar en Disconformidad
               </button>
             </div>`;

        return `
          <div class="col-12 col-md-6">
            <div class="ep-card p-3 h-100 d-flex flex-column gap-2">
              <div class="d-flex align-items-start justify-content-between gap-2">
                <div class="min-w-0">
                  <div class="fw-bold text-truncate" title="${escapeHtml(p.periodLabel)}">${escapeHtml(p.periodLabel)}</div>
                  <div class="small text-muted">Pago: ${escapeHtml(fmtDate(p.paymentDate))}</div>
                </div>
                ${statusBadge}
              </div>
              <div class="d-flex justify-content-between align-items-baseline border-top border-bottom py-2 my-1">
                <span class="small text-muted">Neto a percibir</span>
                <span class="fs-3 fw-bold ep-money" style="color: #7c2d12;">${escapeHtml(fmtMoney(p.netSalary))}</span>
              </div>
              <div class="d-flex flex-wrap gap-2">
                <button type="button" class="btn btn-sm ep-btn-outline btn-ep-detail" data-id="${escapeHtml(p.id)}">
                  <i class="ti ti-eye me-1"></i> Ver detalle
                </button>
                <button type="button" class="btn btn-sm btn-outline-secondary btn-ep-pdf" data-id="${escapeHtml(p.id)}">
                  <i class="ti ti-file-type-pdf me-1"></i> Descargar PDF
                </button>
              </div>
              <div class="mt-auto pt-2 border-top">${signActions}</div>
            </div>
          </div>`;
      })
      .join('');

    container.querySelectorAll('.btn-ep-detail').forEach((btn) => {
      btn.addEventListener('click', () => openPayslipDetail(btn.dataset.id));
    });
    container.querySelectorAll('.btn-ep-pdf').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const { blob, filename } = await portalRequestBlob(`/me/payslips/${btn.dataset.id}/pdf`);
          downloadBlob(blob, filename);
        } catch (err) {
          showWorkspaceNotice(err.message, 'danger');
        }
      });
    });
    container.querySelectorAll('.btn-ep-sign').forEach((btn) => {
      btn.addEventListener('click', () => openSignModal(btn.dataset.id, btn.dataset.conform === 'true'));
    });
  } catch (err) {
    container.innerHTML = `<div class="col-12"><div class="alert alert-danger">${escapeHtml(err.message)}</div></div>`;
  }
}

function renderConceptGroup(title, groupItems, { isDeduction = false } = {}) {
  if (!groupItems.length) return '';
  const subtotal = groupItems.reduce((acc, it) => acc + Number(it.amount || 0), 0);
  const rows = groupItems
    .map((it) => {
      const unitsText = it.units !== null && it.units !== undefined && Number(it.units) !== 0
        ? ` &bull; ${escapeHtml(String(Number(it.units)))}${it.unitLabel ? ` ${escapeHtml(it.unitLabel)}` : ''}`
        : '';
      const prefix = isDeduction ? '-$ ' : '$ ';
      return `
        <div class="ep-slip-row">
          <div class="ep-slip-row-main">
            <div class="ep-slip-row-name">${escapeHtml(it.conceptName)}</div>
            <div class="ep-slip-row-meta">Cód. ${escapeHtml(it.conceptCode)}${unitsText}</div>
          </div>
          <div class="ep-slip-row-amount${isDeduction ? ' is-ded' : ''}">${prefix}${escapeHtml(fmtMoneyPlain(it.amount))}</div>
        </div>`;
    })
    .join('');

  return `
    <div class="ep-slip-group">
      <div class="ep-slip-group-head">
        <span>${escapeHtml(title)}</span>
        <span class="font-monospace">${isDeduction ? '-$ ' : '$ '}${escapeHtml(fmtMoneyPlain(subtotal))}</span>
      </div>
      ${rows}
    </div>`;
}

async function openPayslipDetail(pubId) {
  currentDetailPubId = pubId;
  const body = document.getElementById('ep-detail-body');
  if (body) body.innerHTML = '<div class="text-muted small py-3">Cargando resumen...</div>';
  window.bootstrap.Modal.getOrCreateInstance(document.getElementById('ep-modal-payslip-detail')).show();
  try {
    const res = await portalRequest(`/me/payslips/${pubId}`);
    const pub = res.data;
    const snap = pub.snapshotJson || {};
    const emp = snap.employer || {};
    const worker = snap.employee || {};
    const period = snap.period || {};
    const totals = snap.totals || {};
    const contrib = snap.employerContributions || {};
    const items = sortOfficialPayslipItems(snap.items);
    const monthIdx = Math.max(0, Math.min(11, (Number(period.month) || 1) - 1));
    const periodLabel = `${MONTH_NAMES[monthIdx]} ${period.year || ''}`.trim();

    document.getElementById('ep-detail-title').textContent = period.label || periodLabel || 'Detalle de Recibo';

    const remItems = items.filter((it) => it.type === 'REMUNERATIVE');
    const nonRemItems = items.filter((it) => it.type === 'NON_REMUNERATIVE');
    const dedItems = items.filter((it) => it.type === 'DEDUCTION');

    const signBadge = pub.signedAt
      ? pub.signatureConformity
        ? '<span class="badge bg-success-lt text-success">Firmado Conforme</span>'
        : '<span class="badge bg-warning-lt text-warning">Disconformidad</span>'
      : '<span class="badge bg-info-lt text-info">Pendiente de firma</span>';

    const workedDays = totals.workedDays !== undefined && totals.workedDays !== null ? totals.workedDays : 30;

    body.innerHTML = `
      <div class="ep-slip-summary">
        <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
          <div>
            <div class="ep-slip-net-label">Neto a cobrar</div>
            <div class="ep-slip-net-value">$ ${escapeHtml(fmtMoneyPlain(totals.netSalary))}</div>
          </div>
          ${signBadge}
        </div>
        <div class="small" style="color: #065f46;">
          ${escapeHtml(periodLabel)} &bull; ${escapeHtml(period.settlementName || 'Mensual Ordinario')} &bull; Pago: ${escapeHtml(fmtDateIsoShort(period.paymentDate))}
        </div>
        <div class="ep-slip-chips">
          <div class="ep-slip-chip">
            <div class="ep-slip-chip-label">Remunerativo</div>
            <div class="ep-slip-chip-val">$ ${escapeHtml(fmtMoneyPlain(totals.remunerativeSalary))}</div>
          </div>
          <div class="ep-slip-chip">
            <div class="ep-slip-chip-label">No Rem.</div>
            <div class="ep-slip-chip-val">$ ${escapeHtml(fmtMoneyPlain(totals.nonRemunerative))}</div>
          </div>
          <div class="ep-slip-chip">
            <div class="ep-slip-chip-label">Retenciones</div>
            <div class="ep-slip-chip-val is-ded">-$ ${escapeHtml(fmtMoneyPlain(totals.totalDeductions))}</div>
          </div>
        </div>
      </div>

      ${renderConceptGroup('Haberes Remunerativos', remItems)}
      ${renderConceptGroup('Conceptos No Remunerativos', nonRemItems)}
      ${renderConceptGroup('Retenciones y Deducciones', dedItems, { isDeduction: true })}

      ${!items.length ? '<div class="text-muted small text-center py-3">Sin conceptos registrados.</div>' : ''}

      <details class="ep-slip-details-acc">
        <summary>
          <span><i class="ti ti-info-circle me-1"></i>Más información (datos laborales, contribuciones y firma)</span>
          <i class="ti ti-chevron-down"></i>
        </summary>
        <div class="ep-slip-details-body">
          <div>
            <strong>Empleador:</strong> ${escapeHtml(emp.legalName || '—')} (CUIT ${escapeHtml(formatCuit(emp.cuit))})<br>
            <strong>Colaborador:</strong> ${escapeHtml(worker.fullName || '—')} &bull; Leg. ${escapeHtml(worker.fileNumber || '—')} &bull; CUIL ${escapeHtml(formatCuit(worker.cuil))}<br>
            <strong>Puesto / Categoría:</strong> ${escapeHtml(worker.jobPosition || '—')}${worker.category ? ` — ${escapeHtml(worker.category)}` : ''}<br>
            <strong>Días trabajados (Reg. 02):</strong> ${escapeHtml(String(workedDays))} &bull; <strong>Banco:</strong> ${escapeHtml(totals.bankName || 'Acreditación bancaria')}<br>
            <strong>CBU:</strong> ${totals.cbu ? `<span class="font-monospace">${escapeHtml(totals.cbu)}</span>` : 'Sin informar'}
          </div>
          <div class="pt-2 border-top">
            <strong>Contribuciones patronales:</strong> $ ${escapeHtml(fmtMoneyPlain(contrib.totalEmployerContrib))}<br>
            <strong>Costo laboral total:</strong> $ ${escapeHtml(fmtMoneyPlain(contrib.totalLaborCost))}
          </div>
          <div class="pt-2 border-top">
            <div><strong>Estado de firma:</strong> ${pub.signedAt ? `${pub.signatureConformity ? 'Conformidad' : 'Disconformidad'} el ${escapeHtml(fmtDateTime(pub.signedAt))}` : 'Pendiente de firma electrónica'}</div>
            ${pub.employeeObservation ? `<div><strong>Observación:</strong> ${escapeHtml(pub.employeeObservation)}</div>` : ''}
            <div class="ep-slip-hash mt-1">SHA-256 Recibo: ${escapeHtml(pub.documentHashSha256 || '—')}</div>
            ${pub.signatureHashSha256 ? `<div class="ep-slip-hash">SHA-256 Firma: ${escapeHtml(pub.signatureHashSha256)}</div>` : ''}
          </div>
        </div>
      </details>

      <div class="ep-legal-note mb-0">
        Vista resumida para consulta rápida en pantalla. El recibo legal completo con todas las secciones obligatorias (Arts. 138–140 LCT y Dec. N° 407/2026) está disponible mediante <strong>Descargar PDF Oficial</strong>.
      </div>
    `;
  } catch (err) {
    if (body) body.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
  }
}

function openSignModal(pubId, conformity) {
  document.getElementById('ep-sign-pub-id').value = pubId;
  document.getElementById('ep-sign-conformity').value = conformity ? 'true' : 'false';
  document.getElementById('ep-sign-obs').value = '';
  document.getElementById('ep-sign-password').value = '';

  const titleEl = document.getElementById('ep-sign-modal-title');
  const noteEl = document.getElementById('ep-sign-mode-note');
  const obsLabel = document.getElementById('ep-sign-obs-label');
  const obsInput = document.getElementById('ep-sign-obs');

  if (conformity) {
    titleEl.textContent = 'Firmar Recibo en Conformidad';
    noteEl.textContent = 'Vas a registrar la entrega y firma electrónica en conformidad. Esta acción no implica renuncia a derechos laborales (Arts. 12 y 145 LCT).';
    obsLabel.textContent = 'Observaciones (opcional)';
    obsInput.required = false;
  } else {
    titleEl.textContent = 'Firmar Recibo en Disconformidad';
    noteEl.textContent = 'Vas a dejar constancia de recepción en DISCONFORMIDAD (Res. MTEySS 346/2019). Tus derechos quedan resguardados. Describí el motivo abajo.';
    obsLabel.textContent = 'Motivo de la disconformidad (obligatorio)';
    obsInput.required = true;
  }

  window.bootstrap.Modal.getOrCreateInstance(document.getElementById('ep-modal-sign')).show();
}

function openBannerLightbox(src, title, caption) {
  const imgEl = document.getElementById('ep-lightbox-img');
  const titleEl = document.getElementById('ep-lightbox-title');
  const capEl = document.getElementById('ep-lightbox-caption');
  if (!imgEl || !src) return;
  imgEl.src = src;
  imgEl.alt = caption || title || 'Imagen ampliada';
  if (titleEl) titleEl.textContent = title || 'Imagen del comunicado';
  if (capEl) capEl.textContent = caption && caption !== title ? caption : '';
  window.bootstrap.Modal.getOrCreateInstance(document.getElementById('ep-modal-banner-lightbox')).show();
}

async function hydrateNotificationMedia(container) {
  if (!container) return;
  const myGen = ++_notifHydrateGen;

  // Hidratar banners principales
  const bannerImgs = Array.from(container.querySelectorAll('img[data-banner-media-id]'));
  await Promise.all(
    bannerImgs.map(async (img) => {
      const mediaId = img.getAttribute('data-banner-media-id');
      if (!mediaId) return;
      const btn = img.closest('.ep-notif-banner-btn');
      const placeholder = btn?.querySelector('.ep-media-placeholder');
      try {
        const { blob } = await portalRequestBlob(`/me/notifications/media/${encodeURIComponent(mediaId)}`);
        if (myGen !== _notifHydrateGen) return;
        const objUrl = URL.createObjectURL(blob);
        _activeNotifBlobUrls.push(objUrl);
        img.src = objUrl;
        img.classList.remove('d-none');
        placeholder?.remove();
      } catch {
        if (myGen !== _notifHydrateGen) return;
        if (placeholder) placeholder.textContent = 'No se pudo cargar la imagen del comunicado.';
      }
    })
  );

  // Hidratar imágenes incrustadas en HTML enriquecido
  const inlineImgs = Array.from(container.querySelectorAll('img[data-media-id]'));
  await Promise.all(
    inlineImgs.map(async (img) => {
      const mediaId = img.getAttribute('data-media-id');
      if (!mediaId) return;
      try {
        const { blob } = await portalRequestBlob(`/me/notifications/media/${encodeURIComponent(mediaId)}`);
        if (myGen !== _notifHydrateGen) return;
        const objUrl = URL.createObjectURL(blob);
        _activeNotifBlobUrls.push(objUrl);
        img.src = objUrl;
      } catch {
        if (myGen !== _notifHydrateGen) return;
        img.alt = img.alt || 'Imagen no disponible';
        img.classList.add('opacity-50');
      }
    })
  );
}

async function loadNotifications() {
  const container = document.getElementById('ep-notifs-list');
  if (!container) return;
  revokeNotificationBlobUrls();
  try {
    const res = await portalRequest('/me/notifications?limit=30');
    const items = res?.data || [];
    if (items.length === 0) {
      container.innerHTML = '<div class="ep-card p-4 text-center text-muted">No tenés notificaciones en este momento.</div>';
      return;
    }
    container.innerHTML = items
      .map((n) => {
        const mode = n.contentMode || 'PLAIN_TEXT';
        const modeBadge =
          mode === 'BANNER_IMAGE'
            ? '<span class="badge bg-warning-lt text-warning ms-1">Banner</span>'
            : mode === 'RICH_TEXT'
              ? '<span class="badge bg-primary-lt text-primary ms-1">Comunicado</span>'
              : '';

        let contentHtml = '';
        if (mode === 'BANNER_IMAGE' && n.bannerMediaId) {
          const altText = n.bannerAltText || n.title || 'Banner informativo';
          const cleanBody = (n.body || '').trim();
          const showExtraBody = cleanBody && cleanBody !== (n.bannerAltText || '').trim() && cleanBody !== (n.title || '').trim();
          contentHtml = `
            <div class="mb-3">
              <button type="button" class="ep-notif-banner-btn" data-title="${escapeHtml(n.title)}" data-caption="${escapeHtml(altText)}" title="Clic para ampliar imagen">
                <div class="ep-media-placeholder"><span class="spinner-border spinner-border-sm"></span>Cargando imagen...</div>
                <img data-banner-media-id="${escapeHtml(n.bannerMediaId)}" alt="${escapeHtml(altText)}" class="ep-notif-banner-img d-none">
              </button>
              ${showExtraBody ? `<div class="small mt-2 text-muted" style="white-space: pre-wrap;">${escapeHtml(cleanBody)}</div>` : ''}
            </div>`;
        } else if (mode === 'RICH_TEXT' && n.bodyHtml) {
          contentHtml = `<div class="ep-notif-rich-body mb-3">${sanitizeRichHtml(n.bodyHtml)}</div>`;
        } else {
          contentHtml = `<div class="small mb-3" style="white-space: pre-wrap;">${escapeHtml(n.body)}</div>`;
        }

        const hasSafeCta = n.ctaLabel && n.ctaUrl && /^https?:\/\//i.test(n.ctaUrl);
        const ctaHtml = hasSafeCta
          ? `<div class="mb-3"><a href="${escapeHtml(n.ctaUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm ep-btn-outline"><i class="ti ti-external-link me-1"></i>${escapeHtml(n.ctaLabel)}</a></div>`
          : '';

        return `
        <div class="ep-card p-3">
          <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
            <div class="min-w-0">
              <span class="badge ${n.readAt ? 'bg-secondary-lt text-secondary' : 'bg-warning-lt text-warning'} me-1">${n.readAt ? 'Leída' : 'Nueva'}</span>
              <span class="badge bg-light text-dark">${escapeHtml(n.category)}</span>
              ${modeBadge}
              <h3 class="fs-4 fw-bold mt-2 mb-0">${escapeHtml(n.title)}</h3>
            </div>
            <span class="small text-muted text-nowrap">${escapeHtml(fmtDateTime(n.publishedAt))}</span>
          </div>
          ${contentHtml}
          ${ctaHtml}
          <div class="d-flex flex-wrap gap-2">
            ${!n.readAt ? `<button type="button" class="btn btn-sm btn-outline-secondary btn-ep-read" data-id="${escapeHtml(n.notificationId)}">Marcar como leída</button>` : ''}
            ${
              n.requiresAcknowledgement
                ? n.acknowledgedAt
                  ? `<span class="badge bg-success-lt text-success align-self-center">Acuse registrado el ${escapeHtml(fmtDateTime(n.acknowledgedAt))}</span>`
                  : `<button type="button" class="btn btn-sm ep-btn-primary btn-ep-ack" data-id="${escapeHtml(n.notificationId)}"><i class="ti ti-checks me-1"></i> Acusar recibo</button>`
                : ''
            }
          </div>
        </div>`;
      })
      .join('');

    container.querySelectorAll('.ep-notif-banner-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const img = btn.querySelector('img[data-banner-media-id]');
        if (img?.src) openBannerLightbox(img.src, btn.dataset.title, btn.dataset.caption);
      });
    });

    container.querySelectorAll('.btn-ep-read').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await portalRequest(`/me/notifications/${btn.dataset.id}/read`, { method: 'POST' });
        await loadNotifications();
        await loadProfile();
      });
    });
    container.querySelectorAll('.btn-ep-ack').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await portalRequest(`/me/notifications/${btn.dataset.id}/ack`, { method: 'POST' });
        showWorkspaceNotice('Acuse de lectura registrado correctamente.');
        await loadNotifications();
        await loadProfile();
      });
    });

    // Hidratación segura blob: en segundo plano (anti-IDOR, cero tokens en query string)
    await hydrateNotificationMedia(container);
  } catch (err) {
    container.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
  }
}

function fmtDateArShort(val) {
  if (!val) return '—';
  const s = String(val).slice(0, 10);
  const parts = s.split('-');
  if (parts.length !== 3) return s;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

async function loadRequiredDocuments() {
  const card = document.getElementById('ep-required-docs-card');
  const posEl = document.getElementById('ep-req-docs-position-name');
  const listEl = document.getElementById('ep-required-docs-list');
  const sumBadge = document.getElementById('ep-req-docs-summary-badge');
  const banner = document.getElementById('ep-docs-alert-banner');
  const bannerTitle = document.getElementById('ep-docs-alert-title');
  const bannerText = document.getElementById('ep-docs-alert-text');
  const tabBadge = document.getElementById('ep-badge-docs-alert');
  if (!listEl) return;

  try {
    const res = await portalRequest('/me/required-documents');
    const data = res?.data || {};
    const items = Array.isArray(data.items) ? data.items : [];
    const summary = data.summary || {};
    const canSubmit = Boolean(data.canSubmit);
    _requiredDocsCache = items;

    if (posEl) {
      posEl.textContent = data.jobPositionName
        ? `Puesto asignado: ${data.jobPositionName}`
        : 'Sin puesto asignado actualmente';
    }

    const alertCount = Number(summary.alertCount || 0);
    const expiredCount = Number(summary.expiredCount || 0);
    const missingCount = Number(summary.missingMandatoryCount || 0);
    const expiringCount = Number(summary.expiringSoonCount || 0);
    const pendingCount = Number(summary.pendingReviewCount || 0);

    if (tabBadge) {
      tabBadge.textContent = String(alertCount);
      tabBadge.classList.toggle('d-none', !canSubmit || alertCount <= 0);
    }

    if (banner) {
      if (!canSubmit || alertCount <= 0) {
        banner.classList.add('d-none');
      } else {
        const isCritical = expiredCount > 0 || missingCount > 0;
        banner.classList.toggle('ep-docs-alert-banner--critical', isCritical);
        banner.classList.remove('d-none');
        if (bannerTitle) {
          bannerTitle.textContent = isCritical
            ? 'Acción requerida: tenés documentación vencida o faltante'
            : 'Aviso preventivo: tenés documentación próxima a vencer';
        }
        const parts = [];
        if (expiredCount > 0) parts.push(`${expiredCount} vencida${expiredCount === 1 ? '' : 's'}`);
        if (missingCount > 0) parts.push(`${missingCount} obligatoria${missingCount === 1 ? '' : 's'} faltante${missingCount === 1 ? '' : 's'}`);
        if (expiringCount > 0) parts.push(`${expiringCount} por vencer`);
        if (pendingCount > 0) parts.push(`${pendingCount} en revisión por RR.HH.`);
        if (bannerText) {
          bannerText.textContent = `${parts.join(' · ')}. Podés presentarla o renovarla desde la pestaña Documentación.`;
        }
      }
    }

    if (sumBadge) {
      if (items.length === 0) {
        sumBadge.className = 'badge bg-secondary-lt text-secondary';
        sumBadge.textContent = 'Sin requisitos';
      } else if (alertCount > 0 && canSubmit) {
        sumBadge.className = expiredCount > 0 || missingCount > 0
          ? 'badge bg-danger-lt text-danger'
          : 'badge bg-azure-lt text-azure';
        sumBadge.textContent = `${alertCount} pendiente${alertCount === 1 ? '' : 's'}`;
      } else if (pendingCount > 0) {
        sumBadge.className = 'badge bg-orange-lt text-orange';
        sumBadge.textContent = `${pendingCount} en revisión`;
      } else {
        sumBadge.className = 'badge bg-success-lt text-success';
        sumBadge.textContent = 'Al día';
      }
    }

    if (card) card.classList.remove('d-none');
    if (items.length === 0) {
      listEl.innerHTML = '<div class="text-muted small py-2">Tu puesto no tiene documentación específica ni global exigida en este momento.</div>';
      return;
    }

    listEl.innerHTML = items
      .map((it) => {
        const pStatus = it.portalStatus || it.status;
        const modClass = pStatus === 'PENDING_REVIEW'
          ? 'ep-reqdoc-item--pending'
          : pStatus === 'EXPIRED'
            ? 'ep-reqdoc-item--expired'
            : pStatus === 'MISSING' && it.isMandatory
              ? 'ep-reqdoc-item--missing'
              : pStatus === 'EXPIRING_SOON'
                ? 'ep-reqdoc-item--expiring'
                : 'ep-reqdoc-item--valid';

        const metaBits = [];
        if (it.record?.issueDate) metaBits.push(`Emisión: ${fmtDateArShort(it.record.issueDate)}`);
        if (it.record?.expirationDate) metaBits.push(`Vencimiento: ${fmtDateArShort(it.record.expirationDate)}`);
        if (it.record?.documentNumber) metaBits.push(`Ref.: ${it.record.documentNumber}`);
        if (it.requiresDigitalCopy) metaBits.push('Requiere adjunto digital');

        const latest = it.latestSubmission;
        const isRejectedOrObserved = latest && (latest.status === 'REJECTED' || latest.status === 'OBSERVED') && !it.pendingSubmission;
        const rejectedHtml = isRejectedOrObserved
          ? `<div class="ep-reqdoc-feedback">
               <strong>${latest.status === 'REJECTED' ? 'Trámite rechazado por RR.HH.' : 'Trámite observado por RR.HH.'}</strong> (${escapeHtml(latest.trackingCode)}):
               ${escapeHtml(latest.reviewNotes || 'Revisá los requisitos y volvé a presentarlo.')}
               <div class="mt-1">Podés volver a presentar la documentación corregida.</div>
             </div>`
          : '';

        const pendingHtml = it.pendingSubmission
          ? `<div class="small" style="color: #9a3412;">
               <i class="ti ti-clock me-1"></i>Presentado el ${escapeHtml(fmtDateTime(it.pendingSubmission.submittedAt))} (cód. <strong>${escapeHtml(it.pendingSubmission.trackingCode)}</strong>). Aguardando validación de RR.HH.
             </div>`
          : '';

        let actionHtml = '';
        if (it.canSubmit) {
          const btnLabel = isRejectedOrObserved
            ? 'Volver a presentar'
            : it.record
              ? 'Renovar'
              : 'Presentar';
          const btnIcon = isRejectedOrObserved ? 'ti-refresh' : it.record ? 'ti-upload' : 'ti-file-plus';
          const btnCls = it.needsAction || isRejectedOrObserved ? 'ep-btn-primary' : 'ep-btn-outline';
          actionHtml = `
            <button type="button" class="btn btn-sm ${btnCls} btn-ep-submit-reqdoc" data-doc-type-id="${escapeHtml(it.documentTypeId)}">
              <i class="ti ${btnIcon} me-1"></i> ${escapeHtml(btnLabel)}
            </button>`;
        } else if (!canSubmit) {
          actionHtml = '<span class="badge bg-secondary-lt text-secondary">Solo lectura</span>';
        }

        return `
          <div class="ep-reqdoc-item ${modClass}">
            <div class="d-flex flex-wrap align-items-start justify-content-between gap-2">
              <div class="min-w-0">
                <div class="fw-bold">
                  ${escapeHtml(it.name)}
                  ${it.isMandatory ? '<span class="text-danger" title="Obligatorio">*</span>' : '<span class="badge bg-secondary-lt text-secondary ms-1">Opcional</span>'}
                </div>
                ${it.description ? `<div class="small text-muted">${escapeHtml(it.description)}</div>` : ''}
                ${metaBits.length ? `<div class="small text-muted mt-1">${escapeHtml(metaBits.join(' · '))}</div>` : ''}
              </div>
              <div class="d-flex flex-wrap align-items-center gap-2 flex-shrink-0">
                ${REQ_DOC_STATUS_BADGES[pStatus] || escapeHtml(pStatus)}
                ${actionHtml}
              </div>
            </div>
            ${pendingHtml}
            ${rejectedHtml}
          </div>`;
      })
      .join('');

    listEl.querySelectorAll('.btn-ep-submit-reqdoc').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = _requiredDocsCache.find((x) => x.documentTypeId === btn.dataset.docTypeId);
        if (item) openRequiredDocModal(item);
      });
    });
  } catch (err) {
    listEl.innerHTML = `<div class="alert alert-danger mb-0">${escapeHtml(err.message)}</div>`;
  }
}

function openRequiredDocModal(item) {
  document.getElementById('ep-form-required-doc')?.reset();
  document.getElementById('ep-reqdoc-type-id').value = item.documentTypeId;
  const alertEl = document.getElementById('ep-reqdoc-form-alert');
  if (alertEl) {
    alertEl.classList.add('d-none');
    alertEl.textContent = '';
  }

  document.getElementById('ep-reqdoc-modal-title').textContent = `${item.record ? 'Renovar' : 'Presentar'}: ${item.name}`;
  const descEl = document.getElementById('ep-reqdoc-modal-desc');
  if (descEl) {
    descEl.textContent = item.description
      || 'Completá los datos solicitados y adjuntá el comprobante correspondiente. RR.HH. revisará y aprobará la incorporación a tu legajo.';
  }

  const issueWrap = document.getElementById('ep-reqdoc-issue-wrap');
  const expWrap = document.getElementById('ep-reqdoc-exp-wrap');
  const issueLabel = document.getElementById('ep-reqdoc-issue-label');
  const expLabel = document.getElementById('ep-reqdoc-exp-label');
  const fileLabel = document.getElementById('ep-reqdoc-file-label');
  const fileInput = document.getElementById('ep-reqdoc-file');

  if (issueWrap) issueWrap.classList.toggle('d-none', !item.requiresIssueDate);
  if (issueLabel) issueLabel.classList.toggle('required', Boolean(item.requiresIssueDate));
  const issueInput = document.getElementById('ep-reqdoc-issue-date');
  if (issueInput) issueInput.required = Boolean(item.requiresIssueDate);

  if (expWrap) expWrap.classList.toggle('d-none', !item.hasExpiration);
  if (expLabel) expLabel.classList.toggle('required', Boolean(item.hasExpiration));
  const expInput = document.getElementById('ep-reqdoc-exp-date');
  if (expInput) expInput.required = Boolean(item.hasExpiration);

  if (fileLabel) fileLabel.classList.toggle('required', Boolean(item.requiresDigitalCopy));
  if (fileInput) fileInput.required = Boolean(item.requiresDigitalCopy);

  window.bootstrap.Modal.getOrCreateInstance(document.getElementById('ep-modal-required-doc-submit')).show();
}

async function loadDocuments() {
  const container = document.getElementById('ep-docs-list');
  if (!container) return;
  try {
    const res = await portalRequest('/me/documents?limit=20');
    const items = res?.data || [];
    if (items.length === 0) {
      container.innerHTML = '<div class="text-muted small">Todavía no enviaste documentación.</div>';
      return;
    }
    container.innerHTML = items
      .map(
        (d) => `
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 py-2 border-bottom">
          <div class="min-w-0">
            <div class="fw-semibold text-truncate">${escapeHtml(d.trackingCode)} &mdash; ${escapeHtml(d.title)}</div>
            <div class="small text-muted">${escapeHtml(DOC_TYPE_LABELS[d.documentType] || d.documentType)} &bull; ${escapeHtml(fmtDateTime(d.submittedAt))}</div>
            ${d.reviewNotes ? `<div class="small mt-1" style="color: #7c2d12;"><strong>RR.HH.:</strong> ${escapeHtml(d.reviewNotes)}</div>` : ''}
          </div>
          <div class="d-flex align-items-center gap-2 flex-shrink-0">
            ${DOC_STATUS_BADGES[d.status] || escapeHtml(d.status)}
            <button type="button" class="btn btn-sm ep-btn-outline btn-ep-doc-receipt" data-id="${escapeHtml(d.id)}">
              <i class="ti ti-file-type-pdf me-1"></i> Constancia
            </button>
          </div>
        </div>`
      )
      .join('');

    container.querySelectorAll('.btn-ep-doc-receipt').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const { blob, filename } = await portalRequestBlob(`/me/documents/${btn.dataset.id}/receipt-pdf`);
          downloadBlob(blob, filename);
        } catch (err) {
          showWorkspaceNotice(err.message, 'danger');
        }
      });
    });
  } catch (err) {
    container.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
  }
}

function bindEvents() {
  document.getElementById('ep-link-forgot')?.addEventListener('click', (e) => {
    e.preventDefault();
    showAuthForm('forgot');
  });
  document.getElementById('ep-link-back-login')?.addEventListener('click', (e) => {
    e.preventDefault();
    showAuthForm('login');
  });

  document.getElementById('ep-form-login')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideAuthAlert();
    const btn = document.getElementById('ep-btn-login');
    await withLock(btn, async () => {
      const identifier = document.getElementById('ep-login-identifier').value.trim();
      const password = document.getElementById('ep-login-password').value;
      const selEl = document.getElementById('ep-login-company-select');
      const wrapEl = document.getElementById('ep-login-company-wrap');
      const payload = { identifier, password };
      if (wrapEl && !wrapEl.classList.contains('d-none') && selEl.value) {
        payload.portalAccountId = selEl.value;
      }
      try {
        const res = await portalRequest('/auth/login', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (res.data?.requiresCompanySelection) {
          selEl.innerHTML = res.data.companies
            .map((c) => `<option value="${escapeHtml(c.portalAccountId)}">${escapeHtml(c.companyName)} (${escapeHtml(c.companyCuit)})</option>`)
            .join('');
          wrapEl.classList.remove('d-none');
          showAuthAlert('Tu usuario tiene acceso a más de una empresa. Elegí con cuál ingresar.', 'info');
          return;
        }
        setPortalToken(res.data.accessToken);
        localStorage.setItem('ps_portal_hint', '1');
        await enterWorkspace();
      } catch (err) {
        showAuthAlert(err.message || 'No se pudo iniciar sesión.');
      }
    });
  });

  document.getElementById('ep-form-activate')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideAuthAlert();
    const p1 = document.getElementById('ep-activate-password').value;
    const p2 = document.getElementById('ep-activate-password2').value;
    if (p1 !== p2) {
      showAuthAlert('Las contraseñas no coinciden.');
      return;
    }
    await withLock(document.getElementById('ep-btn-activate'), async () => {
      try {
        const res = await portalRequest('/auth/activate', {
          method: 'POST',
          body: JSON.stringify({ token: currentActionToken, password: p1 }),
        });
        setPortalToken(res.data.accessToken);
        localStorage.setItem('ps_portal_hint', '1');
        window.history.replaceState({}, '', '/portal.html');
        await enterWorkspace();
        showWorkspaceNotice('¡Tu cuenta fue activada! Ya podés utilizar el Portal del Personal.');
      } catch (err) {
        showAuthAlert(err.message || 'No se pudo activar la cuenta.');
      }
    });
  });

  document.getElementById('ep-form-forgot')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideAuthAlert();
    await withLock(document.getElementById('ep-btn-forgot'), async () => {
      try {
        const identifier = document.getElementById('ep-forgot-identifier').value.trim();
        const res = await portalRequest('/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ identifier }),
        });
        showAuthAlert(res.message || 'Revisá tu correo electrónico.', 'success');
      } catch (err) {
        showAuthAlert(err.message || 'No se pudo procesar la solicitud.');
      }
    });
  });

  document.getElementById('ep-form-reset')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideAuthAlert();
    const p1 = document.getElementById('ep-reset-password').value;
    const p2 = document.getElementById('ep-reset-password2').value;
    if (p1 !== p2) {
      showAuthAlert('Las contraseñas no coinciden.');
      return;
    }
    await withLock(document.getElementById('ep-btn-reset'), async () => {
      try {
        const res = await portalRequest('/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ token: currentActionToken, password: p1 }),
        });
        window.history.replaceState({}, '', '/portal.html');
        showAuthForm('login');
        showAuthAlert(res.message || 'Contraseña restablecida correctamente.', 'success');
      } catch (err) {
        showAuthAlert(err.message || 'No se pudo restablecer la contraseña.');
      }
    });
  });

  document.getElementById('ep-modal-banner-lightbox')?.addEventListener('hidden.bs.modal', () => {
    const lbImg = document.getElementById('ep-lightbox-img');
    if (lbImg) lbImg.removeAttribute('src');
  });

  window.addEventListener('beforeunload', () => {
    revokeNotificationBlobUrls();
    revokeBrandingLogoUrl();
  });

  document.getElementById('ep-btn-logout')?.addEventListener('click', async () => {
    try {
      await portalRequest('/auth/logout', { method: 'POST' });
    } catch {}
    resetPortalSessionState();
    setPortalToken(null);
    localStorage.removeItem('ps_portal_hint');
    document.getElementById('ep-workspace')?.classList.add('d-none');
    document.getElementById('ep-auth-screen')?.classList.remove('d-none');
    showAuthForm('login');
    if (_preLoginBrandingCompanyId) {
      loadPublicPreLoginBranding(_preLoginBrandingCompanyId);
    } else {
      revokeBrandingLogoUrl();
      applyPortalBranding(DEFAULT_BRANDING, { logoUrl: null });
    }
  });

  document.getElementById('ep-company-switcher')?.addEventListener('change', async (e) => {
    try {
      resetPortalSessionState();
      const res = await portalRequest('/me/switch-company', {
        method: 'POST',
        body: JSON.stringify({ portalAccountId: e.target.value }),
      });
      setPortalToken(res.data.accessToken);
      await enterWorkspace();
    } catch (err) {
      showWorkspaceNotice(err.message, 'danger');
    }
  });

  document.getElementById('ep-form-sign')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pubId = document.getElementById('ep-sign-pub-id').value;
    const conformity = document.getElementById('ep-sign-conformity').value === 'true';
    const observation = document.getElementById('ep-sign-obs').value.trim();
    const password = document.getElementById('ep-sign-password').value;

    await withLock(document.getElementById('ep-btn-confirm-sign'), async () => {
      try {
        const res = await portalRequest(`/me/payslips/${pubId}/sign`, {
          method: 'POST',
          body: JSON.stringify({ conformity, observation, password }),
        });
        window.bootstrap.Modal.getInstance(document.getElementById('ep-modal-sign'))?.hide();
        showWorkspaceNotice(res.message || 'Recibo firmado.');
        await Promise.all([loadPayslips(), loadProfile()]);
      } catch (err) {
        showWorkspaceNotice(err.message || 'No se pudo firmar el recibo.', 'danger');
      }
    });
  });

  document.getElementById('ep-btn-detail-pdf')?.addEventListener('click', async () => {
    if (!currentDetailPubId) return;
    try {
      const { blob, filename } = await portalRequestBlob(`/me/payslips/${currentDetailPubId}/pdf`);
      downloadBlob(blob, filename);
    } catch (err) {
      showWorkspaceNotice(err.message, 'danger');
    }
  });

  document.getElementById('ep-btn-go-required-docs')?.addEventListener('click', () => {
    const docsTab = document.getElementById('ep-tab-docs');
    if (docsTab) {
      window.bootstrap.Tab.getOrCreateInstance(docsTab).show();
      setTimeout(() => {
        document.getElementById('ep-required-docs-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 150);
    }
  });

  document.getElementById('ep-form-required-doc')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const docTypeId = document.getElementById('ep-reqdoc-type-id').value;
    const alertEl = document.getElementById('ep-reqdoc-form-alert');
    if (alertEl) alertEl.classList.add('d-none');

    const fd = new FormData();
    const issueDate = document.getElementById('ep-reqdoc-issue-date')?.value || '';
    const expirationDate = document.getElementById('ep-reqdoc-exp-date')?.value || '';
    const documentNumber = document.getElementById('ep-reqdoc-number')?.value?.trim() || '';
    const notes = document.getElementById('ep-reqdoc-notes')?.value?.trim() || '';
    const fileInput = document.getElementById('ep-reqdoc-file');

    if (issueDate) fd.append('issueDate', issueDate);
    if (expirationDate) fd.append('expirationDate', expirationDate);
    if (documentNumber) fd.append('documentNumber', documentNumber);
    if (notes) fd.append('notes', notes);
    if (fileInput?.files?.[0]) fd.append('file', fileInput.files[0]);

    await withLock(document.getElementById('ep-btn-confirm-reqdoc'), async () => {
      try {
        const res = await portalRequest(`/me/required-documents/${encodeURIComponent(docTypeId)}/submit`, {
          method: 'POST',
          body: fd,
        });
        window.bootstrap.Modal.getInstance(document.getElementById('ep-modal-required-doc-submit'))?.hide();
        showWorkspaceNotice(
          res.message || `Documentación enviada para validación (cód. ${res.data?.trackingCode || 'OK'}).`
        );
        await Promise.all([loadRequiredDocuments(), loadDocuments()]);
      } catch (err) {
        if (alertEl) {
          alertEl.textContent = err.message || 'No se pudo enviar la documentación.';
          alertEl.classList.remove('d-none');
        }
        if (err.status === 409) {
          await loadRequiredDocuments();
        }
      }
    });
  });

  document.getElementById('ep-doc-type')?.addEventListener('change', (e) => {
    document.getElementById('ep-doc-medical-meta')?.classList.toggle('d-none', e.target.value !== 'MEDICAL_CERTIFICATE');
  });

  document.getElementById('ep-form-document')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fileInput = document.getElementById('ep-doc-files');
    if (!fileInput?.files?.length) {
      showWorkspaceNotice('Adjuntá al menos un archivo PDF, PNG o JPG.', 'warning');
      return;
    }
    const fd = new FormData();
    fd.append('documentType', document.getElementById('ep-doc-type').value);
    fd.append('title', document.getElementById('ep-doc-title').value.trim());
    fd.append('notes', document.getElementById('ep-doc-notes').value.trim());
    if (document.getElementById('ep-doc-type').value === 'MEDICAL_CERTIFICATE') {
      const from = document.getElementById('ep-doc-from').value;
      const to = document.getElementById('ep-doc-to').value;
      if (from) fd.append('absenceFrom', from);
      if (to) fd.append('absenceTo', to);
      fd.append('isPaperContingency', String(document.getElementById('ep-doc-paper-contingency').checked));
    }
    for (const file of fileInput.files) {
      fd.append('files', file);
    }

    await withLock(document.getElementById('ep-btn-submit-doc'), async () => {
      try {
        const res = await portalRequest('/me/documents', { method: 'POST', body: fd });
        document.getElementById('ep-form-document').reset();
        document.getElementById('ep-doc-medical-meta')?.classList.remove('d-none');
        showWorkspaceNotice(res.message || 'Documentación enviada correctamente.');
        await loadDocuments();
      } catch (err) {
        showWorkspaceNotice(err.message || 'No se pudo enviar la documentación.', 'danger');
      }
    });
  });

  document.getElementById('ep-form-change-password')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await withLock(document.getElementById('ep-btn-change-pwd'), async () => {
      try {
        const res = await portalRequest('/me/change-password', {
          method: 'POST',
          body: JSON.stringify({
            currentPassword: document.getElementById('ep-cur-pwd').value,
            newPassword: document.getElementById('ep-new-pwd').value,
          }),
        });
        resetPortalSessionState();
        setPortalToken(null);
        document.getElementById('ep-workspace')?.classList.add('d-none');
        document.getElementById('ep-auth-screen')?.classList.remove('d-none');
        showAuthForm('login');
        showAuthAlert(res.message, 'success');
      } catch (err) {
        showWorkspaceNotice(err.message || 'No se pudo cambiar la contraseña.', 'danger');
      }
    });
  });
}

async function initPortalApp() {
  bindEvents();
  const params = new URLSearchParams(window.location.search);
  const mode = params.get('mode');
  const token = params.get('token');
  const brandCompanyId = params.get('c');

  // Aplicar marca institucional en pantalla de login si llega ?c=<companyId> (no bloquea el render)
  if (brandCompanyId) {
    loadPublicPreLoginBranding(brandCompanyId);
  }

  if ((mode === 'activate' || mode === 'reset') && token) {
    currentActionToken = token;
    showAuthForm(mode);
    try {
      const purpose = mode === 'activate' ? 'ONBOARDING' : 'PASSWORD_RESET';
      const res = await portalRequest(`/auth/validate-token?token=${encodeURIComponent(token)}&purpose=${purpose}`);
      if (mode === 'activate') {
        document.getElementById('ep-activate-company-label').textContent = `Empresa: ${res.data.companyName}`;
      }
    } catch (err) {
      showAuthAlert(err.message || 'El enlace no es válido o expiró.');
    }
    return;
  }

  if (mode === 'forgot') {
    showAuthForm('forgot');
    return;
  }

  // Solo intentar refresh si existe indicador previo de sesión (evita 401 en visitas anónimas)
  if (localStorage.getItem('ps_portal_hint') === '1') {
    const restored = await bootstrapPortalSession();
    if (restored) {
      try {
        await enterWorkspace();
        return;
      } catch {
        setPortalToken(null);
        localStorage.removeItem('ps_portal_hint');
      }
    } else {
      localStorage.removeItem('ps_portal_hint');
    }
  }
  showAuthForm('login');
}

document.addEventListener('DOMContentLoaded', initPortalApp);
