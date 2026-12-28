import { apiRequest, showToast } from '../../api.js?v=2.3';
import { ensureXlsx } from '../../utils/lazyVendor.js?v=lazy-1.0';
import { formatNumber, escapeHtml, getBootstrapModal, formatCuit } from '../../utils/helpers.js?v=helpers-2.1';

function getVariancePrefsStorageKey(companyId) {
  return `ps_variance_prefs_${companyId || 'default'}`;
}

function fmtMoney(val) {
  const num = Number(val || 0);
  const abs = Math.abs(num).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return num < -0.009 ? `-$${abs}` : `$${abs}`;
}

function fmtDeltaMoney(val) {
  const num = Number(val || 0);
  const abs = Math.abs(num).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (num > 0.009) return `+$${abs}`;
  if (num < -0.009) return `-$${abs}`;
  return `$${abs}`;
}

function fmtPct(val) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return 'Nuevo';
  const num = Number(val);
  const sign = num > 0 ? '+' : '';
  return `${sign}${num.toFixed(1)}%`;
}

class MixinMethods {
  setupVarianceAuditModal() {
    if (this._varianceAuditBound) return;
    this._varianceAuditBound = true;
    this._varianceAbortCtrl = null;
    this._varianceSearchTimer = null;
    this._activeVarianceData = null;
    this._activeVarianceCtx = null;

    document.getElementById('btn-variance-reload')?.addEventListener('click', () => this.loadVarianceAudit());
    document.getElementById('variance-compare-target')?.addEventListener('change', () => this.loadVarianceAudit());
    document.getElementById('variance-exclude-extraordinary')?.addEventListener('change', () => {
      this._saveVariancePrefs();
      this.loadVarianceAudit();
    });

    ['variance-threshold-pct', 'variance-min-delta', 'variance-deduction-ratio'].forEach((id) => {
      document.getElementById(id)?.addEventListener('change', () => {
        this._saveVariancePrefs();
        this.loadVarianceAudit();
      });
    });

    document.getElementById('variance-search-input')?.addEventListener('input', () => {
      clearTimeout(this._varianceSearchTimer);
      this._varianceSearchTimer = setTimeout(() => {
        if (this._activeVarianceData) {
          this.renderVarianceAudit(this._activeVarianceData);
        }
      }, 250);
    });

    document.getElementById('var-tbody-deviations')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-toggle-var-detail');
      if (!btn) return;
      const empId = btn.dataset.empId;
      const detailRow = document.querySelector(`tr.var-detail-row[data-emp-id="${CSS.escape(empId)}"]`);
      if (detailRow) {
        const willOpen = detailRow.classList.contains('d-none');
        detailRow.classList.toggle('d-none', !willOpen);
        const icon = btn.querySelector('i');
        if (icon) {
          icon.className = willOpen ? 'ti ti-chevron-down' : 'ti ti-chevron-right';
        }
      }
    });

    document.getElementById('btn-variance-export-excel')?.addEventListener('click', () => this.exportVarianceAuditExcel());
    document.getElementById('btn-variance-print-a4')?.addEventListener('click', () => this.printVarianceAuditA4());
  }

  _loadVariancePrefs() {
    try {
      const raw = localStorage.getItem(getVariancePrefsStorageKey(this.activeCompany?.id));
      if (!raw) return {};
      return JSON.parse(raw) || {};
    } catch (_) {
      return {};
    }
  }

  _saveVariancePrefs() {
    try {
      const payload = {
        thresholdPct: Number(document.getElementById('variance-threshold-pct')?.value || 15),
        minDeltaAmount: Number(document.getElementById('variance-min-delta')?.value || 10000),
        deductionRatioPct: Number(document.getElementById('variance-deduction-ratio')?.value || 35),
        excludeExtraordinary: Boolean(document.getElementById('variance-exclude-extraordinary')?.checked),
      };
      localStorage.setItem(getVariancePrefsStorageKey(this.activeCompany?.id), JSON.stringify(payload));
    } catch (_) {
      // Ignorar si storage no está disponible
    }
  }

  openVarianceAuditModal({ scope, id, label = '' }) {
    if (!id) return;
    this.setupVarianceAuditModal();
    this._activeVarianceCtx = { scope, id, label };

    const prefs = this._loadVariancePrefs();
    const thEl = document.getElementById('variance-threshold-pct');
    const minEl = document.getElementById('variance-min-delta');
    const dedEl = document.getElementById('variance-deduction-ratio');
    const exEl = document.getElementById('variance-exclude-extraordinary');
    const exWrap = document.getElementById('variance-exclude-extraordinary-wrap');
    const targetSel = document.getElementById('variance-compare-target');
    const searchEl = document.getElementById('variance-search-input');

    if (thEl) thEl.value = prefs.thresholdPct ?? 15;
    if (minEl) minEl.value = prefs.minDeltaAmount ?? 10000;
    if (dedEl) dedEl.value = prefs.deductionRatioPct ?? 35;
    if (exEl) exEl.checked = prefs.excludeExtraordinary !== undefined ? Boolean(prefs.excludeExtraordinary) : true;
    if (exWrap) exWrap.classList.toggle('d-none', scope !== 'FISCAL_PERIOD');
    if (targetSel) targetSel.innerHTML = '<option value="">Automático (inmediato anterior)</option>';
    if (searchEl) searchEl.value = '';

    const titleEl = document.getElementById('variance-modal-title');
    if (titleEl) {
      titleEl.textContent = `Auditoría Intermensual — ${label || (scope === 'FISCAL_PERIOD' ? 'Período Fiscal' : 'Liquidación')}`;
    }

    const modalEl = document.getElementById('modal-payroll-variance-audit');
    getBootstrapModal(modalEl)?.show();
    this.loadVarianceAudit();
  }

  async loadVarianceAudit() {
    const ctx = this._activeVarianceCtx;
    if (!ctx) return;

    if (this._varianceAbortCtrl) {
      this._varianceAbortCtrl.abort();
    }
    this._varianceAbortCtrl = new AbortController();

    const loadingEl = document.getElementById('variance-loading');
    const contentEl = document.getElementById('variance-content');
    const reloadBtn = document.getElementById('btn-variance-reload');

    if (loadingEl) loadingEl.classList.remove('d-none');
    if (contentEl) contentEl.classList.add('d-none');
    if (reloadBtn) reloadBtn.disabled = true;

    const params = new URLSearchParams({
      thresholdPct: String(Number(document.getElementById('variance-threshold-pct')?.value || 15)),
      minDeltaAmount: String(Number(document.getElementById('variance-min-delta')?.value || 10000)),
      deductionRatioPct: String(Number(document.getElementById('variance-deduction-ratio')?.value || 35)),
      excludeExtraordinary: String(Boolean(document.getElementById('variance-exclude-extraordinary')?.checked ?? true)),
    });

    const compareVal = document.getElementById('variance-compare-target')?.value || '';
    if (compareVal) {
      if (ctx.scope === 'FISCAL_PERIOD') params.set('compareToFiscalPeriodId', compareVal);
      else params.set('compareToPeriodId', compareVal);
    }

    const endpoint =
      ctx.scope === 'FISCAL_PERIOD'
        ? `/payroll/fiscal-periods/${encodeURIComponent(ctx.id)}/variance-audit?${params.toString()}`
        : `/payroll/periods/${encodeURIComponent(ctx.id)}/variance-audit?${params.toString()}`;

    try {
      const res = await apiRequest(endpoint, { signal: this._varianceAbortCtrl.signal });
      this._activeVarianceData = res.data;
      this._syncComparableSelector(res.data);
      this.renderVarianceAudit(res.data);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      showToast(err.message || 'Error al ejecutar la auditoría intermensual', 'danger');
    } finally {
      if (loadingEl) loadingEl.classList.add('d-none');
      if (contentEl) contentEl.classList.remove('d-none');
      if (reloadBtn) reloadBtn.disabled = false;
    }
  }

  _syncComparableSelector(data) {
    const sel = document.getElementById('variance-compare-target');
    if (!sel) return;
    const options = data?.comparableOptions || [];
    const currentSelected = data?.meta?.comparableId || '';

    const htmlOpts = ['<option value="NONE">Sin comparativa (solo anomalías internas)</option>'];
    for (const opt of options) {
      const tag = opt.sameType === false ? ' [otro tipo]' : '';
      htmlOpts.push(
        `<option value="${escapeHtml(opt.id)}" ${opt.id === currentSelected ? 'selected' : ''}>${escapeHtml(opt.label)}${tag} (${opt.slipsCount} rec.)</option>`
      );
    }
    sel.innerHTML = htmlOpts.join('');
    if (!currentSelected && options.length === 0) {
      sel.innerHTML = '<option value="NONE" selected>Sin período anterior disponible</option>';
    }
  }

  renderVarianceAudit(data) {
    if (!data) return;
    const { meta, kpis, criticalAnomalies = [], employeeDeviations = [], omittedAndLeaves = {}, conceptComparison = [] } = data;
    const searchQ = (document.getElementById('variance-search-input')?.value || '').trim().toLowerCase();

    const matchesSearch = (obj, extra = '') => {
      if (!searchQ) return true;
      const hay = [
        obj.fileNumber,
        obj.fullName,
        obj.departmentName,
        obj.conceptCode,
        obj.conceptName,
        obj.title,
        extra,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(searchQ);
    };

    const bannerEl = document.getElementById('variance-info-banner');
    if (bannerEl) {
      const msgs = [];
      if (!meta.hasComparablePeriod) {
        msgs.push('Primer período sin histórico previo comparable: se ejecutan los controles internos de anomalías LCT/ARCA y personal omitido.');
      } else {
        msgs.push(`Comparando "${meta.currentLabel}" contra "${meta.comparableLabel}".`);
      }
      if (meta.extraordinaryFallbackApplied) {
        msgs.push('El período solo contiene liquidaciones extraordinarias; se incluyeron automáticamente para el análisis.');
      }
      bannerEl.innerHTML = `<i class="ti ti-info-circle me-1"></i>${escapeHtml(msgs.join(' '))}`;
      bannerEl.classList.remove('d-none');
    }

    const grossKpiEl = document.getElementById('var-kpi-gross-delta');
    const netKpiEl = document.getElementById('var-kpi-net-delta');
    const anomKpiEl = document.getElementById('var-kpi-anomalies');
    const devKpiEl = document.getElementById('var-kpi-deviations-omitted');

    if (grossKpiEl) {
      grossKpiEl.textContent = meta.hasComparablePeriod
        ? `${fmtDeltaMoney(kpis.grossDelta)} (${fmtPct(kpis.grossDeltaPct)})`
        : fmtMoney(kpis.currTotalGross);
      grossKpiEl.className = `h4 fw-bold mb-0 font-monospace ${kpis.grossDelta < 0 ? 'text-danger' : 'text-dark'}`;
    }
    if (netKpiEl) {
      netKpiEl.textContent = meta.hasComparablePeriod
        ? `${fmtDeltaMoney(kpis.netDelta)} (${fmtPct(kpis.netDeltaPct)})`
        : fmtMoney(kpis.currTotalNet);
      netKpiEl.className = `h4 fw-bold mb-0 font-monospace ${kpis.netDelta < 0 ? 'text-danger' : 'text-success'}`;
    }
    if (anomKpiEl) anomKpiEl.textContent = String(kpis.criticalAnomaliesCount || 0);
    if (devKpiEl) devKpiEl.textContent = `${kpis.deviationsCount || 0} / ${kpis.omittedActiveCount || 0}`;

    const filtAnom = criticalAnomalies.filter((a) => matchesSearch(a, a.legalNote));
    const filtDev = employeeDeviations.filter((d) =>
      matchesSearch(d, (d.topDrivers || []).map((t) => `${t.conceptCode} ${t.conceptName}`).join(' '))
    );
    const allOmitted = [
      ...(omittedAndLeaves.omittedActive || []),
      ...(omittedAndLeaves.onLeaveWithoutSlip || []),
    ];
    const filtOmitted = allOmitted.filter((o) => matchesSearch(o, o.status));
    const filtConcepts = conceptComparison.filter((c) => matchesSearch(c));

    document.getElementById('var-badge-anomalies').textContent = String(filtAnom.length);
    document.getElementById('var-badge-deviations').textContent = String(filtDev.length);
    document.getElementById('var-badge-omitted').textContent = String(filtOmitted.length);
    document.getElementById('var-badge-concepts').textContent = String(filtConcepts.length);

    // Tab 1: Anomalías
    const anomTbody = document.getElementById('var-tbody-anomalies');
    if (anomTbody) {
      anomTbody.innerHTML =
        filtAnom.length === 0
          ? '<tr><td colspan="6" class="text-center py-4 text-muted">Sin anomalías críticas o legales detectadas.</td></tr>'
          : filtAnom
              .map((a) => {
                const sevBadge =
                  a.severity === 'CRITICAL'
                    ? 'bg-danger text-white'
                    : a.severity === 'HIGH'
                      ? 'bg-orange-lt text-orange'
                      : 'bg-warning-lt text-warning';
                return `
                  <tr>
                    <td class="font-monospace fw-bold">${escapeHtml(a.fileNumber)}</td>
                    <td>
                      <div class="fw-semibold">${escapeHtml(a.fullName)}</div>
                      <div class="text-muted small">${escapeHtml(a.departmentName)}</div>
                    </td>
                    <td class="text-end font-monospace text-nowrap">${fmtMoney(a.grossSalary)}</td>
                    <td class="text-end font-monospace text-nowrap">${fmtMoney(a.totalDeductions)}</td>
                    <td class="text-end font-monospace text-nowrap fw-bold ${a.netSalary < 0 ? 'text-danger' : ''}">${fmtMoney(a.netSalary)}</td>
                    <td>
                      <span class="badge ${sevBadge} mb-1">${escapeHtml(a.title)}</span>
                      <div class="text-muted" style="font-size: 0.72rem;">${escapeHtml(a.legalNote)}</div>
                    </td>
                  </tr>`;
              })
              .join('');
    }

    // Tab 2: Desvíos por Legajo
    const devTbody = document.getElementById('var-tbody-deviations');
    if (devTbody) {
      if (filtDev.length === 0) {
        devTbody.innerHTML = `<tr><td colspan="9" class="text-center py-4 text-muted">${meta.hasComparablePeriod ? 'No se detectaron desvíos que superen el umbral configurado.' : 'Sin período comparable previo para calcular desvíos intermensuales.'}</td></tr>`;
      } else {
        devTbody.innerHTML = filtDev
          .map((d) => {
            const typeBadge =
              d.deviationType === 'ALTA_NUEVA'
                ? '<span class="badge bg-teal-lt text-teal ms-1">Alta</span>'
                : d.deviationType === 'EGRESO_O_BAJA'
                  ? '<span class="badge bg-secondary-lt text-secondary ms-1">Egreso</span>'
                  : d.isSalaryDrop
                    ? '<span class="badge bg-warning-lt text-warning ms-1" title="Caída salarial — verificar Arts. 12 y 66 LCT">Rebaja</span>'
                    : '';
            const driversHtml = (d.topDrivers || [])
              .map(
                (t) =>
                  `<div class="small text-nowrap">${escapeHtml(t.conceptCode)} ${escapeHtml(t.conceptName)}: <strong class="${t.deltaAmount < 0 ? 'text-danger' : 'text-success'}">${fmtDeltaMoney(t.deltaAmount)}</strong></div>`
              )
              .join('');
            const detailRowsHtml = (d.allConceptDiffs || [])
              .map(
                (cd) => `
                <tr>
                  <td class="font-monospace small">${escapeHtml(cd.conceptCode)}</td>
                  <td class="small">${escapeHtml(cd.conceptName)}</td>
                  <td class="text-end font-monospace small text-nowrap">${fmtMoney(cd.prevAmount)}</td>
                  <td class="text-end font-monospace small text-nowrap">${fmtMoney(cd.currAmount)}</td>
                  <td class="text-end font-monospace small text-nowrap fw-bold ${cd.deltaAmount < 0 ? 'text-danger' : 'text-success'}">${fmtDeltaMoney(cd.deltaAmount)}</td>
                </tr>`
              )
              .join('');

            return `
              <tr>
                <td>
                  <button type="button" class="btn btn-sm btn-ghost-secondary p-0 px-1 btn-toggle-var-detail" data-emp-id="${escapeHtml(d.employeeId)}" title="Ver desglose por concepto">
                    <i class="ti ti-chevron-right"></i>
                  </button>
                </td>
                <td class="font-monospace fw-bold">${escapeHtml(d.fileNumber)}</td>
                <td>
                  <span class="fw-semibold">${escapeHtml(d.fullName)}</span>${typeBadge}
                  <div class="text-muted small">${escapeHtml(d.departmentName)}</div>
                </td>
                <td class="text-end font-monospace text-nowrap">${fmtMoney(d.prevGross)}</td>
                <td class="text-end font-monospace text-nowrap">${fmtMoney(d.currGross)}</td>
                <td class="text-end font-monospace text-nowrap">${fmtMoney(d.prevNet)}</td>
                <td class="text-end font-monospace text-nowrap fw-bold">${fmtMoney(d.currNet)}</td>
                <td class="text-end font-monospace text-nowrap fw-bold ${d.netDelta < 0 ? 'text-danger' : 'text-success'}">
                  ${fmtDeltaMoney(d.netDelta)}<div class="small">${escapeHtml(fmtPct(d.netDeltaPct))}</div>
                </td>
                <td>${driversHtml || '<span class="text-muted small">—</span>'}</td>
              </tr>
              <tr class="var-detail-row d-none bg-light" data-emp-id="${escapeHtml(d.employeeId)}">
                <td colspan="9" class="p-2 ps-5">
                  <table class="table table-sm table-bordered bg-white mb-0">
                    <thead class="table-light">
                      <tr>
                        <th>Cód.</th>
                        <th>Concepto</th>
                        <th class="text-end">Anterior</th>
                        <th class="text-end">Actual</th>
                        <th class="text-end">Diferencia</th>
                      </tr>
                    </thead>
                    <tbody>${detailRowsHtml || '<tr><td colspan="5" class="text-muted small text-center">Sin diferencias por concepto</td></tr>'}</tbody>
                  </table>
                </td>
              </tr>`;
          })
          .join('');
      }
    }

    // Tab 3: Omitidos y Licencias
    const omTbody = document.getElementById('var-tbody-omitted');
    if (omTbody) {
      omTbody.innerHTML =
        filtOmitted.length === 0
          ? '<tr><td colspan="7" class="text-center py-4 text-muted">Todos los colaboradores activos y con licencia cuentan con su control correspondiente.</td></tr>'
          : filtOmitted
              .map((o) => {
                const isLeave = o.status === 'ON_LEAVE';
                const stBadge = isLeave
                  ? '<span class="badge bg-yellow-lt text-yellow">Con Licencia</span>'
                  : '<span class="badge bg-danger-lt text-danger">ACTIVO Omitido</span>';
                return `
                  <tr>
                    <td class="font-monospace fw-bold">${escapeHtml(o.fileNumber)}</td>
                    <td class="fw-semibold">${escapeHtml(o.fullName)}</td>
                    <td class="font-monospace text-nowrap">${escapeHtml(formatCuit(o.cuil || ''))}</td>
                    <td>${escapeHtml(o.departmentName)}</td>
                    <td>${stBadge}</td>
                    <td class="text-end font-monospace text-nowrap">${o.prevNetSalary !== null ? fmtMoney(o.prevNetSalary) : '—'}</td>
                    <td class="small text-muted">${escapeHtml(o.note)}</td>
                  </tr>`;
              })
              .join('');
    }

    // Tab 4: Comparativa por Concepto
    const conTbody = document.getElementById('var-tbody-concepts');
    if (conTbody) {
      conTbody.innerHTML =
        filtConcepts.length === 0
          ? '<tr><td colspan="8" class="text-center py-4 text-muted">No hay conceptos liquidados para comparar.</td></tr>'
          : filtConcepts
              .map((c) => `
                <tr>
                  <td class="font-monospace fw-bold">${escapeHtml(c.conceptCode)}</td>
                  <td>${escapeHtml(c.conceptName)}</td>
                  <td><span class="badge bg-secondary-lt text-secondary">${escapeHtml(c.type)}</span></td>
                  <td class="text-center font-monospace text-nowrap">${c.prevEmployeesCount} → <strong>${c.currEmployeesCount}</strong></td>
                  <td class="text-end font-monospace text-nowrap">${fmtMoney(c.prevTotal)}</td>
                  <td class="text-end font-monospace text-nowrap">${fmtMoney(c.currTotal)}</td>
                  <td class="text-end font-monospace text-nowrap fw-bold ${c.deltaAmount < 0 ? 'text-danger' : 'text-success'}">${fmtDeltaMoney(c.deltaAmount)}</td>
                  <td class="text-end font-monospace text-nowrap">${escapeHtml(fmtPct(c.deltaPct))}</td>
                </tr>`)
              .join('');
    }
  }

  async exportVarianceAuditExcel() {
    const data = this._activeVarianceData;
    if (!data) {
      showToast('No hay datos de auditoría cargados para exportar', 'warning');
      return;
    }
    let XLSX;
    try {
      XLSX = await ensureXlsx();
    } catch (err) {
      showToast(err.message || 'La biblioteca Excel (SheetJS) no se encuentra disponible', 'danger');
      return;
    }

    const wb = XLSX.utils.book_new();
    const { meta, kpis, criticalAnomalies = [], employeeDeviations = [], omittedAndLeaves = {}, conceptComparison = [] } = data;

    // Hoja 1: Resumen y Anomalías
    const sheet1Rows = [
      ['AUDITORÍA DE VARIACIONES INTERMENSUALES (PROP-09)', meta.currentLabel, 'Comparado contra:', meta.comparableLabel || 'Sin período previo'],
      ['Bruto Actual', kpis.currTotalGross, 'Bruto Anterior', kpis.prevTotalGross, 'Δ Bruto ($)', kpis.grossDelta],
      ['Neto Actual', kpis.currTotalNet, 'Neto Anterior', kpis.prevTotalNet, 'Δ Neto ($)', kpis.netDelta],
      [],
      ['Legajo', 'Colaborador', 'Sector', 'Severidad', 'Código', 'Bruto', 'Deducciones', 'Neto', 'Detalle y Encuadre Legal'],
      ...criticalAnomalies.map((a) => [
        a.fileNumber, a.fullName, a.departmentName, a.severity, a.code,
        a.grossSalary, a.totalDeductions, a.netSalary, `${a.title} — ${a.legalNote}`,
      ]),
      [],
      ['LEGAJOS ACTIVOS OMITIDOS Y LICENCIAS (CONTROL F.931 ARCA)'],
      ['Legajo', 'Colaborador', 'CUIL', 'Estado', 'Neto Ant.', 'Observación'],
      ...[...(omittedAndLeaves.omittedActive || []), ...(omittedAndLeaves.onLeaveWithoutSlip || [])].map((o) => [
        o.fileNumber, o.fullName, o.cuil, o.status, o.prevNetSalary ?? 0, o.note,
      ]),
    ];
    const ws1 = window.XLSX.utils.aoa_to_sheet(sheet1Rows);
    window.XLSX.utils.book_append_sheet(wb, ws1, 'Resumen y Anomalias');

    // Hoja 2: Desvíos por Legajo
    const sheet2Rows = [
      ['Legajo', 'Colaborador', 'Sector', 'Tipo Desvío', 'Bruto Ant.', 'Bruto Act.', 'Δ Bruto ($)', 'Neto Ant.', 'Neto Act.', 'Δ Neto ($)', 'Δ Neto (%)', 'Top Conceptos'],
      ...employeeDeviations.map((d) => [
        d.fileNumber,
        d.fullName,
        d.departmentName,
        d.deviationType,
        d.prevGross,
        d.currGross,
        d.grossDelta,
        d.prevNet,
        d.currNet,
        d.netDelta,
        d.netDeltaPct ?? 'Nuevo',
        (d.topDrivers || []).map((t) => `${t.conceptCode} (${t.deltaAmount})`).join(' | '),
      ]),
    ];
    const ws2 = window.XLSX.utils.aoa_to_sheet(sheet2Rows);
    window.XLSX.utils.book_append_sheet(wb, ws2, 'Desvios por Legajo');

    // Hoja 3: Comparativa por Concepto
    const sheet3Rows = [
      ['Código', 'Concepto', 'Tipo', 'Empl. Ant.', 'Empl. Act.', 'Total Ant.', 'Total Act.', 'Δ ($)', 'Δ (%)'],
      ...conceptComparison.map((c) => [
        c.conceptCode, c.conceptName, c.type, c.prevEmployeesCount, c.currEmployeesCount,
        c.prevTotal, c.currTotal, c.deltaAmount, c.deltaPct ?? 'Nuevo',
      ]),
    ];
    const ws3 = window.XLSX.utils.aoa_to_sheet(sheet3Rows);
    window.XLSX.utils.book_append_sheet(wb, ws3, 'Comparativa Conceptos');

    const safeLabel = String(meta.currentLabel || 'Periodo').replace(/[^a-zA-Z0-9_-]/g, '_');
    const fileName = `Auditoria_Variaciones_${safeLabel}.xlsx`;
    window.XLSX.writeFile(wb, fileName);
    showToast(`Planilla Excel descargada: ${fileName}`, 'success');
  }

  printVarianceAuditA4() {
    const data = this._activeVarianceData;
    if (!data) {
      showToast('No hay datos de auditoría cargados para imprimir', 'warning');
      return;
    }
    const { meta, kpis, criticalAnomalies = [], employeeDeviations = [], omittedAndLeaves = {} } = data;
    const companyName = this.activeCompany?.name || 'Empresa';
    const companyCuit = this.activeCompany?.cuit ? formatCuit(this.activeCompany.cuit) : '—';

    const anomRows = criticalAnomalies
      .map(
        (a) => `<tr><td>${escapeHtml(a.fileNumber)}</td><td>${escapeHtml(a.fullName)}</td><td style="text-align:right">${escapeHtml(fmtMoney(a.netSalary))}</td><td><strong>${escapeHtml(a.title)}</strong><br><small>${escapeHtml(a.legalNote)}</small></td></tr>`
      )
      .join('');
    const devRows = employeeDeviations
      .slice(0, 80)
      .map(
        (d) => `<tr><td>${escapeHtml(d.fileNumber)}</td><td>${escapeHtml(d.fullName)}</td><td style="text-align:right">${escapeHtml(fmtMoney(d.prevNet))}</td><td style="text-align:right">${escapeHtml(fmtMoney(d.currNet))}</td><td style="text-align:right">${escapeHtml(fmtDeltaMoney(d.netDelta))} (${escapeHtml(fmtPct(d.netDeltaPct))})</td></tr>`
      )
      .join('');

    const html = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>Auditoría Intermensual — ${escapeHtml(meta.currentLabel)}</title>
    <style>@page{size:A4 portrait;margin:13mm;}body{font-family:Arial,Helvetica,sans-serif;font-size:10.5px;color:#1e293b}h2{color:#6d28d9;margin:0 0 4px}table{width:100%;border-collapse:collapse;margin-bottom:12px}th,td{border:1px solid #cbd5e1;padding:5px 6px;vertical-align:top}th{background:#f3e8ff;color:#5b21b6;text-align:left}.kpi{background:#f8fafc;border:1px solid #cbd5e1;padding:8px;margin-bottom:10px}</style></head>
    <body>
      <h2>AUDITORÍA INTERMENSUAL PRE-CIERRE (PROP-09)</h2>
      <div><strong>${escapeHtml(companyName)}</strong> (CUIT: ${escapeHtml(companyCuit)}) &bull; Período: <strong>${escapeHtml(meta.currentLabel)}</strong> vs. <strong>${escapeHtml(meta.comparableLabel || 'Sin histórico previo')}</strong></div>
      <div class="kpi">Bruto: ${escapeHtml(fmtMoney(kpis.currTotalGross))} (Δ ${escapeHtml(fmtDeltaMoney(kpis.grossDelta))}) &nbsp;|&nbsp; Neto: ${escapeHtml(fmtMoney(kpis.currTotalNet))} (Δ ${escapeHtml(fmtDeltaMoney(kpis.netDelta))}) &nbsp;|&nbsp; Anomalías: ${kpis.criticalAnomaliesCount} &nbsp;|&nbsp; Desvíos: ${kpis.deviationsCount} &nbsp;|&nbsp; Activos Omitidos: ${omittedAndLeaves.omittedActive?.length || 0}</div>
      <h3>1. Anomalías Críticas y Normativas (LCT / ARCA LSD)</h3>
      <table><thead><tr><th>Legajo</th><th>Colaborador</th><th>Neto</th><th>Observación</th></tr></thead><tbody>${anomRows || '<tr><td colspan="4">Sin anomalías detectadas.</td></tr>'}</tbody></table>
      <h3>2. Principales Desvíos Intermensuales por Legajo</h3>
      <table><thead><tr><th>Legajo</th><th>Colaborador</th><th>Neto Ant.</th><th>Neto Act.</th><th>Diferencia</th></tr></thead><tbody>${devRows || '<tr><td colspan="5">Sin desvíos significativos.</td></tr>'}</tbody></table>
    </body></html>`;

    const win = window.open('', '_blank', 'width=920,height=720');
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

export function registerPayrollVarianceAuditMethods(targetPrototype) {
  Object.getOwnPropertyNames(MixinMethods.prototype).forEach((name) => {
    if (name !== 'constructor') {
      targetPrototype[name] = MixinMethods.prototype[name];
    }
  });
}
