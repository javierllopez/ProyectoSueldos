import { apiRequest, apiRequestBlob, showToast } from '../../api.js?v=2.3';
import {
  escapeHtml,
  getBootstrapModal,
  withSubmitLock,
  initSearchableSelect,
  updateSearchableSelect,
} from '../../utils/helpers.js?v=helpers-2.1';

const STATUS_BADGE_MAP = {
  VALID: '<span class="badge bg-success-lt text-success"><i class="ti ti-circle-check me-1"></i>Vigente</span>',
  EXPIRING_SOON: '<span class="badge bg-azure-lt text-azure"><i class="ti ti-clock-exclamation me-1"></i>Por vencer</span>',
  EXPIRED: '<span class="badge bg-danger-lt text-danger"><i class="ti ti-alert-triangle me-1"></i>Vencida</span>',
  MISSING: '<span class="badge bg-warning-lt text-warning"><i class="ti ti-file-alert me-1"></i>No presentada</span>',
};

function fmtDateAr(iso) {
  if (!iso) return '—';
  const s = String(iso).slice(0, 10);
  const [y, m, d] = s.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

class MixinMethods {
  // =========================================================================
  // 1. ABM TIPOS DE DOCUMENTACIÓN EXIGIBLE
  // =========================================================================

  async loadDocumentTypesCatalog() {
    try {
      const res = await apiRequest('/document-types', { signal: this.getTenantSignal?.() });
      this.documentTypes = res?.data || [];
      const badge = document.getElementById('personnel-badge-doc-types-count');
      if (badge) badge.textContent = String(this.documentTypes.length);
      this.renderDocumentTypesTable();
      this.populateJobPositionReqDocSelector();
      this.populateDocReportFilters();
    } catch (err) {
      if (err.name === 'AbortError') return;
      console.error('Error al cargar tipos de documentación:', err);
      const tbody = document.getElementById('doc-types-table-body');
      if (tbody) {
        tbody.innerHTML = `<tr><td colspan="6" class="text-center text-danger py-4">${escapeHtml(err.message)}</td></tr>`;
      }
    }
  }

  renderDocumentTypesTable() {
    const tbody = document.getElementById('doc-types-table-body');
    if (!tbody) return;

    const search = (document.getElementById('doc-types-search-input')?.value || '').trim().toLowerCase();
    const scope = document.getElementById('doc-types-filter-scope')?.value || 'ALL';
    const items = (this.documentTypes || []).filter((dt) => {
      if (search) {
        const hay = `${dt.code || ''} ${dt.name || ''} ${dt.description || ''}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      if (scope === 'GLOBAL' && !dt.appliesToAllPositions) return false;
      if (scope === 'MANDATORY' && !dt.isMandatory) return false;
      if (scope === 'EXPIRING' && !dt.hasExpiration) return false;
      return true;
    });

    if (items.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" class="text-center py-5 text-muted">
            <i class="ti ti-files-off fs-1 d-block mb-2 text-teal"></i>
            <div class="fw-bold text-dark">No hay tipos de documentación registrados</div>
            <div class="small">Creá los documentos exigibles (licencias, matrículas, aptos médicos) para asociarlos a los puestos de trabajo.</div>
          </td>
        </tr>`;
      return;
    }

    tbody.innerHTML = items
      .map((dt) => {
        const chips = [];
        if (dt.isMandatory) chips.push('<span class="badge bg-danger-lt text-danger">Oblig.</span>');
        else chips.push('<span class="badge bg-secondary-lt text-secondary">Opc.</span>');
        if (dt.appliesToAllPositions) chips.push('<span class="badge bg-teal-lt text-teal">Global</span>');
        if (dt.requiresIssueDate) chips.push('<span class="badge bg-azure-lt text-azure">Emisión</span>');
        if (dt.hasExpiration) chips.push('<span class="badge bg-warning-lt text-warning">Vto.</span>');
        if (dt.requiresDigitalCopy) chips.push('<span class="badge bg-indigo-lt text-indigo">Escaneo</span>');
        if (dt.isSensitiveHealthData) chips.push('<span class="badge bg-purple-lt text-purple" title="Ley 25.326: restringido a roles autorizados y excluido de Art. 80">Salud (25.326)</span>');

        return `
          <tr>
            <td class="font-monospace small fw-bold text-nowrap">${escapeHtml(dt.code || '—')}</td>
            <td>
              <div class="fw-bold text-dark text-truncate" style="max-width: 280px;" title="${escapeHtml(dt.name)}">${escapeHtml(dt.name)}</div>
              ${dt.description ? `<small class="text-muted d-block text-truncate" style="max-width: 280px;" title="${escapeHtml(dt.description)}">${escapeHtml(dt.description)}</small>` : ''}
            </td>
            <td><div class="d-flex flex-wrap gap-1">${chips.join('')}</div></td>
            <td class="text-center text-nowrap">${dt.appliesToAllPositions ? '<span class="badge bg-teal-lt text-teal">Todos</span>' : Number(dt.jobPositionsCount || 0)}</td>
            <td class="text-center text-nowrap">${Number(dt.employeeRecordsCount || 0)}</td>
            <td class="text-end text-nowrap">
              <div class="ui-row-actions">
                <button type="button" class="ui-row-btn btn-edit-doc-type" data-id="${escapeHtml(dt.id)}" title="Editar tipo">
                  <i class="ti ti-edit"></i>
                </button>
                <button type="button" class="ui-row-btn ui-row-btn--danger btn-delete-doc-type" data-id="${escapeHtml(dt.id)}" data-name="${escapeHtml(dt.name)}" data-count="${Number(dt.employeeRecordsCount || 0)}" title="Eliminar tipo">
                  <i class="ti ti-trash"></i>
                </button>
              </div>
            </td>
          </tr>`;
      })
      .join('');

    tbody.querySelectorAll('.btn-edit-doc-type').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dt = (this.documentTypes || []).find((x) => x.id === btn.dataset.id);
        if (dt) this.openEditDocTypeModal(dt);
      });
    });
    tbody.querySelectorAll('.btn-delete-doc-type').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.deleteDocType(btn.dataset.id, btn.dataset.name, Number(btn.dataset.count || 0));
      });
    });
  }

  openNewDocTypeModal() {
    document.getElementById('form-doc-type')?.reset();
    document.getElementById('doc-type-form-id').value = '';
    document.getElementById('doc-type-form-alert')?.classList.add('d-none');
    document.getElementById('doc-type-input-mandatory').checked = true;
    document.getElementById('doc-type-input-issue-date').checked = true;
    document.getElementById('doc-type-input-global').checked = false;
    document.getElementById('doc-type-input-expiration').checked = false;
    document.getElementById('doc-type-input-digital-copy').checked = false;
    document.getElementById('doc-type-input-sensitive').checked = false;
    document.getElementById('doc-type-apply-existing-wrap')?.classList.add('d-none');
    document.getElementById('doc-type-input-apply-existing').checked = true;
    document.getElementById('modal-doc-type-form-title').textContent = 'Nuevo Tipo de Documentación';
    getBootstrapModal(document.getElementById('modal-doc-type-form'))?.show();
  }

  openEditDocTypeModal(dt) {
    document.getElementById('doc-type-form-id').value = dt.id;
    document.getElementById('doc-type-input-code').value = dt.code || '';
    document.getElementById('doc-type-input-name').value = dt.name || '';
    document.getElementById('doc-type-input-description').value = dt.description || '';
    document.getElementById('doc-type-input-mandatory').checked = Boolean(dt.isMandatory);
    document.getElementById('doc-type-input-global').checked = Boolean(dt.appliesToAllPositions);
    document.getElementById('doc-type-input-issue-date').checked = Boolean(dt.requiresIssueDate);
    document.getElementById('doc-type-input-expiration').checked = Boolean(dt.hasExpiration);
    document.getElementById('doc-type-input-digital-copy').checked = Boolean(dt.requiresDigitalCopy);
    document.getElementById('doc-type-input-sensitive').checked = Boolean(dt.isSensitiveHealthData);
    document.getElementById('doc-type-apply-existing-wrap')?.classList.toggle('d-none', !dt.appliesToAllPositions);
    document.getElementById('doc-type-input-apply-existing').checked = false;
    document.getElementById('doc-type-form-alert')?.classList.add('d-none');
    document.getElementById('modal-doc-type-form-title').textContent = `Editar Documentación: ${dt.name}`;
    getBootstrapModal(document.getElementById('modal-doc-type-form'))?.show();
  }

  async deleteDocType(id, name, recordsCount = 0) {
    if (recordsCount > 0) {
      showToast(`No se puede eliminar "${name}" porque tiene ${recordsCount} registro(s) en legajos.`, 'warning');
      return;
    }
    this.confirmDeleteAction({
      title: 'Eliminar Tipo de Documentación',
      message: `¿Confirmás dar de baja el tipo de documentación <strong>"${escapeHtml(name)}"</strong>?`,
      warning: 'Se desvinculará de los puestos que lo tengan asignado.',
      confirmText: 'Sí, Eliminar',
      onConfirm: async () => {
        await apiRequest(`/document-types/${id}`, { method: 'DELETE' });
        showToast('Tipo de documentación eliminado correctamente.', 'success');
        await this.loadDocumentTypesCatalog();
        this.loadEmployees?.();
      },
    });
  }

  // =========================================================================
  // 2. ASIGNACIÓN DE DOCUMENTACIÓN EN MODAL DE PUESTO DE TRABAJO
  // =========================================================================

  populateJobPositionReqDocSelector() {
    const sel = document.getElementById('job-position-reqdoc-select');
    if (!sel) return;
    const html = [
      '<option value="">Seleccionar documentación para agregar...</option>',
      ...(this.documentTypes || []).map(
        (dt) =>
          `<option value="${escapeHtml(dt.id)}">${escapeHtml(`${dt.code ? `[${dt.code}] ` : ''}${dt.name}${dt.appliesToAllPositions ? ' (Global)' : ''}`)}</option>`
      ),
    ].join('');
    updateSearchableSelect(sel, html, '');
  }

  async ensureDocumentTypesLoaded() {
    if (!Array.isArray(this.documentTypes)) {
      await this.loadDocumentTypesCatalog();
    } else if (this.documentTypes.length === 0) {
      await this.loadDocumentTypesCatalog();
    }
  }

  setJobPositionReqDocsSelection(docsList = []) {
    const byId = new Map((this.documentTypes || []).map((d) => [d.id, d]));
    this._selectedJobPositionReqDocs = [];
    const seen = new Set();
    for (const item of docsList) {
      const id = typeof item === 'string' ? item : item?.id || item?.documentTypeId;
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const resolved = typeof item === 'object' && item?.name ? item : byId.get(id);
      if (resolved) this._selectedJobPositionReqDocs.push(resolved);
    }
    this.renderJobPositionReqDocsChips();
  }

  preloadGlobalDocsForNewJobPosition() {
    const globals = (this.documentTypes || []).filter((d) => d.appliesToAllPositions);
    this.setJobPositionReqDocsSelection(globals);
  }

  renderJobPositionReqDocsChips() {
    const wrapper = document.getElementById('job-position-reqdocs-selected-wrapper');
    const listEl = document.getElementById('job-position-reqdocs-list');
    const countBadge = document.getElementById('job-position-reqdocs-selected-count');
    const selected = this._selectedJobPositionReqDocs || [];

    if (countBadge) countBadge.textContent = `${selected.length} asignado${selected.length === 1 ? '' : 's'}`;
    if (!wrapper || !listEl) return;

    if (selected.length === 0) {
      wrapper.classList.add('d-none');
      listEl.innerHTML = '';
      return;
    }

    wrapper.classList.remove('d-none');
    listEl.innerHTML = selected
      .map(
        (dt) => `
        <span class="badge bg-white text-dark border d-inline-flex align-items-center gap-1 py-1 px-2">
          <i class="ti ti-file-text text-teal"></i>
          <span>${escapeHtml(dt.name)}</span>
          ${dt.appliesToAllPositions ? '<span class="badge bg-teal-lt text-teal ms-1" style="font-size: 0.62rem;">Global</span>' : ''}
          <button type="button" class="btn-close ms-1 btn-remove-jp-reqdoc" style="font-size: 0.55rem;" data-id="${escapeHtml(dt.id)}" aria-label="Quitar ${escapeHtml(dt.name)}"></button>
        </span>`
      )
      .join('');

    listEl.querySelectorAll('.btn-remove-jp-reqdoc').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._selectedJobPositionReqDocs = (this._selectedJobPositionReqDocs || []).filter((d) => d.id !== btn.dataset.id);
        this.renderJobPositionReqDocsChips();
      });
    });
  }

  // =========================================================================
  // 3. SECCIÓN DOCUMENTAL EN PESTAÑA 1 DEL LEGAJO + CARGA/RENOVACIÓN
  // =========================================================================

  resetEmployeeRequiredDocumentsPanel() {
    const container = document.getElementById('emp-req-docs-container');
    const badge = document.getElementById('emp-req-docs-alert-badge');
    const refreshBtn = document.getElementById('btn-emp-req-docs-refresh');
    if (badge) badge.classList.add('d-none');
    if (refreshBtn) refreshBtn.classList.add('d-none');
    if (container) {
      container.innerHTML = `
        <div class="text-muted small py-2">
          <i class="ti ti-info-circle me-1"></i>Guardá el legajo para consultar y adjuntar la documentación requerida por su puesto de trabajo.
        </div>`;
    }
    this._currentEmployeeDocs = null;
  }

  async loadEmployeeRequiredDocuments(employeeId) {
    const container = document.getElementById('emp-req-docs-container');
    const badge = document.getElementById('emp-req-docs-alert-badge');
    const refreshBtn = document.getElementById('btn-emp-req-docs-refresh');
    if (!container || !employeeId) {
      this.resetEmployeeRequiredDocumentsPanel();
      return;
    }

    if (refreshBtn) refreshBtn.classList.remove('d-none');
    container.innerHTML = '<div class="text-muted small py-2"><span class="spinner-border spinner-border-sm me-2"></span>Consultando documentación requerida...</div>';

    try {
      const res = await apiRequest(`/employees/${employeeId}/documents`, { signal: this.getTenantSignal?.() });
      const data = res?.data;
      this._currentEmployeeDocs = data;
      const items = data?.items || [];
      const summary = data?.summary || {};

      if (badge) {
        const critCount = Number(summary.expiredCount || 0) + Number(summary.missingMandatoryCount || 0);
        if (critCount > 0) {
          badge.className = 'badge bg-danger text-white ms-1';
          badge.textContent = `${critCount} alerta${critCount === 1 ? '' : 's'}`;
        } else if (Number(summary.expiringSoonCount || 0) > 0) {
          badge.className = 'badge bg-azure text-white ms-1';
          badge.textContent = `${summary.expiringSoonCount} por vencer`;
        } else if (items.length > 0) {
          badge.className = 'badge bg-success-lt text-success ms-1';
          badge.textContent = 'Al día';
        } else {
          badge.classList.add('d-none');
        }
      }

      if (items.length === 0) {
        container.innerHTML = `<div class="text-muted small py-2">Este puesto no tiene documentación específica ni global exigida actualmente.</div>`;
        return;
      }

      container.innerHTML = `
        <div class="table-responsive" style="max-height: 230px; overflow-y: auto;">
          <table class="table table-sm table-vcenter mb-0">
            <thead class="sticky-top bg-white" style="z-index: 2;">
              <tr class="text-muted small">
                <th>Documento</th>
                <th class="text-nowrap">Emisión</th>
                <th class="text-nowrap">Vencimiento</th>
                <th>Estado</th>
                <th class="text-end text-nowrap">Acciones</th>
              </tr>
            </thead>
            <tbody>
              ${items
                .map((it) => {
                  const pendingPill = it.pendingSubmission
                    ? `<span class="badge bg-orange-lt text-orange ms-1" title="Presentado en Portal (${escapeHtml(it.pendingSubmission.trackingCode)}). Pendiente de validación por RR.HH.">En Portal</span>`
                    : '';
                  return `
                    <tr>
                      <td>
                        <div class="fw-semibold small text-dark">${escapeHtml(it.name)} ${it.isMandatory ? '<span class="text-danger">*</span>' : ''} ${it.isSensitiveHealthData ? '<i class="ti ti-shield-lock text-purple" title="Dato sensible de salud (Ley 25.326)"></i>' : ''}${pendingPill}</div>
                        ${it.record?.documentNumber ? `<small class="text-muted font-monospace">N° ${escapeHtml(it.record.documentNumber)}</small>` : ''}
                      </td>
                      <td class="small text-nowrap">${fmtDateAr(it.record?.issueDate)}</td>
                      <td class="small text-nowrap">${fmtDateAr(it.record?.expirationDate)}</td>
                      <td class="text-nowrap">${STATUS_BADGE_MAP[it.status] || escapeHtml(it.statusLabel)}</td>
                      <td class="text-end text-nowrap">
                        <div class="ui-row-actions justify-content-end">
                          <button type="button" class="ui-row-btn btn-emp-doc-upload" data-doc-type-id="${escapeHtml(it.documentTypeId)}" title="${it.record ? 'Renovar / Editar' : 'Cargar'}">
                            <i class="ti ${it.record ? 'ti-edit' : 'ti-upload'}"></i>
                          </button>
                          ${
                            it.record?.hasFile
                              ? `<button type="button" class="ui-row-btn btn-emp-doc-dl" data-doc-id="${escapeHtml(it.record.id)}" data-file-name="${escapeHtml(it.record.originalFileName || 'documento')}" title="Descargar copia escaneada">
                                  <i class="ti ti-download"></i>
                                </button>`
                              : ''
                          }
                          ${
                            it.record
                              ? `<button type="button" class="ui-row-btn ui-row-btn--danger btn-emp-doc-del" data-doc-id="${escapeHtml(it.record.id)}" data-doc-name="${escapeHtml(it.name)}" title="Dar de baja del legajo">
                                  <i class="ti ti-trash"></i>
                                </button>`
                              : ''
                          }
                        </div>
                      </td>
                    </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>`;

      container.querySelectorAll('.btn-emp-doc-upload').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = items.find((x) => x.documentTypeId === btn.dataset.docTypeId);
          if (item) this.openEmployeeDocUploadModal(employeeId, item);
        });
      });
      container.querySelectorAll('.btn-emp-doc-dl').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            const { blob, filename } = await apiRequestBlob(`/employees/${employeeId}/documents/${btn.dataset.docId}/file?download=1`);
            triggerBlobDownload(blob, filename || btn.dataset.fileName);
          } catch (err) {
            showToast(err.message || 'No se pudo descargar el archivo.', 'danger');
          }
        });
      });
      container.querySelectorAll('.btn-emp-doc-del').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.deleteEmployeeDocRecord(employeeId, btn.dataset.docId, btn.dataset.docName);
        });
      });
    } catch (err) {
      if (err.name === 'AbortError') return;
      container.innerHTML = `<div class="text-danger small py-2">${escapeHtml(err.message)}</div>`;
    }
  }

  openEmployeeDocUploadModal(employeeId, item) {
    document.getElementById('form-employee-doc')?.reset();
    document.getElementById('emp-doc-employee-id').value = employeeId;
    document.getElementById('emp-doc-type-id').value = item.documentTypeId;
    document.getElementById('emp-doc-record-id').value = item.record?.id || '';
    document.getElementById('emp-doc-form-alert')?.classList.add('d-none');

    document.getElementById('modal-employee-doc-title').textContent = `${item.record ? 'Renovar / Editar' : 'Cargar'}: ${item.name}`;
    document.getElementById('emp-doc-input-issue-date').value = item.record?.issueDate || '';
    document.getElementById('emp-doc-input-exp-date').value = item.record?.expirationDate || '';
    document.getElementById('emp-doc-input-number').value = item.record?.documentNumber || '';
    document.getElementById('emp-doc-input-notes').value = item.record?.notes || '';

    const issueWrap = document.getElementById('emp-doc-issue-wrap');
    const expWrap = document.getElementById('emp-doc-exp-wrap');
    const issueLabel = document.getElementById('emp-doc-issue-label');
    const expLabel = document.getElementById('emp-doc-exp-label');
    const fileLabel = document.getElementById('emp-doc-file-label');
    const currentFileEl = document.getElementById('emp-doc-current-file-info');

    if (issueWrap) issueWrap.classList.toggle('d-none', !item.requiresIssueDate && !item.record?.issueDate);
    if (issueLabel) issueLabel.classList.toggle('required', Boolean(item.requiresIssueDate));
    if (expWrap) expWrap.classList.toggle('d-none', !item.hasExpiration && !item.record?.expirationDate);
    if (expLabel) expLabel.classList.toggle('required', Boolean(item.hasExpiration));
    if (fileLabel) fileLabel.classList.toggle('required', Boolean(item.requiresDigitalCopy && !item.record?.hasFile));

    if (currentFileEl) {
      if (item.record?.hasFile) {
        currentFileEl.textContent = `Archivo actual: ${item.record.originalFileName || 'Adjunto cargado'} (podés dejar vacío para conservarlo o elegir uno nuevo para reemplazarlo).`;
        currentFileEl.classList.remove('d-none');
      } else {
        currentFileEl.classList.add('d-none');
      }
    }

    getBootstrapModal(document.getElementById('modal-employee-doc-form'))?.show();
  }

  async deleteEmployeeDocRecord(employeeId, docId, docName) {
    this.confirmDeleteAction({
      title: 'Dar de Baja Documentación del Legajo',
      message: `¿Confirmás quitar el registro de <strong>"${escapeHtml(docName)}"</strong> del legajo?`,
      warning: 'El movimiento quedará asentado automáticamente en el Historial Laboral del empleado.',
      confirmText: 'Sí, Dar de Baja',
      onConfirm: async () => {
        await apiRequest(`/employees/${employeeId}/documents/${docId}`, { method: 'DELETE' });
        showToast('Documentación dada de baja (registrado en Historial Laboral).', 'success');
        await this.loadEmployeeRequiredDocuments(employeeId);
        this.loadEmployees?.();
      },
    });
  }

  // =========================================================================
  // 4. INFORMES, IMPRESIÓN A4, PDF Y NOTIFICACIONES PROACTIVAS (OPCIÓN 4A)
  // =========================================================================

  populateDocReportFilters() {
    const typeSel = document.getElementById('doc-report-type-select');
    const deptSel = document.getElementById('doc-report-dept-select');
    const posSel = document.getElementById('doc-report-pos-select');

    if (typeSel) {
      const cur = typeSel.value || 'ALL';
      const html = [
        '<option value="ALL">Todos los tipos</option>',
        ...(this.documentTypes || []).map(
          (dt) =>
            `<option value="${escapeHtml(dt.id)}">${escapeHtml(`${dt.code ? `[${dt.code}] ` : ''}${dt.name}`)}</option>`
        ),
      ].join('');
      updateSearchableSelect(typeSel, html, cur);
    }
    if (deptSel && Array.isArray(this.departments)) {
      const cur = deptSel.value || 'ALL';
      const html = [
        '<option value="ALL">Todos los sectores</option>',
        ...this.departments.map((d) => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.name)}</option>`),
      ].join('');
      updateSearchableSelect(deptSel, html, cur);
    }
    if (posSel && Array.isArray(this.jobPositions)) {
      const cur = posSel.value || 'ALL';
      const html = [
        '<option value="ALL">Todos los puestos</option>',
        ...this.jobPositions.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`),
      ].join('');
      updateSearchableSelect(posSel, html, cur);
    }
  }

  _getDocReportQueryParams() {
    const params = new URLSearchParams();
    params.set('documentTypeId', document.getElementById('doc-report-type-select')?.value || 'ALL');
    params.set('statusFilter', document.getElementById('doc-report-status-select')?.value || 'EXPIRED_OR_MISSING');
    params.set('departmentId', document.getElementById('doc-report-dept-select')?.value || 'ALL');
    params.set('jobPositionId', document.getElementById('doc-report-pos-select')?.value || 'ALL');
    params.set('employeeStatus', document.getElementById('doc-report-emp-status')?.value || 'ACTIVE');
    params.set('expiringDays', String(document.getElementById('doc-report-exp-days')?.value || 30));
    return params;
  }

  async runDocComplianceReport() {
    const container = document.getElementById('doc-report-results-container');
    const kpiWrap = document.getElementById('doc-report-summary-kpis');
    const btnPrint = document.getElementById('btn-doc-report-print');
    const btnPdf = document.getElementById('btn-doc-report-pdf');
    const btnNotify = document.getElementById('btn-doc-report-notify');
    if (!container) return;

    container.innerHTML = '<div class="text-center py-4 text-muted"><span class="spinner-border spinner-border-sm me-2"></span>Analizando documentación...</div>';

    try {
      const params = this._getDocReportQueryParams();
      const res = await apiRequest(`/document-reports/compliance?${params.toString()}`, {
        signal: this.getTenantSignal?.(),
      });
      const report = res?.data;
      this._lastDocReport = report;
      const rows = report?.rows || [];
      const sum = report?.summary || {};

      document.getElementById('doc-kpi-evaluated').textContent = String(sum.totalEvaluated || 0);
      document.getElementById('doc-kpi-expired').textContent = String(sum.expiredCount || 0);
      document.getElementById('doc-kpi-missing').textContent = String(sum.missingCount || 0);
      document.getElementById('doc-kpi-expiring').textContent = String(sum.expiringSoonCount || 0);
      document.getElementById('doc-kpi-valid').textContent = String(sum.validCount || 0);
      kpiWrap?.classList.remove('d-none');

      const printComp = document.getElementById('doc-report-print-company');
      const printMeta = document.getElementById('doc-report-print-meta');
      if (printComp) printComp.textContent = this.activeCompany?.name || 'Empresa';
      if (printMeta) {
        printMeta.textContent = `Emitido: ${fmtDateAr(report.generatedAtAr)} | Registros: ${rows.length} | Vencidos: ${sum.expiredCount} | No presentados: ${sum.missingCount} | Por vencer: ${sum.expiringSoonCount}`;
      }

      btnPrint?.classList.toggle('d-none', rows.length === 0);
      btnPdf?.classList.toggle('d-none', rows.length === 0);
      const hasActionable = rows.some((r) => r.status !== 'VALID');
      btnNotify?.classList.toggle('d-none', !hasActionable);

      if (rows.length === 0) {
        container.innerHTML = `
          <div class="text-center py-5 text-muted border rounded bg-light-subtle">
            <i class="ti ti-circle-check fs-1 d-block mb-2 text-success"></i>
            <div class="fw-bold text-dark">Sin registros para los filtros seleccionados</div>
            <div class="small">Todos los colaboradores evaluados cumplen con la documentación filtrada.</div>
          </div>`;
        return;
      }

      const uniqueEmps = sum.uniqueAffectedEmployees !== undefined
        ? sum.uniqueAffectedEmployees
        : new Set(rows.map((r) => r.employeeId)).size;
      const selectableCount = rows.filter((r) => r.status !== 'VALID' && r.employeeStatus === 'ACTIVE').length;

      container.innerHTML = `
        <div class="card border shadow-none mb-0">
          <div class="card-body p-0">
            <div class="table-responsive" style="max-height: calc(100vh - 495px); min-height: 175px; overflow: auto;">
              <table class="pers-table doc-report-table table-vcenter mb-0">
                <thead class="sticky-top bg-light" style="z-index: 2;">
                  <tr>
                    <th class="d-print-none" style="width: 30px;"><input type="checkbox" class="form-check-input" id="doc-report-check-all" checked></th>
                    <th style="width: 56px;">Leg.</th>
                    <th style="width: 22%;">Colaborador</th>
                    <th style="width: 19%;">Puesto / Sector</th>
                    <th>Documentación</th>
                    <th class="text-nowrap" style="width: 82px;">Emisión</th>
                    <th class="text-nowrap" style="width: 86px;">Vencimiento</th>
                    <th style="width: 108px;">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  ${rows
                    .map((r) => {
                      const canNotify = r.status !== 'VALID' && r.employeeStatus === 'ACTIVE';
                      return `
                        <tr>
                          <td class="d-print-none">
                            ${canNotify ? `<input type="checkbox" class="form-check-input doc-report-row-check" value="${escapeHtml(r.employeeId)}" checked>` : ''}
                          </td>
                          <td class="font-monospace small fw-bold">${escapeHtml(r.fileNumber)}</td>
                          <td>
                            <div class="fw-bold text-dark">${escapeHtml(r.fullName)}</div>
                            <small class="text-muted">${escapeHtml(r.email || 'Sin email')}</small>
                          </td>
                          <td>
                            <div class="fw-semibold">${escapeHtml(r.jobPositionName)}</div>
                            <small class="text-muted">${escapeHtml(r.departmentName)}</small>
                          </td>
                          <td>
                            <div class="fw-semibold">${escapeHtml(r.documentName)} ${r.isMandatory ? '<span class="text-danger">*</span>' : ''}</div>
                            ${r.pendingPortalTrackingCode ? `<small class="text-orange"><i class="ti ti-clock me-1"></i>En Portal (${escapeHtml(r.pendingPortalTrackingCode)})</small>` : ''}
                          </td>
                          <td class="text-nowrap">${fmtDateAr(r.issueDate)}</td>
                          <td class="text-nowrap">${fmtDateAr(r.expirationDate)}</td>
                          <td class="text-nowrap">${STATUS_BADGE_MAP[r.status] || escapeHtml(r.statusLabel)}</td>
                        </tr>`;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>
          <div class="card-footer py-1 px-3 bg-light-subtle d-flex flex-wrap justify-content-between align-items-center gap-2 small text-muted" id="doc-report-footer">
            <span>Mostrando <strong class="text-dark">${rows.length}</strong> registro${rows.length === 1 ? '' : 's'} &bull; <strong class="text-dark">${uniqueEmps}</strong> colaborador${uniqueEmps === 1 ? '' : 'es'} alcanzado${uniqueEmps === 1 ? '' : 's'}</span>
            <span id="doc-report-selected-count">${selectableCount} seleccionado${selectableCount === 1 ? '' : 's'} para notificar</span>
          </div>
        </div>`;

      const updateSelectedCounter = () => {
        const countEl = document.getElementById('doc-report-selected-count');
        if (!countEl) return;
        const checkedCount = container.querySelectorAll('.doc-report-row-check:checked').length;
        countEl.textContent = `${checkedCount} seleccionado${checkedCount === 1 ? '' : 's'} para notificar`;
      };

      document.getElementById('doc-report-check-all')?.addEventListener('change', (e) => {
        container.querySelectorAll('.doc-report-row-check').forEach((chk) => {
          chk.checked = e.target.checked;
        });
        updateSelectedCounter();
      });
      container.querySelectorAll('.doc-report-row-check').forEach((chk) => {
        chk.addEventListener('change', updateSelectedCounter);
      });
    } catch (err) {
      if (err.name === 'AbortError') return;
      container.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
    }
  }

  printDocComplianceReportA4() {
    const report = this._lastDocReport;
    if (!report || !Array.isArray(report.rows) || report.rows.length === 0) {
      showToast('Generá primero un informe con datos para imprimir.', 'warning');
      return;
    }

    let printContainer = document.getElementById('doc-report-print-container');
    if (!printContainer) {
      printContainer = document.createElement('div');
      printContainer.id = 'doc-report-print-container';
      printContainer.className = 'd-none';
      document.body.appendChild(printContainer);
    }

    const sum = report.summary || {};
    const statusTextColor = {
      EXPIRED: '#b91c1c',
      MISSING: '#b45309',
      EXPIRING_SOON: '#0369a1',
      VALID: '#047857',
    };

    const rowsHtml = report.rows
      .map((r) => {
        const color = statusTextColor[r.status] || '#0f172a';
        const statusTxt = r.pendingPortalTrackingCode
          ? `${r.statusLabel} (Portal: ${r.pendingPortalTrackingCode})`
          : r.statusLabel;
        return `
          <tr>
            <td style="font-family: monospace; white-space: nowrap;">${escapeHtml(r.fileNumber || '-')}</td>
            <td><strong>${escapeHtml(r.fullName)}</strong>${r.email ? `<br><span style="color:#475569;">${escapeHtml(r.email)}</span>` : ''}</td>
            <td>${escapeHtml(r.jobPositionName)}<br><span style="color:#475569;">${escapeHtml(r.departmentName)}</span></td>
            <td>${escapeHtml(r.documentName)}${r.isMandatory ? ' *' : ''}</td>
            <td style="text-align:center; white-space: nowrap;">${r.isMandatory ? 'Sí' : 'No'}</td>
            <td style="white-space: nowrap;">${fmtDateAr(r.issueDate)}</td>
            <td style="white-space: nowrap;">${fmtDateAr(r.expirationDate)}</td>
            <td style="color:${color}; font-weight:700; white-space: nowrap;">${escapeHtml(statusTxt)}</td>
          </tr>`;
      })
      .join('');

    printContainer.innerHTML = `
      <div style="margin-bottom: 10px; border-bottom: 2px solid #0F1E36; padding-bottom: 8px;">
        <div style="font-size: 16px; font-weight: 800; color: #0F1E36;">${escapeHtml(this.activeCompany?.name || 'Empresa')}</div>
        <div style="font-size: 13px; font-weight: 700; color: #065F46; margin-top: 2px;">Informe de Documentación Requerida y Vencimientos</div>
        <div style="font-size: 10px; color: #475569; margin-top: 3px;">
          Fecha de emisión: ${escapeHtml(fmtDateAr(report.generatedAtAr))} &nbsp;|&nbsp;
          Registros listados: <strong>${report.rows.length}</strong> &nbsp;|&nbsp;
          Evaluados: ${Number(sum.totalEvaluated || 0)} &nbsp;|&nbsp;
          Vencidos: ${Number(sum.expiredCount || 0)} &nbsp;|&nbsp;
          No presentados: ${Number(sum.missingCount || 0)} &nbsp;|&nbsp;
          Por vencer: ${Number(sum.expiringSoonCount || 0)} &nbsp;|&nbsp;
          Vigentes: ${Number(sum.validCount || 0)}
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th style="width: 56px;">Leg.</th>
            <th style="width: 190px;">Colaborador</th>
            <th style="width: 165px;">Puesto / Sector</th>
            <th>Documentación</th>
            <th style="width: 44px; text-align:center;">Oblig.</th>
            <th style="width: 72px;">Emisión</th>
            <th style="width: 76px;">Vencimiento</th>
            <th style="width: 120px;">Estado</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <div style="margin-top: 10px; padding-top: 6px; border-top: 1px solid #cbd5e1; font-size: 9px; color: #64748b; text-align: center;">
        Uso interno de RR.HH. — Los vencimientos requieren intimación previa fehaciente (Art. 63 LCT). No incluye datos clínicos ni diagnósticos (Ley N° 25.326).
      </div>
    `;

    printContainer.classList.remove('d-none');
    document.body.classList.add('doc-report-printing');

    const cleanup = () => {
      document.body.classList.remove('doc-report-printing');
      printContainer.classList.add('d-none');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);

    setTimeout(() => {
      window.print();
    }, 100);
  }

  async notifySelectedFromDocReport() {
    const btn = document.getElementById('btn-doc-report-notify');
    const checked = Array.from(document.querySelectorAll('.doc-report-row-check:checked')).map((c) => c.value);
    const employeeIds = [...new Set(checked)];
    if (employeeIds.length === 0) {
      showToast('Seleccioná al menos un colaborador con documentación pendiente o vencida.', 'warning');
      return;
    }

    await withSubmitLock(btn, async () => {
      try {
        const res = await apiRequest('/document-reports/notify', {
          method: 'POST',
          body: JSON.stringify({
            employeeIds,
            documentTypeId: document.getElementById('doc-report-type-select')?.value || 'ALL',
            expiringDays: Number(document.getElementById('doc-report-exp-days')?.value || 30),
          }),
        });
        const d = res?.data || {};
        showToast(
          `Notificados: ${d.notifiedCount || 0}. Omitidos: ${d.skippedCount || 0}${d.skippedCount ? ' (ya notificados en 24 hs o sin alertas).' : '.'}`,
          'success'
        );
      } catch (err) {
        showToast(err.message || 'Error al enviar notificaciones.', 'danger');
      }
    });
  }

  // =========================================================================
  // 5. EVENTOS Y BOOTSTRAP
  // =========================================================================

  setupDocumentModals() {
    if (this._docModalsBound) return;
    this._docModalsBound = true;

    initSearchableSelect(document.getElementById('job-position-reqdoc-select'), { placeholder: 'Buscar documentación...' });
    initSearchableSelect(document.getElementById('doc-report-type-select'), { placeholder: 'Todos los tipos' });
    initSearchableSelect(document.getElementById('doc-report-dept-select'), { placeholder: 'Todos los sectores' });
    initSearchableSelect(document.getElementById('doc-report-pos-select'), { placeholder: 'Todos los puestos' });

    document.getElementById('side-personnel-doc-types')?.addEventListener('shown.bs.tab', () => {
      this.loadDocumentTypesCatalog();
    });
    document.getElementById('side-personnel-doc-reports')?.addEventListener('shown.bs.tab', () => {
      this.ensureDocumentTypesLoaded().then(() => this.populateDocReportFilters());
    });

    document.getElementById('doc-types-search-input')?.addEventListener('input', () => this.renderDocumentTypesTable());
    document.getElementById('doc-types-filter-scope')?.addEventListener('change', () => this.renderDocumentTypesTable());
    document.getElementById('btn-open-new-doc-type-modal')?.addEventListener('click', () => this.openNewDocTypeModal());

    document.getElementById('doc-type-input-global')?.addEventListener('change', (e) => {
      document.getElementById('doc-type-apply-existing-wrap')?.classList.toggle('d-none', !e.target.checked);
    });

    document.getElementById('btn-add-job-position-reqdoc')?.addEventListener('click', () => {
      const sel = document.getElementById('job-position-reqdoc-select');
      const id = sel?.value;
      if (!id) return;
      const dt = (this.documentTypes || []).find((x) => x.id === id);
      if (!dt) return;
      if (!Array.isArray(this._selectedJobPositionReqDocs)) this._selectedJobPositionReqDocs = [];
      if (!this._selectedJobPositionReqDocs.some((x) => x.id === dt.id)) {
        this._selectedJobPositionReqDocs.push(dt);
        this.renderJobPositionReqDocsChips();
      }
      if (sel.tomselect) sel.tomselect.clear();
      else sel.value = '';
    });

    document.getElementById('btn-emp-req-docs-refresh')?.addEventListener('click', () => {
      const empId = document.getElementById('employee-form-id')?.value;
      if (empId) this.loadEmployeeRequiredDocuments(empId);
    });

    document.getElementById('form-doc-type')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btn-save-doc-type');
      const alertBox = document.getElementById('doc-type-form-alert');
      alertBox?.classList.add('d-none');

      const id = document.getElementById('doc-type-form-id').value;
      const payload = {
        code: document.getElementById('doc-type-input-code').value.trim().toUpperCase() || null,
        name: document.getElementById('doc-type-input-name').value.trim(),
        description: document.getElementById('doc-type-input-description').value.trim() || null,
        isMandatory: document.getElementById('doc-type-input-mandatory').checked,
        appliesToAllPositions: document.getElementById('doc-type-input-global').checked,
        requiresIssueDate: document.getElementById('doc-type-input-issue-date').checked,
        hasExpiration: document.getElementById('doc-type-input-expiration').checked,
        requiresDigitalCopy: document.getElementById('doc-type-input-digital-copy').checked,
        isSensitiveHealthData: document.getElementById('doc-type-input-sensitive').checked,
        applyToExistingPositions:
          document.getElementById('doc-type-input-global').checked &&
          document.getElementById('doc-type-input-apply-existing').checked,
      };

      await withSubmitLock(btn, async () => {
        try {
          if (id) {
            await apiRequest(`/document-types/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
            showToast('Tipo de documentación actualizado.', 'success');
          } else {
            await apiRequest('/document-types', { method: 'POST', body: JSON.stringify(payload) });
            showToast('Tipo de documentación creado correctamente.', 'success');
          }
          getBootstrapModal(document.getElementById('modal-doc-type-form'))?.hide();
          await this.loadDocumentTypesCatalog();
          this.loadEmployees?.();
        } catch (err) {
          if (alertBox) {
            alertBox.textContent = err.message;
            alertBox.classList.remove('d-none');
          }
        }
      });
    });

    document.getElementById('form-employee-doc')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btn-save-emp-doc');
      const alertBox = document.getElementById('emp-doc-form-alert');
      alertBox?.classList.add('d-none');

      const employeeId = document.getElementById('emp-doc-employee-id').value;
      const docTypeId = document.getElementById('emp-doc-type-id').value;
      const recordId = document.getElementById('emp-doc-record-id').value;
      const fileInput = document.getElementById('emp-doc-input-file');

      const formData = new FormData();
      formData.append('documentTypeId', docTypeId);
      formData.append('issueDate', document.getElementById('emp-doc-input-issue-date').value || '');
      formData.append('expirationDate', document.getElementById('emp-doc-input-exp-date').value || '');
      formData.append('documentNumber', document.getElementById('emp-doc-input-number').value.trim());
      formData.append('notes', document.getElementById('emp-doc-input-notes').value.trim());
      if (fileInput?.files?.[0]) formData.append('file', fileInput.files[0]);

      await withSubmitLock(btn, async () => {
        try {
          const endpoint = recordId
            ? `/employees/${employeeId}/documents/${recordId}`
            : `/employees/${employeeId}/documents`;
          await apiRequest(endpoint, {
            method: recordId ? 'PUT' : 'POST',
            body: formData,
          });
          showToast('Documentación guardada y registrada en el Historial Laboral.', 'success');
          getBootstrapModal(document.getElementById('modal-employee-doc-form'))?.hide();
          await this.loadEmployeeRequiredDocuments(employeeId);
          this.loadEmployees?.();
        } catch (err) {
          if (alertBox) {
            alertBox.textContent = err.message;
            alertBox.classList.remove('d-none');
          }
        }
      });
    });

    document.getElementById('btn-doc-report-execute')?.addEventListener('click', () => this.runDocComplianceReport());
    document.getElementById('btn-doc-report-notify')?.addEventListener('click', () => this.notifySelectedFromDocReport());
    document.getElementById('btn-doc-report-print')?.addEventListener('click', () => {
      this.printDocComplianceReportA4();
    });
    document.getElementById('btn-doc-report-pdf')?.addEventListener('click', async () => {
      try {
        const params = this._getDocReportQueryParams();
        const { blob, filename } = await apiRequestBlob(`/document-reports/compliance/pdf?${params.toString()}`);
        triggerBlobDownload(blob, filename || 'informe-documentacion-puestos.pdf');
      } catch (err) {
        showToast(err.message || 'Error al generar PDF.', 'danger');
      }
    });
  }
}

export function registerPersonnelDocumentsMethods(proto) {
  const descriptors = Object.getOwnPropertyDescriptors(MixinMethods.prototype);
  delete descriptors.constructor;
  Object.defineProperties(proto, descriptors);
}
