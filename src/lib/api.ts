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
let uiLanguage: 'en' | 'ar' = 'en';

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

/** Keeps the network layer's own messages in the language the person is reading. */
export function setApiLanguage(lang: 'en' | 'ar'): void {
  uiLanguage = lang === 'ar' ? 'ar' : 'en';
}

function say(en: string, ar: string): string {
  return uiLanguage === 'ar' ? ar : en;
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

/**
 * Server answers that a person can meet on the sign-in, sign-up or session path.
 * The server writes them in English; these are the same sentences in Arabic so a
 * reader in Arabic never gets an English wall of text.
 */
const SERVER_MESSAGE_AR: Record<string, string> = {
  'Please enter your full name (at least 2 characters).': 'اكتب اسمك الكامل (حرفين على الأقل).',
  'Please provide a valid email address.': 'اكتب بريد إلكتروني صحيح.',
  'Password must be at least 8 characters long.': 'كلمة المرور لازم ٨ حروف على الأقل.',
  'An account with this email already exists. Please sign in instead.':
    'فيه حساب مسجل بالإيميل ده بالفعل. سجّل الدخول بدل ما تعمل حساب جديد.',
  'Please enter both a valid email and password.': 'اكتب بريد إلكتروني صحيح وكلمة المرور.',
  'Invalid email or password.': 'الإيميل أو كلمة المرور مش صح.',
  'Unable to create account right now. Please try again.':
    'مش قادرين نعمل الحساب دلوقتي. جرّب تاني بعد لحظة.',
  'Unable to sign in right now. Please try again.': 'مش قادرين نسجّل دخولك دلوقتي. جرّب تاني بعد لحظة.',
  'The server is starting up. Please try again in a moment.':
    'السيرفر لسه بيصحى. جرّب تاني بعد لحظة صغيرة.',
  'Authentication required. Please sign in.': 'لازم تسجّل الدخول الأول.',
  'Account not found.': 'الحساب مش موجود.',
};

function translateServerMessage(raw: string): string {
  if (uiLanguage !== 'ar') return raw;
  const key = raw.trim();
  const direct = SERVER_MESSAGE_AR[key];
  if (direct) return direct;
  const prefix = Object.keys(SERVER_MESSAGE_AR).find((candidate) => key.startsWith(candidate));
  return prefix ? SERVER_MESSAGE_AR[prefix] : raw;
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
  if (!looksLikeNoise) return translateServerMessage(text).slice(0, 300);
  if (status === 502 || status === 503 || status === 504) {
    return say(
      'The server was busy for a moment and could not finish that. Please try again in a few seconds.',
      'السيرفر كان مشغول لحظة ومكملش الطلب. جرّب تاني بعد ثواني.',
    );
  }
  if (status === 401) return say('Your session expired. Please sign in again.', 'جلستك خلصت. سجّل الدخول تاني.');
  if (status === 413) return say('That file is too large to upload.', 'الملف كبير أوي على الرفع.');
  if (status >= 500) return say('Something went wrong on the server. Please try again.', 'حصلت مشكلة في السيرفر. جرّب تاني.');
  return say('That request could not be completed. Please try again.', 'الطلب مكملش. جرّب تاني.');
}

// Gateway answers mean the request never reached the app (a cold start, a
// restart, a proxy hiccup). Waiting a beat and asking again is invisible to the
// person and saves them from a "try again" screen they did nothing to earn.
const GATEWAY_STATUSES = new Set([502, 503, 504]);
const DEFAULT_TIMEOUT_MS = 90_000;
const GATEWAY_RETRY_DELAYS_MS = [900, 2200];

export function isGatewayError(err: unknown): boolean {
  return err instanceof ApiError && GATEWAY_STATUSES.has(err.status);
}

async function fetchOnce(path: string, options: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const external = options.signal;
  if (external) {
    if (external.aborted) controller.abort();
    else external.addEventListener('abort', () => controller.abort(), { once: true });
  }
  try {
    return await fetch(path, { ...options, signal: controller.signal });
  } catch (err) {
    if (controller.signal.aborted && !(external?.aborted ?? false)) {
      throw new ApiError(
        say(
          'That took longer than it should. Check your connection and try again.',
          'الطلب خد وقت أطول من اللازم. اتأكد من النت وجرّب تاني.',
        ),
        504,
      );
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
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

  const method = (options.method || 'GET').toUpperCase();
  // Only reads are replayed blindly. A POST may have created something, so its
  // retry is the caller's decision (sign-in retries, sign-up re-checks by signing in).
  const maxGatewayRetries = method === 'GET' ? GATEWAY_RETRY_DELAYS_MS.length : 0;

  let response = await fetchOnce(path, { ...options, headers, credentials: 'include' }, DEFAULT_TIMEOUT_MS);
  for (let attempt = 0; attempt < maxGatewayRetries; attempt += 1) {
    if (!GATEWAY_STATUSES.has(response.status)) break;
    await new Promise((resolve) => window.setTimeout(resolve, GATEWAY_RETRY_DELAYS_MS[attempt]));
    response = await fetchOnce(path, { ...options, headers, credentials: 'include' }, DEFAULT_TIMEOUT_MS);
  }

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
