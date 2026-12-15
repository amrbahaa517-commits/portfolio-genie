import { Router } from 'express';
import { repo } from '../db/repository.ts';
import { requireAuth, sanitizeUrl, type AuthenticatedRequest } from '../utils/auth.ts';

export const githubRouter = Router();

interface GitHubRepoApi {
  id: number;
  name: string;
  full_name: string;
  description: string | null;
  html_url: string;
  homepage: string | null;
  stargazers_count: number;
  forks_count: number;
  language: string | null;
  topics?: string[];
  updated_at: string;
  fork: boolean;
}

githubRouter.get('/api/github/status', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  res.json({
    repoIntegrationConnected: Boolean(user.githubIntegrationToken),
    integrationUsername: user.githubIntegrationUsername || '',
    loginGithubUsername: user.githubUsername || '',
    oauthConfigured: Boolean(process.env['GITHUB_CLIENT_ID'] && process.env['GITHUB_CLIENT_SECRET']),
  });
});

githubRouter.post('/api/github/disconnect', requireAuth, async (req: AuthenticatedRequest, res) => {
  await repo.users.update(req.authUser!.id, {
    githubIntegrationToken: '',
    githubIntegrationUsername: '',
  });
  res.json({ ok: true });
});

githubRouter.get('/api/github/repos', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.authUser!;
    const queryUsername = typeof req.query['username'] === 'string' ? req.query['username'].trim() : '';

    let apiUrl = '';
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'PortfolioGenie-App',
    };

    if (queryUsername) {
      if (!/^[a-zA-Z0-9-]{1,39}$/.test(queryUsername)) {
        res.status(400).json({ error: 'Invalid GitHub username format.' });
        return;
      }
      apiUrl = `https://api.github.com/users/${encodeURIComponent(queryUsername)}/repos?type=owner&sort=updated&per_page=30`;
      if (user.githubIntegrationToken) {
        headers['Authorization'] = `Bearer ${user.githubIntegrationToken}`;
      }
    } else if (user.githubIntegrationToken) {
      apiUrl = 'https://api.github.com/user/repos?visibility=public&affiliation=owner&sort=updated&per_page=40';
      headers['Authorization'] = `Bearer ${user.githubIntegrationToken}`;
    } else if (user.githubUsername) {
      apiUrl = `https://api.github.com/users/${encodeURIComponent(user.githubUsername)}/repos?type=owner&sort=updated&per_page=30`;
    } else {
      res.status(400).json({
        error: 'Connect your GitHub account or enter a public GitHub username to browse repositories.',
      });
      return;
    }

    const ghResp = await fetch(apiUrl, { headers });
    if (ghResp.status === 404) {
      res.status(404).json({ error: 'GitHub user not found.' });
      return;
    }
    if (ghResp.status === 403 || ghResp.status === 429) {
      res.status(429).json({
        error: 'GitHub API rate limit reached. Connect your GitHub account via OAuth for higher rate limits.',
      });
      return;
    }
    if (ghResp.status === 401) {
      // Not our session: the stored GitHub token is dead. A 401 here would make
      // the app treat it as a sign-out, so report it as a bad connection instead.
      res.status(400).json({
        error: 'GitHub integration token expired or was revoked. Please reconnect GitHub.',
      });
      return;
    }
    if (!ghResp.ok) {
      res.status(502).json({ error: 'Unable to reach GitHub API right now.' });
      return;
    }

    const rawRepos = (await ghResp.json()) as GitHubRepoApi[];
    const existingProjects = await repo.projects.listByUserId(user.id);
    const importedIds = new Set(existingProjects.map((p) => p.githubRepoId).filter(Boolean));

    const repos = rawRepos.map((r) => ({
      id: r.id,
      name: r.name,
      fullName: r.full_name,
      description: r.description || '',
      htmlUrl: r.html_url,
      homepage: r.homepage || '',
      stars: r.stargazers_count || 0,
      forks: r.forks_count || 0,
      language: r.language || '',
      topics: Array.isArray(r.topics) ? r.topics : [],
      updatedAt: r.updated_at,
      isFork: r.fork,
      alreadyImported: importedIds.has(r.id),
    }));

    res.json({ repos });
  } catch (err) {
    console.error('GitHub repos fetch error:', err);
    res.status(500).json({ error: 'Failed to load repositories from GitHub.' });
  }
});

githubRouter.post('/api/github/import', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.authUser!;
    const repos = req.body?.repos;
    if (!Array.isArray(repos) || repos.length === 0) {
      res.status(400).json({ error: 'Select at least one repository to import.' });
      return;
    }

    const existing = await repo.projects.listByUserId(user.id);
    let nextOrder = existing.length + 1;
    const imported = [];

    for (const item of repos.slice(0, 20)) {
      if (!item || typeof item !== 'object') continue;
      const repoId = Number(item.id);
      if (!Number.isFinite(repoId)) continue;

      const duplicate = await repo.projects.findByGithubRepoId(user.id, repoId);
      if (duplicate) continue;

      const title = String(item.name || '').trim().slice(0, 120);
      if (!title) continue;

      const technologies: string[] = [];
      if (typeof item.language === 'string' && item.language.trim()) {
        technologies.push(item.language.trim());
      }
      if (Array.isArray(item.topics)) {
        for (const t of item.topics) {
          const clean = String(t).trim();
          if (clean && !technologies.includes(clean)) technologies.push(clean);
        }
      }

      const created = await repo.projects.create(user.id, {
        title,
        description:
          typeof item.description === 'string' && item.description.trim()
            ? item.description.trim().slice(0, 2500)
            : `Open-source repository ${String(item.fullName || title)}.`,
        technologies: technologies.slice(0, 12),
        imageUrl: '',
        githubUrl: sanitizeUrl(item.htmlUrl),
        liveUrl: sanitizeUrl(item.homepage),
        featured: false,
        source: 'github',
        githubRepoId: repoId,
        stars: typeof item.stars === 'number' ? item.stars : 0,
        language: typeof item.language === 'string' ? item.language : '',
        order: nextOrder++,
      });
      imported.push(created);
    }

    res.status(201).json({ imported, count: imported.length });
  } catch (err) {
    console.error('GitHub import error:', err);
    res.status(500).json({ error: 'Failed to import selected repositories.' });
  }
});
