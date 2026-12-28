import { apiRequest, apiRequestBlob, storage, showToast } from '../../api.js?v=2.3';
import { escapeHtml, getBootstrapModal, formatCuit } from '../../utils/helpers.js?v=helpers-2.1';
import { ensureXlsx } from '../../utils/lazyVendor.js?v=lazy-1.0';

function fmtMoney(val) {
  const num = Number(val || 0);
  const abs = Math.abs(num).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return num < -0.009 ? `-$${abs}` : `$${abs}`;
}

function sanitizeExcelText(value) {
  const s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) {
    return `'${s}`;
  }
  return s;
}

function getTodayIsoLocal() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

class MixinMethods {
  setupBankAccreditationModal() {
    if (this._bankAccBound) return;
    this._bankAccBound = true;
    this._bankAccCtx = null;
    this._bankAccData = null;
    this._bankAccManuallyExcluded = new Set();
    this._bankAccSelectedPeriodIds = null;
    this._bankAccLastDownloadedBatch = null;
    this._bankAccSearchTimer = null;

    document.getElementById('btn-bank-acc-reload')?.addEventListener('click', () => this.loadBankAccreditationPreview());
    document.getElementById('bank-acc-channel')?.addEventListener('change', () => this.loadBankAccreditationPreview());
    document.getElementById('bank-acc-date')?.addEventListener('change', () => this.loadBankAccreditationPreview());
    document.getElementById('bank-acc-concept')?.addEventListener('change', () => this.loadBankAccreditationPreview());
    document.getElementById('bank-acc-dest-filter')?.addEventListener('change', () => this.loadBankAccreditationPreview());
    document.getElementById('bank-acc-allow-cvu')?.addEventListener('change', () => this.loadBankAccreditationPreview());

    document.getElementById('bank-acc-confirm-open-period')?.addEventListener('change', () => {
      this._syncBankAccDownloadButtonState();
    });

    document.getElementById('bank-acc-search-input')?.addEventListener('input', () => {
      clearTimeout(this._bankAccSearchTimer);
      this._bankAccSearchTimer = setTimeout(() => {
        if (this._bankAccData) {
          this._renderBankAccTables(this._bankAccData);
        }
      }, 200);
    });

    document.getElementById('bank-acc-settlements-list')?.addEventListener('change', (e) => {
      const cb = e.target.closest('.bank-acc-settlement-chk');
      if (!cb) return;
      const checked = Array.from(document.querySelectorAll('.bank-acc-settlement-chk:checked')).map((el) => el.value);
      this._bankAccSelectedPeriodIds = checked;
      if (checked.length > 0) {
        this.loadBankAccreditationPreview();
      }
    });

    document.getElementById('bank-acc-tbody-ready')?.addEventListener('change', (e) => {
      const cb = e.target.closest('.bank-acc-include-chk');
      if (!cb) return;
      const empId = cb.dataset.employeeId;
      if (!empId) return;
      if (!cb.checked) this._bankAccManuallyExcluded.add(empId);
      else this._bankAccManuallyExcluded.delete(empId);
      this.loadBankAccreditationPreview();
    });

    document.getElementById('bank-acc-tbody-excluded')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-bank-acc-restore-emp');
      if (!btn) return;
      const empId = btn.dataset.employeeId;
      if (!empId) return;
      this._bankAccManuallyExcluded.delete(empId);
      this.loadBankAccreditationPreview();
    });

    document.getElementById('btn-bank-acc-download-txt')?.addEventListener('click', () => this.downloadBankAccreditationTxt());
    document.getElementById('btn-bank-acc-export-excel')?.addEventListener('click', () => this.exportBankAccreditationExcel());
    document.getElementById('btn-bank-acc-print-a4')?.addEventListener('click', () => this.printBankAccreditationA4());
  }

  openBankAccreditationModal({ scope = 'PAYROLL_PERIOD', id, label = '' }) {
    if (!id) {
      showToast('Seleccione una liquidación o período válido para acreditar haberes.', 'warning');
      return;
    }
    this.setupBankAccreditationModal();

    this._bankAccCtx = { scope, id, label };
    this._bankAccData = null;
    this._bankAccManuallyExcluded = new Set();
    this._bankAccSelectedPeriodIds = null;
    this._bankAccLastDownloadedBatch = null;

    const dateEl = document.getElementById('bank-acc-date');
    if (dateEl && !dateEl.value) dateEl.value = getTodayIsoLocal();

    const openChk = document.getElementById('bank-acc-confirm-open-period');
    if (openChk) openChk.checked = false;

    const searchEl = document.getElementById('bank-acc-search-input');
    if (searchEl) searchEl.value = '';

    const titleEl = document.getElementById('bank-acc-modal-title');
    if (titleEl) {
      titleEl.textContent = label
        ? `Acreditación Bancaria — ${label}`
        : 'Acreditación Bancaria de Haberes';
    }

    const modalEl = document.getElementById('modal-bank-accreditation');
    getBootstrapModal(modalEl)?.show();
    this.loadBankAccreditationPreview();
  }

  _collectBankAccreditationPayload({ includeCompanyBankInputs = true } = {}) {
    const ctx = this._bankAccCtx || {};
    const channel = document.getElementById('bank-acc-channel')?.value || 'INTERBANKING';
    const accDate = document.getElementById('bank-acc-date')?.value || getTodayIsoLocal();
    const concept = document.getElementById('bank-acc-concept')?.value || 'HAB';
    const destFilter = document.getElementById('bank-acc-dest-filter')?.value || 'ALL';
    const allowCvu = Boolean(document.getElementById('bank-acc-allow-cvu')?.checked);

    const payload = {
      scope: ctx.scope || 'PAYROLL_PERIOD',
      periodId: ctx.scope === 'PAYROLL_PERIOD' ? ctx.id : null,
      fiscalPeriodId: ctx.scope === 'FISCAL_PERIOD' ? ctx.id : null,
      selectedPeriodIds: Array.isArray(this._bankAccSelectedPeriodIds) ? this._bankAccSelectedPeriodIds : [],
      bankChannel: channel,
      accreditationDate: accDate,
      paymentConcept: concept,
      destinationBankFilter: destFilter,
      allowCvu,
      excludedEmployeeIds: [...this._bankAccManuallyExcluded],
    };

    if (includeCompanyBankInputs) {
      const bankCbuEl = document.getElementById('bank-acc-company-cbu');
      const bankAcctEl = document.getElementById('bank-acc-company-account');
      const bankBranchEl = document.getElementById('bank-acc-company-branch');
      const bankAgreeEl = document.getElementById('bank-acc-company-agreement');
      const bankNameEl = document.getElementById('bank-acc-company-bankname');
      // Solo enviamos overrides si el modal ya cargó una primera vez
      if (this._bankAccData) {
        payload.companyBankParams = {
          bankCbu: bankCbuEl?.value?.trim() || '',
          bankAccountNumber: bankAcctEl?.value?.trim() || '',
          bankBranchCode: bankBranchEl?.value?.trim() || '',
          bankAgreementCode: bankAgreeEl?.value?.trim() || '',
          bankName: bankNameEl?.value?.trim() || '',
        };
      }
    }

    return payload;
  }

  async loadBankAccreditationPreview() {
    if (!this._bankAccCtx?.id) return;
    if (this._bankAccAbortController) {
      try {
        this._bankAccAbortController.abort();
      } catch (_) {}
    }
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    this._bankAccAbortController = controller;

    const loadingEl = document.getElementById('bank-acc-loading');
    const contentEl = document.getElementById('bank-acc-content');
    if (loadingEl) loadingEl.classList.remove('d-none');
    if (contentEl) contentEl.classList.add('d-none');

    try {
      const payload = this._collectBankAccreditationPayload({ includeCompanyBankInputs: true });
      const res = await apiRequest('/payroll/bank-accreditation/preview', {
        method: 'POST',
        body: payload,
        ...(controller ? { signal: controller.signal } : {}),
      });
      const data = res?.data || res;
      this._bankAccData = data;
      this.renderBankAccreditationPreview(data);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      showToast(err.message || 'No se pudo previsualizar el lote bancario', 'danger');
    } finally {
      if (!controller || this._bankAccAbortController === controller) {
        if (loadingEl) loadingEl.classList.add('d-none');
        if (contentEl) contentEl.classList.remove('d-none');
      }
    }
  }

  renderBankAccreditationPreview(data) {
    if (!data) return;
    const { meta, company, summary, legalAlerts, destinationBanksAvailable = [], previousBatches = [] } = data;

    // Sincronizar campos editables de empresa y controles
    const setValIfUnsetOrFresh = (id, value) => {
      const el = document.getElementById(id);
      if (el && (document.activeElement !== el)) {
        el.value = value ?? '';
      }
    };
    setValIfUnsetOrFresh('bank-acc-company-cbu', company.bankCbu || '');
    setValIfUnsetOrFresh('bank-acc-company-account', company.bankAccountNumber || '');
    setValIfUnsetOrFresh('bank-acc-company-branch', company.bankBranchCode || '');
    setValIfUnsetOrFresh('bank-acc-company-agreement', company.bankAgreementCode || '');
    setValIfUnsetOrFresh('bank-acc-company-bankname', company.bankName || company.originBankName || '');
    setValIfUnsetOrFresh('bank-acc-date', meta.accreditationDate || getTodayIsoLocal());
    setValIfUnsetOrFresh('bank-acc-concept', meta.paymentConcept || 'HAB');
    setValIfUnsetOrFresh('bank-acc-sequence', meta.suggestedSequenceNumber || 1);

    // Poblar selector de banco destino preservando selección
    const destFilterEl = document.getElementById('bank-acc-dest-filter');
    if (destFilterEl) {
      const currentVal = meta.destinationBankFilter || 'ALL';
      const opts = ['<option value="ALL">Todos los bancos</option>'];
      if (company.originBankCode) {
        opts.push(
          `<option value="${escapeHtml(company.originBankCode)}">Solo banco propio (${escapeHtml(company.originBankCode)} - ${escapeHtml(company.originBankName || 'Propio')})</option>`,
          `<option value="OTHER_THAN:${escapeHtml(company.originBankCode)}">Otros bancos (≠ ${escapeHtml(company.originBankCode)} p/ Interbanking)</option>`
        );
      }
      for (const b of destinationBanksAvailable) {
        if (b.code !== company.originBankCode) {
          opts.push(`<option value="${escapeHtml(b.code)}">${escapeHtml(b.code)} — ${escapeHtml(b.name)}</option>`);
        }
      }
      destFilterEl.innerHTML = opts.join('');
      destFilterEl.value = currentVal;
    }

    // Selector de liquidaciones a consolidar en scope FISCAL_PERIOD
    const settlementsWrap = document.getElementById('bank-acc-settlements-wrap');
    const settlementsList = document.getElementById('bank-acc-settlements-list');
    if (settlementsWrap && settlementsList) {
      if (meta.scope === 'FISCAL_PERIOD' && Array.isArray(meta.availableSettlements) && meta.availableSettlements.length > 0) {
        settlementsWrap.classList.remove('d-none');
        settlementsList.innerHTML = meta.availableSettlements
          .map(
            (s) => `
            <label class="form-check form-check-inline mb-0 small border rounded px-2 py-1 bg-white">
              <input class="form-check-input bank-acc-settlement-chk" type="checkbox" value="${escapeHtml(s.id)}" ${s.selected ? 'checked' : ''} ${s.paySlipsCount === 0 ? 'disabled' : ''}>
              <span class="form-check-label">${escapeHtml(s.settlementName)} <span class="text-muted">(${s.paySlipsCount} rec. / ${fmtMoney(s.totalNet)})</span></span>
            </label>
          `
          )
          .join('');
      } else {
        settlementsWrap.classList.add('d-none');
        settlementsList.innerHTML = '';
      }
    }

    // Subtítulo contextual
    const subEl = document.getElementById('bank-acc-modal-subtitle');
    if (subEl) {
      subEl.textContent = `${meta.periodLabel} • ${meta.channelSpec?.label || meta.bankChannel} • ${meta.channelSpec?.description || ''}`;
    }

    // Alertas legales / operativas
    const alertsContainer = document.getElementById('bank-acc-alerts-container');
    if (alertsContainer) {
      const alerts = [];
      if (legalAlerts.hasPreviousBatches) {
        const lastB = previousBatches[0];
        alerts.push({
          type: 'danger',
          icon: 'ti-alert-octagon',
          text: `ALERTA ANTI-DOBLE PAGO: Ya existen ${legalAlerts.previousBatchesCount} lote(s) emitido(s) para esta liquidación/período (último: ${lastB.bankChannel} por ${fmtMoney(lastB.totalNetAmount)} el ${new Date(lastB.createdAt).toLocaleString('es-AR')}). Verificá el historial antes de reenviar al banco.`,
        });
      }
      if (legalAlerts.hasNegativeNet) {
        alerts.push({
          type: 'danger',
          icon: 'ti-coin-off',
          text: 'Existen recibos con neto NEGATIVO excluidos del archivo. Revisá esas liquidaciones antes de aprobar el lote.',
        });
      }
      if (legalAlerts.hasDuplicateCbus) {
        alerts.push({
          type: 'danger',
          icon: 'ti-copy-off',
          text: `CBU DUPLICADA DETECTADA (${legalAlerts.duplicateCbus.join(', ')}): Se excluyeron los legajos en colisión para prevenir pagos duplicados a una misma cuenta.`,
        });
      }
      if (legalAlerts.companyBankMissing || legalAlerts.companyCbuInvalid) {
        alerts.push({
          type: 'warning',
          icon: 'ti-building-bank',
          text: legalAlerts.companyCbuInvalid
            ? 'La CBU de la empresa ordenante es inválida según dígito verificador BCRA Com. "A" 2622.'
            : 'Completá la CBU (22 dígitos) o el N° de Cuenta Débito de la empresa ordenante para habilitar la emisión del TXT.',
        });
      }
      if (legalAlerts.cvuBlockedCount > 0) {
        alerts.push({
          type: 'warning',
          icon: 'ti-scale',
          text: `${legalAlerts.cvuBlockedCount} colaborador(es) poseen CVU (000...). Según Art. 124 LCT (sustituido por Art. 35 Ley 27.802) y Ley 26.590, las remuneraciones deben acreditarse en Cuenta Sueldo bancaria (CBU); quedaron excluidos por defecto.`,
        });
      }
      if (legalAlerts.isAfterLegalDeadline || legalAlerts.isAccreditationWeekend) {
        const reasons = [];
        if (legalAlerts.isAfterLegalDeadline) {
          reasons.push(`la fecha supera el 4° día hábil legal (${legalAlerts.lctFourthBusinessDayDisplay}, Art. 128 LCT - mora automática)`);
        }
        if (legalAlerts.isAccreditationWeekend) {
          reasons.push('la fecha seleccionada cae en fin de semana (día inhábil bancario)');
        }
        alerts.push({
          type: 'warning',
          icon: 'ti-calendar-exclamation',
          text: `Control de plazo Art. 128 LCT: ${reasons.join(' y ')}.`,
        });
      }
      if (legalAlerts.requiresEncryptorNotice) {
        alerts.push({
          type: 'info',
          icon: 'ti-shield-lock',
          text: 'Banco Macro (BIE): el archivo se descarga en formato tabular UTF-8 sin BOM. Recordá procesarlo con el aplicativo oficial Encriptador Macro antes de subirlo al homebanking.',
        });
      }

      alertsContainer.innerHTML = alerts
        .map(
          (a) =>
            `<div class="alert alert-${a.type} py-1 px-2 mb-1 small d-flex align-items-start gap-2"><i class="ti ${a.icon} mt-1 flex-shrink-0"></i><div>${escapeHtml(a.text)}</div></div>`
        )
        .join('');
    }

    // Confirmación obligatoria si la liquidación aún está abierta
    const openWrap = document.getElementById('bank-acc-open-confirm-wrap');
    if (openWrap) {
      openWrap.classList.toggle('d-none', !legalAlerts.hasOpenPeriods);
    }

    // KPIs
    const setTxt = (id, txt) => {
      const el = document.getElementById(id);
      if (el) el.textContent = txt;
    };
    setTxt('bank-acc-kpi-total-net', fmtMoney(summary.totalNetAmount));
    setTxt('bank-acc-kpi-total-emps', `${summary.totalEmployees} legajo(s) / ${summary.totalSlips} rec.`);
    setTxt('bank-acc-kpi-ready-net', fmtMoney(summary.readyNetAmount));
    setTxt('bank-acc-kpi-ready-count', `${summary.readyCount} transferencia(s)`);
    setTxt('bank-acc-kpi-excluded-net', fmtMoney(summary.excludedNetAmount));
    setTxt('bank-acc-kpi-excluded-count', `${summary.excludedCount} excluido(s)`);
    setTxt(
      'bank-acc-kpi-reconciliation',
      summary.reconciliationDiffCents === 0 ? 'CUADRA $0,00' : `DESVÍO ${fmtMoney(summary.reconciliationDiffCents / 100)}`
    );
    setTxt('bank-acc-kpi-batches-count', `${previousBatches.length} lote(s) previos`);

    setTxt('bank-acc-badge-ready', String(summary.readyCount));
    setTxt('bank-acc-badge-excluded', String(summary.excludedCount));
    setTxt('bank-acc-badge-banks', String(data.bankBreakdown?.length || 0));
    setTxt('bank-acc-badge-batches', String(previousBatches.length));

    this._renderBankAccTables(data);
    this._syncBankAccDownloadButtonState();
  }

  _syncBankAccDownloadButtonState() {
    const btn = document.getElementById('btn-bank-acc-download-txt');
    if (!btn) return;
    const data = this._bankAccData;
    const openConfirmed = Boolean(document.getElementById('bank-acc-confirm-open-period')?.checked);
    const hasReady = (data?.summary?.readyCount || 0) > 0;
    const openBlocked = Boolean(data?.legalAlerts?.hasOpenPeriods && !openConfirmed);
    const companyBlocked = Boolean(data?.legalAlerts?.companyBankMissing || data?.legalAlerts?.companyCbuInvalid);
    btn.disabled = !data || !hasReady || openBlocked || companyBlocked;
  }

  _renderBankAccTables(data) {
    const searchQ = (document.getElementById('bank-acc-search-input')?.value || '').trim().toLowerCase();
    const matches = (row) => {
      if (!searchQ) return true;
      return [row.fileNumber, row.fullName, row.cuil, row.cbu, row.bankName, row.bankCode]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(searchQ);
    };

    const readyBody = document.getElementById('bank-acc-tbody-ready');
    if (readyBody) {
      const rows = (data.readyRows || []).filter(matches);
      if (rows.length === 0) {
        readyBody.innerHTML = '<tr><td colspan="7" class="text-center py-4 text-muted">No hay legajos válidos para acreditar con los filtros actuales.</td></tr>';
      } else {
        readyBody.innerHTML = rows
          .map((r) => {
            const obs = [];
            if (r.warnings?.includes('CVU_EXCEPTION_LCT')) obs.push('<span class="badge bg-warning-lt text-warning">CVU Excepción</span>');
            if (r.warnings?.includes('CBU_UPDATED_AFTER_CALC')) obs.push('<span class="badge bg-azure-lt text-azure">CBU actualizada en legajo</span>');
            if (r.settlementLabels?.length > 1) obs.push(`<span class="badge bg-purple-lt">${r.settlementLabels.length} liq. consolidadas</span>`);
            return `
              <tr>
                <td class="text-center">
                  <input type="checkbox" class="form-check-input bank-acc-include-chk" data-employee-id="${escapeHtml(r.employeeId)}" checked title="Destildar para excluir temporalmente de este lote" />
                </td>
                <td class="font-monospace small">${escapeHtml(r.fileNumber || '—')}</td>
                <td>
                  <div class="fw-semibold">${escapeHtml(r.fullName)}</div>
                  <div class="small text-muted font-monospace">${escapeHtml(formatCuit(r.cuil) || r.cuil || '—')}</div>
                </td>
                <td><span class="badge bg-teal-lt text-teal">${escapeHtml(r.bankCode || '---')}</span> <span class="small">${escapeHtml(r.bankName)}</span></td>
                <td class="font-monospace small">${escapeHtml(r.cbu)}</td>
                <td class="text-end font-monospace fw-bold text-success">${escapeHtml(fmtMoney(r.netAmount))}</td>
                <td>${obs.join(' ') || '<span class="text-muted small">OK BCRA</span>'}</td>
              </tr>
            `;
          })
          .join('');
      }
    }

    const exclBody = document.getElementById('bank-acc-tbody-excluded');
    if (exclBody) {
      const rows = data.excludedRows || [];
      if (rows.length === 0) {
        exclBody.innerHTML = '<tr><td colspan="6" class="text-center py-4 text-muted">Sin legajos excluidos. El 100% de la nómina está listo para transferir.</td></tr>';
      } else {
        exclBody.innerHTML = rows
          .map(
            (r) => `
            <tr>
              <td class="font-monospace small">${escapeHtml(r.fileNumber || '—')}</td>
              <td>
                <div class="fw-semibold">${escapeHtml(r.fullName)}</div>
                <div class="small text-muted font-monospace">${escapeHtml(formatCuit(r.cuil) || r.cuil || '—')}</div>
              </td>
              <td class="font-monospace small text-muted">${escapeHtml(r.cbu || 'Sin CBU')}</td>
              <td class="text-end font-monospace fw-semibold ${r.netCents < 0 ? 'text-danger' : ''}">${escapeHtml(fmtMoney(r.netAmount))}</td>
              <td class="small">${escapeHtml(r.exclusionReason)}</td>
              <td class="text-center">
                ${
                  r.exclusionCode === 'MANUALLY_EXCLUDED'
                    ? `<button type="button" class="btn btn-xs btn-outline-teal btn-bank-acc-restore-emp" data-employee-id="${escapeHtml(r.employeeId)}">Incluir</button>`
                    : '<span class="text-muted small">—</span>'
                }
              </td>
            </tr>
          `
          )
          .join('');
      }
    }

    const banksBody = document.getElementById('bank-acc-tbody-banks');
    if (banksBody) {
      const banks = data.bankBreakdown || [];
      if (banks.length === 0) {
        banksBody.innerHTML = '<tr><td colspan="5" class="text-center py-4 text-muted">Sin transferencias agrupadas.</td></tr>';
      } else {
        banksBody.innerHTML = banks
          .map(
            (b) => `
            <tr>
              <td class="font-monospace fw-bold">${escapeHtml(b.bankCode)}</td>
              <td>${escapeHtml(b.bankName)}</td>
              <td class="text-center"><span class="badge bg-purple-lt">${b.count}</span></td>
              <td class="text-end font-monospace fw-bold text-success">${escapeHtml(fmtMoney(b.totalAmount))}</td>
              <td class="text-end font-monospace">${Number(b.pctOfReadyNet || 0).toFixed(1)}%</td>
            </tr>
          `
          )
          .join('');
      }
    }

    const batchesBody = document.getElementById('bank-acc-tbody-batches');
    if (batchesBody) {
      const batches = data.previousBatches || [];
      if (batches.length === 0) {
        batchesBody.innerHTML = '<tr><td colspan="7" class="text-center py-4 text-muted">Todavía no se emitieron lotes TXT para esta liquidación/período.</td></tr>';
      } else {
        batchesBody.innerHTML = batches
          .map(
            (b) => `
            <tr>
              <td class="small">${new Date(b.createdAt).toLocaleString('es-AR')}</td>
              <td>
                <div class="fw-semibold small">${escapeHtml(b.bankChannel)}</div>
                <div class="text-muted font-monospace" style="font-size: 0.72rem;">${escapeHtml(b.fileName)}</div>
              </td>
              <td class="text-center font-monospace">#${b.sequenceNumber}</td>
              <td class="small font-monospace">${escapeHtml(b.accreditationDate)}</td>
              <td class="text-center">${b.recordsCount}</td>
              <td class="text-end font-monospace fw-bold">${escapeHtml(fmtMoney(b.totalNetAmount))}</td>
              <td>
                <div class="font-monospace text-muted" style="font-size: 0.7rem;" title="${escapeHtml(b.fileSha256)}">SHA: ${escapeHtml((b.fileSha256 || '').slice(0, 12))}...</div>
                <div class="small">${escapeHtml(b.createdByName || 'Operador')}</div>
              </td>
            </tr>
          `
          )
          .join('');
      }
    }
  }

  async downloadBankAccreditationTxt() {
    const btn = document.getElementById('btn-bank-acc-download-txt');
    const data = this._bankAccData;
    if (!data || !btn || btn.disabled) return;

    const prevHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Generando TXT...';

    try {
      const payload = {
        ...this._collectBankAccreditationPayload({ includeCompanyBankInputs: true }),
        sequenceNumber: Number(document.getElementById('bank-acc-sequence')?.value || 1),
        saveCompanyBankParams: Boolean(document.getElementById('bank-acc-save-company-params')?.checked),
        openPeriodConfirmed: Boolean(document.getElementById('bank-acc-confirm-open-period')?.checked),
        expectedCount: data.summary.readyCount,
        expectedTotalCents: data.summary.readyTotalCents,
      };

      const { blob, headers } = await apiRequestBlob('/payroll/bank-accreditation/export', {
        method: 'POST',
        body: payload,
      });

      const disposition = headers.get('Content-Disposition') || '';
      const fnMatch = /filename="([^"]+)"/i.exec(disposition);
      const fileName = fnMatch ? fnMatch[1] : `HABERES_${payload.bankChannel}.txt`;
      const sha256 = headers.get('X-Batch-Sha256') || '';
      const seq = headers.get('X-Batch-Sequence') || String(payload.sequenceNumber);

      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);

      this._bankAccLastDownloadedBatch = { fileName, sha256, sequenceNumber: seq };
      showToast(`Archivo TXT descargado: ${fileName} (Lote #${seq})`, 'success');

      // Recargar preview para reflejar el nuevo lote en el historial y alerta anti-doble pago
      await this.loadBankAccreditationPreview();
    } catch (err) {
      showToast(err.message || 'No se pudo generar el TXT bancario', 'danger');
    } finally {
      btn.innerHTML = prevHtml;
      this._syncBankAccDownloadButtonState();
    }
  }

  async exportBankAccreditationExcel() {
    const data = this._bankAccData;
    if (!data) {
      showToast('No hay datos previsualizados para exportar.', 'warning');
      return;
    }
    let XLSX;
    try {
      XLSX = await ensureXlsx();
    } catch (err) {
      showToast(err.message || 'La librería SheetJS (XLSX) no está disponible.', 'warning');
      return;
    }

    const { meta, company, summary, readyRows = [], excludedRows = [], bankBreakdown = [] } = data;
    const wb = XLSX.utils.book_new();
    const lastBatchSha = this._bankAccLastDownloadedBatch?.sha256 || data.previousBatches?.[0]?.fileSha256 || 'Pendiente de descarga TXT';

    // Hoja 1: Resumen Tesorería
    const sheet1Rows = [
      ['PLANILLA DE CONTROL TESORERÍA — ACREDITACIÓN BANCARIA DE HABERES (PROP-13)'],
      ['Empresa', sanitizeExcelText(company.legalName), 'CUIT', sanitizeExcelText(formatCuit(company.cuit) || company.cuit)],
      ['Período / Liquidación', sanitizeExcelText(meta.periodLabel), 'Estado', sanitizeExcelText(meta.periodStatusSnapshot)],
      ['Canal Bancario', sanitizeExcelText(meta.channelSpec?.label || meta.bankChannel), 'Fecha Acreditación', sanitizeExcelText(meta.accreditationDate)],
      ['CBU Ordenante', sanitizeExcelText(company.bankCbu || '—'), 'Convenio / Cta', sanitizeExcelText(company.bankAgreementCode || company.bankAccountNumber || '—')],
      ['Hash SHA-256 Último Lote', sanitizeExcelText(lastBatchSha)],
      [],
      ['CONCILIACIÓN CONTABLE', 'Cantidad', 'Importe ($)'],
      ['Neto Total Liquidación', summary.totalEmployees, summary.totalNetAmount],
      ['Neto Lote TXT a Transferir', summary.readyCount, summary.readyNetAmount],
      ['Neto Excluidos / Observados', summary.excludedCount, summary.excludedNetAmount],
      ['Diferencia de Conciliación', 0, summary.reconciliationDiffCents / 100],
      [],
      ['DISTRIBUCIÓN POR ENTIDAD BANCARIA DESTINO'],
      ['Código BCRA', 'Entidad Bancaria', 'Cantidad', 'Importe a Transferir ($)', '% Lote'],
      ...bankBreakdown.map((b) => [b.bankCode, sanitizeExcelText(b.bankName), b.count, b.totalAmount, Number(b.pctOfReadyNet || 0)]),
    ];
    const ws1 = window.XLSX.utils.aoa_to_sheet(sheet1Rows);
    window.XLSX.utils.book_append_sheet(wb, ws1, 'Resumen Tesoreria');

    // Hoja 2: Nómina a Acreditar (CBU estrictamente forzado como texto para evitar notación científica)
    const sheet2Rows = [
      ['Legajo', 'Apellido y Nombre', 'CUIL', 'Banco Destino', 'Tipo de Cuenta', 'CBU (22 dígitos)', 'Neto a Transferir ($)'],
      ...readyRows.map((r) => [
        sanitizeExcelText(r.fileNumber || ''),
        sanitizeExcelText(r.fullName),
        sanitizeExcelText(r.cuil || ''),
        sanitizeExcelText(`${r.bankCode || ''} - ${r.bankName}`),
        sanitizeExcelText(r.bankAccountType || 'CAJA_AHORRO_PESOS'),
        String(r.cbu || ''),
        r.netAmount,
      ]),
    ];
    const ws2 = window.XLSX.utils.aoa_to_sheet(sheet2Rows);
    // Forzar tipo string ('s') en columnas Legajo (A=0), CUIL (C=2) y CBU (F=5) para evitar pérdida de precisión en Excel
    for (let rowIdx = 1; rowIdx <= readyRows.length; rowIdx += 1) {
      [0, 2, 5].forEach((colIdx) => {
        const addr = window.XLSX.utils.encode_cell({ r: rowIdx, c: colIdx });
        if (ws2[addr]) {
          ws2[addr].t = 's';
          ws2[addr].v = String(ws2[addr].v ?? '');
          ws2[addr].z = '@';
        }
      });
    }
    window.XLSX.utils.book_append_sheet(wb, ws2, 'Nomina a Acreditar');

    // Hoja 3: Excluidos y Observaciones
    const sheet3Rows = [
      ['Legajo', 'Apellido y Nombre', 'CUIL', 'CBU Registrada', 'Neto ($)', 'Código Exclusión', 'Motivo / Acción Requerida'],
      ...excludedRows.map((r) => [
        sanitizeExcelText(r.fileNumber || ''),
        sanitizeExcelText(r.fullName),
        sanitizeExcelText(r.cuil || ''),
        String(r.cbu || ''),
        r.netAmount,
        sanitizeExcelText(r.exclusionCode || ''),
        sanitizeExcelText(r.exclusionReason || ''),
      ]),
    ];
    const ws3 = window.XLSX.utils.aoa_to_sheet(sheet3Rows);
    for (let rowIdx = 1; rowIdx <= excludedRows.length; rowIdx += 1) {
      [0, 2, 3].forEach((colIdx) => {
        const addr = window.XLSX.utils.encode_cell({ r: rowIdx, c: colIdx });
        if (ws3[addr]) {
          ws3[addr].t = 's';
          ws3[addr].v = String(ws3[addr].v ?? '');
          ws3[addr].z = '@';
        }
      });
    }
    window.XLSX.utils.book_append_sheet(wb, ws3, 'Excluidos y Alertas');

    const safeLabel = String(meta.periodLabel || 'Periodo').replace(/[^a-zA-Z0-9_-]/g, '_');
    const fileName = `Control_Tesoreria_${meta.bankChannel}_${safeLabel}.xlsx`;
    window.XLSX.writeFile(wb, fileName);
    showToast(`Planilla Excel de Tesorería descargada: ${fileName}`, 'success');
  }

  printBankAccreditationA4() {
    const data = this._bankAccData;
    if (!data) {
      showToast('No hay datos cargados para imprimir.', 'warning');
      return;
    }

    const { meta, company, summary, legalAlerts, readyRows = [], excludedRows = [], bankBreakdown = [] } = data;
    const lastBatch = this._bankAccLastDownloadedBatch || data.previousBatches?.[0] || null;

    const bankRowsHtml = bankBreakdown
      .map(
        (b) =>
          `<tr><td>${escapeHtml(b.bankCode)}</td><td>${escapeHtml(b.bankName)}</td><td style="text-align:center">${b.count}</td><td style="text-align:right">${escapeHtml(fmtMoney(b.totalAmount))}</td><td style="text-align:right">${Number(b.pctOfReadyNet || 0).toFixed(1)}%</td></tr>`
      )
      .join('');

    const readyRowsHtml = readyRows
      .map(
        (r, idx) =>
          `<tr><td>${idx + 1}</td><td>${escapeHtml(r.fileNumber || '—')}</td><td>${escapeHtml(r.fullName)}</td><td>${escapeHtml(formatCuit(r.cuil) || r.cuil || '—')}</td><td>${escapeHtml(r.bankName)}</td><td style="font-family:monospace">${escapeHtml(r.cbu)}</td><td style="text-align:right;font-weight:bold">${escapeHtml(fmtMoney(r.netAmount))}</td></tr>`
      )
      .join('');

    const exclRowsHtml = excludedRows
      .map(
        (r) =>
          `<tr><td>${escapeHtml(r.fileNumber || '—')}</td><td>${escapeHtml(r.fullName)}</td><td style="text-align:right">${escapeHtml(fmtMoney(r.netAmount))}</td><td>${escapeHtml(r.exclusionReason)}</td></tr>`
      )
      .join('');

    const openBanner = legalAlerts.hasOpenPeriods
      ? '<div style="border:2px solid #d97706;background:#fef3c7;color:#92400e;padding:6px 10px;margin-bottom:10px;font-weight:bold;text-align:center">LIQUIDACIÓN ABIERTA — SUJETA A CIERRE DEFINITIVO (Art. 125 / 140 LCT)</div>'
      : '';

    const html = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>Control Tesorería — ${escapeHtml(meta.periodLabel)}</title>
      <style>
        @page { size: A4 portrait; margin: 12mm; }
        body { font-family: Arial, Helvetica, sans-serif; font-size: 10px; color: #1e293b; }
        h2 { color: #0f766e; margin: 0 0 4px; font-size: 15px; }
        h3 { margin: 12px 0 4px; font-size: 11.5px; color: #0f172a; border-bottom: 1px solid #cbd5e1; padding-bottom: 2px; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
        th, td { border: 1px solid #cbd5e1; padding: 4px 6px; vertical-align: top; }
        th { background: #ccfbf1; color: #134e4a; text-align: left; }
        .kpi-box { background: #f8fafc; border: 1px solid #cbd5e1; padding: 8px; margin-bottom: 10px; display: flex; justify-content: space-between; gap: 10px; }
        .sig-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; margin-top: 28px; }
        .sig-box { border-top: 1px solid #334155; padding-top: 4px; text-align: center; font-size: 9.5px; }
      </style>
    </head><body>
      <h2>PLANILLA DE CONTROL DE TESORERÍA — ACREDITACIÓN BANCARIA DE HABERES</h2>
      <div style="margin-bottom:8px;">
        <strong>${escapeHtml(company.legalName)}</strong> (CUIT: ${escapeHtml(formatCuit(company.cuit) || company.cuit)}) &bull;
        Período: <strong>${escapeHtml(meta.periodLabel)}</strong> &bull;
        Canal: <strong>${escapeHtml(meta.channelSpec?.label || meta.bankChannel)}</strong> &bull;
        Fecha Acreditación: <strong>${escapeHtml(meta.accreditationDate)}</strong>
      </div>
      <div style="margin-bottom:8px; font-size:9.5px; color:#475569;">
        Cuenta Ordenante CBU: <span style="font-family:monospace">${escapeHtml(company.bankCbu || '—')}</span> &bull;
        Convenio: ${escapeHtml(company.bankAgreementCode || '—')} &bull;
        Archivo/Hash SHA-256: <span style="font-family:monospace">${escapeHtml(lastBatch ? `${lastBatch.fileName || ''} (${String(lastBatch.fileSha256 || '').slice(0, 16)}...)` : 'Pre-emisión')}</span>
      </div>
      ${openBanner}
      <div class="kpi-box">
        <div><strong>Neto Total Liquidación:</strong><br>${escapeHtml(fmtMoney(summary.totalNetAmount))} (${summary.totalEmployees} leg.)</div>
        <div><strong>Neto Lote TXT a Transferir:</strong><br><span style="color:#15803d;font-weight:bold">${escapeHtml(fmtMoney(summary.readyNetAmount))}</span> (${summary.readyCount} transf.)</div>
        <div><strong>Neto Excluidos:</strong><br><span style="color:#b91c1c;font-weight:bold">${escapeHtml(fmtMoney(summary.excludedNetAmount))}</span> (${summary.excludedCount} excl.)</div>
        <div><strong>Diferencia:</strong><br>${escapeHtml(fmtMoney(summary.reconciliationDiffCents / 100))}</div>
      </div>

      <h3>1. Resumen por Entidad Bancaria Destino</h3>
      <table><thead><tr><th>Cód. BCRA</th><th>Banco</th><th style="text-align:center">Cant.</th><th style="text-align:right">Total ($)</th><th style="text-align:right">%</th></tr></thead>
      <tbody>${bankRowsHtml || '<tr><td colspan="5">Sin transferencias en el lote.</td></tr>'}</tbody></table>

      <h3>2. Nómina Validada a Acreditar (${readyRows.length} transferencias)</h3>
      <table><thead><tr><th>#</th><th>Legajo</th><th>Colaborador</th><th>CUIL</th><th>Banco</th><th>CBU</th><th style="text-align:right">Neto ($)</th></tr></thead>
      <tbody>${readyRowsHtml || '<tr><td colspan="7">Sin registros válidos.</td></tr>'}</tbody></table>

      <h3>3. Legajos Excluidos y Observaciones (${excludedRows.length})</h3>
      <table><thead><tr><th>Legajo</th><th>Colaborador</th><th style="text-align:right">Neto ($)</th><th>Motivo</th></tr></thead>
      <tbody>${exclRowsHtml || '<tr><td colspan="4">Sin legajos excluidos.</td></tr>'}</tbody></table>

      <div class="sig-grid">
        <div class="sig-box">Confeccionó RR.HH. / Liquidación<br><small>Firma y Aclaración</small></div>
        <div class="sig-box">Controló Contaduría / Auditoría<br><small>Firma y Aclaración</small></div>
        <div class="sig-box">Autorizó Tesorería / Gerencia<br><small>Firma y Aclaración</small></div>
      </div>
    </body></html>`;

    const win = window.open('', '_blank', 'width=940,height=740');
    if (!win) {
      showToast('El navegador bloqueó la ventana de impresión.', 'warning');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => { try { win.print(); } catch {} }, 250);
  }
}

export function registerPayrollBankAccreditationMethods(targetPrototype) {
  Object.getOwnPropertyNames(MixinMethods.prototype).forEach((name) => {
    if (name !== 'constructor') {
      targetPrototype[name] = MixinMethods.prototype[name];
    }
  });
}
