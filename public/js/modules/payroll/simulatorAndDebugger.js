import { apiRequest, showToast } from '../../api.js?v=2.2';
import {
  formatNumber,
  escapeHtml,
  getBootstrapModal,
  formatCuit,
} from '../../utils/helpers.js?v=helpers-2.1';

function formatPeriodStatusBadge(status) {
  const s = String(status || '').toUpperCase();
  if (s === 'CLOSED') return { cls: 'bg-secondary text-white', label: 'CERRADA (Solo lectura)' };
  if (s === 'CALCULATED') return { cls: 'bg-azure-lt text-azure', label: 'CALCULADA' };
  if (s === 'OPEN') return { cls: 'bg-success-lt text-success', label: 'ABIERTA' };
  return { cls: 'bg-warning-lt text-warning', label: s || 'BORRADOR' };
}

class MixinMethods {
  setupSimulatorAndDebugger() {
    if (this._simulatorEventsBound) return;
    this._simulatorEventsBound = true;

    document.getElementById('btn-nov-nopers-emp-simulate')?.addEventListener('click', () => {
      const periodId = document.getElementById('nov-nopers-emp-period-select')?.value;
      const employeeId = document.getElementById('nov-nopers-emp-select')?.value;
      this.openLivePaySlipSimulator({ employeeId, periodId });
    });

    document.getElementById('btn-nov-pers-emp-simulate')?.addEventListener('click', () => {
      const employeeId = document.getElementById('nov-pers-emp-select')?.value;
      this.openLivePaySlipSimulator({ employeeId, periodId: null });
    });

    document.getElementById('sim-payslip-period-select')?.addEventListener('change', (e) => {
      if (!this._simState?.employeeId) return;
      this._simState.periodId = e.target.value || null;
      this.runLivePaySlipSimulation();
    });

    document.getElementById('btn-sim-whatif-add')?.addEventListener('click', () => {
      this.addWhatIfNoveltyToSimulator();
    });

    document.getElementById('btn-sim-recalculate')?.addEventListener('click', () => {
      const daysRaw = document.getElementById('sim-worked-days-override')?.value;
      if (this._simState) {
        this._simState.workedDaysOverride =
          daysRaw !== undefined && daysRaw !== null && String(daysRaw).trim() !== ''
            ? Number(daysRaw)
            : null;
      }
      this.runLivePaySlipSimulation();
    });

    document.getElementById('btn-sim-whatif-reset')?.addEventListener('click', () => {
      if (!this._simState) return;
      this._simState.draftNovelties = [];
      this._simState.workedDaysOverride = null;
      const daysInput = document.getElementById('sim-worked-days-override');
      if (daysInput) daysInput.value = '';
      const uInput = document.getElementById('sim-whatif-units');
      if (uInput) uInput.value = '';
      const aInput = document.getElementById('sim-whatif-amount');
      if (aInput) aInput.value = '';
      this.renderWhatIfChips();
      this.runLivePaySlipSimulation();
    });

    document.getElementById('sim-whatif-chips')?.addEventListener('click', (e) => {
      const removeBtn = e.target.closest('[data-sim-remove-code]');
      if (!removeBtn || !this._simState) return;
      const code = removeBtn.getAttribute('data-sim-remove-code');
      this._simState.draftNovelties = this._simState.draftNovelties.filter(
        (d) => d.conceptCode !== code
      );
      this.renderWhatIfChips();
      this.runLivePaySlipSimulation();
    });

    // Delegación para expandir/colapsar formulaExplanation en cada renglón
    document.getElementById('sim-payslip-tbody')?.addEventListener('click', (e) => {
      const toggleBtn = e.target.closest('[data-sim-explain-idx]');
      if (!toggleBtn) return;
      const idx = toggleBtn.getAttribute('data-sim-explain-idx');
      const detailRow = document.getElementById(`sim-explain-row-${idx}`);
      if (!detailRow) return;
      const isHidden = detailRow.classList.contains('d-none');
      detailRow.classList.toggle('d-none', !isHidden);
      const icon = toggleBtn.querySelector('i');
      if (icon) {
        icon.className = isHidden ? 'ti ti-chevron-down' : 'ti ti-chevron-right';
      }
    });

    document.getElementById('btn-sim-print-draft')?.addEventListener('click', () => {
      this.printSimulatedPaySlipDraftA4();
    });

    document.getElementById('btn-sim-persist-real')?.addEventListener('click', () => {
      this.persistSimulatedPaySlipReal();
    });

    document.getElementById('btn-sim-go-settle')?.addEventListener('click', () => {
      const periodId = this._simState?.periodId || document.getElementById('nov-nopers-emp-period-select')?.value;
      const empId = this._simState?.employeeId || document.getElementById('nov-nopers-emp-select')?.value;
      getBootstrapModal(document.getElementById('modal-simulate-payslip'))?.hide();
      if (periodId) {
        this.activePayrollPeriodId = periodId;
        this.syncPayrollPeriodSelectors?.(periodId);
      }
      this.switchPayrollPane('#pane-payroll-settlement');
      this.loadSettlementView?.().then(() => {
        const singleSelect = document.getElementById('settlement-single-emp-select');
        if (singleSelect && empId) {
          singleSelect.value = empId;
          this.onSettlementSingleSelected?.(empId);
        }
      });
    });

    document.getElementById('btn-run-formula-debug')?.addEventListener('click', () => {
      this.runConceptFormulaDebugger();
    });
  }

  async ensureSimulatorPeriodsLoaded() {
    if (Array.isArray(this.payrollPeriods) && this.payrollPeriods.length > 0) {
      return this.payrollPeriods;
    }
    try {
      const res = await apiRequest('/payroll/periods?limit=100');
      this.payrollPeriods = res.data || [];
    } catch {
      this.payrollPeriods = [];
    }
    return this.payrollPeriods;
  }

  async openLivePaySlipSimulator({ employeeId, periodId = null } = {}) {
    this.setupSimulatorAndDebugger();

    if (!employeeId) {
      showToast('Seleccione un colaborador para simular el recibo', 'warning');
      return;
    }

    const periods = await this.ensureSimulatorPeriodsLoaded();
    let resolvedPeriodId = periodId || this.activePayrollPeriodId || null;
    if (!resolvedPeriodId && periods.length > 0) {
      const openPeriod = periods.find((p) => p.status !== 'CLOSED');
      resolvedPeriodId = (openPeriod || periods[0]).id;
    }

    if (!resolvedPeriodId) {
      showToast('Debe crear al menos una liquidación o período para simular el recibo', 'warning');
      return;
    }

    this._simState = {
      employeeId,
      periodId: resolvedPeriodId,
      draftNovelties: [],
      workedDaysOverride: null,
      lastData: null,
      conceptsCatalog: [],
    };

    // Poblar selector de liquidaciones dentro del modal
    const periodSelect = document.getElementById('sim-payslip-period-select');
    if (periodSelect) {
      periodSelect.innerHTML = periods
        .map((p) => {
          const st = p.status === 'CLOSED' ? ' [Cerrada]' : '';
          return `<option value="${escapeHtml(p.id)}" ${p.id === resolvedPeriodId ? 'selected' : ''}>${escapeHtml(p.settlementName || `${p.month}/${p.year}`)}${st}</option>`;
        })
        .join('');
    }

    // Limpiar UI inicial
    document.getElementById('sim-payslip-subtitle').textContent = 'Cargando colaborador y parámetros...';
    document.getElementById('sim-payslip-gross').textContent = '$0,00';
    document.getElementById('sim-payslip-non-rem').textContent = '$0,00';
    document.getElementById('sim-payslip-deductions').textContent = '$0,00';
    document.getElementById('sim-payslip-net').textContent = '$0,00';
    const netWordsEl = document.getElementById('sim-payslip-net-words');
    if (netWordsEl) netWordsEl.textContent = '-';
    const daysInput = document.getElementById('sim-worked-days-override');
    if (daysInput) daysInput.value = '';
    const uInput = document.getElementById('sim-whatif-units');
    if (uInput) uInput.value = '';
    const aInput = document.getElementById('sim-whatif-amount');
    if (aInput) aInput.value = '';
    const tbody = document.getElementById('sim-payslip-tbody');
    if (tbody) tbody.innerHTML = '';
    const empTbody = document.getElementById('sim-employer-tbody');
    if (empTbody) empTbody.innerHTML = '';
    this.renderWhatIfChips();

    // Activar pestaña 1 por defecto
    const tabItemsBtn = document.getElementById('sim-tab-items-btn');
    if (tabItemsBtn && window.bootstrap?.Tab) {
      window.bootstrap.Tab.getOrCreateInstance(tabItemsBtn).show();
    }

    getBootstrapModal(document.getElementById('modal-simulate-payslip'))?.show();

    // Cargar catálogo de conceptos para What-If en paralelo con la simulación
    const catalogPromise = (typeof this.fetchAllConceptsCatalog === 'function'
      ? this.fetchAllConceptsCatalog()
      : apiRequest('/payroll/concepts?limit=1000').then((r) => r.data || []))
      .then((list) => {
        if (this._simState) this._simState.conceptsCatalog = list;
        const cSel = document.getElementById('sim-whatif-concept');
        if (cSel) {
          cSel.innerHTML =
            '<option value="">Seleccione un concepto...</option>' +
            list
              .map((c) => `<option value="${escapeHtml(c.code)}">[${escapeHtml(c.code)}] ${escapeHtml(c.name)}</option>`)
              .join('');
        }
      })
      .catch(() => {});

    await Promise.all([catalogPromise, this.runLivePaySlipSimulation()]);
  }

  addWhatIfNoveltyToSimulator() {
    if (!this._simState) return;
    const conceptCode = document.getElementById('sim-whatif-concept')?.value?.trim()?.toUpperCase();
    const unitsRaw = document.getElementById('sim-whatif-units')?.value;
    const amountRaw = document.getElementById('sim-whatif-amount')?.value;

    if (!conceptCode) {
      showToast('Seleccione un concepto para agregar al escenario What-If', 'warning');
      return;
    }

    const units = unitsRaw !== undefined && unitsRaw !== null && String(unitsRaw).trim() !== '' ? Number(unitsRaw) : null;
    const amount = amountRaw !== undefined && amountRaw !== null && String(amountRaw).trim() !== '' ? Number(amountRaw) : null;

    if (units === null && amount === null) {
      showToast('Ingrese Unidades/Horas o Importe ($) para simular el ajuste What-If', 'warning');
      return;
    }

    const existingIdx = this._simState.draftNovelties.findIndex((d) => d.conceptCode === conceptCode);
    const entry = { conceptCode, units, amount, remove: false, notes: 'Ajuste What-If en memoria' };
    if (existingIdx >= 0) {
      this._simState.draftNovelties[existingIdx] = entry;
    } else {
      this._simState.draftNovelties.push(entry);
    }

    const daysRaw = document.getElementById('sim-worked-days-override')?.value;
    this._simState.workedDaysOverride =
      daysRaw !== undefined && daysRaw !== null && String(daysRaw).trim() !== '' ? Number(daysRaw) : null;

    this.renderWhatIfChips();
    this.runLivePaySlipSimulation();
  }

  renderWhatIfChips() {
    const container = document.getElementById('sim-whatif-chips');
    if (!container) return;
    const drafts = this._simState?.draftNovelties || [];
    const days = this._simState?.workedDaysOverride;

    const chips = [];
    for (const d of drafts) {
      const parts = [];
      if (d.units !== null && d.units !== undefined) parts.push(`Unid: ${formatNumber(d.units)}`);
      if (d.amount !== null && d.amount !== undefined) parts.push(`$: ${formatNumber(d.amount)}`);
      chips.push(`
        <span class="badge bg-teal-lt text-teal d-inline-flex align-items-center gap-1 py-1 px-2">
          <strong class="font-monospace">${escapeHtml(d.conceptCode)}</strong> (${escapeHtml(parts.join(' | '))})
          <button type="button" class="btn-close btn-close-sm ms-1" style="font-size:0.55rem;"
            data-sim-remove-code="${escapeHtml(d.conceptCode)}" aria-label="Quitar"></button>
        </span>
      `);
    }
    if (days !== null && days !== undefined) {
      chips.push(`
        <span class="badge bg-purple-lt text-purple py-1 px-2">
          Días Trab. What-If: <strong>${escapeHtml(String(days))}</strong>
        </span>
      `);
    }

    container.innerHTML = chips.join('');
  }

  async runLivePaySlipSimulation() {
    if (!this._simState?.periodId || !this._simState?.employeeId) return;

    if (this._simAbortController) {
      try {
        this._simAbortController.abort();
      } catch {}
    }
    this._simAbortController = new AbortController();
    const { signal } = this._simAbortController;

    const spinner = document.getElementById('sim-payslip-spinner');
    if (spinner) spinner.classList.remove('d-none');

    try {
      const res = await apiRequest(
        `/payroll/periods/${this._simState.periodId}/simulate-employee/${this._simState.employeeId}`,
        {
          method: 'POST',
          signal,
          body: JSON.stringify({
            draftNovelties: this._simState.draftNovelties,
            workedDaysOverride: this._simState.workedDaysOverride,
          }),
        }
      );

      if (signal.aborted) return;
      const data = res.data;
      this._simState.lastData = data;
      this.renderLivePaySlipSimulation(data);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      showToast(err.message || 'Error al simular recibo en memoria', 'danger');
    } finally {
      if (!signal.aborted && spinner) {
        spinner.classList.add('d-none');
      }
    }
  }

  renderLivePaySlipSimulation(data) {
    if (!data) return;

    const emp = data.employee || {};
    const per = data.period || {};
    const sum = data.summary || {};

    const subEl = document.getElementById('sim-payslip-subtitle');
    if (subEl) {
      subEl.textContent = `Leg. ${emp.fileNumber || '-'} - ${emp.lastName || ''}, ${emp.firstName || ''} (CUIL ${formatCuit(emp.cuil || '')}) | ${per.settlementName || `${per.month}/${per.year}`}`;
    }

    const badgeInfo = formatPeriodStatusBadge(per.status);
    const badgeEl = document.getElementById('sim-payslip-period-status-badge');
    if (badgeEl) {
      badgeEl.className = `badge ${badgeInfo.cls}`;
      badgeEl.textContent = badgeInfo.label;
    }

    const empBadgeEl = document.getElementById('sim-payslip-emp-badge');
    if (empBadgeEl) {
      empBadgeEl.textContent = `${emp.departmentName || 'Sin sector'} · Días base: ${data.workedDays ?? 30}`;
    }

    document.getElementById('sim-payslip-gross').textContent = `$${formatNumber(sum.remunerativeSalary || 0)}`;
    document.getElementById('sim-payslip-non-rem').textContent = `$${formatNumber(sum.nonRemunerative || 0)}`;
    document.getElementById('sim-payslip-deductions').textContent = `$${formatNumber(sum.totalDeductions || 0)}`;
    document.getElementById('sim-payslip-net').textContent = `$${formatNumber(sum.netSalary || 0)}`;
    const wordsEl = document.getElementById('sim-payslip-net-words');
    if (wordsEl) wordsEl.textContent = sum.netSalaryWords || '';

    // Advertencias dinámicas
    const warnBox = document.getElementById('sim-payslip-warnings');
    if (warnBox) {
      const warns = data.warnings || [];
      if (warns.length === 0) {
        warnBox.classList.add('d-none');
        warnBox.innerHTML = '';
      } else {
        warnBox.classList.remove('d-none');
        warnBox.innerHTML = warns
          .map((w) => `<div class="alert alert-${escapeHtml(w.level || 'warning')} py-1 px-2 mb-1 small"><i class="ti ti-alert-circle me-1"></i>${escapeHtml(w.message)}</div>`)
          .join('');
      }
    }

    // Tabla Sección 1 (Conceptos + fila hija expandible de formulaExplanation)
    const tbody = document.getElementById('sim-payslip-tbody');
    const items = data.items || [];
    if (tbody) {
      if (items.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center py-4 text-muted">Sin conceptos devengados para el escenario actual.</td></tr>';
      } else {
        tbody.innerHTML = items
          .map((item, idx) => {
            const type = String(item.type || '').toUpperCase();
            const isRem = type === 'REMUNERATIVE';
            const isNonRem = type === 'NON_REMUNERATIVE';
            const isDed = type === 'DEDUCTION';
            const isAux = type === 'AUXILIARY';
            const hasExplain = Boolean(item.formulaExplanation || item.formula);
            const explainText = item.formulaExplanation || item.formula || 'Valor fijo / asignado';
            const unitsDisplay =
              item.units !== null && item.units !== undefined
                ? `${formatNumber(item.units)} ${escapeHtml(item.unitLabel || '')}`.trim()
                : '-';

            return `
              <tr class="${isAux ? 'text-muted bg-light-subtle' : ''}">
                <td class="text-center">
                  ${
                    hasExplain
                      ? `<button type="button" class="btn btn-xs btn-icon btn-ghost-secondary" data-sim-explain-idx="${idx}" title="Ver detalle de fórmula"><i class="ti ti-chevron-right"></i></button>`
                      : ''
                  }
                </td>
                <td><strong class="font-monospace">${escapeHtml(item.conceptCode)}</strong></td>
                <td>
                  ${escapeHtml(item.conceptName)}
                  ${isAux ? '<span class="badge bg-secondary-lt ms-1">Aux</span>' : ''}
                </td>
                <td class="text-center font-monospace">${unitsDisplay}</td>
                <td class="text-end font-monospace">${isRem ? `$${formatNumber(item.amount)}` : '-'}</td>
                <td class="text-end font-monospace text-azure">${isNonRem ? `$${formatNumber(item.amount)}` : '-'}</td>
                <td class="text-end font-monospace text-danger">${isDed ? `$${formatNumber(item.amount)}` : '-'}</td>
              </tr>
              <tr id="sim-explain-row-${idx}" class="d-none bg-light">
                <td></td>
                <td colspan="6" class="small py-1 text-muted">
                  <i class="ti ti-function me-1 text-purple"></i>
                  <strong>Explicación de cálculo:</strong>
                  <code class="text-dark">${escapeHtml(explainText)}</code>
                  ${item.formula ? `<span class="ms-2 text-muted">(Fórmula: <code>${escapeHtml(item.formula)}</code>)</span>` : ''}
                </td>
              </tr>
            `;
          })
          .join('');
      }
    }

    // Sección 2: Contribuciones Patronales y Costo Laboral (Art. 140 inc. j LCT)
    document.getElementById('sim-employer-total-contrib').textContent = `$${formatNumber(sum.totalEmployerContrib || 0)}`;
    document.getElementById('sim-employer-labor-cost').textContent = `$${formatNumber(sum.totalLaborCost || 0)}`;

    const empTbody = document.getElementById('sim-employer-tbody');
    const cItems = data.employerContribItems || [];
    if (empTbody) {
      if (cItems.length === 0) {
        empTbody.innerHTML = '<tr><td colspan="5" class="text-center py-3 text-muted">Sin contribuciones patronales devengadas para este tipo de liquidación.</td></tr>';
      } else {
        empTbody.innerHTML = cItems
          .map(
            (c) => `
              <tr>
                <td><strong class="font-monospace">${escapeHtml(c.conceptCode)}</strong></td>
                <td>
                  <div class="fw-semibold">${escapeHtml(c.conceptName || c.shortName || c.name || '')}</div>
                  <div class="text-muted small">${escapeHtml(c.formulaExplanation || '')}</div>
                </td>
                <td class="text-end font-monospace">$${formatNumber(c.baseAmount || 0)}</td>
                <td class="text-end font-monospace">${c.ratePct > 0 ? `${formatNumber(c.ratePct)}%` : 'Fijo'}</td>
                <td class="text-end font-monospace fw-bold">$${formatNumber(c.amount || 0)}</td>
              </tr>
            `
          )
          .join('');
      }
    }

    const basisBox = document.getElementById('sim-bases-summary');
    if (basisBox) {
      const b = data.basis || {};
      const ca = data.capAudit || null;
      const capHtml = ca
        ? `<div class="mt-2 pt-2 border-top small text-muted">
            <strong><i class="ti ti-shield-half me-1 text-indigo"></i>Control de Topes del Mes:</strong>
            Tope mes: <code>$${formatNumber(ca.totalMonthlyMaxCap || 0)}</code>
            ${Number(ca.sacMaxCap || 0) > 0 ? ` (incl. SAC +$${formatNumber(ca.sacMaxCap)})` : ''}
            ${Number(ca.vacationMaxCap || 0) > 0 ? ` (incl. Vac +$${formatNumber(ca.vacationMaxCap)})` : ''} ·
            Consumido liq. previas: <code>$${formatNumber(ca.priorBi1Consumed || 0)}</code> ·
            ${Number(ca.pluriempleoGrossUsed || 0) > 0 ? `Pluriempleo Art. 9: <code>$${formatNumber(ca.pluriempleoGrossUsed)}</code> · ` : ''}
            Cupo SIPA rest.: <code>$${formatNumber(ca.remainingMaxCapSipaAfter || 0)}</code> ·
            Detrac. disp. mes: <code>$${formatNumber(ca.remainingDetractionAfter || 0)}</code>
          </div>`
        : '';
      basisBox.innerHTML = `
        <strong>Bases Imponibles F.931 (ARCA):</strong>
        BI 1 (Aportes SIPA): <code>$${formatNumber(b.baseImponible1 || 0)}</code> ·
        BI 2 (Contrib. SIPA): <code>$${formatNumber(b.baseImponible2 || 0)}</code> ·
        BI 4 (Obra Social): <code>$${formatNumber(b.baseImponible4 || 0)}</code> ·
        BI 8 (OS Contrib. s/ tope): <code>$${formatNumber(b.baseImponible8 !== undefined ? b.baseImponible8 : (b.baseImponible4 || 0))}</code> ·
        BI 9 (LRT/ART): <code>$${formatNumber(b.baseImponible9 || 0)}</code> ·
        Detracción aplicada: <code>$${formatNumber(b.detractionAmount || 0)}</code> ·
        BI 10 (SIPA c/ detrac.): <code>$${formatNumber(b.baseImponible10 || 0)}</code>
        ${capHtml}
      `;
    }

    // Botón explícito "Aplicar y Guardar Recibo Real" (solo períodos abiertos)
    const persistBtn = document.getElementById('btn-sim-persist-real');
    if (persistBtn) {
      if (data.canPersist === true) {
        persistBtn.classList.remove('d-none');
      } else {
        persistBtn.classList.add('d-none');
      }
    }
  }

  async persistSimulatedPaySlipReal() {
    const state = this._simState;
    const data = state?.lastData;
    if (!state?.periodId || !state?.employeeId || !data?.canPersist) {
      showToast('No es posible persistir un recibo en una liquidación cerrada', 'warning');
      return;
    }

    const drafts = state.draftNovelties || [];
    const hasWhatIf = drafts.length > 0 || state.workedDaysOverride !== null;
    const confirmMsg = hasWhatIf
      ? `Se guardarán ${drafts.length} novedad(es) What-If en el período abierto y se emitirá/actualizará el Recibo Real del colaborador ${data.employee?.lastName || ''}. ¿Desea confirmar?`
      : `Se calculará y guardará el Recibo Real en el período abierto para ${data.employee?.lastName || ''}. ¿Desea confirmar?`;

    if (!window.confirm(confirmMsg)) return;

    const btn = document.getElementById('btn-sim-persist-real');
    if (btn) btn.disabled = true;

    try {
      // Si hay ajustes What-If, guardarlos primero vía batchPeriodNovelties
      if (drafts.length > 0) {
        const catalog = state.conceptsCatalog || [];
        const byCode = new Map(catalog.map((c) => [String(c.code).toUpperCase(), c]));
        const itemsToSave = [];
        for (const d of drafts) {
          const concept = byCode.get(String(d.conceptCode).toUpperCase());
          if (!concept) continue;
          itemsToSave.push({
            employeeId: state.employeeId,
            conceptId: concept.id,
            units: d.units,
            amount: d.amount,
            notes: d.notes || 'Aplicado desde Simulador Recibo en Vivo',
          });
        }
        if (itemsToSave.length > 0) {
          await apiRequest(`/payroll/periods/${state.periodId}/novelties/batch`, {
            method: 'POST',
            body: JSON.stringify({ items: itemsToSave }),
          });
        }
      }

      const calcRes = await apiRequest(
        `/payroll/periods/${state.periodId}/calculate-single/${state.employeeId}`,
        { method: 'POST' }
      );

      const slipId = calcRes.data?.paySlipId;
      if (slipId && state.workedDaysOverride !== null && state.workedDaysOverride !== undefined) {
        await apiRequest(`/payroll/slips/${slipId}/worked-days`, {
          method: 'PATCH',
          body: JSON.stringify({ workedDays: Number(state.workedDaysOverride) }),
        });
      }

      showToast('Recibo real generado y guardado exitosamente', 'success');
      state.draftNovelties = [];
      state.workedDaysOverride = null;
      this.renderWhatIfChips();
      getBootstrapModal(document.getElementById('modal-simulate-payslip'))?.hide();

      // Refrescar tabla de novedades si está activa
      if (typeof this.refreshNovNoPersEmpTable === 'function') {
        const nPeriod = document.getElementById('nov-nopers-emp-period-select')?.value;
        const nEmp = document.getElementById('nov-nopers-emp-select')?.value;
        if (nPeriod && nEmp) this.refreshNovNoPersEmpTable(nPeriod, nEmp);
      }
    } catch (err) {
      showToast(err.message || 'Error al persistir el recibo real', 'danger');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  printSimulatedPaySlipDraftA4() {
    const data = this._simState?.lastData;
    if (!data) {
      showToast('Ejecute una simulación primero para imprimir el borrador', 'warning');
      return;
    }

    const company = this.activeCompany || {};
    const emp = data.employee || {};
    const per = data.period || {};
    const sum = data.summary || {};
    const items = data.items || [];
    const contribs = data.employerContribItems || [];

    const rowsHtml = items
      .map((it) => {
        const t = String(it.type || '').toUpperCase();
        const isRem = t === 'REMUNERATIVE';
        const isNonRem = t === 'NON_REMUNERATIVE';
        const isDed = t === 'DEDUCTION';
        return `
          <tr>
            <td style="font-family: monospace;">${escapeHtml(it.conceptCode)}</td>
            <td>${escapeHtml(it.conceptName)}</td>
            <td style="text-align:center;">${it.units !== null && it.units !== undefined ? escapeHtml(`${formatNumber(it.units)} ${it.unitLabel || ''}`.trim()) : '-'}</td>
            <td style="text-align:right;">${isRem ? `$${escapeHtml(formatNumber(it.amount))}` : '-'}</td>
            <td style="text-align:right;">${isNonRem ? `$${escapeHtml(formatNumber(it.amount))}` : '-'}</td>
            <td style="text-align:right;">${isDed ? `$${escapeHtml(formatNumber(it.amount))}` : '-'}</td>
          </tr>
        `;
      })
      .join('');

    const contribRowsHtml = contribs
      .map(
        (c) => `
        <tr>
          <td style="font-family: monospace;">${escapeHtml(c.conceptCode)}</td>
          <td>${escapeHtml(c.conceptName || c.shortName || c.name || '')}</td>
          <td style="text-align:right;">$${escapeHtml(formatNumber(c.baseAmount || 0))}</td>
          <td style="text-align:right;">${c.ratePct > 0 ? `${escapeHtml(formatNumber(c.ratePct))}%` : 'Fijo'}</td>
          <td style="text-align:right;">$${escapeHtml(formatNumber(c.amount || 0))}</td>
        </tr>
      `
      )
      .join('');

    const printWin = window.open('', '_blank', 'width=960,height=800');
    if (!printWin) {
      showToast('Habilite las ventanas emergentes para imprimir el borrador A4', 'warning');
      return;
    }

    printWin.document.write(`
      <!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="UTF-8" />
        <title>Borrador Simulación - ${escapeHtml(emp.lastName || '')}, ${escapeHtml(emp.firstName || '')}</title>
        <style>
          @page { size: A4; margin: 14mm; }
          body { font-family: Arial, Helvetica, sans-serif; color: #1e293b; font-size: 11px; margin: 0; position: relative; }
          .watermark {
            position: fixed; top: 38%; left: 8%; width: 84%; text-align: center;
            font-size: 38px; font-weight: 800; color: rgba(220, 38, 38, 0.14);
            transform: rotate(-32deg); pointer-events: none; z-index: 9999;
            border: 4px dashed rgba(220, 38, 38, 0.18); padding: 12px;
          }
          .legal-banner { background: #fef3c7; border: 1px solid #f59e0b; padding: 6px 10px; font-weight: bold; text-align: center; margin-bottom: 10px; font-size: 10px; }
          .header-box { border: 1px solid #94a3b8; padding: 8px 10px; margin-bottom: 10px; display: flex; justify-content: space-between; }
          h2 { margin: 0 0 4px 0; font-size: 14px; }
          h3 { margin: 12px 0 4px 0; font-size: 12px; background: #f1f5f9; padding: 4px 8px; border-left: 3px solid #0d9488; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
          th, td { border: 1px solid #cbd5e1; padding: 4px 6px; }
          th { background: #f8fafc; font-weight: bold; }
          .totals-grid { display: flex; gap: 8px; margin-top: 8px; }
          .tot-card { flex: 1; border: 1px solid #cbd5e1; padding: 6px; text-align: right; background: #f8fafc; }
          .tot-net { border-color: #0d9488; background: #f0fdfa; }
          .footer-note { margin-top: 12px; font-size: 9px; color: #475569; border-top: 1px solid #cbd5e1; padding-top: 6px; }
        </style>
      </head>
      <body>
        <div class="watermark">BORRADOR / SIMULACIÓN<br/>SIN EFECTO LIBERATORIO</div>
        <div class="legal-banner">${escapeHtml(data.legalDisclaimer || 'BORRADOR PROVISORIO SIN EFECTO LIBERATORIO (ARTS. 138-142 Y 260 LCT)')}</div>
        <div class="header-box">
          <div>
            <h2>${escapeHtml(company.name || company.businessName || 'Empresa Activa')}</h2>
            <div>CUIT Empleador: ${escapeHtml(formatCuit(company.cuit || ''))}</div>
            <div>Liquidación: <strong>${escapeHtml(per.settlementName || `${per.month}/${per.year}`)}</strong> (${escapeHtml(per.status || '')})</div>
          </div>
          <div style="text-align:right;">
            <div><strong>Legajo ${escapeHtml(emp.fileNumber || '-')}</strong> — ${escapeHtml(emp.lastName || '')}, ${escapeHtml(emp.firstName || '')}</div>
            <div>CUIL: ${escapeHtml(formatCuit(emp.cuil || ''))}</div>
            <div>Sector: ${escapeHtml(emp.departmentName || '-')} | Fecha sim.: ${escapeHtml(new Date(data.simulatedAt).toLocaleString('es-AR'))}</div>
          </div>
        </div>

        <h3>Sección 1 — Conceptos Calculados (Borrador en Memoria)</h3>
        <table>
          <thead>
            <tr>
              <th>Cód.</th><th>Concepto</th><th>Unid.</th>
              <th style="text-align:right;">Remunerativo</th>
              <th style="text-align:right;">No Remun.</th>
              <th style="text-align:right;">Retención</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>

        <div class="totals-grid">
          <div class="tot-card"><div>Total Remunerativo</div><strong>$${escapeHtml(formatNumber(sum.remunerativeSalary || 0))}</strong></div>
          <div class="tot-card"><div>Total No Remunerativo</div><strong>$${escapeHtml(formatNumber(sum.nonRemunerative || 0))}</strong></div>
          <div class="tot-card"><div>Total Retenciones</div><strong>$${escapeHtml(formatNumber(sum.totalDeductions || 0))}</strong></div>
          <div class="tot-card tot-net"><div>NETO PROVISORIO</div><strong>$${escapeHtml(formatNumber(sum.netSalary || 0))}</strong></div>
        </div>
        <div style="margin-top:4px;font-size:10px;"><em>Son: ${escapeHtml(sum.netSalaryWords || '')}</em></div>

        <h3>Sección 2 — Contribuciones Patronales y Costo Laboral (Art. 140 inc. j LCT)</h3>
        <table>
          <thead>
            <tr>
              <th>Cód.</th><th>Subsistema Patronal</th>
              <th style="text-align:right;">Base Imponible</th>
              <th style="text-align:right;">Alícuota</th>
              <th style="text-align:right;">Importe</th>
            </tr>
          </thead>
          <tbody>${contribRowsHtml}</tbody>
        </table>
        <div style="text-align:right;font-weight:bold;">
          Total Contribuciones Patronales: $${escapeHtml(formatNumber(sum.totalEmployerContrib || 0))} | Costo Laboral Total: $${escapeHtml(formatNumber(sum.totalLaborCost || 0))}
        </div>

        <div class="footer-note">
          Documento provisorio emitido únicamente con fines de simulación en memoria. Carece de numeración legal y validez liberatoria de pago (Arts. 138, 140, 141, 142 y 260 LCT).
        </div>
      </body>
      </html>
    `);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => {
      try {
        printWin.print();
      } catch {}
    }, 250);
  }

  // -------------------------------------------------------------------------
  // DEPURADOR DE FÓRMULAS EN EDITOR DE CONCEPTOS (#modal-concept-form)
  // -------------------------------------------------------------------------

  async populateFormulaDebuggerSelects() {
    this.setupSimulatorAndDebugger();

    const resultBox = document.getElementById('debug-formula-result-box');
    if (resultBox) resultBox.classList.add('d-none');

    const empSelect = document.getElementById('debug-formula-employee');
    const periodSelect = document.getElementById('debug-formula-period');

    try {
      const [employees, periods] = await Promise.all([
        typeof this.fetchActiveEmployees === 'function'
          ? this.fetchActiveEmployees()
          : apiRequest('/employees?status=ACTIVE&limit=5000').then((r) => r.data || []),
        this.ensureSimulatorPeriodsLoaded(),
      ]);

      if (empSelect) {
        const prev = empSelect.value;
        empSelect.innerHTML =
          '<option value="">Seleccione un colaborador...</option>' +
          employees
            .map(
              (e) =>
                `<option value="${escapeHtml(e.id)}" ${e.id === prev ? 'selected' : ''}>${escapeHtml(e.fileNumber)} - ${escapeHtml(e.lastName)}, ${escapeHtml(e.firstName)}</option>`
            )
            .join('');
      }

      if (periodSelect) {
        const prevP = periodSelect.value;
        periodSelect.innerHTML =
          '<option value="">Período activo / actual</option>' +
          periods
            .map(
              (p) =>
                `<option value="${escapeHtml(p.id)}" ${p.id === prevP ? 'selected' : ''}>${escapeHtml(p.settlementName || `${p.month}/${p.year}`)}${p.status === 'CLOSED' ? ' [Cerrada]' : ''}</option>`
            )
            .join('');
      }
    } catch {
      // Silencioso si no hay empleados cargados todavía
    }
  }

  async runConceptFormulaDebugger() {
    const employeeId = document.getElementById('debug-formula-employee')?.value;
    if (!employeeId) {
      showToast('Seleccione un colaborador real para probar la fórmula', 'warning');
      return;
    }

    const formula = document.getElementById('concept-input-formula')?.value?.trim() || '';
    const conceptCode = document.getElementById('concept-input-code')?.value?.trim() || '';
    const conceptName = document.getElementById('concept-input-name')?.value?.trim() || '';
    const type = document.getElementById('concept-input-type')?.value || 'REMUNERATIVE';
    const calculationType = document.getElementById('concept-input-calc-type')?.value || 'FORMULA';
    const matrixId = document.getElementById('concept-select-matrix')?.value || null;
    const periodId = document.getElementById('debug-formula-period')?.value || null;
    const unitsRaw = document.getElementById('debug-formula-units')?.value;
    const amountRaw = document.getElementById('debug-formula-amount')?.value;

    const testUnits =
      unitsRaw !== undefined && unitsRaw !== null && String(unitsRaw).trim() !== ''
        ? Number(unitsRaw)
        : null;
    const testAmount =
      amountRaw !== undefined && amountRaw !== null && String(amountRaw).trim() !== ''
        ? Number(amountRaw)
        : null;

    const spinner = document.getElementById('debug-formula-spinner');
    const resultBox = document.getElementById('debug-formula-result-box');
    if (spinner) spinner.classList.remove('d-none');

    try {
      const codeDigits = parseInt(String(conceptCode).replace(/\D/g, ''), 10);
      const calculationOrder = Number.isNaN(codeDigits) ? null : codeDigits;

      const res = await apiRequest('/payroll/concepts/debug-formula', {
        method: 'POST',
        body: JSON.stringify({
          formula,
          conceptCode,
          conceptName,
          type,
          calculationType,
          calculationOrder,
          matrixId,
          employeeId,
          periodId,
          testUnits,
          testAmount,
        }),
      });

      const d = res.data;
      if (resultBox) resultBox.classList.remove('d-none');

      document.getElementById('debug-formula-result-value').textContent = `$${formatNumber(d.result || 0)}`;
      document.getElementById('debug-formula-expr-substituted').textContent = d.substitutedExpression || '0';
      document.getElementById('debug-formula-precalc-info').textContent =
        `${d.employee?.fullName || '-'} · ${d.period?.settlementName || '-'} · ${d.precalculatedCount || 0} conceptos previos evaluados (Remun. $${formatNumber(d.precalculatedSummary?.totalRemunerative || 0)})`;

      const tokensTbody = document.getElementById('debug-formula-tokens-tbody');
      const tokens = d.tokensTrace || [];
      if (tokensTbody) {
        if (tokens.length === 0) {
          tokensTbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted small py-2">La fórmula no utiliza tokens [VARIABLE] o conceptos previos.</td></tr>';
        } else {
          tokensTbody.innerHTML = tokens
            .map((t) => {
              const valFormatted =
                typeof t.value === 'number' ? `$${formatNumber(t.value)}` : String(t.value ?? '-');
              return `
                <tr>
                  <td><code class="text-purple">${escapeHtml(t.token)}</code></td>
                  <td><span class="badge bg-secondary-lt">${escapeHtml(t.category || '-')}</span></td>
                  <td class="text-end font-monospace">${escapeHtml(valFormatted)}</td>
                  <td class="small text-muted">${escapeHtml(t.detail || '')}</td>
                </tr>
              `;
            })
            .join('');
        }
      }

      const stepsBox = document.getElementById('debug-formula-steps-box');
      const stepsList = document.getElementById('debug-formula-steps-list');
      const steps = d.functionSteps || [];
      if (stepsBox && stepsList) {
        if (steps.length === 0) {
          stepsBox.classList.add('d-none');
          stepsList.innerHTML = '';
        } else {
          stepsBox.classList.remove('d-none');
          stepsList.innerHTML = steps
            .map(
              (s) =>
                `<li class="mb-1"><strong>Paso ${escapeHtml(String(s.step))} [${escapeHtml(s.fn)}]:</strong> <code>${escapeHtml(s.rawCall)}</code> → ${escapeHtml(s.detail || '')} = <strong class="font-monospace">${escapeHtml(String(s.result))}</strong></li>`
            )
            .join('');
        }
      }

      const hintsEl = document.getElementById('debug-formula-legal-hints');
      if (hintsEl) {
        const hints = d.legalHints || [];
        const errors = d.validation?.errors || [];
        if (errors.length > 0) {
          hintsEl.className = 'alert alert-danger py-2 px-3 small mb-0';
          hintsEl.innerHTML = `<strong>Advertencia de validación:</strong> ${errors.map((e) => escapeHtml(e)).join('; ')}`;
          hintsEl.classList.remove('d-none');
        } else if (hints.length > 0) {
          hintsEl.className = 'alert alert-info py-2 px-3 small mb-0';
          hintsEl.innerHTML = hints.map((h) => `<div><i class="ti ti-scale me-1"></i>${escapeHtml(h)}</div>`).join('');
          hintsEl.classList.remove('d-none');
        } else {
          hintsEl.classList.add('d-none');
        }
      }
    } catch (err) {
      showToast(err.message || 'Error al evaluar la fórmula con el legajo', 'danger');
    } finally {
      if (spinner) spinner.classList.add('d-none');
    }
  }
}

export function registerPayrollSimulatorMethods(proto) {
  const descriptors = Object.getOwnPropertyDescriptors(MixinMethods.prototype);
  delete descriptors.constructor;
  Object.defineProperties(proto, descriptors);
}
