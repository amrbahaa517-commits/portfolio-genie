const TOKEN_STORAGE_KEY = 'portfoliogenie.auth.token';

function readStoredToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredToken(token: string | null): void {
  try {
    if (token) window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // private mode or blocked storage: the cookie still carries the session
  }
}

let memoryToken: string | null = readStoredToken();
let onUnauthorizedHandler: (() => void) | null = null;

export function setInMemoryToken(token: string | null): void {
  memoryToken = token;
  writeStoredToken(token);
}

export function getInMemoryToken(): string | null {
  return memoryToken;
}

export function setOnUnauthorized(handler: (() => void) | null): void {
  onUnauthorizedHandler = handler;
}

export class ApiError extends Error {
  status: number;
  data?: Record<string, unknown>;

  constructor(message: string, status: number, data?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

// Turn server/proxy noise (HTML error pages, raw JSON, stack traces) into a sentence a person can read.
function friendlyError(raw: string, status: number): string {
  const text = (raw || '').trim();
  const looksLikeNoise =
    !text ||
    text.startsWith('<') ||
    text.startsWith('{') ||
    text.startsWith('[') ||
    /<html|<!doctype|\{\s*"error"|at\s+\S+\s+\(/.test(text);
  if (!looksLikeNoise) return text.slice(0, 300);
  if (status === 502 || status === 503 || status === 504) {
    return 'The server was busy for a moment and could not finish that. Please try again in a few seconds.';
  }
  if (status === 401) return 'Your session expired. Please sign in again.';
  if (status === 413) return 'That file is too large to upload.';
  if (status >= 500) return 'Something went wrong on the server. Please try again.';
  return 'That request could not be completed. Please try again.';
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const response = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  const text = await response.text();
  let parsed: Record<string, unknown> = {};
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = { error: text };
    }
  }

  if (!response.ok) {
    if (
      response.status === 401 &&
      !path.startsWith('/api/auth/login') &&
      !path.startsWith('/api/auth/register')
    ) {
      // Keep the cached token: the server may still honour the session cookie,
      // and only /api/auth/me may declare someone signed out.
      onUnauthorizedHandler?.();
    }
    const raw = typeof parsed['error'] === 'string' ? parsed['error'] : '';
    const message = friendlyError(raw, response.status);
    throw new ApiError(message, response.status, parsed);
  }

  return parsed as T;
}

