import { tokenStorage } from '@/lib/common/tokenStorage';

export function getRaporApiBase() {
  if (process.env.NEXT_PUBLIC_RAPOR_API_URL) {
    return process.env.NEXT_PUBLIC_RAPOR_API_URL.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    const { protocol, hostname } = window.location;
    if (hostname.includes('spenspra.com')) {
      return `${protocol}//rapor.spenspra.com/api`;
    }
    if (hostname.includes('spenspra.sch.id')) {
      return `${protocol}//rapor.spenspra.sch.id/api`;
    }
    if (hostname.includes('localhost') || hostname === '127.0.0.1') {
      return 'http://localhost:8082/api';
    }
  }
  return 'http://localhost:8082/api';
}

export async function raporHttpRequest(endpoint, options = {}) {
  const base = getRaporApiBase();
  const url = `${base}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
  const token = tokenStorage.getToken();
  const institutionId =
    typeof tokenStorage.getInstitutionId === 'function'
      ? tokenStorage.getInstitutionId()
      : 'smpn1prambon';
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), options.timeout ?? 15000);

  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(institutionId ? { 'X-Institution-Id': institutionId } : {}),
    ...options.headers,
  };

  try {
    const { timeout, signal, ...fetchOptions } = options;
    const response = await fetch(url, {
      ...fetchOptions,
      credentials: fetchOptions.credentials || 'include',
      signal: signal || controller.signal,
      headers,
    });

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
      const errorMsg = data?.error?.message || data?.message || `HTTP Error ${response.status}`;
      throw new Error(errorMsg);
    }

    return data;
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.name === 'AbortError'
          ? 'Waktu tunggu koneksi ke server Rapor habis.'
          : err.message
        : typeof err === 'string'
        ? err
        : 'Koneksi ke server backend Rapor terputus.';
    throw new Error(msg);
  } finally {
    clearTimeout(timeoutId);
  }
}

export const raporHttpClient = {
  get: (endpoint, options) => raporHttpRequest(endpoint, { ...options, method: 'GET' }),
  post: (endpoint, body, options) =>
    raporHttpRequest(endpoint, { ...options, method: 'POST', body: JSON.stringify(body) }),
  put: (endpoint, body, options) =>
    raporHttpRequest(endpoint, { ...options, method: 'PUT', body: JSON.stringify(body) }),
  patch: (endpoint, body, options) =>
    raporHttpRequest(endpoint, { ...options, method: 'PATCH', body: JSON.stringify(body) }),
  delete: (endpoint, options) => raporHttpRequest(endpoint, { ...options, method: 'DELETE' }),
};
