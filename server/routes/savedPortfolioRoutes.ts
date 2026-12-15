import { Router } from 'express';
import { ensureUserWorkspace, repo } from '../db/repository.ts';
import { createSavedFromWorkingSet, deleteSaved, ensureSeeded, listSaved, openSaved, saveInto, updateSavedLanguage } from '../db/savedPortfolios.ts';
import { requireAuth, type AuthenticatedRequest } from '../utils/auth.ts';

export const savedPortfolioRouter = Router();

savedPortfolioRouter.get('/api/saved-portfolios', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.authUser!;
    await ensureUserWorkspace(user);
    // The first visit keeps a copy of whatever the account already has, so nothing is lost.
    await ensureSeeded(user);
    const active = await repo.portfolios.findByUserId(user.id);
    const portfolios = await listSaved(user);
    res.json({ portfolios, activeSlug: active?.slug || '' });
  } catch (err) {
    console.error('Saved portfolio list error:', err);
    res.status(500).json({ error: 'Unable to read the saved portfolios.' });
  }
});

savedPortfolioRouter.post('/api/saved-portfolios', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.authUser!;
    await ensureUserWorkspace(user);
    const name = typeof req.body?.name === 'string' ? req.body.name : '';
    const saved = await createSavedFromWorkingSet(user, { name });
    if (!saved) {
      res.status(503).json({ error: 'Saving portfolios needs the database connection.' });
      return;
    }
    res.json({ portfolio: saved });
  } catch (err) {
    console.error('Saved portfolio create error:', err);
    res.status(500).json({ error: 'Unable to save this portfolio.' });
  }
});

// The portfolio's own language is saved with it, so it opens the way its owner left it.
savedPortfolioRouter.put('/api/saved-portfolios/language', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.authUser!;
    await ensureUserWorkspace(user);
    await ensureSeeded(user);
    const slug = typeof req.body?.slug === 'string' ? req.body.slug : '';
    const language = req.body?.language === 'ar' ? 'ar' : 'en';
    if (!slug) {
      res.status(400).json({ error: 'A portfolio slug is required.' });
      return;
    }
    const updated = await updateSavedLanguage(user.id, slug, language);
    if (!updated) {
      res.status(404).json({ error: 'Portfolio not found.' });
      return;
    }
    res.json({ slug, language });
  } catch (err) {
    console.error('Saved portfolio language error:', err);
    res.status(500).json({ error: 'Unable to save the portfolio language.' });
  }
});

savedPortfolioRouter.delete('/api/saved-portfolios/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.authUser!;
    await ensureUserWorkspace(user);
    const active = await repo.portfolios.findByUserId(user.id);
    const result = await deleteSaved(user, req.params['id'] || '', active?.slug || '');
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    console.error('Saved portfolio delete error:', err);
    res.status(500).json({ error: 'Unable to delete this portfolio.' });
  }
});

savedPortfolioRouter.post('/api/saved-portfolios/:id/save', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.authUser!;
    await ensureUserWorkspace(user);
    const saved = await saveInto(user, req.params['id'] || '');
    if (!saved) {
      res.status(404).json({ error: 'Portfolio not found.' });
      return;
    }
    res.json({ portfolio: saved });
  } catch (err) {
    console.error('Saved portfolio save error:', err);
    res.status(500).json({ error: 'Unable to save this portfolio.' });
  }
});

savedPortfolioRouter.post('/api/saved-portfolios/:id/open', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.authUser!;
    await ensureUserWorkspace(user);
    const saved = await openSaved(user, req.params['id'] || '');
    if (!saved) {
      res.status(404).json({ error: 'Portfolio not found.' });
      return;
    }
    res.json({ portfolio: saved });
  } catch (err) {
    console.error('Saved portfolio open error:', err);
    res.status(500).json({ error: 'Unable to open this portfolio.' });
  }
});

