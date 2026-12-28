import { apiRequest, bootstrapSession, storage, showToast, escapeHtml, setDefaultTenantSignalProvider } from './api.js?v=2.3';
import { logout } from './auth.js?v=2.3';
import { formatCuit, ARCA_T03_ACTIVITIES, getArcaActivityInfo } from './utils/helpers.js?v=helpers-2.1';
import { initContextualHelp } from './utils/helpContext.js?v=help-2.4';

// Submódulos desacoplados de vistas
import { registerAdminMethods } from './modules/admin.view.js?v=admin-2.4';
import { registerCompanyProfileMethods } from './modules/companyProfile.view.js?v=profile-2.2';
import { registerPersonnelMethods } from './modules/personnel.view.js?v=personnel-4.5';
import { registerDisciplinaryMethods } from './modules/disciplinary.view.js?v=disciplinary-1.9';
import { registerPayrollMethods } from './modules/payroll.view.js?v=payroll-5.18';
import { registerSalaryScalesMethods } from './modules/salaryScales.view.js?v=scales-3.9';
import { registerConceptsMethods } from './modules/concepts.view.js?v=concepts-2.9';
import { registerMatricesAndSettingsMethods } from './modules/matricesAndSettings.view.js?v=matrices-2.8';
import { registerEmbargoesMethods } from './modules/embargoes.view.js?v=embargoes-2.4';
import { registerIncomeTaxMethods, createDefaultIncomeTaxState } from './modules/incomeTax.view.js?v=payroll-2.13';
import { registerReportsMethods } from './modules/reports.view.js?v=reports-2.9';
import { registerPortalMethods } from './modules/portal.view.js?v=portal-1.5';

export { ARCA_T03_ACTIVITIES, getArcaActivityInfo };

class AppController {
  constructor() {
    this.user = null;
    this.account = null;
    this.companies = [];
    this.activeCompany = null;
    this.users = [];
    this.employees = [];
    this.employeesPage = 1;
    this.employeesPageSize = 5;
    this.pendingImportEmployees = [];
    this.departments = [];
    this.departmentsPage = 1;
    this.departmentsPageSize = 5;
    this.pendingImportDepartments = [];
    this.jobPositions = [];
    this.jobPositionsPage = 1;
    this.jobPositionsPageSize = 5;
    this.pendingImportJobPositions = [];
    this.arcaActivities = ARCA_T03_ACTIVITIES;
    this.arcaCcts = [];
    this._arcaCctsCompanyId = null;
    this._arcaCctsPromise = null;
    this.workShifts = [];
    this.workShiftsPage = 1;
    this.workShiftsPageSize = 5;
    this.currentWorkShiftDetails = [];
    this.healthInsurances = [];
    this.healthInsurancesPage = 1;
    this.healthInsurancesPageSize = 5;
    this.unions = [];
    this.unionsPage = 1;
    this.unionsPageSize = 5;
    this.mutuals = [];
    this.mutualsPage = 1;
    this.mutualsPageSize = 5;
    this.kinships = [];
    this.kinshipsPage = 1;
    this.kinshipsPageSize = 5;
    this.currentEmployeeRelatives = [];
    this.currentEmployeeConcepts = [];
    this.currentMassIncreasePreview = [];

    // Estado del Módulo de Liquidación de Sueldos
    this.payrollSettlementTypes = [];
    this.settlementTypesPage = 1;
    this.settlementTypesPageSize = 10;
    this.payrollPeriods = [];
    this.payrollPeriodsPage = 1;
    this.payrollPeriodsPageSize = 5;
    this.selectedPeriodId = null;

    this.payrollSlips = [];
    this.payrollSlipsPage = 1;
    this.payrollSlipsPageSize = 5;

    this.payrollConcepts = [];
    this.allPayrollConcepts = [];
    this.payrollConceptsPage = 1;
    this.payrollConceptsPageSize = 5;

    this.payrollMatrices = [];
    this.payrollMatricesPage = 1;
    this.payrollMatricesPageSize = 5;
    this.matrixFormRows = [];

    this.payrollFixedValues = [];
    this.payrollFixedValuesPage = 1;
    this.payrollFixedValuesPageSize = 5;

    this.salaryScales = [];
    this.payrollSalaryScales = [];
    this.activeFiscalPeriod = null;
    this.payrollSalaryScalesPage = 1;
    this.payrollSalaryScalesPageSize = 5;
    this.currentScaleMassIncreasePreview = [];

    this.payrollSettings = null;
    this.novedadesList = [];
    this.incomeTaxState = createDefaultIncomeTaxState();
    this._tenantResetHooks = [];
    setDefaultTenantSignalProvider(() => this.getTenantSignal());
  }

  registerTenantResetHook(fn) {
    if (typeof fn === 'function' && !this._tenantResetHooks.includes(fn)) {
      this._tenantResetHooks.push(fn);
    }
  }

  async loadAppPartials() {
    if (this._partialsLoaded) return;
    this._loadedPartialFiles = this._loadedPartialFiles || new Set();
    this._loadingPartialPromises = this._loadingPartialPromises || new Map();
    this._initializedModuleSetups = this._initializedModuleSetups || new Set();

    await this.ensurePartialFiles(['/partials/core-views.html'], []);
    const loader = document.getElementById('app-bootstrap-loader');
    if (loader) loader.remove();
    this._partialsLoaded = true;
  }

  async ensurePartialFiles(viewFiles = [], modalFiles = []) {
    const PARTIALS_VERSION = 'partials-6.1';
    this._loadedPartialFiles = this._loadedPartialFiles || new Set();
    this._loadingPartialPromises = this._loadingPartialPromises || new Map();

    const fetchOne = async (url, kind) => {
      if (this._loadedPartialFiles.has(url)) return;
      if (this._loadingPartialPromises.has(url)) {
        await this._loadingPartialPromises.get(url);
        return;
      }
      const p = (async () => {
        const res = await fetch(`${url}?v=${PARTIALS_VERSION}`);
        if (!res.ok) {
          throw new Error(`No se pudo cargar ${url} (HTTP ${res.status})`);
        }
        const html = await res.text();
        if (kind === 'view') {
          const viewsContainer = document.getElementById('app-views-container');
          if (viewsContainer) viewsContainer.insertAdjacentHTML('beforeend', html);
        } else {
          const modalsAnchor = document.getElementById('app-modals-anchor');
          if (modalsAnchor) {
            modalsAnchor.insertAdjacentHTML('beforebegin', html);
          } else {
            document.body.insertAdjacentHTML('beforeend', html);
          }
        }
        this._loadedPartialFiles.add(url);
      })().finally(() => {
        this._loadingPartialPromises.delete(url);
      });
      this._loadingPartialPromises.set(url, p);
      await p;
    };

    await Promise.all([
      ...viewFiles.map((u) => fetchOne(u, 'view')),
      ...modalFiles.map((u) => fetchOne(u, 'modal')),
    ]);
  }

  async ensureModuleLoaded(viewName) {
    this._initializedModuleSetups = this._initializedModuleSetups || new Set();
    if (viewName === 'employees') {
      await this.ensurePartialFiles(
        ['/partials/personnel-view.html'],
        ['/partials/personnel-modals.html', '/partials/reports-disciplinary-modals.html']
      );
      if (!this._initializedModuleSetups.has('employees')) {
        this._initializedModuleSetups.add('employees');
        this.setupPersonnelModals();
        this.setupDisciplinaryModals?.();
      }
    } else if (viewName === 'payroll') {
      await this.ensurePartialFiles(
        ['/partials/payroll-view.html'],
        ['/partials/payroll-modals.html', '/partials/reports-disciplinary-modals.html']
      );
      if (!this._initializedModuleSetups.has('payroll')) {
        this._initializedModuleSetups.add('payroll');
        this.setupPayrollModals();
        this.setupPayrollNavigation();
      }
    } else if (viewName === 'portal') {
      await this.ensurePartialFiles(
        ['/partials/portal-view.html'],
        ['/partials/portal-modals.html']
      );
      if (!this._initializedModuleSetups.has('portal')) {
        this._initializedModuleSetups.add('portal');
        this.setupPortalModals?.();
      }
    }
    this.syncActiveCompanyLabels();
  }

  syncActiveCompanyLabels() {
    if (this.activeCompany) {
      const name = this.activeCompany.name || '';
      const dashActiveName = document.getElementById('dash-active-company-name');
      const dashActiveCuit = document.getElementById('dash-active-company-cuit');
      const dashActiveAvatar = document.getElementById('dash-active-company-avatar');
      const statActiveComp = document.getElementById('stat-active-company');
      if (dashActiveName) dashActiveName.textContent = name;
      if (dashActiveCuit) dashActiveCuit.textContent = formatCuit(this.activeCompany.cuit);
      if (dashActiveAvatar) dashActiveAvatar.textContent = (name || 'PS').substring(0, 2).toUpperCase();
      if (statActiveComp) statActiveComp.textContent = name;
      const admTenantIndicator = document.getElementById('adm-active-tenant-indicator');
      if (admTenantIndicator) admTenantIndicator.textContent = `Empresa Activa: ${name}`;
      const admKpiActive = document.getElementById('adm-kpi-active-company');
      if (admKpiActive) admKpiActive.textContent = name;
      const persTenantName = document.getElementById('personnel-header-company-name');
      if (persTenantName) persTenantName.textContent = name;
      document.querySelectorAll('.personnel-active-company-name-sync').forEach((el) => {
        el.textContent = name;
      });
      const payTenantName = document.getElementById('payroll-header-company-name');
      if (payTenantName) payTenantName.textContent = name;
      document.querySelectorAll('.payroll-active-company-name-sync').forEach((el) => {
        el.textContent = name;
      });
      const portalTenantName = document.getElementById('portal-header-company-name');
      if (portalTenantName) portalTenantName.textContent = name;
    }
    if (this.user) {
      const isAdmin = this.user.role === 'OWNER' || this.user.role === 'ADMIN';
      document.querySelectorAll('.admin-only').forEach((el) => {
        el.classList.toggle('d-none', !isAdmin);
      });
      const isOwner = this.user.role === 'OWNER';
      document.querySelectorAll('.owner-only').forEach((el) => {
        el.classList.toggle('d-none', !isOwner);
      });
    }
  }

  async init() {
    // 1. Verificar sesión en memoria o restaurarla vía cookie HttpOnly (/auth/refresh)
    if (!storage.getToken()) {
      const restored = await bootstrapSession();
      if (!restored) {
        window.location.href = '/login.html';
        return;
      }
    }

    if (!document.body.dataset.triggerClickBound) {
      document.body.dataset.triggerClickBound = '1';
      document.addEventListener('click', (e) => {
        const trigger = e.target?.closest?.('[data-trigger-click]');
        if (!trigger) return;
        const targetId = trigger.getAttribute('data-trigger-click');
        if (targetId) {
          document.getElementById(targetId)?.click();
        }
      });
    }

    try {
      // 2. Obtener perfil de usuario y cargar vistas/modales HTML en paralelo
      const [meRes] = await Promise.all([
        apiRequest('/auth/me'),
        this.loadAppPartials(),
      ]);
      this.user = meRes.data.user;
      this.account = this.user.account;
      storage.setUser(this.user);

      this.renderUserInfo();

      // 3. Cargar empresas
      await this.loadCompanies();

      // 4. Configurar eventos de navegación core (los modales de Personal/Sueldos/Portal se montan lazy al abrir el módulo)
      this.setupNavigation();
      this.setupCompanyModals();
      this.setupCompanyProfileForm();
      this.setupUserModals();
      initContextualHelp();

      // 5. Cargar vista inicial
      await this.showView('dashboard');
    } catch (err) {
      console.error('Error al inicializar la aplicación:', err);
      if (err.status === 401) {
        storage.clearSession();
        window.location.href = '/login.html';
      } else {
        const loader = document.getElementById('app-bootstrap-loader');
        if (loader) {
          loader.innerHTML = '';
          const alertEl = document.createElement('div');
          alertEl.className = 'alert alert-danger d-inline-block text-start';
          alertEl.textContent = err.message || 'Error al cargar los módulos del sistema.';
          loader.appendChild(alertEl);
        }
        showToast(err.message || 'Error al conectar con el servidor', 'danger');
      }
    }
  }

  renderUserInfo() {
    document.querySelectorAll('.user-fullname').forEach((el) => {
      el.textContent = `${this.user.firstName} ${this.user.lastName}`;
    });
    document.querySelectorAll('.user-role-badge').forEach((el) => {
      el.textContent = this.user.role;
      const isHeaderBadge = Boolean(el.closest('header'));
      if (isHeaderBadge) {
        el.className = 'user-role-badge badge header-role-badge';
      } else {
        el.className = `user-role-badge badge ${this.user.role === 'OWNER' ? 'bg-primary-lt' : 'bg-secondary-lt'}`;
      }
    });
    document.querySelectorAll('.account-name').forEach((el) => {
      el.textContent = this.account?.name || 'Mi Cuenta';
    });

    const logoutBtn = document.getElementById('btn-logout');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', (e) => {
        e.preventDefault();
        logout();
      });
    }

    // Ocultar botones de administración si el usuario no es OWNER o ADMIN
    const isAdmin = this.user.role === 'OWNER' || this.user.role === 'ADMIN';
    document.querySelectorAll('.admin-only').forEach((el) => {
      if (!isAdmin) el.classList.add('d-none');
    });

    const isOwner = this.user.role === 'OWNER';
    document.querySelectorAll('.owner-only').forEach((el) => {
      if (!isOwner) el.classList.add('d-none');
    });
  }

  async ensureArcaCctsLoaded(force = false) {
    const activeId = this.activeCompany?.id || storage.getActiveCompanyId() || null;
    if (!force && this._arcaCctsCompanyId === activeId && Array.isArray(this.arcaCcts) && this.arcaCcts.length > 0) {
      return this.arcaCcts;
    }
    if (!force && this._arcaCctsPromise && this._arcaCctsPromiseCompanyId === activeId) {
      return this._arcaCctsPromise;
    }

    this._arcaCctsPromiseCompanyId = activeId;
    this._arcaCctsPromise = apiRequest('/arca-ccts')
      .then((res) => {
        const list = res?.data || [];
        this.arcaCcts = list;
        this._arcaCctsCompanyId = activeId;
        return list;
      })
      .finally(() => {
        this._arcaCctsPromise = null;
      });

    return this._arcaCctsPromise;
  }

  async loadCompanies() {
    try {
      const res = await apiRequest('/companies?limit=100');
      this.companies = res.data || [];
      this.renderCompanySelector();
    } catch (err) {
      console.error('Error al cargar empresas:', err);
    }
  }

  renderCompanySelector() {
    const selectorBtn = document.getElementById('active-company-btn');
    const dropdownMenu = document.getElementById('company-selector-dropdown');
    if (!selectorBtn || !dropdownMenu) return;

    dropdownMenu.innerHTML = '';

    if (this.companies.length === 0) {
      selectorBtn.innerHTML = '<span class="text-muted"><i class="ti ti-building me-1"></i> Sin empresas</span>';
      this.activeCompany = null;
      storage.setActiveCompanyId(null);
      return;
    }

    // Identificar empresa activa
    const storedId = storage.getActiveCompanyId();
    this.activeCompany = this.companies.find((c) => c.id === storedId) || this.companies[0];
    storage.setActiveCompanyId(this.activeCompany.id);

    selectorBtn.innerHTML = `
      <span class="d-flex align-items-center text-truncate" style="max-width: 180px;">
        <span class="company-badge-indicator"></span>
        <strong class="text-truncate">${escapeHtml(this.activeCompany.name)}</strong>
      </span>
    `;

    // Actualizar etiquetas de empresa activa y visibilidad por rol
    this.syncActiveCompanyLabels();

    // Llenar dropdown
    this.companies.forEach((company) => {
      const isSelected = company.id === this.activeCompany.id;
      const item = document.createElement('a');
      item.className = `dropdown-item d-flex align-items-center justify-content-between ${isSelected ? 'active' : ''}`;
      item.href = '#';
      item.innerHTML = `
        <span class="d-flex align-items-center gap-2">
          <i class="ti ti-building"></i>
          <span>${escapeHtml(company.name)}</span>
        </span>
        <small class="text-muted">${escapeHtml(formatCuit(company.cuit))}</small>
      `;

      item.addEventListener('click', (e) => {
        e.preventDefault();
        this.selectCompany(company);
      });

      dropdownMenu.appendChild(item);
    });

    // Opción para registrar nueva empresa (Exclusivo para el rol OWNER)
    if (this.user?.role === 'OWNER') {
      const divider = document.createElement('div');
      divider.className = 'dropdown-divider';
      dropdownMenu.appendChild(divider);

      const newCompanyItem = document.createElement('a');
      newCompanyItem.className = 'dropdown-item text-primary';
      newCompanyItem.href = '#';
      newCompanyItem.innerHTML = '<i class="ti ti-plus me-1"></i> Nueva Empresa';
      newCompanyItem.addEventListener('click', (e) => {
        e.preventDefault();
        this.openNewCompanyForm();
      });
      dropdownMenu.appendChild(newCompanyItem);
    }
  }

  resetTenantState() {
    if (this._tenantAbortController) {
      try {
        this._tenantAbortController.abort();
      } catch (_) {
        // Ignorar abort previo
      }
    }
    this._tenantAbortController = typeof AbortController !== 'undefined' ? new AbortController() : null;
    this.arcaCcts = [];
    this._arcaCctsCompanyId = null;
    this._arcaCctsPromise = null;
    this._arcaRefCompanyId = null;
    this._arcaRefPromise = null;
    this._empModalAuxCompanyId = null;
    this._empModalAuxPromise = null;
    this._affilConceptsCompanyId = null;
    this._affilConceptsPromise = null;
    this.salaryScales = [];
    this.payrollSalaryScales = [];
    this.activeFiscalPeriod = null;
    this.fiscalPeriodsList = [];
    this.allPayrollConcepts = [];
    this.payrollConcepts = [];
    this._cachedActiveEmployees = null;
    this._cachedActiveEmployeesTime = 0;
    this.cachedEmployees = [];
    this.employees = [];
    this.payrollPeriods = [];
    this.selectedPeriodId = null;
    this.payrollSlips = [];
    this.documentTypes = [];
    this._selectedJobPositionReqDocs = [];
    this._lastDocReport = null;
    this.incomeTaxState = createDefaultIncomeTaxState();

    // Limpieza integral de catálogos, borradores y controladores por módulo (ALT-20)
    this.departments = [];
    this.jobPositions = [];
    this.workShifts = [];
    this.currentWorkShiftDetails = [];
    this.healthInsurances = [];
    this.unions = [];
    this.mutuals = [];
    this.kinships = [];
    this.currentEmployeeRelatives = [];
    this.currentEmployeeConcepts = [];
    this.currentMassIncreasePreview = [];
    this.pendingImportEmployees = [];
    this.pendingImportDepartments = [];
    this.pendingImportJobPositions = [];
    this.payrollSettlementTypes = [];
    this.payrollMatrices = [];
    this.matrixFormRows = [];
    this.payrollFixedValues = [];
    this.payrollSettings = null;
    this.novedadesList = [];
    this.currentScaleMassIncreasePreview = [];
    this.discIncidentTypes = [];
    this.discSanctionTypes = [];
    this.discIncidents = [];
    this.discSanctions = [];
    this.currentDisciplinaryReportData = null;
    this.currentEmployeeDisciplinaryHistory = null;
    if (typeof this.destroyDisciplinaryApexCharts === 'function') {
      try { this.destroyDisciplinaryApexCharts(); } catch {}
    }
    this.currentEmbargoesList = [];
    this.cachedEmbargoConcepts = [];
    this._bankAccData = null;
    this._bankAccLastDownloadedBatch = null;
    this._pendingCloseContext = null;
    this.currentLsdAuditErrors = [];
    this.currentLsdAuditPeriodKey = null;
    this.currentPayslipAuditData = null;
    this._retroLastPreview = null;
    this._retroSelectedEmpIds = null;
    this._finalWizardState = null;

    for (const ctrl of [this._periodsAbortCtrl, this._closePreviewAbortCtrl, this._bankAccAbortController]) {
      if (ctrl && typeof ctrl.abort === 'function') {
        try { ctrl.abort(); } catch {}
      }
    }
    this._periodsAbortCtrl = null;
    this._closePreviewAbortCtrl = null;
    this._bankAccAbortController = null;

    if (this._brandingLogoBlobUrl) {
      try { URL.revokeObjectURL(this._brandingLogoBlobUrl); } catch {}
      this._brandingLogoBlobUrl = null;
    }
    if (Array.isArray(this._previewBlobUrls)) {
      for (const u of this._previewBlobUrls) {
        try { URL.revokeObjectURL(u); } catch {}
      }
      this._previewBlobUrls = [];
    }
    if (Array.isArray(this._tenantResetHooks)) {
      for (const hook of this._tenantResetHooks) {
        try { hook(); } catch {}
      }
    }
  }

  getTenantSignal() {
    if (!this._tenantAbortController && typeof AbortController !== 'undefined') {
      this._tenantAbortController = new AbortController();
    }
    return this._tenantAbortController?.signal;
  }

  selectCompany(company, refresh = true) {
    this.activeCompany = company;
    storage.setActiveCompanyId(company.id);
    this.resetTenantState();
    this.renderCompanySelector();
    showToast(`Empresa activa: ${company.name}`);
    if (refresh && this.currentView !== 'company-profile') {
      this.refreshCurrentView();
    }
  }

  setupNavigation() {
    const navLinks = document.querySelectorAll('[data-view-target]');
    navLinks.forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const targetView = link.getAttribute('data-view-target');
        if (targetView === 'company-profile') {
          if (this.activeCompany) {
            this.openEditCompanyForm(this.activeCompany);
          } else {
            this.openNewCompanyForm();
          }
        } else {
          this.showView(targetView);
        }
      });
    });
  }

  async showView(viewName) {
    this._viewSeq = (this._viewSeq || 0) + 1;
    const seq = this._viewSeq;

    try {
      await this.ensureModuleLoaded(viewName);
    } catch (err) {
      console.error(`Error cargando módulo ${viewName}:`, err);
      this.showToast?.(`No se pudo cargar el módulo solicitado: ${err.message}`, 'danger');
      return;
    }
    if (seq !== this._viewSeq) return;

    this.currentView = viewName;

    const DARK_VIEWS = new Set(['dashboard', 'companies', 'users', 'account', 'company-profile']);
    document.body.classList.toggle('dark-view-active', DARK_VIEWS.has(viewName));

    // Actualizar clases activas en navegación
    document.querySelectorAll('[data-view-target]').forEach((link) => {
      link.classList.remove('active', 'active-personnel', 'active-payroll', 'active-portal');
      if (link.getAttribute('data-view-target') === viewName) {
        link.classList.add('active');
        if (viewName === 'employees') {
          link.classList.add('active-personnel');
        } else if (viewName === 'payroll') {
          link.classList.add('active-payroll');
        } else if (viewName === 'portal') {
          link.classList.add('active-portal');
        }
      }
    });

    // Mostrar/ocultar contenedores
    document.querySelectorAll('.app-view').forEach((view) => {
      view.classList.add('d-none');
    });

    const targetEl = document.getElementById(`view-${viewName}`);
    if (targetEl) {
      targetEl.classList.remove('d-none');
    }

    // Cargar datos según la vista
    if (viewName === 'dashboard') {
      this.renderDashboard();
    } else if (viewName === 'companies') {
      this.renderCompaniesTable();
    } else if (viewName === 'company-profile') {
      if (this.companyFormMode === 'new') {
        // Formulario en modo nueva empresa
      } else {
        this.companyFormMode = 'edit';
        this.renderCompanyProfileView();
      }
    } else if (viewName === 'users') {
      this.renderUsersTable();
    } else if (viewName === 'employees') {
      this.renderPersonnelView();
    } else if (viewName === 'payroll') {
      this.renderPayrollView();
    } else if (viewName === 'portal') {
      this.renderPortalView();
    } else if (viewName === 'account') {
      this.renderAccountView();
    }

    document.dispatchEvent(new CustomEvent('app:context-changed', { detail: { source: 'view', viewName } }));
  }

  refreshCurrentView() {
    if (this.currentView) {
      this.showView(this.currentView);
    }
  }
}

// Registrar métodos de los submódulos en el prototipo de AppController
registerAdminMethods(AppController.prototype);
registerCompanyProfileMethods(AppController.prototype);
registerPersonnelMethods(AppController.prototype);
registerDisciplinaryMethods(AppController.prototype);
registerPayrollMethods(AppController.prototype);
registerSalaryScalesMethods(AppController.prototype);
registerConceptsMethods(AppController.prototype);
registerMatricesAndSettingsMethods(AppController.prototype);
registerEmbargoesMethods(AppController.prototype);
registerIncomeTaxMethods(AppController.prototype);
registerReportsMethods(AppController.prototype);
registerPortalMethods(AppController.prototype);

export { AppController };

// Inicializar la aplicación cuando el DOM esté listo
if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => {
    const app = new AppController();
    window.app = app;
    app.init();
  });
}
