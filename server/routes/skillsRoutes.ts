import { Router } from 'express';
import { repo } from '../db/repository.ts';
import { requireAuth, type AuthenticatedRequest } from '../utils/auth.ts';
import type { SkillLevel } from '../types.ts';

export const skillsRouter = Router();
const VALID_LEVELS: SkillLevel[] = ['Beginner', 'Intermediate', 'Advanced', 'Expert'];

skillsRouter.get('/api/skills', requireAuth, async (req: AuthenticatedRequest, res) => {
  const skills = await repo.skills.listByUserId(req.authUser!.id);
  res.json({ skills });
});

skillsRouter.post('/api/skills', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { name, category, level, order } = req.body ?? {};
    if (typeof name !== 'string' || !name.trim()) {
      res.status(400).json({ error: 'Skill name is required.' });
      return;
    }
    const cleanLevel: SkillLevel = VALID_LEVELS.includes(level) ? level : 'Intermediate';
    const existing = await repo.skills.listByUserId(req.authUser!.id);
    const skill = await repo.skills.create(req.authUser!.id, {
      name: name.trim().slice(0, 60),
      category: typeof category === 'string' && category.trim() ? category.trim().slice(0, 50) : 'General',
      level: cleanLevel,
      order: typeof order === 'number' ? order : existing.length + 1,
    });
    res.status(201).json({ skill });
  } catch (err) {
    console.error('Create skill error:', err);
    res.status(500).json({ error: 'Failed to add skill.' });
  }
});

skillsRouter.put('/api/skills/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const id = req.params['id'];
    if (!id) {
      res.status(400).json({ error: 'Skill ID is required.' });
      return;
    }
    const { name, category, level, order } = req.body ?? {};
    const patch: Record<string, unknown> = {};
    if (typeof name === 'string' && name.trim()) patch['name'] = name.trim().slice(0, 60);
    if (typeof category === 'string' && category.trim()) patch['category'] = category.trim().slice(0, 50);
    if (VALID_LEVELS.includes(level)) patch['level'] = level;
    if (typeof order === 'number') patch['order'] = order;

    const updated = await repo.skills.update(id, req.authUser!.id, patch);
    if (!updated) {
      res.status(404).json({ error: 'Skill not found.' });
      return;
    }
    res.json({ skill: updated });
  } catch (err) {
    console.error('Update skill error:', err);
    res.status(500).json({ error: 'Failed to update skill.' });
  }
});

skillsRouter.delete('/api/skills/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const id = req.params['id'];
  if (!id) {
    res.status(400).json({ error: 'Skill ID is required.' });
    return;
  }
  const removed = await repo.skills.remove(id, req.authUser!.id);
  if (!removed) {
    res.status(404).json({ error: 'Skill not found.' });
    return;
  }
  res.json({ ok: true });
});
