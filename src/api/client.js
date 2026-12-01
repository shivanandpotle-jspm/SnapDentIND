/**
 * Normalizes the API base URL to ensure it always targets the '/api' prefix
 * and avoids duplicate or missing slashes.
 */
const normalizeApiBaseUrl = () => {
  let url = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').trim();
  url = url.replace(/\/+$/, '');
  if (!url.endsWith('/api')) {
    url = `${url}/api`;
  }
  return url;
};

export const API_URL = normalizeApiBaseUrl();

// In-memory auth token fallback (used alongside HttpOnly cookies; never stored in localStorage)
let memoryToken = null;
export const setAuthToken = (token) => {
  memoryToken = token || null;
};
export const getAuthToken = () => memoryToken;

const clearSensitiveStorage = () => {
  try {
    localStorage.removeItem('snapdent_token');
    localStorage.removeItem('snapdent_user');
    localStorage.removeItem('snapdent_admin');
    localStorage.removeItem('snapdent_vendors');
  } catch (e) {}
};

// Proactively clean any legacy sensitive localStorage keys from earlier sessions
clearSensitiveStorage();

const isProtectedPath = (pathname) => {
  if (pathname.startsWith('/admin')) {
    return !(
      pathname.startsWith('/admin/login') ||
      pathname.startsWith('/admin/setup') ||
      pathname.startsWith('/admin/forgot-password') ||
      pathname.startsWith('/admin/reset-password') ||
      pathname.startsWith('/admin/accept-invitation')
    );
  }
  if (pathname.startsWith('/vendor')) {
    return !(
      pathname.startsWith('/vendor/login') ||
      pathname.startsWith('/vendor/register')
    );
  }
  return (
    pathname === '/profile' ||
    pathname === '/shipping' ||
    pathname === '/payment' ||
    pathname === '/order-success'
  );
};

/**
 * Base API client with HttpOnly cookie credentials + memory token fallback.
 */
const api = async (endpoint, options = {}) => {
  const config = {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(memoryToken && { Authorization: `Bearer ${memoryToken}` }),
      ...options.headers,
    },
    ...options,
  };

  // Don't set Content-Type for FormData (browser sets it with boundary)
  if (options.body instanceof FormData) {
    delete config.headers['Content-Type'];
  }

  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const response = await fetch(`${API_URL}${cleanEndpoint}`, config);

  let data;
  try {
    data = await response.json();
  } catch (parseError) {
    data = { error: response.statusText || 'Unexpected server response' };
  }

  if (!response.ok) {
    if (response.status === 401) {
      memoryToken = null;
      clearSensitiveStorage();
      const p = window.location.pathname;
      if (isProtectedPath(p)) {
        if (p.startsWith('/admin')) window.location.href = '/admin/login';
        else if (p.startsWith('/vendor')) window.location.href = '/vendor/login';
        else window.location.href = '/login';
      }
    }
    throw new Error(data.error || 'Something went wrong');
  }

  return data;
};

export const get = (endpoint) => api(endpoint, { method: 'GET' });
export const post = (endpoint, body) => api(endpoint, { method: 'POST', body: JSON.stringify(body) });
export const put = (endpoint, body) => api(endpoint, { method: 'PUT', body: JSON.stringify(body) });
export const patch = (endpoint, body) => api(endpoint, { method: 'PATCH', body: JSON.stringify(body) });
export const del = (endpoint) => api(endpoint, { method: 'DELETE' });
export const upload = (endpoint, formData) => api(endpoint, { method: 'POST', body: formData });

export const getBlob = async (endpoint) => {
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const response = await fetch(`${API_URL}${cleanEndpoint}`, {
    method: 'GET',
    credentials: 'include',
    headers: {
      ...(memoryToken && { Authorization: `Bearer ${memoryToken}` }),
    },
  });
  if (!response.ok) throw new Error('Download failed');
  return response.blob();
};

export default api;
