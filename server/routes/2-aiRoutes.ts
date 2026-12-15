import { Router } from 'express';
import { GoogleGenAI, Type, type Part } from '@google/genai';
import { ensureUserWorkspace, repo } from '../db/repository.ts';
import { createSavedFromWorkingSet, ensureSeeded } from '../db/savedPortfolios.ts';
import { requireAuth, sanitizeUrl, type AuthenticatedRequest } from '../utils/auth.ts';
import { saveAvatarFromBase64 } from './profileRoutes.ts';
import type {
  CertificationItem,
  EducationItem,
  ExperienceItem,
  FontPairingId,
  SkillLevel,
  TemplateId,
} from '../types.ts';

export const aiRouter = Router();

const MAX_CV_BYTES = 8 * 1024 * 1024; // 8 MB
const ALLOWED_TEMPLATES: TemplateId[] = [
  'editorial',
  'obsidian',
  'bento',
  'monograph',
  'aurora',
  'slate',
  'terminal',
  'gallery',
];
const ALLOWED_FONTS: FontPairingId[] = ['jakarta-dm', 'fraunces-dm', 'mono-jakarta'];
const ALLOWED_SKILL_LEVELS: SkillLevel[] = ['Beginner', 'Intermediate', 'Advanced', 'Expert'];

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env['GEMINI_API_KEY']?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'PortfolioGenie-App',
      },
      // The SDK retries a 503 five times by default with an exponential backoff that can
      // run past a minute, which is what used to swallow the whole 42-second budget before
      // the app ever saw the error. One attempt here; the plan below owns the timing and
      // moves to another model in about a second.
      retryOptions: { attempts: 1 },
    },
  });
}

// --- Gemini reliability helpers -------------------------------------------------
// Gemini's free tier answers 503 UNAVAILABLE / 429 while a model is under heavy demand.
// Waiting on one busy model burns the whole budget and the person is told the assistant
// took too long, so every AI call walks a short plan instead: the primary model once on a
// tight leash, then one or two fallback models, each after a small jittered backoff. A
// transient 503 now costs a few seconds instead of the full 42.
const RETRYABLE_GEMINI_STATUSES = new Set([429, 500, 502, 503, 504]);
const GEMINI_MODEL_FALLBACKS: Record<string, string[]> = {
  'gemini-3.5-flash': ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
};

function geminiErrorStatus(err: unknown): number | undefined {
  const direct = (err as { status?: unknown } | null)?.status;
  if (typeof direct === 'number') return direct;
  const message = err instanceof Error ? err.message : String(err ?? '');
  const match = message.match(/"code"\s*:\s*(\d{3})/);
  return match ? Number(match[1]) : undefined;
}

function isRetryableGeminiError(err: unknown): boolean {
  const status = geminiErrorStatus(err);
  if (typeof status === 'number' && RETRYABLE_GEMINI_STATUSES.has(status)) return true;
  const message = err instanceof Error ? err.message : String(err ?? '');
  return /UNAVAILABLE|overloaded|high demand|RESOURCE_EXHAUSTED|DEADLINE_EXCEEDED|ECONNRESET|ETIMEDOUT|fetch failed|socket hang up/i.test(
    message,
  );
}

// A fallback this API key cannot use should not end the chain; the next fallback still
// gets its turn. Only fallback attempts are forgiven this way, so a bad request against
// the primary model still surfaces as a real error.
function isUnknownModelError(err: unknown): boolean {
  if (geminiErrorStatus(err) === 404) return true;
  const message = err instanceof Error ? err.message : String(err ?? '');
  return /NOT_FOUND|is not found|not supported for|unsupported model|model.*does not exist/i.test(message);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseAiJson(raw: string | undefined | null): Record<string, unknown> {
  const text = (raw ?? '').trim();
  const unfenced = text.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try {
    const value = JSON.parse(unfenced || '{}');
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  } catch {
    throw new Error('AI_UNREADABLE_RESPONSE');
  }
}

// The platform kills a function at 60 seconds, and a killed request answers with
// an HTML error page the browser cannot explain. Give the model a smaller budget
// so the person gets a real sentence back, with the work they typed still there.
const AI_BUDGET_MS = 42_000;
const AI_MIN_ATTEMPT_MS = 4_000;
// A model that is merely busy answers 503 in about a second, so a slow answer is a stuck
// answer. Cap every attempt: a stall costs seconds and still leaves room for the fallbacks.
const AI_FIRST_ATTEMPT_MS = 14_000;
const AI_FALLBACK_ATTEMPT_MS = 12_000;

// Spread retries so a crowd of requests does not hit the next model in lockstep, and give
// a busy model a moment to recover before the same name comes round again.
function jitteredBackoffMs(attempt: number): number {
  const base = Math.min(1_800, 300 * 2 ** (attempt - 1));
  return base + Math.floor(Math.random() * 350);
}

function withDeadline<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('AI_TIMEOUT')), Math.max(ms, 1));
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

async function generateContentWithRetry(
  ai: GoogleGenAI,
  params: Record<string, any>,
  attempts = 6,
  budgetMs = AI_BUDGET_MS,
): Promise<any> {
  const deadline = Date.now() + budgetMs;
  const remaining = () => deadline - Date.now();
  const primaryModel = String(params['model'] ?? '');
  // Attempt 1 is the primary model, then its fallbacks in turn, then round again. A demand
  // spike hits every model at once for a few seconds, so several cheap attempts recover far
  // sooner than one long wait on a single model.
  const ring = [primaryModel, ...(GEMINI_MODEL_FALLBACKS[primaryModel] ?? [])];
  const plan = Array.from({ length: Math.max(1, attempts) }, (_, index) => ring[index % ring.length]);
  let lastError: unknown = null;

  for (let index = 0; index < plan.length; index += 1) {
    const model = plan[index];
    if (remaining() < AI_MIN_ATTEMPT_MS) break;
    if (index > 0) {
      const backoff = jitteredBackoffMs(index);
      if (remaining() - backoff < AI_MIN_ATTEMPT_MS) break;
      await sleep(backoff);
      console.warn(`Gemini ${primaryModel} unavailable; trying ${model} (attempt ${index + 1}/${plan.length})`);
    }
    const attemptBudget = Math.min(index === 0 ? AI_FIRST_ATTEMPT_MS : AI_FALLBACK_ATTEMPT_MS, remaining());
    try {
      return await withDeadline(ai.models.generateContent({ ...params, model } as any), attemptBudget);
    } catch (err) {
      lastError = err;
      const timedOut = err instanceof Error && err.message === 'AI_TIMEOUT';
      console.warn(
        `Gemini ${model} attempt ${index + 1}/${plan.length} failed (${timedOut ? 'timeout' : (geminiErrorStatus(err) ?? 'unknown')})`,
      );
      if (timedOut || isRetryableGeminiError(err)) continue;
      if (index > 0 && isUnknownModelError(err)) continue;
      throw err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Gemini request failed');
}

const TRANSLATE_LANG_NAMES: Record<string, string> = {
  en: 'English',
  ar: 'Arabic',
  fr: 'French',
  de: 'German',
  es: 'Spanish',
  tr: 'Turkish',
  ru: 'Russian',
};

// Public endpoint: a visitor reading a portfolio needs translated text without an
// account. Returns one string per input, in order. On any failure the client keeps
// the original text, so a portfolio never renders blank.
const WARM_LANGUAGES = ['fr', 'de', 'es', 'tr', 'ru'];

// The single source of truth for what gets translated. Content comes from the
// published portfolio only, plus the public page's own labels. The hash of this
// exact set is what the cache is keyed on, so a stale or tampered entry can
// never be served.
export async function canonicalTranslationStrings(userId: string): Promise<{ strings: string[]; hash: string }> {
  const [profile, projects] = await Promise.all([
    repo.profiles.findByUserId(userId),
    repo.projects.listByUserId(userId),
  ]);
  const strings: string[] = [];
  const add = (value?: string) => {
    const trimmed = (value ?? '').trim();
    if (trimmed && !strings.includes(trimmed)) strings.push(trimmed);
  };
  add(profile?.professionalTitle);
  add(profile?.aboutMe);
  add(profile?.location);
  (projects ?? []).forEach((project) => {
    add(project.title);
    add(project.description);
  });
  (profile?.experience ?? []).forEach((item) => {
    add(item.role);
    add(item.company);
    add(item.description);
  });
  (profile?.education ?? []).forEach((item) => {
    add(item.degree);
    add(item.field);
    add(item.description);
  });
  (profile?.certifications ?? []).forEach((item) => {
    add(item.name);
    add(item.issuer);
  });
  [
    'Back', 'Dashboard', 'Get in Touch', 'About', 'Skills', 'Certifications', 'Projects',
    'Experience', 'Education', 'Contact', 'View Selected Work', 'About Me',
    'Engineering focus, background, and technical snapshot.', 'Technical Capabilities',
    'All', 'Languages', 'Backend', 'Frontend', 'Database', 'DevOps', 'Tools', 'Testing',
    'Protocols', 'API', 'Design', 'Frameworks', 'Beginner', 'Intermediate', 'Advanced',
    'Expert', 'Certifications & Credentials', 'View Certificate', 'Selected Projects',
    'Case Study', "Let's build something together",
    'Available for full-time engineering roles, technical architecture consulting, and open-source collaboration.',
    'Send Email', 'Built with PortfolioGenie', 'Present', 'Machine translation',
  ].forEach(add);
  const joined = strings.slice().sort().join('|');
  let hash = 2166136261;
  for (let i = 0; i < joined.length; i++) {
    hash ^= joined.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return { strings, hash: (hash >>> 0).toString(36) + '-' + joined.length.toString(36) };
}

// Runs in the background after the owner saves. There is no public write path:
// this is the only way a translation gets stored.
export async function warmTranslationsForUser(userId: string): Promise<void> {
  try {
    const portfolio = await repo.portfolios.findByUserId(userId);
    if (!portfolio || !portfolio.isPublished) return;
    const ai = getGeminiClient();
    if (!ai) return;
    const { strings, hash } = await canonicalTranslationStrings(userId);
    if (strings.length === 0) return;

    let cache = { ...(portfolio.translationCache ?? {}) };
    for (const lang of WARM_LANGUAGES) {
      try {
        const entry = cache[lang];
        const cached = entry && entry.hash === hash ? entry.map ?? {} : {};
        const missing = strings.filter((text) => !cached[text]);
        if (missing.length === 0) {
          if (!entry || entry.hash !== hash) {
            cache = { ...cache, [lang]: { hash, map: cached, updatedAt: new Date().toISOString() } };
            await repo.portfolios.upsert(userId, { translationCache: cache });
          }
          continue;
        }
        const prompt = [
          'You translate portfolio copy.',
          'Translate every string of the JSON array into ' + (TRANSLATE_LANG_NAMES[lang] ?? lang) + '.',
          'Return ONLY a JSON array of strings, same length, same order.',
          'Keep personal names, brand names, technology names, URLs and emails unchanged.',
        ].join(' ');
        const response = await generateContentWithRetry(ai, {
          model: 'gemini-3.5-flash',
          contents: [{ role: 'user', parts: [{ text: prompt + '\n\n' + JSON.stringify(missing) }] }],
          config: { responseMimeType: 'application/json', temperature: 0.2 },
        });
        const raw = typeof response.text === 'string' ? response.text : '';
        let parsed: unknown = [];
        try {
          parsed = JSON.parse(raw);
        } catch {
          parsed = [];
        }
        const map: Record<string, string> = { ...cached };
        missing.forEach((text, index) => {
          const value = Array.isArray(parsed) ? parsed[index] : '';
          if (typeof value === 'string' && value.trim()) map[text] = value;
        });
        // Replaces whatever was there: anything stored under another hash is dropped.
        cache = { ...cache, [lang]: { hash, map, updatedAt: new Date().toISOString() } };
        await repo.portfolios.upsert(userId, { translationCache: cache });
      } catch (err) {
        console.error('Warm translation failed for', lang, err);
      }
    }
  } catch (err) {
    console.error('Warm translations error:', err);
  }
}

aiRouter.post('/api/translate', async (req, res) => {
  try {
    const body = req.body ?? {};
    const target = typeof body.target === 'string' ? body.target.trim().toLowerCase() : '';
    const input = Array.isArray(body.texts) ? body.texts : [];
    if (!target || !TRANSLATE_LANG_NAMES[target]) {
      res.status(400).json({ error: 'Unsupported target language.' });
      return;
    }
    const texts = input.slice(0, 120).map((value: unknown) => String(value ?? '').slice(0, 2000));
    if (texts.length === 0) {
      res.json({ translations: [] });
      return;
    }
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Translation is not configured.' });
      return;
    }
    const prompt = [
      'You translate interface text and portfolio copy.',
      'Translate every string of the JSON array into ' + TRANSLATE_LANG_NAMES[target] + '.',
      'Return ONLY a JSON array of strings with exactly the same number of items, in the same order.',
      'Keep personal names, brand names, product names, technology names, URLs, emails and numbers unchanged.',
      'Keep the meaning and tone. Never add explanations or notes.',
    ].join(' ');
    const response = await generateContentWithRetry(ai, {
      model: 'gemini-3.5-flash',
      contents: [{ role: 'user', parts: [{ text: prompt + '\n\n' + JSON.stringify(texts) }] }],
      config: { responseMimeType: 'application/json', temperature: 0.2 },
    });
    const raw = typeof response.text === 'string' ? response.text : '';
    let parsed: unknown = [];
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = [];
    }
    const translations = Array.isArray(parsed)
      ? parsed.slice(0, texts.length).map((value: unknown) => (typeof value === 'string' ? value : ''))
      : [];
    res.json({ translations });
  } catch (err) {
    console.error('Translation error:', err);
    res.status(502).json({ error: 'Translation failed.' });
  }
});

aiRouter.post('/api/ai/generate', requireAuth, async (req: AuthenticatedRequest, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error:
        'GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets (or .env) to enable AI content generation.',
      missingKey: true,
    });
    return;
  }

  try {
    const user = req.authUser!;
    const { task, input } = req.body ?? {};
    const [profile, skills, projects] = await Promise.all([
      repo.profiles.findByUserId(user.id),
      repo.skills.listByUserId(user.id),
      repo.projects.listByUserId(user.id),
    ]);

    const skillNames = skills.map((s) => `${s.name} (${s.level})`).join(', ');
    const projectNames = projects.map((p) => p.title).join(', ');

    if (task === 'about_me') {
      const tone = typeof input?.tone === 'string' ? input.tone : 'confident and concise';
      const targetRole =
        typeof input?.targetRole === 'string' && input.targetRole.trim()
          ? input.targetRole.trim()
          : profile?.professionalTitle || 'Full-Stack Developer';
      const notes = typeof input?.notes === 'string' ? input.notes.trim() : '';

      const response = await generateContentWithRetry(ai, {
        model: 'gemini-3.5-flash',
        contents: [
          `Developer Name: ${profile?.fullName || user.fullName}`,
          `Target Role: ${targetRole}`,
          `Skills: ${skillNames || 'TypeScript, React, Node.js'}`,
          `Projects: ${projectNames || 'Web applications and developer tools'}`,
          `Existing Bio: ${profile?.aboutMe || 'None provided'}`,
          `Additional Highlights: ${notes || 'None'}`,
          `Requested Tone: ${tone}`,
          'Write a crisp, human, first-person About Me bio (2 concise paragraphs, 90-140 words total) suitable for a senior developer portfolio. Avoid cliches like passionate rockstar or ninja.',
        ].join('\n'),
        config: {
          systemInstruction:
            'You are a senior technical career editor. Write authentic, concrete, jargon-free developer portfolio copy.',
        },
      });

      res.json({ result: (response.text ?? '').trim() });
      return;
    }

    if (task === 'improve_project') {
      const title = typeof input?.title === 'string' ? input.title.trim() : '';
      const description = typeof input?.description === 'string' ? input.description.trim() : '';
      const technologies = typeof input?.technologies === 'string' ? input.technologies.trim() : '';
      if (!title && !description) {
        res.status(400).json({ error: 'Provide a project title or draft description to improve.' });
        return;
      }

      const response = await generateContentWithRetry(ai, {
        model: 'gemini-3.5-flash',
        contents: [
          `Project Title: ${title}`,
          `Technologies: ${technologies || 'Not specified'}`,
          `Draft Description: ${description || 'No draft yet—write a strong engineering summary from the title and stack.'}`,
          'Rewrite this into a sharp 2-3 sentence portfolio project summary highlighting technical architecture, user problem solved, and engineering craft.',
        ].join('\n'),
        config: {
          systemInstruction:
            'You are a technical portfolio copywriter. Produce concise, factual engineering descriptions without marketing fluff.',
        },
      });

      res.json({ result: (response.text ?? '').trim() });
      return;
    }

    if (task === 'rewrite_experience') {
      const text = typeof input?.text === 'string' ? input.text.trim() : '';
      const role = typeof input?.role === 'string' ? input.role.trim() : '';
      if (!text) {
        res.status(400).json({ error: 'Enter draft text to rewrite.' });
        return;
      }

      const response = await generateContentWithRetry(ai, {
        model: 'gemini-3.5-flash',
        contents: [
          `Context Role/Section: ${role || 'Software Engineering Experience'}`,
          `Draft Text: ${text}`,
          'Rewrite this into crisp, active-voice professional prose suitable for a developer portfolio (max 90 words).',
        ].join('\n'),
        config: {
          systemInstruction: 'You are a concise technical editor. Keep claims grounded in the provided draft.',
        },
      });

      res.json({ result: (response.text ?? '').trim() });
      return;
    }

    if (task === 'suggest_skills') {
      const targetRole =
        typeof input?.targetRole === 'string' && input.targetRole.trim()
          ? input.targetRole.trim()
          : profile?.professionalTitle || 'Full-Stack Software Engineer';

      const response = await generateContentWithRetry(ai, {
        model: 'gemini-3.5-flash',
        contents: [
          `Target Role: ${targetRole}`,
          `Current Skills: ${skillNames || 'None listed yet'}`,
          `Projects: ${projectNames || 'None listed yet'}`,
          'Suggest 6 relevant complementary technical skills that strengthen this developer profile without duplicating skills already listed.',
        ].join('\n'),
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    category: { type: Type.STRING },
                    level: { type: Type.STRING },
                    reason: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{"suggestions":[]}').trim());
      res.json({ suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions : [] });
      return;
    }

    if (task === 'seo_metadata') {
      const focus = typeof input?.focus === 'string' ? input.focus.trim() : '';
      const response = await generateContentWithRetry(ai, {
        model: 'gemini-3.5-flash',
        contents: [
          `Name: ${profile?.fullName || user.fullName}`,
          `Title: ${profile?.professionalTitle || 'Software Developer'}`,
          `Location: ${profile?.location || 'Remote'}`,
          `About: ${profile?.aboutMe || ''}`,
          `Skills: ${skillNames}`,
          `Projects: ${projectNames}`,
          `Focus Keywords: ${focus}`,
          'Generate SEO-friendly portfolio metadata: a compelling page title (under 65 chars), meta description (120-155 chars), and 6-8 search keywords.',
        ].join('\n'),
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              description: { type: Type.STRING },
              keywords: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        seo: {
          title: typeof parsed.title === 'string' ? parsed.title : '',
          description: typeof parsed.description === 'string' ? parsed.description : '',
          keywords: Array.isArray(parsed.keywords) ? parsed.keywords : [],
        },
      });
      return;
    }

    res.status(400).json({ error: 'Unsupported generation task requested.' });
  } catch (err) {
    console.error('Gemini AI error:', err);
    const message = err instanceof Error ? err.message : 'Generation failed';
    if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
      res.status(403).json({
        error: 'The generation service is not configured correctly. Please check GEMINI_API_KEY in the server environment.',
      });
      return;
    }
    if (message.includes('RESOURCE_EXHAUSTED')) {
      res.status(429).json({ error: 'The generation service is at capacity. Please try again shortly.' });
      return;
    }
    if (message === 'AI_TIMEOUT') {
      res.status(503).json({
        error: 'The writing assistant took too long to answer. Nothing you typed was lost - press Generate again.',
        retryable: true,
      });
      return;
    }
    if (geminiErrorStatus(err) === 503 || /UNAVAILABLE|high demand|overloaded/i.test(message)) {
      res.status(503).json({
        error:
          'The writing assistant is busy right now. Nothing you typed was lost - press Generate again in a few seconds.',
        retryable: true,
      });
      return;
    }
    res.status(500).json({ error: `Generation failed: ${message}` });
  }
});

function normalizeCvMimeType(mimeType: unknown, fileName: unknown): string {
  const mime = typeof mimeType === 'string' ? mimeType.toLowerCase().trim() : '';
  const name = typeof fileName === 'string' ? fileName.toLowerCase().trim() : '';
  if (mime === 'application/pdf' || name.endsWith('.pdf')) return 'application/pdf';
  if (mime === 'text/markdown' || name.endsWith('.md')) return 'text/markdown';
  if (mime === 'text/plain' || name.endsWith('.txt')) return 'text/plain';
  if (mime === 'image/png') return 'image/png';
  if (mime === 'image/jpeg' || mime === 'image/jpg') return 'image/jpeg';
  if (mime === 'image/webp') return 'image/webp';
  return '';
}

function normalizeSkillLevel(level: unknown): SkillLevel {
  if (typeof level === 'string') {
    const found = ALLOWED_SKILL_LEVELS.find((l) => l.toLowerCase() === level.trim().toLowerCase());
    if (found) return found;
  }
  return 'Intermediate';
}

function normalizeSocialUrl(raw: unknown, kind: 'github' | 'linkedin' | 'x' | 'website'): string {
  if (typeof raw !== 'string') return '';
  let trimmed = raw.trim();
  if (!trimmed) return '';
  if (!/^https?:\/\//i.test(trimmed)) {
    if (kind === 'github' && !trimmed.includes('.')) {
      trimmed = `https://github.com/${trimmed.replace(/^@/, '')}`;
    } else if (kind === 'x' && !trimmed.includes('.')) {
      trimmed = `https://x.com/${trimmed.replace(/^@/, '')}`;
    } else if (kind === 'linkedin' && !trimmed.includes('.')) {
      trimmed = `https://linkedin.com/in/${trimmed.replace(/^@/, '')}`;
    } else {
      trimmed = `https://${trimmed}`;
    }
  }
  return sanitizeUrl(trimmed);
}

aiRouter.post('/api/ai/generate-portfolio', requireAuth, async (req: AuthenticatedRequest, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error:
        'GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets (or .env) to enable portfolio generation.',
      missingKey: true,
    });
    return;
  }

  try {
    const user = req.authUser!;
    await ensureUserWorkspace(user);
    // Keep a copy of the portfolio the account already has before this generation replaces it.
    try {
      await ensureSeeded(user);
    } catch (seedErr) {
      console.error('Seeding the saved portfolios failed:', seedErr);
    }

    const body = req.body ?? {};
    const cvFile = body.cvFile as
      | { name?: unknown; mimeType?: unknown; dataBase64?: unknown }
      | undefined;
    const avatarFile = body.avatarFile as
      | { mimeType?: unknown; dataBase64?: unknown }
      | undefined;
    const cvTextInput = typeof body.cvText === 'string' ? body.cvText.trim().slice(0, 30000) : '';
    const targetRole = typeof body.targetRole === 'string' ? body.targetRole.trim().slice(0, 140) : '';
    const preferredTemplateRaw =
      typeof body.preferredTemplate === 'string' ? body.preferredTemplate.trim() : 'auto';
    const autoPublish = typeof body.autoPublish === 'boolean' ? body.autoPublish : undefined;

    // Validate & optionally save uploaded CV file
    let cvInlinePart: Part | null = null;
    let cvDecodedText = '';

    if (cvFile && typeof cvFile === 'object' && typeof cvFile.dataBase64 === 'string' && cvFile.dataBase64.trim()) {
      const normalizedCvMime = normalizeCvMimeType(cvFile.mimeType, cvFile.name);
      if (!normalizedCvMime) {
        res.status(400).json({
          error: 'Unsupported CV file format. Please upload a PDF, TXT, Markdown (.md), or PNG/JPG/WebP image.',
        });
        return;
      }
      const cleanCvBase64 = cvFile.dataBase64.replace(/^data:[^;]+;base64,/i, '').trim();
      const cvBuffer = Buffer.from(cleanCvBase64, 'base64');
      if (cvBuffer.length === 0 || cvBuffer.length > MAX_CV_BYTES) {
        res.status(400).json({ error: 'CV file must be under 8 MB.' });
        return;
      }

      if (normalizedCvMime === 'text/plain' || normalizedCvMime === 'text/markdown') {
        cvDecodedText = cvBuffer.toString('utf8').slice(0, 40000);
      } else {
        cvInlinePart = {
          inlineData: {
            mimeType: normalizedCvMime,
            data: cleanCvBase64,
          },
        };
      }
    }

    // Load current workspace/account context
    const [existingProfile, existingSkills, existingProjects, existingPortfolio] = await Promise.all([
      repo.profiles.findByUserId(user.id),
      repo.skills.listByUserId(user.id),
      repo.projects.listByUserId(user.id),
      repo.portfolios.findByUserId(user.id),
    ]);

    // Save uploaded avatar if sent inside generate payload, otherwise preserve uploaded/existing URL
    let finalAvatarUrl =
      sanitizeUrl(body.avatarUrl) || existingProfile?.avatarUrl || user.avatarUrl || '';
    if (
      avatarFile &&
      typeof avatarFile === 'object' &&
      typeof avatarFile.mimeType === 'string' &&
      typeof avatarFile.dataBase64 === 'string' &&
      avatarFile.dataBase64.trim()
    ) {
      try {
        finalAvatarUrl = await saveAvatarFromBase64(user, avatarFile.mimeType, avatarFile.dataBase64);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Invalid profile photo upload.',
        });
        return;
      }
    }

    const githubHandle = user.githubIntegrationUsername || user.githubUsername || '';
    const accountSummary = [
      `Account Full Name: ${existingProfile?.fullName || user.fullName || 'Developer'}`,
      `Account Email: ${existingProfile?.email || user.email}`,
      `Linked GitHub Username: ${githubHandle || 'Not linked'}`,
      `Existing Profile Title: ${existingProfile?.professionalTitle || 'Not set'}`,
      `Existing Location: ${existingProfile?.location || 'Not set'}`,
      `Existing Phone: ${existingProfile?.phone || 'Not set'}`,
      `Existing Bio: ${existingProfile?.aboutMe || 'None'}`,
      `Existing Social Links: ${JSON.stringify(existingProfile?.socialLinks || {})}`,
      `Existing Experience Count: ${existingProfile?.experience?.length || 0}`,
      existingProfile?.experience?.length
        ? `Existing Experience: ${JSON.stringify(existingProfile.experience)}`
        : '',
      `Existing Education Count: ${existingProfile?.education?.length || 0}`,
      existingProfile?.education?.length
        ? `Existing Education: ${JSON.stringify(existingProfile.education)}`
        : '',
      `Existing Certifications Count: ${existingProfile?.certifications?.length || 0}`,
      existingProfile?.certifications?.length
        ? `Existing Certifications: ${JSON.stringify(existingProfile.certifications)}`
        : '',
      `Existing Skills: ${existingSkills.map((s) => `${s.name} (${s.category}, ${s.level})`).join('; ') || 'None'}`,
      `Existing Projects: ${
        existingProjects
          .map(
            (p) =>
              `${p.title} [${p.technologies.join(', ')}]${p.githubUrl ? ` (${p.githubUrl})` : ''}: ${p.description}`,
          )
          .join(' | ') || 'None'
      }`,
      targetRole ? `Requested Target Role Focus: ${targetRole}` : '',
      cvTextInput ? `Additional CV / Notes Provided by User:\n${cvTextInput}` : '',
      cvDecodedText ? `Uploaded CV Text Content:\n${cvDecodedText}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const promptParts: Part[] = [
      {
        text: [
          'You are PortfolioGenie AI, an expert developer portfolio architect.',
          'Analyze ALL provided sources below — the attached CV/resume document (if present), any pasted CV/notes, and the user’s existing account/GitHub/profile data — and synthesize a complete, cohesive, publication-ready developer portfolio.',
          'Rules:',
          '1. Stay truthful to facts in the CV and existing account data. Never invent fake employers, universities, or metrics.',
          '2. If the CV contains richer details (bio, title, location, phone, social links, work history, education, certifications, skills, projects), extract and polish all of them into clean, active-voice portfolio copy.',
          '3. Merge existing account projects/skills cleanly without losing existing GitHub links.',
          '4. Keep About Me crisp and authentic (2 short paragraphs, 80-140 words, first person, no fluff or buzzwords like rockstar/ninja).',
          '5. CRITICAL: Separate professional certifications, licenses, and accredited training credentials (e.g., CCNA, CCNP, CompTIA Network+/Security+, AWS Certified, Microsoft Azure, Google Cloud, Cisco, Oracle, DEPI Certificate, Coursera/Udacity Nanodegree) into the `certifications` array — NEVER put certifications inside `skills`.',
          '6. Keep `skills` focused on concrete technical skills, languages, frameworks, protocols, and tools (aim for crisp concise names like "TypeScript", "React", "OSPF & Routing", "Docker").',
          '7. Recommend the best template among: "editorial" (clean magazine serif/sans), "obsidian" (dark systems engineer), "bento" (modular grid), "monograph" (technical typography), "aurora" (dark gradient, soft glow), "slate" (calm minimal light), "terminal" (dark monospace engineer), or "gallery" (light, image-forward cards), plus a tasteful hex accent color (e.g. #2563EB, #0F766E, #7C3AED, #E11D48, #D97706).',
          '',
          '--- ACCOUNT & INPUT CONTEXT ---',
          accountSummary,
        ].join('\n'),
      },
    ];

    if (cvInlinePart) {
      promptParts.push(cvInlinePart);
    }

    const response = await generateContentWithRetry(ai, {
      model: 'gemini-3.5-flash',
      contents: [{ role: 'user', parts: promptParts }],
      config: {
        systemInstruction:
          'Return strictly valid JSON matching the requested schema. Extract every real experience, education, skill, and project entry available from the CV and account context.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            fullName: { type: Type.STRING },
            professionalTitle: { type: Type.STRING },
            aboutMe: { type: Type.STRING },
            email: { type: Type.STRING },
            phone: { type: Type.STRING },
            location: { type: Type.STRING },
            socialLinks: {
              type: Type.OBJECT,
              properties: {
                github: { type: Type.STRING },
                linkedin: { type: Type.STRING },
                x: { type: Type.STRING },
                website: { type: Type.STRING },
              },
            },
            experience: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  company: { type: Type.STRING },
                  role: { type: Type.STRING },
                  location: { type: Type.STRING },
                  startDate: { type: Type.STRING },
                  endDate: { type: Type.STRING },
                  current: { type: Type.BOOLEAN },
                  description: { type: Type.STRING },
                },
              },
            },
            education: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  institution: { type: Type.STRING },
                  degree: { type: Type.STRING },
                  field: { type: Type.STRING },
                  startYear: { type: Type.STRING },
                  endYear: { type: Type.STRING },
                  description: { type: Type.STRING },
                },
              },
            },
            certifications: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  issuer: { type: Type.STRING },
                  issueDate: { type: Type.STRING },
                  credentialId: { type: Type.STRING },
                  credentialUrl: { type: Type.STRING },
                },
              },
            },
            skills: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  category: { type: Type.STRING },
                  level: { type: Type.STRING },
                },
              },
            },
            projects: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  technologies: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  githubUrl: { type: Type.STRING },
                  liveUrl: { type: Type.STRING },
                  featured: { type: Type.BOOLEAN },
                },
              },
            },
            recommendedTemplate: { type: Type.STRING },
            recommendedAccentColor: { type: Type.STRING },
            seo: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                keywords: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });

    const parsed = parseAiJson(response.text);

    const resolvedFullName =
      (typeof parsed['fullName'] === 'string' && parsed['fullName'].trim().slice(0, 100)) ||
      existingProfile?.fullName ||
      user.fullName ||
      'Developer';

    const resolvedTitle =
      (typeof parsed['professionalTitle'] === 'string' && parsed['professionalTitle'].trim().slice(0, 140)) ||
      targetRole ||
      existingProfile?.professionalTitle ||
      'Software Developer';

    const resolvedAbout =
      (typeof parsed['aboutMe'] === 'string' && parsed['aboutMe'].trim().slice(0, 4000)) ||
      existingProfile?.aboutMe ||
      '';

    const resolvedEmail =
      (typeof parsed['email'] === 'string' && parsed['email'].trim().slice(0, 140)) ||
      existingProfile?.email ||
      user.email;

    const resolvedPhone =
      (typeof parsed['phone'] === 'string' && parsed['phone'].trim().slice(0, 40)) ||
      existingProfile?.phone ||
      '';

    const resolvedLocation =
      (typeof parsed['location'] === 'string' && parsed['location'].trim().slice(0, 120)) ||
      existingProfile?.location ||
      '';

    const rawSocial = (parsed['socialLinks'] as Record<string, unknown>) || {};
    const mergedSocialLinks = {
      github:
        normalizeSocialUrl(rawSocial['github'], 'github') ||
        existingProfile?.socialLinks.github ||
        (githubHandle ? `https://github.com/${githubHandle}` : ''),
      linkedin:
        normalizeSocialUrl(rawSocial['linkedin'], 'linkedin') ||
        existingProfile?.socialLinks.linkedin ||
        '',
      x: normalizeSocialUrl(rawSocial['x'], 'x') || existingProfile?.socialLinks.x || '',
      website:
        normalizeSocialUrl(rawSocial['website'], 'website') ||
        existingProfile?.socialLinks.website ||
        '',
    };

    const nowTs = Date.now();
    const aiExperience: ExperienceItem[] = Array.isArray(parsed['experience'])
      ? parsed['experience']
          .filter((e: unknown): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
          .slice(0, 15)
          .map((e, idx) => ({
            id: `exp_${nowTs}_${idx}`,
            company: String(e['company'] ?? '').trim().slice(0, 140),
            role: String(e['role'] ?? '').trim().slice(0, 140),
            location: String(e['location'] ?? '').trim().slice(0, 100),
            startDate: String(e['startDate'] ?? '').trim().slice(0, 30),
            endDate: String(e['endDate'] ?? '').trim().slice(0, 30),
            current: Boolean(e['current']),
            description: String(e['description'] ?? '').trim().slice(0, 1500),
          }))
          .filter((e) => e.company || e.role)
      : [];

    const mergedExperience: ExperienceItem[] = [...aiExperience];
    const expKeys = new Set(aiExperience.map((e) => `${e.company.toLowerCase()}::${e.role.toLowerCase()}`));
    for (const oldExp of existingProfile?.experience || []) {
      const key = `${oldExp.company.toLowerCase()}::${oldExp.role.toLowerCase()}`;
      if (!expKeys.has(key)) {
        mergedExperience.push(oldExp);
        expKeys.add(key);
      }
    }

    const aiEducation: EducationItem[] = Array.isArray(parsed['education'])
      ? parsed['education']
          .filter((e: unknown): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
          .slice(0, 15)
          .map((e, idx) => ({
            id: `edu_${nowTs}_${idx}`,
            institution: String(e['institution'] ?? '').trim().slice(0, 140),
            degree: String(e['degree'] ?? '').trim().slice(0, 140),
            field: String(e['field'] ?? '').trim().slice(0, 140),
            startYear: String(e['startYear'] ?? '').trim().slice(0, 20),
            endYear: String(e['endYear'] ?? '').trim().slice(0, 20),
            description: String(e['description'] ?? '').trim().slice(0, 800),
          }))
          .filter((e) => e.institution || e.degree)
      : [];

    const mergedEducation: EducationItem[] = [...aiEducation];
    const eduKeys = new Set(aiEducation.map((e) => `${e.institution.toLowerCase()}::${e.degree.toLowerCase()}`));
    for (const oldEdu of existingProfile?.education || []) {
      const key = `${oldEdu.institution.toLowerCase()}::${oldEdu.degree.toLowerCase()}`;
      if (!eduKeys.has(key)) {
        mergedEducation.push(oldEdu);
        eduKeys.add(key);
      }
    }

    const existingCertByName = new Map(
      (existingProfile?.certifications || []).map((c) => [c.name.trim().toLowerCase(), c]),
    );
    const aiCertifications: CertificationItem[] = Array.isArray(parsed['certifications'])
      ? parsed['certifications']
          .filter((c: unknown): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
          .slice(0, 20)
          .map((c, idx) => {
            const name = String(c['name'] ?? '').trim().slice(0, 160);
            const existing = existingCertByName.get(name.toLowerCase());
            return {
              id: existing?.id || `cert_${nowTs}_${idx}`,
              name,
              issuer: String(c['issuer'] ?? existing?.issuer ?? '').trim().slice(0, 140),
              issueDate: String(c['issueDate'] ?? existing?.issueDate ?? '').trim().slice(0, 40),
              credentialId: String(c['credentialId'] ?? existing?.credentialId ?? '').trim().slice(0, 100),
              credentialUrl: normalizeSocialUrl(c['credentialUrl'], 'website') || existing?.credentialUrl || '',
              certificateFileUrl: existing?.certificateFileUrl || '',
            };
          })
          .filter((c) => c.name)
      : [];

    const mergedCertifications: CertificationItem[] = [...aiCertifications];
    const certNames = new Set(aiCertifications.map((c) => c.name.toLowerCase()));
    for (const oldCert of existingProfile?.certifications || []) {
      if (!certNames.has(oldCert.name.toLowerCase())) {
        mergedCertifications.push(oldCert);
        certNames.add(oldCert.name.toLowerCase());
      }
    }

    const updatedProfile = await repo.profiles.upsert(user.id, {
      fullName: resolvedFullName,
      professionalTitle: resolvedTitle,
      avatarUrl: finalAvatarUrl,
      aboutMe: resolvedAbout,
      email: resolvedEmail,
      phone: resolvedPhone,
      location: resolvedLocation,
      socialLinks: mergedSocialLinks,
      experience: mergedExperience,
      education: mergedEducation,
      certifications: mergedCertifications,
    });

    await repo.users.update(user.id, {
      fullName: resolvedFullName,
      avatarUrl: finalAvatarUrl || user.avatarUrl,
    });

    // Add newly extracted skills (case-insensitive deduplication)
    const existingSkillNames = new Set(existingSkills.map((s) => s.name.trim().toLowerCase()));
    let skillsAdded = 0;
    let skillOrder = existingSkills.length;
    if (Array.isArray(parsed['skills'])) {
      for (const rawSkill of parsed['skills'].slice(0, 30)) {
        if (!rawSkill || typeof rawSkill !== 'object') continue;
        const item = rawSkill as Record<string, unknown>;
        const name = String(item['name'] ?? '').trim().slice(0, 80);
        if (!name || existingSkillNames.has(name.toLowerCase())) continue;
        existingSkillNames.add(name.toLowerCase());
        await repo.skills.create(user.id, {
          name,
          category: String(item['category'] ?? 'Core Stack').trim().slice(0, 60) || 'Core Stack',
          level: normalizeSkillLevel(item['level']),
          order: skillOrder++,
        });
        skillsAdded += 1;
      }
    }

    // Add newly extracted projects (case-insensitive deduplication)
    const existingProjectTitles = new Set(existingProjects.map((p) => p.title.trim().toLowerCase()));
    let projectsAdded = 0;
    let projectOrder = existingProjects.length;
    if (Array.isArray(parsed['projects'])) {
      for (const rawProj of parsed['projects'].slice(0, 12)) {
        if (!rawProj || typeof rawProj !== 'object') continue;
        const item = rawProj as Record<string, unknown>;
        const title = String(item['title'] ?? '').trim().slice(0, 120);
        if (!title || existingProjectTitles.has(title.toLowerCase())) continue;
        existingProjectTitles.add(title.toLowerCase());
        const techs = Array.isArray(item['technologies'])
          ? item['technologies'].map((t) => String(t).trim()).filter(Boolean).slice(0, 12)
          : [];
        await repo.projects.create(user.id, {
          title,
          description: String(item['description'] ?? '').trim().slice(0, 1500),
          technologies: techs,
          imageUrl: '',
          githubUrl: normalizeSocialUrl(item['githubUrl'], 'github'),
          liveUrl: normalizeSocialUrl(item['liveUrl'], 'website'),
          featured: Boolean(item['featured'] ?? projectsAdded < 3),
          source: 'manual',
          order: projectOrder++,
        });
        projectsAdded += 1;
      }
    }

    // Apply recommended template, accent color, SEO & publish status
    const chosenTemplate: TemplateId = ALLOWED_TEMPLATES.includes(preferredTemplateRaw as TemplateId)
      ? (preferredTemplateRaw as TemplateId)
      : ALLOWED_TEMPLATES.includes(parsed['recommendedTemplate'] as TemplateId)
        ? (parsed['recommendedTemplate'] as TemplateId)
        : existingPortfolio?.templateId || 'editorial';

    const rawAccent = typeof parsed['recommendedAccentColor'] === 'string'
      ? parsed['recommendedAccentColor'].trim()
      : '';
    const accentColor = /^#[0-9a-fA-F]{6}$/.test(rawAccent)
      ? rawAccent
      : existingPortfolio?.theme.primaryColor || '#2563EB';

    const rawSeo = (parsed['seo'] as Record<string, unknown>) || {};
    const seoTitle =
      (typeof rawSeo['title'] === 'string' && rawSeo['title'].trim().slice(0, 80)) ||
      `${resolvedFullName} — ${resolvedTitle}`;
    const seoDescription =
      (typeof rawSeo['description'] === 'string' && rawSeo['description'].trim().slice(0, 180)) ||
      `Developer portfolio and engineering projects by ${resolvedFullName}.`;
    const seoKeywords = Array.isArray(rawSeo['keywords'])
      ? rawSeo['keywords'].map((k) => String(k).trim()).filter(Boolean).slice(0, 10)
      : existingPortfolio?.seo.keywords || ['Software Developer', 'Portfolio'];

    const updatedPortfolio = await repo.portfolios.upsert(user.id, {
      templateId: chosenTemplate,
      isPublished: typeof autoPublish === 'boolean' ? autoPublish : existingPortfolio?.isPublished ?? false,
      theme: {
        primaryColor: accentColor,
        // A new portfolio starts with its own template's look instead of inheriting the
        // previous design's background, so saved portfolios stay visibly different.
        backgroundMode: chosenTemplate === 'obsidian' ? 'dark' : 'light',
        fontPairing: existingPortfolio?.theme.fontPairing || 'jakarta-dm',
        layoutDensity: existingPortfolio?.theme.layoutDensity || 'comfortable',
      },
      seo: {
        title: seoTitle,
        description: seoDescription,
        keywords: seoKeywords,
      },
    });

    const [updatedSkills, updatedProjects] = await Promise.all([
      repo.skills.listByUserId(user.id),
      repo.projects.listByUserId(user.id),
    ]);

    // A new generation becomes another saved portfolio; the ones already saved stay as they are.
    let savedSlug = '';
    try {
      const savedCopy = await createSavedFromWorkingSet(user, {
        published: updatedPortfolio.isPublished,
        language: body.language === 'ar' ? 'ar' : 'en',
      });
      if (savedCopy) {
        savedSlug = savedCopy.slug;
        await repo.portfolios.upsert(user.id, { slug: savedCopy.slug });
      }
    } catch (savedErr) {
      console.error('Saving the generated portfolio failed:', savedErr);
    }

    res.json({
      savedSlug,
      profile: updatedProfile,
      skills: updatedSkills,
      projects: updatedProjects,
      portfolio: updatedPortfolio,
      projectsNeedingImages: updatedProjects
        .filter((p) => !p.imageUrl)
        .map((p) => ({ id: p.id, title: p.title })),
      stats: {
        skillsAdded,
        projectsAdded,
        experienceCount: mergedExperience.length,
        educationCount: mergedEducation.length,
        certificationsCount: mergedCertifications.length,
      },
    });
  } catch (err) {
    console.error('Portfolio generation error:', err);
    const message = err instanceof Error ? err.message : 'Portfolio generation failed';
    if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
      res.status(403).json({
        error: 'The generation service is not configured correctly. Please check GEMINI_API_KEY in the server environment.',
      });
      return;
    }
    if (message.includes('RESOURCE_EXHAUSTED')) {
      res.status(429).json({ error: 'The generation service is at capacity. Please try again shortly.' });
      return;
    }
    if (message === 'AI_UNREADABLE_RESPONSE') {
      res.status(502).json({
        error: 'The generated portfolio could not be read. Please press Generate Portfolio again.',
      });
      return;
    }
    if (message === 'AI_TIMEOUT') {
      res.status(503).json({
        error: 'The writing assistant took too long to answer. Nothing you typed was lost - press Generate again.',
        retryable: true,
      });
      return;
    }
    if (geminiErrorStatus(err) === 503 || /UNAVAILABLE|high demand|overloaded/i.test(message)) {
      res.status(503).json({
        error:
          'Gemini is briefly overloaded right now. Your CV was kept - press Generate Portfolio again in a few seconds.',
        retryable: true,
      });
      return;
    }
    res.status(500).json({ error: `Portfolio generation failed: ${message}` });
  }
});

aiRouter.post('/api/ai/portfolio-chat', requireAuth, async (req: AuthenticatedRequest, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error:
        'GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets (or .env) to use the AI Portfolio Copilot.',
      missingKey: true,
    });
    return;
  }

  try {
    const user = req.authUser!;
    await ensureUserWorkspace(user);

    const body = req.body ?? {};
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 4000) : '';
    if (!message) {
      res.status(400).json({ error: 'Please write a message for the portfolio assistant.' });
      return;
    }

    const history: Array<{ role: string; text: string }> = Array.isArray(body.history)
      ? body.history
          .filter(
            (h: unknown): h is { role: string; text: string } =>
              Boolean(h && typeof h === 'object' && typeof (h as Record<string, unknown>)['text'] === 'string'),
          )
          .slice(-10)
      : [];

    const [profile, skills, projects, portfolio] = await Promise.all([
      repo.profiles.findByUserId(user.id),
      repo.skills.listByUserId(user.id),
      repo.projects.listByUserId(user.id),
      repo.portfolios.findByUserId(user.id),
    ]);

    const contextSnapshot = {
      profile: profile
        ? {
            fullName: profile.fullName,
            professionalTitle: profile.professionalTitle,
            aboutMe: profile.aboutMe,
            email: profile.email,
            phone: profile.phone,
            location: profile.location,
            socialLinks: profile.socialLinks,
            experience: profile.experience,
            education: profile.education,
            certifications: profile.certifications || [],
          }
        : null,
      skills: skills.map((s) => ({ name: s.name, category: s.category, level: s.level })),
      projects: projects.map((p) => ({
        title: p.title,
        description: p.description,
        technologies: p.technologies,
        githubUrl: p.githubUrl,
        liveUrl: p.liveUrl,
        featured: p.featured,
      })),
      portfolio: portfolio
        ? {
            slug: portfolio.slug,
            isPublished: portfolio.isPublished,
            templateId: portfolio.templateId,
            theme: portfolio.theme,
            sections: portfolio.sections,
          }
        : null,
    };

    const transcript = history
      .map((h) => `${h.role === 'model' ? 'Assistant' : 'User'}: ${h.text}`)
      .join('\n');

    const response = await generateContentWithRetry(ai, {
      model: 'gemini-3.5-flash',
      contents: [
        'You are the interactive AI Portfolio Copilot inside PortfolioGenie.',
        'The user is chatting with you right alongside their live portfolio preview to edit, improve, organize, or customize their portfolio.',
        'Capabilities:',
        '- Reply naturally in the same language the user used (Arabic if they write in Arabic, English if in English).',
        '- Whenever the user asks to change, rewrite, add, remove, move, publish, or restyle something in their portfolio, populate the `mutations` object so the backend applies the changes immediately to their live database and refreshes the preview.',
        '- If the user mentions a certification (like CCNA, AWS, DEPI, CompTIA) or asks to move a certification out of Skills into Certifications, add it to `mutations.addCertifications` (and remove it from `mutations.removeSkillNames`), AND if that certification does not yet have an uploaded certificate file (`certificateFileUrl` is empty), include its name in `needsCertificateUploadFor` and politely ask the user to upload the certificate PDF or image using the upload button below.',
        '- Projects must show a real screenshot or preview image, never a blank card. Whenever a project in the portfolio has no `imageUrl`, include its exact title in `needsProjectImageFor` and ask the user, in their own language, to upload an image with the button below (for Arabic something like: لو عندك صورة للمشروع ده ارفعها). If they say they have none, reassure them it is fine to continue without it and never block the rest of the work.',
        '- Only include fields inside `mutations` that actually need to change. Leave unrelated fields empty/omitted.',
        '',
        '--- CURRENT PORTFOLIO STATE ---',
        JSON.stringify(contextSnapshot),
        '',
        transcript ? `--- RECENT CHAT ---\n${transcript}\n` : '',
        `User Request: ${message}`,
      ]
        .filter(Boolean)
        .join('\n'),
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: { type: Type.STRING },
            needsCertificateUploadFor: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            needsProjectImageFor: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            mutations: {
              type: Type.OBJECT,
              properties: {
                profilePatch: {
                  type: Type.OBJECT,
                  properties: {
                    fullName: { type: Type.STRING },
                    professionalTitle: { type: Type.STRING },
                    aboutMe: { type: Type.STRING },
                    email: { type: Type.STRING },
                    phone: { type: Type.STRING },
                    location: { type: Type.STRING },
                  },
                },
                addSkills: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      category: { type: Type.STRING },
                      level: { type: Type.STRING },
                    },
                  },
                },
                removeSkillNames: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                addCertifications: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      issuer: { type: Type.STRING },
                      issueDate: { type: Type.STRING },
                      credentialId: { type: Type.STRING },
                      credentialUrl: { type: Type.STRING },
                    },
                  },
                },
                removeCertificationNames: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                addProjects: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      description: { type: Type.STRING },
                      technologies: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      githubUrl: { type: Type.STRING },
                      liveUrl: { type: Type.STRING },
                      featured: { type: Type.BOOLEAN },
                    },
                  },
                },
                removeProjectTitles: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                portfolioPatch: {
                  type: Type.OBJECT,
                  properties: {
                    templateId: { type: Type.STRING },
                    backgroundMode: { type: Type.STRING },
                    primaryColor: { type: Type.STRING },
                    fontPairing: { type: Type.STRING },
                    layoutDensity: { type: Type.STRING },
                    isPublished: { type: Type.BOOLEAN },
                    showCertifications: { type: Type.BOOLEAN },
                    showSkills: { type: Type.BOOLEAN },
                    showProjects: { type: Type.BOOLEAN },
                    showAbout: { type: Type.BOOLEAN },
                    showExperience: { type: Type.BOOLEAN },
                    showEducation: { type: Type.BOOLEAN },
                    showContact: { type: Type.BOOLEAN },
                  },
                },
              },
            },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
    const reply =
      typeof parsed['reply'] === 'string' && parsed['reply'].trim()
        ? parsed['reply'].trim()
        : 'تم تحديث البورتفوليو وفق طلبك.';
    const needsCertificateUploadFor = Array.isArray(parsed['needsCertificateUploadFor'])
      ? parsed['needsCertificateUploadFor'].map((s) => String(s).trim()).filter(Boolean)
      : [];
    const needsProjectImageFor = Array.isArray(parsed['needsProjectImageFor'])
      ? parsed['needsProjectImageFor'].map((s) => String(s).trim()).filter(Boolean)
      : [];

    const mutations = (parsed['mutations'] as Record<string, unknown>) || {};
    const appliedChanges: string[] = [];

    // 1. Profile patch & certifications updates
    const currentProfile = (await repo.profiles.findByUserId(user.id))!;
    const profilePatchRaw = (mutations['profilePatch'] as Record<string, unknown>) || {};
    const nextProfileFields: Record<string, unknown> = {};

    if (typeof profilePatchRaw['fullName'] === 'string' && profilePatchRaw['fullName'].trim()) {
      nextProfileFields['fullName'] = profilePatchRaw['fullName'].trim().slice(0, 100);
      appliedChanges.push('Updated name');
    }
    if (
      typeof profilePatchRaw['professionalTitle'] === 'string' &&
      profilePatchRaw['professionalTitle'].trim()
    ) {
      nextProfileFields['professionalTitle'] = profilePatchRaw['professionalTitle'].trim().slice(0, 140);
      appliedChanges.push('Updated title');
    }
    if (typeof profilePatchRaw['aboutMe'] === 'string' && profilePatchRaw['aboutMe'].trim()) {
      nextProfileFields['aboutMe'] = profilePatchRaw['aboutMe'].trim().slice(0, 4000);
      appliedChanges.push('Updated About section');
    }
    if (typeof profilePatchRaw['location'] === 'string' && profilePatchRaw['location'].trim()) {
      nextProfileFields['location'] = profilePatchRaw['location'].trim().slice(0, 120);
      appliedChanges.push('Updated location');
    }
    if (typeof profilePatchRaw['phone'] === 'string') {
      const cleaned = profilePatchRaw['phone'].trim().slice(0, 40);
      if (cleaned && cleaned !== currentProfile.phone) {
        nextProfileFields['phone'] = cleaned;
        appliedChanges.push('Updated phone');
      }
    }
    if (typeof profilePatchRaw['email'] === 'string' && profilePatchRaw['email'].trim()) {
      nextProfileFields['email'] = profilePatchRaw['email'].trim().slice(0, 140);
      appliedChanges.push('Updated email');
    }

    let nextCertifications = [...(currentProfile.certifications || [])];
    if (Array.isArray(mutations['removeCertificationNames']) && mutations['removeCertificationNames'].length > 0) {
      const toRemove = new Set(
        mutations['removeCertificationNames'].map((n) => String(n).trim().toLowerCase()),
      );
      const before = nextCertifications.length;
      nextCertifications = nextCertifications.filter((c) => !toRemove.has(c.name.trim().toLowerCase()));
      if (nextCertifications.length !== before) {
        nextProfileFields['certifications'] = nextCertifications;
        appliedChanges.push('Removed certification');
      }
    }

    if (Array.isArray(mutations['addCertifications']) && mutations['addCertifications'].length > 0) {
      const existingNames = new Set(nextCertifications.map((c) => c.name.trim().toLowerCase()));
      let addedCount = 0;
      for (const rawCert of mutations['addCertifications']) {
        if (!rawCert || typeof rawCert !== 'object') continue;
        const item = rawCert as Record<string, unknown>;
        const name = String(item['name'] ?? '').trim().slice(0, 160);
        if (!name || existingNames.has(name.toLowerCase())) continue;
        existingNames.add(name.toLowerCase());
        nextCertifications.push({
          id: `cert_${Date.now()}_${addedCount}`,
          name,
          issuer: String(item['issuer'] ?? '').trim().slice(0, 140),
          issueDate: String(item['issueDate'] ?? '').trim().slice(0, 40),
          credentialId: String(item['credentialId'] ?? '').trim().slice(0, 100),
          credentialUrl: normalizeSocialUrl(item['credentialUrl'], 'website'),
          certificateFileUrl: '',
        });
        addedCount += 1;
      }
      if (addedCount > 0) {
        nextProfileFields['certifications'] = nextCertifications;
        appliedChanges.push(`Added ${addedCount} certification${addedCount > 1 ? 's' : ''}`);
      }
    }

    if (Object.keys(nextProfileFields).length > 0) {
      await repo.profiles.upsert(user.id, nextProfileFields);
    }

    // 2. Skills mutations
    if (Array.isArray(mutations['removeSkillNames']) && mutations['removeSkillNames'].length > 0) {
      const toRemove = new Set(mutations['removeSkillNames'].map((s) => String(s).trim().toLowerCase()));
      for (const sk of skills) {
        if (toRemove.has(sk.name.trim().toLowerCase())) {
          await repo.skills.remove(sk.id, user.id);
          appliedChanges.push(`Removed skill ${sk.name}`);
        }
      }
    }

    if (Array.isArray(mutations['addSkills']) && mutations['addSkills'].length > 0) {
      const latestSkills = await repo.skills.listByUserId(user.id);
      const existingSet = new Set(latestSkills.map((s) => s.name.trim().toLowerCase()));
      let order = latestSkills.length;
      let added = 0;
      for (const rawSkill of mutations['addSkills']) {
        if (!rawSkill || typeof rawSkill !== 'object') continue;
        const item = rawSkill as Record<string, unknown>;
        const name = String(item['name'] ?? '').trim().slice(0, 80);
        if (!name || existingSet.has(name.toLowerCase())) continue;
        existingSet.add(name.toLowerCase());
        await repo.skills.create(user.id, {
          name,
          category: String(item['category'] ?? 'Core Stack').trim().slice(0, 60) || 'Core Stack',
          level: normalizeSkillLevel(item['level']),
          order: order++,
        });
        added += 1;
      }
      if (added > 0) appliedChanges.push(`Added ${added} skill${added > 1 ? 's' : ''}`);
    }

    // 3. Projects mutations
    if (Array.isArray(mutations['removeProjectTitles']) && mutations['removeProjectTitles'].length > 0) {
      const toRemove = new Set(mutations['removeProjectTitles'].map((t) => String(t).trim().toLowerCase()));
      for (const pr of projects) {
        if (toRemove.has(pr.title.trim().toLowerCase())) {
          await repo.projects.remove(pr.id, user.id);
          appliedChanges.push(`Removed project ${pr.title}`);
        }
      }
    }

    if (Array.isArray(mutations['addProjects']) && mutations['addProjects'].length > 0) {
      const latestProjects = await repo.projects.listByUserId(user.id);
      const existingTitles = new Set(latestProjects.map((p) => p.title.trim().toLowerCase()));
      let order = latestProjects.length;
      let added = 0;
      for (const rawProj of mutations['addProjects']) {
        if (!rawProj || typeof rawProj !== 'object') continue;
        const item = rawProj as Record<string, unknown>;
        const title = String(item['title'] ?? '').trim().slice(0, 120);
        if (!title || existingTitles.has(title.toLowerCase())) continue;
        existingTitles.add(title.toLowerCase());
        const techs = Array.isArray(item['technologies'])
          ? item['technologies'].map((t) => String(t).trim()).filter(Boolean).slice(0, 12)
          : [];
        await repo.projects.create(user.id, {
          title,
          description: String(item['description'] ?? '').trim().slice(0, 1500),
          technologies: techs,
          imageUrl: '',
          githubUrl: normalizeSocialUrl(item['githubUrl'], 'github'),
          liveUrl: normalizeSocialUrl(item['liveUrl'], 'website'),
          featured: Boolean(item['featured'] ?? true),
          source: 'manual',
          order: order++,
        });
        added += 1;
      }
      if (added > 0) appliedChanges.push(`Added ${added} project${added > 1 ? 's' : ''}`);
    }

    // 4. Portfolio design / visibility mutations
    const currentPortfolio = (await repo.portfolios.findByUserId(user.id))!;
    const pfPatch = (mutations['portfolioPatch'] as Record<string, unknown>) || {};
    const nextPortfolioFields: Record<string, unknown> = {};
    const nextTheme = { ...currentPortfolio.theme };
    const nextSections = { ...currentPortfolio.sections };
    let themeChanged = false;
    let sectionsChanged = false;

    if (
      typeof pfPatch['templateId'] === 'string' &&
      ALLOWED_TEMPLATES.includes(pfPatch['templateId'] as TemplateId)
    ) {
      nextPortfolioFields['templateId'] = pfPatch['templateId'] as TemplateId;
      appliedChanges.push(`Switched template to ${pfPatch['templateId']}`);
    }
    if (pfPatch['backgroundMode'] === 'light' || pfPatch['backgroundMode'] === 'dark') {
      nextTheme.backgroundMode = pfPatch['backgroundMode'];
      themeChanged = true;
      appliedChanges.push(`Switched surface to ${pfPatch['backgroundMode']} mode`);
    }
    if (typeof pfPatch['primaryColor'] === 'string' && /^#[0-9a-fA-F]{6}$/.test(pfPatch['primaryColor'])) {
      nextTheme.primaryColor = pfPatch['primaryColor'];
      themeChanged = true;
      appliedChanges.push(`Updated accent color to ${pfPatch['primaryColor']}`);
    }
    if (
      typeof pfPatch['fontPairing'] === 'string' &&
      ALLOWED_FONTS.includes(pfPatch['fontPairing'] as FontPairingId)
    ) {
      nextTheme.fontPairing = pfPatch['fontPairing'] as FontPairingId;
      themeChanged = true;
      appliedChanges.push('Updated typography');
    }
    if (pfPatch['layoutDensity'] === 'compact' || pfPatch['layoutDensity'] === 'comfortable') {
      nextTheme.layoutDensity = pfPatch['layoutDensity'];
      themeChanged = true;
      appliedChanges.push(`Set spacing to ${pfPatch['layoutDensity']}`);
    }
    if (typeof pfPatch['isPublished'] === 'boolean') {
      nextPortfolioFields['isPublished'] = pfPatch['isPublished'];
      appliedChanges.push(pfPatch['isPublished'] ? 'Published portfolio' : 'Set portfolio to draft');
    }

    const sectionMap: Array<[string, keyof typeof nextSections]> = [
      ['showAbout', 'about'],
      ['showSkills', 'skills'],
      ['showProjects', 'projects'],
      ['showExperience', 'experience'],
      ['showEducation', 'education'],
      ['showCertifications', 'certifications'],
      ['showContact', 'contact'],
    ];
    for (const [patchKey, sectionKey] of sectionMap) {
      if (typeof pfPatch[patchKey] === 'boolean') {
        nextSections[sectionKey] = pfPatch[patchKey] as boolean;
        sectionsChanged = true;
      }
    }

    if (themeChanged) nextPortfolioFields['theme'] = nextTheme;
    if (sectionsChanged) nextPortfolioFields['sections'] = nextSections;

    if (Object.keys(nextPortfolioFields).length > 0) {
      await repo.portfolios.upsert(user.id, nextPortfolioFields);
    }

    const [updatedProfile, updatedSkills, updatedProjects, updatedPortfolio] = await Promise.all([
      repo.profiles.findByUserId(user.id),
      repo.skills.listByUserId(user.id),
      repo.projects.listByUserId(user.id),
      repo.portfolios.findByUserId(user.id),
    ]);

    res.json({
      reply,
      appliedChanges,
      needsCertificateUploadFor,
      needsProjectImageFor,
      profile: updatedProfile,
      skills: updatedSkills,
      projects: updatedProjects,
      portfolio: updatedPortfolio,
    });
  } catch (err) {
    console.error('Portfolio chat error:', err);
    const message = err instanceof Error ? err.message : 'Chat failed';
    if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
      res.status(403).json({
        error: 'The generation service is not configured correctly. Please check GEMINI_API_KEY in the server environment.',
      });
      return;
    }
    if (message.includes('RESOURCE_EXHAUSTED')) {
      res.status(429).json({ error: 'The generation service is at capacity. Please try again shortly.' });
      return;
    }
    res.status(500).json({ error: `Portfolio chat failed: ${message}` });
  }
});




