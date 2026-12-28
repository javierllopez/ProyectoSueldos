import { escapeHtml } from './utils/sanitize.js?v=sanitize-1.0';

/**
 * Cliente HTTP para consumir la API REST de Nómina Activa.
 * Administra Access Token solo en memoria JS (Refresh Token vía cookie HttpOnly SameSite=Strict).
 */

const API_BASE = '/api/v1';

let _accessToken = null;
let refreshInFlightPromise = null;
let redirectingToLogin = false;

function clearLegacyTokenStorage() {
  try {
    localStorage.removeItem('ps_access_token');
    localStorage.removeItem('ps_refresh_token');
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
  } catch (_) {
    // Storage no disponible
  }
}
clearLegacyTokenStorage();

export const storage = {
  getToken: () => _accessToken,
  getRefreshToken: () => null,
  getUser: () => {
    try {
      return JSON.parse(localStorage.getItem('ps_user'));
    } catch {
      return null;
    }
  },
  getActiveCompanyId: () => localStorage.getItem('ps_active_company_id'),

  setSession: ({ accessToken, user }) => {
    clearLegacyTokenStorage();
    if (accessToken) _accessToken = accessToken;
    if (user) localStorage.setItem('ps_user', JSON.stringify(user));
  },

  setUser: (user) => {
    if (user) {
      localStorage.setItem('ps_user', JSON.stringify(user));
    }
  },

  setActiveCompanyId: (companyId) => {
    if (companyId) {
      localStorage.setItem('ps_active_company_id', companyId);
    } else {
      localStorage.removeItem('ps_active_company_id');
    }
  },

  clearSession: () => {
    _accessToken = null;
    clearLegacyTokenStorage();
    localStorage.removeItem('ps_user');
    localStorage.removeItem('ps_active_company_id');
  },
};

function buildApiHeaders(options = {}) {
  const token = storage.getToken();
  const activeCompanyId = storage.getActiveCompanyId();
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (activeCompanyId) {
    headers['x-company-id'] = activeCompanyId;
  }
  return headers;
}

let _defaultTenantSignalProvider = null;

export function setDefaultTenantSignalProvider(fn) {
  _defaultTenantSignalProvider = typeof fn === 'function' ? fn : null;
}

async function fetchWithAuthRetry(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
  const headers = buildApiHeaders(options);
  const originalCompanyId = headers['x-company-id'] || null;

  const fetchOptions = { ...options };
  const methodUpper = String(fetchOptions.method || 'GET').toUpperCase();
  if (
    !fetchOptions.signal &&
    methodUpper === 'GET' &&
    !endpoint.startsWith('/auth') &&
    !endpoint.startsWith('/companies') &&
    _defaultTenantSignalProvider
  ) {
    const defaultSignal = _defaultTenantSignalProvider();
    if (defaultSignal) fetchOptions.signal = defaultSignal;
  }

  let body = fetchOptions.body;
  if (body && typeof body === 'object' && !(body instanceof FormData) && !(body instanceof Blob)) {
    body = JSON.stringify(body);
  }

  let response = await fetch(url, {
    ...fetchOptions,
    credentials: 'same-origin',
    headers,
    body,
  });

  if (response.status === 401 && !endpoint.includes('/auth/')) {
    const refreshed = await attemptTokenRefresh();
    if (refreshed) {
      if (fetchOptions.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const currentCompanyId = storage.getActiveCompanyId();
      if (originalCompanyId && currentCompanyId && originalCompanyId !== currentCompanyId) {
        throw new DOMException('Tenant switched during auth refresh', 'AbortError');
      }
      const retryHeaders = {
        ...headers,
        Authorization: `Bearer ${storage.getToken()}`,
      };
      response = await fetch(url, {
        ...fetchOptions,
        credentials: 'same-origin',
        headers: retryHeaders,
        body,
      });
    }
    if (!refreshed || response.status === 401) {
      storage.clearSession();
      if (!redirectingToLogin) {
        redirectingToLogin = true;
        window.location.href = '/login.html?expired=1';
      }
      const authError = new Error('Tu sesión ha expirado. Por favor, iniciá sesión nuevamente.');
      authError.status = 401;
      throw authError;
    }
  }

  return response;
}

/**
 * Realiza una petición a la API REST inyectando cabeceras de auth y tenant.
 */
export async function apiRequest(endpoint, options = {}) {
  const response = await fetchWithAuthRetry(endpoint, options);

  if (response.status === 204) {
    return null;
  }

  let data;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await response.json();
  } else {
    const text = await response.text();
    data = { error: { message: text || response.statusText || 'Error en la petición' } };
  }

  if (!response.ok) {
    const rawDetails = data.error?.details;
    const detailsList = Array.isArray(rawDetails) ? rawDetails : [];
    const detailsText =
      detailsList.length > 0
        ? ` (${detailsList.map((d) => (d.field ? `${d.field}: ${d.message}` : d.message)).join('; ')})`
        : '';
    const baseMsg = data.error?.message || `Error ${response.status}: ${response.statusText}`;
    const error = new Error(`${baseMsg}${detailsText}`);
    error.status = response.status;
    error.details = rawDetails !== undefined ? rawDetails : detailsList;
    throw error;
  }

  return data;
}

export async function apiRequestBlob(endpoint, options = {}) {
  const response = await fetchWithAuthRetry(endpoint, options);
  if (!response.ok) {
    const errJson = await response.json().catch(() => ({}));
    const error = new Error(errJson?.error?.message || errJson?.message || `Error ${response.status}`);
    error.status = response.status;
    throw error;
  }
  const disp = response.headers.get('content-disposition') || '';
  const utf8Match = disp.match(/filename\*=UTF-8''([^;]+)/i);
  const asciiMatch = disp.match(/filename="?([^";]+)"?/i);
  let filename = null;
  if (utf8Match) {
    try {
      filename = decodeURIComponent(utf8Match[1]);
    } catch {
      filename = utf8Match[1];
    }
  } else if (asciiMatch) {
    filename = asciiMatch[1];
  }
  return {
    blob: await response.blob(),
    headers: response.headers,
    filename,
  };
}

/**
 * Inicializa sesión en memoria a partir de la cookie HttpOnly /auth/refresh.
 */
export async function bootstrapSession() {
  if (_accessToken) return true;
  return attemptTokenRefresh();
}

/**
 * Intenta refrescar el Access Token usando la cookie HttpOnly SameSite=Strict.
 * Implementa Mutex con promesa compartida para evitar carreras ante múltiples 401 simultáneos.
 */
async function attemptTokenRefresh() {
  if (refreshInFlightPromise) {
    return refreshInFlightPromise;
  }

  refreshInFlightPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });

      if (!res.ok) return false;

      const data = await res.json();
      if (!data?.data?.accessToken) return false;

      storage.setSession({
        accessToken: data.data.accessToken,
        user: data.data.user || storage.getUser(),
      });

      return true;
    } catch {
      return false;
    } finally {
      refreshInFlightPromise = null;
    }
  })();

  return refreshInFlightPromise;
}

/**
 * Muestra una notificación flotante (Toast) usando clases de Tabler/Bootstrap sin HTML inyectado.
 */
export function showToast(message, type = 'success') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const toastEl = document.createElement('div');
  const bgClass = type === 'success' ? 'bg-success text-white' : type === 'danger' ? 'bg-danger text-white' : 'bg-primary text-white';
  const icon = type === 'success' ? 'ti-check' : type === 'danger' ? 'ti-alert-triangle' : 'ti-info-circle';

  toastEl.className = `toast align-items-center ${bgClass} border-0 show mb-2 shadow`;
  toastEl.setAttribute('role', 'alert');

  const wrapper = document.createElement('div');
  wrapper.className = 'd-flex';

  const body = document.createElement('div');
  body.className = 'toast-body d-flex align-items-center gap-2';

  const iconEl = document.createElement('i');
  iconEl.className = `ti ${icon}`;

  const msgSpan = document.createElement('span');
  msgSpan.textContent = message === null || message === undefined ? '' : String(message);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn-close btn-close-white me-2 m-auto';
  closeBtn.setAttribute('data-bs-dismiss', 'toast');

  body.appendChild(iconEl);
  body.appendChild(msgSpan);
  wrapper.appendChild(body);
  wrapper.appendChild(closeBtn);
  toastEl.appendChild(wrapper);

  container.appendChild(toastEl);

  setTimeout(() => {
    toastEl.classList.remove('show');
    setTimeout(() => toastEl.remove(), 300);
  }, 4000);
}

export { escapeHtml };

