import { apiRequest, showToast } from '../../api.js?v=2.2';
import { escapeHtml } from '../../utils/sanitize.js?v=sanitize-1.0';
import { formatCuit, getBootstrapModal, getBootstrapTab } from '../../utils/helpers.js?v=helpers-2.1';

const PORTAL_STATUS_BADGES = {
  NOT_INVITED: '<span class="badge bg-secondary-lt text-secondary">Sin invitar</span>',
  PENDING_INVITE: '<span class="badge bg-warning-lt text-warning">Pendiente</span>',
  ACTIVE: '<span class="badge bg-success-lt text-success">Activa</span>',
  SUSPENDED: '<span class="badge bg-danger-lt text-danger">Suspendida</span>',
  REVOKED: '<span class="badge bg-dark-lt text-dark">Revocada</span>',
};

const EMAIL_STATUS_BADGES = {
  SENT: '<span class="badge bg-success-lt text-success">Enviado</span>',
  DEV_LOGGED: '<span class="badge bg-warning-lt text-warning">Dev Log</span>',
  FAILED: '<span class="badge bg-danger-lt text-danger">Fallido</span>',
};

const DOC_STATUS_LABELS = {
  SUBMITTED: 'Recibido',
  IN_REVIEW: 'En revisión',
  APPROVED: 'Aprobado',
  OBSERVED: 'Observado',
  REJECTED: 'Rechazado',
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

export function showPortalDevLinkModal(url) {
  const input = document.getElementById('portal-dev-link-input');
  if (input) input.value = url;
  getBootstrapModal(document.getElementById('modal-portal-dev-link'))?.show();
}

export function renderSimplePagination(containerEl, meta, onPageChange) {
  if (!containerEl || !meta) return;
  const total = meta.total || 0;
  const page = meta.page || 1;
  const totalPages = meta.totalPages || 1;

  containerEl.innerHTML = `
    <span>Total: <strong>${escapeHtml(total)}</strong> registro(s) &bull; Página ${escapeHtml(page)} de ${escapeHtml(totalPages)}</span>
    <div class="d-flex gap-1">
      <button type="button" class="btn btn-xs btn-outline-secondary" data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>Anterior</button>
      <button type="button" class="btn btn-xs btn-outline-secondary" data-page="${page + 1}" ${page >= totalPages ? 'disabled' : ''}>Siguiente</button>
    </div>
  `;

  containerEl.querySelectorAll('button[data-page]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = Number(btn.dataset.page);
      if (target >= 1 && target <= totalPages) onPageChange(target);
    });
  });
}

export function registerPortalDashboardAndAccounts(proto) {
  proto.loadPortalDashboard = async function () {
    const signal = this.getTenantSignal?.();
    try {
      const res = await apiRequest('/portal-admin/dashboard', { signal });
      const d = res?.data;
      if (!d) return;

      const setTxt = (id, txt) => {
        const el = document.getElementById(id);
        if (el) el.textContent = String(txt);
      };

      setTxt('portal-kpi-active', d.accounts.ACTIVE);
      setTxt('portal-kpi-active-sub', `de ${d.totalActiveEmployees} colaboradores activos`);
      setTxt('portal-kpi-pending-invites', d.accounts.PENDING_INVITE);
      setTxt('portal-kpi-sign-rate', `${d.payslips.signRate}%`);
      setTxt('portal-kpi-sign-sub', `${d.payslips.totalSigned} firmados / ${d.payslips.totalPublished} publicados`);
      setTxt('portal-kpi-attention', `${d.payslips.SIGNED_DISCONFORM} / ${d.pendingDocumentsCount}`);

      setTxt('portal-badge-pending-accounts', d.accounts.PENDING_INVITE);
      setTxt('portal-badge-unsigned-slips', Math.max(0, d.payslips.totalPublished - d.payslips.totalSigned));
      setTxt('portal-badge-pending-docs', d.pendingDocumentsCount);

      const docsEl = document.getElementById('portal-dash-recent-docs');
      if (docsEl) {
        if (!d.recentDocuments?.length) {
          docsEl.innerHTML = '<div class="text-muted small">Sin presentaciones recibidas aún.</div>';
        } else {
          docsEl.innerHTML = d.recentDocuments
            .map(
              (doc) => `
              <div class="d-flex align-items-center justify-content-between py-2 border-bottom gap-2">
                <div class="min-w-0">
                  <div class="fw-semibold small text-truncate" title="${escapeHtml(doc.title)}">
                    ${escapeHtml(doc.trackingCode)} &mdash; ${escapeHtml(doc.title)}
                  </div>
                  <div class="small text-muted text-truncate">
                    ${escapeHtml(doc.employee?.lastName)}, ${escapeHtml(doc.employee?.firstName)} &bull; ${escapeHtml(fmtDateTime(doc.submittedAt))}
                  </div>
                </div>
                <span class="badge bg-secondary-lt text-secondary flex-shrink-0">${escapeHtml(DOC_STATUS_LABELS[doc.status] || doc.status)}</span>
              </div>`
            )
            .join('');
        }
      }

      const mailsEl = document.getElementById('portal-dash-recent-emails');
      if (mailsEl) {
        if (!d.recentEmailLogs?.length) {
          mailsEl.innerHTML = '<div class="text-muted small">Sin correos emitidos aún.</div>';
        } else {
          mailsEl.innerHTML = d.recentEmailLogs
            .map(
              (m) => `
              <div class="d-flex align-items-center justify-content-between py-2 border-bottom gap-2">
                <div class="min-w-0">
                  <div class="fw-semibold small text-truncate" title="${escapeHtml(m.recipientEmail)}">${escapeHtml(m.recipientEmail)}</div>
                  <div class="small text-muted">${escapeHtml(m.template)} &bull; ${escapeHtml(fmtDateTime(m.sentAt))}</div>
                </div>
                <span class="flex-shrink-0">${EMAIL_STATUS_BADGES[m.status] || escapeHtml(m.status)}</span>
              </div>`
            )
            .join('');
        }
      }
    } catch (err) {
      if (err.name === 'AbortError') return;
      showToast(err.message || 'Error al cargar resumen del Portal', 'danger');
    }
  };

  proto.loadPortalAccounts = async function (page = 1) {
    this.portalAccountsPage = page;
    const tbody = document.getElementById('portal-accounts-tbody');
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-4"><span class="spinner-border spinner-border-sm me-2"></span>Cargando cuentas...</td></tr>';

    const search = document.getElementById('portal-acc-search')?.value.trim() || '';
    const status = document.getElementById('portal-acc-filter-status')?.value || '';
    const params = new URLSearchParams({ page: String(page), limit: '20' });
    if (search) params.set('search', search);
    if (status) params.set('status', status);

    try {
      const res = await apiRequest(`/portal-admin/accounts?${params.toString()}`, {
        signal: this.getTenantSignal?.(),
      });
      const rows = res?.data || [];
      if (rows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-4">No se encontraron colaboradores con los filtros aplicados.</td></tr>';
      } else {
        tbody.innerHTML = rows
          .map((r) => {
            const hasEmail = Boolean(r.email);
            const canToggleSuspend = r.portalStatus === 'ACTIVE' || r.portalStatus === 'SUSPENDED';
            const toggleLabel = r.portalStatus === 'SUSPENDED' ? 'Reactivar' : 'Suspender';
            const toggleNext = r.portalStatus === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED';
            const toggleIcon = r.portalStatus === 'SUSPENDED' ? 'ti-user-check' : 'ti-user-off';
            return `
              <tr>
                <td class="text-nowrap fw-semibold">${escapeHtml(r.fileNumber)}</td>
                <td>
                  <div class="fw-semibold text-truncate" style="max-width: 210px;" title="${escapeHtml(r.fullName)}">${escapeHtml(r.fullName)}</div>
                  <div class="small text-muted text-nowrap">${escapeHtml(formatCuit(r.cuil))}</div>
                </td>
                <td>
                  <div class="text-truncate" style="max-width: 200px;" title="${escapeHtml(r.email || 'Sin correo')}">${escapeHtml(r.email || 'Sin correo')}</div>
                </td>
                <td><div class="text-truncate" style="max-width: 140px;" title="${escapeHtml(r.departmentName)}">${escapeHtml(r.departmentName)}</div></td>
                <td class="text-nowrap">${PORTAL_STATUS_BADGES[r.portalStatus] || escapeHtml(r.portalStatus)}</td>
                <td class="text-end">
                  <div class="ui-row-actions justify-content-end">
                    ${
                      r.portalStatus !== 'ACTIVE'
                        ? `<button type="button" class="ui-row-btn btn-portal-invite" data-emp-id="${escapeHtml(r.employeeId)}" title="Enviar invitación de onboarding" ${!hasEmail ? 'disabled' : ''}>
                             <i class="ti ti-mail-forward"></i>
                           </button>`
                        : `<button type="button" class="ui-row-btn btn-portal-reset" data-emp-id="${escapeHtml(r.employeeId)}" title="Enviar correo de recuperación de contraseña">
                             <i class="ti ti-key"></i>
                           </button>`
                    }
                    ${
                      canToggleSuspend
                        ? `<button type="button" class="ui-row-btn ${toggleNext === 'SUSPENDED' ? 'ui-row-btn--warn' : 'ui-row-btn--success'} btn-portal-status" data-emp-id="${escapeHtml(r.employeeId)}" data-next-status="${toggleNext}" title="${toggleLabel} acceso">
                             <i class="ti ${toggleIcon}"></i>
                           </button>`
                        : ''
                    }
                  </div>
                </td>
              </tr>`;
          })
          .join('');

        tbody.querySelectorAll('.btn-portal-invite').forEach((btn) => {
          btn.addEventListener('click', () => this.invitePortalEmployee(btn.dataset.empId));
        });
        tbody.querySelectorAll('.btn-portal-reset').forEach((btn) => {
          btn.addEventListener('click', () => this.sendPortalReset(btn.dataset.empId));
        });
        tbody.querySelectorAll('.btn-portal-status').forEach((btn) => {
          btn.addEventListener('click', () => this.togglePortalAccountStatus(btn.dataset.empId, btn.dataset.nextStatus));
        });
      }

      renderSimplePagination(document.getElementById('portal-accounts-pagination'), res.meta, (p) => this.loadPortalAccounts(p));
    } catch (err) {
      if (err.name === 'AbortError') return;
      tbody.innerHTML = `<tr><td colspan="6" class="text-center text-danger py-4">${escapeHtml(err.message || 'Error al cargar cuentas')}</td></tr>`;
    }
  };

  proto.invitePortalEmployee = async function (employeeId) {
    try {
      const res = await apiRequest(`/portal-admin/accounts/${employeeId}/invite`, { method: 'POST' });
      showToast(res.message || 'Invitación procesada.', res.data?.emailStatus === 'FAILED' ? 'warning' : 'success');
      if (res.data?.devActivationUrl) showPortalDevLinkModal(res.data.devActivationUrl);
      this.loadPortalAccounts(this.portalAccountsPage || 1);
      this.loadPortalDashboard();
    } catch (err) {
      showToast(err.message || 'No se pudo enviar la invitación', 'danger');
    }
  };

  proto.sendPortalReset = async function (employeeId) {
    try {
      const res = await apiRequest(`/portal-admin/accounts/${employeeId}/send-reset`, { method: 'POST' });
      showToast(res.message || 'Correo de recuperación enviado.', 'success');
      if (res.data?.devResetUrl) showPortalDevLinkModal(res.data.devResetUrl);
    } catch (err) {
      showToast(err.message || 'No se pudo enviar recuperación', 'danger');
    }
  };

  proto.togglePortalAccountStatus = async function (employeeId, nextStatus) {
    try {
      const res = await apiRequest(`/portal-admin/accounts/${employeeId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      showToast(res.message || 'Estado actualizado.', 'success');
      this.loadPortalAccounts(this.portalAccountsPage || 1);
      this.loadPortalDashboard();
    } catch (err) {
      showToast(err.message || 'No se pudo actualizar el estado', 'danger');
    }
  };

  proto.bulkInvitePortal = async function () {
    try {
      const res = await apiRequest('/portal-admin/accounts/bulk-invite', { method: 'POST' });
      showToast(res.message || 'Invitaciones masivas procesadas.', 'success');
      this.loadPortalAccounts(1);
      this.loadPortalDashboard();
    } catch (err) {
      showToast(err.message || 'Error al invitar en lote', 'danger');
    }
  };

  proto.bindPortalDashboardNavigation = function () {
    document.getElementById('btn-portal-goto-docs')?.addEventListener('click', () => {
      const el = document.getElementById('side-portal-documents');
      if (el) getBootstrapTab(el)?.show();
    });
    document.getElementById('btn-portal-goto-settings')?.addEventListener('click', () => {
      const el = document.getElementById('side-portal-settings');
      if (el) getBootstrapTab(el)?.show();
    });
    document.getElementById('btn-portal-copy-dev-link')?.addEventListener('click', async () => {
      const val = document.getElementById('portal-dev-link-input')?.value || '';
      if (!val) return;
      try {
        await navigator.clipboard.writeText(val);
        showToast('Enlace copiado al portapapeles.', 'success');
      } catch {
        showToast('Copiá el enlace manualmente desde el campo.', 'warning');
      }
    });
  };
}
