
import crypto from 'node:crypto';
import { getLocalStore, isMongoConnected, persistLocalStore } from './database.ts';
import { UserModel } from '../models/User.ts';
import { ProfileModel } from '../models/Profile.ts';
import { SkillModel } from '../models/Skill.ts';
import { ProjectModel } from '../models/Project.ts';
import { PortfolioModel } from '../models/Portfolio.ts';
import type {
  AuthProviderName,
  PortfolioRecord,
  ProfileRecord,
  ProjectRecord,
  SkillRecord,
  UserRecord,
} from '../types.ts';

function genId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(10).toString('hex')}`;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function toUserRecord(doc: Record<string, unknown>): UserRecord {
  return {
    id: String(doc['_id'] ?? doc['id']),
    email: String(doc['email'] ?? ''),
    passwordHash: typeof doc['passwordHash'] === 'string' ? doc['passwordHash'] : undefined,
    fullName: String(doc['fullName'] ?? ''),
    avatarUrl: String(doc['avatarUrl'] ?? ''),
    emailVerified: Boolean(doc['emailVerified']),
    googleId: typeof doc['googleId'] === 'string' ? doc['googleId'] : undefined,
    githubId: typeof doc['githubId'] === 'string' ? doc['githubId'] : undefined,
    githubUsername: typeof doc['githubUsername'] === 'string' ? doc['githubUsername'] : undefined,
    githubIntegrationToken:
      typeof doc['githubIntegrationToken'] === 'string' ? doc['githubIntegrationToken'] : undefined,
    githubIntegrationUsername:
      typeof doc['githubIntegrationUsername'] === 'string' ? doc['githubIntegrationUsername'] : undefined,
    authProviders: Array.isArray(doc['authProviders'])
      ? (doc['authProviders'] as AuthProviderName[])
      : ['email'],
    createdAt: doc['createdAt'] ? new Date(doc['createdAt'] as string).toISOString() : new Date().toISOString(),
    updatedAt: doc['updatedAt'] ? new Date(doc['updatedAt'] as string).toISOString() : new Date().toISOString(),
  };
}

function toProfileRecord(doc: Record<string, unknown>): ProfileRecord {
  const social = (doc['socialLinks'] as Record<string, string>) || {};
  return {
    id: String(doc['_id'] ?? doc['id']),
    userId: String(doc['userId']),
    fullName: String(doc['fullName'] ?? ''),
    professionalTitle: String(doc['professionalTitle'] ?? ''),
    professionalTitleAr: String(doc['professionalTitleAr'] ?? ''),
    avatarUrl: String(doc['avatarUrl'] ?? ''),
    aboutMe: String(doc['aboutMe'] ?? ''),
    aboutMeAr: String(doc['aboutMeAr'] ?? ''),
    email: String(doc['email'] ?? ''),
    phone: String(doc['phone'] ?? ''),
    location: String(doc['location'] ?? ''),
    locationAr: String(doc['locationAr'] ?? ''),
    socialLinks: {
      github: String(social['github'] ?? ''),
      linkedin: String(social['linkedin'] ?? ''),
      x: String(social['x'] ?? ''),
      website: String(social['website'] ?? ''),
    },
    education: Array.isArray(doc['education']) ? doc['education'] : [],
    experience: Array.isArray(doc['experience']) ? doc['experience'] : [],
    certifications: Array.isArray(doc['certifications']) ? doc['certifications'] : [],
    updatedAt: doc['updatedAt'] ? new Date(doc['updatedAt'] as string).toISOString() : new Date().toISOString(),
  };
}

function toSkillRecord(doc: Record<string, unknown>): SkillRecord {
  return {
    id: String(doc['_id'] ?? doc['id']),
    userId: String(doc['userId']),
    name: String(doc['name'] ?? ''),
    category: String(doc['category'] ?? 'General'),
    level: (doc['level'] as SkillRecord['level']) || 'Intermediate',
    order: Number(doc['order'] ?? 0),
    createdAt: doc['createdAt'] ? new Date(doc['createdAt'] as string).toISOString() : new Date().toISOString(),
  };
}

function toProjectRecord(doc: Record<string, unknown>): ProjectRecord {
  return {
    id: String(doc['_id'] ?? doc['id']),
    userId: String(doc['userId']),
    title: String(doc['title'] ?? ''),
    titleAr: String(doc['titleAr'] ?? ''),
    description: String(doc['description'] ?? ''),
    descriptionAr: String(doc['descriptionAr'] ?? ''),
    technologies: Array.isArray(doc['technologies']) ? doc['technologies'].map(String) : [],
    imageUrl: String(doc['imageUrl'] ?? ''),
    githubUrl: String(doc['githubUrl'] ?? ''),
    liveUrl: String(doc['liveUrl'] ?? ''),
    featured: Boolean(doc['featured']),
    source: doc['source'] === 'github' ? 'github' : 'manual',
    githubRepoId: typeof doc['githubRepoId'] === 'number' ? doc['githubRepoId'] : undefined,
    stars: typeof doc['stars'] === 'number' ? doc['stars'] : 0,
    language: typeof doc['language'] === 'string' ? doc['language'] : '',
    order: Number(doc['order'] ?? 0),
    createdAt: doc['createdAt'] ? new Date(doc['createdAt'] as string).toISOString() : new Date().toISOString(),
  };
}

function toPortfolioRecord(doc: Record<string, unknown>): PortfolioRecord {
  const theme = (doc['theme'] as PortfolioRecord['theme']) || {
    primaryColor: '#2563EB',
    backgroundMode: 'light',
    fontPairing: 'jakarta-dm',
    layoutDensity: 'comfortable',
    animationStyle: 'subtle',
  };
  const sections = (doc['sections'] as PortfolioRecord['sections']) || {
    hero: true,
    about: true,
    skills: true,
    projects: true,
    experience: true,
    education: true,
    certifications: true,
    contact: true,
  };
  const seo = (doc['seo'] as PortfolioRecord['seo']) || {
    title: '',
    description: '',
    keywords: [],
  };
  return {
    id: String(doc['_id'] ?? doc['id']),
    userId: String(doc['userId']),
    slug: String(doc['slug'] ?? ''),
    isPublished: Boolean(doc['isPublished']),
    templateId: (doc['templateId'] as PortfolioRecord['templateId']) || 'editorial',
    theme: {
      primaryColor: theme.primaryColor || '#2563EB',
      backgroundMode: theme.backgroundMode === 'dark' ? 'dark' : 'light',
      fontPairing: theme.fontPairing || 'jakarta-dm',
      layoutDensity: theme.layoutDensity === 'compact' ? 'compact' : 'comfortable',
      animationStyle:
        theme.animationStyle === 'fade' || theme.animationStyle === 'slide' || theme.animationStyle === 'none'
          ? theme.animationStyle
          : 'subtle',
    },
    sections: {
      hero: sections.hero ?? true,
      about: sections.about ?? true,
      skills: sections.skills ?? true,
      projects: sections.projects ?? true,
      experience: sections.experience ?? true,
      education: sections.education ?? true,
      certifications: sections.certifications ?? true,
      contact: sections.contact ?? true,
    },
    translationCache: (doc['translationCache'] as Record<string, unknown>) || {},
    seo: {
      title: String(seo.title ?? ''),
      description: String(seo.description ?? ''),
      keywords: Array.isArray(seo.keywords) ? seo.keywords.map(String) : [],
    },
    views: Number(doc['views'] ?? 0),
    updatedAt: doc['updatedAt'] ? new Date(doc['updatedAt'] as string).toISOString() : new Date().toISOString(),
  };
}

export async function generateUniqueSlug(baseName: string, excludeUserId?: string): Promise<string> {
  const base = slugify(baseName) || 'developer';
  let candidate = base;
  let counter = 1;
  while (true) {
    const existing = await repo.portfolios.findBySlug(candidate);
    if (!existing || (excludeUserId && existing.userId === excludeUserId)) {
      return candidate;
    }
    counter += 1;
    candidate = `${base}-${counter}`;
  }
}

export async function ensureUserWorkspace(user: UserRecord): Promise<void> {
  const existingProfile = await repo.profiles.findByUserId(user.id);
  if (!existingProfile) {
    await repo.profiles.upsert(user.id, {
      fullName: user.fullName,
      professionalTitle: 'Full-Stack Software Developer',
      avatarUrl: user.avatarUrl,
      aboutMe: '',
      email: user.email,
      phone: '',
      location: '',
      socialLinks: {
        github: user.githubUsername ? `https://github.com/${user.githubUsername}` : '',
        linkedin: '',
        x: '',
        website: '',
      },
      education: [],
      experience: [],
      certifications: [],
    });
  }

  const existingPortfolio = await repo.portfolios.findByUserId(user.id);
  if (!existingPortfolio) {
    const slug = await generateUniqueSlug(user.githubUsername || user.fullName || user.email.split('@')[0] || 'dev', user.id);
    await repo.portfolios.upsert(user.id, {
      slug,
      isPublished: false,
      templateId: 'editorial',
      theme: {
        primaryColor: '#2563EB',
        backgroundMode: 'light',
        fontPairing: 'jakarta-dm',
        layoutDensity: 'comfortable',
        animationStyle: 'subtle',
      },
      sections: {
        hero: true,
        about: true,
        skills: true,
        projects: true,
        experience: true,
        education: true,
        certifications: true,
        contact: true,
      },
      seo: {
        title: `${user.fullName} — Developer Portfolio`,
        description: `Software engineering portfolio and selected projects by ${user.fullName}.`,
        keywords: ['Software Developer', 'Portfolio'],
      },
      views: 0,
    });
  }
}

export const repo = {
  users: {
    async findById(id: string): Promise<UserRecord | null> {
      if (isMongoConnected()) {
        const doc = await UserModel.findById(id).lean();
        return doc ? toUserRecord(doc as unknown as Record<string, unknown>) : null;
      }
      return getLocalStore().users.find((u) => u.id === id) ?? null;
    },
    async findByEmail(email: string): Promise<UserRecord | null> {
      const normalized = email.toLowerCase().trim();
      if (isMongoConnected()) {
        const doc = await UserModel.findOne({ email: normalized }).lean();
        return doc ? toUserRecord(doc as unknown as Record<string, unknown>) : null;
      }
      return getLocalStore().users.find((u) => u.email.toLowerCase() === normalized) ?? null;
    },
    async findByGoogleId(googleId: string): Promise<UserRecord | null> {
      if (isMongoConnected()) {
        const doc = await UserModel.findOne({ googleId }).lean();
        return doc ? toUserRecord(doc as unknown as Record<string, unknown>) : null;
      }
      return getLocalStore().users.find((u) => u.googleId === googleId) ?? null;
    },
    async findByGithubId(githubId: string): Promise<UserRecord | null> {
      if (isMongoConnected()) {
        const doc = await UserModel.findOne({ githubId }).lean();
        return doc ? toUserRecord(doc as unknown as Record<string, unknown>) : null;
      }
      return getLocalStore().users.find((u) => u.githubId === githubId) ?? null;
    },
    async purge(id: string): Promise<void> {
      if (isMongoConnected()) {
        await Promise.all([
          ProfileModel.deleteMany({ userId: id }),
          SkillModel.deleteMany({ userId: id }),
          ProjectModel.deleteMany({ userId: id }),
          PortfolioModel.deleteMany({ userId: id }),
        ]);
        await UserModel.deleteOne({ _id: id });
        return;
      }
      const store = getLocalStore();
      const index = store.users.findIndex((u) => u.id === id);
      if (index >= 0) store.users.splice(index, 1);
      persistLocalStore();
    },
    async create(input: Omit<UserRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<UserRecord> {
      if (isMongoConnected()) {
        const doc = await UserModel.create(input);
        return toUserRecord(doc.toObject() as unknown as Record<string, unknown>);
      }
      const now = new Date().toISOString();
      const record: UserRecord = {
        ...input,
        email: input.email.toLowerCase().trim(),
        id: genId('usr'),
        createdAt: now,
        updatedAt: now,
      };
      getLocalStore().users.push(record);
      persistLocalStore();
      return record;
    },
    async update(id: string, patch: Partial<UserRecord>): Promise<UserRecord | null> {
      if (isMongoConnected()) {
        const doc = await UserModel.findByIdAndUpdate(id, { $set: patch }, { new: true }).lean();
        return doc ? toUserRecord(doc as unknown as Record<string, unknown>) : null;
      }
      const store = getLocalStore();
      const idx = store.users.findIndex((u) => u.id === id);
      if (idx === -1) return null;
      store.users[idx] = {
        ...store.users[idx],
        ...patch,
        id: store.users[idx].id,
        updatedAt: new Date().toISOString(),
      };
      persistLocalStore();
      return store.users[idx];
    },
  },

  profiles: {
    async findByUserId(userId: string): Promise<ProfileRecord | null> {
      if (isMongoConnected()) {
        const doc = await ProfileModel.findOne({ userId }).lean();
        return doc ? toProfileRecord(doc as unknown as Record<string, unknown>) : null;
      }
      return getLocalStore().profiles.find((p) => p.userId === userId) ?? null;
    },
    async upsert(userId: string, data: Partial<Omit<ProfileRecord, 'id' | 'userId' | 'updatedAt'>>): Promise<ProfileRecord> {
      if (isMongoConnected()) {
        const doc = await ProfileModel.findOneAndUpdate(
          { userId },
          { $set: { ...data, userId } },
          { new: true, upsert: true },
        ).lean();
        return toProfileRecord(doc as unknown as Record<string, unknown>);
      }
      const store = getLocalStore();
      const idx = store.profiles.findIndex((p) => p.userId === userId);
      const now = new Date().toISOString();
      if (idx === -1) {
        const record: ProfileRecord = {
          id: genId('prof'),
          userId,
          fullName: data.fullName ?? '',
          professionalTitle: data.professionalTitle ?? '',
          avatarUrl: data.avatarUrl ?? '',
          aboutMe: data.aboutMe ?? '',
          email: data.email ?? '',
          phone: data.phone ?? '',
          location: data.location ?? '',
          socialLinks: data.socialLinks ?? { github: '', linkedin: '', x: '', website: '' },
          education: data.education ?? [],
          experience: data.experience ?? [],
          certifications: data.certifications ?? [],
          updatedAt: now,
        };
        store.profiles.push(record);
        persistLocalStore();
        return record;
      }
      store.profiles[idx] = {
        ...store.profiles[idx],
        ...data,
        certifications: data.certifications ?? store.profiles[idx].certifications ?? [],
        socialLinks: data.socialLinks
          ? { ...store.profiles[idx].socialLinks, ...data.socialLinks }
          : store.profiles[idx].socialLinks,
        updatedAt: now,
      };
      persistLocalStore();
      return store.profiles[idx];
    },
  },

  skills: {
    async listByUserId(userId: string): Promise<SkillRecord[]> {
      if (isMongoConnected()) {
        const docs = await SkillModel.find({ userId }).sort({ order: 1, createdAt: 1 }).lean();
        return docs.map((d) => toSkillRecord(d as unknown as Record<string, unknown>));
      }
      return getLocalStore()
        .skills.filter((s) => s.userId === userId)
        .sort((a, b) => a.order - b.order);
    },
    async create(userId: string, data: Omit<SkillRecord, 'id' | 'userId' | 'createdAt'>): Promise<SkillRecord> {
      if (isMongoConnected()) {
        const doc = await SkillModel.create({ ...data, userId });
        return toSkillRecord(doc.toObject() as unknown as Record<string, unknown>);
      }
      const record: SkillRecord = {
        ...data,
        id: genId('sk'),
        userId,
        createdAt: new Date().toISOString(),
      };
      getLocalStore().skills.push(record);
      persistLocalStore();
      return record;
    },
    async update(id: string, userId: string, patch: Partial<SkillRecord>): Promise<SkillRecord | null> {
      if (isMongoConnected()) {
        const doc = await SkillModel.findOneAndUpdate(
          { _id: id, userId },
          { $set: patch },
          { new: true },
        ).lean();
        return doc ? toSkillRecord(doc as unknown as Record<string, unknown>) : null;
      }
      const store = getLocalStore();
      const idx = store.skills.findIndex((s) => s.id === id && s.userId === userId);
      if (idx === -1) return null;
      store.skills[idx] = { ...store.skills[idx], ...patch, id, userId };
      persistLocalStore();
      return store.skills[idx];
    },
    async remove(id: string, userId: string): Promise<boolean> {
      if (isMongoConnected()) {
        const res = await SkillModel.deleteOne({ _id: id, userId });
        return res.deletedCount > 0;
      }
      const store = getLocalStore();
      const before = store.skills.length;
      store.skills = store.skills.filter((s) => !(s.id === id && s.userId === userId));
      if (store.skills.length !== before) {
        persistLocalStore();
        return true;
      }
      return false;
    },
  },

  projects: {
    async listByUserId(userId: string): Promise<ProjectRecord[]> {
      if (isMongoConnected()) {
        const docs = await ProjectModel.find({ userId }).sort({ featured: -1, order: 1, createdAt: -1 }).lean();
        return docs.map((d) => toProjectRecord(d as unknown as Record<string, unknown>));
      }
      return getLocalStore()
        .projects.filter((p) => p.userId === userId)
        .sort((a, b) => Number(b.featured) - Number(a.featured) || a.order - b.order);
    },
    async findByGithubRepoId(userId: string, githubRepoId: number): Promise<ProjectRecord | null> {
      if (isMongoConnected()) {
        const doc = await ProjectModel.findOne({ userId, githubRepoId }).lean();
        return doc ? toProjectRecord(doc as unknown as Record<string, unknown>) : null;
      }
      return getLocalStore().projects.find((p) => p.userId === userId && p.githubRepoId === githubRepoId) ?? null;
    },
    async create(userId: string, data: Omit<ProjectRecord, 'id' | 'userId' | 'createdAt'>): Promise<ProjectRecord> {
      if (isMongoConnected()) {
        const doc = await ProjectModel.create({ ...data, userId });
        return toProjectRecord(doc.toObject() as unknown as Record<string, unknown>);
      }
      const record: ProjectRecord = {
        ...data,
        id: genId('prj'),
        userId,
        createdAt: new Date().toISOString(),
      };
      getLocalStore().projects.push(record);
      persistLocalStore();
      return record;
    },
    async update(id: string, userId: string, patch: Partial<ProjectRecord>): Promise<ProjectRecord | null> {
      if (isMongoConnected()) {
        const doc = await ProjectModel.findOneAndUpdate(
          { _id: id, userId },
          { $set: patch },
          { new: true },
        ).lean();
        return doc ? toProjectRecord(doc as unknown as Record<string, unknown>) : null;
      }
      const store = getLocalStore();
      const idx = store.projects.findIndex((p) => p.id === id && p.userId === userId);
      if (idx === -1) return null;
      store.projects[idx] = { ...store.projects[idx], ...patch, id, userId };
      persistLocalStore();
      return store.projects[idx];
    },
    async remove(id: string, userId: string): Promise<boolean> {
      if (isMongoConnected()) {
        const res = await ProjectModel.deleteOne({ _id: id, userId });
        return res.deletedCount > 0;
      }
      const store = getLocalStore();
      const before = store.projects.length;
      store.projects = store.projects.filter((p) => !(p.id === id && p.userId === userId));
      if (store.projects.length !== before) {
        persistLocalStore();
        return true;
      }
      return false;
    },
  },

  portfolios: {
    async findByUserId(userId: string): Promise<PortfolioRecord | null> {
      if (isMongoConnected()) {
        const doc = await PortfolioModel.findOne({ userId }).lean();
        return doc ? toPortfolioRecord(doc as unknown as Record<string, unknown>) : null;
      }
      return getLocalStore().portfolios.find((p) => p.userId === userId) ?? null;
    },
    async findBySlug(slug: string): Promise<PortfolioRecord | null> {
      const normalized = slug.toLowerCase().trim();
      if (isMongoConnected()) {
        const doc = await PortfolioModel.findOne({ slug: normalized }).lean();
        return doc ? toPortfolioRecord(doc as unknown as Record<string, unknown>) : null;
      }
      return getLocalStore().portfolios.find((p) => p.slug.toLowerCase() === normalized) ?? null;
    },
    async upsert(userId: string, data: Partial<Omit<PortfolioRecord, 'id' | 'userId' | 'updatedAt'>>): Promise<PortfolioRecord> {
      if (isMongoConnected()) {
        const doc = await PortfolioModel.findOneAndUpdate(
          { userId },
          { $set: { ...data, userId } },
          { new: true, upsert: true },
        ).lean();
        return toPortfolioRecord(doc as unknown as Record<string, unknown>);
      }
      const store = getLocalStore();
      const idx = store.portfolios.findIndex((p) => p.userId === userId);
      const now = new Date().toISOString();
      if (idx === -1) {
        const record: PortfolioRecord = {
          id: genId('pf'),
          userId,
          slug: data.slug || `dev-${userId.slice(-6)}`,
          isPublished: Boolean(data.isPublished),
          templateId: data.templateId || 'editorial',
          theme: data.theme || {
            primaryColor: '#2563EB',
            backgroundMode: 'light',
            fontPairing: 'jakarta-dm',
            layoutDensity: 'comfortable',
            animationStyle: 'subtle',
          },
          sections: data.sections || {
            hero: true,
            about: true,
            skills: true,
            projects: true,
            experience: true,
            education: true,
            certifications: true,
            contact: true,
          },
          seo: data.seo || { title: '', description: '', keywords: [] },
          views: data.views ?? 0,
          updatedAt: now,
        };
        store.portfolios.push(record);
        persistLocalStore();
        return record;
      }
      store.portfolios[idx] = {
        ...store.portfolios[idx],
        ...data,
        theme: data.theme ? { ...store.portfolios[idx].theme, ...data.theme } : store.portfolios[idx].theme,
        sections: data.sections
          ? { ...store.portfolios[idx].sections, ...data.sections }
          : store.portfolios[idx].sections,
        seo: data.seo ? { ...store.portfolios[idx].seo, ...data.seo } : store.portfolios[idx].seo,
        updatedAt: now,
      };
      persistLocalStore();
      return store.portfolios[idx];
    },
    async incrementViews(slug: string): Promise<void> {
      const normalized = slug.toLowerCase().trim();
      if (isMongoConnected()) {
        await PortfolioModel.updateOne({ slug: normalized }, { $inc: { views: 1 } });
        return;
      }
      const store = getLocalStore();
      const idx = store.portfolios.findIndex((p) => p.slug.toLowerCase() === normalized);
      if (idx !== -1) {
        store.portfolios[idx].views += 1;
        persistLocalStore();
      }
    },
  },
};


