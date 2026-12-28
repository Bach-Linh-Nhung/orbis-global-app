const API_BASE = '/api';

export function getToken(): string | null {
  return localStorage.getItem('orbis_token');
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem('orbis_token', token);
  else localStorage.removeItem('orbis_token');
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const method = (options.method || 'GET').toUpperCase();
  const isIdempotent = method === 'GET' || method === 'HEAD';
  const maxAttempts = isIdempotent ? 3 : 1;
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
      if (isIdempotent && (res.status === 502 || res.status === 503 || res.status === 504) && attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
        continue;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `Request failed (${res.status})`);
      }
      return data as T;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      lastError = err instanceof Error ? err : new Error('Network error');
      if (isIdempotent && attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
        continue;
      }
    }
  }
  throw lastError || new Error('Request failed');
}

export async function translateContent(text: string, targetLang: string, sourceLang = 'auto') {
  return apiRequest<{
    originalText: string;
    translatedText: string;
    sourceLang: string;
    targetLang: string;
    provider: string;
    cached: boolean;
  }>('/meta/translate', {
    method: 'POST',
    body: JSON.stringify({ text, targetLang, sourceLang }),
  });
}
