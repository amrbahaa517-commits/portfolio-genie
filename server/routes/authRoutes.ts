import { Router } from 'express';
import { ensureUserWorkspace, repo } from '../db/repository.ts';
import { getDatabaseMode } from '../db/database.ts';
import { SavedPortfolioModel } from '../models/SavedPortfolio.ts';
import {
  AUTH_COOKIE_NAME,
  AUTH_COOKIE_OPTIONS,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  extractRequestToken,
  getRedirectUri,
  getStateCookieOptions,
  hashPassword,
  isAllowedRequestOrigin,
  isValidEmail,
  renderOAuthCallbackHtml,
  requireAuth,
  sanitizeUser,
  signAuthToken,
  verifyAuthToken,
  verifyPassword,
  type AuthenticatedRequest,
  type OAuthAction,
} from '../utils/auth.ts';
import type { AuthProviderName, UserRecord } from '../types.ts';

export const authRouter = Router();

// Public endpoint revealing which external providers are configured (booleans only, never secrets)
authRouter.get('/api/auth/providers-status', (_req, res) => {
  res.json({
    googleConfigured: Boolean(process.env['GOOGLE_CLIENT_ID'] && process.env['GOOGLE_CLIENT_SECRET']),
    githubConfigured: Boolean(process.env['GITHUB_CLIENT_ID'] && process.env['GITHUB_CLIENT_SECRET']),
    geminiConfigured: Boolean(process.env['GEMINI_API_KEY']),
    databaseMode: getDatabaseMode(),
  });
});

// Register with Email & Password
authRouter.post('/api/auth/register', async (req, res) => {
  try {
    const { email, password, fullName } = req.body ?? {};

    if (typeof fullName !== 'string' || fullName.trim().length < 2) {
      res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }

    const normalizedEmail = email.toLowerCase().trim();
    const existing = await repo.users.findByEmail(normalizedEmail);
    if (existing) {
      res.status(409).json({
        error: 'An account with this email already exists. Please sign in instead.',
      });
      return;
    }

    const passwordHash = await hashPassword(password);
    const user = await repo.users.create({
      email: normalizedEmail,
      passwordHash,
      fullName: fullName.trim(),
      avatarUrl: '',
      emailVerified: false,
      authProviders: ['email'],
    });

    await ensureUserWorkspace(user);

    const token = signAuthToken(user.id);
    res.cookie(AUTH_COOKIE_NAME, token, AUTH_COOKIE_OPTIONS);
    res.status(201).json({ token, user: sanitizeUser(user) });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Unable to create account right now. Please try again.' });
  }
});

// Login with Email & Password
authRouter.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body ?? {};
    if (!isValidEmail(email) || typeof password !== 'string' || !password) {
      res.status(400).json({ error: 'Please enter both a valid email and password.' });
      return;
    }

    const normalizedEmail = email.toLowerCase().trim();
    const user = await repo.users.findByEmail(normalizedEmail);
    if (!user) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (!user.passwordHash) {
      const providers = user.authProviders.filter((p) => p !== 'email').join(' or ');
      res.status(401).json({
        error: `This account uses ${providers || 'social'} sign-in. Please continue with ${providers || 'your linked provider'}.`,
      });
      return;
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    await ensureUserWorkspace(user);

    const token = signAuthToken(user.id);
    res.cookie(AUTH_COOKIE_NAME, token, AUTH_COOKIE_OPTIONS);
    res.json({ token, user: sanitizeUser(user) });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Unable to sign in right now. Please try again.' });
  }
});

// Current Authenticated User
authRouter.get('/api/auth/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  await ensureUserWorkspace(user);
  // Issue fresh token for React in-memory state when hydrating from HttpOnly cookie
  const token = signAuthToken(user.id);
  res.json({ token, user: sanitizeUser(user) });
});

// Logout
authRouter.post('/api/auth/logout', (req, res) => {
  const { source } = extractRequestToken(req);
  if (source === 'cookie' && !isAllowedRequestOrigin(req)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    path: '/',
  });
  res.json({ ok: true });
});

// Permanently delete the signed-in account and everything it owns
authRouter.delete('/api/auth/account', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.authUser!;
    await repo.users.purge(user.id);
    // Saved portfolios live in their own collection and carry a full copy of the
    // profile, so a published page would keep resolving after the account was gone.
    try {
      await SavedPortfolioModel.deleteMany({ userId: user.id });
    } catch (savedErr) {
      console.error('Saved portfolio cleanup on account deletion failed:', savedErr);
    }
    res.clearCookie(AUTH_COOKIE_NAME, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/',
    });
    res.json({ ok: true });
  } catch (err) {
    console.error('Account deletion error:', err);
    res.status(500).json({ error: 'Failed to delete the account.' });
  }
});

// Set or Update Password
authRouter.patch('/api/auth/password', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const { currentPassword, newPassword } = req.body ?? {};
  if (typeof newPassword !== 'string' || newPassword.length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    return;
  }

  if (user.passwordHash) {
    if (typeof currentPassword !== 'string' || !(await verifyPassword(currentPassword, user.passwordHash))) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
  }

  const nextHash = await hashPassword(newPassword);
  const providers: AuthProviderName[] = user.authProviders.includes('email')
    ? user.authProviders
    : [...user.authProviders, 'email'];
  const updated = await repo.users.update(user.id, { passwordHash: nextHash, authProviders: providers });
  res.json({ user: sanitizeUser(updated!) });
});

// Unlink Google or GitHub login provider safely
authRouter.delete('/api/auth/provider/:provider', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const provider = req.params['provider'];
  if (provider !== 'google' && provider !== 'github') {
    res.status(400).json({ error: 'Invalid provider.' });
    return;
  }

  const remainingMethods =
    (user.passwordHash ? 1 : 0) +
    (user.googleId && provider !== 'google' ? 1 : 0) +
    (user.githubId && provider !== 'github' ? 1 : 0);

  if (remainingMethods < 1) {
    res.status(400).json({
      error: 'You must set a password or keep another login method before unlinking this provider.',
    });
    return;
  }

  const patch: Partial<UserRecord> = {
    authProviders: user.authProviders.filter((p) => p !== provider),
  };
  if (provider === 'google') patch.googleId = undefined;
  if (provider === 'github') {
    patch.githubId = undefined;
    patch.githubUsername = '';
  }

  const updated = await repo.users.update(user.id, patch);
  res.json({ user: sanitizeUser(updated!) });
});

// =========================================================================
// GOOGLE OAUTH 2.0
// =========================================================================
const GOOGLE_CALLBACK_PATH = '/auth/google/callback';

authRouter.get('/api/auth/google/url', (req, res) => {
  const clientId = process.env['GOOGLE_CLIENT_ID']?.trim();
  const clientSecret = process.env['GOOGLE_CLIENT_SECRET']?.trim();
  if (!clientId || !clientSecret) {
    res.status(400).json({
      error: 'Google OAuth is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Settings > Secrets.',
    });
    return;
  }

  const mode = req.query['mode'] === 'link' ? 'link' : 'login';
  let linkingUserId: string | undefined;

  if (mode === 'link') {
    const { token } = extractRequestToken(req);
    const verified = token ? verifyAuthToken(token) : null;
    if (!verified) {
      res.status(401).json({ error: 'Please sign in before linking your Google account.' });
      return;
    }
    linkingUserId = verified.sub;
  }

  const { state, nonce } = createOAuthState({ provider: 'google', action: mode, linkingUserId });
  res.cookie(STATE_COOKIE_NAME, nonce, getStateCookieOptions(GOOGLE_CALLBACK_PATH));

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri(GOOGLE_CALLBACK_PATH),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });

  res.json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}` });
});

authRouter.get([GOOGLE_CALLBACK_PATH, `${GOOGLE_CALLBACK_PATH}/`], async (req, res) => {
  const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

  res.clearCookie(STATE_COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    path: GOOGLE_CALLBACK_PATH,
  });

  const stateEntry = consumeOAuthState(state, stateNonce, 'google');
  if (error || !code || !stateEntry) {
    res.status(400).type('html').send(renderOAuthCallbackHtml(false, error || 'Invalid or expired Google OAuth state.'));
    return;
  }

  try {
    const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: process.env['GOOGLE_CLIENT_ID'] || '',
        client_secret: process.env['GOOGLE_CLIENT_SECRET'] || '',
        redirect_uri: getRedirectUri(GOOGLE_CALLBACK_PATH),
        grant_type: 'authorization_code',
      }),
    });

    const tokenData = (await tokenResp.json()) as { access_token?: string; error_description?: string; error?: string };
    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'Google token exchange failed');
    }

    const userInfoResp = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (!userInfoResp.ok) {
      throw new Error('Failed to fetch Google user profile');
    }

    const profile = (await userInfoResp.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    if (!profile.sub || !profile.email) {
      throw new Error('Google profile did not include an account ID and email.');
    }

    const googleId = profile.sub;
    const normalizedEmail = profile.email.toLowerCase().trim();
    const isGoogleEmailVerified = profile.email_verified === true;
    const highResPicture = profile.picture
      ? profile.picture.replace(/=s\d+-c$/, '=s512-c')
      : '';

    // 1. Explicit Account Linking from Settings
    if (stateEntry.action === 'link' && stateEntry.linkingUserId) {
      const existingOwner = await repo.users.findByGoogleId(googleId);
      if (existingOwner && existingOwner.id !== stateEntry.linkingUserId) {
        res.status(409).type('html').send(
          renderOAuthCallbackHtml(false, 'This Google account is already linked to another user.'),
        );
        return;
      }
      const targetUser = await repo.users.findById(stateEntry.linkingUserId);
      if (!targetUser) {
        res.status(404).type('html').send(renderOAuthCallbackHtml(false, 'Target account not found.'));
        return;
      }
      const nextProviders: AuthProviderName[] = targetUser.authProviders.includes('google')
        ? targetUser.authProviders
        : [...targetUser.authProviders, 'google'];
      await repo.users.update(targetUser.id, {
        googleId,
        avatarUrl: targetUser.avatarUrl || highResPicture,
        authProviders: nextProviders,
      });
      res.type('html').send(renderOAuthCallbackHtml(true));
      return;
    }

    // 2. Login or Auto-Create
    let user = await repo.users.findByGoogleId(googleId);

    if (!user) {
      const byEmail = await repo.users.findByEmail(normalizedEmail);
      if (byEmail) {
        // Security invariant: never auto-link based on an unverified email
        if (!isGoogleEmailVerified || !byEmail.emailVerified) {
          res.status(409).type('html').send(
            renderOAuthCallbackHtml(
              false,
              'An account with this email already exists. Sign in with your original method and link Google in Settings.',
            ),
          );
          return;
        }
        const nextProviders: AuthProviderName[] = byEmail.authProviders.includes('google')
          ? byEmail.authProviders
          : [...byEmail.authProviders, 'google'];
        user = await repo.users.update(byEmail.id, {
          googleId,
          avatarUrl: byEmail.avatarUrl || highResPicture,
          authProviders: nextProviders,
        });
      } else {
        user = await repo.users.create({
          email: normalizedEmail,
          fullName: profile.name || normalizedEmail.split('@')[0] || 'Developer',
          avatarUrl: highResPicture,
          emailVerified: isGoogleEmailVerified,
          googleId,
          authProviders: ['google'],
        });
      }
    }

    await ensureUserWorkspace(user!);
    const jwtToken = signAuthToken(user!.id);
    res.cookie(AUTH_COOKIE_NAME, jwtToken, AUTH_COOKIE_OPTIONS);
    res.type('html').send(renderOAuthCallbackHtml(true));
  } catch (err) {
    console.error('Google OAuth callback error:', err);
    res.status(500).type('html').send(
      renderOAuthCallbackHtml(false, err instanceof Error ? err.message : 'Google authentication failed'),
    );
  }
});

// =========================================================================
// GITHUB OAUTH (Login, Linking, and Separate Optional Repo Integration)
// =========================================================================
const GITHUB_CALLBACK_PATH = '/auth/github/callback';

authRouter.get('/api/auth/github/url', (req, res) => {
  const clientId = process.env['GITHUB_CLIENT_ID']?.trim();
  const clientSecret = process.env['GITHUB_CLIENT_SECRET']?.trim();
  if (!clientId || !clientSecret) {
    res.status(400).json({
      error: 'GitHub OAuth is not configured yet. Add GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in Settings > Secrets.',
    });
    return;
  }

  const rawMode = req.query['mode'];
  const action: OAuthAction = rawMode === 'link' ? 'link' : rawMode === 'repos' ? 'repos' : 'login';
  let linkingUserId: string | undefined;

  if (action === 'link' || action === 'repos') {
    const { token } = extractRequestToken(req);
    const verified = token ? verifyAuthToken(token) : null;
    if (!verified) {
      res.status(401).json({ error: 'Please sign in first to connect GitHub.' });
      return;
    }
    linkingUserId = verified.sub;
  }

  const { state, nonce } = createOAuthState({ provider: 'github', action, linkingUserId });
  res.cookie(STATE_COOKIE_NAME, nonce, getStateCookieOptions(GITHUB_CALLBACK_PATH));

  const scope = action === 'repos' ? 'read:user public_repo' : 'read:user user:email';
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri(GITHUB_CALLBACK_PATH),
    scope,
    state,
  });

  res.json({ url: `https://github.com/login/oauth/authorize?${params.toString()}` });
});

authRouter.get([GITHUB_CALLBACK_PATH, `${GITHUB_CALLBACK_PATH}/`], async (req, res) => {
  const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

  res.clearCookie(STATE_COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    path: GITHUB_CALLBACK_PATH,
  });

  const stateEntry = consumeOAuthState(state, stateNonce, 'github');
  if (error || !code || !stateEntry) {
    res.status(400).type('html').send(renderOAuthCallbackHtml(false, error || 'Invalid or expired GitHub OAuth state.'));
    return;
  }

  try {
    const tokenResp = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: process.env['GITHUB_CLIENT_ID'] || '',
        client_secret: process.env['GITHUB_CLIENT_SECRET'] || '',
        code,
        redirect_uri: getRedirectUri(GITHUB_CALLBACK_PATH),
      }),
    });

    const tokenData = (await tokenResp.json()) as { access_token?: string; error_description?: string; error?: string };
    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'GitHub token exchange failed');
    }

    const ghHeaders = {
      Authorization: `Bearer ${tokenData.access_token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'PortfolioGenie-App',
    };

    const ghUserResp = await fetch('https://api.github.com/user', { headers: ghHeaders });
    if (!ghUserResp.ok) {
      throw new Error('Failed to fetch GitHub user profile');
    }
    const ghUser = (await ghUserResp.json()) as {
      id: number;
      login: string;
      name?: string;
      email?: string | null;
      avatar_url?: string;
    };

    const githubId = String(ghUser.id);

    // 1. Optional separate GitHub Repository Integration
    if (stateEntry.action === 'repos' && stateEntry.linkingUserId) {
      await repo.users.update(stateEntry.linkingUserId, {
        githubIntegrationToken: tokenData.access_token,
        githubIntegrationUsername: ghUser.login,
      });
      res.type('html').send(renderOAuthCallbackHtml(true));
      return;
    }

    // 2. Explicit Account Linking from Settings
    if (stateEntry.action === 'link' && stateEntry.linkingUserId) {
      const existingOwner = await repo.users.findByGithubId(githubId);
      if (existingOwner && existingOwner.id !== stateEntry.linkingUserId) {
        res.status(409).type('html').send(
          renderOAuthCallbackHtml(false, 'This GitHub account is already linked to another user.'),
        );
        return;
      }
      const targetUser = await repo.users.findById(stateEntry.linkingUserId);
      if (!targetUser) {
        res.status(404).type('html').send(renderOAuthCallbackHtml(false, 'Target account not found.'));
        return;
      }
      const nextProviders: AuthProviderName[] = targetUser.authProviders.includes('github')
        ? targetUser.authProviders
        : [...targetUser.authProviders, 'github'];
      await repo.users.update(targetUser.id, {
        githubId,
        githubUsername: ghUser.login,
        avatarUrl: targetUser.avatarUrl || ghUser.avatar_url || '',
        authProviders: nextProviders,
      });
      res.type('html').send(renderOAuthCallbackHtml(true));
      return;
    }

    // 3. Login or Auto-Create
    let user = await repo.users.findByGithubId(githubId);

    if (!user) {
      // Fetch verified primary email from GitHub Emails API
      let verifiedEmail: string | null = null;
      try {
        const emailsResp = await fetch('https://api.github.com/user/emails', { headers: ghHeaders });
        if (emailsResp.ok) {
          const emails = (await emailsResp.json()) as Array<{
            email: string;
            primary: boolean;
            verified: boolean;
          }>;
          const primaryVerified = emails.find((e) => e.primary && e.verified) || emails.find((e) => e.verified);
          if (primaryVerified) verifiedEmail = primaryVerified.email.toLowerCase().trim();
        }
      } catch {
        // Fallback below if user/emails fails
      }

      if (verifiedEmail) {
        const byEmail = await repo.users.findByEmail(verifiedEmail);
        if (byEmail) {
          // Never auto-link unless the existing account also has a verified email
          if (!byEmail.emailVerified) {
            res.status(409).type('html').send(
              renderOAuthCallbackHtml(
                false,
                'An account with this email already exists. Sign in with your password and link GitHub in Settings.',
              ),
            );
            return;
          }
          const nextProviders: AuthProviderName[] = byEmail.authProviders.includes('github')
            ? byEmail.authProviders
            : [...byEmail.authProviders, 'github'];
          user = await repo.users.update(byEmail.id, {
            githubId,
            githubUsername: ghUser.login,
            avatarUrl: byEmail.avatarUrl || ghUser.avatar_url || '',
            authProviders: nextProviders,
          });
        }
      }

      if (!user) {
        const fallbackEmail =
          verifiedEmail ||
          (ghUser.email ? ghUser.email.toLowerCase().trim() : `${ghUser.login}@users.noreply.github.com`);
        user = await repo.users.create({
          email: fallbackEmail,
          fullName: ghUser.name || ghUser.login,
          avatarUrl: ghUser.avatar_url || '',
          emailVerified: Boolean(verifiedEmail),
          githubId,
          githubUsername: ghUser.login,
          authProviders: ['github'],
        });
      }
    }

    await ensureUserWorkspace(user!);
    const jwtToken = signAuthToken(user!.id);
    res.cookie(AUTH_COOKIE_NAME, jwtToken, AUTH_COOKIE_OPTIONS);
    res.type('html').send(renderOAuthCallbackHtml(true));
  } catch (err) {
    console.error('GitHub OAuth callback error:', err);
    res.status(500).type('html').send(
      renderOAuthCallbackHtml(false, err instanceof Error ? err.message : 'GitHub authentication failed'),
    );
  }
});

