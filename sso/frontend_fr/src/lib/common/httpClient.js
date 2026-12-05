import { getApiBaseUrl } from './config';
import { tokenStorage } from './tokenStorage';

export async function httpRequest(endpoint, options = {}) {
  const url = `${getApiBaseUrl()}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
  const token = tokenStorage.getToken();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), options.timeout ?? 25000);
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  try {
    const { signal } = options;
    const fetchOptions = { ...options };
    delete fetchOptions.timeout;
    delete fetchOptions.signal;
    const response = await fetch(url, { ...fetchOptions, signal: signal || controller.signal, headers });
    const responseText = await response.text();
    let data = {};
    if (responseText.trim()) {
      try {
        data = JSON.parse(responseText);
      } catch {
        data = { message: responseText.trim() };
      }
    }
    if (!response.ok) {
      if (response.status === 401) {
        tokenStorage.clear();
        if (typeof window !== 'undefined' && !window.location.pathname.includes('/login')) {
          window.location.href = '/login?reason=expired';
        }
      }
      const httpErr = new Error(data?.error?.message || data?.message || `HTTP Error ${response.status}`);
      httpErr.status = response.status;
      throw httpErr;
    }
    return data;
  } catch (err) {
    const isNetworkFailure = !err?.status;
    const message = err instanceof Error
      ? (err.name === 'AbortError'
          ? 'Server sedang padat oleh antrean login. Silakan coba klik Masuk kembali dalam 5 detik.'
          : err.message)
      : 'Koneksi ke server terputus sementara.';
    console.warn(`[HTTP Client Warning] Request to ${url} failed:`, message);
    const wrappedErr = new Error(message);
    if (err?.status) wrappedErr.status = err.status;
    if (err?.name === 'AbortError') {
      wrappedErr.status = 504;
      wrappedErr.isNetworkError = true;
    } else if (isNetworkFailure) {
      wrappedErr.status = 503;
      wrappedErr.isNetworkError = true;
    }
    throw wrappedErr;
  } finally {
    clearTimeout(timeoutId);
  }
}

export const httpClient = {
  get: (endpoint, options) => httpRequest(endpoint, { ...options, method: 'GET' }),
  post: (endpoint, body, options) => httpRequest(endpoint, { ...options, method: 'POST', body: JSON.stringify(body) }),
  put: (endpoint, body, options) => httpRequest(endpoint, { ...options, method: 'PUT', body: JSON.stringify(body) }),
  delete: (endpoint, options) => httpRequest(endpoint, { ...options, method: 'DELETE' }),
};
