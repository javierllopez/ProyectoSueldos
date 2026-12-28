const API_BASE = '/api/v1/portal';

// Token de acceso estrictamente en memoria JS (cero persistencia en localStorage)
let _portalAccessToken = null;
let _refreshPromise = null;

export function setPortalToken(token) {
  _portalAccessToken = token || null;
}

export function getPortalToken() {
  return _portalAccessToken;
}

export async function bootstrapPortalSession() {
  if (_refreshPromise) return _refreshPromise;
  _refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'same-origin',
      });
      if (!res.ok) {
        _portalAccessToken = null;
        return false;
      }
      const json = await res.json();
      const token = json?.data?.accessToken;
      if (!token) return false;
      _portalAccessToken = token;
      return true;
    } catch {
      _portalAccessToken = null;
      return false;
    } finally {
      _refreshPromise = null;
    }
  })();
  return _refreshPromise;
}

export async function portalRequest(path, options = {}, retry = true) {
  const headers = { ...(options.headers || {}) };
  if (!(options.body instanceof FormData) && !headers['Content-Type'] && options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (_portalAccessToken) {
    headers.Authorization = `Bearer ${_portalAccessToken}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'same-origin',
  });

  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    const refreshed = await bootstrapPortalSession();
    if (refreshed) return portalRequest(path, options, false);
  }

  let data = null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await res.json();
  }

  if (!res.ok) {
    const err = new Error(data?.error?.message || `Error HTTP ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export async function portalRequestBlob(path, retry = true) {
  const headers = {};
  if (_portalAccessToken) headers.Authorization = `Bearer ${_portalAccessToken}`;
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'GET',
    headers,
    credentials: 'same-origin',
  });
  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    const refreshed = await bootstrapPortalSession();
    if (refreshed) return portalRequestBlob(path, false);
  }
  if (!res.ok) {
    let msg = `Error HTTP ${res.status}`;
    try {
      const json = await res.json();
      if (json?.error?.message) msg = json.error.message;
    } catch {}
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  const disp = res.headers.get('content-disposition') || '';
  const utf8Match = disp.match(/filename\*=UTF-8''([^;]+)/i);
  const asciiMatch = disp.match(/filename="?([^";]+)"?/i);
  let filename = 'archivo.pdf';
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
    blob: await res.blob(),
    filename,
  };
}
