import { apiRequestBlob, showToast } from '../api.js?v=2.2';
import { getBootstrapModal } from '../utils/helpers.js?v=helpers-2.1';
import { registerPortalDashboardAndAccounts } from './portal/portalDashboardAndAccounts.js?v=portal-1.0';
import { registerPortalPayslipsAndNotifs } from './portal/portalPayslipsAndNotifs.js?v=portal-1.1';
import { registerPortalDocumentsAndSettings } from './portal/portalDocumentsAndSettings.js?v=portal-1.0';
import { registerPortalBranding } from './portal/portalBranding.js?v=portal-1.3';

function debounce(fn, delayMs = 280) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delayMs);
  };
}

export function registerPortalMethods(proto) {
  registerPortalDashboardAndAccounts(proto);
  registerPortalPayslipsAndNotifs(proto);
  registerPortalDocumentsAndSettings(proto);
  registerPortalBranding(proto);

  proto.setupPortalModals = function () {
    if (this._portalEventsBound) return;
    this._portalEventsBound = true;

    this.bindPortalDashboardNavigation();

    // Carga perezosa al cambiar de sección en el sidebar de Portal
    document.getElementById('portal-sidebar-nav')?.addEventListener('shown.bs.tab', (e) => {
      const target = e.target?.getAttribute('data-bs-target');
      if (target === '#pane-portal-dashboard') this.loadPortalDashboard();
      else if (target === '#pane-portal-accounts') this.loadPortalAccounts(1);
      else if (target === '#pane-portal-payslips') {
        this.loadPortalClosedPeriods();
        this.loadPortalPayslips(1);
      } else if (target === '#pane-portal-notifications') this.loadPortalNotifications(1);
      else if (target === '#pane-portal-documents') this.loadPortalDocuments(1);
      else if (target === '#pane-portal-branding') this.loadPortalBranding();
      else if (target === '#pane-portal-settings') {
        this.loadPortalConfig();
        this.loadPortalEmailLogs();
      }
      document.dispatchEvent(new CustomEvent('app:context-changed', { detail: { source: 'portal-tab', target } }));
    });

    // Cuentas y Onboarding
    document.getElementById('btn-portal-bulk-invite')?.addEventListener('click', () => this.bulkInvitePortal());
    document.getElementById('btn-portal-acc-refresh')?.addEventListener('click', () => this.loadPortalAccounts(this.portalAccountsPage || 1));
    document.getElementById('portal-acc-search')?.addEventListener('input', debounce(() => this.loadPortalAccounts(1)));
    document.getElementById('portal-acc-filter-status')?.addEventListener('change', () => this.loadPortalAccounts(1));

    // Recibos y Firmas
    document.getElementById('btn-portal-open-publish')?.addEventListener('click', async () => {
      await this.loadPortalClosedPeriods();
      getBootstrapModal(document.getElementById('modal-portal-publish-payslips'))?.show();
    });
    document.getElementById('form-portal-publish-payslips')?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.publishPortalPayslips();
    });
    document.getElementById('btn-portal-remind-unsigned')?.addEventListener('click', () => this.remindPortalUnsignedPayslips());
    document.getElementById('portal-slips-filter-period')?.addEventListener('change', () => this.loadPortalPayslips(1));
    document.getElementById('portal-slips-filter-status')?.addEventListener('change', () => this.loadPortalPayslips(1));
    document.getElementById('portal-slips-search')?.addEventListener('input', debounce(() => this.loadPortalPayslips(1)));

    // Notificaciones
    this.bindPortalNotificationComposerEvents?.();
    document.getElementById('btn-portal-new-notification')?.addEventListener('click', () => {
      this.resetPortalNotificationComposer?.();
      getBootstrapModal(document.getElementById('modal-portal-notification-form'))?.show();
    });
    document.getElementById('portal-notif-scope')?.addEventListener('change', (e) => {
      this.populatePortalNotifTargets(e.target.value);
    });
    document.getElementById('form-portal-notification')?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.savePortalNotification();
    });

    // Documentación Fehaciente
    document.getElementById('btn-portal-docs-refresh')?.addEventListener('click', () => this.loadPortalDocuments(this.portalDocsPage || 1));
    document.getElementById('portal-docs-search')?.addEventListener('input', debounce(() => this.loadPortalDocuments(1)));
    document.getElementById('portal-docs-filter-status')?.addEventListener('change', () => this.loadPortalDocuments(1));
    document.getElementById('portal-docs-filter-type')?.addEventListener('change', () => this.loadPortalDocuments(1));
    document.getElementById('form-portal-document-review')?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.savePortalDocumentReview();
    });
    document.getElementById('btn-portal-review-download-receipt')?.addEventListener('click', async () => {
      const docId = document.getElementById('portal-review-doc-id')?.value;
      if (!docId) return;
      try {
        const { blob, filename } = await apiRequestBlob(`/portal-admin/documents/${docId}/receipt-pdf`);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename || 'constancia.pdf';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch (err) {
        showToast(err.message || 'Error al descargar constancia PDF', 'danger');
      }
    });

    // Configuración, Diseño/Marca y SMTP
    this.bindPortalBrandingEvents?.();
    document.getElementById('form-portal-config')?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.savePortalConfig();
    });
    document.getElementById('form-portal-test-email')?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.sendPortalTestEmail();
    });
    document.getElementById('btn-portal-logs-refresh')?.addEventListener('click', () => this.loadPortalEmailLogs());
  };

  proto.renderPortalView = async function () {
    const compEl = document.getElementById('portal-header-company-name');
    if (compEl) compEl.textContent = this.activeCompany?.name || 'Sin empresa';

    const openLink = document.getElementById('portal-header-open-link');
    if (openLink) {
      openLink.href = this.activeCompany?.id
        ? `/portal.html?c=${encodeURIComponent(this.activeCompany.id)}`
        : '/portal.html';
    }

    if (!this.activeCompany) return;

    const activePane = document.querySelector('#portal-tab-content .tab-pane.active')?.id || 'pane-portal-dashboard';
    await this.loadPortalDashboard();
    if (activePane === 'pane-portal-accounts') await this.loadPortalAccounts(1);
    else if (activePane === 'pane-portal-payslips') {
      await this.loadPortalClosedPeriods();
      await this.loadPortalPayslips(1);
    } else if (activePane === 'pane-portal-notifications') await this.loadPortalNotifications(1);
    else if (activePane === 'pane-portal-documents') await this.loadPortalDocuments(1);
    else if (activePane === 'pane-portal-branding') await this.loadPortalBranding();
    else if (activePane === 'pane-portal-settings') {
      await this.loadPortalConfig();
      await this.loadPortalEmailLogs();
    }
  };
}
