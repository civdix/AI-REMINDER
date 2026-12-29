import {storage} from './storage';

type UnauthorizedHandler = () => void;
let onUnauthorized: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(fn: UnauthorizedHandler) {
  onUnauthorized = fn;
}

async function request<T>(path: string, options: {method?: string; body?: unknown} = {}): Promise<T> {
  const baseUrl = await storage.getApiUrl();
  const token = await storage.getToken();

  const headers: Record<string, string> = {'Content-Type': 'application/json'};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const resp = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (resp.status === 401 && !path.startsWith('/api/auth/login') && !path.startsWith('/api/auth/register')) {
    await storage.setToken(null);
    if (onUnauthorized) {
      onUnauthorized();
    }
    throw new Error('Session expired. Please sign in again.');
  }

  const text = await resp.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = {detail: text};
  }

  if (!resp.ok) {
    throw new Error((data && data.detail) || `Request failed (${resp.status})`);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) => request<T>(path, {method: 'POST', body}),
  patch: <T>(path: string, body?: unknown) => request<T>(path, {method: 'PATCH', body}),
  del: <T>(path: string) => request<T>(path, {method: 'DELETE'}),
};
