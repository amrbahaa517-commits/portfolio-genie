import { Router } from 'express';
import { ensureUserWorkspace, repo, slugify } from '../db/repository.ts';
import { findSavedBySlug } from '../db/savedPortfolios.ts';
import { canonicalTranslationStrings } from './aiRoutes.ts';
import { requireAuth, type AuthenticatedRequest } from '../utils/auth.ts';
import type { FontPairingId, TemplateId } from '../types.ts';

export const portfolioRouter = Router();

const VALID_TEMPLATES: TemplateId[] = [
  'editorial',
  'obsidian',
  'bento',
  'monograph',
  'aurora',
  'slate',
  'terminal',
  'gallery',
];
const VALID_FONTS: FontPairingId[] = ['jakarta-dm', 'fraunces-dm', 'mono-jakarta'];

portfolioRouter.get('/api/portfolio', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  await ensureUserWorkspace(user);
  const portfolio = await repo.portfolios.findByUserId(user.id);
  if (!portfolio) {
    res.json({ portfolio: null });
    return;
  }
  // The language is saved with the portfolio, so the editor can show it the way it was left.
  const saved = await findSavedBySlug(portfolio.slug);
  res.json({ portfolio: { ...portfolio, language: saved?.language || 'en' } });
});

portfolioRouter.put('/api/portfolio', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.authUser!;
    await ensureUserWorkspace(user);
    const current = (await repo.portfolios.findByUserId(user.id))!;
    const body = req.body ?? {};

    let nextSlug = current.slug;
    if (typeof body.slug === 'string' && body.slug.trim()) {
      const cleaned = slugify(body.slug);
      if (cleaned.length < 3) {
        res.status(400).json({ error: 'Portfolio URL slug must be at least 3 characters (letters, numbers, hyphens).' });
        return;
      }
      const existing = await repo.portfolios.findBySlug(cleaned);
      if (existing && existing.userId !== user.id) {
        res.status(409).json({ error: 'This portfolio URL slug is already taken. Please choose another.' });
        return;
      }
      nextSlug = cleaned;
    }

    const templateId: TemplateId = VALID_TEMPLATES.includes(body.templateId)
      ? body.templateId
      : current.templateId;

    const themeInput = body.theme ?? {};
    const primaryColor =
      typeof themeInput.primaryColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(themeInput.primaryColor)
        ? themeInput.primaryColor
        : current.theme.primaryColor;

    const nextTheme = {
      primaryColor,
      backgroundMode:
        themeInput.backgroundMode === 'dark' || themeInput.backgroundMode === 'light'
          ? (themeInput.backgroundMode as 'dark' | 'light')
          : current.theme.backgroundMode,
      fontPairing: VALID_FONTS.includes(themeInput.fontPairing)
        ? (themeInput.fontPairing as FontPairingId)
        : current.theme.fontPairing,
      layoutDensity:
        themeInput.layoutDensity === 'compact' || themeInput.layoutDensity === 'comfortable'
          ? (themeInput.layoutDensity as 'compact' | 'comfortable')
          : current.theme.layoutDensity,
      animationStyle:
        themeInput.animationStyle === 'fade' ||
        themeInput.animationStyle === 'slide' ||
        themeInput.animationStyle === 'none' ||
        themeInput.animationStyle === 'subtle'
          ? (themeInput.animationStyle as 'subtle' | 'fade' | 'slide' | 'none')
          : current.theme.animationStyle,
    };

    const sectionsInput = body.sections ?? {};
    const nextSections = {
      hero: typeof sectionsInput.hero === 'boolean' ? sectionsInput.hero : current.sections.hero,
      about: typeof sectionsInput.about === 'boolean' ? sectionsInput.about : current.sections.about,
      skills: typeof sectionsInput.skills === 'boolean' ? sectionsInput.skills : current.sections.skills,
      projects: typeof sectionsInput.projects === 'boolean' ? sectionsInput.projects : current.sections.projects,
      experience:
        typeof sectionsInput.experience === 'boolean' ? sectionsInput.experience : current.sections.experience,
      education:
        typeof sectionsInput.education === 'boolean' ? sectionsInput.education : current.sections.education,
      certifications:
        typeof sectionsInput.certifications === 'boolean'
          ? sectionsInput.certifications
          : current.sections.certifications,
      contact: typeof sectionsInput.contact === 'boolean' ? sectionsInput.contact : current.sections.contact,
    };

    const seoInput = body.seo ?? {};
    const nextSeo = {
      title: typeof seoInput.title === 'string' ? seoInput.title.trim().slice(0, 120) : current.seo.title,
      description:
        typeof seoInput.description === 'string'
          ? seoInput.description.trim().slice(0, 300)
          : current.seo.description,
      keywords: Array.isArray(seoInput.keywords)
        ? seoInput.keywords.map((k: unknown) => String(k).trim()).filter(Boolean).slice(0, 15)
        : current.seo.keywords,
    };

    const isPublished = typeof body.isPublished === 'boolean' ? body.isPublished : current.isPublished;

    const updated = await repo.portfolios.upsert(user.id, {
      slug: nextSlug,
      isPublished,
      templateId,
      theme: nextTheme,
      sections: nextSections,
      seo: nextSeo,
    });

    res.json({ portfolio: updated });
  } catch (err) {
    console.error('Portfolio update error:', err);
    res.status(500).json({ error: 'Failed to save portfolio settings.' });
  }
});

// Public portfolio read endpoint (only returns published portfolios)
// Cached machine translations for one portfolio and language. Write-once per
// content hash: the first visitor pays for the model call, everyone after that
// reads it from the record, and a content change produces a new hash.
// Read-only. Translations are generated and stored by the server when the owner
// saves; there is no public write path, and an entry is only served when its hash
// still matches the current published content, so a stale or tampered entry can
// never reach a visitor.
portfolioRouter.get('/api/public/portfolio/:slug/translations/:lang', async (req, res) => {
  try {
    const slug = (req.params['slug'] || '').toLowerCase().trim();
    const lang = (req.params['lang'] || '').toLowerCase().trim();
    const portfolio = await repo.portfolios.findBySlug(slug);
    if (!portfolio || !portfolio.isPublished) {
      res.status(404).json({ error: 'Portfolio not found.' });
      return;
    }
    const entry = portfolio.translationCache?.[lang];
    if (!entry || !entry.map) {
      res.status(404).json({ error: 'No cached translation for this content.' });
      return;
    }
    const { hash } = await canonicalTranslationStrings(portfolio.userId);
    if (entry.hash !== hash) {
      res.status(404).json({ error: 'Cached translation does not match the current content.' });
      return;
    }
    res.json({ map: entry.map, hash });
  } catch (err) {
    console.error('Translation cache read error:', err);
    res.status(500).json({ error: 'Unable to read cached translation.' });
  }
});

portfolioRouter.get('/api/public/portfolio/:slug', async (req, res) => {
  try {
    const slug = (req.params['slug'] || '').toLowerCase().trim();
    if (!slug) {
      res.status(404).json({ error: 'Portfolio not found.' });
      return;
    }

    const portfolio = await repo.portfolios.findBySlug(slug);
    // The saved row also carries the language the portfolio was written in.
    const savedForSlug = await findSavedBySlug(slug);

    // The slug can belong to a saved portfolio that is not the one open in the editor.
    // Those serve their own snapshot, so every saved design keeps its own public page.
    if (!portfolio || !portfolio.isPublished) {
      const saved = savedForSlug;
      if (!saved || !saved.isPublished) {
        res.status(404).json({ error: 'This portfolio is unpublished or does not exist.' });
        return;
      }
      // A saved row outlives the account if it was ever orphaned, so a deleted
      // account's page must stop resolving here too.
      const owner = await repo.users.findById(saved.userId);
      if (!owner) {
        res.status(404).json({ error: 'This portfolio is unpublished or does not exist.' });
        return;
      }
      const isPreviewSaved = String(req.query['preview'] || '') === '1';
      res.json({
        portfolio: {
          id: saved.id,
          userId: saved.userId,
          slug: saved.slug,
          isPublished: saved.isPublished,
          templateId: saved.templateId,
          language: saved.language,
          theme: saved.theme,
          sections: saved.sections,
          seo: saved.seo,
          views: isPreviewSaved ? 0 : 1,
          updatedAt: saved.updatedAt,
        },
        profile: saved.content.profile,
        skills: saved.content.skills,
        projects: saved.content.projects,
      });
      return;
    }

    const [profile, skills, projects] = await Promise.all([
      repo.profiles.findByUserId(portfolio.userId),
      repo.skills.listByUserId(portfolio.userId),
      repo.projects.listByUserId(portfolio.userId),
    ]);

    // A template preview is a read-only look, so it must not count as a real visit.
    const isPreview = String(req.query['preview'] || '') === '1';
    if (!isPreview) {
      await repo.portfolios.incrementViews(slug);
    }

    res.json({
      portfolio: {
        ...portfolio,
        language: savedForSlug?.language || 'en',
        views: isPreview ? portfolio.views : portfolio.views + 1,
      },
      profile,
      skills,
      projects,
    });
  } catch (err) {
    console.error('Public portfolio fetch error:', err);
    res.status(500).json({ error: 'Unable to load public portfolio.' });
  }
});



