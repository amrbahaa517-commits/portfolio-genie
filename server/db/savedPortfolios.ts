import { isMongoConnected } from './database.ts';
import { repo, slugify } from './repository.ts';
import { SavedPortfolioModel } from '../models/SavedPortfolio.ts';
import type { UserRecord } from '../types.ts';

export interface SavedPortfolioSummary {
  id: string;
  name: string;
  slug: string;
  isPublished: boolean;
  templateId: string;
  language: 'en' | 'ar';
  updatedAt: string;
}

export interface SavedPortfolioDetail extends SavedPortfolioSummary {
  userId: string;
  theme: Record<string, unknown>;
  sections: Record<string, unknown>;
  seo: Record<string, unknown>;
  content: {
    profile: Record<string, unknown> | null;
    skills: Array<Record<string, unknown>>;
    projects: Array<Record<string, unknown>>;
  };
}

function stripRecord(value: Record<string, unknown>): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...value };
  delete copy['id'];
  delete copy['userId'];
  delete copy['createdAt'];
  delete copy['updatedAt'];
  delete copy['_id'];
  delete copy['__v'];
  return copy;
}

function toDetail(doc: Record<string, unknown>): SavedPortfolioDetail {
  const content = (doc['content'] as Record<string, unknown>) || {};
  return {
    id: String(doc['_id'] ?? doc['id'] ?? ''),
    userId: String(doc['userId'] ?? ''),
    name: String(doc['name'] ?? ''),
    slug: String(doc['slug'] ?? ''),
    isPublished: Boolean(doc['isPublished']),
    templateId: String(doc['templateId'] ?? 'editorial'),
    language: doc['language'] === 'ar' ? 'ar' : 'en',
    theme: (doc['theme'] as Record<string, unknown>) || {},
    sections: (doc['sections'] as Record<string, unknown>) || {},
    seo: (doc['seo'] as Record<string, unknown>) || {},
    content: {
      profile: (content['profile'] as Record<string, unknown>) || null,
      skills: (content['skills'] as Array<Record<string, unknown>>) || [],
      projects: (content['projects'] as Array<Record<string, unknown>>) || [],
    },
    updatedAt: doc['updatedAt'] ? new Date(doc['updatedAt'] as string).toISOString() : '',
  };
}

function toSummary(doc: SavedPortfolioDetail): SavedPortfolioSummary {
  return {
    id: doc.id,
    name: doc.name,
    slug: doc.slug,
    isPublished: doc.isPublished,
    templateId: doc.templateId,
    language: doc.language,
    updatedAt: doc.updatedAt,
  };
}

async function slugTaken(slug: string): Promise<boolean> {
  const active = await repo.portfolios.findBySlug(slug);
  if (active) return true;
  if (!isMongoConnected()) return false;
  const saved = await SavedPortfolioModel.findOne({ slug }).lean();
  return Boolean(saved);
}

async function uniqueSlug(base: string): Promise<string> {
  const cleaned = slugify(base) || 'portfolio';
  let candidate = cleaned;
  let counter = 2;
  while (await slugTaken(candidate)) {
    candidate = `${cleaned}-${counter}`;
    counter += 1;
  }
  return candidate;
}

async function workingSnapshot(userId: string) {
  const [profile, skills, projects, portfolio] = await Promise.all([
    repo.profiles.findByUserId(userId),
    repo.skills.listByUserId(userId),
    repo.projects.listByUserId(userId),
    repo.portfolios.findByUserId(userId),
  ]);
  return {
    portfolio,
    content: {
      profile: profile ? stripRecord(profile as unknown as Record<string, unknown>) : null,
      skills: skills.map((s) => stripRecord(s as unknown as Record<string, unknown>)),
      projects: projects.map((p) => stripRecord(p as unknown as Record<string, unknown>)),
    },
  };
}

// Before anything replaces the working set, keep a copy of what the account has today.
export async function ensureSeeded(user: UserRecord): Promise<void> {
  if (!isMongoConnected()) return;
  const existing = await SavedPortfolioModel.countDocuments({ userId: user.id });
  if (existing > 0) return;
  const { portfolio, content } = await workingSnapshot(user.id);
  if (!portfolio) return;
  await SavedPortfolioModel.create({
    userId: user.id,
    name: 'Portfolio 1',
    slug: portfolio.slug,
    isPublished: portfolio.isPublished,
    templateId: portfolio.templateId,
    language: 'en',
    theme: portfolio.theme,
    sections: portfolio.sections,
    seo: portfolio.seo,
    content,
  });
}

export async function listSaved(user: UserRecord): Promise<SavedPortfolioSummary[]> {
  if (!isMongoConnected()) return [];
  const docs = await SavedPortfolioModel.find({ userId: user.id }).sort({ createdAt: 1 }).lean();
  return docs.map((doc) => toSummary(toDetail(doc as unknown as Record<string, unknown>)));
}

export async function createSavedFromWorkingSet(
  user: UserRecord,
  options: { name?: string; published?: boolean; language?: 'en' | 'ar' } = {},
): Promise<SavedPortfolioSummary | null> {
  if (!isMongoConnected()) return null;
  const { portfolio, content } = await workingSnapshot(user.id);
  if (!portfolio) return null;
  const count = await SavedPortfolioModel.countDocuments({ userId: user.id });
  const requestedName = (options.name || '').trim();
  // A default name follows the language the portfolio is written in, so an English
  // account never gets an Arabic name in its list.
  const name =
    requestedName || (options.language === 'ar' ? `بورتفوليو ${count + 1}` : `Portfolio ${count + 1}`);
  const slug = await uniqueSlug(`${portfolio.slug}-${count + 1}`);
  const doc = await SavedPortfolioModel.create({
    userId: user.id,
    name,
    slug,
    isPublished: options.published ?? false,
    templateId: portfolio.templateId,
    language: options.language === 'ar' ? 'ar' : 'en',
    theme: portfolio.theme,
    sections: portfolio.sections,
    seo: portfolio.seo,
    content,
  });
  return toSummary(toDetail(doc as unknown as Record<string, unknown>));
}

// Open a saved portfolio: it becomes the working set again, so every editor keeps working.
export async function openSaved(user: UserRecord, id: string): Promise<SavedPortfolioSummary | null> {
  if (!isMongoConnected()) return null;
  let doc: Record<string, unknown> | null = null;
  try {
    doc = (await SavedPortfolioModel.findOne({ _id: id, userId: user.id }).lean()) as Record<string, unknown> | null;
  } catch {
    return null;
  }
  if (!doc) return null;
  const detail = toDetail(doc);

  if (detail.content.profile) {
    await repo.profiles.upsert(user.id, detail.content.profile as Record<string, never>);
  }

  const currentSkills = await repo.skills.listByUserId(user.id);
  for (const skill of currentSkills) {
    await repo.skills.remove(skill.id, user.id);
  }
  for (const skill of detail.content.skills) {
    await repo.skills.create(user.id, skill as never);
  }

  const currentProjects = await repo.projects.listByUserId(user.id);
  for (const project of currentProjects) {
    await repo.projects.remove(project.id, user.id);
  }
  for (const project of detail.content.projects) {
    await repo.projects.create(user.id, project as never);
  }

  await repo.portfolios.upsert(user.id, {
    slug: detail.slug,
    isPublished: detail.isPublished,
    templateId: detail.templateId as never,
    theme: detail.theme as never,
    sections: detail.sections as never,
    seo: detail.seo as never,
  });

  return toSummary(detail);
}

export async function updateSavedLanguage(
  userId: string,
  slug: string,
  language: 'en' | 'ar',
): Promise<boolean> {
  if (!isMongoConnected()) return false;
  const result = await SavedPortfolioModel.updateOne(
    { userId, slug: slug.toLowerCase().trim() },
    { $set: { language: language === 'ar' ? 'ar' : 'en' } },
  );
  return result.matchedCount > 0;
}

// Keep the saved copy in step with the portfolio being edited right now.
export async function saveInto(user: UserRecord, id: string): Promise<SavedPortfolioSummary | null> {
  if (!isMongoConnected()) return null;
  let existing: Record<string, unknown> | null = null;
  try {
    existing = (await SavedPortfolioModel.findOne({ _id: id, userId: user.id }).lean()) as Record<string, unknown> | null;
  } catch {
    return null;
  }
  if (!existing) return null;
  const { portfolio, content } = await workingSnapshot(user.id);
  if (!portfolio) return null;
  const updated = (await SavedPortfolioModel.findByIdAndUpdate(
    id,
    {
      $set: {
        templateId: portfolio.templateId,
        theme: portfolio.theme,
        sections: portfolio.sections,
        seo: portfolio.seo,
        isPublished: portfolio.isPublished,
        content,
      },
    },
    { new: true },
  ).lean()) as Record<string, unknown> | null;
  const doc = updated || existing;
  return toSummary(toDetail(doc));
}

// Deleting a saved portfolio. The one open in the editor has to be swapped out first,
// otherwise the working copy would keep serving its public page.
export async function deleteSaved(
  user: UserRecord,
  id: string,
  activeSlug: string,
): Promise<{ ok: boolean; status: number; error?: string }> {
  if (!isMongoConnected()) {
    return { ok: false, status: 503, error: 'Deleting portfolios needs the database connection.' };
  }
  let doc: Record<string, unknown> | null = null;
  try {
    doc = (await SavedPortfolioModel.findOne({ _id: id, userId: user.id }).lean()) as Record<string, unknown> | null;
  } catch {
    return { ok: false, status: 404, error: 'Portfolio not found.' };
  }
  if (!doc) return { ok: false, status: 404, error: 'Portfolio not found.' };
  const detail = toDetail(doc);
  if (detail.slug === activeSlug) {
    return { ok: false, status: 409, error: 'Open another portfolio before deleting this one.' };
  }
  await SavedPortfolioModel.deleteOne({ _id: id, userId: user.id });
  return { ok: true, status: 200 };
}

export async function findSavedBySlug(slug: string): Promise<SavedPortfolioDetail | null> {
  if (!isMongoConnected()) return null;
  const normalized = slug.toLowerCase().trim();
  const doc = await SavedPortfolioModel.findOne({ slug: normalized }).lean();
  return doc ? toDetail(doc as unknown as Record<string, unknown>) : null;
}

