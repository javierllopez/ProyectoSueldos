import { apiRequest, apiRequestBlob, showToast } from '../../api.js?v=2.3';
import { escapeHtml } from '../../utils/sanitize.js?v=sanitize-1.0';
import { getBootstrapModal, withSubmitLock } from '../../utils/helpers.js?v=helpers-2.1';
import { renderSimplePagination } from './portalDashboardAndAccounts.js?v=portal-1.0';

const DOC_TYPE_LABELS = {
  MEDICAL_CERTIFICATE: 'Certificado Médico',
  FAMILY_CERTIFICATE: 'Carga de Familia',
  ADDRESS_PROOF: 'Domicilio',
  BANK_CBU: 'CBU Bancario',
  SIRADIG_SUPPORT: 'Respaldo SiRADIG',
  UNION_AFFILIATION: 'Afiliación Sindical',
  JOB_REQUIRED_DOCUMENT: 'Doc. Requerida por Puesto',
  OTHER: 'Otro',
};

const DOC_STATUS_BADGES = {
  SUBMITTED: '<span class="badge bg-info-lt text-info">Recibido</span>',
  IN_REVIEW: '<span class="badge bg-warning-lt text-warning">En revisión</span>',
  APPROVED: '<span class="badge bg-success-lt text-success">Aprobado</span>',
  OBSERVED: '<span class="badge bg-warning-lt text-warning">Observado</span>',
  REJECTED: '<span class="badge bg-danger-lt text-danger">Rechazado</span>',
};

const EMAIL_STATUS_BADGES = {
  SENT: '<span class="badge bg-success-lt text-success">Enviado</span>',
  DEV_LOGGED: '<span class="badge bg-warning-lt text-warning">Dev Log</span>',
  FAILED: '<span class="badge bg-danger-lt text-danger">Fallido</span>',
};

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

export function registerPortalDocumentsAndSettings(proto) {
  proto.loadPortalDocuments = async function (page = 1) {
    this.portalDocsPage = page;
    const tbody = document.getElementById('portal-documents-tbody');
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-4"><span class="spinner-border spinner-border-sm me-2"></span>Cargando envíos...</td></tr>';

    const params = new URLSearchParams({ page: String(page), limit: '20' });
    const search = document.getElementById('portal-docs-search')?.value.trim() || '';
    const status = document.getElementById('portal-docs-filter-status')?.value || '';
    const documentType = document.getElementById('portal-docs-filter-type')?.value || '';
    if (search) params.set('search', search);
    if (status) params.set('status', status);
    if (documentType) params.set('documentType', documentType);

    try {
      const res = await apiRequest(`/portal-admin/documents?${params.toString()}`, {
        signal: this.getTenantSignal?.(),
      });
      const rows = res?.data || [];
      if (rows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-4">No hay documentación recibida para estos filtros.</td></tr>';
      } else {
        tbody.innerHTML = rows
          .map(
            (d) => `
            <tr>
              <td class="text-nowrap font-monospace small fw-semibold">${escapeHtml(d.trackingCode)}</td>
              <td><div class="fw-semibold text-truncate" style="max-width: 190px;" title="${escapeHtml(d.employeeName)}">${escapeHtml(d.employeeName)}</div></td>
              <td>
                <div class="fw-semibold text-truncate" style="max-width: 220px;" title="${escapeHtml(d.title)}">${escapeHtml(d.title)}</div>
                <div class="small text-muted">${escapeHtml(DOC_TYPE_LABELS[d.documentType] || d.documentType)} &bull; ${escapeHtml(d.filesCount)} archivo(s)</div>
              </td>
              <td class="text-nowrap">${DOC_STATUS_BADGES[d.status] || escapeHtml(d.status)}</td>
              <td class="small text-nowrap">${escapeHtml(fmtDateTime(d.submittedAt))}</td>
              <td class="text-end">
                <div class="ui-row-actions justify-content-end">
                  <button type="button" class="ui-row-btn btn-portal-doc-open" data-doc-id="${escapeHtml(d.id)}" title="Revisar y descargar adjuntos">
                    <i class="ti ti-eye"></i>
                  </button>
                  <button type="button" class="ui-row-btn btn-portal-doc-receipt" data-doc-id="${escapeHtml(d.id)}" data-code="${escapeHtml(d.trackingCode)}" title="Descargar constancia PDF">
                    <i class="ti ti-file-type-pdf"></i>
                  </button>
                </div>
              </td>
            </tr>`
          )
          .join('');

        tbody.querySelectorAll('.btn-portal-doc-open').forEach((btn) => {
          btn.addEventListener('click', () => this.openPortalDocumentReview(btn.dataset.docId));
        });
        tbody.querySelectorAll('.btn-portal-doc-receipt').forEach((btn) => {
          btn.addEventListener('click', async () => {
            try {
              const { blob, filename } = await apiRequestBlob(`/portal-admin/documents/${btn.dataset.docId}/receipt-pdf`);
              triggerBlobDownload(blob, filename || `constancia_${btn.dataset.code}.pdf`);
            } catch (err) {
              showToast(err.message || 'Error al descargar constancia', 'danger');
            }
          });
        });
      }

      renderSimplePagination(document.getElementById('portal-documents-pagination'), res.meta, (p) => this.loadPortalDocuments(p));
    } catch (err) {
      if (err.name === 'AbortError') return;
      tbody.innerHTML = `<tr><td colspan="6" class="text-center text-danger py-4">${escapeHtml(err.message)}</td></tr>`;
    }
  };

  proto.openPortalDocumentReview = async function (docId) {
    const detailEl = document.getElementById('portal-review-doc-detail');
    const eventsEl = document.getElementById('portal-review-events');
    if (detailEl) detailEl.innerHTML = '<div class="text-muted small py-2">Cargando detalle...</div>';
    if (eventsEl) eventsEl.innerHTML = '';
    document.getElementById('portal-review-doc-id').value = docId;
    getBootstrapModal(document.getElementById('modal-portal-document-review'))?.show();

    try {
      const res = await apiRequest(`/portal-admin/documents/${docId}`);
      const sub = res?.data;
      if (!sub) return;
      const meta = sub.metadataJson || {};

      document.getElementById('portal-review-doc-title').innerHTML = `<i class="ti ti-file-check me-2"></i>${escapeHtml(sub.trackingCode)} &mdash; ${escapeHtml(sub.title)}`;
      document.getElementById('portal-review-status').value = sub.status === 'SUBMITTED' ? 'IN_REVIEW' : sub.status;
      document.getElementById('portal-review-notes').value = sub.reviewNotes || '';

      // Panel de verificación Opción 5A para Documentación Requerida por Puesto
      const reqPanel = document.getElementById('portal-review-reqdoc-panel');
      const isReqDoc = sub.documentType === 'JOB_REQUIRED_DOCUMENT' && Boolean(sub.requiredDocumentType);
      this._currentReviewIsReqDoc = isReqDoc;
      if (reqPanel) {
        reqPanel.classList.toggle('d-none', !isReqDoc);
        if (isReqDoc) {
          const dt = sub.requiredDocumentType;
          const prev = sub.currentLegajoRecord;
          document.getElementById('portal-review-reqdoc-info').innerHTML =
            `<strong>Requisito:</strong> ${escapeHtml(dt.name)}` +
            (prev
              ? ` &bull; <strong>En legajo actual:</strong> Emisión ${escapeHtml(prev.issueDate || '—')} / Vto. ${escapeHtml(prev.expirationDate || '—')}`
              : ' &bull; <em>Sin presentación previa en legajo</em>');
          document.getElementById('portal-review-issue-date').value = meta.verifiedIssueDate || meta.issueDate || '';
          document.getElementById('portal-review-expiration-date').value = meta.verifiedExpirationDate || meta.expirationDate || '';
          document.getElementById('portal-review-doc-number').value = meta.verifiedDocumentNumber || meta.documentNumber || '';
        }
      }

      const filesHtml = (sub.files || [])
        .map(
          (f) => `
          <div class="d-flex align-items-center justify-content-between py-2 border-bottom gap-2">
            <div class="min-w-0">
              <div class="small fw-semibold text-truncate" title="${escapeHtml(f.originalFileName)}">${escapeHtml(f.originalFileName)}</div>
              <div class="text-muted" style="font-size: 11px;">${escapeHtml(f.mimeType)} &bull; ${(Number(f.sizeBytes || 0) / 1024).toFixed(1)} KB &bull; SHA-256: ${escapeHtml((f.fileHashSha256 || '').slice(0, 16))}...</div>
            </div>
            <button type="button" class="btn btn-xs btn-outline-secondary btn-portal-dl-file flex-shrink-0" data-file-id="${escapeHtml(f.id)}" data-file-name="${escapeHtml(f.originalFileName)}">
              <i class="ti ti-download me-1"></i> Descargar
            </button>
          </div>`
        )
        .join('');

      if (detailEl) {
        detailEl.innerHTML = `
          <div class="p-3 bg-light rounded border mb-3 small">
            <div><strong>Colaborador:</strong> ${escapeHtml(sub.employee?.lastName)}, ${escapeHtml(sub.employee?.firstName)} (Leg. ${escapeHtml(sub.employee?.fileNumber)})</div>
            <div><strong>Tipo:</strong> ${escapeHtml(DOC_TYPE_LABELS[sub.documentType] || sub.documentType)} &bull; <strong>Recibido:</strong> ${escapeHtml(fmtDateTime(sub.submittedAt))}</div>
            ${meta.absenceFrom || meta.absenceTo ? `<div><strong>Período reposo (Art. 209):</strong> ${escapeHtml(meta.absenceFrom || '—')} al ${escapeHtml(meta.absenceTo || '—')}</div>` : ''}
            ${meta.isPaperContingency ? '<div class="text-warning fw-semibold mt-1">Declarado en soporte papel por contingencia de conectividad (Res. MSAL 1959/2024).</div>' : ''}
            ${sub.notes ? `<div class="mt-2"><strong>Observaciones:</strong> ${escapeHtml(sub.notes)}</div>` : ''}
          </div>
          <div class="mb-2 fw-semibold small">Archivos adjuntos</div>
          <div class="border rounded px-3 mb-2">${filesHtml || '<div class="text-muted small py-2">Sin archivos.</div>'}</div>
        `;
        detailEl.querySelectorAll('.btn-portal-dl-file').forEach((btn) => {
          btn.addEventListener('click', async () => {
            try {
              const { blob, filename } = await apiRequestBlob(`/portal-admin/documents/${docId}/files/${btn.dataset.fileId}`);
              triggerBlobDownload(blob, filename || btn.dataset.fileName);
            } catch (err) {
              showToast(err.message || 'Error al descargar archivo', 'danger');
            }
          });
        });
      }

      if (eventsEl && Array.isArray(sub.events) && sub.events.length > 0) {
        eventsEl.innerHTML = `
          <div class="fw-semibold small mb-2">Bitácora de auditoría</div>
          <div class="border rounded p-2 bg-light small">
            ${sub.events
              .map(
                (ev) => `<div class="py-1 border-bottom">${escapeHtml(fmtDateTime(ev.createdAt))} &mdash; <strong>${escapeHtml(ev.actorName || ev.actorType)}</strong>: ${escapeHtml(ev.toStatus || ev.eventType)} ${ev.notes ? `(${escapeHtml(ev.notes)})` : ''}</div>`
              )
              .join('')}
          </div>
        `;
      }
    } catch (err) {
      if (detailEl) detailEl.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
    }
  };

  proto.savePortalDocumentReview = async function () {
    const btn = document.getElementById('btn-portal-save-review');
    await withSubmitLock(btn, async () => {
      const docId = document.getElementById('portal-review-doc-id')?.value;
      const status = document.getElementById('portal-review-status')?.value;
      const reviewNotes = document.getElementById('portal-review-notes')?.value.trim() || '';
      if ((status === 'REJECTED' || status === 'OBSERVED') && reviewNotes.length < 5) {
        showToast('Al rechazar u observar un trámite debés indicar el motivo (mínimo 5 caracteres).', 'warning');
        return;
      }
      const payload = { status, reviewNotes };
      if (this._currentReviewIsReqDoc) {
        payload.issueDate = document.getElementById('portal-review-issue-date')?.value || null;
        payload.expirationDate = document.getElementById('portal-review-expiration-date')?.value || null;
        payload.documentNumber = document.getElementById('portal-review-doc-number')?.value.trim() || null;
      }
      try {
        const res = await apiRequest(`/portal-admin/documents/${docId}/review`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        showToast(res.message || 'Resolución guardada.', 'success');
        getBootstrapModal(document.getElementById('modal-portal-document-review'))?.hide();
        this.loadPortalDocuments(this.portalDocsPage || 1);
        this.loadPortalDashboard();
      } catch (err) {
        showToast(err.message || 'Error al guardar resolución', 'danger');
      }
    });
  };

  proto.loadPortalConfig = async function () {
    try {
      const res = await apiRequest('/portal-admin/config', { signal: this.getTenantSignal?.() });
      const cfg = res?.data;
      if (!cfg) return;
      document.getElementById('portal-cfg-auto-invite').checked = Boolean(cfg.autoInviteOnHire);
      document.getElementById('portal-cfg-auto-publish').checked = Boolean(cfg.autoPublishOnClose);
      document.getElementById('portal-cfg-post-term-days').value = cfg.postTerminationDays ?? 90;
      document.getElementById('portal-cfg-reply-to').value = cfg.replyToEmail || '';
      document.getElementById('portal-cfg-welcome-note').value = cfg.portalWelcomeNote || '';
      document.getElementById('portal-cfg-legal-notice').value = cfg.legalNoticeText || '';
    } catch (err) {
      if (err.name === 'AbortError') return;
      showToast(err.message || 'No se pudo cargar la configuración del Portal', 'danger');
    }
  };

  proto.savePortalConfig = async function () {
    const btn = document.getElementById('btn-portal-save-config');
    await withSubmitLock(btn, async () => {
      const payload = {
        autoInviteOnHire: Boolean(document.getElementById('portal-cfg-auto-invite')?.checked),
        autoPublishOnClose: Boolean(document.getElementById('portal-cfg-auto-publish')?.checked),
        postTerminationDays: Number(document.getElementById('portal-cfg-post-term-days')?.value || 90),
        replyToEmail: document.getElementById('portal-cfg-reply-to')?.value.trim() || '',
        portalWelcomeNote: document.getElementById('portal-cfg-welcome-note')?.value.trim() || '',
        legalNoticeText: document.getElementById('portal-cfg-legal-notice')?.value.trim() || '',
      };
      try {
        const res = await apiRequest('/portal-admin/config', {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast(res.message || 'Configuración guardada.', 'success');
      } catch (err) {
        showToast(err.message || 'No se pudo guardar la configuración', 'danger');
      }
    });
  };

  proto.sendPortalTestEmail = async function () {
    const btn = document.getElementById('btn-portal-test-email');
    await withSubmitLock(btn, async () => {
      const to = document.getElementById('portal-test-email-to')?.value.trim();
      if (!to) return;
      try {
        const res = await apiRequest('/portal-admin/config/test-email', {
          method: 'POST',
          body: JSON.stringify({ to }),
        });
        showToast(res.message || 'Prueba procesada.', res.data?.status === 'FAILED' ? 'danger' : 'success');
        this.loadPortalEmailLogs();
      } catch (err) {
        showToast(err.message || 'Error en prueba de correo', 'danger');
      }
    });
  };

  proto.loadPortalEmailLogs = async function () {
    const tbody = document.getElementById('portal-email-logs-tbody');
    if (!tbody) return;
    try {
      const res = await apiRequest('/portal-admin/email-logs?limit=30', { signal: this.getTenantSignal?.() });
      const rows = res?.data || [];
      if (rows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-3">Sin correos registrados.</td></tr>';
        return;
      }
      tbody.innerHTML = rows
        .map(
          (m) => `
          <tr>
            <td class="small text-nowrap">${escapeHtml(fmtDateTime(m.sentAt))}</td>
            <td><div class="text-truncate" style="max-width: 210px;" title="${escapeHtml(m.recipientEmail)}">${escapeHtml(m.recipientEmail)}</div></td>
            <td class="small text-nowrap">${escapeHtml(m.template)}</td>
            <td class="text-nowrap">${EMAIL_STATUS_BADGES[m.status] || escapeHtml(m.status)}</td>
            <td><div class="small text-muted text-truncate" style="max-width: 220px;" title="${escapeHtml(m.errorMessage || m.subject || '')}">${escapeHtml(m.errorMessage || m.subject || '—')}</div></td>
          </tr>`
        )
        .join('');
    } catch (err) {
      if (err.name === 'AbortError') return;
      tbody.innerHTML = `<tr><td colspan="5" class="text-center text-danger py-3">${escapeHtml(err.message)}</td></tr>`;
    }
  };
}
