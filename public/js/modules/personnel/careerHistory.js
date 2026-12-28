import { apiRequest, showToast } from '../../api.js?v=2.3';
import {
  isValidCuit,
  formatCuit,
  suggestCuilFromDni,
  extractDniFromCuil,
  checkDniCuilConsistency,
  escapeHtml,
} from '../../utils/helpers.js?v=helpers-2.1';

const CAREER_FIELD_SELECTORS = [
  'employee-input-department',
  'employee-input-job-position',
  'employee-input-category-code',
  'employee-select-salary-scale',
  'employee-select-work-shift',
  'employee-input-contract-modality',
  'employee-input-status',
  'employee-input-health-insurance',
  'employee-input-union',
  'employee-input-mutual',
  'employee-input-basic-salary',
  'employee-input-weekly-hours',
  'employee-input-monthly-hours',
  'employee-input-is-part-time',
  'employee-input-part-time-pct',
];

const EVENT_BADGE_MAP = {
  INGRESO: 'bg-teal-lt text-teal',
  CAMBIO_PUESTO_CATEGORIA: 'bg-indigo-lt text-indigo',
  CAMBIO_SECTOR: 'bg-azure-lt text-azure',
  CAMBIO_ESCALA_BASICO: 'bg-green-lt text-green',
  AJUSTE_PARITARIO_ESCALA: 'bg-purple-lt text-purple',
  CAMBIO_JORNADA: 'bg-cyan-lt text-cyan',
  CAMBIO_MODALIDAD: 'bg-blue-lt text-blue',
  CAMBIO_OBRA_SOCIAL: 'bg-pink-lt text-pink',
  AFILIACION_SINDICAL: 'bg-violet-lt text-violet',
  AFILIACION_MUTUAL: 'bg-teal-lt text-teal',
  LICENCIA: 'bg-yellow-lt text-yellow',
  CAMBIO_MULTIPLE: 'bg-orange-lt text-orange',
  BAJA: 'bg-danger-lt text-danger',
  REINGRESO: 'bg-lime-lt text-lime',
  CAPACITACION: 'bg-lime-lt text-lime',
  REGISTRO_HISTORICO: 'bg-secondary-lt text-secondary',
};

function formatDateEsAr(dateValue) {
  if (!dateValue) return '—';
  const d = new Date(dateValue);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('es-AR', { timeZone: 'UTC' });
}

class MixinMethods {
  initCareerAndIdentityListeners() {
    if (this._careerIdentityListenersBound) return;
    this._careerIdentityListenersBound = true;
    this._careerHistoryCache = new Map();

    // --- 1. Autocompletado Bidireccional DNI <-> CUIL (Legajo Tab 1) ---
    const docTypeEl = document.getElementById('employee-input-doc-type');
    const docNumEl = document.getElementById('employee-input-doc-number');
    const genderEl = document.getElementById('employee-input-gender');
    const cuilEl = document.getElementById('employee-input-cuil');
    const suggestBtn = document.getElementById('btn-emp-suggest-cuil');

    const refreshEmpIdentityUI = ({ triggerAutoFill = false } = {}) => {
      if (!cuilEl || !docNumEl) return;
      const docType = docTypeEl?.value || 'DNI';
      const docDigits = (docNumEl.value || '').replace(/\D/g, '');
      const gender = genderEl?.value || 'M';
      const cuilDigits = (cuilEl.value || '').replace(/\D/g, '');
      const genderXHint = document.getElementById('employee-cuil-gender-x-hint');
      const mismatchEl = document.getElementById('employee-cuil-mismatch-warning');

      if (genderXHint) {
        genderXHint.classList.toggle('d-none', gender !== 'X');
      }

      const suggestion = docType === 'DNI' ? suggestCuilFromDni(docDigits, gender) : { suggested: null };

      if (triggerAutoFill) {
        if (suggestion.suggested && (!cuilDigits || cuilEl.dataset.autosuggested === 'true')) {
          cuilEl.value = suggestion.formatted;
          cuilEl.dataset.autosuggested = 'true';
          cuilEl.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }

      const latestCuilDigits = (cuilEl.value || '').replace(/\D/g, '');
      if (suggestBtn) {
        const showSuggest = Boolean(suggestion.suggested && suggestion.suggested !== latestCuilDigits);
        suggestBtn.classList.toggle('d-none', !showSuggest);
      }

      if (mismatchEl) {
        const check = checkDniCuilConsistency(docType, docNumEl.value, latestCuilDigits);
        if (check.applicable && !check.matches && check.warning) {
          mismatchEl.innerHTML = `<i class="ti ti-alert-triangle me-1"></i>${escapeHtml(check.warning)}`;
          mismatchEl.classList.remove('d-none');
        } else {
          mismatchEl.classList.add('d-none');
          mismatchEl.textContent = '';
        }
      }
    };

    this._refreshEmpIdentityUI = refreshEmpIdentityUI;

    docNumEl?.addEventListener('input', () => refreshEmpIdentityUI({ triggerAutoFill: true }));
    docTypeEl?.addEventListener('change', () => refreshEmpIdentityUI({ triggerAutoFill: true }));
    genderEl?.addEventListener('change', () => {
      if (genderEl.value === 'X' && cuilEl?.dataset.autosuggested === 'true') {
        cuilEl.value = '';
        delete cuilEl.dataset.autosuggested;
        cuilEl.dispatchEvent(new Event('input', { bubbles: true }));
      }
      refreshEmpIdentityUI({ triggerAutoFill: true });
    });

    cuilEl?.addEventListener('input', (e) => {
      if (e.isTrusted) {
        delete cuilEl.dataset.autosuggested;
      }
      const cleanCuil = cuilEl.value.replace(/\D/g, '');
      const cuilStatus = document.getElementById('employee-cuil-status');
      const cuilFeedback = document.getElementById('employee-cuil-feedback');

      if (cleanCuil.length === 11 && isValidCuit(cleanCuil)) {
        if (cuilEl.dataset.autosuggested === 'true' && cuilFeedback) {
          cuilFeedback.className = 'valid-feedback d-block';
          cuilFeedback.textContent = '✓ CUIL sugerido automáticamente (confirmar con Constancia ANSES)';
        }
        if ((docTypeEl?.value || 'DNI') === 'DNI' && docNumEl && !docNumEl.value.trim()) {
          const extracted = extractDniFromCuil(cleanCuil);
          if (extracted) {
            docNumEl.value = extracted;
            docNumEl.dataset.autosuggested = 'true';
          }
        }
      } else if (cuilStatus && cuilEl.dataset.autosuggested === 'true' && !cleanCuil) {
        delete cuilEl.dataset.autosuggested;
      }

      refreshEmpIdentityUI({ triggerAutoFill: false });
    });

    suggestBtn?.addEventListener('click', () => {
      const suggestion = suggestCuilFromDni(docNumEl?.value, genderEl?.value);
      if (suggestion.suggested && cuilEl) {
        cuilEl.value = suggestion.formatted;
        cuilEl.dataset.autosuggested = 'true';
        cuilEl.dispatchEvent(new Event('input', { bubbles: true }));
        if (suggestion.usedCollisionRule) {
          showToast('Se aplicó la regla oficial de colisión Módulo 11 (prefijo 23). Verificá la constancia de ANSES.', 'info');
        }
      }
    });

    // --- 2. Autocompletado Bidireccional DNI <-> CUIL (Modal Familiares) ---
    const relDocType = document.getElementById('relative-input-doc-type');
    const relDocNum = document.getElementById('relative-input-doc-number');
    const relCuil = document.getElementById('relative-input-cuil');
    const relSuggestBar = document.getElementById('relative-cuil-suggest-bar');

    const refreshRelativeIdentityUI = () => {
      if (!relCuil || !relDocNum) return;
      const docType = relDocType?.value || 'DNI';
      const docDigits = (relDocNum.value || '').replace(/\D/g, '');
      const cuilDigits = (relCuil.value || '').replace(/\D/g, '');
      const relFeedback = document.getElementById('relative-cuil-feedback');
      const relMismatch = document.getElementById('relative-cuil-mismatch-warning');

      if (relSuggestBar) {
        const canSuggest = docType === 'DNI' && docDigits.length >= 7 && docDigits.length <= 8;
        relSuggestBar.classList.toggle('d-none', !canSuggest);
      }

      if (!cuilDigits) {
        relCuil.classList.remove('is-valid', 'is-invalid');
        if (relFeedback) {
          relFeedback.className = 'form-hint';
          relFeedback.textContent = '11 dígitos sin guiones.';
        }
      } else if (cuilDigits.length === 11) {
        if (isValidCuit(cuilDigits)) {
          relCuil.classList.remove('is-invalid');
          relCuil.classList.add('is-valid');
          if (relFeedback) {
            relFeedback.className = 'valid-feedback d-block';
            relFeedback.textContent =
              relCuil.dataset.autosuggested === 'true'
                ? '✓ CUIL sugerido automáticamente (confirmar con ANSES)'
                : '✓ CUIL válido (Módulo 11 AFIP/ARCA)';
          }
          if (docType === 'DNI' && !relDocNum.value.trim()) {
            const extracted = extractDniFromCuil(cuilDigits);
            if (extracted) {
              relDocNum.value = extracted;
            }
          }
        } else {
          relCuil.classList.remove('is-valid');
          relCuil.classList.add('is-invalid');
          if (relFeedback) {
            relFeedback.className = 'invalid-feedback d-block';
            relFeedback.textContent = '✗ Dígito verificador de CUIL incorrecto';
          }
        }
      } else {
        relCuil.classList.remove('is-valid', 'is-invalid');
        if (relFeedback) {
          relFeedback.className = 'form-hint text-warning';
          relFeedback.textContent = `Ingresando dígitos: ${cuilDigits.length} / 11...`;
        }
      }

      if (relMismatch) {
        const check = checkDniCuilConsistency(docType, relDocNum.value, cuilDigits);
        if (check.applicable && !check.matches && check.warning) {
          relMismatch.innerHTML = `<i class="ti ti-alert-triangle me-1"></i>${escapeHtml(check.warning)}`;
          relMismatch.classList.remove('d-none');
        } else {
          relMismatch.classList.add('d-none');
          relMismatch.textContent = '';
        }
      }
    };

    this._refreshRelativeIdentityUI = refreshRelativeIdentityUI;

    relDocNum?.addEventListener('input', () => refreshRelativeIdentityUI());
    relDocType?.addEventListener('change', () => refreshRelativeIdentityUI());
    relCuil?.addEventListener('input', (e) => {
      if (e.isTrusted) delete relCuil.dataset.autosuggested;
      refreshRelativeIdentityUI();
    });

    const applyRelativeCuilSuggestion = (gender) => {
      const suggestion = suggestCuilFromDni(relDocNum?.value, gender);
      if (suggestion.suggested && relCuil) {
        relCuil.value = suggestion.formatted;
        relCuil.dataset.autosuggested = 'true';
        refreshRelativeIdentityUI();
      }
    };
    document.getElementById('btn-rel-suggest-cuil-m')?.addEventListener('click', () => applyRelativeCuilSuggestion('M'));
    document.getElementById('btn-rel-suggest-cuil-f')?.addEventListener('click', () => applyRelativeCuilSuggestion('F'));

    // --- 3. Detección contextual de cambios de carrera en Edición de Legajo ---
    CAREER_FIELD_SELECTORS.forEach((fieldId) => {
      const el = document.getElementById(fieldId);
      if (!el) return;
      el.addEventListener('change', () => this.evaluateCareerChangeBanner());
      el.addEventListener('input', () => this.evaluateCareerChangeBanner());
    });

    // --- 4. Lazy Load y Acciones de Pestaña 8: Historial Laboral ---
    document.getElementById('tab-btn-emp-career')?.addEventListener('shown.bs.tab', () => {
      const empId = document.getElementById('employee-form-id')?.value;
      if (empId) {
        this.loadEmployeeCareerHistoryTab(empId);
      }
    });

    document.getElementById('emp-career-filter-type')?.addEventListener('change', () => {
      const empId = document.getElementById('employee-form-id')?.value;
      if (empId) {
        this.loadEmployeeCareerHistoryTab(empId, { force: true });
      }
    });

    const toggleManualCard = (show) => {
      const card = document.getElementById('emp-career-manual-form-card');
      if (!card) return;
      card.classList.toggle('d-none', !show);
      if (show) {
        const dInput = document.getElementById('emp-career-manual-date');
        if (dInput && !dInput.value) {
          dInput.value = new Date().toISOString().slice(0, 10);
        }
      }
    };

    document.getElementById('btn-emp-career-add-manual')?.addEventListener('click', () => {
      const empId = document.getElementById('employee-form-id')?.value;
      if (!empId) {
        showToast('Guarde primero el legajo para agregar hitos históricos previos', 'warning');
        return;
      }
      toggleManualCard(true);
    });
    document.getElementById('btn-emp-career-manual-close')?.addEventListener('click', () => toggleManualCard(false));
    document.getElementById('btn-emp-career-manual-cancel')?.addEventListener('click', () => toggleManualCard(false));
    document.getElementById('btn-emp-career-manual-save')?.addEventListener('click', () => this.saveManualCareerHistoryEntry());
    document.getElementById('emp-career-manual-type')?.addEventListener('change', (e) => {
      const isCap = e.target.value === 'CAPACITACION';
      document.getElementById('emp-career-manual-subtype-wrap')?.classList.toggle('d-none', isCap);
      const reasonInput = document.getElementById('emp-career-manual-reason');
      if (reasonInput) {
        reasonInput.placeholder = isCap
          ? 'Ej. Curso de Seguridad e Higiene / Certificación Técnica (Art. 80 LCT)'
          : 'Ej. Promoción previa a implementación o hito histórico documental (No incluir datos médicos — Ley 25.326)';
      }
    });

    document.getElementById('btn-emp-career-print')?.addEventListener('click', () => this.printEmployeeCareerHistoryA4(false));
    document.getElementById('btn-emp-career-pdf')?.addEventListener('click', () => this.printEmployeeCareerHistoryA4(true));

    document.getElementById('emp-career-history-tbody')?.addEventListener('click', (e) => {
      const voidBtn = e.target.closest('.btn-void-career-entry');
      if (voidBtn) {
        const historyId = voidBtn.getAttribute('data-history-id');
        if (historyId) this.voidManualCareerHistoryEntryUI(historyId);
      }
    });
  }

  captureInitialCareerSnapshot(emp = null) {
    if (!emp || !emp.id) {
      this._initialCareerSnapshot = null;
      this.evaluateCareerChangeBanner();
      return;
    }
    this._initialCareerSnapshot = {
      departmentId: emp.departmentId || '',
      jobPositionId: emp.jobPositionId || '',
      categoryCode: emp.categoryCode || emp.category?.code || emp.jobPosition?.categoryCode || '',
      salaryScaleId: emp.salaryScaleId || emp.salaryScale?.id || '',
      workShiftId: emp.workShiftId || emp.workShift?.id || '',
      contractModalityCode: emp.contractModalityCode || '8',
      status: emp.status || 'ACTIVE',
      healthInsuranceId: emp.healthInsuranceId || '',
      unionId: emp.unionId || '',
      mutualId: emp.mutualId || '',
      basicSalary: Number(emp.basicSalary || 0),
      weeklyWorkingHours:
        emp.weeklyWorkingHoursFormatted ||
        document.getElementById('employee-input-weekly-hours')?.value ||
        '48:00',
    };

    const effInput = document.getElementById('employee-input-career-effective-date');
    if (effInput) effInput.value = new Date().toISOString().slice(0, 10);
    const reasonInput = document.getElementById('employee-input-career-reason');
    if (reasonInput) reasonInput.value = '';
    this.evaluateCareerChangeBanner();
  }

  evaluateCareerChangeBanner() {
    const strip = document.getElementById('employee-career-change-strip');
    const summaryEl = document.getElementById('employee-career-change-summary');
    const decAlert = document.getElementById('employee-career-salary-decrease-alert');
    const mutualAlert = document.getElementById('employee-career-mutual-consent-alert');
    const empId = document.getElementById('employee-form-id')?.value;

    if (!strip || !empId || !this._initialCareerSnapshot) {
      if (strip) strip.classList.add('d-none');
      if (decAlert) decAlert.classList.add('d-none');
      if (mutualAlert) mutualAlert.classList.add('d-none');
      return;
    }

    const init = this._initialCareerSnapshot;
    const curDept = document.getElementById('employee-input-department')?.value || '';
    const curJob = document.getElementById('employee-input-job-position')?.value || '';
    const curCat = document.getElementById('employee-input-category-code')?.value || '';
    const curScale = document.getElementById('employee-select-salary-scale')?.value || '';
    const curShift = document.getElementById('employee-select-work-shift')?.value || '';
    const curMod = document.getElementById('employee-input-contract-modality')?.value || '';
    const curStatus = document.getElementById('employee-input-status')?.value || 'ACTIVE';
    const curHi = document.getElementById('employee-input-health-insurance')?.value || '';
    const curUnion = document.getElementById('employee-input-union')?.value || '';
    const curMutual = document.getElementById('employee-input-mutual')?.value || '';
    const curBasic = Number(document.getElementById('employee-input-basic-salary')?.value || 0);
    const curWeekly = document.getElementById('employee-input-weekly-hours')?.value || '';

    const changedLabels = [];
    if (curDept !== init.departmentId) changedLabels.push('Sector');
    if (curJob !== init.jobPositionId) changedLabels.push('Puesto');
    if (curCat !== (init.categoryCode || '')) changedLabels.push('Categoría');
    if (curScale !== init.salaryScaleId) changedLabels.push('Nómina');
    if (Math.abs(curBasic - init.basicSalary) > 0.009) changedLabels.push('Básico');
    if (curShift !== init.workShiftId || curWeekly !== init.weeklyWorkingHours) changedLabels.push('Jornada');
    if (curMod !== init.contractModalityCode) changedLabels.push('Modalidad');
    if (curStatus !== init.status) changedLabels.push('Estado');
    if (curHi !== init.healthInsuranceId) changedLabels.push('Obra Social');
    if (curUnion !== init.unionId) {
      changedLabels.push(!init.unionId && curUnion ? 'Alta Sindicato' : init.unionId && !curUnion ? 'Baja Sindicato' : 'Sindicato');
    }
    if (curMutual !== init.mutualId) {
      changedLabels.push(!init.mutualId && curMutual ? 'Alta Mutual' : init.mutualId && !curMutual ? 'Baja Mutual' : 'Mutual');
    }

    if (changedLabels.length === 0) {
      strip.classList.add('d-none');
      if (decAlert) decAlert.classList.add('d-none');
      if (mutualAlert) mutualAlert.classList.add('d-none');
      return;
    }

    strip.classList.remove('d-none');
    if (summaryEl) {
      summaryEl.textContent = `Campos modificados: ${changedLabels.join(', ')}.`;
    }
    if (decAlert) {
      decAlert.classList.toggle('d-none', !(curBasic < init.basicSalary - 0.009));
    }
    if (mutualAlert) {
      const assignedOrChangedMutual = Boolean(curMutual && curMutual !== init.mutualId);
      mutualAlert.classList.toggle('d-none', !assignedOrChangedMutual);
    }
  }

  resetCareerHistoryTab() {
    this._currentEmployeeCareerHistory = null;
    this._careerHistoryCache?.clear();
    const tbody = document.getElementById('emp-career-history-tbody');
    if (tbody) {
      tbody.innerHTML = `
        <tr>
          <td colspan="5" class="text-center py-4 text-muted">
            El hito inicial de <strong>INGRESO</strong> se registrará automáticamente al guardar el legajo.
          </td>
        </tr>`;
    }
    const hireChip = document.getElementById('emp-career-summary-hire');
    const senChip = document.getElementById('emp-career-summary-seniority');
    const evChip = document.getElementById('emp-career-summary-events');
    const tabCnt = document.getElementById('emp-career-tab-count');
    if (hireChip) hireChip.textContent = 'Ingreso: —';
    if (senChip) senChip.textContent = 'Antig.: —';
    if (evChip) evChip.textContent = '0 mov.';
    if (tabCnt) tabCnt.textContent = '0';
    document.getElementById('emp-career-manual-form-card')?.classList.add('d-none');
  }

  invalidateCareerHistoryCache(empId) {
    if (!this._careerHistoryCache) return;
    if (empId) {
      const prefix = `${empId}::`;
      for (const key of Array.from(this._careerHistoryCache.keys())) {
        if (key === empId || key.startsWith(prefix)) {
          this._careerHistoryCache.delete(key);
        }
      }
    } else {
      this._careerHistoryCache.clear();
    }
  }

  async loadEmployeeCareerHistoryTab(empId, { force = false } = {}) {
    if (!empId) return;
    const tbody = document.getElementById('emp-career-history-tbody');
    const eventType = document.getElementById('emp-career-filter-type')?.value || 'ALL';
    const cacheKey = `${empId}::${eventType}`;

    if (!force && this._careerHistoryCache?.has(cacheKey)) {
      this.renderEmployeeCareerHistory(this._careerHistoryCache.get(cacheKey));
      return;
    }

    if (tbody) {
      tbody.innerHTML = `
        <tr>
          <td colspan="5" class="text-center py-4 text-muted">
            <span class="spinner-border spinner-border-sm me-2"></span>Cargando historial de carrera...
          </td>
        </tr>`;
    }

    try {
      const res = await apiRequest(`/employees/${encodeURIComponent(empId)}/history?eventType=${encodeURIComponent(eventType)}`);
      const data = res.data;
      if (!this._careerHistoryCache) this._careerHistoryCache = new Map();
      this._careerHistoryCache.set(cacheKey, data);
      this.renderEmployeeCareerHistory(data);
    } catch (err) {
      if (tbody) {
        tbody.innerHTML = `<tr><td colspan="5" class="text-center py-3 text-danger">${escapeHtml(err.message || 'Error al cargar historial laboral')}</td></tr>`;
      }
    }
  }

  renderEmployeeCareerHistory(data) {
    this._currentEmployeeCareerHistory = data;
    const summary = data?.summary || {};
    const items = data?.items || [];

    const hireChip = document.getElementById('emp-career-summary-hire');
    const senChip = document.getElementById('emp-career-summary-seniority');
    const evChip = document.getElementById('emp-career-summary-events');
    const tabCnt = document.getElementById('emp-career-tab-count');

    if (hireChip) hireChip.textContent = `Ingreso: ${formatDateEsAr(summary.hireDate)}`;
    if (senChip) senChip.textContent = `Antig.: ${summary.seniority?.label || '—'}`;
    if (evChip) evChip.textContent = `${summary.totalActiveEvents ?? items.length} mov.`;
    if (tabCnt) tabCnt.textContent = String(summary.totalActiveEvents ?? items.length);

    const tbody = document.getElementById('emp-career-history-tbody');
    if (!tbody) return;

    if (items.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="5" class="text-center py-4 text-muted">
            No se encontraron movimientos registrados para el filtro seleccionado.
          </td>
        </tr>`;
      return;
    }

    tbody.innerHTML = items
      .map((item) => {
        const badgeCls = EVENT_BADGE_MAP[item.eventType] || 'bg-secondary-lt text-secondary';
        const diffHtml =
          item.changes && item.changes.length > 0
            ? item.changes
                .map(
                  (c) => `
                  <div class="small">
                    <strong>${escapeHtml(c.label)}:</strong>
                    <span class="text-muted text-decoration-line-through">${escapeHtml(c.prevLabel || '—')}</span>
                    <i class="ti ti-arrow-right mx-1 text-teal"></i>
                    <span class="fw-bold text-dark">${escapeHtml(c.newLabel || '—')}</span>
                  </div>`
                )
                .join('')
            : '';

        const snapParts = [];
        if (item.jobPositionName) {
          snapParts.push(
            `${item.jobPositionName}${item.cctCode ? ` (CCT ${item.cctCode}${item.categoryCode ? ` / Cat. ${item.categoryCode}` : ''})` : ''}`
          );
        }
        if (item.departmentName) snapParts.push(`Sector: ${item.departmentName}`);
        if (item.contractModalityLabel) snapParts.push(`Modalidad: ${item.contractModalityLabel}`);
        if (item.basicSalary !== null && item.basicSalary !== undefined && item.basicSalary > 0) {
          snapParts.push(`Básico: $ ${Number(item.basicSalary).toLocaleString('es-AR', { minimumFractionDigits: 2 })}`);
        }

        const sensitiveBadge = item.isSensitive
          ? `<span class="badge bg-purple-lt text-purple ms-1" title="Dato sensible / afiliación protegida (Ley 25.326 Art. 2°)">Ley 25.326</span>`
          : '';
        const salaryWarning = item.salaryDecreased
          ? `<span class="badge bg-warning-lt text-warning mt-1"><i class="ti ti-alert-triangle me-1"></i>Reducción salarial (Art. 66 LCT)</span>`
          : '';

        return `
          <tr>
            <td class="font-monospace fw-bold text-nowrap">${formatDateEsAr(item.effectiveDate)}</td>
            <td>
              <span class="badge ${badgeCls}">${escapeHtml(item.eventLabel || item.eventType)}</span>${sensitiveBadge}
              <div class="text-muted mt-1" style="font-size: 0.7rem;">${escapeHtml(item.sourceLabel || item.source)}</div>
            </td>
            <td>
              ${diffHtml}
              <div class="text-muted" style="font-size: 0.74rem;">${escapeHtml(snapParts.join(' · ') || 'Sin detalle de puesto')}</div>
              ${salaryWarning}
            </td>
            <td>
              <div class="small text-dark">${escapeHtml(item.reason || '—')}</div>
              <div class="text-muted" style="font-size: 0.68rem;">${escapeHtml(item.createdByEmail || 'Sistema')}</div>
            </td>
            <td class="text-end">
              ${
                item.canVoid
                  ? `<button type="button" class="btn btn-outline-danger btn-sm btn-icon btn-void-career-entry" data-history-id="${escapeHtml(item.id)}" title="Anular hito manual"><i class="ti ti-ban"></i></button>`
                  : `<span class="text-muted" title="Registro automático inmutable (Arts. 52 y 80 LCT)"><i class="ti ti-lock"></i></span>`
              }
            </td>
          </tr>`;
      })
      .join('');
  }

  async saveManualCareerHistoryEntry() {
    const empId = document.getElementById('employee-form-id')?.value;
    if (!empId) return;

    const effectiveDate = document.getElementById('emp-career-manual-date')?.value;
    const eventType = document.getElementById('emp-career-manual-type')?.value || 'REGISTRO_HISTORICO';
    const historicalSubtype =
      eventType === 'REGISTRO_HISTORICO'
        ? document.getElementById('emp-career-manual-subtype')?.value?.trim() || null
        : null;
    const jobPositionName = document.getElementById('emp-career-manual-job')?.value?.trim() || null;
    const departmentName = document.getElementById('emp-career-manual-dept')?.value?.trim() || null;
    const salaryRaw = document.getElementById('emp-career-manual-salary')?.value;
    const basicSalary = salaryRaw !== '' && salaryRaw !== undefined ? Number(salaryRaw) : null;
    const reason = document.getElementById('emp-career-manual-reason')?.value?.trim();

    if (!effectiveDate || !reason || reason.length < 2) {
      showToast('Completá la Fecha de Vigencia y el Motivo del hito histórico.', 'warning');
      return;
    }

    try {
      await apiRequest(`/employees/${encodeURIComponent(empId)}/history`, {
        method: 'POST',
        body: JSON.stringify({
          effectiveDate,
          eventType,
          historicalSubtype,
          jobPositionName,
          departmentName,
          basicSalary,
          reason,
        }),
      });
      showToast('Hito histórico guardado en la trayectoria del legajo.', 'success');
      document.getElementById('emp-career-manual-job').value = '';
      document.getElementById('emp-career-manual-dept').value = '';
      document.getElementById('emp-career-manual-salary').value = '';
      document.getElementById('emp-career-manual-reason').value = '';
      const typeEl = document.getElementById('emp-career-manual-type');
      if (typeEl) typeEl.value = 'REGISTRO_HISTORICO';
      document.getElementById('emp-career-manual-subtype-wrap')?.classList.remove('d-none');
      const subtypeEl = document.getElementById('emp-career-manual-subtype');
      if (subtypeEl) subtypeEl.value = '';
      document.getElementById('emp-career-manual-form-card')?.classList.add('d-none');
      this.invalidateCareerHistoryCache(empId);
      await this.loadEmployeeCareerHistoryTab(empId, { force: true });
    } catch (err) {
      showToast(err.message || 'Error al guardar hito histórico', 'danger');
    }
  }

  async voidManualCareerHistoryEntryUI(historyId) {
    const empId = document.getElementById('employee-form-id')?.value;
    if (!empId) return;
    const voidedReason = window.prompt('Indicá el motivo de anulación del hito manual (mínimo 3 caracteres):');
    if (!voidedReason || voidedReason.trim().length < 3) return;

    try {
      await apiRequest(`/employees/${encodeURIComponent(empId)}/history/${encodeURIComponent(historyId)}/void`, {
        method: 'PATCH',
        body: JSON.stringify({ voidedReason: voidedReason.trim() }),
      });
      showToast('Hito manual anulado correctamente', 'success');
      this.invalidateCareerHistoryCache(empId);
      await this.loadEmployeeCareerHistoryTab(empId, { force: true });
    } catch (err) {
      showToast(err.message || 'No se pudo anular el registro histórico', 'danger');
    }
  }

  printEmployeeCareerHistoryA4(isPdfMode = false) {
    const data = this._currentEmployeeCareerHistory;
    if (!data || !data.summary) {
      showToast('Abrí primero el historial laboral del colaborador para emitir la constancia', 'warning');
      return;
    }

    const s = data.summary;
    const rawItems = data.items || [];
    const includeAffiliations = Boolean(document.getElementById('emp-career-print-include-affiliations')?.checked);
    let omittedSensitiveCount = 0;
    const items = [];

    for (const item of rawItems) {
      // Ley 25.326 / Res. SRT 37/2010: documentación sensible de salud SIEMPRE se excluye del Certificado Art. 80
      if (item.isSensitive && String(item.eventType || '').startsWith('DOCUMENTACION_')) {
        omittedSensitiveCount += 1;
        continue;
      }
      if (!includeAffiliations && (item.eventType === 'AFILIACION_SINDICAL' || item.eventType === 'AFILIACION_MUTUAL')) {
        omittedSensitiveCount += 1;
        continue;
      }
      if (!includeAffiliations && item.eventType === 'CAMBIO_MULTIPLE' && Array.isArray(item.changes)) {
        const sanitizedChanges = item.changes.filter(
          (c) => c?.field !== 'unionId' && c?.field !== 'mutualId' && !c?.sensitive
        );
        if (sanitizedChanges.length !== item.changes.length) {
          if (sanitizedChanges.length === 0) {
            omittedSensitiveCount += 1;
            continue;
          }
          items.push({ ...item, changes: sanitizedChanges });
          continue;
        }
      }
      items.push(item);
    }

    const companyName = this.activeCompany?.name || 'Empresa Empleadora';
    const companyCuit = this.activeCompany?.cuit ? formatCuit(this.activeCompany.cuit) : '—';

    const rowsHtml =
      items.length === 0
        ? `<tr><td colspan="4" style="text-align:center; padding:12px;">Sin movimientos registrados para mostrar.</td></tr>`
        : items
            .map((item) => {
              const diffsText =
                item.changes && item.changes.length > 0
                  ? item.changes.map((c) => `${c.label}: ${c.prevLabel || '—'} → ${c.newLabel || '—'}`).join(' | ')
                  : '';
              const snap = [
                item.jobPositionName,
                item.cctCode ? `CCT ${item.cctCode}` : null,
                item.categoryCode ? `Cat. ${item.categoryCode}` : null,
                item.departmentName ? `Sector: ${item.departmentName}` : null,
                item.contractModalityLabel ? `Mod.: ${item.contractModalityLabel}` : null,
                item.basicSalary > 0 ? `Básico: $ ${Number(item.basicSalary).toLocaleString('es-AR', { minimumFractionDigits: 2 })}` : null,
              ]
                .filter(Boolean)
                .join(' · ');
              return `
                <tr>
                  <td>${escapeHtml(formatDateEsAr(item.effectiveDate))}</td>
                  <td><strong>${escapeHtml(item.eventLabel || item.eventType)}</strong><br><small>${escapeHtml(item.sourceLabel || item.source)}</small></td>
                  <td>${diffsText ? `<div>${escapeHtml(diffsText)}</div>` : ''}<small>${escapeHtml(snap || '—')}</small></td>
                  <td>${escapeHtml(item.reason || '—')}</td>
                </tr>`;
            })
            .join('');

    const privacyNote =
      !includeAffiliations && omittedSensitiveCount > 0
        ? `<div style="margin-top:8px; font-size:9px; color:#475569;"><em>Nota de privacidad (Ley 25.326 Art. 2°): se omitieron ${omittedSensitiveCount} registro(s) de afiliación sindical/mutual por tratarse de datos sensibles en constancia para terceros.</em></div>`
        : '';

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Constancia de Trayectoria Laboral — Legajo ${escapeHtml(s.fileNumber || '')}</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    body { font-family: Arial, Helvetica, sans-serif; color: #1e293b; font-size: 11px; margin: 0; }
    .hdr { border-bottom: 2px solid #0f766e; padding-bottom: 8px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: flex-end; }
    .title { font-size: 15px; font-weight: bold; color: #0f766e; }
    .box { background: #f8fafc; border: 1px solid #cbd5e1; padding: 8px 10px; border-radius: 4px; margin-bottom: 12px; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 7px; text-align: left; vertical-align: top; }
    th { background: #ecfdf5; color: #065f46; font-size: 10.5px; }
    .ftr { margin-top: 16px; font-size: 9.5px; color: #64748b; display: flex; justify-content: space-between; border-top: 1px solid #e2e8f0; padding-top: 6px; }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <div style="font-weight:bold; font-size:12px;">${escapeHtml(companyName)} (CUIT: ${escapeHtml(companyCuit)})</div>
      <div class="title">CONSTANCIA DE TRAYECTORIA LABORAL — SOPORTE ART. 80 L.C.T.</div>
    </div>
    <div style="text-align:right; font-size:10px;">Emisión: ${new Date().toLocaleDateString('es-AR')}</div>
  </div>
  <div class="box">
    <strong>Colaborador:</strong> ${escapeHtml(s.fullName || '')} &nbsp;|&nbsp;
    <strong>Legajo:</strong> ${escapeHtml(s.fileNumber || '')} &nbsp;|&nbsp;
    <strong>CUIL:</strong> ${escapeHtml(formatCuit(s.cuil || ''))}<br>
    <strong>Ingreso:</strong> ${escapeHtml(formatDateEsAr(s.hireDate))} &nbsp;|&nbsp;
    <strong>Antigüedad:</strong> ${escapeHtml(s.seniority?.label || '—')} &nbsp;|&nbsp;
    <strong>Puesto / Sector Actual:</strong> ${escapeHtml(s.currentJobPositionName || '—')} (${escapeHtml(s.currentDepartmentName || '—')})
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:13%;">Vigencia</th>
        <th style="width:22%;">Evento / Origen</th>
        <th style="width:40%;">Detalle de Calificación, Sector y Remuneración</th>
        <th style="width:25%;">Motivo / Respaldo</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  ${privacyNote}
  <div class="ftr">
    <span>Registro cronológico de calificaciones profesionales y remuneraciones (Arts. 52 y 80 L.C.T. — Ley 20.744)</span>
    <span>Total de movimientos vigentes: ${items.length}</span>
  </div>
</body>
</html>`;

    const win = window.open('', '_blank', 'width=900,height=720');
    if (!win) {
      showToast('El navegador bloqueó la ventana de impresión. Permití ventanas emergentes e intentá nuevamente.', 'warning');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => { try { win.print(); } catch {} }, 250);
    if (isPdfMode) {
      showToast('En el diálogo A4 abierto, elegí "Guardar como PDF" para descargar el soporte Art. 80 LCT.', 'info');
    }
  }
}

export function registerPersonnelCareerHistoryMethods(targetPrototype) {
  Object.getOwnPropertyNames(MixinMethods.prototype).forEach((name) => {
    if (name !== 'constructor') {
      targetPrototype[name] = MixinMethods.prototype[name];
    }
  });
}
