
import { Router } from 'express';
import { repo } from '../db/repository.ts';
import { requireAuth, sanitizeUrl, type AuthenticatedRequest } from '../utils/auth.ts';

export const projectsRouter = Router();

function parseTechnologies(input: unknown): string[] {
  if (Array.isArray(input)) {
    return input
      .map((t) => String(t).trim())
      .filter(Boolean)
      .slice(0, 20);
  }
  if (typeof input === 'string') {
    return input
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 20);
  }
  return [];
}

projectsRouter.get('/api/projects', requireAuth, async (req: AuthenticatedRequest, res) => {
  const projects = await repo.projects.listByUserId(req.authUser!.id);
  res.json({ projects });
});

projectsRouter.post('/api/projects', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body ?? {};
    if (typeof body.title !== 'string' || !body.title.trim()) {
      res.status(400).json({ error: 'Project title is required.' });
      return;
    }
    const existing = await repo.projects.listByUserId(req.authUser!.id);
    const project = await repo.projects.create(req.authUser!.id, {
      title: body.title.trim().slice(0, 120),
      titleAr: typeof body.titleAr === 'string' ? body.titleAr.trim().slice(0, 120) : '',
      description: typeof body.description === 'string' ? body.description.trim().slice(0, 2500) : '',
      descriptionAr: typeof body.descriptionAr === 'string' ? body.descriptionAr.trim().slice(0, 2500) : '',
      technologies: parseTechnologies(body.technologies),
      imageUrl: sanitizeUrl(body.imageUrl),
      githubUrl: sanitizeUrl(body.githubUrl),
      liveUrl: sanitizeUrl(body.liveUrl),
      featured: Boolean(body.featured),
      source: 'manual',
      order: typeof body.order === 'number' ? body.order : existing.length + 1,
    });
    res.status(201).json({ project });
  } catch (err) {
    console.error('Create project error:', err);
    res.status(500).json({ error: 'Failed to create project.' });
  }
});

projectsRouter.put('/api/projects/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const id = req.params['id'];
    if (!id) {
      res.status(400).json({ error: 'Project ID is required.' });
      return;
    }
    const body = req.body ?? {};
    const patch: Record<string, unknown> = {};
    if (typeof body.title === 'string' && body.title.trim()) patch['title'] = body.title.trim().slice(0, 120);
    if (typeof body.titleAr === 'string') patch['titleAr'] = body.titleAr.trim().slice(0, 120);
    if (typeof body.descriptionAr === 'string') patch['descriptionAr'] = body.descriptionAr.trim().slice(0, 2500);
    if (typeof body.description === 'string') patch['description'] = body.description.trim().slice(0, 2500);
    if (body.technologies !== undefined) patch['technologies'] = parseTechnologies(body.technologies);
    if (body.imageUrl !== undefined) patch['imageUrl'] = sanitizeUrl(body.imageUrl);
    if (body.githubUrl !== undefined) patch['githubUrl'] = sanitizeUrl(body.githubUrl);
    if (body.liveUrl !== undefined) patch['liveUrl'] = sanitizeUrl(body.liveUrl);
    if (typeof body.featured === 'boolean') patch['featured'] = body.featured;
    if (typeof body.order === 'number') patch['order'] = body.order;

    const updated = await repo.projects.update(id, req.authUser!.id, patch);
    if (!updated) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    res.json({ project: updated });
  } catch (err) {
    console.error('Update project error:', err);
    res.status(500).json({ error: 'Failed to update project.' });
  }
});

projectsRouter.delete('/api/projects/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const id = req.params['id'];
  if (!id) {
    res.status(400).json({ error: 'Project ID is required.' });
    return;
  }
  const removed = await repo.projects.remove(id, req.authUser!.id);
  if (!removed) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  res.json({ ok: true });
});

