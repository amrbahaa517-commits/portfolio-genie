import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';
import { repo } from '../db/repository.ts';
import { isDatabaseConfigured, isMongoConnected } from '../db/database.ts';
import type { UserRecord } from '../types.ts';

export const AUTH_COOKIE_NAME = 'pg_auth_token';
export const STATE_COOKIE_NAME = 'oauth_state_nonce';

const STATE_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING_STATES = 1000;

export type OAuthProvider = 'google' | 'github';
export type OAuthAction = 'login' | 'link' | 'repos';

interface PendingStateEntry {
  nonceHash: string;
  expiresAt: number;
  provider: OAuthProvider;
  action: OAuthAction;
  linkingUserId?: string;
}

const globalStore = globalThis as typeof globalThis & {
  __pgJwtSecret?: string;
  __pgOAuthStates?: Map<string, PendingStateEntry>;
};

const pendingStates = (globalStore.__pgOAuthStates ??= new Map<string, PendingStateEntry>());

export function getJwtSecret(): string {
  const configured = process.env['JWT_SECRET']?.trim();
  if (configured) return configured;
  if (!globalStore.__pgJwtSecret) {
    // A random per-process secret signs everyone out on every restart, and the free Render
    // instance restarts whenever it spins down. Derive a stable one from a secret the service
    // already has so a single sign-in survives restarts, redeploys and cold starts.
    const seed =
      process.env['MONGODB_URI']?.trim() ||
      process.env['DATABASE_URL']?.trim() ||
      'portfoliogenie-local-development';
    globalStore.__pgJwtSecret = crypto.createHash('sha256').update(`portfoliogenie-jwt:${seed}`).digest('hex');
  }
  return globalStore.__pgJwtSecret;
}

export function getAppUrl(): string {
  const raw = process.env['APP_URL']?.trim() || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  return new URL(getAppUrl()).origin;
}

export function isAllowedRequestOrigin(req: Request): boolean {
  const originHeader = req.headers.origin;
  if (!originHeader) return false;
  if (originHeader === getExpectedOrigin()) return true;
  // Also allow matching forwarded host in local dev when APP_URL is unset
  if (!process.env['APP_URL']) {
    const forwardedHost = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
    if (forwardedHost) {
      try {
        return new URL(originHeader).host === forwardedHost;
      } catch {
        return false;
      }
    }
  }
  return false;
}

export function getRedirectUri(callbackPath: string): string {
  return `${getAppUrl()}${callbackPath}`;
}

export const AUTH_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

export function getStateCookieOptions(callbackPath: string) {
  return {
    httpOnly: true,
    secure: true,
    sameSite: 'none' as const,
    path: callbackPath,
    maxAge: 10 * 60 * 1000,
  };
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function createOAuthState(meta: {
  provider: OAuthProvider;
  action: OAuthAction;
  linkingUserId?: string;
}): { state: string; nonce: string } {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    expiresAt: now + STATE_TTL_MS,
    provider: meta.provider,
    action: meta.action,
    linkingUserId: meta.linkingUserId,
  });
  return { state, nonce };
}

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined,
  expectedProvider: OAuthProvider,
): PendingStateEntry | null {
  if (!incomingState || !cookieNonce) return null;
  const entry = pendingStates.get(incomingState);
  if (!entry) return null;
  pendingStates.delete(incomingState);
  if (entry.expiresAt <= Date.now()) return null;
  if (entry.provider !== expectedProvider) return null;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  if (expectedBuf.length !== actualBuf.length) return null;
  if (!crypto.timingSafeEqual(expectedBuf, actualBuf)) return null;
  return entry;
}

export function renderOAuthCallbackHtml(success: boolean, errorMessage?: string): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS' }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Authentication failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Authentication successful. This window will close automatically.'
    : errorMessage || 'Authentication failed. You can close this window and try again.';

  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>PortfolioGenie OAuth</title></head>
  <body style="font-family: system-ui, sans-serif; padding: 32px; color: #0f172a;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = msg.type === 'OAUTH_AUTH_SUCCESS' ? '/dashboard' : '/login';
        }
      })();
    </script>
    <p>${statusText.replace(/</g, '&lt;')}</p>
  </body>
</html>`;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function signAuthToken(userId: string): string {
  return jwt.sign({ sub: userId }, getJwtSecret(), { expiresIn: '7d' });
}

export function verifyAuthToken(token: string): { sub: string } | null {
  try {
    const decoded = jwt.verify(token, getJwtSecret()) as { sub?: string };
    if (!decoded || typeof decoded.sub !== 'string') return null;
    return { sub: decoded.sub };
  } catch {
    return null;
  }
}

export function sanitizeUser(user: UserRecord) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    avatarUrl: user.avatarUrl,
    emailVerified: user.emailVerified,
    hasPassword: Boolean(user.passwordHash),
    googleConnected: Boolean(user.googleId),
    githubConnected: Boolean(user.githubId),
    githubUsername: user.githubUsername || '',
    githubRepoConnected: Boolean(user.githubIntegrationToken),
    githubIntegrationUsername: user.githubIntegrationUsername || '',
    authProviders: user.authProviders,
    createdAt: user.createdAt,
  };
}

export interface AuthenticatedRequest extends Request {
  authUser?: UserRecord;
}

export function extractRequestToken(req: Request): { token: string | null; source: 'bearer' | 'cookie' | null } {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return { token, source: 'bearer' };
  }
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken) {
    return { token: cookieToken, source: 'cookie' };
  }
  return { token: null, source: null };
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const { token, source } = extractRequestToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  let verified = verifyAuthToken(token);
  let effectiveSource = source;

  // A token cached in the browser can outlive the one in the cookie (an older
  // signing secret, a cleared storage, a rebuilt deployment). The cookie is
  // just as valid a session, so try it before telling the person to sign in.
  if (!verified && source === 'bearer') {
    const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
    if (typeof cookieToken === 'string' && cookieToken) {
      const fromCookie = verifyAuthToken(cookieToken);
      if (fromCookie) {
        verified = fromCookie;
        effectiveSource = 'cookie';
      }
    }
  }

  // Enforce Origin check on cookie-authenticated state-changing requests
  const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase());
  if (effectiveSource === 'cookie' && isMutation && !isAllowedRequestOrigin(req)) {
    res.status(403).json({ error: 'Forbidden request origin.' });
    return;
  }

  if (!verified) {
    res.clearCookie(AUTH_COOKIE_NAME, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/',
    });
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }

  let user: Awaited<ReturnType<typeof repo.users.findById>> = null;
  try {
    user = await repo.users.findById(verified.sub);
  } catch (err) {
    console.error('Session lookup failed:', err);
    res.setHeader('Retry-After', '2');
    res.status(503).json({ error: 'The server is starting up. Please try again in a moment.' });
    return;
  }

  if (!user) {
    // "I could not reach the database" is not "your account is gone". A valid
    // session cookie must survive a server hiccup; only a real lookup that found
    // no account ends the session.
    if (isDatabaseConfigured() && !isMongoConnected()) {
      res.setHeader('Retry-After', '2');
      res.status(503).json({ error: 'The server is starting up. Please try again in a moment.' });
      return;
    }
    res.clearCookie(AUTH_COOKIE_NAME, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/',
    });
    res.status(401).json({ error: 'Account not found.' });
    return;
  }

  req.authUser = user;
  next();
}

export function isValidEmail(email: unknown): email is string {
  if (typeof email !== 'string') return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function sanitizeUrl(url: unknown): string {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/')) return trimmed;
  if (/^\/uploads\/[a-f0-9]{24}\.(png|jpg|jpeg|webp|pdf)$/.test(trimmed)) return trimmed;
  if (trimmed.length <= 9_000_000 && /^data:(image\/(png|jpeg|jpg|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return trimmed;
    }
    return '';
  } catch {
    return '';
  }
}

