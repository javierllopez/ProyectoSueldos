import { apiRequest, apiRequestBlob, showToast } from '../../api.js?v=2.2';
import { escapeHtml } from '../../utils/sanitize.js?v=sanitize-1.0';
import { getBootstrapModal, withSubmitLock } from '../../utils/helpers.js?v=helpers-2.1';
import { renderSimplePagination } from './portalDashboardAndAccounts.js?v=portal-1.0';

const SIGN_BADGES = {
  PUBLISHED: '<span class="badge bg-secondary-lt text-secondary">Sin ver</span>',
  VIEWED: '<span class="badge bg-info-lt text-info">Visto</span>',
  SIGNED_CONFORM: '<span class="badge bg-success-lt text-success">Conforme</span>',
  SIGNED_DISCONFORM: '<span class="badge bg-warning-lt text-warning">Disconformidad</span>',
};

const SCOPE_LABELS = {
  ALL_ACTIVE: 'Todo el personal',
  DEPARTMENT: 'Por sector',
  JOB_POSITION: 'Por puesto',
  UNION: 'Por sindicato',
  INDIVIDUAL: 'Individual',
};

const MODE_BADGES = {
  RICH_TEXT: '<span class="badge bg-primary-lt text-primary">Enriquecido</span>',
  BANNER_IMAGE: '<span class="badge bg-warning-lt text-warning">Banner</span>',
  PLAIN_TEXT: '<span class="badge bg-secondary-lt text-secondary">Texto</span>',
};

let _quillInstance = null;
let _portalImageBlotRegistered = false;
const _previewBlobUrls = [];

function clearPreviewBlobUrls() {
  while (_previewBlobUrls.length > 0) {
    try { URL.revokeObjectURL(_previewBlobUrls.pop()); } catch {}
  }
}

function registerPortalImageBlot() {
  if (_portalImageBlotRegistered || !window.Quill) return;
  try {
    const BaseEmbed = window.Quill.import('blots/block/embed');
    class PortalImageBlot extends BaseEmbed {
      static blotName = 'portalImage';
      static tagName = 'IMG';
      static className = 'ep-notif-inline-img';

      static create(value) {
        const node = super.create();
        const mediaId = typeof value === 'object' ? value.mediaId : String(value || '');
        const src = typeof value === 'object' ? value.src : '';
        const alt = typeof value === 'object' ? value.alt : 'Imagen del comunicado';
        node.setAttribute('data-media-id', mediaId);
        node.setAttribute('alt', alt || 'Imagen del comunicado');
        if (src) node.setAttribute('src', src);
        node.setAttribute('class', 'ep-notif-inline-img');
        return node;
      }

      static value(node) {
        return {
          mediaId: node.getAttribute('data-media-id') || '',
          src: node.getAttribute('src') || '',
          alt: node.getAttribute('alt') || '',
        };
      }
    }
    window.Quill.register(PortalImageBlot, true);
    _portalImageBlotRegistered = true;
  } catch (err) {
    console.warn('No se pudo registrar PortalImageBlot en Quill:', err.message);
  }
}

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

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sanitizePreviewHtml(rawHtml) {
  // La sanitización definitiva la realiza sanitize-html en backend; para vista previa local limpiamos tags peligrosos
  const tmpl = document.createElement('template');
  tmpl.innerHTML = String(rawHtml || '');
  tmpl.content.querySelectorAll('script,iframe,object,embed,svg,style,link').forEach((el) => el.remove());
  tmpl.content.querySelectorAll('*').forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on')) el.removeAttribute(attr.name);
      if (name === 'href' && !/^(https?:|mailto:)/i.test(attr.value)) el.removeAttribute(attr.name);
    }
  });
  return tmpl.innerHTML;
}

export function registerPortalPayslipsAndNotifs(proto) {
  proto.ensurePortalQuillEditor = function () {
    const host = document.getElementById('portal-notif-quill-editor');
    if (!host || !window.Quill) return null;
    if (_quillInstance) return _quillInstance;

    registerPortalImageBlot();
    _quillInstance = new window.Quill(host, {
      theme: 'snow',
      placeholder: 'Redactá tu comunicado con títulos, tamaños, colores, enlaces e imágenes...',
      modules: {
        toolbar: {
          container: [
            [{ header: [1, 2, 3, false] }, { size: ['small', false, 'large', 'huge'] }],
            ['bold', 'italic', 'underline', 'strike'],
            [{ color: [] }, { background: [] }],
            [{ align: [] }, { list: 'ordered' }, { list: 'bullet' }, 'blockquote'],
            ['link', 'image', 'clean'],
          ],
          handlers: {
            image: () => {
              document.getElementById('portal-notif-inline-image-input')?.click();
            },
          },
        },
      },
    });
    return _quillInstance;
  };

  proto.setPortalNotificationMode = function (mode) {
    const targetMode = mode === 'BANNER_IMAGE' ? 'BANNER_IMAGE' : 'RICH_TEXT';
    const modeInput = document.getElementById('portal-notif-content-mode');
    if (modeInput) modeInput.value = targetMode;

    document.getElementById('btn-portal-mode-rich')?.classList.toggle('active', targetMode === 'RICH_TEXT');
    document.getElementById('btn-portal-mode-banner')?.classList.toggle('active', targetMode === 'BANNER_IMAGE');
    document.getElementById('portal-notif-rich-wrap')?.classList.toggle('d-none', targetMode !== 'RICH_TEXT');
    document.getElementById('portal-notif-banner-wrap')?.classList.toggle('d-none', targetMode !== 'BANNER_IMAGE');
    if (targetMode === 'RICH_TEXT') this.ensurePortalQuillEditor();
  };

  proto.setPortalNotificationPreviewTab = function (showPreview) {
    document.getElementById('btn-portal-tab-compose')?.classList.toggle('active', !showPreview);
    document.getElementById('btn-portal-tab-preview')?.classList.toggle('active', showPreview);
    document.getElementById('portal-notif-compose-panel')?.classList.toggle('d-none', showPreview);
    document.getElementById('portal-notif-preview-panel')?.classList.toggle('d-none', !showPreview);
    document.getElementById('portal-preview-viewport-group')?.classList.toggle('d-none', !showPreview);
    if (showPreview) this.renderPortalNotificationPreview();
  };

  proto.renderPortalNotificationPreview = function () {
    const mode = document.getElementById('portal-notif-content-mode')?.value || 'RICH_TEXT';
    const title = document.getElementById('portal-notif-title')?.value.trim() || 'Título del comunicado';
    const category = document.getElementById('portal-notif-category')?.value || 'GENERAL';
    const ctaLabel = document.getElementById('portal-notif-cta-label')?.value.trim() || '';
    const ctaUrl = document.getElementById('portal-notif-cta-url')?.value.trim() || '';

    const prevTitle = document.getElementById('portal-prev-title');
    const prevCat = document.getElementById('portal-prev-category');
    const prevBody = document.getElementById('portal-prev-body');
    const prevCta = document.getElementById('portal-prev-cta');
    if (prevTitle) prevTitle.textContent = title;
    if (prevCat) prevCat.textContent = category;

    if (prevBody) {
      if (mode === 'BANNER_IMAGE') {
        const hasBanner = Boolean(document.getElementById('portal-notif-banner-media-id')?.value);
        const bannerSrc = hasBanner ? (document.getElementById('portal-banner-preview-img')?.src || '') : '';
        const alt = document.getElementById('portal-notif-banner-alt')?.value.trim() || title;
        prevBody.innerHTML = hasBanner && bannerSrc
          ? `<img src="${escapeHtml(bannerSrc)}" alt="${escapeHtml(alt)}" class="ep-notif-inline-img w-100">`
          : '<div class="text-muted py-3 text-center">Todavía no subiste una imagen banner.</div>';
      } else {
        const quillHtml = _quillInstance ? _quillInstance.root.innerHTML : '';
        prevBody.innerHTML = sanitizePreviewHtml(quillHtml) || '<div class="text-muted">Sin contenido aún.</div>';
      }
    }

    if (prevCta) {
      if (ctaLabel && ctaUrl && /^https?:\/\//i.test(ctaUrl)) {
        prevCta.classList.remove('d-none');
        prevCta.innerHTML = `<a href="${escapeHtml(ctaUrl)}" target="_blank" rel="noopener noreferrer" class="btn ui-btn-primary">${escapeHtml(ctaLabel)}</a>`;
      } else {
        prevCta.classList.add('d-none');
        prevCta.innerHTML = '';
      }
    }
  };

  proto.uploadPortalNotificationImage = async function (file) {
    if (!file) return null;
    const fd = new FormData();
    fd.append('image', file);
    const res = await apiRequest('/portal-admin/notifications/media', {
      method: 'POST',
      body: fd,
    });
    const media = res?.data;
    if (!media?.id) throw new Error('Respuesta inesperada al subir imagen.');
    const blobRes = await apiRequestBlob(`/portal-admin/notifications/media/${media.id}`);
    const objUrl = URL.createObjectURL(blobRes.blob);
    _previewBlobUrls.push(objUrl);
    return { ...media, previewUrl: objUrl };
  };

  proto.handlePortalInlineImageSelected = async function (file) {
    if (!file) return;
    const q = this.ensurePortalQuillEditor();
    if (!q) return;
    try {
      showToast('Subiendo imagen al comunicado...', 'info');
      const uploaded = await this.uploadPortalNotificationImage(file);
      const range = q.getSelection(true) || { index: q.getLength() };
      q.insertEmbed(range.index, 'portalImage', {
        mediaId: uploaded.id,
        src: uploaded.previewUrl,
        alt: file.name || 'Imagen del comunicado',
      });
      q.setSelection(range.index + 1);
      showToast('Imagen insertada correctamente.', 'success');
    } catch (err) {
      showToast(err.message || 'No se pudo insertar la imagen', 'danger');
    } finally {
      const inp = document.getElementById('portal-notif-inline-image-input');
      if (inp) inp.value = '';
    }
  };

  proto.handlePortalBannerFileSelected = async function (file) {
    if (!file) return;
    const statusEl = document.getElementById('portal-banner-upload-status');
    const previewWrap = document.getElementById('portal-banner-preview-wrap');
    const previewImg = document.getElementById('portal-banner-preview-img');
    const mediaIdInput = document.getElementById('portal-notif-banner-media-id');
    if (statusEl) statusEl.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Validando y subiendo banner...';
    try {
      const uploaded = await this.uploadPortalNotificationImage(file);
      if (mediaIdInput) mediaIdInput.value = uploaded.id;
      if (previewImg) previewImg.src = uploaded.previewUrl;
      previewWrap?.classList.remove('d-none');
      if (statusEl) {
        statusEl.innerHTML = `<span class="text-success fw-semibold"><i class="ti ti-check me-1"></i>Banner cargado (${(uploaded.sizeBytes / 1024).toFixed(1)} KB &bull; SHA-256: ${escapeHtml(uploaded.fileHashSha256.slice(0, 12))}...)</span>`;
      }
    } catch (err) {
      if (mediaIdInput) mediaIdInput.value = '';
      previewWrap?.classList.add('d-none');
      if (statusEl) statusEl.innerHTML = `<span class="text-danger">${escapeHtml(err.message || 'Error al subir banner')}</span>`;
      showToast(err.message || 'No se pudo subir el banner', 'danger');
    }
  };

  proto.resetPortalNotificationComposer = function () {
    clearPreviewBlobUrls();
    document.getElementById('form-portal-notification')?.reset();
    document.getElementById('portal-notif-targets-wrap')?.classList.add('d-none');
    document.getElementById('portal-notif-banner-media-id').value = '';
    document.getElementById('portal-banner-preview-wrap')?.classList.add('d-none');
    document.getElementById('portal-banner-preview-img').src = '';
    document.getElementById('portal-banner-upload-status').innerHTML = '';
    this.setPortalNotificationMode('RICH_TEXT');
    this.setPortalNotificationPreviewTab(false);
    const q = this.ensurePortalQuillEditor();
    if (q) q.setText('');
  };

  proto.bindPortalNotificationComposerEvents = function () {
    if (this._portalComposerBound) return;
    this._portalComposerBound = true;

    document.getElementById('btn-portal-mode-rich')?.addEventListener('click', () => this.setPortalNotificationMode('RICH_TEXT'));
    document.getElementById('btn-portal-mode-banner')?.addEventListener('click', () => this.setPortalNotificationMode('BANNER_IMAGE'));
    document.getElementById('btn-portal-tab-compose')?.addEventListener('click', () => this.setPortalNotificationPreviewTab(false));
    document.getElementById('btn-portal-tab-preview')?.addEventListener('click', () => this.setPortalNotificationPreviewTab(true));

    document.getElementById('btn-portal-preview-desktop')?.addEventListener('click', () => {
      document.getElementById('btn-portal-preview-desktop')?.classList.add('active');
      document.getElementById('btn-portal-preview-mobile')?.classList.remove('active');
      document.getElementById('portal-preview-frame')?.classList.remove('is-mobile');
    });
    document.getElementById('btn-portal-preview-mobile')?.addEventListener('click', () => {
      document.getElementById('btn-portal-preview-mobile')?.classList.add('active');
      document.getElementById('btn-portal-preview-desktop')?.classList.remove('active');
      document.getElementById('portal-preview-frame')?.classList.add('is-mobile');
    });

    document.getElementById('portal-notif-inline-image-input')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) this.handlePortalInlineImageSelected(file);
    });

    document.getElementById('portal-notif-banner-file')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) this.handlePortalBannerFileSelected(file);
    });

    const dz = document.getElementById('portal-banner-dropzone');
    if (dz) {
      ['dragenter', 'dragover'].forEach((evt) => {
        dz.addEventListener(evt, (e) => {
          e.preventDefault();
          dz.classList.add('is-dragover');
        });
      });
      ['dragleave', 'drop'].forEach((evt) => {
        dz.addEventListener(evt, (e) => {
          e.preventDefault();
          dz.classList.remove('is-dragover');
        });
      });
      dz.addEventListener('drop', (e) => {
        const file = e.dataTransfer?.files?.[0];
        if (file) this.handlePortalBannerFileSelected(file);
      });
    }
  };

  proto.loadPortalClosedPeriods = async function () {
    try {
      const res = await apiRequest('/payroll/periods?limit=100', { signal: this.getTenantSignal?.() });
      const periods = (res?.data || []).filter((p) => p.status === 'CLOSED');
      this.portalClosedPeriods = periods;

      const filterEl = document.getElementById('portal-slips-filter-period');
      const publishEl = document.getElementById('portal-publish-period-select');
      const optsHtml = periods
        .map((p) => {
          const label = `${String(p.month).padStart(2, '0')}/${p.year} — ${p.settlementName || p.periodType}`;
          return `<option value="${escapeHtml(p.id)}">${escapeHtml(label)}</option>`;
        })
        .join('');

      if (filterEl) {
        const cur = filterEl.value;
        filterEl.innerHTML = `<option value="">Todas las liquidaciones</option>${optsHtml}`;
        if (cur) filterEl.value = cur;
      }
      if (publishEl) {
        publishEl.innerHTML = `<option value="">Seleccionar liquidación...</option>${optsHtml}`;
      }
    } catch (err) {
      if (err.name === 'AbortError') return;
      console.warn('Error cargando períodos cerrados para portal:', err.message);
    }
  };

  proto.loadPortalPayslips = async function (page = 1) {
    this.portalPayslipsPage = page;
    const tbody = document.getElementById('portal-payslips-tbody');
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-4"><span class="spinner-border spinner-border-sm me-2"></span>Cargando recibos...</td></tr>';

    const params = new URLSearchParams({ page: String(page), limit: '20' });
    const periodId = document.getElementById('portal-slips-filter-period')?.value || '';
    const status = document.getElementById('portal-slips-filter-status')?.value || '';
    const search = document.getElementById('portal-slips-search')?.value.trim() || '';
    if (periodId) params.set('payrollPeriodId', periodId);
    if (status) params.set('status', status);
    if (search) params.set('search', search);

    try {
      const res = await apiRequest(`/portal-admin/payslips?${params.toString()}`, {
        signal: this.getTenantSignal?.(),
      });
      const rows = res?.data || [];
      if (rows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-4">No hay recibos publicados para los filtros seleccionados.</td></tr>';
      } else {
        tbody.innerHTML = rows
          .map(
            (r) => `
            <tr>
              <td class="text-nowrap fw-semibold">${escapeHtml(r.fileNumber)}</td>
              <td><div class="fw-semibold text-truncate" style="max-width: 200px;" title="${escapeHtml(r.employeeName)}">${escapeHtml(r.employeeName)}</div></td>
              <td><div class="text-truncate" style="max-width: 180px;" title="${escapeHtml(r.periodLabel)}">${escapeHtml(r.periodLabel)}</div></td>
              <td class="port-money fw-semibold">${escapeHtml(fmtMoney(r.netSalary))}</td>
              <td class="text-nowrap">
                ${SIGN_BADGES[r.status] || escapeHtml(r.status)}
                ${r.employeeObservation ? `<i class="ti ti-message-exclamation text-warning ms-1" title="${escapeHtml(r.employeeObservation)}"></i>` : ''}
              </td>
              <td class="text-end">
                <div class="ui-row-actions justify-content-end">
                  <button type="button" class="ui-row-btn btn-portal-slip-pdf" data-pub-id="${escapeHtml(r.id)}" data-file="${escapeHtml(r.fileNumber)}" title="Descargar PDF A4 oficial (idéntico a Haberes)">
                    <i class="ti ti-file-type-pdf"></i>
                  </button>
                </div>
              </td>
            </tr>`
          )
          .join('');

        tbody.querySelectorAll('.btn-portal-slip-pdf').forEach((btn) => {
          btn.addEventListener('click', async () => {
            try {
              const { blob, filename } = await apiRequestBlob(`/portal-admin/payslips/${btn.dataset.pubId}/pdf`);
              triggerBlobDownload(blob, filename || `recibo_${btn.dataset.file}.pdf`);
            } catch (err) {
              showToast(err.message || 'Error al descargar PDF', 'danger');
            }
          });
        });
      }

      renderSimplePagination(document.getElementById('portal-payslips-pagination'), res.meta, (p) => this.loadPortalPayslips(p));
    } catch (err) {
      if (err.name === 'AbortError') return;
      tbody.innerHTML = `<tr><td colspan="6" class="text-center text-danger py-4">${escapeHtml(err.message)}</td></tr>`;
    }
  };

  proto.publishPortalPayslips = async function () {
    const btn = document.getElementById('btn-portal-confirm-publish');
    await withSubmitLock(btn, async () => {
      const payrollPeriodId = document.getElementById('portal-publish-period-select')?.value;
      const notifyByEmail = Boolean(document.getElementById('portal-publish-notify-email')?.checked);
      if (!payrollPeriodId) {
        showToast('Seleccioná una liquidación cerrada.', 'warning');
        return;
      }
      try {
        const res = await apiRequest('/portal-admin/payslips/publish', {
          method: 'POST',
          body: JSON.stringify({ payrollPeriodId, notifyByEmail }),
        });
        showToast(res.message || 'Recibos publicados.', 'success');
        getBootstrapModal(document.getElementById('modal-portal-publish-payslips'))?.hide();
        this.loadPortalPayslips(1);
        this.loadPortalDashboard();
      } catch (err) {
        showToast(err.message || 'No se pudieron publicar los recibos', 'danger');
      }
    });
  };

  proto.remindPortalUnsignedPayslips = async function () {
    const payrollPeriodId = document.getElementById('portal-slips-filter-period')?.value;
    if (!payrollPeriodId) {
      showToast('Filtrá primero por una liquidación específica para enviar recordatorios.', 'warning');
      return;
    }
    try {
      const res = await apiRequest('/portal-admin/payslips/remind', {
        method: 'POST',
        body: JSON.stringify({ payrollPeriodId }),
      });
      showToast(res.message || 'Recordatorios enviados.', 'success');
    } catch (err) {
      showToast(err.message || 'Error al enviar recordatorios', 'danger');
    }
  };

  proto.loadPortalNotifications = async function (page = 1) {
    this.portalNotifsPage = page;
    const tbody = document.getElementById('portal-notifications-tbody');
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-4"><span class="spinner-border spinner-border-sm me-2"></span>Cargando notificaciones...</td></tr>';

    try {
      const res = await apiRequest(`/portal-admin/notifications?page=${page}&limit=20`, {
        signal: this.getTenantSignal?.(),
      });
      const rows = res?.data || [];
      if (rows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-4">Aún no se publicaron notificaciones.</td></tr>';
      } else {
        tbody.innerHTML = rows
          .map(
            (n) => `
            <tr>
              <td>
                <div class="d-flex align-items-center gap-1">
                  <span class="fw-semibold text-truncate" style="max-width: 200px;" title="${escapeHtml(n.title)}">${escapeHtml(n.title)}</span>
                  ${MODE_BADGES[n.contentMode] || ''}
                </div>
                <div class="small text-muted text-truncate" style="max-width: 240px;" title="${escapeHtml(n.body)}">${escapeHtml(n.body)}</div>
              </td>
              <td class="text-nowrap"><span class="badge bg-secondary-lt text-secondary">${escapeHtml(n.category)}</span></td>
              <td class="text-nowrap small">${escapeHtml(SCOPE_LABELS[n.targetScope] || n.targetScope)}</td>
              <td class="text-nowrap small">
                <strong>${escapeHtml(n.metrics.read)}</strong> / ${escapeHtml(n.metrics.total)} leídas
                ${n.requiresAcknowledgement ? `<span class="text-muted"> &bull; ${escapeHtml(n.metrics.acknowledged)} acuses</span>` : ''}
              </td>
              <td class="text-nowrap small">${escapeHtml(fmtDate(n.publishedAt))}</td>
              <td class="text-end">
                <div class="ui-row-actions justify-content-end">
                  <button type="button" class="ui-row-btn btn-portal-notif-rec" data-notif-id="${escapeHtml(n.id)}" title="Ver lecturas y acuses">
                    <i class="ti ti-checks"></i>
                  </button>
                  <button type="button" class="ui-row-btn ui-row-btn--danger btn-portal-notif-del" data-notif-id="${escapeHtml(n.id)}" title="Eliminar notificación">
                    <i class="ti ti-trash"></i>
                  </button>
                </div>
              </td>
            </tr>`
          )
          .join('');

        tbody.querySelectorAll('.btn-portal-notif-rec').forEach((btn) => {
          btn.addEventListener('click', () => this.openPortalNotificationRecipients(btn.dataset.notifId));
        });
        tbody.querySelectorAll('.btn-portal-notif-del').forEach((btn) => {
          btn.addEventListener('click', () => this.deletePortalNotificationItem(btn.dataset.notifId));
        });
      }

      renderSimplePagination(document.getElementById('portal-notifications-pagination'), res.meta, (p) => this.loadPortalNotifications(p));
    } catch (err) {
      if (err.name === 'AbortError') return;
      tbody.innerHTML = `<tr><td colspan="6" class="text-center text-danger py-4">${escapeHtml(err.message)}</td></tr>`;
    }
  };

  proto.populatePortalNotifTargets = async function (scope) {
    const wrap = document.getElementById('portal-notif-targets-wrap');
    const selectEl = document.getElementById('portal-notif-targets');
    if (!wrap || !selectEl) return;

    if (scope === 'ALL_ACTIVE') {
      wrap.classList.add('d-none');
      selectEl.innerHTML = '';
      return;
    }
    wrap.classList.remove('d-none');
    selectEl.innerHTML = '<option value="">Cargando...</option>';

    const endpointMap = {
      DEPARTMENT: '/departments?limit=200',
      JOB_POSITION: '/job-positions?limit=200',
      UNION: '/unions?limit=200',
      INDIVIDUAL: '/employees?limit=200&status=ACTIVE',
    };
    try {
      const res = await apiRequest(endpointMap[scope], { signal: this.getTenantSignal?.() });
      const items = res?.data || [];
      selectEl.innerHTML = items
        .map((it) => {
          const label = scope === 'INDIVIDUAL' ? `${it.fileNumber} — ${it.lastName}, ${it.firstName}` : it.name;
          return `<option value="${escapeHtml(it.id)}">${escapeHtml(label)}</option>`;
        })
        .join('');
    } catch (err) {
      selectEl.innerHTML = '';
      showToast(err.message || 'No se pudieron cargar destinatarios', 'danger');
    }
  };

  proto.savePortalNotification = async function () {
    const btn = document.getElementById('btn-portal-save-notif');
    await withSubmitLock(btn, async () => {
      const contentMode = document.getElementById('portal-notif-content-mode')?.value || 'RICH_TEXT';
      const targetScope = document.getElementById('portal-notif-scope')?.value || 'ALL_ACTIVE';
      const targetEl = document.getElementById('portal-notif-targets');
      const targetRefIds = targetScope === 'ALL_ACTIVE'
        ? []
        : Array.from(targetEl?.selectedOptions || []).map((o) => o.value).filter(Boolean);

      const bannerMediaId = document.getElementById('portal-notif-banner-media-id')?.value || '';
      const bannerAltText = document.getElementById('portal-notif-banner-alt')?.value.trim() || '';
      const ctaLabel = document.getElementById('portal-notif-cta-label')?.value.trim() || '';
      const ctaUrl = document.getElementById('portal-notif-cta-url')?.value.trim() || '';

      let bodyHtml = null;
      let plainBody = '';
      if (contentMode === 'RICH_TEXT') {
        if (_quillInstance) {
          // Limpiar atributos src temporales (blob:) antes de enviar — el backend resuelve por data-media-id
          const clone = _quillInstance.root.cloneNode(true);
          clone.querySelectorAll('img').forEach((img) => img.removeAttribute('src'));
          bodyHtml = clone.innerHTML;
          plainBody = _quillInstance.getText().trim().slice(0, 500);
        }
      } else if (contentMode === 'BANNER_IMAGE') {
        if (!bannerMediaId) {
          showToast('Subí una imagen banner (PNG, JPG o WebP) antes de publicar.', 'warning');
          return;
        }
        plainBody = bannerAltText;
      }

      const payload = {
        title: document.getElementById('portal-notif-title')?.value.trim() || '',
        contentMode,
        body: plainBody,
        bodyHtml,
        bannerMediaId: contentMode === 'BANNER_IMAGE' ? bannerMediaId : null,
        bannerAltText: contentMode === 'BANNER_IMAGE' ? bannerAltText : null,
        ctaLabel: ctaLabel || null,
        ctaUrl: ctaUrl || null,
        category: document.getElementById('portal-notif-category')?.value || 'GENERAL',
        priority: document.getElementById('portal-notif-priority')?.value || 'INFO',
        targetScope,
        targetRefIds,
        requiresAcknowledgement: Boolean(document.getElementById('portal-notif-require-ack')?.checked),
        notifyByEmail: Boolean(document.getElementById('portal-notif-send-email')?.checked),
      };

      try {
        const res = await apiRequest('/portal-admin/notifications', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast(res.message || 'Notificación publicada.', 'success');
        this.resetPortalNotificationComposer();
        getBootstrapModal(document.getElementById('modal-portal-notification-form'))?.hide();
        this.loadPortalNotifications(1);
        this.loadPortalDashboard();
      } catch (err) {
        showToast(err.message || 'No se pudo publicar la notificación', 'danger');
      }
    });
  };

  proto.openPortalNotificationRecipients = async function (notifId) {
    const tbody = document.getElementById('portal-notif-recipients-tbody');
    if (tbody) tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-3">Cargando...</td></tr>';
    getBootstrapModal(document.getElementById('modal-portal-notification-recipients'))?.show();
    try {
      const res = await apiRequest(`/portal-admin/notifications/${notifId}/recipients?limit=100`);
      const rows = res?.data || [];
      if (!tbody) return;
      if (rows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-3">Sin destinatarios registrados.</td></tr>';
        return;
      }
      tbody.innerHTML = rows
        .map(
          (r) => `
          <tr>
            <td class="text-nowrap">${escapeHtml(r.fileNumber)}</td>
            <td>${escapeHtml(r.employeeName)}</td>
            <td class="small text-nowrap">${escapeHtml(fmtDate(r.deliveredAt))}</td>
            <td class="small text-nowrap">${r.readAt ? `<span class="text-success fw-semibold">${escapeHtml(fmtDate(r.readAt))}</span>` : '<span class="text-muted">No leída</span>'}</td>
            <td class="small text-nowrap">${r.acknowledgedAt ? `<span class="badge bg-success-lt text-success">${escapeHtml(fmtDate(r.acknowledgedAt))}</span>` : '—'}</td>
          </tr>`
        )
        .join('');
    } catch (err) {
      if (tbody) tbody.innerHTML = `<tr><td colspan="5" class="text-center text-danger py-3">${escapeHtml(err.message)}</td></tr>`;
    }
  };

  proto.deletePortalNotificationItem = async function (notifId) {
    if (!confirm('¿Eliminar esta notificación del Portal del Personal?')) return;
    try {
      const res = await apiRequest(`/portal-admin/notifications/${notifId}`, { method: 'DELETE' });
      showToast(res.message || 'Notificación eliminada.', 'success');
      this.loadPortalNotifications(this.portalNotifsPage || 1);
    } catch (err) {
      showToast(err.message || 'No se pudo eliminar', 'danger');
    }
  };
}
