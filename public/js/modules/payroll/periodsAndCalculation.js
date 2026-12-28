import { apiRequest, storage, showToast } from '../../api.js?v=2.3';
import { ensureXlsx } from '../../utils/lazyVendor.js?v=lazy-1.0';
import {
  isValidCuit,
  formatCuit,
  BCRA_BANK_CODES,
  getCbuBankName,
  isValidCbu,
  formatNumber,
  escapeHtml,
  getBootstrapModal,
  isValidTimeFormat,
  hoursToDecimal,
  decimalToHours,
  getConceptInputType,
  formatNoveltyValue,
  initSearchableSelect,
  updateSearchableSelect,
  setSearchableSelectValue,
  hideSelect,
  showSelect,
  renderDynamicNoveltyControl,
  getDynamicNoveltyControlValue,
  ARCA_T03_ACTIVITIES,
  getArcaActivityInfo,
} from '../../utils/helpers.js?v=helpers-2.1';

class MixinMethods {
  switchPayrollPane(targetPaneId) {
    if (!targetPaneId) return;
    const cleanId = targetPaneId.startsWith('#') ? targetPaneId : `#${targetPaneId}`;

    // 1. Limpiar estados activos de todos los ítems y sub-ítems
    const allNavLinks = document.querySelectorAll(
      '#payroll-sidebar-nav .payroll-nav-item, #payroll-sidebar-nav .payroll-nav-subitem'
    );
    allNavLinks.forEach((i) => i.classList.remove('active'));

    // 2. Activar el ítem seleccionado (o mantener Períodos y Liquidaciones activo en sub-vistas contextuales)
    const navLookupId =
      cleanId === '#pane-payroll-settlement' || cleanId === '#pane-payroll-slips'
        ? '#pane-payroll-periods'
        : cleanId;
    const activeItem = document.querySelector(
      `#payroll-sidebar-nav a[href="${navLookupId}"], #payroll-sidebar-nav a[data-bs-target="${navLookupId}"]`
    );
    if (activeItem) {
      activeItem.classList.add('active');

      // Si es un sub-ítem, mantener activo visualmente el menú padre y abrir su acordeón si está cerrado
      const parentDropdown = activeItem.closest('.payroll-nav-dropdown');
      if (parentDropdown) {
        const parentBtn = parentDropdown.querySelector('.payroll-nav-item');
        if (parentBtn) {
          parentBtn.classList.add('active');
          parentBtn.classList.remove('collapsed');
          parentBtn.setAttribute('aria-expanded', 'true');
        }

        const collapseSubmenu = parentDropdown.querySelector('.collapse, .payroll-submenu');
        if (collapseSubmenu) {
          if (window.bootstrap?.Collapse) {
            const inst = window.bootstrap.Collapse.getOrCreateInstance(collapseSubmenu, { toggle: false });
            inst.show();
          } else {
            collapseSubmenu.classList.add('show');
          }
        }
        const caret = parentBtn?.querySelector('.submenu-caret');
        if (caret) {
          caret.style.transform = 'rotate(180deg)';
        }
      }
    }

    // 3. Conmutar visualmente los paneles en #payroll-tab-content
    const tabPanes = document.querySelectorAll('#payroll-tab-content > .tab-pane');
    tabPanes.forEach((p) => {
      p.classList.remove('show', 'active');
    });
    const targetPane = document.querySelector(cleanId);
    if (targetPane) {
      targetPane.classList.add('show', 'active');
    }

    // 4. Cargar datos específicos del panel activado
    if (cleanId === '#pane-payroll-periods') {
      this.loadPayrollPeriods();
    } else if (cleanId === '#pane-nov-pers-emp') {
      this.loadNovPersEmp();
    } else if (cleanId === '#pane-nov-pers-con') {
      this.loadNovPersCon();
    } else if (cleanId === '#pane-payroll-embargoes') {
      this.loadEmbargoes();
    } else if (cleanId === '#pane-nov-nopers-emp') {
      this.syncPayrollPeriodSelectors();
      this.loadNovNoPersEmp();
    } else if (cleanId === '#pane-nov-nopers-con') {
      this.syncPayrollPeriodSelectors();
      this.loadNovNoPersCon();
    } else if (cleanId === '#pane-payroll-settlement') {
      this.syncPayrollPeriodSelectors();
      this.loadSettlementView();
    } else if (cleanId === '#pane-payroll-slips') {
      this.syncPayrollPeriodSelectors();
      const periodSelect = document.getElementById('slips-period-select');
      if (periodSelect && periodSelect.value) {
        this.loadPayrollSlips(periodSelect.value);
      }
    } else if (cleanId === '#pane-payroll-lsd') {
      this.loadLsdMonthlyPeriods();
    } else if (cleanId === '#pane-payroll-concepts') {
      this.loadPayrollConcepts();
    } else if (cleanId === '#pane-payroll-matrices') {
      this.loadPayrollMatrices();
    } else if (cleanId === '#pane-payroll-fixed-values') {
      this.loadPayrollFixedValues();
    } else if (cleanId === '#pane-payroll-settlement-types') {
      this.loadPayrollSettlementTypes();
    } else if (cleanId === '#pane-payroll-salary-scales') {
      this.loadPayrollSalaryScales();
    } else if (cleanId === '#pane-payroll-settings') {
      this.loadPayrollSettings();
    } else if (cleanId === '#pane-payroll-income-tax') {
      this.renderIncomeTaxView();
    } else if (cleanId === '#pane-reports-runner') {
      this.renderReportsRunnerView();
    } else if (cleanId === '#pane-reports-builder') {
      const builderPane = document.querySelector('#pane-reports-builder');
      const runnerPane = document.querySelector('#pane-reports-runner');
      if (builderPane) builderPane.classList.remove('show', 'active');
      if (runnerPane) runnerPane.classList.add('show', 'active');
      this.renderReportsRunnerView();
      this.renderReportsBuilderView(null);
    }

    document.dispatchEvent(
      new CustomEvent('app:context-changed', { detail: { source: 'payroll-pane', targetPaneId: cleanId } })
    );
  }

  setupPayrollNavigation() {
    const sidebarNav = document.getElementById('payroll-sidebar-nav');
    if (!sidebarNav) return;

    const syncSubmenuToggleState = (btn, isShown) => {
      if (!btn) return;
      btn.classList.toggle('collapsed', !isShown);
      btn.setAttribute('aria-expanded', isShown ? 'true' : 'false');
      const caret = btn.querySelector('.submenu-caret');
      if (caret) {
        caret.style.transform = isShown ? 'rotate(180deg)' : 'rotate(0deg)';
      }
    };

    // Acordeones de submenús con transición nativa suave de Bootstrap Collapse (homologado con Personal)
    const dropdownToggles = sidebarNav.querySelectorAll(
      '.payroll-nav-dropdown > .payroll-nav-item, .payroll-nav-item[data-payroll-toggle="submenu"], .payroll-nav-item[data-bs-toggle="collapse"]'
    );
    dropdownToggles.forEach((btn) => {
      if (btn.hasAttribute('data-bs-toggle')) {
        btn.removeAttribute('data-bs-toggle');
      }
      btn.setAttribute('data-payroll-toggle', 'submenu');

      btn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        const targetId = btn.getAttribute('data-bs-target') || btn.getAttribute('href');
        if (targetId) {
          const collapseEl = document.querySelector(targetId);
          if (collapseEl) {
            if (window.bootstrap?.Collapse) {
              const inst = window.bootstrap.Collapse.getOrCreateInstance(collapseEl, { toggle: false });
              inst.toggle();
            } else {
              const isShown = collapseEl.classList.toggle('show');
              syncSubmenuToggleState(btn, isShown);
            }
          }
        }
      };
    });

    // Sincronización precisa de chevron y aria-expanded mediante eventos nativos del collapse
    sidebarNav.querySelectorAll('.collapse').forEach((collapseEl) => {
      if (collapseEl.dataset.collapseListenersBound === '1') return;
      collapseEl.dataset.collapseListenersBound = '1';

      collapseEl.addEventListener('show.bs.collapse', () => {
        const parent = sidebarNav.querySelector(`[data-bs-target="#${collapseEl.id}"], [href="#${collapseEl.id}"]`);
        syncSubmenuToggleState(parent, true);
      });
      collapseEl.addEventListener('shown.bs.collapse', () => {
        collapseEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
      collapseEl.addEventListener('hide.bs.collapse', () => {
        const parent = sidebarNav.querySelector(`[data-bs-target="#${collapseEl.id}"], [href="#${collapseEl.id}"]`);
        syncSubmenuToggleState(parent, false);
      });
    });

    const navLinks = sidebarNav.querySelectorAll(
      '.payroll-nav-item:not([data-payroll-toggle="submenu"]):not([data-bs-toggle="collapse"]), .payroll-nav-subitem'
    );
    navLinks.forEach((item) => {
      item.onclick = (e) => {
        if (item.closest('.payroll-nav-dropdown') && item.classList.contains('payroll-nav-item')) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        const targetPaneId = item.getAttribute('href') || item.getAttribute('data-bs-target');
        if (targetPaneId) {
          this.switchPayrollPane(targetPaneId);
        }
      };
    });
  }

  async renderPayrollView() {
    if (!this.activeCompany) {
      showToast('Por favor selecciona una empresa activa para liquidar sueldos', 'warning');
      this.showView('companies');
      return;
    }

    const payrollTenantName = document.getElementById('payroll-header-company-name');
    if (payrollTenantName) payrollTenantName.textContent = this.activeCompany.name;
    document.querySelectorAll('.payroll-active-company-name-sync').forEach((el) => {
      el.textContent = this.activeCompany.name;
    });

    this.setupPayrollNavigation();

    // Asegurar que haya un panel activo visible si ninguno lo está
    const activePane = document.querySelector('#payroll-tab-content > .tab-pane.active');
    if (!activePane) {
      this.switchPayrollPane('#pane-payroll-periods');
    }

    await this.loadPayrollSettlementTypes();
    await Promise.allSettled([
      this.loadPayrollPeriods(),
      this.loadPayrollSalaryScales(),
      this.loadPayrollConcepts(),
      this.loadPayrollMatrices(),
      this.loadPayrollFixedValues(),
      this.loadPayrollSettings(),
    ]);
  }

  setupPayrollModals() {
    this.setupEmbargoModals?.();
    this.setupReportsEvents?.();
    this.setupFinalSettlementAssistant?.();
    this.setupRetroactiveSettlementWizard?.();
    this.setupVarianceAuditModal?.();

    // --- Fiscal Period Modal & Cierre ---
    const newFiscalPeriodBtn = document.getElementById('btn-new-fiscal-period');
    if (newFiscalPeriodBtn) newFiscalPeriodBtn.addEventListener('click', () => this.openNewFiscalPeriodModal());

    const closeFiscalPeriodBtn = document.getElementById('btn-close-fiscal-period');
    if (closeFiscalPeriodBtn) {
      closeFiscalPeriodBtn.addEventListener('click', () => {
        if (!this.activeFiscalPeriod) return;
        const monthNames = [
          'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
          'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
        ];
        const label = `${monthNames[this.activeFiscalPeriod.month - 1] || this.activeFiscalPeriod.month} ${this.activeFiscalPeriod.year}`;
        this.openPayrollCloseModal({
          scope: 'FISCAL_PERIOD',
          id: this.activeFiscalPeriod.id,
          name: `Período ${label}`,
        });
      });
    }

    const openAuditsBtn = document.getElementById('btn-open-closing-audits');
    if (openAuditsBtn) {
      openAuditsBtn.addEventListener('click', () => this.openClosingAuditsModal());
    }

    const formCloseConfirm = document.getElementById('form-payroll-close-confirm');
    if (formCloseConfirm) {
      formCloseConfirm.addEventListener('submit', async (e) => {
        e.preventDefault();
        await this.executePayrollClose();
      });
    }

    const applyDefaultReasonBtn = document.getElementById('btn-apply-default-termination-reason');
    if (applyDefaultReasonBtn) {
      applyDefaultReasonBtn.addEventListener('click', () => {
        const defaultInput = document.getElementById('payroll-close-default-termination-reason');
        const reasonText = defaultInput?.value?.replace(/\s+/g, ' ').trim().slice(0, 255) || '';
        if (!reasonText) {
          showToast('Ingresá un motivo general breve antes de aplicarlo a las filas.', 'warning');
          defaultInput?.focus();
          return;
        }
        const rowInputs = document.querySelectorAll('#payroll-close-terminations-tbody .payroll-close-term-reason-input');
        let appliedCount = 0;
        let skippedManualCount = 0;
        rowInputs.forEach((inputEl) => {
          const hasExistingManual = inputEl.dataset.hasManualReason === '1';
          const currentVal = String(inputEl.value || '').trim();
          if (hasExistingManual || currentVal.length > 0) {
            skippedManualCount += 1;
            return;
          }
          inputEl.value = reasonText;
          appliedCount += 1;
        });
        if (appliedCount > 0) {
          const skipSuffix = skippedManualCount > 0 ? ` (${skippedManualCount} con motivo previo/cargado conservado)` : '';
          showToast(`Motivo aplicado a ${appliedCount} legajo(s)${skipSuffix}.`, 'success');
        } else {
          showToast('Todas las filas ya tienen un motivo cargado o manual en ficha. Editá individualmente si querés reemplazarlo.', 'info');
        }
      });
    }

    const formFiscalPeriod = document.getElementById('form-fiscal-period');
    if (formFiscalPeriod) {
      formFiscalPeriod.addEventListener('submit', async (e) => {
        e.preventDefault();
        await this.saveFiscalPeriod();
      });
    }

    // --- Period Modal ---
    const newPeriodBtnHeader = document.getElementById('btn-new-period-header');
    const newPeriodBtn = document.getElementById('btn-open-new-period-modal');
    if (newPeriodBtnHeader) newPeriodBtnHeader.addEventListener('click', () => this.openNewPeriodModal());
    if (newPeriodBtn) newPeriodBtn.addEventListener('click', () => this.openNewPeriodModal());

    const formPeriod = document.getElementById('form-payroll-period');
    if (formPeriod) {
      formPeriod.addEventListener('submit', async (e) => {
        e.preventDefault();
        await this.savePayrollPeriod();
      });
    }

    // --- Search & Filters for Periods ---
    const periodSearch = document.getElementById('payroll-period-search');
    if (periodSearch) {
      let searchDebounce = null;
      periodSearch.addEventListener('input', () => {
        clearTimeout(searchDebounce);
        searchDebounce = setTimeout(() => {
          this.payrollPeriodsPage = 1;
          this.loadPayrollPeriods();
        }, 250);
      });
    }
    const periodTypeFilter = document.getElementById('payroll-period-type-filter');
    if (periodTypeFilter) {
      periodTypeFilter.addEventListener('change', () => {
        this.payrollPeriodsPage = 1;
        this.loadPayrollPeriods();
      });
    }
    const periodStatusFilter = document.getElementById('payroll-period-status-filter');
    if (periodStatusFilter) {
      periodStatusFilter.addEventListener('change', () => {
        this.payrollPeriodsPage = 1;
        this.loadPayrollPeriods();
      });
    }
    const periodPageSize = document.getElementById('payroll-periods-page-size-select');
    if (periodPageSize) {
      periodPageSize.addEventListener('change', () => {
        this.payrollPeriodsPageSize = Number(periodPageSize.value) || 5;
        this.payrollPeriodsPage = 1;
        this.loadPayrollPeriods();
      });
    }
    const btnToggleAllPeriodGroups = document.getElementById('btn-toggle-all-period-groups');
    if (btnToggleAllPeriodGroups) {
      btnToggleAllPeriodGroups.addEventListener('click', () => this.toggleAllPeriodGroups());
    }

    // --- Setup de Novedades y Liquidación ---
    this.setupNoveltyPersistentHandlers();
    this.setupNoveltyNoPersistentHandlers();
    this.setupSettlementHandlers();
    this.setupBatchSheetHandlers();
    this.setupNoveltiesSharedModalHandlers();
    this.setupSimulatePayslipHandlers();

    // --- Slips & Settlement Back Navigation Handlers ---
    const btnBackFromSettlement = document.getElementById('btn-back-from-settlement');
    if (btnBackFromSettlement) {
      btnBackFromSettlement.addEventListener('click', () => {
        this.switchPayrollPane('#pane-payroll-periods');
      });
    }
    const btnBackFromSlips = document.getElementById('btn-back-from-slips');
    if (btnBackFromSlips) {
      btnBackFromSlips.addEventListener('click', () => {
        this.switchPayrollPane('#pane-payroll-periods');
      });
    }
    const slipsPeriodSelect = document.getElementById('slips-period-select');
    const slipsDeptFilter = document.getElementById('slips-department-filter');
    if (slipsDeptFilter) {
      slipsDeptFilter.addEventListener('change', () => {
        this.payrollSlipsPage = 1;
        this.loadPayrollSlips(slipsPeriodSelect?.value || this.activePayrollPeriodId);
      });
    }
    const slipsSearch = document.getElementById('slips-search-input');
    if (slipsSearch) {
      slipsSearch.addEventListener('input', () => {
        this.payrollSlipsPage = 1;
        this.loadPayrollSlips(slipsPeriodSelect?.value || this.activePayrollPeriodId);
      });
    }
    const slipsPageSize = document.getElementById('slips-page-size-select');
    if (slipsPageSize) {
      slipsPageSize.addEventListener('change', () => {
        this.payrollSlipsPageSize = Number(slipsPageSize.value) || 5;
        this.payrollSlipsPage = 1;
        this.loadPayrollSlips(slipsPeriodSelect?.value || this.activePayrollPeriodId);
      });
    }
    const btnBatchPrint = document.getElementById('btn-export-slips-batch');
    if (btnBatchPrint) {
      btnBatchPrint.addEventListener('click', () => this.printBatchSlips());
    }
    const btnBankAccFromSlips = document.getElementById('btn-open-bank-accreditation-from-slips');
    if (btnBankAccFromSlips) {
      btnBankAccFromSlips.addEventListener('click', () => {
        const periodId = document.getElementById('slips-period-select')?.value || this.activePayrollPeriodId;
        const periodLabel = document.getElementById('slips-period-context-title')?.textContent?.trim() || '';
        this.openBankAccreditationModal?.({
          scope: 'PAYROLL_PERIOD',
          id: periodId,
          label: periodLabel !== 'Sin liquidación seleccionada' ? periodLabel : '',
        });
      });
    }

    // --- Print Modal Button & Print Lifecycle ---
    const btnPrintPayslip = document.getElementById('btn-print-payslip');
    if (btnPrintPayslip) {
      btnPrintPayslip.addEventListener('click', () => {
        const isAuditActive = document.getElementById('tab-payslip-audit')?.classList.contains('active');
        if (isAuditActive) {
          this.printPayslipAuditReport();
        } else {
          document.body.classList.remove('audit-printing');
          window.print();
        }
      });
    }

    if (!this._auditPrintListenersBound) {
      this._auditPrintListenersBound = true;
      window.addEventListener('beforeprint', () => {
        const modalOpen = document.getElementById('modal-view-payslip')?.classList.contains('show');
        const isAuditActive = document.getElementById('tab-payslip-audit')?.classList.contains('active');
        if (modalOpen && isAuditActive) {
          document.body.classList.add('audit-printing');
        }
      });
      window.addEventListener('afterprint', () => {
        document.body.classList.remove('audit-printing');
      });
      document.getElementById('modal-view-payslip')?.addEventListener('hidden.bs.modal', () => {
        document.body.classList.remove('audit-printing');
      });
    }

    // --- LSD Handlers ---
    const btnValidateLsd = document.getElementById('btn-validate-lsd');
    if (btnValidateLsd) {
      btnValidateLsd.addEventListener('click', () => this.openLsdAuditConfirmModal());
    }
    const btnConfirmExecuteLsdAudit = document.getElementById('btn-confirm-execute-lsd-audit');
    if (btnConfirmExecuteLsdAudit) {
      btnConfirmExecuteLsdAudit.addEventListener('click', () => this.auditLsdConsistency());
    }
    const lsdPeriodSelect = document.getElementById('lsd-period-select');
    if (lsdPeriodSelect) {
      lsdPeriodSelect.addEventListener('change', () => {
        const val = lsdPeriodSelect.value;
        const currentP = (this.lsdMonthlyPeriods || []).find((p) => p.periodKey === val);
        const helperText = document.getElementById('lsd-period-helper-text');
        if (helperText && currentP) {
          const openNotice = currentP.hasOpen ? ' <span class="badge bg-warning-lt text-warning ms-1">Contiene liquidaciones abiertas</span>' : '';
          helperText.innerHTML = `<i class="ti ti-info-circle me-1"></i> Se consolidarán automáticamente <strong>${currentP.settlements.length} liquidaciones</strong> (${currentP.totalSlips} recibos).${openNotice}`;
        }
        this.resetLsdStatusCard();
      });
    }
    const btnDownloadLsdConcepts = document.getElementById('btn-download-lsd-concepts');
    if (btnDownloadLsdConcepts) {
      btnDownloadLsdConcepts.addEventListener('click', () => this.downloadLsdConceptsFile());
    }
    const btnDownloadLsdPayroll = document.getElementById('btn-download-lsd-payroll');
    if (btnDownloadLsdPayroll) {
      btnDownloadLsdPayroll.addEventListener('click', () => this.downloadLsdPayrollFile());
    }
    const btnOpenLsdErrorsModal = document.getElementById('btn-open-lsd-errors-modal');
    if (btnOpenLsdErrorsModal) {
      btnOpenLsdErrorsModal.addEventListener('click', () => {
        if (this.currentLsdAuditErrors && this.currentLsdAuditErrors.length > 0) {
          this.showLsdAuditErrorsModal(this.currentLsdAuditErrors, this.currentLsdAuditPeriodId);
        }
      });
    }
    const btnExportLsdErrorsExcel = document.getElementById('btn-export-lsd-errors-excel');
    if (btnExportLsdErrorsExcel) {
      btnExportLsdErrorsExcel.addEventListener('click', () => this.exportLsdErrorsToExcel());
    }
    const searchLsdAudit = document.getElementById('modal-lsd-audit-search');
    if (searchLsdAudit) {
      searchLsdAudit.addEventListener('input', () => this.renderLsdAuditErrorsTable());
    }
    const filterTypeLsdAudit = document.getElementById('modal-lsd-audit-filter-type');
    if (filterTypeLsdAudit) {
      filterTypeLsdAudit.addEventListener('change', () => this.renderLsdAuditErrorsTable());
    }

    // --- Period Summary Modal Handlers ---
    const btnExportPeriodSummaryExcel = document.getElementById('btn-export-period-summary-excel');
    if (btnExportPeriodSummaryExcel) {
      btnExportPeriodSummaryExcel.addEventListener('click', () => this.exportPeriodSummaryExcel());
    }
    const btnPrintPeriodSummaryPdf = document.getElementById('btn-print-period-summary-pdf');
    if (btnPrintPeriodSummaryPdf) {
      btnPrintPeriodSummaryPdf.addEventListener('click', () => this.printPeriodSummaryPdf());
    }

    // --- Concepts Handlers ---
    const btnNewConcept = document.getElementById('btn-open-new-concept-modal');
    if (btnNewConcept) {
      btnNewConcept.addEventListener('click', () => this.openNewConceptModal());
    }
    const conceptsSearch = document.getElementById('concepts-search-input');
    if (conceptsSearch) {
      conceptsSearch.addEventListener('input', () => {
        this.payrollConceptsPage = 1;
        this.loadPayrollConcepts();
      });
    }
    const conceptsTypeFilter = document.getElementById('concepts-type-filter');
    if (conceptsTypeFilter) {
      conceptsTypeFilter.addEventListener('change', () => {
        this.payrollConceptsPage = 1;
        this.loadPayrollConcepts();
      });
    }

    const conceptsPeriodTypeFilter = document.getElementById('concepts-period-type-filter');
    if (conceptsPeriodTypeFilter) {
      conceptsPeriodTypeFilter.addEventListener('change', () => {
        this.payrollConceptsPage = 1;
        this.loadPayrollConcepts();
      });
    }
    const conceptsPersistentFilter = document.getElementById('concepts-persistent-filter');
    if (conceptsPersistentFilter) {
      conceptsPersistentFilter.addEventListener('change', () => {
        this.payrollConceptsPage = 1;
        this.loadPayrollConcepts();
      });
    }
    const conceptsIncomeTaxFilter = document.getElementById('concepts-income-tax-filter');
    if (conceptsIncomeTaxFilter) {
      conceptsIncomeTaxFilter.addEventListener('change', () => {
        this.payrollConceptsPage = 1;
        this.loadPayrollConcepts();
      });
    }
    const conceptsPageSize = document.getElementById('concepts-page-size-select');
    if (conceptsPageSize) {
      conceptsPageSize.addEventListener('change', () => {
        this.payrollConceptsPageSize = Number(conceptsPageSize.value) || 5;
        this.payrollConceptsPage = 1;
        this.loadPayrollConcepts();
      });
    }

    const calcTypeSelect = document.getElementById('concept-input-calc-type');
    if (calcTypeSelect) {
      calcTypeSelect.addEventListener('change', () => {
        const val = calcTypeSelect.value;
        const formulaBox = document.getElementById('concept-formula-box');
        const matrixBox = document.getElementById('concept-matrix-box');
        if (val === 'FORMULA') {
          formulaBox?.classList.remove('d-none');
          matrixBox?.classList.add('d-none');
        } else if (val === 'MATRIX') {
          formulaBox?.classList.add('d-none');
          matrixBox?.classList.remove('d-none');
        } else {
          formulaBox?.classList.add('d-none');
          matrixBox?.classList.add('d-none');
        }
      });
    }

    const periodTypeSelect = document.getElementById('concept-input-period-type');
    if (periodTypeSelect) {
      periodTypeSelect.addEventListener('change', () => {
        this.updateConceptNormalizedCode();
      });
    }

    const conceptNumInput = document.getElementById('concept-input-number');
    if (conceptNumInput) {
      conceptNumInput.addEventListener('input', () => {
        this.updateConceptNormalizedCode();
        this.updateFormulaAccumulatorsFilter();
      });
      conceptNumInput.addEventListener('blur', () => {
        this.updateConceptNormalizedCode(true);
        this.updateFormulaAccumulatorsFilter();
      });
    }

    const conceptTypeSelect = document.getElementById('concept-input-type');
    if (conceptTypeSelect) {
      conceptTypeSelect.addEventListener('change', () => {
        const arcaSelect = document.getElementById('concept-input-arca-code');
        if (arcaSelect) {
          const t = conceptTypeSelect.value;
          const currentArca = arcaSelect.value;
          const arcaNum = parseInt(currentArca, 10);
          const isCurrentRem = currentArca && (currentArca.startsWith('1') || (arcaNum >= 110000 && arcaNum <= 499999));
          // Excepción normativa ARCA LSD: 820000 admite Modo Crédito ('C') para conceptos NON_REMUNERATIVE (Anticipos)
          const isCurrentNonRem = currentArca === '820000' || (currentArca && (currentArca.startsWith('5') || (arcaNum >= 510000 && arcaNum <= 799999)));
          const isCurrentDed = currentArca && (currentArca.startsWith('8') || (arcaNum >= 810000 && arcaNum <= 899999));

          let shouldChangeArca = false;
          if (t === 'AUXILIARY' && currentArca) {
            shouldChangeArca = true;
          } else if (currentArca) {
            if (t === 'REMUNERATIVE' && !isCurrentRem) shouldChangeArca = true;
            else if (t === 'NON_REMUNERATIVE' && !isCurrentNonRem) shouldChangeArca = true;
            else if (t === 'DEDUCTION' && !isCurrentDed) shouldChangeArca = true;
          }

          if (shouldChangeArca) {
            if (t === 'AUXILIARY') {
              arcaSelect.value = '';
            } else if (t === 'REMUNERATIVE') {
              arcaSelect.value = '110000';
            } else if (t === 'NON_REMUNERATIVE') {
              arcaSelect.value = '550000';
            } else if (t === 'DEDUCTION') {
              arcaSelect.value = '810000';
            }
            arcaSelect.dataset.prevValue = arcaSelect.value;
            this.applyArcaSubsystemsSuggestion(arcaSelect.value, { syncType: false });
          } else if (currentArca) {
            this.applyArcaSubsystemsSuggestion(currentArca, { syncType: false });
          }
        }
        this.updateFormulaAccumulatorsFilter();
      });
    }

    const noveltySelect = document.getElementById('concept-input-novelty-type');
    if (noveltySelect) {
      noveltySelect.addEventListener('change', () => {
        this.updateFormulaNoveltiesFilter();
      });
    }

    const arcaSelect = document.getElementById('concept-input-arca-code');
    if (arcaSelect) {
      arcaSelect.addEventListener('change', () => {
        this.handleArcaCodeChange(arcaSelect);
      });
    }

    // Inicializar diseñador visual de fórmulas con ComboBox y validación en vivo
    this.setupFormulaDesigner();

    const formConcept = document.getElementById('form-payroll-concept');
    if (formConcept) {
      formConcept.addEventListener('submit', async (e) => {
        e.preventDefault();
        await this.savePayrollConcept();
      });
    }

    const conceptMatrixSelect = document.getElementById('concept-select-matrix');
    if (conceptMatrixSelect) {
      conceptMatrixSelect.addEventListener('change', () => {
        this.updateConceptMatrixInfoBanner();
      });
    }

    const qtySourceSelect = document.getElementById('concept-input-quantity-source');
    if (qtySourceSelect) {
      qtySourceSelect.addEventListener('change', () => {
        const formulaBox = document.getElementById('concept-quantity-formula-box');
        if (qtySourceSelect.value === 'FORMULA') {
          formulaBox?.classList.remove('d-none');
        } else {
          formulaBox?.classList.add('d-none');
        }
      });
    }

    const btnQuickCreateMatrix = document.getElementById('btn-quick-create-matrix');
    if (btnQuickCreateMatrix) {
      btnQuickCreateMatrix.addEventListener('click', () => {
        this.openNewMatrixModal();
      });
    }

    // --- Matrices View & Modal Handlers ---
    const btnNewMatrix = document.getElementById('btn-open-new-matrix-modal');
    if (btnNewMatrix) {
      btnNewMatrix.addEventListener('click', () => this.openNewMatrixModal());
    }

    const matricesSearch = document.getElementById('matrices-search-input');
    if (matricesSearch) {
      matricesSearch.addEventListener('input', () => {
        this.payrollMatricesPage = 1;
        this.loadPayrollMatrices();
      });
    }

    const matricesTypeFilter = document.getElementById('matrices-type-filter');
    if (matricesTypeFilter) {
      matricesTypeFilter.addEventListener('change', () => {
        this.payrollMatricesPage = 1;
        this.loadPayrollMatrices();
      });
    }

    const matricesPageSize = document.getElementById('matrices-page-size-select');
    if (matricesPageSize) {
      matricesPageSize.addEventListener('change', () => {
        this.payrollMatricesPageSize = Number(matricesPageSize.value) || 5;
        this.payrollMatricesPage = 1;
        this.loadPayrollMatrices();
      });
    }

    const btnMatrixAddRow = document.getElementById('btn-matrix-add-row');
    if (btnMatrixAddRow) {
      btnMatrixAddRow.addEventListener('click', () => this.addMatrixFormRow());
    }

    const matrixMatchTypeSelect = document.getElementById('matrix-input-match-type');
    if (matrixMatchTypeSelect) {
      matrixMatchTypeSelect.addEventListener('change', () => {
        this.syncMatrixFormRowsFromDOM();
        this.renderMatrixFormRows();
      });
    }

    const matrixReturnTypeSelect = document.getElementById('matrix-input-return-type');
    if (matrixReturnTypeSelect) {
      matrixReturnTypeSelect.addEventListener('change', () => {
        this.syncMatrixFormRowsFromDOM();
        this.renderMatrixFormRows();
      });
    }

    const formMatrix = document.getElementById('form-payroll-matrix');
    if (formMatrix) {
      formMatrix.addEventListener('submit', async (e) => {
        e.preventDefault();
        await this.savePayrollMatrix();
      });
    }

    // --- Valores Globales Fijos View & Modal Handlers ---
    const btnNewFixedValue = document.getElementById('btn-open-new-fixed-value-modal');
    if (btnNewFixedValue) {
      btnNewFixedValue.addEventListener('click', () => this.openNewFixedValueModal());
    }

    const fixedValuesSearch = document.getElementById('fixed-values-search-input');
    if (fixedValuesSearch) {
      fixedValuesSearch.addEventListener('input', () => {
        this.payrollFixedValuesPage = 1;
        this.loadPayrollFixedValues();
      });
    }

    const fixedValuesStatusFilter = document.getElementById('fixed-values-status-filter');
    if (fixedValuesStatusFilter) {
      fixedValuesStatusFilter.addEventListener('change', () => {
        this.payrollFixedValuesPage = 1;
        this.loadPayrollFixedValues();
      });
    }

    const fixedValuesPageSize = document.getElementById('fixed-values-page-size-select');
    if (fixedValuesPageSize) {
      fixedValuesPageSize.addEventListener('change', () => {
        this.payrollFixedValuesPageSize = Number(fixedValuesPageSize.value) || 5;
        this.payrollFixedValuesPage = 1;
        this.loadPayrollFixedValues();
      });
    }

    const fixedValueCodeInput = document.getElementById('fixed-value-input-code');
    if (fixedValueCodeInput) {
      fixedValueCodeInput.addEventListener('input', () => {
        fixedValueCodeInput.value = fixedValueCodeInput.value.toUpperCase().replace(/\s+/g, '_');
      });
    }

    const fixedValueUnitSelect = document.getElementById('fixed-value-input-unit');
    if (fixedValueUnitSelect) {
      fixedValueUnitSelect.addEventListener('change', () => {
        const addon = document.getElementById('fixed-value-unit-addon');
        if (addon) addon.textContent = fixedValueUnitSelect.value;
      });
    }

    const formFixedValue = document.getElementById('form-payroll-fixed-value');
    if (formFixedValue) {
      formFixedValue.addEventListener('submit', async (e) => {
        e.preventDefault();
        await this.saveFixedValue();
      });
    }

    // --- Settings Form ---
    const formSettings = document.getElementById('form-payroll-settings');
    if (formSettings) {
      formSettings.addEventListener('submit', async (e) => {
        e.preventDefault();
        await this.savePayrollSettings();
      });
    }

    // --- Aumentos Generalizados y Asignación Masiva ---
    document.getElementById('btn-open-mass-wage-increase')?.addEventListener('click', () => {
      this.openMassWageIncreaseModal();
    });

    document.getElementById('btn-open-mass-assign-concept')?.addEventListener('click', () => {
      this.openMassAssignConceptModal();
    });

    const massIncreaseTypeSelect = document.getElementById('mass-increase-type');
    if (massIncreaseTypeSelect) {
      massIncreaseTypeSelect.addEventListener('change', () => {
        const isPct = massIncreaseTypeSelect.value === 'PERCENTAGE';
        const symbol = document.getElementById('mass-increase-symbol');
        const addon = document.getElementById('mass-increase-unit-addon');
        if (symbol) symbol.textContent = isPct ? '(%)' : '($)';
        if (addon) addon.textContent = isPct ? '%' : '$';
      });
    }

    document.getElementById('btn-preview-mass-increase')?.addEventListener('click', () => {
      this.previewMassWageIncrease();
    });

    document.getElementById('btn-apply-mass-increase')?.addEventListener('click', () => {
      this.applyMassWageIncrease();
    });

    document.getElementById('form-mass-assign-concept')?.addEventListener('submit', (e) => {
      this.submitMassAssignConcept(e);
    });

    // --- Nóminas (Sueldos Básicos) y Actualización Masiva de Escalas ---
    document.getElementById('btn-open-new-scale-modal')?.addEventListener('click', () => {
      this.openNewSalaryScaleModal();
    });

    document.getElementById('form-salary-scale')?.addEventListener('submit', (e) => {
      this.saveSalaryScale(e);
    });

    document.getElementById('payroll-scale-search')?.addEventListener('input', () => {
      this.payrollSalaryScalesPage = 1;
      this.renderPayrollSalaryScalesTable();
    });

    document.getElementById('payroll-scale-cct-filter')?.addEventListener('change', () => {
      this.payrollSalaryScalesPage = 1;
      this.renderPayrollSalaryScalesTable();
    });

    document.getElementById('payroll-scale-group-by-cct')?.addEventListener('change', () => {
      this.payrollSalaryScalesPage = 1;
      this.renderPayrollSalaryScalesTable();
    });

    document.getElementById('payroll-scales-page-size-select')?.addEventListener('change', (e) => {
      this.payrollSalaryScalesPageSize = parseInt(e.target.value, 10) || 5;
      this.payrollSalaryScalesPage = 1;
      this.renderPayrollSalaryScalesTable();
    });

    document.getElementById('btn-open-mass-scale-increase')?.addEventListener('click', () => {
      this.openMassScaleIncreaseModal();
    });

    document.getElementById('mass-scale-cct-filter')?.addEventListener('change', () => {
      this.handleMassScaleCctFilterChange?.();
    });

    document.getElementById('btn-toggle-mass-scale-items')?.addEventListener('click', () => {
      this.toggleMassScaleItemsChecklist?.();
    });

    document.getElementById('btn-mass-scale-select-all')?.addEventListener('click', () => {
      this.setMassScaleChecklistAll?.(true);
    });

    document.getElementById('btn-mass-scale-select-none')?.addEventListener('click', () => {
      this.setMassScaleChecklistAll?.(false);
    });

    document.getElementById('btn-add-mass-scale-period')?.addEventListener('click', () => {
      this.addMassScalePeriodRow?.();
    });

    document.getElementById('btn-preview-mass-scale-increase')?.addEventListener('click', () => {
      this.previewMassScaleIncrease();
    });

    document.getElementById('form-mass-scale-increase')?.addEventListener('submit', (e) => {
      this.applyMassScaleIncrease(e);
    });
  }

  togglePeriodGroup(groupKey, forceCollapsed = undefined) {
    if (!groupKey) return;
    if (!this._periodGroupCollapseState) {
      this._periodGroupCollapseState = new Map();
    }

    const tbody = document.getElementById('payroll-periods-table-body');
    if (!tbody) return;

    const headerRow = Array.from(tbody.querySelectorAll('tr.period-group-header-row')).find(
      (tr) => tr.dataset.periodGroup === groupKey
    );
    if (!headerRow) return;

    const currentCollapsed = headerRow.getAttribute('aria-expanded') === 'false';
    const nextCollapsed = typeof forceCollapsed === 'boolean' ? forceCollapsed : !currentCollapsed;

    this._periodGroupCollapseState.set(groupKey, nextCollapsed);
    headerRow.setAttribute('aria-expanded', String(!nextCollapsed));
    headerRow.classList.toggle('period-group-collapsed', nextCollapsed);

    const caret = headerRow.querySelector('.period-group-caret');
    if (caret) {
      caret.style.transform = nextCollapsed ? 'rotate(-90deg)' : 'rotate(0deg)';
    }

    Array.from(tbody.querySelectorAll('tr.period-group-child-row'))
      .filter((tr) => tr.dataset.parentGroup === groupKey)
      .forEach((tr) => tr.classList.toggle('d-none', nextCollapsed));

    this.syncToggleAllPeriodGroupsButton();
  }

  toggleAllPeriodGroups() {
    const tbody = document.getElementById('payroll-periods-table-body');
    if (!tbody) return;

    const headers = Array.from(tbody.querySelectorAll('tr.period-group-header-row'));
    if (headers.length === 0) return;

    const hasCollapsed = headers.some((tr) => tr.getAttribute('aria-expanded') === 'false');
    const targetCollapsed = !hasCollapsed;
    headers.forEach((tr) => {
      if (tr.dataset.periodGroup) {
        this.togglePeriodGroup(tr.dataset.periodGroup, targetCollapsed);
      }
    });
  }

  syncToggleAllPeriodGroupsButton() {
    const btn = document.getElementById('btn-toggle-all-period-groups');
    const icon = document.getElementById('icon-toggle-all-period-groups');
    const tbody = document.getElementById('payroll-periods-table-body');
    if (!btn || !tbody) return;

    const headers = Array.from(tbody.querySelectorAll('tr.period-group-header-row'));
    if (headers.length === 0) {
      btn.disabled = true;
      btn.title = 'Expandir / Colapsar todos los períodos';
      if (icon) icon.className = 'ti ti-chevrons-down';
      return;
    }

    btn.disabled = false;
    const hasCollapsed = headers.some((tr) => tr.getAttribute('aria-expanded') === 'false');
    btn.title = hasCollapsed ? 'Expandir todos los períodos' : 'Colapsar todos los períodos';
    if (icon) {
      icon.className = hasCollapsed ? 'ti ti-chevrons-down' : 'ti ti-chevrons-up';
    }
  }

  renderPayrollPeriodsTable(periods) {
    const tbody = document.getElementById('payroll-periods-table-body');
    if (!tbody) return;

    if (!this._periodGroupCollapseState) {
      this._periodGroupCollapseState = new Map();
    }

    const monthNames = [
      'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
      'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
    ];

    const typeLabels = {
      MONTHLY: 'Mensual',
      QUINCE_1: '1ra Quincena',
      QUINCE_2: '2da Quincena',
      FIRST_FORTNIGHT: '1ra Quincena',
      SECOND_FORTNIGHT: '2da Quincena',
      SAC: 'S.A.C.',
      SAC_1: '1er SAC',
      SAC_2: '2do SAC',
      VACATIONS: 'Vacaciones',
      FINAL: 'Final',
      SPECIAL: 'Especial',
    };

    const statusBadges = {
      DRAFT: '<span class="badge bg-secondary-lt"><i class="ti ti-pencil me-1"></i> Borrador</span>',
      CALCULATED: '<span class="badge bg-azure-lt"><i class="ti ti-calculator me-1"></i> Calculada</span>',
      CLOSED: '<span class="badge bg-success"><i class="ti ti-lock me-1"></i> Cerrada</span>',
    };

    const searchVal = document.getElementById('payroll-period-search')?.value?.trim() || '';
    const typeVal = document.getElementById('payroll-period-type-filter')?.value || 'ALL';
    const statusVal = document.getElementById('payroll-period-status-filter')?.value || 'OPEN';
    const hasActiveSearchOrType = Boolean(searchVal) || (Boolean(typeVal) && typeVal !== 'ALL');

    if (periods.length === 0) {
      const active = this.activeFiscalPeriod;

      // Decisión 2 (Opción A): Si hay un período abierto y el filtro está en OPEN sin otros filtros,
      // mostrar el encabezado del Período Abierto y acceso rápido a "Ver todas las liquidaciones".
      if (active && statusVal === 'OPEN' && !searchVal && typeVal === 'ALL') {
        const monthStr = String(active.month).padStart(2, '0');
        const monthName = monthNames[active.month - 1] || `Mes ${active.month}`;
        const groupKey = `${active.year}-${monthStr}`;
        const isCollapsed = this._periodGroupCollapseState.has(groupKey)
          ? Boolean(this._periodGroupCollapseState.get(groupKey))
          : false;
        const allSetts = active.settlements || [];
        const slipsSum = allSetts.reduce(
          (acc, s) => acc + (s.paySlipsCount !== undefined ? s.paySlipsCount : s._count?.paySlips || 0),
          0
        );
        const grossSum = allSetts.reduce((acc, s) => acc + Number(s.totalGross || 0), 0);
        const netSum = allSetts.reduce((acc, s) => acc + Number(s.totalNet || 0), 0);
        const canShowSummary = allSetts.length > 0 && slipsSum > 0;

        tbody.innerHTML = `
          <tr class="table-light border-top border-bottom period-group-header-row ${isCollapsed ? 'period-group-collapsed' : ''}"
            data-period-group="${groupKey}"
            role="button"
            tabindex="0"
            aria-expanded="${!isCollapsed}"
            style="cursor: pointer;"
            title="Hacé click para expandir o colapsar el período">
            <td colspan="3" class="py-2">
              <div class="d-flex flex-wrap align-items-center gap-2">
                <span class="badge bg-white border text-secondary px-1 py-1 period-group-toggle-indicator" aria-hidden="true">
                  <i class="ti ti-chevron-down period-group-caret" style="display: inline-block; transition: transform 0.2s ease; transform: rotate(${isCollapsed ? '-90deg' : '0deg'});"></i>
                </span>
                <i class="ti ti-calendar-event text-primary"></i>
                <strong class="text-dark">${escapeHtml(monthName)} ${active.year}</strong>
                <span class="badge bg-azure-lt font-monospace">${monthStr}/${active.year}</span>
                <span class="badge bg-success-lt text-success"><i class="ti ti-lock-open me-1"></i>Período Abierto</span>
                <span class="text-muted small">${allSetts.length} liquidación(es) registrada(s)</span>
              </div>
            </td>
            <td class="text-center py-2">
              <span class="badge bg-purple-lt fw-bold" title="Recibos del período">${slipsSum}</span>
            </td>
            <td class="text-end font-monospace fw-bold text-secondary py-2">$${grossSum.toLocaleString('es-AR', { minimumFractionDigits: 2 })}</td>
            <td class="text-end font-monospace fw-bold text-success py-2">$${netSum.toLocaleString('es-AR', { minimumFractionDigits: 2 })}</td>
            <td class="text-center py-2"></td>
            <td class="text-end py-2 text-nowrap">
              <div class="period-fiscal-actions-group" role="group" aria-label="Acciones consolidadas del período">
                <button type="button"
                  class="btn btn-sm period-fiscal-action-btn btn-bank-accreditation-fiscal-period"
                  data-fiscal-id="${escapeHtml(active.id || groupKey)}"
                  data-period-key="${escapeHtml(groupKey)}"
                  data-label="${escapeHtml(`${monthName} ${active.year} (Consolidado)`)}"
                  ${canShowSummary ? '' : 'disabled'}
                  aria-label="Acreditación bancaria consolidada del período"
                  title="${canShowSummary ? `Generar TXT de Acreditación Bancaria consolidado para ${monthStr}/${active.year}` : 'No hay liquidaciones con recibos en este período todavía'}">
                  <i class="ti ti-building-bank"></i>
                </button>
                <button type="button"
                  class="btn btn-sm period-fiscal-action-btn btn-variance-fiscal-period"
                  data-fiscal-id="${escapeHtml(active.id || groupKey)}"
                  data-period-key="${escapeHtml(groupKey)}"
                  data-label="${escapeHtml(`${monthName} ${active.year}`)}"
                  ${canShowSummary ? '' : 'disabled'}
                  aria-label="Auditar variaciones intermensuales del período"
                  title="${canShowSummary ? `Auditar variaciones intermensuales de ${monthStr}/${active.year}` : 'No hay liquidaciones con recibos en este período todavía'}">
                  <i class="ti ti-activity"></i>
                </button>
                <button type="button"
                  class="btn btn-sm period-fiscal-action-btn btn-summary-fiscal-period"
                  data-fiscal-id="${escapeHtml(active.id || groupKey)}"
                  data-period-key="${escapeHtml(groupKey)}"
                  ${canShowSummary ? '' : 'disabled'}
                  aria-label="Informe resumen consolidado del período"
                  title="${canShowSummary ? `Informe resumen consolidado de todo el período ${monthStr}/${active.year}` : 'No hay liquidaciones con recibos en este período todavía'}">
                  <i class="ti ti-file-analytics"></i>
                </button>
              </div>
            </td>
          </tr>
          <tr class="period-empty-group-row period-group-child-row ${isCollapsed ? 'd-none' : ''}" data-parent-group="${groupKey}">
            <td colspan="8" class="text-center py-4 text-muted bg-white">
              <div class="d-flex flex-wrap align-items-center justify-content-center gap-2">
                <span><i class="ti ti-info-circle me-1 text-azure"></i>No hay liquidaciones en curso en este período.</span>
                <button type="button" class="btn btn-sm btn-outline-primary" id="btn-empty-view-all-periods">
                  <i class="ti ti-list me-1"></i> Ver todas las liquidaciones
                </button>
              </div>
            </td>
          </tr>
        `;

        const headerRow = tbody.querySelector('tr.period-group-header-row');
        if (headerRow) {
          headerRow.addEventListener('click', (e) => {
            if (e.target.closest('.btn-summary-fiscal-period, .btn-variance-fiscal-period, .btn-bank-accreditation-fiscal-period')) return;
            this.togglePeriodGroup(headerRow.dataset.periodGroup);
          });
          headerRow.addEventListener('keydown', (e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest('.btn-summary-fiscal-period, .btn-variance-fiscal-period, .btn-bank-accreditation-fiscal-period')) {
              e.preventDefault();
              this.togglePeriodGroup(headerRow.dataset.periodGroup);
            }
          });
        }

        const viewAllBtn = document.getElementById('btn-empty-view-all-periods');
        if (viewAllBtn) {
          viewAllBtn.addEventListener('click', () => {
            const statusFilter = document.getElementById('payroll-period-status-filter');
            if (statusFilter) statusFilter.value = 'ALL';
            this.payrollPeriodsPage = 1;
            this.loadPayrollPeriods();
          });
        }

        tbody.querySelectorAll('.btn-summary-fiscal-period:not([disabled])').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.openFiscalPeriodSummaryModal(btn.dataset.fiscalId || btn.dataset.periodKey);
          });
        });

        tbody.querySelectorAll('.btn-bank-accreditation-fiscal-period:not([disabled])').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.openBankAccreditationModal?.({
              scope: 'FISCAL_PERIOD',
              id: btn.dataset.fiscalId || btn.dataset.periodKey,
              label: btn.dataset.label || '',
            });
          });
        });

        tbody.querySelectorAll('.btn-variance-fiscal-period:not([disabled])').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.openVarianceAuditModal?.({
              scope: 'FISCAL_PERIOD',
              id: btn.dataset.fiscalId || btn.dataset.periodKey,
              label: btn.dataset.label || '',
            });
          });
        });

        this.syncToggleAllPeriodGroupsButton();
        return;
      }

      const emptyMsg =
        statusVal === 'OPEN' && !searchVal && typeVal === 'ALL'
          ? 'No hay liquidaciones en curso/abiertas registradas. Hacé click en "Nuevo Período" o "Ver todas las liquidaciones" según corresponda.'
          : 'No se encontraron liquidaciones con los filtros aplicados.';

      tbody.innerHTML = `
        <tr>
          <td colspan="8" class="text-center py-4 text-muted">
            <i class="ti ti-calendar-off fs-1 d-block mb-2 text-secondary"></i>
            ${emptyMsg}
          </td>
        </tr>
      `;
      this.syncToggleAllPeriodGroupsButton();
      return;
    }

    // Agrupar liquidaciones por Período (YYYY-MM) manteniendo el orden descendente de período
    const groupsMap = new Map();
    for (const p of periods) {
      const monthStr = String(p.month).padStart(2, '0');
      const groupKey = `${p.year}-${monthStr}`;
      if (!groupsMap.has(groupKey)) {
        const isCurrentActive =
          this.activeFiscalPeriod &&
          Number(this.activeFiscalPeriod.year) === Number(p.year) &&
          Number(this.activeFiscalPeriod.month) === Number(p.month);

        const fiscalStatus =
          p.fiscalPeriod?.status ||
          (isCurrentActive ? 'OPEN' : null);

        groupsMap.set(groupKey, {
          key: groupKey,
          year: p.year,
          month: p.month,
          monthStr,
          monthName: monthNames[p.month - 1] || `Mes ${p.month}`,
          fiscalPeriodId: p.fiscalPeriodId || p.fiscalPeriod?.id || (isCurrentActive ? this.activeFiscalPeriod.id : null),
          fiscalStatus,
          items: [],
        });
      }
      groupsMap.get(groupKey).items.push(p);
    }

    const groupsList = Array.from(groupsMap.values());
    const htmlParts = [];

    groupsList.forEach((group, groupIdx) => {
      group.items.sort((a, b) => (Number(a.settlementNumber) || 1) - (Number(b.settlementNumber) || 1));

      const effectiveFiscalStatus =
        group.fiscalStatus ||
        (group.items.some((item) => item.status !== 'CLOSED') ? 'OPEN' : 'CLOSED');

      // Decisión 1 (Opción A):
      // Con búsqueda/filtro de tipo activo se muestran expandidos para ver coincidencias;
      // si hay preferencia manual en sesión se respeta; caso contrario: OPEN (o el más reciente si no hay OPEN) expandido, cerrados colapsados.
      let isCollapsed;
      if (hasActiveSearchOrType) {
        isCollapsed = false;
      } else if (this._periodGroupCollapseState.has(group.key)) {
        isCollapsed = Boolean(this._periodGroupCollapseState.get(group.key));
      } else if (effectiveFiscalStatus === 'OPEN') {
        isCollapsed = false;
      } else if (!this.activeFiscalPeriod && groupIdx === 0) {
        isCollapsed = false;
      } else {
        isCollapsed = true;
      }

      const fiscalBadge =
        effectiveFiscalStatus === 'OPEN'
          ? '<span class="badge bg-success-lt text-success"><i class="ti ti-lock-open me-1"></i>Período Abierto</span>'
          : '<span class="badge bg-secondary-lt text-secondary"><i class="ti ti-lock me-1"></i>Período Cerrado</span>';

      const groupSlips = group.items.reduce(
        (acc, item) => acc + (item.paySlipsCount !== undefined ? item.paySlipsCount : item._count?.paySlips || 0),
        0
      );
      const groupGross = group.items.reduce((acc, item) => acc + Number(item.totalGross || 0), 0);
      const groupNet = group.items.reduce((acc, item) => acc + Number(item.totalNet || 0), 0);

      htmlParts.push(`
        <tr class="table-light border-top border-bottom period-group-header-row ${isCollapsed ? 'period-group-collapsed' : ''}"
          data-period-group="${escapeHtml(group.key)}"
          role="button"
          tabindex="0"
          aria-expanded="${!isCollapsed}"
          style="cursor: pointer;"
          title="Hacé click para expandir o colapsar el período">
          <td colspan="3" class="py-2">
            <div class="d-flex flex-wrap align-items-center gap-2">
              <span class="badge bg-white border text-secondary px-1 py-1 period-group-toggle-indicator" aria-hidden="true">
                <i class="ti ti-chevron-down period-group-caret" style="display: inline-block; transition: transform 0.2s ease; transform: rotate(${isCollapsed ? '-90deg' : '0deg'});"></i>
              </span>
              <i class="ti ti-calendar-event text-primary"></i>
              <strong class="text-dark">${escapeHtml(group.monthName)} ${group.year}</strong>
              <span class="badge bg-azure-lt font-monospace">${group.monthStr}/${group.year}</span>
              ${fiscalBadge}
              <span class="text-muted small">${group.items.length} liquidación(es)</span>
            </div>
          </td>
          <td class="text-center py-2">
            <span class="badge bg-purple-lt fw-bold" title="Recibos del grupo">${groupSlips}</span>
          </td>
          <td class="text-end font-monospace fw-bold text-secondary py-2">$${groupGross.toLocaleString('es-AR', { minimumFractionDigits: 2 })}</td>
          <td class="text-end font-monospace fw-bold text-success py-2">$${groupNet.toLocaleString('es-AR', { minimumFractionDigits: 2 })}</td>
          <td class="text-center py-2"></td>
          <td class="text-end py-2 text-nowrap">
            <div class="period-fiscal-actions-group" role="group" aria-label="Acciones consolidadas del período">
              <button type="button"
                class="btn btn-sm period-fiscal-action-btn btn-bank-accreditation-fiscal-period"
                data-fiscal-id="${escapeHtml(group.fiscalPeriodId || group.key)}"
                data-period-key="${escapeHtml(group.key)}"
                data-label="${escapeHtml(`${group.monthName || group.monthStr} ${group.year} (Consolidado)`)}"
                ${groupSlips > 0 ? '' : 'disabled'}
                aria-label="Acreditación bancaria consolidada del período"
                title="Generar TXT de Acreditación Bancaria consolidado del período ${group.monthStr}/${group.year}">
                <i class="ti ti-building-bank"></i>
              </button>
              <button type="button"
                class="btn btn-sm period-fiscal-action-btn btn-variance-fiscal-period"
                data-fiscal-id="${escapeHtml(group.fiscalPeriodId || group.key)}"
                data-period-key="${escapeHtml(group.key)}"
                data-label="${escapeHtml(`${group.monthName || group.monthStr} ${group.year}`)}"
                ${groupSlips > 0 ? '' : 'disabled'}
                aria-label="Auditar variaciones intermensuales del período"
                title="Auditar variaciones intermensuales del período ${group.monthStr}/${group.year}">
                <i class="ti ti-activity"></i>
              </button>
              <button type="button"
                class="btn btn-sm period-fiscal-action-btn btn-summary-fiscal-period"
                data-fiscal-id="${escapeHtml(group.fiscalPeriodId || group.key)}"
                data-period-key="${escapeHtml(group.key)}"
                aria-label="Informe resumen consolidado del período"
                title="Informe resumen consolidado de todo el período ${group.monthStr}/${group.year}">
                <i class="ti ti-file-analytics"></i>
              </button>
            </div>
          </td>
        </tr>
      `);

      for (const p of group.items) {
        const monthStr = String(p.month).padStart(2, '0');
        const count = p.paySlipsCount !== undefined ? p.paySlipsCount : p._count?.paySlips || 0;
        const gross = Number(p.totalGross || 0).toLocaleString('es-AR', { minimumFractionDigits: 2 });
        const net = Number(p.totalNet || 0).toLocaleString('es-AR', { minimumFractionDigits: 2 });
        const isClosed = p.status === 'CLOSED';

        htmlParts.push(`
          <tr class="period-group-child-row ${isCollapsed ? 'd-none' : ''}" data-parent-group="${escapeHtml(group.key)}">
            <td>
              <div class="ps-4 text-muted font-monospace text-nowrap">
                <i class="ti ti-corner-down-right me-1"></i><strong class="text-dark">${monthStr}/${p.year}</strong>
              </div>
            </td>
            <td>
              <div class="fw-bold">${escapeHtml(p.settlementName || 'Liquidación')}</div>
              <small class="text-muted">Liq. #${p.settlementNumber || 1}${p.liquidationDate ? ` • F. Liq: ${new Date(String(p.liquidationDate).slice(0, 10) + 'T12:00:00').toLocaleDateString('es-AR')}` : ''}</small>
            </td>
            <td><span class="badge bg-blue-lt">${escapeHtml(this.getSettlementTypeLabel ? this.getSettlementTypeLabel(p.periodType) : (typeLabels[p.periodType] || p.periodType))}</span></td>
            <td class="text-center"><span class="badge bg-purple-lt">${count}</span></td>
            <td class="text-end font-monospace">$${gross}</td>
            <td class="text-end font-monospace fw-bold text-success">$${net}</td>
            <td class="text-center">${statusBadges[p.status] || p.status}</td>
            <td class="text-end text-nowrap">
              <div class="period-row-actions-stack">
                <div class="period-row-actions-line" role="group" aria-label="Operación de la liquidación">
                  ${
                    !isClosed && this.isTerminalSettlementType?.(p.periodType)
                      ? `
                    <button type="button" class="btn btn-sm period-row-action-btn period-row-action-btn--danger btn-final-assistant-period" data-id="${p.id}" aria-label="Asistente de Liquidación Final e Indemnizaciones" title="Asistente de Liquidación Final e Indemnizaciones">
                      <i class="ti ti-scale"></i>
                    </button>
                  `
                      : ''
                  }
                  ${
                    !isClosed
                      ? `
                    <button type="button" class="btn btn-sm period-row-action-btn btn-calc-period" data-id="${p.id}" aria-label="Cargar novedades y calcular" title="Cargar novedades y calcular">
                      <i class="ti ti-calculator"></i>
                    </button>
                  `
                      : ''
                  }
                  <button type="button" class="btn btn-sm period-row-action-btn btn-view-period-slips" data-id="${p.id}" aria-label="Ver recibos generados" title="Ver recibos generados">
                    <i class="ti ti-receipt-2"></i>
                  </button>
                  <button type="button" class="btn btn-sm period-row-action-btn btn-bank-accreditation-period" data-id="${p.id}" data-name="${escapeHtml(p.settlementName || 'Liquidación')}" ${count > 0 ? '' : 'disabled'} aria-label="Acreditación Bancaria de Haberes" title="Acreditación Bancaria de Haberes (TXT + Tesorería)">
                    <i class="ti ti-building-bank"></i>
                  </button>
                </div>
                <div class="period-row-actions-line" role="group" aria-label="Auditoría y cierre de la liquidación">
                  <button type="button" class="btn btn-sm period-row-action-btn btn-variance-period" data-id="${p.id}" data-name="${escapeHtml(p.settlementName || 'Liquidación')}" ${count > 0 ? '' : 'disabled'} aria-label="Auditar variaciones intermensuales" title="Auditar variaciones intermensuales">
                    <i class="ti ti-activity"></i>
                  </button>
                  <button type="button" class="btn btn-sm period-row-action-btn btn-summary-period" data-id="${p.id}" aria-label="Informe Resumen de Liquidación" title="Informe Resumen de Liquidación">
                    <i class="ti ti-file-analytics"></i>
                  </button>
                  ${
                    !isClosed && this.canClosePayrollPeriods()
                      ? `
                    <button type="button" class="btn btn-sm period-row-action-btn period-row-action-btn--warning btn-close-period" data-id="${p.id}" data-name="${escapeHtml(p.settlementName)}" aria-label="Cerrar liquidación" title="Cerrar liquidación (inmutabilidad, depura novedades y aplica bajas si es Final)">
                      <i class="ti ti-lock-check"></i>
                    </button>
                  `
                      : ''
                  }
                  ${
                    !isClosed
                      ? `
                    <button type="button" class="btn btn-sm period-row-action-btn period-row-action-btn--danger btn-del-period" data-id="${p.id}" data-name="${escapeHtml(p.settlementName)}" aria-label="Eliminar liquidación" title="Eliminar liquidación">
                      <i class="ti ti-trash"></i>
                    </button>
                  `
                      : ''
                  }
                </div>
              </div>
            </td>
          </tr>
        `);
      }
    });

    tbody.innerHTML = htmlParts.join('');

    // Listeners de colapso tipo menú y botones de acción
    tbody.querySelectorAll('tr.period-group-header-row').forEach((headerRow) => {
      headerRow.addEventListener('click', (e) => {
        if (e.target.closest('.btn-summary-fiscal-period, .btn-variance-fiscal-period, .btn-bank-accreditation-fiscal-period')) return;
        this.togglePeriodGroup(headerRow.dataset.periodGroup);
      });
      headerRow.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest('.btn-summary-fiscal-period, .btn-variance-fiscal-period, .btn-bank-accreditation-fiscal-period')) {
          e.preventDefault();
          this.togglePeriodGroup(headerRow.dataset.periodGroup);
        }
      });
    });

    tbody.querySelectorAll('.btn-summary-fiscal-period').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.openFiscalPeriodSummaryModal(btn.dataset.fiscalId || btn.dataset.periodKey);
      });
    });

    tbody.querySelectorAll('.btn-bank-accreditation-fiscal-period:not([disabled])').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.openBankAccreditationModal?.({
          scope: 'FISCAL_PERIOD',
          id: btn.dataset.fiscalId || btn.dataset.periodKey,
          label: btn.dataset.label || '',
        });
      });
    });

    tbody.querySelectorAll('.btn-variance-fiscal-period:not([disabled])').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.openVarianceAuditModal?.({
          scope: 'FISCAL_PERIOD',
          id: btn.dataset.fiscalId || btn.dataset.periodKey,
          label: btn.dataset.label || '',
        });
      });
    });

    tbody.querySelectorAll('.btn-final-assistant-period').forEach((btn) => {
      btn.addEventListener('click', () => {
        const periodId = btn.dataset.id;
        this.activePayrollPeriodId = periodId;
        this.syncPayrollPeriodSelectors(periodId);
        this.showOmittedAlert(0, 0, []);
        this.switchPayrollPane('#pane-payroll-settlement');
        this.openFinalSettlementAssistant?.(periodId);
      });
    });

    tbody.querySelectorAll('.btn-calc-period').forEach((btn) => {
      btn.addEventListener('click', () => {
        const periodId = btn.dataset.id;
        this.activePayrollPeriodId = periodId;
        this.syncPayrollPeriodSelectors(periodId);
        this.showOmittedAlert(0, 0, []);
        this.switchPayrollPane('#pane-payroll-settlement');
      });
    });

    tbody.querySelectorAll('.btn-view-period-slips').forEach((btn) => {
      btn.addEventListener('click', () => {
        const periodId = btn.dataset.id;
        this.activePayrollPeriodId = periodId;
        this.payrollSlipsPage = 1;
        this.syncPayrollPeriodSelectors(periodId);
        this.switchPayrollPane('#pane-payroll-slips');
      });
    });

    tbody.querySelectorAll('.btn-bank-accreditation-period:not([disabled])').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.openBankAccreditationModal?.({
          scope: 'PAYROLL_PERIOD',
          id: btn.dataset.id,
          label: btn.dataset.name || '',
        });
      });
    });

    tbody.querySelectorAll('.btn-variance-period:not([disabled])').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.openVarianceAuditModal?.({
          scope: 'PAYROLL_PERIOD',
          id: btn.dataset.id,
          label: btn.dataset.name || '',
        });
      });
    });

    tbody.querySelectorAll('.btn-summary-period').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.openPeriodSummaryModal(btn.dataset.id);
      });
    });

    tbody.querySelectorAll('.btn-close-period').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.openPayrollCloseModal({
          scope: 'PAYROLL_PERIOD',
          id: btn.dataset.id,
          name: btn.dataset.name,
        });
      });
    });

    tbody.querySelectorAll('.btn-del-period').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.confirmDeletePeriod(btn.dataset.id, btn.dataset.name);
      });
    });

    this.syncToggleAllPeriodGroupsButton();
  }

  renderPayrollPeriodsPagination(meta) {
    const list = document.getElementById('payroll-periods-pagination-list');
    const info = document.getElementById('payroll-periods-pagination-info');
    if (!list) return;

    if (info) {
      info.textContent = `Mostrando ${this.payrollPeriods.length} de ${meta.total} liquidaciones`;
    }

    const { page, totalPages } = meta;
    this.renderPaginationControls(list, page, totalPages, (newPage) => {
      this.payrollPeriodsPage = newPage;
      this.loadPayrollPeriods();
    });
  }

  syncPayrollPeriodSelectors(preferredPeriodId = null) {
    if (preferredPeriodId) {
      this.activePayrollPeriodId = preferredPeriodId;
    }
    const targetVal =
      this.activePayrollPeriodId || (this.payrollPeriods.length > 0 ? this.payrollPeriods[0].id : '');

    const dropdownSelectors = [
      'nov-nopers-emp-period-select',
      'nov-nopers-con-period-select',
      'novedades-period-select',
    ];
    dropdownSelectors.forEach((selId) => {
      const el = document.getElementById(selId);
      if (!el) return;
      if (this.payrollPeriods.length === 0) {
        updateSearchableSelect(el, '<option value="">No hay liquidaciones registradas</option>', '');
        return;
      }
      const selTarget = this.activePayrollPeriodId || el.value || targetVal;
      const optsHtml = this.payrollPeriods
        .map(
          (p) => `<option value="${p.id}" ${p.id === selTarget ? 'selected' : ''}>${String(p.month).padStart(2, '0')}/${p.year} - ${escapeHtml(p.settlementName)} (${p.status})</option>`
        )
        .join('');
      updateSearchableSelect(el, optsHtml, selTarget);
    });

    const hiddenSelectors = ['settlement-period-select', 'slips-period-select'];
    hiddenSelectors.forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = targetVal || '';
    });

    this.renderPeriodContextBanners(targetVal);
  }

  renderPeriodContextBanners(periodId) {
    const p = (this.payrollPeriods || []).find((item) => item.id === periodId);
    const typeLabels = {
      MONTHLY: 'Mensual',
      QUINCE_1: '1ra Quincena',
      QUINCE_2: '2da Quincena',
      SAC_1: '1er SAC',
      SAC_2: '2do SAC',
      VACATIONS: 'Vacaciones',
      FINAL: 'Liquidación Final',
    };
    const statusLabels = {
      DRAFT: 'Borrador',
      CALCULATED: 'Calculada',
      CLOSED: 'Cerrada',
    };
    const statusClasses = {
      DRAFT: 'badge bg-secondary-lt',
      CALCULATED: 'badge bg-azure-lt',
      CLOSED: 'badge bg-success text-white',
    };

    ['settlement-period-context', 'slips-period-context'].forEach((prefix) => {
      const titleEl = document.getElementById(`${prefix}-title`);
      const subtitleEl = document.getElementById(`${prefix}-subtitle`);
      const badgeEl = document.getElementById(`${prefix}-badge`);
      const statusEl = document.getElementById(`${prefix}-status`);

      if (!p) {
        if (titleEl) titleEl.textContent = 'Sin liquidación seleccionada';
        if (subtitleEl) subtitleEl.textContent = 'Seleccione una liquidación desde Períodos y Liquidaciones';
        if (badgeEl) badgeEl.textContent = '-';
        if (statusEl) {
          statusEl.className = 'badge bg-secondary-lt';
          statusEl.textContent = '-';
        }
        return;
      }

      const monthStr = String(p.month).padStart(2, '0');
      const liqDateStr = p.liquidationDate
        ? ` • Fecha de Liquidación: ${new Date(String(p.liquidationDate).slice(0, 10) + 'T12:00:00').toLocaleDateString('es-AR')}`
        : '';

      if (titleEl) {
        titleEl.textContent = `${monthStr}/${p.year} — ${p.settlementName || 'Liquidación'}`;
      }
      if (subtitleEl) {
        subtitleEl.textContent = `Liquidación #${p.settlementNumber || 1}${liqDateStr}`;
      }
      if (badgeEl) {
        badgeEl.textContent = this.getSettlementTypeLabel ? this.getSettlementTypeLabel(p.periodType) : (typeLabels[p.periodType] || p.periodType);
      }
      if (statusEl) {
        statusEl.className = statusClasses[p.status] || 'badge bg-secondary-lt';
        statusEl.textContent = statusLabels[p.status] || p.status;
      }
    });
  }

  async loadActiveFiscalPeriod() {
    try {
      const res = await apiRequest('/payroll/fiscal-periods/active');
      const active = res.data;
      this.activeFiscalPeriod = active;

      const titleEl = document.getElementById('active-fiscal-period-title');
      const subtitleEl = document.getElementById('active-fiscal-period-subtitle');
      const countBadge = document.getElementById('payroll-active-settlements-badge');
      const newFiscalBtn = document.getElementById('btn-new-fiscal-period');
      if (newFiscalBtn) {
        newFiscalBtn.classList.toggle('d-none', Boolean(active));
      }
      const closeFiscalBtn = document.getElementById('btn-close-fiscal-period');
      if (closeFiscalBtn) {
        closeFiscalBtn.classList.toggle('d-none', !active || !this.canClosePayrollPeriods());
      }

      const monthNames = [
        'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
        'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
      ];

      if (active) {
        const monthName = monthNames[active.month - 1] || `Mes ${active.month}`;
        if (titleEl) titleEl.textContent = `${monthName} ${active.year}`;
        const settsCount = active.settlements?.length || 0;
        if (subtitleEl) {
          subtitleEl.innerHTML = `<i class="ti ti-info-circle me-1"></i> Período abierto para modificaciones y altas. <strong>${settsCount} liquidación(es)</strong> registradas.`;
        }
        if (countBadge) countBadge.textContent = `${settsCount} liquidación(es)`;
      } else {
        if (titleEl) titleEl.textContent = 'Sin período abierto';
        if (subtitleEl) {
          subtitleEl.innerHTML = `<span class="text-danger"><i class="ti ti-alert-triangle me-1"></i> No hay ningún período abierto. Haga clic en "+ Nuevo Período" para habilitar uno.</span>`;
        }
        if (countBadge) countBadge.textContent = '0 liquidaciones';
      }
    } catch (err) {
      console.warn('Error al cargar período fiscal activo:', err);
    }
  }

  syncFiscalPeriodModalMonthOptions(selectedYear, preferredMonth = null) {
    const monthNames = [
      'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
      'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
    ];
    const monthInput = document.getElementById('fiscal-period-input-month');
    const notesInput = document.getElementById('fiscal-period-input-notes');
    const submitBtn = document.getElementById('btn-save-fiscal-period');
    if (!monthInput) return;

    const closedSet = new Set(
      (this.fiscalPeriodsList || [])
        .filter((fp) => fp.status === 'CLOSED' && !fp.isOrphanClosed)
        .map((fp) => `${Number(fp.year)}-${Number(fp.month)}`)
    );

    let firstEnabledMonth = null;
    Array.from(monthInput.options).forEach((opt) => {
      const m = Number(opt.value);
      const mm = String(m).padStart(2, '0');
      const mName = monthNames[m - 1] || opt.textContent;
      const isClosed = closedSet.has(`${Number(selectedYear)}-${m}`);
      opt.disabled = isClosed;
      opt.textContent = isClosed ? `${mName} (${mm}) — Cerrado` : `${mName} (${mm})`;
      if (!isClosed && firstEnabledMonth === null) {
        firstEnabledMonth = m;
      }
    });

    let chosenMonth = firstEnabledMonth || Number(monthInput.value) || 1;
    if (preferredMonth && !closedSet.has(`${Number(selectedYear)}-${Number(preferredMonth)}`)) {
      chosenMonth = Number(preferredMonth);
    }
    monthInput.value = String(chosenMonth);

    if (notesInput) {
      notesInput.placeholder = `Ej. Período regular ${monthNames[chosenMonth - 1] || ''} ${selectedYear}`.trim();
    }

    if (submitBtn && !this.activeFiscalPeriod) {
      const allYearClosed = firstEnabledMonth === null;
      submitBtn.disabled = allYearClosed;
      submitBtn.title = allYearClosed ? `Todos los meses de ${selectedYear} ya se encuentran cerrados` : '';
    }
  }

  async openNewFiscalPeriodModal() {
    if (this._openingFiscalModal) return;
    this._openingFiscalModal = true;

    try {
      const form = document.getElementById('form-fiscal-period');
      form?.reset();
      const alertBox = document.getElementById('fiscal-period-form-alert');
      if (alertBox) alertBox.classList.add('d-none');

      const yearInput = document.getElementById('fiscal-period-input-year');
      const monthInput = document.getElementById('fiscal-period-input-month');
      const submitBtn = document.getElementById('btn-save-fiscal-period');

      try {
        const res = await apiRequest('/payroll/fiscal-periods');
        this.fiscalPeriodsList = res?.data || [];
      } catch (_) {
        this.fiscalPeriodsList = this.fiscalPeriodsList || [];
      }

      const closedFormal = (this.fiscalPeriodsList || []).filter(
        (fp) => fp.status === 'CLOSED' && !fp.isOrphanClosed
      );
      const closedKeys = new Set(closedFormal.map((fp) => `${Number(fp.year)}-${Number(fp.month)}`));

      let suggestedYear = new Date().getFullYear();
      let suggestedMonth = new Date().getMonth() + 1;

      if (closedFormal.length > 0) {
        const latest = [...closedFormal].sort(
          (a, b) => Number(b.year) * 12 + Number(b.month) - (Number(a.year) * 12 + Number(a.month))
        )[0];
        let nextY = Number(latest.year);
        let nextM = Number(latest.month) + 1;
        if (nextM > 12) {
          nextM = 1;
          nextY += 1;
        }
        // Avanzar mientras exista ya cerrado legalmente
        for (let i = 0; i < 24 && closedKeys.has(`${nextY}-${nextM}`); i++) {
          nextM += 1;
          if (nextM > 12) {
            nextM = 1;
            nextY += 1;
          }
        }
        suggestedYear = nextY;
        suggestedMonth = nextM;
      }

      this._fiscalModalSuggested = { year: suggestedYear, month: suggestedMonth };

      if (yearInput) {
        yearInput.value = String(suggestedYear);
        if (!yearInput.dataset.fiscalYearBound) {
          yearInput.dataset.fiscalYearBound = 'true';
          yearInput.addEventListener('change', () => {
            this.syncFiscalPeriodModalMonthOptions(Number(yearInput.value) || new Date().getFullYear());
          });
        }
      }

      if (monthInput && !monthInput.dataset.fiscalMonthBound) {
        monthInput.dataset.fiscalMonthBound = 'true';
        monthInput.addEventListener('change', () => {
          const monthNames = [
            'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
            'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
          ];
          const notesEl = document.getElementById('fiscal-period-input-notes');
          const sug = this._fiscalModalSuggested || {};
          const yVal = Number(document.getElementById('fiscal-period-input-year')?.value) || sug.year || new Date().getFullYear();
          const mVal = Number(monthInput.value) || sug.month || 1;
          if (notesEl) {
            notesEl.placeholder = `Ej. Período regular ${monthNames[mVal - 1] || ''} ${yVal}`.trim();
          }
        });
      }

      if (this.activeFiscalPeriod) {
        const monthNames = [
          'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
          'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
        ];
        const activeName = `${monthNames[this.activeFiscalPeriod.month - 1]} ${this.activeFiscalPeriod.year}`;
        if (alertBox) {
          alertBox.innerHTML = `
            <div class="d-flex align-items-start gap-2 text-start">
              <i class="ti ti-lock fs-3 flex-shrink-0 mt-1"></i>
              <div>
                <strong>Atención:</strong> Ya existe un período abierto (<strong>${activeName}</strong>). Solamente puede haber un período abierto a la vez. No podrá habilitar un nuevo período hasta que el actual sea cerrado.
              </div>
            </div>`;
          alertBox.classList.remove('d-none');
        }
        this.syncFiscalPeriodModalMonthOptions(suggestedYear, suggestedMonth);
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.title = 'Ya existe un período abierto activo';
        }
      } else {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.title = '';
        }
        this.syncFiscalPeriodModalMonthOptions(suggestedYear, suggestedMonth);
      }

      getBootstrapModal(document.getElementById('modal-fiscal-period-form'))?.show();
    } finally {
      this._openingFiscalModal = false;
    }
  }

  async saveFiscalPeriod() {
    const submitBtn = document.getElementById('btn-save-fiscal-period');
    const alertBox = document.getElementById('fiscal-period-form-alert');
    if (alertBox) alertBox.classList.add('d-none');

    const year = Number(document.getElementById('fiscal-period-input-year')?.value);
    const month = Number(document.getElementById('fiscal-period-input-month')?.value);
    const notes = document.getElementById('fiscal-period-input-notes')?.value?.trim() || null;

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Habilitando...';

    try {
      await apiRequest('/payroll/fiscal-periods', {
        method: 'POST',
        body: JSON.stringify({ year, month, notes }),
      });

      showToast('Período fiscal habilitado exitosamente');
      getBootstrapModal(document.getElementById('modal-fiscal-period-form'))?.hide();
      await this.loadActiveFiscalPeriod();
      await this.loadPayrollPeriods();
      if (typeof this.loadPayrollSalaryScales === 'function') {
        await this.loadPayrollSalaryScales();
      }
    } catch (err) {
      if (alertBox) {
        alertBox.textContent = err.message || 'Error al habilitar el período fiscal';
        alertBox.classList.remove('d-none');
      }
      showToast(err.message, 'danger');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<i class="ti ti-check me-1"></i> Habilitar Período';
    }
  }

  openNewPeriodModal() {
    const form = document.getElementById('form-payroll-period');
    form?.reset();
    document.getElementById('payroll-period-form-id').value = '';
    document.getElementById('modal-payroll-period-title').textContent = 'Nueva Liquidación de Sueldos';
    document.getElementById('payroll-period-form-alert')?.classList.add('d-none');

    const monthNames = [
      'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
      'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
    ];

    if (!this.activeFiscalPeriod) {
      showToast('No existe ningún período abierto para dar de alta liquidaciones. Debe habilitar un período primero.', 'warning');
      this.openNewFiscalPeriodModal();
      return;
    }

    const active = this.activeFiscalPeriod;
    const fiscalIdInput = document.getElementById('period-input-fiscal-id');
    if (fiscalIdInput) fiscalIdInput.value = active.id;

    const yearInput = document.getElementById('period-input-year');
    const monthInput = document.getElementById('period-input-month');
    if (yearInput) {
      yearInput.value = active.year;
      yearInput.readOnly = true;
    }
    if (monthInput) {
      monthInput.value = active.month;
      monthInput.disabled = true;
    }

    const fiscalLabel = document.getElementById('period-form-fiscal-label');
    if (fiscalLabel) fiscalLabel.textContent = `${monthNames[active.month - 1]} ${active.year}`;

    this.populateSettlementTypeSelects?.();
    const periodTypeSel = document.getElementById('period-input-type');
    if (periodTypeSel) {
      const hasMonthly = Array.from(periodTypeSel.options).some((o) => o.value === 'MONTHLY');
      periodTypeSel.value = hasMonthly ? 'MONTHLY' : (periodTypeSel.options[0]?.value || 'MONTHLY');
    }
    document.getElementById('period-input-payment-place').value = 'Casa Central';

    // Sugerir fecha de liquidación leyendo dinámicamente el período activo actual (sin closure obsoleto)
    this._updateDefaultLiquidationDate = () => {
      const currentActive = this.activeFiscalPeriod;
      if (!currentActive) return;
      const type = document.getElementById('period-input-type')?.value || 'MONTHLY';
      let liqDate;
      if (type === 'QUINCE_1') {
        liqDate = new Date(currentActive.year, currentActive.month - 1, 15);
      } else {
        liqDate = new Date(currentActive.year, currentActive.month, 0); // Último día del mes
      }
      const yyyy = liqDate.getFullYear();
      const mm = String(liqDate.getMonth() + 1).padStart(2, '0');
      const dd = String(liqDate.getDate()).padStart(2, '0');
      const liqInput = document.getElementById('period-input-liquidation-date');
      if (liqInput) liqInput.value = `${yyyy}-${mm}-${dd}`;
    };

    this._updateDefaultLiquidationDate();

    const typeInput = document.getElementById('period-input-type');
    if (typeInput && !typeInput.dataset.liqBound) {
      typeInput.dataset.liqBound = 'true';
      typeInput.addEventListener('change', () => this._updateDefaultLiquidationDate?.());
    }

    // Sugerir fecha de pago: 4to día hábil del mes siguiente al del período activo
    const nextPayDate = new Date(active.year, active.month, 5);
    const yyyyPay = nextPayDate.getFullYear();
    const mmPay = String(nextPayDate.getMonth() + 1).padStart(2, '0');
    const ddPay = String(nextPayDate.getDate()).padStart(2, '0');
    document.getElementById('period-input-payment-date').value = `${yyyyPay}-${mmPay}-${ddPay}`;

    const rubricInput = document.getElementById('period-input-rubric-date');
    if (rubricInput) rubricInput.value = '';

    getBootstrapModal(document.getElementById('modal-payroll-period-form'))?.show();
  }

  async savePayrollPeriod() {
    const submitBtn = document.getElementById('btn-save-payroll-period');
    const alertBox = document.getElementById('payroll-period-form-alert');
    if (alertBox) alertBox.classList.add('d-none');

    const fiscalPeriodId = document.getElementById('period-input-fiscal-id')?.value || this.activeFiscalPeriod?.id || null;
    const year = Number(document.getElementById('period-input-year').value) || this.activeFiscalPeriod?.year;
    const month = Number(document.getElementById('period-input-month').value) || this.activeFiscalPeriod?.month;

    const payload = {
      fiscalPeriodId,
      year,
      month,
      periodType: document.getElementById('period-input-type').value,
      settlementName: document.getElementById('period-input-name').value.trim() || undefined,
      liquidationDate: document.getElementById('period-input-liquidation-date')?.value || null,
      paymentDate: document.getElementById('period-input-payment-date').value || null,
      paymentPlace: document.getElementById('period-input-payment-place').value.trim() || null,
      depositDate: document.getElementById('period-input-deposit-date').value || null,
      depositBank: document.getElementById('period-input-deposit-bank').value.trim() || null,
      rubricDate: document.getElementById('period-input-rubric-date')?.value || null,
    };

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Creando...';

    try {
      const res = await apiRequest('/payroll/periods', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      const newPeriodId = res?.data?.id || res?.id;
      if (newPeriodId) {
        this.activePayrollPeriodId = newPeriodId;
      }

      showToast('Liquidación creada exitosamente');
      getBootstrapModal(document.getElementById('modal-payroll-period-form'))?.hide();
      await this.loadActiveFiscalPeriod();
      await this.loadPayrollPeriods();
      this.syncPayrollPeriodSelectors(this.activePayrollPeriodId);
    } catch (err) {
      if (alertBox) {
        alertBox.textContent = err.message || 'Error al crear la liquidación';
        alertBox.classList.remove('d-none');
      }
      showToast(err.message, 'danger');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<i class="ti ti-check me-1"></i> Crear Liquidación';
    }
  }

  confirmClosePeriod(id, name) {
    this.openPayrollCloseModal({
      scope: 'PAYROLL_PERIOD',
      id,
      name,
    });
  }

  confirmDeletePeriod(id, name) {
    this.confirmDeleteAction({
      title: 'Eliminar Liquidación',
      message: `¿Estás seguro de que deseas eliminar la liquidación <strong>"${escapeHtml(name)}"</strong> y todos sus recibos asociados?`,
      onConfirm: async () => {
        await apiRequest(`/payroll/periods/${id}`, { method: 'DELETE' });
        showToast('Liquidación eliminada correctamente');
        await this.loadPayrollPeriods();
      },
    });
  }

  // --- Carga de Novedades Interactiva ---

  // =========================================================================
  // SISTEMA DE NOVEDADES (PERSISTENTES Y NO PERSISTENTES) Y LIQUIDACIÓN
  // =========================================================================


  async loadSettlementView() {
    const periodSelect = document.getElementById('settlement-period-select');
    const periodId = periodSelect?.value || this.activePayrollPeriodId;
    if (!periodId) {
      this.clearSettlementView();
      return;
    }
    if (periodSelect && periodSelect.value !== periodId) {
      periodSelect.value = periodId;
    }
    this.renderPeriodContextBanners(periodId);

    const isClosed = this.isPeriodClosed(periodId);
    const roAlert = document.getElementById('settlement-readonly-alert');
    if (roAlert) roAlert.classList.toggle('d-none', !isClosed);

    const currentPeriodObj =
      this.payrollPeriods?.find((p) => p.id === periodId) ||
      this.activeFiscalPeriod?.settlements?.find((p) => p.id === periodId) ||
      null;
    const finalAssistBtn = document.getElementById('btn-open-final-assistant');
    if (finalAssistBtn) {
      const showFinalAssist = Boolean(
        !isClosed && currentPeriodObj && this.isTerminalSettlementType?.(currentPeriodObj.periodType)
      );
      finalAssistBtn.classList.toggle('d-none', !showFinalAssist);
    }

    document.getElementById('btn-settlement-calc-single').disabled = isClosed;
    document.getElementById('btn-settlement-calc-batch').disabled = isClosed;
    document.getElementById('btn-settlement-calc-all').disabled = isClosed;

    // Asegurar que la sub-pestaña de liquidación individual esté activa y visible si ninguna está seleccionada
    const activeSubTab = document.querySelector('#pane-payroll-settlement .tab-content > .tab-pane.active');
    if (!activeSubTab) {
      document.querySelectorAll('#pane-payroll-settlement .nav-tabs .nav-link').forEach((l) => l.classList.remove('active'));
      document.querySelectorAll('#pane-payroll-settlement .tab-content > .tab-pane').forEach((p) => p.classList.remove('show', 'active'));
      document.querySelector('#pane-payroll-settlement a[href="#tab-settlement-single"]')?.classList.add('active');
      document.getElementById('tab-settlement-single')?.classList.add('show', 'active');
    } else if (!activeSubTab.classList.contains('show')) {
      activeSubTab.classList.add('show');
    }

    try {
      const [employees, slipsRes, deptsRes] = await Promise.all([
        this.fetchActiveEmployees(),
        apiRequest(`/payroll/periods/${periodId}/slips?limit=5000`),
        apiRequest('/departments?limit=500'),
      ]);

      let allSlips = slipsRes.data || [];
      if (slipsRes.meta && slipsRes.meta.totalPages > 1) {
        for (let p = 2; p <= slipsRes.meta.totalPages; p++) {
          const nextSlips = await apiRequest(`/payroll/periods/${periodId}/slips?limit=5000&page=${p}`);
          if (nextSlips.data) allSlips.push(...nextSlips.data);
        }
      }

      this.settlementEmployees = employees;
      this.settlementSlips = allSlips;
      const depts = deptsRes.data || [];

      // Actualizar Métricas Superiores
      const slipMap = new Map();
      let totalNet = 0;
      this.settlementSlips.forEach((s) => {
        slipMap.set(s.employeeId, s);
        totalNet += Number(s.netSalary) || 0;
      });

      const totalNomina = employees.length;
      let liquidatedCount = 0;
      employees.forEach((e) => {
        if (slipMap.has(e.id)) liquidatedCount++;
      });
      const pendingCount = Math.max(0, totalNomina - liquidatedCount);

      document.getElementById('settlement-stat-total').textContent = totalNomina;
      document.getElementById('settlement-stat-liquidated').textContent = liquidatedCount;
      document.getElementById('settlement-stat-pending').textContent = pendingCount;
      document.getElementById('settlement-stat-net').textContent = `$${formatNumber(totalNet)}`;

      // Pestaña 1: Selector Individual
      const singleSelect = document.getElementById('settlement-single-emp-select');
      if (singleSelect) {
        const curSingle = singleSelect.value;
        const singleOpts = '<option value="">Seleccionar colaborador...</option>' +
          employees.map((e) => `<option value="${e.id}" ${e.id === curSingle ? 'selected' : ''}>${escapeHtml(e.fileNumber)} - ${escapeHtml(e.lastName)}, ${escapeHtml(e.firstName)}</option>`).join('');

        updateSearchableSelect(singleSelect, singleOpts, curSingle);

        if (curSingle) {
          this.onSettlementSingleSelected(curSingle, slipMap.get(curSingle));
        } else {
          document.getElementById('settlement-single-emp-info')?.classList.add('d-none');
          document.getElementById('settlement-single-result')?.classList.add('d-none');
          document.getElementById('settlement-single-result-placeholder')?.classList.remove('d-none');
          document.getElementById('btn-settlement-calc-single').disabled = true;
        }
      }

      // Pestaña 2: Filtros y Tabla Lote
      const deptFilter = document.getElementById('settlement-batch-dept-filter');
      if (deptFilter) {
        const curDept = deptFilter.value;
        const deptOpts = '<option value="ALL">Todos los Sectores</option>' +
          depts.map((d) => `<option value="${d.id}">${escapeHtml(d.name)}</option>`).join('');
        updateSearchableSelect(deptFilter, deptOpts, curDept || 'ALL');
      }

      this.renderSettlementBatchTable(employees, slipMap);
    } catch (err) {
      showToast(err.message || 'Error al cargar módulo de liquidación', 'danger');
    }
  }

  clearSettlementView() {
    document.getElementById('btn-open-final-assistant')?.classList.add('d-none');
    document.getElementById('settlement-stat-total').textContent = '0';
    document.getElementById('settlement-stat-liquidated').textContent = '0';
    document.getElementById('settlement-stat-pending').textContent = '0';
    document.getElementById('settlement-stat-net').textContent = '$0,00';
    document.getElementById('settlement-single-emp-info')?.classList.add('d-none');
    document.getElementById('settlement-single-result')?.classList.add('d-none');
    document.getElementById('settlement-single-result-placeholder')?.classList.remove('d-none');
    const tbody = document.getElementById('settlement-batch-table-body');
    if (tbody) tbody.innerHTML = '<tr><td colspan="7" class="text-center py-4 text-muted">Seleccione una liquidación activa.</td></tr>';
  }

  onSettlementSingleSelected(employeeId, existingSlip = null) {
    const emp = this.settlementEmployees.find((e) => e.id === employeeId);
    if (!emp) return;

    document.getElementById('settlement-single-name').textContent = `${emp.lastName}, ${emp.firstName}`;
    document.getElementById('settlement-single-file').textContent = emp.fileNumber;
    document.getElementById('settlement-single-cuil').textContent = formatCuit(emp.cuil);
    document.getElementById('settlement-single-dept').textContent = emp.department?.name || 'Sin Sector';
    const basicVal = Number(emp.baseSalary) || 0;
    document.getElementById('settlement-single-basic').textContent = basicVal > 0 ? `$${formatNumber(basicVal)}` : 'Según CCT';
    document.getElementById('settlement-single-emp-info')?.classList.remove('d-none');

    const periodId = document.getElementById('settlement-period-select')?.value;
    const isClosed = this.isPeriodClosed(periodId);
    document.getElementById('btn-settlement-calc-single').disabled = isClosed;

    const slip = existingSlip || this.settlementSlips.find((s) => s.employeeId === employeeId);
    if (slip) {
      document.getElementById('settlement-single-result-placeholder')?.classList.add('d-none');
      document.getElementById('settlement-single-result')?.classList.remove('d-none');
      document.getElementById('res-single-rem').textContent = `$${formatNumber(slip.grossSalary)}`;
      document.getElementById('res-single-nonrem').textContent = `$${formatNumber(slip.nonRemunerativeSalary || 0)}`;
      document.getElementById('res-single-ded').textContent = `$${formatNumber(slip.deductionsTotal)}`;
      document.getElementById('res-single-net').textContent = `$${formatNumber(slip.netSalary)}`;
      document.getElementById('res-single-cost').textContent = `$${formatNumber(slip.totalLaborCost || 0)}`;

      const viewSlipBtn = document.getElementById('btn-settlement-single-view-slip');
      if (viewSlipBtn) {
        viewSlipBtn.onclick = () => this.openPayslipModal(slip.id);
      }
    } else {
      document.getElementById('settlement-single-result')?.classList.add('d-none');
      document.getElementById('settlement-single-result-placeholder')?.classList.remove('d-none');
      document.getElementById('settlement-single-result-placeholder').textContent = 'Colaborador pendiente de liquidar en este período. Presione el botón para liquidar.';
    }
  }

  async calculateSingleEmployee() {
    const periodId = document.getElementById('settlement-period-select')?.value;
    const empId = document.getElementById('settlement-single-emp-select')?.value;
    if (!periodId || !empId) {
      showToast('Seleccione un colaborador para liquidar', 'warning');
      return;
    }

    const btn = document.getElementById('btn-settlement-calc-single');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Calculando...';

    try {
      const res = await apiRequest(`/payroll/periods/${periodId}/calculate-single/${empId}`, {
        method: 'POST',
      });

      if (res.data.omittedEmployeesCount > 0) {
        this.showOmittedAlert(res.data.omittedEmployeesCount || 0, res.data.processedEmployees || 0, res.data.omittedEmployees || []);
        this.showOmittedEmployeesModal();
        showToast('El colaborador no originó ningún concepto en este período. No se generó liquidación vacía.', 'warning');
      } else {
        this.showOmittedAlert(0, res.data.processedEmployees || 0, []);
        showToast(`¡Liquidación completada para el colaborador! Neto: $${formatNumber(res.data.totalNet)}`);
      }
      await this.loadPayrollPeriods();
      await this.loadSettlementView();
      const singleSelect = document.getElementById('settlement-single-emp-select');
      if (singleSelect) singleSelect.value = empId;
      this.onSettlementSingleSelected(empId);
    } catch (err) {
      showToast(err.message || 'Error al liquidar colaborador', 'danger');
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i class="ti ti-calculator me-1"></i> Liquidar / Reliquidar Colaborador';
    }
  }

  renderSettlementBatchTable(employees, slipMap) {
    const tbody = document.getElementById('settlement-batch-table-body');
    if (!tbody) return;

    if (employees.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="text-center py-4 text-muted">No hay colaboradores activos en la nómina.</td></tr>';
      return;
    }

    tbody.innerHTML = employees
      .map((emp) => {
        const slip = slipMap.get(emp.id);
        const isLiquidated = Boolean(slip);
        const netStr = isLiquidated ? `$${formatNumber(slip.netSalary)}` : '-';
        const deptId = emp.departmentId || '';

        return `
          <tr data-emp-id="${emp.id}" data-dept-id="${deptId}" data-status="${isLiquidated ? 'LIQUIDATED' : 'PENDING'}">
            <td class="text-center">
              <input type="checkbox" class="form-check-input settlement-batch-check" data-emp-id="${emp.id}" />
            </td>
            <td><strong class="font-monospace text-primary">${escapeHtml(emp.fileNumber)}</strong></td>
            <td>
              <div class="fw-bold">${escapeHtml(emp.lastName)}, ${escapeHtml(emp.firstName)}</div>
            </td>
            <td>${formatCuit(emp.cuil)}</td>
            <td>${escapeHtml(emp.department?.name || 'Sin Sector')}</td>
            <td class="text-center">
              ${isLiquidated ? '<span class="badge bg-success-lt">Liquidado</span>' : '<span class="badge bg-warning-lt">Pendiente</span>'}
            </td>
            <td class="text-end font-monospace fw-bold">${netStr}</td>
          </tr>
        `;
      })
      .join('');

    this.updateSettlementBatchSelectedCount();

    // Checkbox listeners
    tbody.querySelectorAll('.settlement-batch-check').forEach((cb) => {
      cb.addEventListener('change', () => this.updateSettlementBatchSelectedCount());
    });
  }

  updateSettlementBatchSelectedCount() {
    const checked = document.querySelectorAll('.settlement-batch-check:checked');
    const countEl = document.getElementById('settlement-batch-selected-count');
    if (countEl) countEl.textContent = checked.length;

    const periodId = document.getElementById('settlement-period-select')?.value;
    const isClosed = this.isPeriodClosed(periodId);
    const calcBatchBtn = document.getElementById('btn-settlement-calc-batch');
    if (calcBatchBtn) calcBatchBtn.disabled = isClosed || checked.length === 0;
  }

  filterSettlementBatchTable() {
    const deptVal = document.getElementById('settlement-batch-dept-filter')?.value || 'ALL';
    const statusVal = document.getElementById('settlement-batch-status-filter')?.value || 'ALL';
    const searchVal = document.getElementById('settlement-batch-search')?.value.trim().toLowerCase() || '';

    const rows = document.querySelectorAll('#settlement-batch-table-body tr[data-emp-id]');
    rows.forEach((row) => {
      const rowDept = row.dataset.deptId;
      const rowStatus = row.dataset.status;
      const rowText = row.textContent.toLowerCase();

      const matchDept = deptVal === 'ALL' || rowDept === deptVal;
      const matchStatus = statusVal === 'ALL' || rowStatus === statusVal;
      const matchSearch = !searchVal || rowText.includes(searchVal);

      row.style.display = matchDept && matchStatus && matchSearch ? '' : 'none';
    });
  }

  async calculateBatchEmployees() {
    const periodId = document.getElementById('settlement-period-select')?.value;
    const checked = document.querySelectorAll('.settlement-batch-check:checked');
    const employeeIds = Array.from(checked).map((cb) => cb.dataset.empId);

    if (!periodId || employeeIds.length === 0) {
      showToast('Seleccione al menos un colaborador para liquidar en lote', 'warning');
      return;
    }

    const btn = document.getElementById('btn-settlement-calc-batch');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Liquidando lote...';

    try {
      const res = await apiRequest(`/payroll/periods/${periodId}/calculate-batch`, {
        method: 'POST',
        body: JSON.stringify({ employeeIds }),
      });

      this.showOmittedAlert(res.data.omittedEmployeesCount || 0, res.data.processedEmployees || 0, res.data.omittedEmployees || []);
      if (res.data.omittedEmployeesCount > 0) {
        this.showOmittedEmployeesModal();
        showToast(
          `Liquidación en lote: ${res.data.processedEmployees} recibo(s) generados. Se omitieron ${res.data.omittedEmployeesCount} legajo(s) por no registrar conceptos a liquidar.`,
          'info'
        );
      } else {
        showToast(`¡Liquidación en lote completada para ${res.data.processedEmployees} empleado(s)! Total Neto: $${formatNumber(res.data.totalNet)}`);
      }
      await this.loadPayrollPeriods();
      await this.loadSettlementView();
    } catch (err) {
      showToast(err.message || 'Error al liquidar lote de empleados', 'danger');
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i class="ti ti-calculator me-1"></i> Liquidar Selección';
    }
  }

  confirmGeneralSettlement(period) {
    return new Promise((resolve) => {
      const modalEl = document.getElementById('modal-confirm-general-settlement');
      if (!modalEl) {
        resolve(confirm(`¿Iniciar Liquidación General de toda la nómina para "${period?.settlementName || ''}"? Este proceso calculará o actualizará los recibos de todos los empleados activos.`));
        return;
      }

      const periodNameEl = document.getElementById('modal-confirm-settlement-period-name');
      if (periodNameEl) {
        periodNameEl.textContent = `Liquidación: "${period?.settlementName || 'Período seleccionado'}"`;
      }

      const confirmBtn = document.getElementById('btn-confirm-general-settlement-action');
      const bsModal = getBootstrapModal(modalEl);

      let resolved = false;

      const handleConfirm = () => {
        resolved = true;
        bsModal?.hide();
        resolve(true);
      };

      const handleHidden = () => {
        modalEl.removeEventListener('hidden.bs.modal', handleHidden);
        confirmBtn?.removeEventListener('click', handleConfirm);
        if (!resolved) resolve(false);
      };

      confirmBtn?.addEventListener('click', handleConfirm, { once: true });
      modalEl.addEventListener('hidden.bs.modal', handleHidden, { once: true });

      bsModal?.show();
    });
  }

  async calculateAllEmployees() {
    const periodId = document.getElementById('settlement-period-select')?.value;
    if (!periodId) {
      showToast('Seleccione una liquidación para procesar', 'warning');
      return;
    }

    const period = this.payrollPeriods.find((p) => p.id === periodId);
    const confirmed = await this.confirmGeneralSettlement(period);
    if (!confirmed) {
      return;
    }

    const btn = document.getElementById('btn-settlement-calc-all');
    const progressBar = document.getElementById('settlement-all-progress');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Procesando Nómina Completa...';
    progressBar?.classList.remove('d-none');

    try {
      const res = await apiRequest(`/payroll/periods/${periodId}/calculate`, {
        method: 'POST',
        body: JSON.stringify({}),
      });

      this.showOmittedAlert(res.data.omittedEmployeesCount || 0, res.data.processedEmployees || 0, res.data.omittedEmployees || []);
      if (res.data.omittedEmployeesCount > 0) {
        this.showOmittedEmployeesModal();
        showToast(
          `Liquidación completada: ${res.data.processedEmployees} recibo(s) generados. Se omitieron ${res.data.omittedEmployeesCount} legajo(s) por no registrar conceptos a liquidar en este período.`,
          'info'
        );
      } else {
        showToast(`¡Liquidación general exitosa! ${res.data.processedEmployees} colaboradores procesados. Total Neto: $${formatNumber(res.data.totalNet)}`);
      }
      await this.loadSettlementView();
      await this.loadPayrollPeriods();
    } catch (err) {
      showToast(err.message || 'Error al ejecutar liquidación general', 'danger');
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i class="ti ti-calculator me-2"></i> Iniciar Liquidación General';
      progressBar?.classList.add('d-none');
    }
  }

  async printBatchSlips() {
    const periodId = document.getElementById('slips-period-select')?.value;
    if (!periodId) {
      showToast('Seleccione una liquidación para imprimir', 'warning');
      return;
    }

    const deptFilter = document.getElementById('slips-department-filter')?.value;
    const searchVal = document.getElementById('slips-search-input')?.value;

    const btn = document.getElementById('btn-export-slips-batch');
    const originalHtml = btn ? btn.innerHTML : '';
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Preparando lote...';
    }

    const printContainer = document.getElementById('batch-payslip-print-container');

    try {
      const params = new URLSearchParams();
      if (deptFilter && deptFilter !== 'ALL') params.append('departmentId', deptFilter);
      if (searchVal && String(searchVal).trim()) params.append('search', searchVal.trim());

      const res = await apiRequest(`/payroll/periods/${periodId}/slips-batch-print?${params.toString()}`);
      const { company, period, slips } = res.data || {};

      if (!slips || slips.length === 0) {
        showToast('No hay recibos disponibles para imprimir con los filtros seleccionados', 'warning');
        return;
      }

      if (printContainer) {
        printContainer.innerHTML = slips.map((slip) => `
          <div class="payslip-sheet-print">
            ${this.generatePayslipHtml({ slip, company, period })}
          </div>
        `).join('');
      }

      document.body.classList.add('batch-printing');

      setTimeout(() => {
        window.print();
        setTimeout(() => {
          document.body.classList.remove('batch-printing');
          if (printContainer) printContainer.innerHTML = '';
        }, 500);
      }, 250);

    } catch (err) {
      showToast(err.message || 'Error al preparar la impresión del lote de recibos', 'danger');
      document.body.classList.remove('batch-printing');
      if (printContainer) printContainer.innerHTML = '';
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = originalHtml;
      }
    }
  }

  // -------------------------------------------------------------------------
  // LISTENERS Y CONEXIÓN DE EVENTOS DE NOVEDADES & LIQUIDACIÓN
  // -------------------------------------------------------------------------

  setupNoveltyPersistentHandlers() {
    // 1. Conceptos por Empleado
    const empSelect = document.getElementById('nov-pers-emp-select');
    if (empSelect) {
      empSelect.addEventListener('change', () => this.onNovPersEmpSelected(empSelect.value));
    }
    const btnAddEmp = document.getElementById('btn-nov-pers-emp-add');
    if (btnAddEmp) {
      btnAddEmp.addEventListener('click', () => {
        if (this.novPersEmpSelectedEmp) {
          this.openPersistentConceptModal({ employee: this.novPersEmpSelectedEmp });
        }
      });
    }

    // 2. Empleados por Concepto
    const conSelect = document.getElementById('nov-pers-con-select');
    if (conSelect) {
      conSelect.addEventListener('change', () => this.onNovPersConSelected(conSelect.value));
    }
    const btnAddCon = document.getElementById('btn-nov-pers-con-add');
    if (btnAddCon) {
      btnAddCon.addEventListener('click', () => {
        if (this.novPersConSelectedConcept) {
          this.openPersistentConceptModal({ concept: this.novPersConSelectedConcept });
        }
      });
    }

    // Botones Excel y CCT para Concepto Persistente
    const btnExcelCon = document.getElementById('btn-nov-pers-con-excel');
    if (btnExcelCon) {
      btnExcelCon.addEventListener('click', () => this.openPersConceptExcelModal());
    }
    const btnCctCon = document.getElementById('btn-nov-pers-con-cct');
    if (btnCctCon) {
      btnCctCon.addEventListener('click', () => this.openPersConceptCctModal());
    }

    // Modal Excel: Descarga de plantilla y subida de archivo
    const btnDownloadTemplate = document.getElementById('btn-pers-excel-download-template');
    if (btnDownloadTemplate) {
      btnDownloadTemplate.addEventListener('click', () => this.downloadPersConceptExcelTemplate());
    }
    const fileExcelInput = document.getElementById('pers-concept-excel-file');
    if (fileExcelInput) {
      fileExcelInput.addEventListener('change', (e) => this.handlePersConceptExcelFileSelect(e));
    }
    const btnSubmitExcel = document.getElementById('btn-pers-excel-submit');
    if (btnSubmitExcel) {
      btnSubmitExcel.addEventListener('click', () => this.submitPersConceptExcel());
    }

    // Modal CCT: Cambio en select y submit
    const cctSelect = document.getElementById('pers-cct-select');
    if (cctSelect) {
      cctSelect.addEventListener('change', () => {
        const selectedOpt = cctSelect.options[cctSelect.selectedIndex];
        const count = selectedOpt ? selectedOpt.dataset.count || 0 : 0;
        const countBadge = document.getElementById('pers-cct-count-badge');
        if (countBadge) countBadge.textContent = `${count} colaborador(es) alcanzado(s)`;
      });
    }
    const formCct = document.getElementById('form-assign-pers-concept-cct');
    if (formCct) {
      formCct.addEventListener('submit', (e) => this.submitPersConceptCct(e));
    }

    // Concept select change inside modal
    const modalConSelect = document.getElementById('pers-concept-select');
    if (modalConSelect) {
      modalConSelect.addEventListener('change', async () => {
        const concepts = await this.fetchIndividualConcepts(true);
        const c = concepts.find((x) => x.id === modalConSelect.value);
        if (c) {
          this.updatePersistentConceptModalHint(c);
        } else {
          document.getElementById('pers-concept-hint')?.classList.add('d-none');
          renderDynamicNoveltyControl('pers-concept-dynamic-container', null, {});
        }
      });
    }

    // Guardar asignación persistente
    const formPers = document.getElementById('form-assign-persistent-concept');
    if (formPers) {
      formPers.addEventListener('submit', async (e) => {
        e.preventDefault();
        const alertBox = document.getElementById('pers-concept-alert');
        if (alertBox) alertBox.classList.add('d-none');

        const empId = document.getElementById('pers-concept-employee-static').dataset.empId || document.getElementById('pers-concept-employee-select').value;
        const conId = document.getElementById('pers-concept-static').dataset.conceptId || document.getElementById('pers-concept-select').value;
        const validFrom = document.getElementById('pers-concept-valid-from').value || null;
        const validTo = document.getElementById('pers-concept-valid-to').value || null;
        const notes = document.getElementById('pers-concept-notes').value.trim() || null;
        const isActive = document.getElementById('pers-concept-is-active').checked;

        if (!empId || !conId) {
          if (alertBox) {
            alertBox.textContent = 'Debe seleccionar un colaborador y un concepto.';
            alertBox.classList.remove('d-none');
          }
          return;
        }

        const valResult = getDynamicNoveltyControlValue('pers-concept-dynamic-container');
        if (valResult.error) {
          if (alertBox) {
            alertBox.textContent = valResult.error;
            alertBox.classList.remove('d-none');
          }
          return;
        }

        const saveBtn = document.getElementById('btn-save-persistent-concept');
        if (saveBtn) saveBtn.disabled = true;

        try {
          await apiRequest(`/employees/${empId}/concepts`, {
            method: 'POST',
            body: JSON.stringify({
              conceptId: conId,
              units: valResult.inputType === 'AMOUNT' ? null : valResult.units,
              fixedAmount: valResult.inputType === 'AMOUNT' ? valResult.fixedAmount : null,
              validFrom,
              validTo,
              notes,
              isActive,
            }),
          });

          showToast('Concepto persistente asignado con éxito');
          getBootstrapModal(document.getElementById('modal-assign-persistent-concept'))?.hide();

          // Refrescar según pantalla activa
          if (document.getElementById('pane-nov-pers-emp')?.classList.contains('active')) {
            await this.onNovPersEmpSelected(empId);
          } else if (document.getElementById('pane-nov-pers-con')?.classList.contains('active')) {
            await this.onNovPersConSelected(conId);
          }
        } catch (err) {
          if (alertBox) {
            alertBox.textContent = err.message || 'Error al guardar asignación';
            alertBox.classList.remove('d-none');
          }
        } finally {
          if (saveBtn) saveBtn.disabled = false;
        }
      });
    }
  }

  setupNoveltyNoPersistentHandlers() {
    // 1. Conceptos por Empleado
    const perSelectEmp = document.getElementById('nov-nopers-emp-period-select');
    const empSelect = document.getElementById('nov-nopers-emp-select');
    if (perSelectEmp) {
      perSelectEmp.addEventListener('change', () => {
        this.activePayrollPeriodId = perSelectEmp.value;
        this.refreshNovNoPersEmpTable(perSelectEmp.value, empSelect?.value);
      });
    }
    if (empSelect) {
      empSelect.addEventListener('change', () => this.refreshNovNoPersEmpTable(perSelectEmp?.value, empSelect.value));
    }
    const btnAddEmp = document.getElementById('btn-nov-nopers-emp-add');
    if (btnAddEmp) {
      btnAddEmp.addEventListener('click', () => {
        this.openPeriodNoveltyModal({
          employeeId: empSelect?.value,
          periodId: perSelectEmp?.value || this.activePayrollPeriodId,
        });
      });
    }

    // 2. Empleados por Concepto
    const perSelectCon = document.getElementById('nov-nopers-con-period-select');
    const conSelect = document.getElementById('nov-nopers-con-select');
    if (perSelectCon) {
      perSelectCon.addEventListener('change', async () => {
        this.activePayrollPeriodId = perSelectCon.value;
        await this.loadNovNoPersCon();
      });
    }
    if (conSelect) {
      conSelect.addEventListener('change', () => this.refreshNovNoPersConTable(perSelectCon?.value, conSelect.value));
    }
    const btnAddCon = document.getElementById('btn-nov-nopers-con-add');
    if (btnAddCon) {
      btnAddCon.addEventListener('click', () => {
        this.openPeriodNoveltyModal({
          conceptId: conSelect?.value,
          periodId: perSelectCon?.value || this.activePayrollPeriodId,
        });
      });
    }

    // Concept select change inside modal: al elegir concepto pasa el foco directo al valor
    const modalEmpSelect = document.getElementById('period-novelty-employee-select');
    if (modalEmpSelect) {
      modalEmpSelect.addEventListener('change', () => {
        const hasConStatic = !document.getElementById('period-novelty-concept-static')?.classList.contains('d-none');
        const hasConVal = Boolean(document.getElementById('period-novelty-concept-select')?.value);
        if (modalEmpSelect.value && (hasConStatic || hasConVal)) {
          this.focusPeriodNoveltyField({ preferValue: true });
        }
      });
    }

    const modalConSelect = document.getElementById('period-novelty-concept-select');
    if (modalConSelect) {
      modalConSelect.addEventListener('change', async () => {
        const periodId = document.getElementById('period-novelty-period-id')?.value;
        const periodObj = (this.payrollPeriods || []).find((p) => p.id === periodId);
        const concepts = await this.fetchIndividualConcepts(false, periodObj?.periodType);
        const c = concepts.find((x) => x.id === modalConSelect.value);
        if (c) {
          this.updatePeriodNoveltyModalHint(c);
          this.focusPeriodNoveltyField({ preferValue: true });
        } else {
          document.getElementById('period-novelty-concept-hint')?.classList.add('d-none');
          renderDynamicNoveltyControl('period-novelty-dynamic-container', null, {});
        }
      });
    }

    const modalNoveltyEl = document.getElementById('modal-period-novelty-form');
    if (modalNoveltyEl) {
      modalNoveltyEl.addEventListener('shown.bs.modal', () => {
        this.focusPeriodNoveltyField();
      });
    }

    // Formulario de novedad submit
    const formNovelty = document.getElementById('form-period-novelty');
    if (formNovelty) {
      formNovelty.addEventListener('submit', async (e) => {
        e.preventDefault();
        const alertBox = document.getElementById('period-novelty-alert');
        if (alertBox) alertBox.classList.add('d-none');

        const periodId = document.getElementById('period-novelty-period-id').value;
        const empStaticEl = document.getElementById('period-novelty-employee-static');
        const conStaticEl = document.getElementById('period-novelty-concept-static');
        const empId = !empStaticEl?.classList.contains('d-none') && empStaticEl?.dataset.empId
          ? empStaticEl.dataset.empId
          : document.getElementById('period-novelty-employee-select').value;
        const conId = !conStaticEl?.classList.contains('d-none') && conStaticEl?.dataset.conceptId
          ? conStaticEl.dataset.conceptId
          : document.getElementById('period-novelty-concept-select').value;
        const notes = document.getElementById('period-novelty-notes').value.trim() || null;

        if (!periodId || !empId || !conId) {
          if (alertBox) {
            alertBox.textContent = 'Debe indicar período, colaborador y concepto.';
            alertBox.classList.remove('d-none');
          }
          return;
        }

        const valResult = getDynamicNoveltyControlValue('period-novelty-dynamic-container');
        if (valResult.error) {
          if (alertBox) {
            alertBox.textContent = valResult.error;
            alertBox.classList.remove('d-none');
          }
          return;
        }

        const saveBtn = document.getElementById('btn-save-period-novelty');
        if (saveBtn) saveBtn.disabled = true;

        try {
          await apiRequest(`/payroll/periods/${periodId}/novelties`, {
            method: 'POST',
            body: JSON.stringify({
              employeeId: empId,
              conceptId: conId,
              units: valResult.inputType === 'AMOUNT' ? 1 : valResult.units,
              amount: valResult.inputType === 'AMOUNT' ? valResult.amount : null,
              notes,
            }),
          });

          showToast('Novedad registrada exitosamente');
          getBootstrapModal(document.getElementById('modal-period-novelty-form'))?.hide();

          if (document.getElementById('pane-nov-nopers-emp')?.classList.contains('active')) {
            await this.refreshNovNoPersEmpTable(periodId, empId);
          } else if (document.getElementById('pane-nov-nopers-con')?.classList.contains('active')) {
            await this.refreshNovNoPersConTable(periodId, conId);
          }
        } catch (err) {
          if (alertBox) {
            alertBox.textContent = err.message || 'Error al guardar novedad';
            alertBox.classList.remove('d-none');
          }
        } finally {
          if (saveBtn) saveBtn.disabled = false;
        }
      });
    }
  }

  setupBatchSheetHandlers() {
    const btnOpen = document.getElementById('btn-nov-nopers-con-batch-sheet');
    if (btnOpen) {
      btnOpen.addEventListener('click', () => this.openBatchSheetModal());
    }

    const btnCarryover = document.getElementById('btn-batch-sheet-carryover');
    if (btnCarryover) {
      btnCarryover.addEventListener('click', () => {
        if (!this.batchSheetPeriod || !this.batchSheetConcept) return;
        this.openCarryoverModal({
          targetMode: 'SINGLE',
          periodId: this.batchSheetPeriod.id,
          conceptIds: [this.batchSheetConcept.id],
        });
      });
    }

    const btnUndo = document.getElementById('btn-batch-sheet-undo');
    if (btnUndo) {
      btnUndo.addEventListener('click', () => this.undoBatchSheetAction());
    }

    const btnClear = document.getElementById('btn-batch-sheet-clear-zeros');
    if (btnClear) {
      btnClear.addEventListener('click', () => {
        document.querySelectorAll('.batch-sheet-val').forEach((inp) => {
          const val = inp.value.trim();
          if (val === '0' || val === '0.00' || val === '0,00') {
            inp.value = '';
            this.updateBatchSheetRowState(inp.closest('tr'));
          }
        });
        this.updateBatchSheetStats();
      });
    }

    const filterInput = document.getElementById('batch-sheet-filter-input');
    if (filterInput) {
      filterInput.addEventListener('input', () => this.applyBatchSheetRowFilters());
    }

    const onlyCarriedChk = document.getElementById('batch-sheet-only-carried');
    if (onlyCarriedChk) {
      onlyCarriedChk.addEventListener('change', () => this.applyBatchSheetRowFilters());
    }

    const btnSave = document.getElementById('btn-save-batch-sheet');
    if (btnSave) {
      btnSave.addEventListener('click', () => this.saveBatchSheet());
    }
  }

  setupSimulatePayslipHandlers() {
    this.setupSimulatorAndDebugger?.();
  }

  setupSettlementHandlers() {
    // Modalidad 1: Individual
    const singleSelect = document.getElementById('settlement-single-emp-select');
    if (singleSelect) {
      singleSelect.addEventListener('change', () => this.onSettlementSingleSelected(singleSelect.value));
    }
    const btnCalcSingle = document.getElementById('btn-settlement-calc-single');
    if (btnCalcSingle) {
      btnCalcSingle.addEventListener('click', () => this.calculateSingleEmployee());
    }

    // Modalidad 2: Lote Checkboxes & Filtros
    const deptFilter = document.getElementById('settlement-batch-dept-filter');
    const statusFilter = document.getElementById('settlement-batch-status-filter');
    const searchInput = document.getElementById('settlement-batch-search');
    if (deptFilter) deptFilter.addEventListener('change', () => this.filterSettlementBatchTable());
    if (statusFilter) statusFilter.addEventListener('change', () => this.filterSettlementBatchTable());
    if (searchInput) searchInput.addEventListener('input', () => this.filterSettlementBatchTable());

    const masterCheck = document.getElementById('settlement-batch-master-check');
    if (masterCheck) {
      masterCheck.addEventListener('change', () => {
        const visibleChecks = document.querySelectorAll('#settlement-batch-table-body tr:not([style*="display: none"]) .settlement-batch-check');
        visibleChecks.forEach((cb) => (cb.checked = masterCheck.checked));
        this.updateSettlementBatchSelectedCount();
      });
    }

    const btnSelectAll = document.getElementById('btn-settlement-batch-select-all');
    if (btnSelectAll) {
      btnSelectAll.addEventListener('click', () => {
        document.querySelectorAll('#settlement-batch-table-body tr:not([style*="display: none"]) .settlement-batch-check').forEach((cb) => (cb.checked = true));
        this.updateSettlementBatchSelectedCount();
      });
    }

    const btnDeselectAll = document.getElementById('btn-settlement-batch-deselect-all');
    if (btnDeselectAll) {
      btnDeselectAll.addEventListener('click', () => {
        document.querySelectorAll('.settlement-batch-check').forEach((cb) => (cb.checked = false));
        if (masterCheck) masterCheck.checked = false;
        this.updateSettlementBatchSelectedCount();
      });
    }

    const btnCalcBatch = document.getElementById('btn-settlement-calc-batch');
    if (btnCalcBatch) {
      btnCalcBatch.addEventListener('click', () => this.calculateBatchEmployees());
    }

    // Modalidad 3: General
    const btnCalcAll = document.getElementById('btn-settlement-calc-all');
    if (btnCalcAll) {
      btnCalcAll.addEventListener('click', () => this.calculateAllEmployees());
    }

    // Botón para ver nómina de omitidos
    const btnViewOmitted = document.getElementById('btn-view-omitted-employees');
    if (btnViewOmitted) {
      btnViewOmitted.addEventListener('click', () => this.showOmittedEmployeesModal());
    }
  }

  showOmittedAlert(omittedCount, processedCount, omittedEmployees = []) {
    this.lastOmittedEmployees = omittedEmployees || [];
    const alertEl = document.getElementById('settlement-omitted-alert');
    const textEl = document.getElementById('settlement-omitted-alert-text');
    const badgeEl = document.getElementById('settlement-omitted-badge-count');
    if (!alertEl || !textEl || !badgeEl) return;

    if (omittedCount > 0) {
      badgeEl.textContent = String(omittedCount);
      textEl.innerHTML = `Se generaron los recibos de <strong>${processedCount}</strong> colaboradores. Se omitieron <strong>${omittedCount}</strong> colaboradores que no registraron conceptos a liquidar en este período.`;
      alertEl.classList.remove('d-none');
    } else {
      alertEl.classList.add('d-none');
    }
  }

  showOmittedEmployeesModal() {
    const tbody = document.getElementById('omitted-employees-table-body');
    if (!tbody) return;

    if (!this.lastOmittedEmployees || this.lastOmittedEmployees.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" class="text-center py-3 text-muted">No se registran colaboradores omitidos.</td></tr>';
    } else {
      tbody.innerHTML = this.lastOmittedEmployees.map((o) => `
        <tr>
          <td><strong class="font-monospace text-primary">${escapeHtml(o.fileNumber || '-')}</strong></td>
          <td><span class="fw-bold text-dark">${escapeHtml(o.fullName || o.name || '-')}</span></td>
          <td><span class="badge bg-secondary-lt text-secondary">${escapeHtml(o.department || '-')}</span></td>
          <td class="text-end text-muted small">${escapeHtml(o.reason || 'Sin conceptos liquidados')}</td>
        </tr>
      `).join('');
    }

    getBootstrapModal(document.getElementById('modal-omitted-employees'))?.show();
  }

  // --- Recibos de Sueldo ---


  async loadPayrollConcepts() {
    const spinner = document.getElementById('concepts-spinner');
    if (spinner) spinner.classList.remove('d-none');

    const searchInput = document.getElementById('concepts-search-input');
    const typeFilter = document.getElementById('concepts-type-filter');
    const periodTypeFilter = document.getElementById('concepts-period-type-filter');
    const persistentFilter = document.getElementById('concepts-persistent-filter');
    const incomeTaxFilter = document.getElementById('concepts-income-tax-filter');

    const query = new URLSearchParams({
      page: String(this.payrollConceptsPage),
      limit: String(this.payrollConceptsPageSize),
    });
    if (searchInput?.value?.trim()) query.append('search', searchInput.value.trim());
    if (typeFilter?.value && typeFilter.value !== 'ALL') query.append('type', typeFilter.value);
    if (periodTypeFilter?.value && periodTypeFilter.value !== 'ALL') query.append('periodType', periodTypeFilter.value);
    if (persistentFilter?.value && persistentFilter.value !== 'ALL') query.append('isPersistent', persistentFilter.value);
    if (incomeTaxFilter?.value && incomeTaxFilter.value !== 'ALL') query.append('incomeTaxTreatment', incomeTaxFilter.value);

    try {
      const [res] = await Promise.all([
        apiRequest(`/payroll/concepts?${query.toString()}`),
        this.fetchAllPayrollConcepts(),
      ]);
      this.payrollConcepts = res.data || [];
      const badge = document.getElementById('payroll-badge-concepts-count');
      if (badge) badge.textContent = res.meta?.total || this.payrollConcepts.length;

      this.renderPayrollConceptsTable(this.payrollConcepts);
      this.renderPayrollConceptsPagination(res.meta || { total: this.payrollConcepts.length, page: 1, totalPages: 1 });
    } catch (err) {
      showToast(err.message || 'Error al cargar conceptos', 'danger');
    } finally {
      if (spinner) spinner.classList.add('d-none');
    }
  }

  // ==========================================================================
  // INFORME RESUMEN DE LIQUIDACIÓN / PERÍODO (TOTALES POR CONCEPTO Y CONTROL CONTABLE)
  // ==========================================================================

  async openPeriodSummaryModal(periodId) {
    const modalEl = document.getElementById('modal-payroll-period-summary');
    const tableBody = document.getElementById('period-summary-table-body');
    if (!modalEl) return;

    if (tableBody) {
      tableBody.innerHTML = '<tr><td colspan="7" class="text-center py-4 text-muted"><span class="spinner-border spinner-border-sm me-2"></span>Cargando resumen de liquidación...</td></tr>';
    }

    const modal = window.bootstrap?.Modal ? window.bootstrap.Modal.getOrCreateInstance(modalEl) : null;
    if (modal) modal.show();

    try {
      const res = await apiRequest(`/payroll/periods/${periodId}/summary`);
      const summaryData = res.data || res;
      this.renderPeriodSummaryModalData(summaryData);
    } catch (err) {
      console.error('Error al cargar resumen de liquidación:', err);
      showToast(err.message || 'Error al obtener el resumen de liquidación', 'danger');
      if (tableBody) {
        tableBody.innerHTML = `<tr><td colspan="7" class="text-center py-4 text-danger">Error: ${escapeHtml(err.message || 'No se pudo cargar el resumen')}</td></tr>`;
      }
    }
  }

  async openFiscalPeriodSummaryModal(fiscalPeriodIdOrKey) {
    const modalEl = document.getElementById('modal-payroll-period-summary');
    const tableBody = document.getElementById('period-summary-table-body');
    if (!modalEl) return;

    if (tableBody) {
      tableBody.innerHTML = '<tr><td colspan="7" class="text-center py-4 text-muted"><span class="spinner-border spinner-border-sm me-2"></span>Cargando informe resumen de período...</td></tr>';
    }

    const modal = window.bootstrap?.Modal ? window.bootstrap.Modal.getOrCreateInstance(modalEl) : null;
    if (modal) modal.show();

    try {
      const res = await apiRequest(`/payroll/fiscal-periods/${encodeURIComponent(fiscalPeriodIdOrKey)}/summary`);
      const summaryData = res.data || res;
      this.renderPeriodSummaryModalData(summaryData);
    } catch (err) {
      console.error('Error al cargar informe resumen de período:', err);
      showToast(err.message || 'Error al obtener el informe resumen de período', 'danger');
      if (tableBody) {
        tableBody.innerHTML = `<tr><td colspan="7" class="text-center py-4 text-danger">Error: ${escapeHtml(err.message || 'No se pudo cargar el informe')}</td></tr>`;
      }
    }
  }

  renderPeriodSummaryModalData(summaryData) {
    this.activePeriodSummaryData = summaryData;

    const { period, totals, concepts } = summaryData;
    const isFiscalSummary = Boolean(summaryData.isFiscalPeriodSummary);
    const settlements = Array.isArray(summaryData.settlements) ? summaryData.settlements : [];
    const totalEmployerContrib = Number(totals.totalEmployerContrib ?? totals.totalEmployerContributions ?? 0);
    const totalLaborCost = Number(totals.totalLaborCost ?? (Number(totals.totalGross || 0) + totalEmployerContrib));

    const monthNames = [
      'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
      'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
    ];
    const monthStr = String(period.month || '').padStart(2, '0');
    const monthName = monthNames[Number(period.month) - 1] || `Mes ${period.month}`;

    const typeLabels = {
      MONTHLY: 'Mensual Normal',
      QUINCE_1: '1ra Quincena',
      QUINCE_2: '2da Quincena',
      FIRST_FORTNIGHT: '1ra Quincena',
      SECOND_FORTNIGHT: '2da Quincena',
      SAC: 'S.A.C. (Aguinaldo)',
      SAC_1: '1er SAC (Aguinaldo)',
      SAC_2: '2do SAC (Aguinaldo)',
      VACATIONS: 'Vacaciones Adelantadas',
      FINAL: 'Liquidación Final',
      SPECIAL: 'Liquidación Especial / Ajuste',
    };

    // Actualizar cabecera
    const titleEl = document.getElementById('modal-period-summary-title');
    if (titleEl) {
      titleEl.textContent = isFiscalSummary
        ? `Informe Resumen de Período: ${monthName} ${period.year}`
        : `Resumen: ${period.settlementName || 'Liquidación'}`;
    }

    const subtitleEl = document.getElementById('modal-period-summary-subtitle');
    if (subtitleEl) {
      if (isFiscalSummary) {
        const settlementsCount = totals.settlementsCount ?? settlements.length;
        const settlementNames = settlements
          .map((s) => `#${s.settlementNumber || 1} ${s.settlementName || (this.getSettlementTypeLabel ? this.getSettlementTypeLabel(s.periodType) : (typeLabels[s.periodType] || s.periodType))}`)
          .join(' • ');
        subtitleEl.textContent = `Período ${monthStr}/${period.year} • Consolidado de ${settlementsCount} liquidación(es)${settlementNames ? ` (${settlementNames})` : ''}`;
      } else {
        const pType = this.getSettlementTypeLabel ? this.getSettlementTypeLabel(period.periodType) : (typeLabels[period.periodType] || period.periodType);
        const pDate = period.liquidationDate
          ? ` • F. Liq: ${new Date(String(period.liquidationDate).slice(0, 10) + 'T12:00:00').toLocaleDateString('es-AR')}`
          : '';
        subtitleEl.textContent = `Período ${monthStr}/${period.year} • Liq. #${period.settlementNumber || 1} • Tipo: ${pType}${pDate}`;
      }
    }

    // Tarjetas de totales
    const remEl = document.getElementById('summary-total-remunerative');
    if (remEl) remEl.textContent = `$ ${formatNumber(totals.totalRemunerative)}`;

    const nremEl = document.getElementById('summary-total-non-remunerative');
    if (nremEl) nremEl.textContent = `$ ${formatNumber(totals.totalNonRemunerative)}`;

    const dedEl = document.getElementById('summary-total-deductions');
    if (dedEl) dedEl.textContent = `$ ${formatNumber(totals.totalDeductions)}`;

    const netEl = document.getElementById('summary-total-net');
    if (netEl) netEl.textContent = `$ ${formatNumber(totals.totalNet)}`;

    const contribEl = document.getElementById('summary-total-employer-contrib');
    if (contribEl) contribEl.textContent = `$ ${formatNumber(totalEmployerContrib)}`;

    // Filas de la tabla
    const tableBody = document.getElementById('period-summary-table-body');
    if (tableBody) {
      if (!concepts || concepts.length === 0) {
        tableBody.innerHTML = isFiscalSummary
          ? '<tr><td colspan="7" class="text-center py-4 text-muted">No se registran conceptos liquidados en las liquidaciones de este período.</td></tr>'
          : '<tr><td colspan="7" class="text-center py-4 text-muted">No se registran conceptos liquidados en esta liquidación.</td></tr>';
      } else {
        tableBody.innerHTML = concepts
          .map((c) => {
            let badgeClass = 'bg-secondary-lt';
            let typeLabel = 'Desconocido';
            if (c.type === 'REMUNERATIVE') {
              badgeClass = 'bg-primary-lt text-primary';
              typeLabel = 'REM';
            } else if (c.type === 'NON_REMUNERATIVE') {
              badgeClass = 'bg-teal-lt text-teal';
              typeLabel = 'NO REM';
            } else if (c.type === 'DEDUCTION' || c.type === 'DISCOUNT') {
              badgeClass = 'bg-danger-lt text-danger';
              typeLabel = 'DED';
            } else if (c.type === 'EMPLOYER_CONTRIB') {
              badgeClass = 'bg-indigo-lt text-indigo';
              typeLabel = 'PAT';
            }

            const code = c.conceptCode || c.code || '';
            const name = c.conceptName || c.name || '';
            const remVal = Number(c.remunerativeTotal ?? c.remunerativeAmount ?? 0);
            const nremVal = Number(c.nonRemunerativeTotal ?? c.nonRemunerativeAmount ?? 0);
            const dedVal = Number(c.deductionsTotal ?? c.deductionAmount ?? 0);
            const contribVal = Number(c.employerContribTotal ?? c.employerContribAmount ?? 0);

            const remStr = remVal > 0 ? `$ ${formatNumber(remVal)}` : '-';
            const nremStr = nremVal > 0 ? `$ ${formatNumber(nremVal)}` : '-';
            const dedStr = dedVal > 0 ? `$ ${formatNumber(dedVal)}` : '-';
            const contribStr = contribVal > 0 ? `$ ${formatNumber(contribVal)}` : '-';

            return `
              <tr>
                <td>
                  <span class="badge ${badgeClass} font-monospace me-1">${typeLabel}</span>
                  <span class="font-monospace fw-bold">${escapeHtml(code)}</span>
                </td>
                <td>
                  <div class="text-truncate fw-medium" title="${escapeHtml(name)}">${escapeHtml(name)}</div>
                </td>
                <td class="text-center font-monospace">
                  <span class="badge bg-light text-dark fw-bold">${c.casesCount || 0}</span>
                </td>
                <td class="text-end font-monospace text-nowrap">${remStr}</td>
                <td class="text-end font-monospace text-nowrap">${nremStr}</td>
                <td class="text-end font-monospace text-danger text-nowrap">${dedStr}</td>
                <td class="text-end font-monospace text-indigo text-nowrap">${contribStr}</td>
              </tr>
            `;
          })
          .join('');
      }
    }

    // Totales en pie de tabla
    const footCases = document.getElementById('summary-foot-cases');
    if (footCases) footCases.textContent = `${totals.totalEmployeesCount ?? period.totalEmployees ?? '-'}`;

    const footRem = document.getElementById('summary-foot-rem');
    if (footRem) footRem.textContent = `$ ${formatNumber(totals.totalRemunerative)}`;

    const footNrem = document.getElementById('summary-foot-nrem');
    if (footNrem) footNrem.textContent = `$ ${formatNumber(totals.totalNonRemunerative)}`;

    const footDed = document.getElementById('summary-foot-ded');
    if (footDed) footDed.textContent = `$ ${formatNumber(totals.totalDeductions)}`;

    const footContrib = document.getElementById('summary-foot-contrib');
    if (footContrib) footContrib.textContent = `$ ${formatNumber(totalEmployerContrib)}`;

    const footInfo = document.getElementById('modal-period-summary-footinfo');
    if (footInfo) {
      const settlementsPrefix = isFiscalSummary
        ? `<i class="ti ti-layers-intersect text-info me-1"></i> Liquidaciones consolidadas: <strong>${totals.settlementsCount ?? settlements.length}</strong> (${totals.totalSlips ?? 0} recibos) • `
        : '<i class="ti ti-check text-success me-1"></i> ';
      footInfo.innerHTML = `${settlementsPrefix}Total Bruto: <strong>$ ${formatNumber(totals.totalGross)}</strong> • Neto a Pagar: <strong>$ ${formatNumber(totals.totalNet)}</strong> • Contribuciones Patronales: <strong class="text-indigo">$ ${formatNumber(totalEmployerContrib)}</strong> • Costo Laboral Total: <strong>$ ${formatNumber(totalLaborCost)}</strong>`;
    }
  }

  async exportPeriodSummaryExcel() {
    if (!this.activePeriodSummaryData || !this.activePeriodSummaryData.period) {
      showToast('No hay datos cargados de resumen para exportar', 'warning');
      return;
    }

    try {
      await ensureXlsx();
    } catch (err) {
      showToast(err.message || 'La biblioteca Excel (SheetJS) no se encuentra disponible', 'danger');
      return;
    }

    const { period, totals, concepts } = this.activePeriodSummaryData;
    const isFiscalSummary = Boolean(this.activePeriodSummaryData.isFiscalPeriodSummary);
    const settlements = Array.isArray(this.activePeriodSummaryData.settlements)
      ? this.activePeriodSummaryData.settlements
      : [];
    const company = this.activeCompany || {};
    const totalEmployerContrib = Number(totals.totalEmployerContrib ?? totals.totalEmployerContributions ?? 0);
    const totalLaborCost = Number(totals.totalLaborCost ?? ((Number(totals.totalGross || 0)) + totalEmployerContrib));
    const monthStr = String(period.month || '').padStart(2, '0');
    const settlementNames = settlements
      .map((s) => `#${s.settlementNumber || 1} ${s.settlementName || s.periodType}`)
      .join(', ');

    const rows = [
      [isFiscalSummary
        ? 'INFORME RESUMEN DE PERÍODO — TOTALES CONSOLIDADOS POR CONCEPTO'
        : 'RESUMEN DE LIQUIDACIÓN DE HABERES — TOTALES POR CONCEPTO'],
      ['Empresa:', company.legalName || 'Empresa', 'CUIT:', company.cuit || ''],
      isFiscalSummary
        ? ['Período:', `${monthStr}/${period.year}`, 'Liquidaciones Consolidadas:', `${settlements.length} (${settlementNames || 'Todas'})`, 'Recibos:', totals.totalSlips || 0]
        : ['Liquidación:', period.settlementName || 'Liquidación', 'Período:', `${monthStr}/${period.year}`, 'Liq. N°:', period.settlementNumber || 1],
      ['Fecha de Emisión:', `${new Date().toLocaleDateString('es-AR')} ${new Date().toLocaleTimeString('es-AR')}`],
      [],
      ['Código', 'Naturaleza', 'Concepto / Denominación', 'Cant. Casos', 'Remunerativo ($)', 'No Remunerativo ($)', 'Deducciones ($)', 'Contribuciones Patronales ($)'],
    ];

    concepts.forEach((c) => {
      let natLabel = 'Deducción';
      if (c.type === 'REMUNERATIVE') natLabel = 'Remunerativo';
      else if (c.type === 'NON_REMUNERATIVE') natLabel = 'No Remunerativo';
      else if (c.type === 'EMPLOYER_CONTRIB') natLabel = 'Contribución Patronal';

      const code = c.conceptCode || c.code || '';
      const name = c.conceptName || c.name || '';
      const remVal = Number(c.remunerativeTotal ?? c.remunerativeAmount ?? 0);
      const nremVal = Number(c.nonRemunerativeTotal ?? c.nonRemunerativeAmount ?? 0);
      const dedVal = Number(c.deductionsTotal ?? c.deductionAmount ?? 0);
      const contribVal = Number(c.employerContribTotal ?? c.employerContribAmount ?? 0);

      rows.push([
        code,
        natLabel,
        name,
        c.casesCount || 0,
        remVal,
        nremVal,
        dedVal,
        contribVal,
      ]);
    });

    rows.push([]);
    rows.push([
      'TOTALES CONSOLIDADOS',
      '',
      '',
      totals.totalEmployeesCount ?? period.totalEmployees ?? 0,
      Number(totals.totalRemunerative || 0),
      Number(totals.totalNonRemunerative || 0),
      Number(totals.totalDeductions || 0),
      totalEmployerContrib,
    ]);
    rows.push([
      'NETO TOTAL A PAGAR',
      '',
      '',
      '',
      '',
      '',
      Number(totals.totalNet || 0),
      '',
    ]);
    rows.push([
      'COSTO LABORAL TOTAL (BRUTO + CONTRIBUCIONES)',
      '',
      '',
      '',
      '',
      '',
      '',
      totalLaborCost,
    ]);

    const ws = window.XLSX.utils.aoa_to_sheet(rows);

    // Ajustar anchos de columnas
    ws['!cols'] = [
      { wch: 12 }, // Código
      { wch: 22 }, // Naturaleza
      { wch: 40 }, // Concepto
      { wch: 14 }, // Casos
      { wch: 20 }, // Remunerativo
      { wch: 20 }, // No Remunerativo
      { wch: 20 }, // Deducciones
      { wch: 26 }, // Contribuciones Patronales
    ];

    const wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, ws, isFiscalSummary ? 'Resumen Período' : 'Resumen Liquidación');

    const cleanName = (period.settlementName || 'Liquidacion').replace(/[^a-zA-Z0-9_-]/g, '_');
    const fileName = isFiscalSummary
      ? `Resumen_Periodo_${period.year}_${monthStr}.xlsx`
      : `Resumen_${cleanName}_${period.year}_${monthStr}.xlsx`;
    window.XLSX.writeFile(wb, fileName);
    showToast(`Planilla Excel descargada: ${fileName}`, 'success');
  }

  printPeriodSummaryPdf() {
    if (!this.activePeriodSummaryData || !this.activePeriodSummaryData.period) {
      showToast('No hay datos cargados de resumen para imprimir', 'warning');
      return;
    }

    const { period, totals, concepts } = this.activePeriodSummaryData;
    const isFiscalSummary = Boolean(this.activePeriodSummaryData.isFiscalPeriodSummary);
    const settlements = Array.isArray(this.activePeriodSummaryData.settlements)
      ? this.activePeriodSummaryData.settlements
      : [];
    const company = this.activeCompany || {};
    const totalEmployerContrib = Number(totals.totalEmployerContrib ?? totals.totalEmployerContributions ?? 0);

    const monthNames = [
      'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
      'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
    ];
    const monthStr = String(period.month || '').padStart(2, '0');
    const monthName = monthNames[Number(period.month) - 1] || `Mes ${period.month}`;

    const typeLabels = {
      MONTHLY: 'Mensual Normal',
      QUINCE_1: '1ra Quincena',
      QUINCE_2: '2da Quincena',
      FIRST_FORTNIGHT: '1ra Quincena',
      SECOND_FORTNIGHT: '2da Quincena',
      SAC: 'S.A.C. (Aguinaldo)',
      SAC_1: '1er SAC (Aguinaldo)',
      SAC_2: '2do SAC (Aguinaldo)',
      VACATIONS: 'Vacaciones Adelantadas',
      FINAL: 'Liquidación Final',
      SPECIAL: 'Liquidación Especial / Ajuste',
    };
    const pTypeStr = this.getSettlementTypeLabel ? this.getSettlementTypeLabel(period.periodType) : (typeLabels[period.periodType] || period.periodType);
    const liqDateStr = period.liquidationDate
      ? new Date(String(period.liquidationDate).slice(0, 10) + 'T12:00:00').toLocaleDateString('es-AR')
      : '-';

    const settlementsNamesStr = settlements
      .map((s) => `#${s.settlementNumber || 1} ${s.settlementName || (this.getSettlementTypeLabel ? this.getSettlementTypeLabel(s.periodType) : (typeLabels[s.periodType] || s.periodType))}`)
      .join(', ');

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      showToast('El navegador bloqueó la ventana emergente. Por favor habilite las ventanas emergentes.', 'danger');
      return;
    }

    const rowsHtml = concepts && concepts.length > 0
      ? concepts.map((c) => {
          let natBadge = '<span style="color: #666;">DED</span>';
          if (c.type === 'REMUNERATIVE') natBadge = '<strong style="color: #0054a6;">REM</strong>';
          else if (c.type === 'NON_REMUNERATIVE') natBadge = '<strong style="color: #0ca678;">NO REM</strong>';
          else if (c.type === 'EMPLOYER_CONTRIB') natBadge = '<strong style="color: #4263eb;">PAT</strong>';

          const code = c.conceptCode || c.code || '';
          const name = c.conceptName || c.name || '';
          const remVal = Number(c.remunerativeTotal ?? c.remunerativeAmount ?? 0);
          const nremVal = Number(c.nonRemunerativeTotal ?? c.nonRemunerativeAmount ?? 0);
          const dedVal = Number(c.deductionsTotal ?? c.deductionAmount ?? 0);
          const contribVal = Number(c.employerContribTotal ?? c.employerContribAmount ?? 0);

          const rem = remVal > 0 ? `$ ${formatNumber(remVal)}` : '-';
          const nrem = nremVal > 0 ? `$ ${formatNumber(nremVal)}` : '-';
          const ded = dedVal > 0 ? `$ ${formatNumber(dedVal)}` : '-';
          const contrib = contribVal > 0 ? `$ ${formatNumber(contribVal)}` : '-';

          return `
            <tr>
              <td style="font-family: monospace; font-weight: bold;">${escapeHtml(code)}</td>
              <td style="text-align: center; font-size: 7.5pt;">${natBadge}</td>
              <td>${escapeHtml(name)}</td>
              <td style="text-align: center; font-family: monospace;">${c.casesCount || 0}</td>
              <td style="text-align: right; font-family: monospace; white-space: nowrap;">${rem}</td>
              <td style="text-align: right; font-family: monospace; white-space: nowrap;">${nrem}</td>
              <td style="text-align: right; font-family: monospace; color: #dc3545; white-space: nowrap;">${ded}</td>
              <td style="text-align: right; font-family: monospace; color: #4263eb; white-space: nowrap;">${contrib}</td>
            </tr>
          `;
        }).join('')
      : '<tr><td colspan="8" style="text-align: center; padding: 20px; color: #666;">No hay conceptos registrados.</td></tr>';

    const docTitle = isFiscalSummary
      ? `Informe Resumen de Período — ${monthName} ${period.year}`
      : `Resumen de Liquidación — ${period.settlementName || 'Liquidación'}`;

    const headerTitle = isFiscalSummary
      ? 'Informe Resumen de Período'
      : 'Resumen de Liquidación de Haberes';

    const rightMetaHtml = isFiscalSummary
      ? `
        <strong>Período Fiscal:</strong> ${escapeHtml(monthName)} ${period.year} (${monthStr}/${period.year})<br>
        <strong>Liquidaciones (${totals.settlementsCount ?? settlements.length}):</strong> ${escapeHtml(settlementsNamesStr || 'Consolidado mensual')}<br>
        <strong>Recibos Emitidos:</strong> ${totals.totalSlips ?? 0} • Colaboradores únicos: ${totals.totalEmployeesCount ?? '-'}
      `
      : `
        <strong>Liquidación:</strong> ${escapeHtml(period.settlementName || 'Liquidación')} (#${period.settlementNumber || 1})<br>
        <strong>Período:</strong> ${monthStr}/${period.year} • Tipo: ${escapeHtml(pTypeStr)}<br>
        <strong>Fecha de Pago / Liq.:</strong> ${liqDateStr} • Colaboradores: ${totals.totalEmployeesCount || period.totalEmployees || '-'}
      `;

    const printHtml = `
      <!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="utf-8">
        <title>${escapeHtml(docTitle)}</title>
        <style>
          @page {
            size: A4 portrait;
            margin: 12mm 15mm;
          }
          body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            color: #222;
            background: #fff;
            margin: 0;
            padding: 0;
            font-size: 10pt;
            line-height: 1.35;
          }
          .header-box {
            border-bottom: 2px solid #0054a6;
            padding-bottom: 8px;
            margin-bottom: 12px;
            display: flex;
            justify-content: space-between;
            align-items: flex-end;
          }
          .title {
            font-size: 14pt;
            font-weight: 800;
            color: #0054a6;
            margin: 0;
            text-transform: uppercase;
            letter-spacing: 0.5px;
          }
          .subtitle {
            font-size: 9pt;
            color: #555;
            margin: 2px 0 0 0;
          }
          .meta-box {
            text-align: right;
            font-size: 8.5pt;
            color: #666;
          }
          .section-card {
            border: 1px solid #d0d7de;
            border-radius: 4px;
            background: #f8fafc;
            padding: 9px 14px;
            margin-bottom: 12px;
          }
          .grid-2 {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 6px 16px;
            font-size: 9pt;
          }
          .grid-5 {
            display: grid;
            grid-template-columns: repeat(5, 1fr);
            gap: 6px;
            text-align: center;
            background: #eef2f6;
            padding: 8px;
            border-radius: 4px;
            margin-bottom: 12px;
          }
          .stat-label {
            font-size: 6.5pt;
            font-weight: 700;
            text-transform: uppercase;
            color: #555;
            margin-bottom: 2px;
          }
          .stat-val {
            font-size: 10pt;
            font-weight: 800;
            font-family: monospace;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            font-size: 8pt;
            margin-top: 6px;
          }
          th {
            background-color: #0054a6;
            color: #fff;
            padding: 5px 6px;
            text-align: left;
            font-size: 7pt;
            font-weight: 700;
            text-transform: uppercase;
            border: 1px solid #0054a6;
          }
          td {
            padding: 4px 6px;
            border: 1px solid #e1e4e8;
            vertical-align: middle;
          }
          tr:nth-child(even) td {
            background-color: #f9fbfd;
          }
          tfoot td {
            background-color: #f1f5f9 !important;
            border-top: 2px solid #0054a6 !important;
            font-weight: bold;
          }
          .footer-box {
            margin-top: 25px;
            padding-top: 10px;
            display: flex;
            justify-content: space-between;
            align-items: flex-end;
            font-size: 8pt;
            color: #666;
          }
          .signatures-grid {
            display: grid;
            grid-template-columns: 1fr 1fr 1fr;
            gap: 20px;
            margin-top: 30px;
            text-align: center;
          }
          .signature-line {
            border-top: 1px solid #333;
            padding-top: 4px;
            font-size: 8pt;
            font-weight: bold;
          }
          @media print {
            body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          }
        </style>
      </head>
      <body>
        <div class="header-box">
          <div>
            <h1 class="title">${escapeHtml(headerTitle)}</h1>
            <div class="subtitle">Totales por Concepto • Cuadre Contable, Contribuciones Patronales y LSD (Ley 20.744)</div>
          </div>
          <div class="meta-box">
            <div><strong>Emisión:</strong> ${new Date().toLocaleDateString('es-AR')} ${new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}</div>
            <div><strong>Usuario:</strong> Sistema Nómina Activa</div>
          </div>
        </div>

        <div class="section-card">
          <div class="grid-2">
            <div>
              <strong>Razón Social:</strong> ${escapeHtml(company.legalName || 'Empresa')}<br>
              <strong>CUIT:</strong> ${escapeHtml(company.cuit || '-')}<br>
              <strong>Domicilio:</strong> ${escapeHtml(company.address || '-')}
            </div>
            <div>
              ${rightMetaHtml}
            </div>
          </div>
        </div>

        <div class="grid-5">
          <div>
            <div class="stat-label">TOTAL REMUNERATIVO</div>
            <div class="stat-val" style="color: #0054a6;">$ ${formatNumber(totals.totalRemunerative)}</div>
          </div>
          <div>
            <div class="stat-label">NO REMUNERATIVO</div>
            <div class="stat-val" style="color: #0ca678;">$ ${formatNumber(totals.totalNonRemunerative)}</div>
          </div>
          <div>
            <div class="stat-label">TOTAL DEDUCCIONES</div>
            <div class="stat-val" style="color: #dc3545;">$ ${formatNumber(totals.totalDeductions)}</div>
          </div>
          <div>
            <div class="stat-label">NETO A PAGAR</div>
            <div class="stat-val" style="color: #198754;">$ ${formatNumber(totals.totalNet)}</div>
          </div>
          <div>
            <div class="stat-label">CONTRIB. PATRONALES</div>
            <div class="stat-val" style="color: #4263eb;">$ ${formatNumber(totalEmployerContrib)}</div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width: 9%;">Código</th>
              <th style="width: 7%; text-align: center;">Tipo</th>
              <th style="width: 31%;">Concepto / Denominación</th>
              <th style="width: 7%; text-align: center;">Casos</th>
              <th style="width: 11.5%; text-align: right;">Remunerat. ($)</th>
              <th style="width: 11.5%; text-align: right;">No Remun. ($)</th>
              <th style="width: 11.5%; text-align: right;">Deducc. ($)</th>
              <th style="width: 11.5%; text-align: right;">Contrib. ($)</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
          <tfoot>
            <tr>
              <td colspan="3" style="text-transform: uppercase;">TOTALES CONSOLIDADOS</td>
              <td style="text-align: center; font-family: monospace;">${totals.totalEmployeesCount ?? period.totalEmployees ?? '-'}</td>
              <td style="text-align: right; font-family: monospace;">$ ${formatNumber(totals.totalRemunerative)}</td>
              <td style="text-align: right; font-family: monospace;">$ ${formatNumber(totals.totalNonRemunerative)}</td>
              <td style="text-align: right; font-family: monospace; color: #dc3545;">$ ${formatNumber(totals.totalDeductions)}</td>
              <td style="text-align: right; font-family: monospace; color: #4263eb;">$ ${formatNumber(totalEmployerContrib)}</td>
            </tr>
          </tfoot>
        </table>

        <div class="signatures-grid">
          <div>
            <div class="signature-line">Confeccionó / Liquidó</div>
            <span style="font-size: 7.5pt; color: #666;">Responsable de Nómina</span>
          </div>
          <div>
            <div class="signature-line">Revisó / Auditoría Contable</div>
            <span style="font-size: 7.5pt; color: #666;">Control de Haberes</span>
          </div>
          <div>
            <div class="signature-line">Aprobó / Dirección</div>
            <span style="font-size: 7.5pt; color: #666;">Gerencia RRHH / Finanzas</span>
          </div>
        </div>
      </body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(printHtml);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { try { printWindow.print(); } catch {} }, 300);
  }

  canClosePayrollPeriods() {
    const userRole = String(this.user?.role || '').toUpperCase();
    const companyRole = String(this.activeCompany?.companyRole || this.activeCompany?.role || '').toUpperCase();
    return userRole === 'OWNER' || userRole === 'ADMIN' || companyRole === 'ADMIN' || companyRole === 'OWNER';
  }

  async loadPayrollPeriods() {
    const spinner = document.getElementById('payroll-periods-spinner');
    if (spinner) spinner.classList.remove('d-none');

    if (this._periodsAbortCtrl) {
      this._periodsAbortCtrl.abort();
    }
    this._periodsAbortCtrl = new AbortController();

    const searchInput = document.getElementById('payroll-period-search');
    const typeFilter = document.getElementById('payroll-period-type-filter');
    const statusFilter = document.getElementById('payroll-period-status-filter');

    const query = new URLSearchParams({
      page: String(this.payrollPeriodsPage),
      limit: String(this.payrollPeriodsPageSize),
    });
    if (searchInput?.value?.trim()) query.append('search', searchInput.value.trim());
    if (typeFilter?.value && typeFilter.value !== 'ALL') {
      query.append('type', typeFilter.value);
      query.append('periodType', typeFilter.value);
    }
    if (statusFilter?.value && statusFilter.value !== 'ALL') {
      query.append('status', statusFilter.value);
    }

    try {
      const [res] = await Promise.all([
        apiRequest(`/payroll/periods?${query.toString()}`, {
          signal: this._periodsAbortCtrl.signal,
        }),
        this.loadActiveFiscalPeriod?.(),
      ]);
      this.payrollPeriods = res.data || [];
      const totalFiltered = res.meta?.total ?? this.payrollPeriods.length;
      const badge = document.getElementById('payroll-badge-periods-count');
      if (badge) badge.textContent = totalFiltered;

      this.renderPayrollPeriodsTable(this.payrollPeriods);
      this.renderPayrollPeriodsPagination(res.meta || { total: totalFiltered, page: 1, totalPages: 1 });
      this.syncPayrollPeriodSelectors();

      const activeSettlementsBadge = document.getElementById('payroll-active-settlements-badge');
      const hasActiveFilter =
        Boolean(searchInput?.value?.trim()) ||
        Boolean(typeFilter?.value && typeFilter.value !== 'ALL') ||
        Boolean(statusFilter?.value && statusFilter.value !== 'ALL');
      if (activeSettlementsBadge && hasActiveFilter) {
        activeSettlementsBadge.textContent = `${totalFiltered} liquidación(es)`;
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        showToast(err.message || 'Error al cargar períodos de liquidación', 'danger');
      }
    } finally {
      if (spinner) spinner.classList.add('d-none');
    }
  }

  async openPayrollCloseModal({ scope, id, name }) {
    const modalEl = document.getElementById('modal-payroll-close-confirm');
    if (!modalEl) return;

    if (this._closePreviewAbortCtrl) {
      this._closePreviewAbortCtrl.abort();
    }
    this._closePreviewAbortCtrl = new AbortController();

    this._pendingCloseContext = { scope, id, name };

    const titleEl = document.getElementById('payroll-close-modal-title');
    const subEl = document.getElementById('payroll-close-modal-subtitle');
    const loadingEl = document.getElementById('payroll-close-loading');
    const contentEl = document.getElementById('payroll-close-content');
    const confirmBtn = document.getElementById('btn-confirm-payroll-close');
    const notesEl = document.getElementById('payroll-close-notes');

    if (titleEl) {
      titleEl.textContent =
        scope === 'FISCAL_PERIOD'
          ? `Cierre Integral: ${name || 'Período Activo'}`
          : `Cerrar Liquidación: ${name || ''}`;
    }
    if (subEl) {
      subEl.textContent =
        scope === 'FISCAL_PERIOD'
          ? 'Cerrará todas las liquidaciones abiertas del mes, depurará novedades y aplicará bajas de Liquidaciones Finales.'
          : 'Bloqueará recibos de esta liquidación, depurará sus novedades no persistentes y aplicará bajas si es Final.';
    }
    if (notesEl) notesEl.value = '';
    const defaultReasonEl = document.getElementById('payroll-close-default-termination-reason');
    if (defaultReasonEl) defaultReasonEl.value = '';
    this.renderPayrollCloseBlockers([], []);
    if (loadingEl) loadingEl.classList.remove('d-none');
    if (contentEl) contentEl.classList.add('d-none');
    if (confirmBtn) confirmBtn.disabled = true;

    getBootstrapModal(modalEl)?.show();

    const previewEndpoint =
      scope === 'FISCAL_PERIOD'
        ? `/payroll/fiscal-periods/${id}/close-preview`
        : `/payroll/periods/${id}/close-preview`;

    try {
      const res = await apiRequest(previewEndpoint, {
        signal: this._closePreviewAbortCtrl.signal,
      });
      this.renderPayrollClosePreview(res.data, scope);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      if (loadingEl) loadingEl.classList.add('d-none');
      if (contentEl) contentEl.classList.remove('d-none');
      this.renderPayrollCloseBlockers(
        [{ message: err.message || 'No se pudo obtener la pre-evaluación de cierre' }],
        err?.details?.staleNovelties || []
      );
      showToast(err.message || 'Error al pre-evaluar cierre', 'danger');
    }
  }

  renderPayrollCloseBlockers(blockingErrors = [], staleNovelties = []) {
    const blockEl = document.getElementById('payroll-close-blocking-alert');
    const staleSectionEl = document.getElementById('payroll-close-stale-novelties-section');
    const staleCountEl = document.getElementById('payroll-close-stale-novelties-count');
    const staleTbodyEl = document.getElementById('payroll-close-stale-novelties-tbody');

    const blocking = Array.isArray(blockingErrors) ? blockingErrors : [];
    const stale = Array.isArray(staleNovelties) ? staleNovelties : [];

    if (blockEl) {
      if (blocking.length > 0) {
        blockEl.innerHTML = `
          <div class="fw-bold mb-1"><i class="ti ti-alert-octagon me-1"></i> No es posible cerrar hasta resolver lo siguiente:</div>
          <ul class="mb-0 ps-3 small">
            ${blocking.map((b) => `<li>${escapeHtml(b.message)}</li>`).join('')}
          </ul>
        `;
        blockEl.classList.remove('d-none');
      } else {
        blockEl.classList.add('d-none');
        blockEl.innerHTML = '';
      }
    }

    if (staleSectionEl && staleTbodyEl) {
      staleSectionEl.classList.toggle('d-none', stale.length === 0);
      if (staleCountEl) {
        staleCountEl.textContent = String(stale.length);
      }

      staleTbodyEl.innerHTML = stale
        .map((sn) => {
          const valParts = [];
          if (sn.units !== null && sn.units !== undefined) {
            valParts.push(`${formatNumber(sn.units)} u.`);
          }
          if (sn.amount !== null && sn.amount !== undefined) {
            valParts.push(`$${formatNumber(sn.amount)}`);
          }
          const valueStr = valParts.length > 0 ? valParts.join(' / ') : 'Sin importe/cant.';

          const empBadges = [];
          if (sn.employeeDeleted) {
            empBadges.push('<span class="badge bg-dark-lt text-dark ms-1">Eliminado</span>');
          } else if (sn.employeeStatus && sn.employeeStatus !== 'ACTIVE') {
            empBadges.push(`<span class="badge bg-secondary-lt text-secondary ms-1">${escapeHtml(sn.employeeStatus)}</span>`);
          }

          const isMissingSlip = sn.reason === 'SIN_RECIBO_CALCULADO';
          const reasonTitle = isMissingSlip
            ? 'Sin recibo calculado (legajo omitido)'
            : 'Novedad cargada/modificada tras cálculo';
          const novDateStr = sn.noveltyUpdatedAt
            ? new Date(sn.noveltyUpdatedAt).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })
            : '';
          const slipDateStr = sn.slipUpdatedAt
            ? new Date(sn.slipUpdatedAt).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })
            : '';
          const dateDetail = isMissingSlip
            ? novDateStr
              ? `Nov: ${novDateStr} • Recibo: inexistente`
              : 'Recibo inexistente en la liquidación'
            : `Nov: ${novDateStr}${slipDateStr ? ` > Recibo: ${slipDateStr}` : ''}`;

          return `
            <tr>
              <td class="small fw-semibold">${escapeHtml(sn.settlementName || 'Liquidación')}</td>
              <td><span class="badge bg-danger-lt text-danger font-monospace fw-bold">${escapeHtml(sn.fileNumber || '-')}</span></td>
              <td>
                <span class="fw-semibold">${escapeHtml(sn.employeeName || '-')}</span>${empBadges.join('')}
              </td>
              <td>
                <span class="font-monospace fw-semibold">${escapeHtml(sn.conceptCode || '-')}</span>
                <span class="text-muted">- ${escapeHtml(sn.conceptName || '-')}</span>
                ${sn.notes ? `<div class="text-muted text-truncate" style="max-width: 220px; font-size: 0.72rem;" title="${escapeHtml(sn.notes)}">Obs: ${escapeHtml(sn.notes)}</div>` : ''}
              </td>
              <td class="text-end font-monospace text-nowrap small">${escapeHtml(valueStr)}</td>
              <td class="small">
                <div class="fw-semibold ${isMissingSlip ? 'text-danger' : 'text-warning-emphasis'}">${escapeHtml(reasonTitle)}</div>
                <div class="text-muted" style="font-size: 0.72rem;">${escapeHtml(dateDetail)}</div>
              </td>
            </tr>
          `;
        })
        .join('');
    }
  }

  renderPayrollClosePreview(preview, scope) {
    const loadingEl = document.getElementById('payroll-close-loading');
    const contentEl = document.getElementById('payroll-close-content');
    const warnEl = document.getElementById('payroll-close-warnings-alert');
    const confirmBtn = document.getElementById('btn-confirm-payroll-close');

    if (loadingEl) loadingEl.classList.add('d-none');
    if (contentEl) contentEl.classList.remove('d-none');

    const blocking = preview?.blockingErrors || [];
    const staleNovelties = preview?.staleNovelties || [];
    const warnings = preview?.warnings || [];

    this.renderPayrollCloseBlockers(blocking, staleNovelties);

    if (warnEl) {
      if (warnings.length > 0) {
        warnEl.innerHTML = `
          <div class="fw-bold mb-1"><i class="ti ti-alert-triangle me-1"></i> Observaciones antes de confirmar:</div>
          <ul class="mb-0 ps-3 small">
            ${warnings.map((w) => `<li>${escapeHtml(w.message)}</li>`).join('')}
          </ul>
        `;
        warnEl.classList.remove('d-none');
      } else {
        warnEl.classList.add('d-none');
        warnEl.innerHTML = '';
      }
    }

    const settlements = preview?.settlementsToClose || [];
    const terminations = preview?.terminationsPreview || [];
    const novSummary = preview?.noveltiesByConceptSummary || [];

    document.getElementById('payroll-close-kpi-settlements').textContent = String(settlements.length);
    document.getElementById('payroll-close-kpi-slips').textContent = String(preview?.totalSlipsToLock || 0);
    document.getElementById('payroll-close-kpi-novelties').textContent = String(preview?.noveltiesToPurgeCount || 0);
    document.getElementById('payroll-close-kpi-terminations').textContent = String(terminations.length);

    const varCard = document.getElementById('payroll-close-variance-card');
    const varCompEl = document.getElementById('payroll-close-variance-comparable');
    const varBadgesEl = document.getElementById('payroll-close-variance-badges');
    const varOpenBtn = document.getElementById('btn-open-variance-from-close');
    const vSum = preview?.varianceSummary || null;
    if (varCard && varBadgesEl) {
      if (vSum) {
        varCard.classList.remove('d-none');
        if (varCompEl) {
          varCompEl.textContent = vSum.hasComparablePeriod
            ? ` (vs. ${vSum.comparableLabel})`
            : ' (sin período anterior comparable)';
        }
        varBadgesEl.innerHTML = [
          `<span class="badge ${vSum.criticalAnomaliesCount > 0 ? 'bg-danger-lt text-danger' : 'bg-success-lt text-success'}">${vSum.criticalAnomaliesCount || 0} anomalía(s)</span>`,
          `<span class="badge bg-purple-lt text-purple">${vSum.deviationsCount || 0} desvío(s) ±15%</span>`,
          `<span class="badge ${vSum.omittedActiveCount > 0 ? 'bg-warning-lt text-warning' : 'bg-secondary-lt text-secondary'}">${vSum.omittedActiveCount || 0} activo(s) omitido(s)</span>`,
          vSum.onLeaveWithoutSlipCount > 0
            ? `<span class="badge bg-yellow-lt text-yellow">${vSum.onLeaveWithoutSlipCount} c/licencia Reg.04</span>`
            : '',
        ]
          .filter(Boolean)
          .join('');
        if (varOpenBtn) {
          varOpenBtn.onclick = () => {
            if (this._pendingCloseContext) {
              this.openVarianceAuditModal?.({
                scope: this._pendingCloseContext.scope,
                id: this._pendingCloseContext.id,
                label: this._pendingCloseContext.name || '',
              });
            }
          };
        }
      } else {
        varCard.classList.add('d-none');
      }
    }

    const typeLabels = {
      MONTHLY: 'Mensual',
      QUINCE_1: '1ra Quincena',
      QUINCE_2: '2da Quincena',
      SAC_1: '1er SAC',
      SAC_2: '2do SAC',
      VACATIONS: 'Vacaciones',
      FINAL: 'Liquidación Final',
    };

    const sTbody = document.getElementById('payroll-close-settlements-tbody');
    if (sTbody) {
      sTbody.innerHTML =
        settlements.length === 0
          ? '<tr><td colspan="5" class="text-center py-3 text-muted small">Todas las liquidaciones del período ya fueron cerradas previamente.</td></tr>'
          : settlements
              .map(
                (s) => `
                  <tr>
                    <td class="fw-semibold">${escapeHtml(s.settlementName || 'Liquidación')}</td>
                    <td><span class="badge bg-blue-lt">${escapeHtml(this.getSettlementTypeLabel ? this.getSettlementTypeLabel(s.periodType) : (typeLabels[s.periodType] || s.periodType))}</span></td>
                    <td class="text-center font-monospace">${s.slipsCount}</td>
                    <td class="text-end font-monospace text-nowrap">$${formatNumber(s.totalNet || 0)}</td>
                    <td class="text-center font-monospace">${s.noveltiesCount}</td>
                  </tr>
                `
              )
              .join('');
    }

    const novSummaryEl = document.getElementById('payroll-close-novelties-summary');
    if (novSummaryEl) {
      if (novSummary.length === 0) {
        novSummaryEl.innerHTML = '<span class="text-muted">No hay novedades no persistentes pendientes de depuración en este alcance.</span>';
      } else {
        novSummaryEl.innerHTML = `
          <div class="d-flex flex-wrap gap-2">
            ${novSummary
              .map(
                (n) =>
                  `<span class="badge bg-warning-lt text-dark border">${escapeHtml(n.conceptCode)} (${escapeHtml(n.conceptName)}): <strong>${n.count}</strong></span>`
              )
              .join('')}
          </div>
          <div class="text-muted mt-1" style="font-size: 0.75rem;">
            Se eliminarán de <code>period_novelties</code> tras quedar respaldadas en los recibos cerrados y el acta de cierre.
          </div>
        `;
      }
    }

    const termSection = document.getElementById('payroll-close-terminations-section');
    const tTbody = document.getElementById('payroll-close-terminations-tbody');
    if (termSection && tTbody) {
      termSection.classList.toggle('d-none', terminations.length === 0);
      tTbody.innerHTML = terminations
        .map((t) => {
          const termDateStr = t.proposedTerminationDate
            ? new Date(`${String(t.proposedTerminationDate).slice(0, 10)}T12:00:00`).toLocaleDateString('es-AR')
            : '-';
          const obs = [];
          if (t.existingTerminationReason) obs.push('<span class="badge bg-azure-lt text-azure">Cargado en ficha</span>');
          if (t.previousStatus !== 'ACTIVE') obs.push('<span class="text-warning-emphasis">Ya estaba inactivo</span>');
          if (t.activeEmbargoesCount > 0) obs.push(`<span class="text-danger">${t.activeEmbargoesCount} embargo(s) activo(s)</span>`);
          const obsHtml = obs.length
            ? obs.join(' <span class="text-muted">•</span> ')
            : '<span class="text-muted">Vacío = usará motivo automático por defecto</span>';
          return `
            <tr>
              <td class="font-monospace">${escapeHtml(t.fileNumber || '-')}</td>
              <td class="fw-semibold">${escapeHtml(t.fullName || '-')}</td>
              <td>${escapeHtml(t.sourceSettlementName || 'Final')}</td>
              <td class="text-nowrap fw-bold text-danger">${termDateStr}</td>
              <td>
                <input type="text" class="form-control form-control-sm payroll-close-term-reason-input" maxlength="255" style="min-width: 240px;" />
                <div class="mt-1" style="font-size: 0.72rem;">${obsHtml}</div>
              </td>
            </tr>
          `;
        })
        .join('');

      const rowInputs = tTbody.querySelectorAll('.payroll-close-term-reason-input');
      rowInputs.forEach((inputEl, idx) => {
        const term = terminations[idx];
        if (!term) return;
        inputEl.dataset.employeeId = String(term.employeeId || '');
        const hasManual = Boolean(term.existingTerminationReason && String(term.existingTerminationReason).trim());
        inputEl.dataset.hasManualReason = hasManual ? '1' : '0';
        inputEl.value = hasManual ? String(term.existingTerminationReason).trim().slice(0, 255) : '';
        inputEl.placeholder = String(term.proposedTerminationReason || 'Motivo breve de baja...').slice(0, 255);
      });
    }

    const expiredWrap = document.getElementById('payroll-close-opt-expired-wrap');
    const expiredChk = document.getElementById('payroll-close-opt-expired-concepts');
    if (expiredWrap && expiredChk) {
      const showExp = scope === 'FISCAL_PERIOD';
      expiredWrap.classList.toggle('d-none', !showExp);
      expiredChk.checked = true;
    }

    const embWrap = document.getElementById('payroll-close-opt-embargoes-wrap');
    const embChk = document.getElementById('payroll-close-opt-suspend-embargoes');
    if (embWrap && embChk) {
      embWrap.classList.toggle('d-none', terminations.length === 0);
      embChk.checked = true;
    }

    if (confirmBtn) {
      confirmBtn.disabled = !preview?.canClose;
    }
  }

  async executePayrollClose() {
    const ctx = this._pendingCloseContext;
    if (!ctx) return;

    const confirmBtn = document.getElementById('btn-confirm-payroll-close');
    const notesEl = document.getElementById('payroll-close-notes');
    const optExp = document.getElementById('payroll-close-opt-expired-concepts');
    const optEmb = document.getElementById('payroll-close-opt-suspend-embargoes');
    const defaultReasonEl = document.getElementById('payroll-close-default-termination-reason');
    const defaultTerminationReason = defaultReasonEl?.value?.replace(/\s+/g, ' ').trim().slice(0, 255) || null;

    const terminationReasons = [];
    document.querySelectorAll('#payroll-close-terminations-tbody .payroll-close-term-reason-input').forEach((inputEl) => {
      const employeeId = inputEl.dataset.employeeId;
      const reason = String(inputEl.value || '').replace(/\s+/g, ' ').trim().slice(0, 255);
      if (employeeId && reason) {
        terminationReasons.push({ employeeId, terminationReason: reason });
      }
    });

    const payload = {
      confirmWarnings: true,
      notes: notesEl?.value?.trim() || null,
      deactivateExpiredConcepts: optExp ? Boolean(optExp.checked) : true,
      suspendTerminatedEmbargoes: optEmb ? Boolean(optEmb.checked) : true,
      ...(defaultTerminationReason ? { defaultTerminationReason } : {}),
      ...(terminationReasons.length > 0 ? { terminationReasons } : {}),
    };

    const endpoint =
      ctx.scope === 'FISCAL_PERIOD'
        ? `/payroll/fiscal-periods/${ctx.id}/close`
        : `/payroll/periods/${ctx.id}/close`;

    if (confirmBtn) {
      confirmBtn.disabled = true;
      confirmBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Cerrando...';
    }

    let keepConfirmDisabled = false;
    try {
      const res = await apiRequest(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      const summary = res?.data?.closingSummary;
      const summaryMsg = summary
        ? `Cierre completado: ${summary.totalSlipsClosed} recibo(s) bloqueado(s), ${summary.purgedNoveltiesCount} novedad(es) depurada(s), ${summary.terminatedEmployeesCount} baja(s) aplicada(s).`
        : res.message || 'Cierre completado exitosamente';
      showToast(summaryMsg, 'success');

      getBootstrapModal(document.getElementById('modal-payroll-close-confirm'))?.hide();

      // Invalidar caché local de personal activo para reflejar bajas inmediatamente
      this._cachedActiveEmployees = null;
      this._cachedActiveEmployeesTime = 0;

      await Promise.all([
        this.loadActiveFiscalPeriod?.(),
        this.loadPayrollPeriods(),
        this.loadEmployees?.(),
      ]);
      this.syncPayrollPeriodSelectors();
    } catch (err) {
      const details = err?.details && !Array.isArray(err.details) ? err.details : null;
      const blockers = Array.isArray(details?.blockingErrors) ? details.blockingErrors : [];
      const stale = Array.isArray(details?.staleNovelties) ? details.staleNovelties : [];
      if (blockers.length > 0 || stale.length > 0) {
        this.renderPayrollCloseBlockers(blockers, stale);
        keepConfirmDisabled = true;
        const modalBody = document.querySelector('#modal-payroll-close-confirm .modal-body');
        if (modalBody) modalBody.scrollTop = 0;
      }
      showToast(err.message || 'Error al ejecutar el cierre', 'danger');
    } finally {
      if (confirmBtn) {
        confirmBtn.disabled = keepConfirmDisabled;
        confirmBtn.innerHTML = '<i class="ti ti-lock-check me-1"></i> Confirmar Cierre Definitivo';
      }
    }
  }

  async openClosingAuditsModal() {
    const modalEl = document.getElementById('modal-closing-audits');
    const loadingEl = document.getElementById('closing-audits-loading');
    const tbody = document.getElementById('closing-audits-table-body');
    if (!modalEl || !tbody) return;

    tbody.innerHTML = '';
    if (loadingEl) loadingEl.classList.remove('d-none');
    getBootstrapModal(modalEl)?.show();

    try {
      const res = await apiRequest('/payroll/closing-audits?limit=30');
      const rows = res.data || [];
      tbody.innerHTML =
        rows.length === 0
          ? '<tr><td colspan="8" class="text-center py-4 text-muted">Aún no se registraron cierres formales en esta empresa.</td></tr>'
          : rows
              .map((a) => {
                const dateStr = a.closedAt ? new Date(a.closedAt).toLocaleString('es-AR') : '-';
                const scopeLabel = a.scope === 'FISCAL_PERIOD' ? 'Período Fiscal' : 'Liquidación';
                const periodLabel = `${String(a.month).padStart(2, '0')}/${a.year}`;
                const hashShort = a.checksumHash ? String(a.checksumHash).slice(0, 12) : '-';
                const termList = Array.isArray(a.terminatedEmployees) ? a.terminatedEmployees : [];
                const termDetailsHtml =
                  termList.length > 0
                    ? `<div class="mt-1 text-start" style="max-width: 240px;">${termList
                        .map(
                          (te) =>
                            `<div class="text-truncate" style="font-size: 0.7rem;" title="${escapeHtml(`${te.fileNumber || '-'} ${te.fullName || ''}: ${te.terminationReason || '-'}`)}"><span class="font-monospace fw-semibold">${escapeHtml(te.fileNumber || '-')}</span>: ${escapeHtml(te.terminationReason || '-')}</div>`
                        )
                        .join('')}</div>`
                    : '';
                return `
                  <tr>
                    <td class="text-nowrap small">${escapeHtml(dateStr)}</td>
                    <td><span class="badge ${a.scope === 'FISCAL_PERIOD' ? 'bg-danger-lt' : 'bg-azure-lt'}">${scopeLabel}</span></td>
                    <td class="font-monospace fw-bold">${periodLabel}</td>
                    <td class="text-center font-monospace">${a.totalSlipsClosed}</td>
                    <td class="text-center font-monospace">${a.purgedNoveltiesCount}</td>
                    <td class="text-center font-monospace">
                      <div>${a.terminatedEmployeesCount}</div>
                      ${termDetailsHtml}
                    </td>
                    <td class="text-end font-monospace text-nowrap">$${formatNumber(a.totalNet || 0)}</td>
                    <td class="small">
                      <div>${escapeHtml(a.closedByName || a.closedBy || 'Sistema')}</div>
                      <code class="text-muted" style="font-size: 0.7rem;" title="${escapeHtml(a.checksumHash || '')}">sha256:${escapeHtml(hashShort)}</code>
                    </td>
                  </tr>
                `;
              })
              .join('');
    } catch (err) {
      showToast(err.message || 'Error al consultar actas de cierre', 'danger');
    } finally {
      if (loadingEl) loadingEl.classList.add('d-none');
    }
  }
}

export function registerPayrollPeriodsCalcMethods(proto) {
  const descriptors = Object.getOwnPropertyDescriptors(MixinMethods.prototype);
  delete descriptors.constructor;
  Object.defineProperties(proto, descriptors);
}
