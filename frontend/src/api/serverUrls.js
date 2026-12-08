export function resolveApiBaseUrl() {
  const origin = typeof window === 'undefined' ? 'http://localhost' : window.location.origin;
  const configuredBase = import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL;
  const backend = new URL(origin);
  if (!configuredBase) {
    const port = import.meta.env.VITE_API_PORT;
    if (port || backend.protocol === 'http:') backend.port = port || '8080';
    backend.pathname = '/api/v1';
  }
  const url = configuredBase ? new URL(configuredBase, origin) : backend;
  if (url.pathname === '/') url.pathname = '/api/v1';
  const base = url.href.replace(/\/+$/, '');
  return /\/api$/.test(base) ? `${base}/v1` : base;
}

export function resolveWsEndpoint() {
  const api = new URL(resolveApiBaseUrl());
  if (import.meta.env.VITE_WS_URL) return new URL(import.meta.env.VITE_WS_URL, api.origin).href;
  api.pathname = `${api.pathname.replace(/\/api(?:\/v\d+)?$/, '')}/ws`;
  return api.href;
}
