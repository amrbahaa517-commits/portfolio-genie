// server.ts
import "dotenv/config";
import fs2 from "node:fs";
import path3 from "node:path";
import express from "express";
import cookieParser from "cookie-parser";

// server/db/database.ts
import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";
var DATA_DIR = path.resolve(".data");
var DATA_FILE = path.join(DATA_DIR, "portfoliogenie.json");
var mongoConnected = false;
var localStore = {
  users: [],
  profiles: [],
  skills: [],
  projects: [],
  portfolios: []
};
function createEmptyStore() {
  return {
    users: [],
    profiles: [],
    skills: [],
    projects: [],
    portfolios: []
  };
}
function loadLocalStore() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, "utf8");
      const parsed = JSON.parse(raw);
      localStore = {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        profiles: Array.isArray(parsed.profiles) ? parsed.profiles : [],
        skills: Array.isArray(parsed.skills) ? parsed.skills : [],
        projects: Array.isArray(parsed.projects) ? parsed.projects : [],
        portfolios: Array.isArray(parsed.portfolios) ? parsed.portfolios : []
      };
    } else {
      localStore = createEmptyStore();
      persistLocalStore();
    }
  } catch (err) {
    console.error("Failed to load local fallback store, starting fresh:", err);
    localStore = createEmptyStore();
  }
}
function persistLocalStore() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(localStore, null, 2), "utf8");
    fs.renameSync(tmpFile, DATA_FILE);
  } catch (err) {
    console.error("Failed to persist local store:", err);
  }
}
function getLocalStore() {
  return localStore;
}
function isMongoConnected() {
  return mongoConnected && mongoose.connection.readyState === 1;
}
function isDatabaseConfigured() {
  return Boolean(process.env["MONGODB_URI"]?.trim());
}
function localFallbackAllowed() {
  if (process.env["VERCEL"]) return false;
  if (process.env["NODE_ENV"] === "production" && isDatabaseConfigured()) return false;
  return true;
}
var lastConnectError = "";
var connectInFlight = null;
function getDatabaseMode() {
  if (isMongoConnected()) return "mongodb";
  if (isDatabaseConfigured()) return "unavailable";
  return "local";
}
function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
var CONNECT_ATTEMPTS = 2;
var CONNECT_TIMEOUT_MS = 1e4;
async function tryConnect() {
  const uri = process.env["MONGODB_URI"]?.trim();
  if (!uri) return false;
  for (let attempt = 1; attempt <= CONNECT_ATTEMPTS; attempt += 1) {
    try {
      const state = mongoose.connection.readyState;
      if (state === 1) {
        mongoConnected = true;
        return true;
      }
      if (state === 2) {
        await mongoose.connection.asPromise();
        mongoConnected = mongoose.connection.readyState === 1;
        if (mongoConnected) return true;
      } else {
        await mongoose.connect(uri, {
          serverSelectionTimeoutMS: CONNECT_TIMEOUT_MS,
          connectTimeoutMS: CONNECT_TIMEOUT_MS,
          socketTimeoutMS: 45e3,
          maxPoolSize: 10
        });
        mongoConnected = mongoose.connection.readyState === 1;
        if (mongoConnected) {
          lastConnectError = "";
          console.log("Connected to MongoDB via Mongoose");
          return true;
        }
      }
    } catch (err) {
      mongoConnected = false;
      lastConnectError = err instanceof Error ? err.message : String(err);
      console.warn(
        `MongoDB connection attempt ${attempt}/${CONNECT_ATTEMPTS} failed: ${lastConnectError}`
      );
      if (attempt < CONNECT_ATTEMPTS) await wait(400 * attempt);
    }
  }
  return false;
}
async function ensureDatabase() {
  if (isMongoConnected()) return true;
  if (!isDatabaseConfigured()) return false;
  if (!connectInFlight) {
    connectInFlight = tryConnect().finally(() => {
      connectInFlight = null;
    });
  }
  return connectInFlight;
}
async function connectDatabase() {
  if (!isDatabaseConfigured()) {
    console.log("MONGODB_URI not configured; using persistent JSON datastore (.data/portfoliogenie.json)");
    mongoConnected = false;
    loadLocalStore();
    return { mode: "local" };
  }
  const connected = await ensureDatabase();
  if (connected) return { mode: "mongodb" };
  if (localFallbackAllowed()) {
    console.warn("MongoDB unavailable; using the local JSON datastore.");
    mongoConnected = false;
    loadLocalStore();
    return { mode: "local" };
  }
  console.error(
    `MongoDB is configured but unreachable: ${lastConnectError || "connection failed"}. Data requests will answer 503 until it reconnects.`
  );
  return { mode: "unavailable" };
}

// server/routes/authRoutes.ts
import { Router } from "express";

// server/db/repository.ts
import crypto from "node:crypto";

// server/models/User.ts
import mongoose2, { Schema } from "mongoose";
var userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: false },
    fullName: { type: String, required: true, trim: true },
    avatarUrl: { type: String, default: "" },
    emailVerified: { type: Boolean, default: false },
    googleId: { type: String, unique: true, sparse: true },
    githubId: { type: String, unique: true, sparse: true },
    githubUsername: { type: String, default: "" },
    githubIntegrationToken: { type: String, default: "" },
    githubIntegrationUsername: { type: String, default: "" },
    authProviders: {
      type: [String],
      enum: ["email", "google", "github"],
      default: ["email"]
    }
  },
  { timestamps: true }
);
var UserModel = mongoose2.models.User || mongoose2.model("User", userSchema);

// server/models/Profile.ts
import mongoose3, { Schema as Schema2 } from "mongoose";
var educationSchema = new Schema2(
  {
    id: { type: String, required: true },
    institution: { type: String, required: true, trim: true },
    degree: { type: String, required: true, trim: true },
    field: { type: String, default: "", trim: true },
    startYear: { type: String, default: "" },
    endYear: { type: String, default: "" },
    description: { type: String, default: "" }
  },
  { _id: false }
);
var experienceSchema = new Schema2(
  {
    id: { type: String, required: true },
    company: { type: String, required: true, trim: true },
    role: { type: String, required: true, trim: true },
    location: { type: String, default: "" },
    startDate: { type: String, default: "" },
    endDate: { type: String, default: "" },
    current: { type: Boolean, default: false },
    description: { type: String, default: "" }
  },
  { _id: false }
);
var certificationSchema = new Schema2(
  {
    id: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    issuer: { type: String, default: "", trim: true },
    issueDate: { type: String, default: "" },
    credentialId: { type: String, default: "" },
    credentialUrl: { type: String, default: "" },
    certificateFileUrl: { type: String, default: "" }
  },
  { _id: false }
);
var profileSchema = new Schema2(
  {
    userId: { type: Schema2.Types.ObjectId, ref: "User", required: true, unique: true, index: true },
    fullName: { type: String, default: "" },
    professionalTitle: { type: String, default: "" },
    avatarUrl: { type: String, default: "" },
    aboutMe: { type: String, default: "" },
    email: { type: String, default: "" },
    phone: { type: String, default: "" },
    location: { type: String, default: "" },
    locationAr: { type: String, default: "" },
    socialLinks: {
      github: { type: String, default: "" },
      linkedin: { type: String, default: "" },
      x: { type: String, default: "" },
      website: { type: String, default: "" }
    },
    education: { type: [educationSchema], default: [] },
    experience: { type: [experienceSchema], default: [] },
    certifications: { type: [certificationSchema], default: [] }
  },
  { timestamps: true }
);
var ProfileModel = mongoose3.models.Profile || mongoose3.model("Profile", profileSchema);

// server/models/Skill.ts
import mongoose4, { Schema as Schema3 } from "mongoose";
var skillSchema = new Schema3(
  {
    userId: { type: Schema3.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true, default: "Frontend" },
    level: {
      type: String,
      enum: ["Beginner", "Intermediate", "Advanced", "Expert"],
      default: "Intermediate"
    },
    order: { type: Number, default: 0 }
  },
  { timestamps: true }
);
var SkillModel = mongoose4.models.Skill || mongoose4.model("Skill", skillSchema);

// server/models/Project.ts
import mongoose5, { Schema as Schema4 } from "mongoose";
var projectSchema = new Schema4(
  {
    userId: { type: Schema4.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, trim: true },
    titleAr: { type: String, default: "" },
    description: { type: String, default: "" },
    descriptionAr: { type: String, default: "" },
    technologies: { type: [String], default: [] },
    imageUrl: { type: String, default: "" },
    githubUrl: { type: String, default: "" },
    liveUrl: { type: String, default: "" },
    featured: { type: Boolean, default: false },
    source: { type: String, enum: ["manual", "github"], default: "manual" },
    githubRepoId: { type: Number, required: false },
    stars: { type: Number, default: 0 },
    language: { type: String, default: "" },
    order: { type: Number, default: 0 }
  },
  { timestamps: true }
);
projectSchema.index({ userId: 1, githubRepoId: 1 }, { sparse: true });
var ProjectModel = mongoose5.models.Project || mongoose5.model("Project", projectSchema);

// server/models/Portfolio.ts
import mongoose6, { Schema as Schema5 } from "mongoose";
var portfolioSchema = new Schema5(
  {
    userId: { type: Schema5.Types.ObjectId, ref: "User", required: true, unique: true, index: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    isPublished: { type: Boolean, default: false },
    templateId: {
      type: String,
      enum: ["editorial", "obsidian", "bento", "monograph"],
      default: "editorial"
    },
    theme: {
      primaryColor: { type: String, default: "#2563EB" },
      backgroundMode: { type: String, enum: ["light", "dark"], default: "light" },
      fontPairing: {
        type: String,
        enum: ["jakarta-dm", "fraunces-dm", "mono-jakarta"],
        default: "jakarta-dm"
      },
      layoutDensity: { type: String, enum: ["comfortable", "compact"], default: "comfortable" },
      animationStyle: { type: String, enum: ["subtle", "fade", "slide", "none"], default: "subtle" }
    },
    sections: {
      hero: { type: Boolean, default: true },
      about: { type: Boolean, default: true },
      skills: { type: Boolean, default: true },
      projects: { type: Boolean, default: true },
      experience: { type: Boolean, default: true },
      education: { type: Boolean, default: true },
      certifications: { type: Boolean, default: true },
      contact: { type: Boolean, default: true }
    },
    seo: {
      title: { type: String, default: "" },
      description: { type: String, default: "" },
      keywords: { type: [String], default: [] }
    },
    views: { type: Number, default: 0 },
    translationCache: { type: mongoose6.Schema.Types.Mixed, default: {} }
  },
  { timestamps: true }
);
var PortfolioModel = mongoose6.models.Portfolio || mongoose6.model("Portfolio", portfolioSchema);

// server/db/repository.ts
function genId(prefix) {
  return `${prefix}_${crypto.randomBytes(10).toString("hex")}`;
}
function slugify(input) {
  return input.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);
}
function toUserRecord(doc) {
  return {
    id: String(doc["_id"] ?? doc["id"]),
    email: String(doc["email"] ?? ""),
    passwordHash: typeof doc["passwordHash"] === "string" ? doc["passwordHash"] : void 0,
    fullName: String(doc["fullName"] ?? ""),
    avatarUrl: String(doc["avatarUrl"] ?? ""),
    emailVerified: Boolean(doc["emailVerified"]),
    googleId: typeof doc["googleId"] === "string" ? doc["googleId"] : void 0,
    githubId: typeof doc["githubId"] === "string" ? doc["githubId"] : void 0,
    githubUsername: typeof doc["githubUsername"] === "string" ? doc["githubUsername"] : void 0,
    githubIntegrationToken: typeof doc["githubIntegrationToken"] === "string" ? doc["githubIntegrationToken"] : void 0,
    githubIntegrationUsername: typeof doc["githubIntegrationUsername"] === "string" ? doc["githubIntegrationUsername"] : void 0,
    authProviders: Array.isArray(doc["authProviders"]) ? doc["authProviders"] : ["email"],
    createdAt: doc["createdAt"] ? new Date(doc["createdAt"]).toISOString() : (/* @__PURE__ */ new Date()).toISOString(),
    updatedAt: doc["updatedAt"] ? new Date(doc["updatedAt"]).toISOString() : (/* @__PURE__ */ new Date()).toISOString()
  };
}
function toProfileRecord(doc) {
  const social = doc["socialLinks"] || {};
  return {
    id: String(doc["_id"] ?? doc["id"]),
    userId: String(doc["userId"]),
    fullName: String(doc["fullName"] ?? ""),
    professionalTitle: String(doc["professionalTitle"] ?? ""),
    professionalTitleAr: String(doc["professionalTitleAr"] ?? ""),
    avatarUrl: String(doc["avatarUrl"] ?? ""),
    aboutMe: String(doc["aboutMe"] ?? ""),
    aboutMeAr: String(doc["aboutMeAr"] ?? ""),
    email: String(doc["email"] ?? ""),
    phone: String(doc["phone"] ?? ""),
    location: String(doc["location"] ?? ""),
    locationAr: String(doc["locationAr"] ?? ""),
    socialLinks: {
      github: String(social["github"] ?? ""),
      linkedin: String(social["linkedin"] ?? ""),
      x: String(social["x"] ?? ""),
      website: String(social["website"] ?? "")
    },
    education: Array.isArray(doc["education"]) ? doc["education"] : [],
    experience: Array.isArray(doc["experience"]) ? doc["experience"] : [],
    certifications: Array.isArray(doc["certifications"]) ? doc["certifications"] : [],
    updatedAt: doc["updatedAt"] ? new Date(doc["updatedAt"]).toISOString() : (/* @__PURE__ */ new Date()).toISOString()
  };
}
function toSkillRecord(doc) {
  return {
    id: String(doc["_id"] ?? doc["id"]),
    userId: String(doc["userId"]),
    name: String(doc["name"] ?? ""),
    category: String(doc["category"] ?? "General"),
    level: doc["level"] || "Intermediate",
    order: Number(doc["order"] ?? 0),
    createdAt: doc["createdAt"] ? new Date(doc["createdAt"]).toISOString() : (/* @__PURE__ */ new Date()).toISOString()
  };
}
function toProjectRecord(doc) {
  return {
    id: String(doc["_id"] ?? doc["id"]),
    userId: String(doc["userId"]),
    title: String(doc["title"] ?? ""),
    titleAr: String(doc["titleAr"] ?? ""),
    description: String(doc["description"] ?? ""),
    descriptionAr: String(doc["descriptionAr"] ?? ""),
    technologies: Array.isArray(doc["technologies"]) ? doc["technologies"].map(String) : [],
    imageUrl: String(doc["imageUrl"] ?? ""),
    githubUrl: String(doc["githubUrl"] ?? ""),
    liveUrl: String(doc["liveUrl"] ?? ""),
    featured: Boolean(doc["featured"]),
    source: doc["source"] === "github" ? "github" : "manual",
    githubRepoId: typeof doc["githubRepoId"] === "number" ? doc["githubRepoId"] : void 0,
    stars: typeof doc["stars"] === "number" ? doc["stars"] : 0,
    language: typeof doc["language"] === "string" ? doc["language"] : "",
    order: Number(doc["order"] ?? 0),
    createdAt: doc["createdAt"] ? new Date(doc["createdAt"]).toISOString() : (/* @__PURE__ */ new Date()).toISOString()
  };
}
function toPortfolioRecord(doc) {
  const theme = doc["theme"] || {
    primaryColor: "#2563EB",
    backgroundMode: "light",
    fontPairing: "jakarta-dm",
    layoutDensity: "comfortable",
    animationStyle: "subtle"
  };
  const sections = doc["sections"] || {
    hero: true,
    about: true,
    skills: true,
    projects: true,
    experience: true,
    education: true,
    certifications: true,
    contact: true
  };
  const seo = doc["seo"] || {
    title: "",
    description: "",
    keywords: []
  };
  return {
    id: String(doc["_id"] ?? doc["id"]),
    userId: String(doc["userId"]),
    slug: String(doc["slug"] ?? ""),
    isPublished: Boolean(doc["isPublished"]),
    templateId: doc["templateId"] || "editorial",
    theme: {
      primaryColor: theme.primaryColor || "#2563EB",
      backgroundMode: theme.backgroundMode === "dark" ? "dark" : "light",
      fontPairing: theme.fontPairing || "jakarta-dm",
      layoutDensity: theme.layoutDensity === "compact" ? "compact" : "comfortable",
      animationStyle: theme.animationStyle === "fade" || theme.animationStyle === "slide" || theme.animationStyle === "none" ? theme.animationStyle : "subtle"
    },
    sections: {
      hero: sections.hero ?? true,
      about: sections.about ?? true,
      skills: sections.skills ?? true,
      projects: sections.projects ?? true,
      experience: sections.experience ?? true,
      education: sections.education ?? true,
      certifications: sections.certifications ?? true,
      contact: sections.contact ?? true
    },
    translationCache: doc["translationCache"] || {},
    seo: {
      title: String(seo.title ?? ""),
      description: String(seo.description ?? ""),
      keywords: Array.isArray(seo.keywords) ? seo.keywords.map(String) : []
    },
    views: Number(doc["views"] ?? 0),
    updatedAt: doc["updatedAt"] ? new Date(doc["updatedAt"]).toISOString() : (/* @__PURE__ */ new Date()).toISOString()
  };
}
async function generateUniqueSlug(baseName, excludeUserId) {
  const base = slugify(baseName) || "developer";
  let candidate = base;
  let counter = 1;
  while (true) {
    const existing = await repo.portfolios.findBySlug(candidate);
    if (!existing || excludeUserId && existing.userId === excludeUserId) {
      return candidate;
    }
    counter += 1;
    candidate = `${base}-${counter}`;
  }
}
async function ensureUserWorkspace(user) {
  const existingProfile = await repo.profiles.findByUserId(user.id);
  if (!existingProfile) {
    await repo.profiles.upsert(user.id, {
      fullName: user.fullName,
      professionalTitle: "Full-Stack Software Developer",
      avatarUrl: user.avatarUrl,
      aboutMe: "",
      email: user.email,
      phone: "",
      location: "",
      socialLinks: {
        github: user.githubUsername ? `https://github.com/${user.githubUsername}` : "",
        linkedin: "",
        x: "",
        website: ""
      },
      education: [],
      experience: [],
      certifications: []
    });
  }
  const existingPortfolio = await repo.portfolios.findByUserId(user.id);
  if (!existingPortfolio) {
    const slug = await generateUniqueSlug(user.githubUsername || user.fullName || user.email.split("@")[0] || "dev", user.id);
    await repo.portfolios.upsert(user.id, {
      slug,
      isPublished: false,
      templateId: "editorial",
      theme: {
        primaryColor: "#2563EB",
        backgroundMode: "light",
        fontPairing: "jakarta-dm",
        layoutDensity: "comfortable",
        animationStyle: "subtle"
      },
      sections: {
        hero: true,
        about: true,
        skills: true,
        projects: true,
        experience: true,
        education: true,
        certifications: true,
        contact: true
      },
      seo: {
        title: `${user.fullName} \u2014 Developer Portfolio`,
        description: `Software engineering portfolio and selected projects by ${user.fullName}.`,
        keywords: ["Software Developer", "Portfolio"]
      },
      views: 0
    });
  }
}
var repo = {
  users: {
    async findById(id) {
      if (isMongoConnected()) {
        const doc = await UserModel.findById(id).lean();
        return doc ? toUserRecord(doc) : null;
      }
      return getLocalStore().users.find((u) => u.id === id) ?? null;
    },
    async findByEmail(email) {
      const normalized = email.toLowerCase().trim();
      if (isMongoConnected()) {
        const doc = await UserModel.findOne({ email: normalized }).lean();
        return doc ? toUserRecord(doc) : null;
      }
      return getLocalStore().users.find((u) => u.email.toLowerCase() === normalized) ?? null;
    },
    async findByGoogleId(googleId) {
      if (isMongoConnected()) {
        const doc = await UserModel.findOne({ googleId }).lean();
        return doc ? toUserRecord(doc) : null;
      }
      return getLocalStore().users.find((u) => u.googleId === googleId) ?? null;
    },
    async findByGithubId(githubId) {
      if (isMongoConnected()) {
        const doc = await UserModel.findOne({ githubId }).lean();
        return doc ? toUserRecord(doc) : null;
      }
      return getLocalStore().users.find((u) => u.githubId === githubId) ?? null;
    },
    async purge(id) {
      if (isMongoConnected()) {
        await Promise.all([
          ProfileModel.deleteMany({ userId: id }),
          SkillModel.deleteMany({ userId: id }),
          ProjectModel.deleteMany({ userId: id }),
          PortfolioModel.deleteMany({ userId: id })
        ]);
        await UserModel.deleteOne({ _id: id });
        return;
      }
      const store = getLocalStore();
      const index = store.users.findIndex((u) => u.id === id);
      if (index >= 0) store.users.splice(index, 1);
      persistLocalStore();
    },
    async create(input) {
      if (isMongoConnected()) {
        const doc = await UserModel.create(input);
        return toUserRecord(doc.toObject());
      }
      const now = (/* @__PURE__ */ new Date()).toISOString();
      const record = {
        ...input,
        email: input.email.toLowerCase().trim(),
        id: genId("usr"),
        createdAt: now,
        updatedAt: now
      };
      getLocalStore().users.push(record);
      persistLocalStore();
      return record;
    },
    async update(id, patch) {
      if (isMongoConnected()) {
        const doc = await UserModel.findByIdAndUpdate(id, { $set: patch }, { new: true }).lean();
        return doc ? toUserRecord(doc) : null;
      }
      const store = getLocalStore();
      const idx = store.users.findIndex((u) => u.id === id);
      if (idx === -1) return null;
      store.users[idx] = {
        ...store.users[idx],
        ...patch,
        id: store.users[idx].id,
        updatedAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      persistLocalStore();
      return store.users[idx];
    }
  },
  profiles: {
    async findByUserId(userId) {
      if (isMongoConnected()) {
        const doc = await ProfileModel.findOne({ userId }).lean();
        return doc ? toProfileRecord(doc) : null;
      }
      return getLocalStore().profiles.find((p) => p.userId === userId) ?? null;
    },
    async upsert(userId, data) {
      if (isMongoConnected()) {
        const doc = await ProfileModel.findOneAndUpdate(
          { userId },
          { $set: { ...data, userId } },
          { new: true, upsert: true }
        ).lean();
        return toProfileRecord(doc);
      }
      const store = getLocalStore();
      const idx = store.profiles.findIndex((p) => p.userId === userId);
      const now = (/* @__PURE__ */ new Date()).toISOString();
      if (idx === -1) {
        const record = {
          id: genId("prof"),
          userId,
          fullName: data.fullName ?? "",
          professionalTitle: data.professionalTitle ?? "",
          avatarUrl: data.avatarUrl ?? "",
          aboutMe: data.aboutMe ?? "",
          email: data.email ?? "",
          phone: data.phone ?? "",
          location: data.location ?? "",
          socialLinks: data.socialLinks ?? { github: "", linkedin: "", x: "", website: "" },
          education: data.education ?? [],
          experience: data.experience ?? [],
          certifications: data.certifications ?? [],
          updatedAt: now
        };
        store.profiles.push(record);
        persistLocalStore();
        return record;
      }
      store.profiles[idx] = {
        ...store.profiles[idx],
        ...data,
        certifications: data.certifications ?? store.profiles[idx].certifications ?? [],
        socialLinks: data.socialLinks ? { ...store.profiles[idx].socialLinks, ...data.socialLinks } : store.profiles[idx].socialLinks,
        updatedAt: now
      };
      persistLocalStore();
      return store.profiles[idx];
    }
  },
  skills: {
    async listByUserId(userId) {
      if (isMongoConnected()) {
        const docs = await SkillModel.find({ userId }).sort({ order: 1, createdAt: 1 }).lean();
        return docs.map((d) => toSkillRecord(d));
      }
      return getLocalStore().skills.filter((s) => s.userId === userId).sort((a, b) => a.order - b.order);
    },
    async create(userId, data) {
      if (isMongoConnected()) {
        const doc = await SkillModel.create({ ...data, userId });
        return toSkillRecord(doc.toObject());
      }
      const record = {
        ...data,
        id: genId("sk"),
        userId,
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      getLocalStore().skills.push(record);
      persistLocalStore();
      return record;
    },
    async update(id, userId, patch) {
      if (isMongoConnected()) {
        const doc = await SkillModel.findOneAndUpdate(
          { _id: id, userId },
          { $set: patch },
          { new: true }
        ).lean();
        return doc ? toSkillRecord(doc) : null;
      }
      const store = getLocalStore();
      const idx = store.skills.findIndex((s) => s.id === id && s.userId === userId);
      if (idx === -1) return null;
      store.skills[idx] = { ...store.skills[idx], ...patch, id, userId };
      persistLocalStore();
      return store.skills[idx];
    },
    async remove(id, userId) {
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
    }
  },
  projects: {
    async listByUserId(userId) {
      if (isMongoConnected()) {
        const docs = await ProjectModel.find({ userId }).sort({ featured: -1, order: 1, createdAt: -1 }).lean();
        return docs.map((d) => toProjectRecord(d));
      }
      return getLocalStore().projects.filter((p) => p.userId === userId).sort((a, b) => Number(b.featured) - Number(a.featured) || a.order - b.order);
    },
    async findByGithubRepoId(userId, githubRepoId) {
      if (isMongoConnected()) {
        const doc = await ProjectModel.findOne({ userId, githubRepoId }).lean();
        return doc ? toProjectRecord(doc) : null;
      }
      return getLocalStore().projects.find((p) => p.userId === userId && p.githubRepoId === githubRepoId) ?? null;
    },
    async create(userId, data) {
      if (isMongoConnected()) {
        const doc = await ProjectModel.create({ ...data, userId });
        return toProjectRecord(doc.toObject());
      }
      const record = {
        ...data,
        id: genId("prj"),
        userId,
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      getLocalStore().projects.push(record);
      persistLocalStore();
      return record;
    },
    async update(id, userId, patch) {
      if (isMongoConnected()) {
        const doc = await ProjectModel.findOneAndUpdate(
          { _id: id, userId },
          { $set: patch },
          { new: true }
        ).lean();
        return doc ? toProjectRecord(doc) : null;
      }
      const store = getLocalStore();
      const idx = store.projects.findIndex((p) => p.id === id && p.userId === userId);
      if (idx === -1) return null;
      store.projects[idx] = { ...store.projects[idx], ...patch, id, userId };
      persistLocalStore();
      return store.projects[idx];
    },
    async remove(id, userId) {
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
    }
  },
  portfolios: {
    async findByUserId(userId) {
      if (isMongoConnected()) {
        const doc = await PortfolioModel.findOne({ userId }).lean();
        return doc ? toPortfolioRecord(doc) : null;
      }
      return getLocalStore().portfolios.find((p) => p.userId === userId) ?? null;
    },
    async findBySlug(slug) {
      const normalized = slug.toLowerCase().trim();
      if (isMongoConnected()) {
        const doc = await PortfolioModel.findOne({ slug: normalized }).lean();
        return doc ? toPortfolioRecord(doc) : null;
      }
      return getLocalStore().portfolios.find((p) => p.slug.toLowerCase() === normalized) ?? null;
    },
    async upsert(userId, data) {
      if (isMongoConnected()) {
        const doc = await PortfolioModel.findOneAndUpdate(
          { userId },
          { $set: { ...data, userId } },
          { new: true, upsert: true }
        ).lean();
        return toPortfolioRecord(doc);
      }
      const store = getLocalStore();
      const idx = store.portfolios.findIndex((p) => p.userId === userId);
      const now = (/* @__PURE__ */ new Date()).toISOString();
      if (idx === -1) {
        const record = {
          id: genId("pf"),
          userId,
          slug: data.slug || `dev-${userId.slice(-6)}`,
          isPublished: Boolean(data.isPublished),
          templateId: data.templateId || "editorial",
          theme: data.theme || {
            primaryColor: "#2563EB",
            backgroundMode: "light",
            fontPairing: "jakarta-dm",
            layoutDensity: "comfortable",
            animationStyle: "subtle"
          },
          sections: data.sections || {
            hero: true,
            about: true,
            skills: true,
            projects: true,
            experience: true,
            education: true,
            certifications: true,
            contact: true
          },
          seo: data.seo || { title: "", description: "", keywords: [] },
          views: data.views ?? 0,
          updatedAt: now
        };
        store.portfolios.push(record);
        persistLocalStore();
        return record;
      }
      store.portfolios[idx] = {
        ...store.portfolios[idx],
        ...data,
        theme: data.theme ? { ...store.portfolios[idx].theme, ...data.theme } : store.portfolios[idx].theme,
        sections: data.sections ? { ...store.portfolios[idx].sections, ...data.sections } : store.portfolios[idx].sections,
        seo: data.seo ? { ...store.portfolios[idx].seo, ...data.seo } : store.portfolios[idx].seo,
        updatedAt: now
      };
      persistLocalStore();
      return store.portfolios[idx];
    },
    async incrementViews(slug) {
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
    }
  }
};

// server/models/SavedPortfolio.ts
import mongoose7, { Schema as Schema6 } from "mongoose";
var savedPortfolioSchema = new Schema6(
  {
    userId: { type: Schema6.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    isPublished: { type: Boolean, default: false },
    templateId: { type: String, default: "editorial" },
    // The language this portfolio is written and shown in, saved with it.
    language: { type: String, enum: ["en", "ar"], default: "en" },
    theme: { type: mongoose7.Schema.Types.Mixed, default: {} },
    sections: { type: mongoose7.Schema.Types.Mixed, default: {} },
    seo: { type: mongoose7.Schema.Types.Mixed, default: {} },
    content: { type: mongoose7.Schema.Types.Mixed, default: {} }
  },
  { timestamps: true }
);
var SavedPortfolioModel = mongoose7.models.SavedPortfolio || mongoose7.model("SavedPortfolio", savedPortfolioSchema);

// server/utils/auth.ts
import crypto2 from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
var AUTH_COOKIE_NAME = "pg_auth_token";
var STATE_COOKIE_NAME = "oauth_state_nonce";
var STATE_TTL_MS = 10 * 60 * 1e3;
var MAX_PENDING_STATES = 1e3;
var globalStore = globalThis;
var pendingStates = globalStore.__pgOAuthStates ??= /* @__PURE__ */ new Map();
function getJwtSecret() {
  const configured = process.env["JWT_SECRET"]?.trim();
  if (configured) return configured;
  if (!globalStore.__pgJwtSecret) {
    const seed = process.env["MONGODB_URI"]?.trim() || process.env["DATABASE_URL"]?.trim() || "portfoliogenie-local-development";
    globalStore.__pgJwtSecret = crypto2.createHash("sha256").update(`portfoliogenie-jwt:${seed}`).digest("hex");
  }
  return globalStore.__pgJwtSecret;
}
function getAppUrl() {
  const raw = process.env["APP_URL"]?.trim() || "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}
function getExpectedOrigin() {
  return new URL(getAppUrl()).origin;
}
function isAllowedRequestOrigin(req) {
  const originHeader = req.headers.origin;
  if (!originHeader) return false;
  if (originHeader === getExpectedOrigin()) return true;
  if (!process.env["APP_URL"]) {
    const forwardedHost = req.headers["x-forwarded-host"] || req.headers.host;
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
function getRedirectUri(callbackPath) {
  return `${getAppUrl()}${callbackPath}`;
}
var AUTH_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: "none",
  path: "/",
  maxAge: 7 * 24 * 60 * 60 * 1e3
};
function getStateCookieOptions(callbackPath) {
  return {
    httpOnly: true,
    secure: true,
    sameSite: "none",
    path: callbackPath,
    maxAge: 10 * 60 * 1e3
  };
}
function sha256Hex(value) {
  return crypto2.createHash("sha256").update(value, "utf8").digest("hex");
}
function createOAuthState(meta) {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }
  const state = crypto2.randomBytes(32).toString("hex");
  const nonce = crypto2.randomBytes(32).toString("hex");
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    expiresAt: now + STATE_TTL_MS,
    provider: meta.provider,
    action: meta.action,
    linkingUserId: meta.linkingUserId
  });
  return { state, nonce };
}
function consumeOAuthState(incomingState, cookieNonce, expectedProvider) {
  if (!incomingState || !cookieNonce) return null;
  const entry = pendingStates.get(incomingState);
  if (!entry) return null;
  pendingStates.delete(incomingState);
  if (entry.expiresAt <= Date.now()) return null;
  if (entry.provider !== expectedProvider) return null;
  const expectedBuf = Buffer.from(entry.nonceHash, "utf8");
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), "utf8");
  if (expectedBuf.length !== actualBuf.length) return null;
  if (!crypto2.timingSafeEqual(expectedBuf, actualBuf)) return null;
  return entry;
}
function renderOAuthCallbackHtml(success, errorMessage) {
  const payload = success ? { type: "OAUTH_AUTH_SUCCESS" } : { type: "OAUTH_AUTH_ERROR", error: errorMessage || "Authentication failed" };
  const safeJson = JSON.stringify(payload).replace(/</g, "\\u003c");
  const statusText = success ? "Authentication successful. This window will close automatically." : errorMessage || "Authentication failed. You can close this window and try again.";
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
    <p>${statusText.replace(/</g, "&lt;")}</p>
  </body>
</html>`;
}
async function hashPassword(password) {
  return bcrypt.hash(password, 12);
}
async function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
}
function signAuthToken(userId) {
  return jwt.sign({ sub: userId }, getJwtSecret(), { expiresIn: "7d" });
}
function verifyAuthToken(token) {
  try {
    const decoded = jwt.verify(token, getJwtSecret());
    if (!decoded || typeof decoded.sub !== "string") return null;
    return { sub: decoded.sub };
  } catch {
    return null;
  }
}
function sanitizeUser(user) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    avatarUrl: user.avatarUrl,
    emailVerified: user.emailVerified,
    hasPassword: Boolean(user.passwordHash),
    googleConnected: Boolean(user.googleId),
    githubConnected: Boolean(user.githubId),
    githubUsername: user.githubUsername || "",
    githubRepoConnected: Boolean(user.githubIntegrationToken),
    githubIntegrationUsername: user.githubIntegrationUsername || "",
    authProviders: user.authProviders,
    createdAt: user.createdAt
  };
}
function extractRequestToken(req) {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) return { token, source: "bearer" };
  }
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  if (typeof cookieToken === "string" && cookieToken) {
    return { token: cookieToken, source: "cookie" };
  }
  return { token: null, source: null };
}
async function requireAuth(req, res, next) {
  const { token, source } = extractRequestToken(req);
  if (!token) {
    res.status(401).json({ error: "Authentication required. Please sign in." });
    return;
  }
  let verified = verifyAuthToken(token);
  let effectiveSource = source;
  if (!verified && source === "bearer") {
    const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
    if (typeof cookieToken === "string" && cookieToken) {
      const fromCookie = verifyAuthToken(cookieToken);
      if (fromCookie) {
        verified = fromCookie;
        effectiveSource = "cookie";
      }
    }
  }
  const isMutation = ["POST", "PUT", "PATCH", "DELETE"].includes(req.method.toUpperCase());
  if (effectiveSource === "cookie" && isMutation && !isAllowedRequestOrigin(req)) {
    res.status(403).json({ error: "Forbidden request origin." });
    return;
  }
  if (!verified) {
    res.clearCookie(AUTH_COOKIE_NAME, {
      httpOnly: true,
      secure: true,
      sameSite: "none",
      path: "/"
    });
    res.status(401).json({ error: "Session expired or invalid. Please sign in again." });
    return;
  }
  let user = null;
  try {
    user = await repo.users.findById(verified.sub);
  } catch (err) {
    console.error("Session lookup failed:", err);
    res.setHeader("Retry-After", "2");
    res.status(503).json({ error: "The server is starting up. Please try again in a moment." });
    return;
  }
  if (!user) {
    if (isDatabaseConfigured() && !isMongoConnected()) {
      res.setHeader("Retry-After", "2");
      res.status(503).json({ error: "The server is starting up. Please try again in a moment." });
      return;
    }
    res.clearCookie(AUTH_COOKIE_NAME, {
      httpOnly: true,
      secure: true,
      sameSite: "none",
      path: "/"
    });
    res.status(401).json({ error: "Account not found." });
    return;
  }
  req.authUser = user;
  next();
}
function isValidEmail(email) {
  if (typeof email !== "string") return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}
function sanitizeUrl(url) {
  if (typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("/src/assets/")) return trimmed;
  if (/^\/uploads\/[a-f0-9]{24}\.(png|jpg|jpeg|webp|pdf)$/.test(trimmed)) return trimmed;
  if (trimmed.length <= 9e6 && /^data:(image\/(png|jpeg|jpg|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return trimmed;
    }
    return "";
  } catch {
    return "";
  }
}

// server/routes/authRoutes.ts
var authRouter = Router();
authRouter.get("/api/auth/providers-status", (_req, res) => {
  res.json({
    googleConfigured: Boolean(process.env["GOOGLE_CLIENT_ID"] && process.env["GOOGLE_CLIENT_SECRET"]),
    githubConfigured: Boolean(process.env["GITHUB_CLIENT_ID"] && process.env["GITHUB_CLIENT_SECRET"]),
    geminiConfigured: Boolean(process.env["GEMINI_API_KEY"]),
    databaseMode: getDatabaseMode()
  });
});
authRouter.post("/api/auth/register", async (req, res) => {
  try {
    const { email, password, fullName } = req.body ?? {};
    if (typeof fullName !== "string" || fullName.trim().length < 2) {
      res.status(400).json({ error: "Please enter your full name (at least 2 characters)." });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: "Please provide a valid email address." });
      return;
    }
    if (typeof password !== "string" || password.length < 8) {
      res.status(400).json({ error: "Password must be at least 8 characters long." });
      return;
    }
    const normalizedEmail = email.toLowerCase().trim();
    const existing = await repo.users.findByEmail(normalizedEmail);
    if (existing) {
      res.status(409).json({
        error: "An account with this email already exists. Please sign in instead."
      });
      return;
    }
    const passwordHash = await hashPassword(password);
    const user = await repo.users.create({
      email: normalizedEmail,
      passwordHash,
      fullName: fullName.trim(),
      avatarUrl: "",
      emailVerified: false,
      authProviders: ["email"]
    });
    await ensureUserWorkspace(user);
    const token = signAuthToken(user.id);
    res.cookie(AUTH_COOKIE_NAME, token, AUTH_COOKIE_OPTIONS);
    res.status(201).json({ token, user: sanitizeUser(user) });
  } catch (err) {
    console.error("Register error:", err);
    res.status(500).json({ error: "Unable to create account right now. Please try again." });
  }
});
authRouter.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body ?? {};
    if (!isValidEmail(email) || typeof password !== "string" || !password) {
      res.status(400).json({ error: "Please enter both a valid email and password." });
      return;
    }
    const normalizedEmail = email.toLowerCase().trim();
    const user = await repo.users.findByEmail(normalizedEmail);
    if (!user) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }
    if (!user.passwordHash) {
      const providers = user.authProviders.filter((p) => p !== "email").join(" or ");
      res.status(401).json({
        error: `This account uses ${providers || "social"} sign-in. Please continue with ${providers || "your linked provider"}.`
      });
      return;
    }
    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }
    await ensureUserWorkspace(user);
    const token = signAuthToken(user.id);
    res.cookie(AUTH_COOKIE_NAME, token, AUTH_COOKIE_OPTIONS);
    res.json({ token, user: sanitizeUser(user) });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ error: "Unable to sign in right now. Please try again." });
  }
});
authRouter.get("/api/auth/me", requireAuth, async (req, res) => {
  const user = req.authUser;
  await ensureUserWorkspace(user);
  const token = signAuthToken(user.id);
  res.json({ token, user: sanitizeUser(user) });
});
authRouter.post("/api/auth/logout", (req, res) => {
  const { source } = extractRequestToken(req);
  if (source === "cookie" && !isAllowedRequestOrigin(req)) {
    res.status(403).json({ error: "Forbidden origin" });
    return;
  }
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: "none",
    path: "/"
  });
  res.json({ ok: true });
});
authRouter.delete("/api/auth/account", requireAuth, async (req, res) => {
  try {
    const user = req.authUser;
    await repo.users.purge(user.id);
    try {
      await SavedPortfolioModel.deleteMany({ userId: user.id });
    } catch (savedErr) {
      console.error("Saved portfolio cleanup on account deletion failed:", savedErr);
    }
    res.clearCookie(AUTH_COOKIE_NAME, {
      httpOnly: true,
      secure: true,
      sameSite: "none",
      path: "/"
    });
    res.json({ ok: true });
  } catch (err) {
    console.error("Account deletion error:", err);
    res.status(500).json({ error: "Failed to delete the account." });
  }
});
authRouter.patch("/api/auth/password", requireAuth, async (req, res) => {
  const user = req.authUser;
  const { currentPassword, newPassword } = req.body ?? {};
  if (typeof newPassword !== "string" || newPassword.length < 8) {
    res.status(400).json({ error: "New password must be at least 8 characters long." });
    return;
  }
  if (user.passwordHash) {
    if (typeof currentPassword !== "string" || !await verifyPassword(currentPassword, user.passwordHash)) {
      res.status(400).json({ error: "Current password is incorrect." });
      return;
    }
  }
  const nextHash = await hashPassword(newPassword);
  const providers = user.authProviders.includes("email") ? user.authProviders : [...user.authProviders, "email"];
  const updated = await repo.users.update(user.id, { passwordHash: nextHash, authProviders: providers });
  res.json({ user: sanitizeUser(updated) });
});
authRouter.delete("/api/auth/provider/:provider", requireAuth, async (req, res) => {
  const user = req.authUser;
  const provider = req.params["provider"];
  if (provider !== "google" && provider !== "github") {
    res.status(400).json({ error: "Invalid provider." });
    return;
  }
  const remainingMethods = (user.passwordHash ? 1 : 0) + (user.googleId && provider !== "google" ? 1 : 0) + (user.githubId && provider !== "github" ? 1 : 0);
  if (remainingMethods < 1) {
    res.status(400).json({
      error: "You must set a password or keep another login method before unlinking this provider."
    });
    return;
  }
  const patch = {
    authProviders: user.authProviders.filter((p) => p !== provider)
  };
  if (provider === "google") patch.googleId = void 0;
  if (provider === "github") {
    patch.githubId = void 0;
    patch.githubUsername = "";
  }
  const updated = await repo.users.update(user.id, patch);
  res.json({ user: sanitizeUser(updated) });
});
var GOOGLE_CALLBACK_PATH = "/auth/google/callback";
authRouter.get("/api/auth/google/url", (req, res) => {
  const clientId = process.env["GOOGLE_CLIENT_ID"]?.trim();
  const clientSecret = process.env["GOOGLE_CLIENT_SECRET"]?.trim();
  if (!clientId || !clientSecret) {
    res.status(400).json({
      error: "Google OAuth is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Settings > Secrets."
    });
    return;
  }
  const mode = req.query["mode"] === "link" ? "link" : "login";
  let linkingUserId;
  if (mode === "link") {
    const { token } = extractRequestToken(req);
    const verified = token ? verifyAuthToken(token) : null;
    if (!verified) {
      res.status(401).json({ error: "Please sign in before linking your Google account." });
      return;
    }
    linkingUserId = verified.sub;
  }
  const { state, nonce } = createOAuthState({ provider: "google", action: mode, linkingUserId });
  res.cookie(STATE_COOKIE_NAME, nonce, getStateCookieOptions(GOOGLE_CALLBACK_PATH));
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri(GOOGLE_CALLBACK_PATH),
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account"
  });
  res.json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}` });
});
authRouter.get([GOOGLE_CALLBACK_PATH, `${GOOGLE_CALLBACK_PATH}/`], async (req, res) => {
  const error = typeof req.query["error"] === "string" ? req.query["error"] : void 0;
  const code = typeof req.query["code"] === "string" ? req.query["code"] : void 0;
  const state = typeof req.query["state"] === "string" ? req.query["state"] : void 0;
  const stateNonce = req.cookies?.[STATE_COOKIE_NAME];
  res.clearCookie(STATE_COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: "none",
    path: GOOGLE_CALLBACK_PATH
  });
  const stateEntry = consumeOAuthState(state, stateNonce, "google");
  if (error || !code || !stateEntry) {
    res.status(400).type("html").send(renderOAuthCallbackHtml(false, error || "Invalid or expired Google OAuth state."));
    return;
  }
  try {
    const tokenResp = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env["GOOGLE_CLIENT_ID"] || "",
        client_secret: process.env["GOOGLE_CLIENT_SECRET"] || "",
        redirect_uri: getRedirectUri(GOOGLE_CALLBACK_PATH),
        grant_type: "authorization_code"
      })
    });
    const tokenData = await tokenResp.json();
    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || "Google token exchange failed");
    }
    const userInfoResp = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }
    });
    if (!userInfoResp.ok) {
      throw new Error("Failed to fetch Google user profile");
    }
    const profile = await userInfoResp.json();
    if (!profile.sub || !profile.email) {
      throw new Error("Google profile did not include an account ID and email.");
    }
    const googleId = profile.sub;
    const normalizedEmail = profile.email.toLowerCase().trim();
    const isGoogleEmailVerified = profile.email_verified === true;
    const highResPicture = profile.picture ? profile.picture.replace(/=s\d+-c$/, "=s512-c") : "";
    if (stateEntry.action === "link" && stateEntry.linkingUserId) {
      const existingOwner = await repo.users.findByGoogleId(googleId);
      if (existingOwner && existingOwner.id !== stateEntry.linkingUserId) {
        res.status(409).type("html").send(
          renderOAuthCallbackHtml(false, "This Google account is already linked to another user.")
        );
        return;
      }
      const targetUser = await repo.users.findById(stateEntry.linkingUserId);
      if (!targetUser) {
        res.status(404).type("html").send(renderOAuthCallbackHtml(false, "Target account not found."));
        return;
      }
      const nextProviders = targetUser.authProviders.includes("google") ? targetUser.authProviders : [...targetUser.authProviders, "google"];
      await repo.users.update(targetUser.id, {
        googleId,
        avatarUrl: targetUser.avatarUrl || highResPicture,
        authProviders: nextProviders
      });
      res.type("html").send(renderOAuthCallbackHtml(true));
      return;
    }
    let user = await repo.users.findByGoogleId(googleId);
    if (!user) {
      const byEmail = await repo.users.findByEmail(normalizedEmail);
      if (byEmail) {
        if (!isGoogleEmailVerified || !byEmail.emailVerified) {
          res.status(409).type("html").send(
            renderOAuthCallbackHtml(
              false,
              "An account with this email already exists. Sign in with your original method and link Google in Settings."
            )
          );
          return;
        }
        const nextProviders = byEmail.authProviders.includes("google") ? byEmail.authProviders : [...byEmail.authProviders, "google"];
        user = await repo.users.update(byEmail.id, {
          googleId,
          avatarUrl: byEmail.avatarUrl || highResPicture,
          authProviders: nextProviders
        });
      } else {
        user = await repo.users.create({
          email: normalizedEmail,
          fullName: profile.name || normalizedEmail.split("@")[0] || "Developer",
          avatarUrl: highResPicture,
          emailVerified: isGoogleEmailVerified,
          googleId,
          authProviders: ["google"]
        });
      }
    }
    await ensureUserWorkspace(user);
    const jwtToken = signAuthToken(user.id);
    res.cookie(AUTH_COOKIE_NAME, jwtToken, AUTH_COOKIE_OPTIONS);
    res.type("html").send(renderOAuthCallbackHtml(true));
  } catch (err) {
    console.error("Google OAuth callback error:", err);
    res.status(500).type("html").send(
      renderOAuthCallbackHtml(false, err instanceof Error ? err.message : "Google authentication failed")
    );
  }
});
var GITHUB_CALLBACK_PATH = "/auth/github/callback";
authRouter.get("/api/auth/github/url", (req, res) => {
  const clientId = process.env["GITHUB_CLIENT_ID"]?.trim();
  const clientSecret = process.env["GITHUB_CLIENT_SECRET"]?.trim();
  if (!clientId || !clientSecret) {
    res.status(400).json({
      error: "GitHub OAuth is not configured yet. Add GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in Settings > Secrets."
    });
    return;
  }
  const rawMode = req.query["mode"];
  const action = rawMode === "link" ? "link" : rawMode === "repos" ? "repos" : "login";
  let linkingUserId;
  if (action === "link" || action === "repos") {
    const { token } = extractRequestToken(req);
    const verified = token ? verifyAuthToken(token) : null;
    if (!verified) {
      res.status(401).json({ error: "Please sign in first to connect GitHub." });
      return;
    }
    linkingUserId = verified.sub;
  }
  const { state, nonce } = createOAuthState({ provider: "github", action, linkingUserId });
  res.cookie(STATE_COOKIE_NAME, nonce, getStateCookieOptions(GITHUB_CALLBACK_PATH));
  const scope = action === "repos" ? "read:user public_repo" : "read:user user:email";
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri(GITHUB_CALLBACK_PATH),
    scope,
    state
  });
  res.json({ url: `https://github.com/login/oauth/authorize?${params.toString()}` });
});
authRouter.get([GITHUB_CALLBACK_PATH, `${GITHUB_CALLBACK_PATH}/`], async (req, res) => {
  const error = typeof req.query["error"] === "string" ? req.query["error"] : void 0;
  const code = typeof req.query["code"] === "string" ? req.query["code"] : void 0;
  const state = typeof req.query["state"] === "string" ? req.query["state"] : void 0;
  const stateNonce = req.cookies?.[STATE_COOKIE_NAME];
  res.clearCookie(STATE_COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: "none",
    path: GITHUB_CALLBACK_PATH
  });
  const stateEntry = consumeOAuthState(state, stateNonce, "github");
  if (error || !code || !stateEntry) {
    res.status(400).type("html").send(renderOAuthCallbackHtml(false, error || "Invalid or expired GitHub OAuth state."));
    return;
  }
  try {
    const tokenResp = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({
        client_id: process.env["GITHUB_CLIENT_ID"] || "",
        client_secret: process.env["GITHUB_CLIENT_SECRET"] || "",
        code,
        redirect_uri: getRedirectUri(GITHUB_CALLBACK_PATH)
      })
    });
    const tokenData = await tokenResp.json();
    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || "GitHub token exchange failed");
    }
    const ghHeaders = {
      Authorization: `Bearer ${tokenData.access_token}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "PortfolioGenie-App"
    };
    const ghUserResp = await fetch("https://api.github.com/user", { headers: ghHeaders });
    if (!ghUserResp.ok) {
      throw new Error("Failed to fetch GitHub user profile");
    }
    const ghUser = await ghUserResp.json();
    const githubId = String(ghUser.id);
    if (stateEntry.action === "repos" && stateEntry.linkingUserId) {
      await repo.users.update(stateEntry.linkingUserId, {
        githubIntegrationToken: tokenData.access_token,
        githubIntegrationUsername: ghUser.login
      });
      res.type("html").send(renderOAuthCallbackHtml(true));
      return;
    }
    if (stateEntry.action === "link" && stateEntry.linkingUserId) {
      const existingOwner = await repo.users.findByGithubId(githubId);
      if (existingOwner && existingOwner.id !== stateEntry.linkingUserId) {
        res.status(409).type("html").send(
          renderOAuthCallbackHtml(false, "This GitHub account is already linked to another user.")
        );
        return;
      }
      const targetUser = await repo.users.findById(stateEntry.linkingUserId);
      if (!targetUser) {
        res.status(404).type("html").send(renderOAuthCallbackHtml(false, "Target account not found."));
        return;
      }
      const nextProviders = targetUser.authProviders.includes("github") ? targetUser.authProviders : [...targetUser.authProviders, "github"];
      await repo.users.update(targetUser.id, {
        githubId,
        githubUsername: ghUser.login,
        avatarUrl: targetUser.avatarUrl || ghUser.avatar_url || "",
        authProviders: nextProviders
      });
      res.type("html").send(renderOAuthCallbackHtml(true));
      return;
    }
    let user = await repo.users.findByGithubId(githubId);
    if (!user) {
      let verifiedEmail = null;
      try {
        const emailsResp = await fetch("https://api.github.com/user/emails", { headers: ghHeaders });
        if (emailsResp.ok) {
          const emails = await emailsResp.json();
          const primaryVerified = emails.find((e) => e.primary && e.verified) || emails.find((e) => e.verified);
          if (primaryVerified) verifiedEmail = primaryVerified.email.toLowerCase().trim();
        }
      } catch {
      }
      if (verifiedEmail) {
        const byEmail = await repo.users.findByEmail(verifiedEmail);
        if (byEmail) {
          if (!byEmail.emailVerified) {
            res.status(409).type("html").send(
              renderOAuthCallbackHtml(
                false,
                "An account with this email already exists. Sign in with your password and link GitHub in Settings."
              )
            );
            return;
          }
          const nextProviders = byEmail.authProviders.includes("github") ? byEmail.authProviders : [...byEmail.authProviders, "github"];
          user = await repo.users.update(byEmail.id, {
            githubId,
            githubUsername: ghUser.login,
            avatarUrl: byEmail.avatarUrl || ghUser.avatar_url || "",
            authProviders: nextProviders
          });
        }
      }
      if (!user) {
        const fallbackEmail = verifiedEmail || (ghUser.email ? ghUser.email.toLowerCase().trim() : `${ghUser.login}@users.noreply.github.com`);
        user = await repo.users.create({
          email: fallbackEmail,
          fullName: ghUser.name || ghUser.login,
          avatarUrl: ghUser.avatar_url || "",
          emailVerified: Boolean(verifiedEmail),
          githubId,
          githubUsername: ghUser.login,
          authProviders: ["github"]
        });
      }
    }
    await ensureUserWorkspace(user);
    const jwtToken = signAuthToken(user.id);
    res.cookie(AUTH_COOKIE_NAME, jwtToken, AUTH_COOKIE_OPTIONS);
    res.type("html").send(renderOAuthCallbackHtml(true));
  } catch (err) {
    console.error("GitHub OAuth callback error:", err);
    res.status(500).type("html").send(
      renderOAuthCallbackHtml(false, err instanceof Error ? err.message : "GitHub authentication failed")
    );
  }
});

// server/routes/profileRoutes.ts
import path2 from "node:path";
import { Router as Router3 } from "express";

// server/routes/aiRoutes.ts
import { Router as Router2 } from "express";
import { GoogleGenAI, Type } from "@google/genai";

// server/db/savedPortfolios.ts
function stripRecord(value) {
  const copy = { ...value };
  delete copy["id"];
  delete copy["userId"];
  delete copy["createdAt"];
  delete copy["updatedAt"];
  delete copy["_id"];
  delete copy["__v"];
  return copy;
}
function toDetail(doc) {
  const content = doc["content"] || {};
  return {
    id: String(doc["_id"] ?? doc["id"] ?? ""),
    userId: String(doc["userId"] ?? ""),
    name: String(doc["name"] ?? ""),
    slug: String(doc["slug"] ?? ""),
    isPublished: Boolean(doc["isPublished"]),
    templateId: String(doc["templateId"] ?? "editorial"),
    language: doc["language"] === "ar" ? "ar" : "en",
    theme: doc["theme"] || {},
    sections: doc["sections"] || {},
    seo: doc["seo"] || {},
    content: {
      profile: content["profile"] || null,
      skills: content["skills"] || [],
      projects: content["projects"] || []
    },
    updatedAt: doc["updatedAt"] ? new Date(doc["updatedAt"]).toISOString() : ""
  };
}
function toSummary(doc) {
  return {
    id: doc.id,
    name: doc.name,
    slug: doc.slug,
    isPublished: doc.isPublished,
    templateId: doc.templateId,
    language: doc.language,
    updatedAt: doc.updatedAt
  };
}
async function slugTaken(slug) {
  const active = await repo.portfolios.findBySlug(slug);
  if (active) return true;
  if (!isMongoConnected()) return false;
  const saved = await SavedPortfolioModel.findOne({ slug }).lean();
  return Boolean(saved);
}
async function uniqueSlug(base) {
  const cleaned = slugify(base) || "portfolio";
  let candidate = cleaned;
  let counter = 2;
  while (await slugTaken(candidate)) {
    candidate = `${cleaned}-${counter}`;
    counter += 1;
  }
  return candidate;
}
async function workingSnapshot(userId) {
  const [profile, skills, projects, portfolio] = await Promise.all([
    repo.profiles.findByUserId(userId),
    repo.skills.listByUserId(userId),
    repo.projects.listByUserId(userId),
    repo.portfolios.findByUserId(userId)
  ]);
  return {
    portfolio,
    content: {
      profile: profile ? stripRecord(profile) : null,
      skills: skills.map((s) => stripRecord(s)),
      projects: projects.map((p) => stripRecord(p))
    }
  };
}
async function ensureSeeded(user) {
  if (!isMongoConnected()) return;
  const existing = await SavedPortfolioModel.countDocuments({ userId: user.id });
  if (existing > 0) return;
  const { portfolio, content } = await workingSnapshot(user.id);
  if (!portfolio) return;
  await SavedPortfolioModel.create({
    userId: user.id,
    name: "Portfolio 1",
    slug: portfolio.slug,
    isPublished: portfolio.isPublished,
    templateId: portfolio.templateId,
    language: "en",
    theme: portfolio.theme,
    sections: portfolio.sections,
    seo: portfolio.seo,
    content
  });
}
async function listSaved(user) {
  if (!isMongoConnected()) return [];
  const docs = await SavedPortfolioModel.find({ userId: user.id }).sort({ createdAt: 1 }).lean();
  return docs.map((doc) => toSummary(toDetail(doc)));
}
async function createSavedFromWorkingSet(user, options = {}) {
  if (!isMongoConnected()) return null;
  const { portfolio, content } = await workingSnapshot(user.id);
  if (!portfolio) return null;
  const count = await SavedPortfolioModel.countDocuments({ userId: user.id });
  const requestedName = (options.name || "").trim();
  const name = requestedName || (options.language === "ar" ? `\u0628\u0648\u0631\u062A\u0641\u0648\u0644\u064A\u0648 ${count + 1}` : `Portfolio ${count + 1}`);
  const slug = await uniqueSlug(`${portfolio.slug}-${count + 1}`);
  const doc = await SavedPortfolioModel.create({
    userId: user.id,
    name,
    slug,
    isPublished: options.published ?? false,
    templateId: portfolio.templateId,
    language: options.language === "ar" ? "ar" : "en",
    theme: portfolio.theme,
    sections: portfolio.sections,
    seo: portfolio.seo,
    content
  });
  return toSummary(toDetail(doc));
}
async function openSaved(user, id) {
  if (!isMongoConnected()) return null;
  let doc = null;
  try {
    doc = await SavedPortfolioModel.findOne({ _id: id, userId: user.id }).lean();
  } catch {
    return null;
  }
  if (!doc) return null;
  const detail = toDetail(doc);
  if (detail.content.profile) {
    await repo.profiles.upsert(user.id, detail.content.profile);
  }
  const currentSkills = await repo.skills.listByUserId(user.id);
  for (const skill of currentSkills) {
    await repo.skills.remove(skill.id, user.id);
  }
  for (const skill of detail.content.skills) {
    await repo.skills.create(user.id, skill);
  }
  const currentProjects = await repo.projects.listByUserId(user.id);
  for (const project of currentProjects) {
    await repo.projects.remove(project.id, user.id);
  }
  for (const project of detail.content.projects) {
    await repo.projects.create(user.id, project);
  }
  await repo.portfolios.upsert(user.id, {
    slug: detail.slug,
    isPublished: detail.isPublished,
    templateId: detail.templateId,
    theme: detail.theme,
    sections: detail.sections,
    seo: detail.seo
  });
  return toSummary(detail);
}
async function updateSavedLanguage(userId, slug, language) {
  if (!isMongoConnected()) return false;
  const result = await SavedPortfolioModel.updateOne(
    { userId, slug: slug.toLowerCase().trim() },
    { $set: { language: language === "ar" ? "ar" : "en" } }
  );
  return result.matchedCount > 0;
}
async function saveInto(user, id) {
  if (!isMongoConnected()) return null;
  let existing = null;
  try {
    existing = await SavedPortfolioModel.findOne({ _id: id, userId: user.id }).lean();
  } catch {
    return null;
  }
  if (!existing) return null;
  const { portfolio, content } = await workingSnapshot(user.id);
  if (!portfolio) return null;
  const updated = await SavedPortfolioModel.findByIdAndUpdate(
    id,
    {
      $set: {
        templateId: portfolio.templateId,
        theme: portfolio.theme,
        sections: portfolio.sections,
        seo: portfolio.seo,
        isPublished: portfolio.isPublished,
        content
      }
    },
    { new: true }
  ).lean();
  const doc = updated || existing;
  return toSummary(toDetail(doc));
}
async function deleteSaved(user, id, activeSlug) {
  if (!isMongoConnected()) {
    return { ok: false, status: 503, error: "Deleting portfolios needs the database connection." };
  }
  let doc = null;
  try {
    doc = await SavedPortfolioModel.findOne({ _id: id, userId: user.id }).lean();
  } catch {
    return { ok: false, status: 404, error: "Portfolio not found." };
  }
  if (!doc) return { ok: false, status: 404, error: "Portfolio not found." };
  const detail = toDetail(doc);
  if (detail.slug === activeSlug) {
    return { ok: false, status: 409, error: "Open another portfolio before deleting this one." };
  }
  await SavedPortfolioModel.deleteOne({ _id: id, userId: user.id });
  return { ok: true, status: 200 };
}
async function findSavedBySlug(slug) {
  if (!isMongoConnected()) return null;
  const normalized = slug.toLowerCase().trim();
  const doc = await SavedPortfolioModel.findOne({ slug: normalized }).lean();
  return doc ? toDetail(doc) : null;
}

// server/routes/aiRoutes.ts
var aiRouter = Router2();
var MAX_CV_BYTES = 8 * 1024 * 1024;
var ALLOWED_TEMPLATES = [
  "editorial",
  "obsidian",
  "bento",
  "monograph",
  "aurora",
  "slate",
  "terminal",
  "gallery"
];
var ALLOWED_FONTS = ["jakarta-dm", "fraunces-dm", "mono-jakarta"];
var ALLOWED_SKILL_LEVELS = ["Beginner", "Intermediate", "Advanced", "Expert"];
function getGeminiClient() {
  const apiKey = process.env["GEMINI_API_KEY"]?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "PortfolioGenie-App"
      },
      // The SDK retries a 503 five times by default with an exponential backoff that can
      // run past a minute, which is what used to swallow the whole 42-second budget before
      // the app ever saw the error. One attempt here; the plan below owns the timing and
      // moves to another model in about a second.
      retryOptions: { attempts: 1 }
    }
  });
}
var RETRYABLE_GEMINI_STATUSES = /* @__PURE__ */ new Set([429, 500, 502, 503, 504]);
var GEMINI_MODEL_FALLBACKS = {
  "gemini-3.5-flash": ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]
};
function geminiErrorStatus(err) {
  const direct = err?.status;
  if (typeof direct === "number") return direct;
  const message = err instanceof Error ? err.message : String(err ?? "");
  const match = message.match(/"code"\s*:\s*(\d{3})/);
  return match ? Number(match[1]) : void 0;
}
function isRetryableGeminiError(err) {
  const status = geminiErrorStatus(err);
  if (typeof status === "number" && RETRYABLE_GEMINI_STATUSES.has(status)) return true;
  const message = err instanceof Error ? err.message : String(err ?? "");
  return /UNAVAILABLE|overloaded|high demand|RESOURCE_EXHAUSTED|DEADLINE_EXCEEDED|ECONNRESET|ETIMEDOUT|fetch failed|socket hang up/i.test(
    message
  );
}
function isUnknownModelError(err) {
  if (geminiErrorStatus(err) === 404) return true;
  const message = err instanceof Error ? err.message : String(err ?? "");
  return /NOT_FOUND|is not found|not supported for|unsupported model|model.*does not exist/i.test(message);
}
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function parseAiJson(raw) {
  const text = (raw ?? "").trim();
  const unfenced = text.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try {
    const value = JSON.parse(unfenced || "{}");
    return value && typeof value === "object" ? value : {};
  } catch {
    throw new Error("AI_UNREADABLE_RESPONSE");
  }
}
var AI_BUDGET_MS = 42e3;
var AI_MIN_ATTEMPT_MS = 4e3;
var AI_FIRST_ATTEMPT_MS = 14e3;
var AI_FALLBACK_ATTEMPT_MS = 12e3;
function jitteredBackoffMs(attempt) {
  const base = Math.min(1800, 300 * 2 ** (attempt - 1));
  return base + Math.floor(Math.random() * 350);
}
function withDeadline(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("AI_TIMEOUT")), Math.max(ms, 1));
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}
async function generateContentWithRetry(ai, params, attempts = 6, budgetMs = AI_BUDGET_MS) {
  const deadline = Date.now() + budgetMs;
  const remaining = () => deadline - Date.now();
  const primaryModel = String(params["model"] ?? "");
  const ring = [primaryModel, ...GEMINI_MODEL_FALLBACKS[primaryModel] ?? []];
  const plan = Array.from({ length: Math.max(1, attempts) }, (_, index) => ring[index % ring.length]);
  let lastError = null;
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
      return await withDeadline(ai.models.generateContent({ ...params, model }), attemptBudget);
    } catch (err) {
      lastError = err;
      const timedOut = err instanceof Error && err.message === "AI_TIMEOUT";
      console.warn(
        `Gemini ${model} attempt ${index + 1}/${plan.length} failed (${timedOut ? "timeout" : geminiErrorStatus(err) ?? "unknown"})`
      );
      if (timedOut || isRetryableGeminiError(err)) continue;
      if (index > 0 && isUnknownModelError(err)) continue;
      throw err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Gemini request failed");
}
var TRANSLATE_LANG_NAMES = {
  en: "English",
  ar: "Arabic",
  fr: "French",
  de: "German",
  es: "Spanish",
  tr: "Turkish",
  ru: "Russian"
};
var WARM_LANGUAGES = ["fr", "de", "es", "tr", "ru"];
async function canonicalTranslationStrings(userId) {
  const [profile, projects] = await Promise.all([
    repo.profiles.findByUserId(userId),
    repo.projects.listByUserId(userId)
  ]);
  const strings = [];
  const add = (value) => {
    const trimmed = (value ?? "").trim();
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
    "Back",
    "Dashboard",
    "Get in Touch",
    "About",
    "Skills",
    "Certifications",
    "Projects",
    "Experience",
    "Education",
    "Contact",
    "View Selected Work",
    "About Me",
    "Engineering focus, background, and technical snapshot.",
    "Technical Capabilities",
    "All",
    "Languages",
    "Backend",
    "Frontend",
    "Database",
    "DevOps",
    "Tools",
    "Testing",
    "Protocols",
    "API",
    "Design",
    "Frameworks",
    "Beginner",
    "Intermediate",
    "Advanced",
    "Expert",
    "Certifications & Credentials",
    "View Certificate",
    "Selected Projects",
    "Case Study",
    "Let's build something together",
    "Available for full-time engineering roles, technical architecture consulting, and open-source collaboration.",
    "Send Email",
    "Built with PortfolioGenie",
    "Present",
    "Machine translation"
  ].forEach(add);
  const joined = strings.slice().sort().join("|");
  let hash = 2166136261;
  for (let i = 0; i < joined.length; i++) {
    hash ^= joined.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return { strings, hash: (hash >>> 0).toString(36) + "-" + joined.length.toString(36) };
}
async function warmTranslationsForUser(userId) {
  try {
    const portfolio = await repo.portfolios.findByUserId(userId);
    if (!portfolio || !portfolio.isPublished) return;
    const ai = getGeminiClient();
    if (!ai) return;
    const { strings, hash } = await canonicalTranslationStrings(userId);
    if (strings.length === 0) return;
    let cache = { ...portfolio.translationCache ?? {} };
    for (const lang of WARM_LANGUAGES) {
      try {
        const entry = cache[lang];
        const cached = entry && entry.hash === hash ? entry.map ?? {} : {};
        const missing = strings.filter((text) => !cached[text]);
        if (missing.length === 0) {
          if (!entry || entry.hash !== hash) {
            cache = { ...cache, [lang]: { hash, map: cached, updatedAt: (/* @__PURE__ */ new Date()).toISOString() } };
            await repo.portfolios.upsert(userId, { translationCache: cache });
          }
          continue;
        }
        const prompt = [
          "You translate portfolio copy.",
          "Translate every string of the JSON array into " + (TRANSLATE_LANG_NAMES[lang] ?? lang) + ".",
          "Return ONLY a JSON array of strings, same length, same order.",
          "Keep personal names, brand names, technology names, URLs and emails unchanged."
        ].join(" ");
        const response = await generateContentWithRetry(ai, {
          model: "gemini-3.5-flash",
          contents: [{ role: "user", parts: [{ text: prompt + "\n\n" + JSON.stringify(missing) }] }],
          config: { responseMimeType: "application/json", temperature: 0.2 }
        });
        const raw = typeof response.text === "string" ? response.text : "";
        let parsed = [];
        try {
          parsed = JSON.parse(raw);
        } catch {
          parsed = [];
        }
        const map = { ...cached };
        missing.forEach((text, index) => {
          const value = Array.isArray(parsed) ? parsed[index] : "";
          if (typeof value === "string" && value.trim()) map[text] = value;
        });
        cache = { ...cache, [lang]: { hash, map, updatedAt: (/* @__PURE__ */ new Date()).toISOString() } };
        await repo.portfolios.upsert(userId, { translationCache: cache });
      } catch (err) {
        console.error("Warm translation failed for", lang, err);
      }
    }
  } catch (err) {
    console.error("Warm translations error:", err);
  }
}
aiRouter.post("/api/translate", async (req, res) => {
  try {
    const body = req.body ?? {};
    const target = typeof body.target === "string" ? body.target.trim().toLowerCase() : "";
    const input = Array.isArray(body.texts) ? body.texts : [];
    if (!target || !TRANSLATE_LANG_NAMES[target]) {
      res.status(400).json({ error: "Unsupported target language." });
      return;
    }
    const texts = input.slice(0, 120).map((value) => String(value ?? "").slice(0, 2e3));
    if (texts.length === 0) {
      res.json({ translations: [] });
      return;
    }
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: "Translation is not configured." });
      return;
    }
    const prompt = [
      "You translate interface text and portfolio copy.",
      "Translate every string of the JSON array into " + TRANSLATE_LANG_NAMES[target] + ".",
      "Return ONLY a JSON array of strings with exactly the same number of items, in the same order.",
      "Keep personal names, brand names, product names, technology names, URLs, emails and numbers unchanged.",
      "Keep the meaning and tone. Never add explanations or notes."
    ].join(" ");
    const response = await generateContentWithRetry(ai, {
      model: "gemini-3.5-flash",
      contents: [{ role: "user", parts: [{ text: prompt + "\n\n" + JSON.stringify(texts) }] }],
      config: { responseMimeType: "application/json", temperature: 0.2 }
    });
    const raw = typeof response.text === "string" ? response.text : "";
    let parsed = [];
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = [];
    }
    const translations = Array.isArray(parsed) ? parsed.slice(0, texts.length).map((value) => typeof value === "string" ? value : "") : [];
    res.json({ translations });
  } catch (err) {
    console.error("Translation error:", err);
    res.status(502).json({ error: "Translation failed." });
  }
});
aiRouter.post("/api/ai/generate", requireAuth, async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: "GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets (or .env) to enable AI content generation.",
      missingKey: true
    });
    return;
  }
  try {
    const user = req.authUser;
    const { task, input } = req.body ?? {};
    const [profile, skills, projects] = await Promise.all([
      repo.profiles.findByUserId(user.id),
      repo.skills.listByUserId(user.id),
      repo.projects.listByUserId(user.id)
    ]);
    const skillNames = skills.map((s) => `${s.name} (${s.level})`).join(", ");
    const projectNames = projects.map((p) => p.title).join(", ");
    if (task === "about_me") {
      const tone = typeof input?.tone === "string" ? input.tone : "confident and concise";
      const targetRole = typeof input?.targetRole === "string" && input.targetRole.trim() ? input.targetRole.trim() : profile?.professionalTitle || "Full-Stack Developer";
      const notes = typeof input?.notes === "string" ? input.notes.trim() : "";
      const response = await generateContentWithRetry(ai, {
        model: "gemini-3.5-flash",
        contents: [
          `Developer Name: ${profile?.fullName || user.fullName}`,
          `Target Role: ${targetRole}`,
          `Skills: ${skillNames || "TypeScript, React, Node.js"}`,
          `Projects: ${projectNames || "Web applications and developer tools"}`,
          `Existing Bio: ${profile?.aboutMe || "None provided"}`,
          `Additional Highlights: ${notes || "None"}`,
          `Requested Tone: ${tone}`,
          "Write a crisp, human, first-person About Me bio (2 concise paragraphs, 90-140 words total) suitable for a senior developer portfolio. Avoid cliches like passionate rockstar or ninja."
        ].join("\n"),
        config: {
          systemInstruction: "You are a senior technical career editor. Write authentic, concrete, jargon-free developer portfolio copy."
        }
      });
      res.json({ result: (response.text ?? "").trim() });
      return;
    }
    if (task === "improve_project") {
      const title = typeof input?.title === "string" ? input.title.trim() : "";
      const description = typeof input?.description === "string" ? input.description.trim() : "";
      const technologies = typeof input?.technologies === "string" ? input.technologies.trim() : "";
      if (!title && !description) {
        res.status(400).json({ error: "Provide a project title or draft description to improve." });
        return;
      }
      const response = await generateContentWithRetry(ai, {
        model: "gemini-3.5-flash",
        contents: [
          `Project Title: ${title}`,
          `Technologies: ${technologies || "Not specified"}`,
          `Draft Description: ${description || "No draft yet\u2014write a strong engineering summary from the title and stack."}`,
          "Rewrite this into a sharp 2-3 sentence portfolio project summary highlighting technical architecture, user problem solved, and engineering craft."
        ].join("\n"),
        config: {
          systemInstruction: "You are a technical portfolio copywriter. Produce concise, factual engineering descriptions without marketing fluff."
        }
      });
      res.json({ result: (response.text ?? "").trim() });
      return;
    }
    if (task === "rewrite_experience") {
      const text = typeof input?.text === "string" ? input.text.trim() : "";
      const role = typeof input?.role === "string" ? input.role.trim() : "";
      if (!text) {
        res.status(400).json({ error: "Enter draft text to rewrite." });
        return;
      }
      const response = await generateContentWithRetry(ai, {
        model: "gemini-3.5-flash",
        contents: [
          `Context Role/Section: ${role || "Software Engineering Experience"}`,
          `Draft Text: ${text}`,
          "Rewrite this into crisp, active-voice professional prose suitable for a developer portfolio (max 90 words)."
        ].join("\n"),
        config: {
          systemInstruction: "You are a concise technical editor. Keep claims grounded in the provided draft."
        }
      });
      res.json({ result: (response.text ?? "").trim() });
      return;
    }
    if (task === "suggest_skills") {
      const targetRole = typeof input?.targetRole === "string" && input.targetRole.trim() ? input.targetRole.trim() : profile?.professionalTitle || "Full-Stack Software Engineer";
      const response = await generateContentWithRetry(ai, {
        model: "gemini-3.5-flash",
        contents: [
          `Target Role: ${targetRole}`,
          `Current Skills: ${skillNames || "None listed yet"}`,
          `Projects: ${projectNames || "None listed yet"}`,
          "Suggest 6 relevant complementary technical skills that strengthen this developer profile without duplicating skills already listed."
        ].join("\n"),
        config: {
          responseMimeType: "application/json",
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
                    reason: { type: Type.STRING }
                  }
                }
              }
            }
          }
        }
      });
      const parsed = JSON.parse((response.text ?? '{"suggestions":[]}').trim());
      res.json({ suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions : [] });
      return;
    }
    if (task === "seo_metadata") {
      const focus = typeof input?.focus === "string" ? input.focus.trim() : "";
      const response = await generateContentWithRetry(ai, {
        model: "gemini-3.5-flash",
        contents: [
          `Name: ${profile?.fullName || user.fullName}`,
          `Title: ${profile?.professionalTitle || "Software Developer"}`,
          `Location: ${profile?.location || "Remote"}`,
          `About: ${profile?.aboutMe || ""}`,
          `Skills: ${skillNames}`,
          `Projects: ${projectNames}`,
          `Focus Keywords: ${focus}`,
          "Generate SEO-friendly portfolio metadata: a compelling page title (under 65 chars), meta description (120-155 chars), and 6-8 search keywords."
        ].join("\n"),
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              description: { type: Type.STRING },
              keywords: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              }
            }
          }
        }
      });
      const parsed = JSON.parse((response.text ?? "{}").trim());
      res.json({
        seo: {
          title: typeof parsed.title === "string" ? parsed.title : "",
          description: typeof parsed.description === "string" ? parsed.description : "",
          keywords: Array.isArray(parsed.keywords) ? parsed.keywords : []
        }
      });
      return;
    }
    res.status(400).json({ error: "Unsupported generation task requested." });
  } catch (err) {
    console.error("Gemini AI error:", err);
    const message = err instanceof Error ? err.message : "Generation failed";
    if (message.includes("API_KEY_INVALID") || message.includes("PERMISSION_DENIED")) {
      res.status(403).json({
        error: "The generation service is not configured correctly. Please check GEMINI_API_KEY in the server environment."
      });
      return;
    }
    if (message.includes("RESOURCE_EXHAUSTED")) {
      res.status(429).json({ error: "The generation service is at capacity. Please try again shortly." });
      return;
    }
    if (message === "AI_TIMEOUT") {
      res.status(503).json({
        error: "The writing assistant took too long to answer. Nothing you typed was lost - press Generate again.",
        retryable: true
      });
      return;
    }
    if (geminiErrorStatus(err) === 503 || /UNAVAILABLE|high demand|overloaded/i.test(message)) {
      res.status(503).json({
        error: "The writing assistant is busy right now. Nothing you typed was lost - press Generate again in a few seconds.",
        retryable: true
      });
      return;
    }
    res.status(500).json({ error: `Generation failed: ${message}` });
  }
});
function normalizeCvMimeType(mimeType, fileName) {
  const mime = typeof mimeType === "string" ? mimeType.toLowerCase().trim() : "";
  const name = typeof fileName === "string" ? fileName.toLowerCase().trim() : "";
  if (mime === "application/pdf" || name.endsWith(".pdf")) return "application/pdf";
  if (mime === "text/markdown" || name.endsWith(".md")) return "text/markdown";
  if (mime === "text/plain" || name.endsWith(".txt")) return "text/plain";
  if (mime === "image/png") return "image/png";
  if (mime === "image/jpeg" || mime === "image/jpg") return "image/jpeg";
  if (mime === "image/webp") return "image/webp";
  return "";
}
function normalizeSkillLevel(level) {
  if (typeof level === "string") {
    const found = ALLOWED_SKILL_LEVELS.find((l) => l.toLowerCase() === level.trim().toLowerCase());
    if (found) return found;
  }
  return "Intermediate";
}
function normalizeSocialUrl(raw, kind) {
  if (typeof raw !== "string") return "";
  let trimmed = raw.trim();
  if (!trimmed) return "";
  if (!/^https?:\/\//i.test(trimmed)) {
    if (kind === "github" && !trimmed.includes(".")) {
      trimmed = `https://github.com/${trimmed.replace(/^@/, "")}`;
    } else if (kind === "x" && !trimmed.includes(".")) {
      trimmed = `https://x.com/${trimmed.replace(/^@/, "")}`;
    } else if (kind === "linkedin" && !trimmed.includes(".")) {
      trimmed = `https://linkedin.com/in/${trimmed.replace(/^@/, "")}`;
    } else {
      trimmed = `https://${trimmed}`;
    }
  }
  return sanitizeUrl(trimmed);
}
aiRouter.post("/api/ai/generate-portfolio", requireAuth, async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: "GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets (or .env) to enable portfolio generation.",
      missingKey: true
    });
    return;
  }
  try {
    const user = req.authUser;
    await ensureUserWorkspace(user);
    try {
      await ensureSeeded(user);
    } catch (seedErr) {
      console.error("Seeding the saved portfolios failed:", seedErr);
    }
    const body = req.body ?? {};
    const cvFile = body.cvFile;
    const avatarFile = body.avatarFile;
    const cvTextInput = typeof body.cvText === "string" ? body.cvText.trim().slice(0, 3e4) : "";
    const targetRole = typeof body.targetRole === "string" ? body.targetRole.trim().slice(0, 140) : "";
    const preferredTemplateRaw = typeof body.preferredTemplate === "string" ? body.preferredTemplate.trim() : "auto";
    const autoPublish = typeof body.autoPublish === "boolean" ? body.autoPublish : void 0;
    let cvInlinePart = null;
    let cvDecodedText = "";
    if (cvFile && typeof cvFile === "object" && typeof cvFile.dataBase64 === "string" && cvFile.dataBase64.trim()) {
      const normalizedCvMime = normalizeCvMimeType(cvFile.mimeType, cvFile.name);
      if (!normalizedCvMime) {
        res.status(400).json({
          error: "Unsupported CV file format. Please upload a PDF, TXT, Markdown (.md), or PNG/JPG/WebP image."
        });
        return;
      }
      const cleanCvBase64 = cvFile.dataBase64.replace(/^data:[^;]+;base64,/i, "").trim();
      const cvBuffer = Buffer.from(cleanCvBase64, "base64");
      if (cvBuffer.length === 0 || cvBuffer.length > MAX_CV_BYTES) {
        res.status(400).json({ error: "CV file must be under 8 MB." });
        return;
      }
      if (normalizedCvMime === "text/plain" || normalizedCvMime === "text/markdown") {
        cvDecodedText = cvBuffer.toString("utf8").slice(0, 4e4);
      } else {
        cvInlinePart = {
          inlineData: {
            mimeType: normalizedCvMime,
            data: cleanCvBase64
          }
        };
      }
    }
    const [existingProfile, existingSkills, existingProjects, existingPortfolio] = await Promise.all([
      repo.profiles.findByUserId(user.id),
      repo.skills.listByUserId(user.id),
      repo.projects.listByUserId(user.id),
      repo.portfolios.findByUserId(user.id)
    ]);
    let finalAvatarUrl = sanitizeUrl(body.avatarUrl) || existingProfile?.avatarUrl || user.avatarUrl || "";
    if (avatarFile && typeof avatarFile === "object" && typeof avatarFile.mimeType === "string" && typeof avatarFile.dataBase64 === "string" && avatarFile.dataBase64.trim()) {
      try {
        finalAvatarUrl = await saveAvatarFromBase64(user, avatarFile.mimeType, avatarFile.dataBase64);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : "Invalid profile photo upload."
        });
        return;
      }
    }
    const githubHandle = user.githubIntegrationUsername || user.githubUsername || "";
    const accountSummary = [
      `Account Full Name: ${existingProfile?.fullName || user.fullName || "Developer"}`,
      `Account Email: ${existingProfile?.email || user.email}`,
      `Linked GitHub Username: ${githubHandle || "Not linked"}`,
      `Existing Profile Title: ${existingProfile?.professionalTitle || "Not set"}`,
      `Existing Location: ${existingProfile?.location || "Not set"}`,
      `Existing Phone: ${existingProfile?.phone || "Not set"}`,
      `Existing Bio: ${existingProfile?.aboutMe || "None"}`,
      `Existing Social Links: ${JSON.stringify(existingProfile?.socialLinks || {})}`,
      `Existing Experience Count: ${existingProfile?.experience?.length || 0}`,
      existingProfile?.experience?.length ? `Existing Experience: ${JSON.stringify(existingProfile.experience)}` : "",
      `Existing Education Count: ${existingProfile?.education?.length || 0}`,
      existingProfile?.education?.length ? `Existing Education: ${JSON.stringify(existingProfile.education)}` : "",
      `Existing Certifications Count: ${existingProfile?.certifications?.length || 0}`,
      existingProfile?.certifications?.length ? `Existing Certifications: ${JSON.stringify(existingProfile.certifications)}` : "",
      `Existing Skills: ${existingSkills.map((s) => `${s.name} (${s.category}, ${s.level})`).join("; ") || "None"}`,
      `Existing Projects: ${existingProjects.map(
        (p) => `${p.title} [${p.technologies.join(", ")}]${p.githubUrl ? ` (${p.githubUrl})` : ""}: ${p.description}`
      ).join(" | ") || "None"}`,
      targetRole ? `Requested Target Role Focus: ${targetRole}` : "",
      cvTextInput ? `Additional CV / Notes Provided by User:
${cvTextInput}` : "",
      cvDecodedText ? `Uploaded CV Text Content:
${cvDecodedText}` : ""
    ].filter(Boolean).join("\n\n");
    const promptParts = [
      {
        text: [
          "You are PortfolioGenie AI, an expert developer portfolio architect.",
          "Analyze ALL provided sources below \u2014 the attached CV/resume document (if present), any pasted CV/notes, and the user\u2019s existing account/GitHub/profile data \u2014 and synthesize a complete, cohesive, publication-ready developer portfolio.",
          "Rules:",
          "1. Stay truthful to facts in the CV and existing account data. Never invent fake employers, universities, or metrics.",
          "2. If the CV contains richer details (bio, title, location, phone, social links, work history, education, certifications, skills, projects), extract and polish all of them into clean, active-voice portfolio copy.",
          "3. Merge existing account projects/skills cleanly without losing existing GitHub links.",
          "4. Keep About Me crisp and authentic (2 short paragraphs, 80-140 words, first person, no fluff or buzzwords like rockstar/ninja).",
          "5. CRITICAL: Separate professional certifications, licenses, and accredited training credentials (e.g., CCNA, CCNP, CompTIA Network+/Security+, AWS Certified, Microsoft Azure, Google Cloud, Cisco, Oracle, DEPI Certificate, Coursera/Udacity Nanodegree) into the `certifications` array \u2014 NEVER put certifications inside `skills`.",
          '6. Keep `skills` focused on concrete technical skills, languages, frameworks, protocols, and tools (aim for crisp concise names like "TypeScript", "React", "OSPF & Routing", "Docker").',
          '7. Recommend the best template among: "editorial" (clean magazine serif/sans), "obsidian" (dark systems engineer), "bento" (modular grid), "monograph" (technical typography), "aurora" (dark gradient, soft glow), "slate" (calm minimal light), "terminal" (dark monospace engineer), or "gallery" (light, image-forward cards), plus a tasteful hex accent color (e.g. #2563EB, #0F766E, #7C3AED, #E11D48, #D97706).',
          "",
          "--- ACCOUNT & INPUT CONTEXT ---",
          accountSummary
        ].join("\n")
      }
    ];
    if (cvInlinePart) {
      promptParts.push(cvInlinePart);
    }
    const response = await generateContentWithRetry(ai, {
      model: "gemini-3.5-flash",
      contents: [{ role: "user", parts: promptParts }],
      config: {
        systemInstruction: "Return strictly valid JSON matching the requested schema. Extract every real experience, education, skill, and project entry available from the CV and account context.",
        responseMimeType: "application/json",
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
                website: { type: Type.STRING }
              }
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
                  description: { type: Type.STRING }
                }
              }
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
                  description: { type: Type.STRING }
                }
              }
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
                  credentialUrl: { type: Type.STRING }
                }
              }
            },
            skills: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  category: { type: Type.STRING },
                  level: { type: Type.STRING }
                }
              }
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
                    items: { type: Type.STRING }
                  },
                  githubUrl: { type: Type.STRING },
                  liveUrl: { type: Type.STRING },
                  featured: { type: Type.BOOLEAN }
                }
              }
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
                  items: { type: Type.STRING }
                }
              }
            }
          }
        }
      }
    });
    const parsed = parseAiJson(response.text);
    const resolvedFullName = typeof parsed["fullName"] === "string" && parsed["fullName"].trim().slice(0, 100) || existingProfile?.fullName || user.fullName || "Developer";
    const resolvedTitle = typeof parsed["professionalTitle"] === "string" && parsed["professionalTitle"].trim().slice(0, 140) || targetRole || existingProfile?.professionalTitle || "Software Developer";
    const resolvedAbout = typeof parsed["aboutMe"] === "string" && parsed["aboutMe"].trim().slice(0, 4e3) || existingProfile?.aboutMe || "";
    const resolvedEmail = typeof parsed["email"] === "string" && parsed["email"].trim().slice(0, 140) || existingProfile?.email || user.email;
    const resolvedPhone = typeof parsed["phone"] === "string" && parsed["phone"].trim().slice(0, 40) || existingProfile?.phone || "";
    const resolvedLocation = typeof parsed["location"] === "string" && parsed["location"].trim().slice(0, 120) || existingProfile?.location || "";
    const rawSocial = parsed["socialLinks"] || {};
    const mergedSocialLinks = {
      github: normalizeSocialUrl(rawSocial["github"], "github") || existingProfile?.socialLinks.github || (githubHandle ? `https://github.com/${githubHandle}` : ""),
      linkedin: normalizeSocialUrl(rawSocial["linkedin"], "linkedin") || existingProfile?.socialLinks.linkedin || "",
      x: normalizeSocialUrl(rawSocial["x"], "x") || existingProfile?.socialLinks.x || "",
      website: normalizeSocialUrl(rawSocial["website"], "website") || existingProfile?.socialLinks.website || ""
    };
    const nowTs = Date.now();
    const aiExperience = Array.isArray(parsed["experience"]) ? parsed["experience"].filter((e) => Boolean(e && typeof e === "object")).slice(0, 15).map((e, idx) => ({
      id: `exp_${nowTs}_${idx}`,
      company: String(e["company"] ?? "").trim().slice(0, 140),
      role: String(e["role"] ?? "").trim().slice(0, 140),
      location: String(e["location"] ?? "").trim().slice(0, 100),
      startDate: String(e["startDate"] ?? "").trim().slice(0, 30),
      endDate: String(e["endDate"] ?? "").trim().slice(0, 30),
      current: Boolean(e["current"]),
      description: String(e["description"] ?? "").trim().slice(0, 1500)
    })).filter((e) => e.company || e.role) : [];
    const mergedExperience = [...aiExperience];
    const expKeys = new Set(aiExperience.map((e) => `${e.company.toLowerCase()}::${e.role.toLowerCase()}`));
    for (const oldExp of existingProfile?.experience || []) {
      const key = `${oldExp.company.toLowerCase()}::${oldExp.role.toLowerCase()}`;
      if (!expKeys.has(key)) {
        mergedExperience.push(oldExp);
        expKeys.add(key);
      }
    }
    const aiEducation = Array.isArray(parsed["education"]) ? parsed["education"].filter((e) => Boolean(e && typeof e === "object")).slice(0, 15).map((e, idx) => ({
      id: `edu_${nowTs}_${idx}`,
      institution: String(e["institution"] ?? "").trim().slice(0, 140),
      degree: String(e["degree"] ?? "").trim().slice(0, 140),
      field: String(e["field"] ?? "").trim().slice(0, 140),
      startYear: String(e["startYear"] ?? "").trim().slice(0, 20),
      endYear: String(e["endYear"] ?? "").trim().slice(0, 20),
      description: String(e["description"] ?? "").trim().slice(0, 800)
    })).filter((e) => e.institution || e.degree) : [];
    const mergedEducation = [...aiEducation];
    const eduKeys = new Set(aiEducation.map((e) => `${e.institution.toLowerCase()}::${e.degree.toLowerCase()}`));
    for (const oldEdu of existingProfile?.education || []) {
      const key = `${oldEdu.institution.toLowerCase()}::${oldEdu.degree.toLowerCase()}`;
      if (!eduKeys.has(key)) {
        mergedEducation.push(oldEdu);
        eduKeys.add(key);
      }
    }
    const existingCertByName = new Map(
      (existingProfile?.certifications || []).map((c) => [c.name.trim().toLowerCase(), c])
    );
    const aiCertifications = Array.isArray(parsed["certifications"]) ? parsed["certifications"].filter((c) => Boolean(c && typeof c === "object")).slice(0, 20).map((c, idx) => {
      const name = String(c["name"] ?? "").trim().slice(0, 160);
      const existing = existingCertByName.get(name.toLowerCase());
      return {
        id: existing?.id || `cert_${nowTs}_${idx}`,
        name,
        issuer: String(c["issuer"] ?? existing?.issuer ?? "").trim().slice(0, 140),
        issueDate: String(c["issueDate"] ?? existing?.issueDate ?? "").trim().slice(0, 40),
        credentialId: String(c["credentialId"] ?? existing?.credentialId ?? "").trim().slice(0, 100),
        credentialUrl: normalizeSocialUrl(c["credentialUrl"], "website") || existing?.credentialUrl || "",
        certificateFileUrl: existing?.certificateFileUrl || ""
      };
    }).filter((c) => c.name) : [];
    const mergedCertifications = [...aiCertifications];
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
      certifications: mergedCertifications
    });
    await repo.users.update(user.id, {
      fullName: resolvedFullName,
      avatarUrl: finalAvatarUrl || user.avatarUrl
    });
    const existingSkillNames = new Set(existingSkills.map((s) => s.name.trim().toLowerCase()));
    let skillsAdded = 0;
    let skillOrder = existingSkills.length;
    if (Array.isArray(parsed["skills"])) {
      for (const rawSkill of parsed["skills"].slice(0, 30)) {
        if (!rawSkill || typeof rawSkill !== "object") continue;
        const item = rawSkill;
        const name = String(item["name"] ?? "").trim().slice(0, 80);
        if (!name || existingSkillNames.has(name.toLowerCase())) continue;
        existingSkillNames.add(name.toLowerCase());
        await repo.skills.create(user.id, {
          name,
          category: String(item["category"] ?? "Core Stack").trim().slice(0, 60) || "Core Stack",
          level: normalizeSkillLevel(item["level"]),
          order: skillOrder++
        });
        skillsAdded += 1;
      }
    }
    const existingProjectTitles = new Set(existingProjects.map((p) => p.title.trim().toLowerCase()));
    let projectsAdded = 0;
    let projectOrder = existingProjects.length;
    if (Array.isArray(parsed["projects"])) {
      for (const rawProj of parsed["projects"].slice(0, 12)) {
        if (!rawProj || typeof rawProj !== "object") continue;
        const item = rawProj;
        const title = String(item["title"] ?? "").trim().slice(0, 120);
        if (!title || existingProjectTitles.has(title.toLowerCase())) continue;
        existingProjectTitles.add(title.toLowerCase());
        const techs = Array.isArray(item["technologies"]) ? item["technologies"].map((t) => String(t).trim()).filter(Boolean).slice(0, 12) : [];
        await repo.projects.create(user.id, {
          title,
          description: String(item["description"] ?? "").trim().slice(0, 1500),
          technologies: techs,
          imageUrl: "",
          githubUrl: normalizeSocialUrl(item["githubUrl"], "github"),
          liveUrl: normalizeSocialUrl(item["liveUrl"], "website"),
          featured: Boolean(item["featured"] ?? projectsAdded < 3),
          source: "manual",
          order: projectOrder++
        });
        projectsAdded += 1;
      }
    }
    const chosenTemplate = ALLOWED_TEMPLATES.includes(preferredTemplateRaw) ? preferredTemplateRaw : ALLOWED_TEMPLATES.includes(parsed["recommendedTemplate"]) ? parsed["recommendedTemplate"] : existingPortfolio?.templateId || "editorial";
    const rawAccent = typeof parsed["recommendedAccentColor"] === "string" ? parsed["recommendedAccentColor"].trim() : "";
    const accentColor = /^#[0-9a-fA-F]{6}$/.test(rawAccent) ? rawAccent : existingPortfolio?.theme.primaryColor || "#2563EB";
    const rawSeo = parsed["seo"] || {};
    const seoTitle = typeof rawSeo["title"] === "string" && rawSeo["title"].trim().slice(0, 80) || `${resolvedFullName} \u2014 ${resolvedTitle}`;
    const seoDescription = typeof rawSeo["description"] === "string" && rawSeo["description"].trim().slice(0, 180) || `Developer portfolio and engineering projects by ${resolvedFullName}.`;
    const seoKeywords = Array.isArray(rawSeo["keywords"]) ? rawSeo["keywords"].map((k) => String(k).trim()).filter(Boolean).slice(0, 10) : existingPortfolio?.seo.keywords || ["Software Developer", "Portfolio"];
    const updatedPortfolio = await repo.portfolios.upsert(user.id, {
      templateId: chosenTemplate,
      isPublished: typeof autoPublish === "boolean" ? autoPublish : existingPortfolio?.isPublished ?? false,
      theme: {
        primaryColor: accentColor,
        // A new portfolio starts with its own template's look instead of inheriting the
        // previous design's background, so saved portfolios stay visibly different.
        backgroundMode: chosenTemplate === "obsidian" ? "dark" : "light",
        fontPairing: existingPortfolio?.theme.fontPairing || "jakarta-dm",
        layoutDensity: existingPortfolio?.theme.layoutDensity || "comfortable"
      },
      seo: {
        title: seoTitle,
        description: seoDescription,
        keywords: seoKeywords
      }
    });
    const [updatedSkills, updatedProjects] = await Promise.all([
      repo.skills.listByUserId(user.id),
      repo.projects.listByUserId(user.id)
    ]);
    let savedSlug = "";
    try {
      const savedCopy = await createSavedFromWorkingSet(user, {
        published: updatedPortfolio.isPublished,
        language: body.language === "ar" ? "ar" : "en"
      });
      if (savedCopy) {
        savedSlug = savedCopy.slug;
        await repo.portfolios.upsert(user.id, { slug: savedCopy.slug });
      }
    } catch (savedErr) {
      console.error("Saving the generated portfolio failed:", savedErr);
    }
    res.json({
      savedSlug,
      profile: updatedProfile,
      skills: updatedSkills,
      projects: updatedProjects,
      portfolio: updatedPortfolio,
      projectsNeedingImages: updatedProjects.filter((p) => !p.imageUrl).map((p) => ({ id: p.id, title: p.title })),
      stats: {
        skillsAdded,
        projectsAdded,
        experienceCount: mergedExperience.length,
        educationCount: mergedEducation.length,
        certificationsCount: mergedCertifications.length
      }
    });
  } catch (err) {
    console.error("Portfolio generation error:", err);
    const message = err instanceof Error ? err.message : "Portfolio generation failed";
    if (message.includes("API_KEY_INVALID") || message.includes("PERMISSION_DENIED")) {
      res.status(403).json({
        error: "The generation service is not configured correctly. Please check GEMINI_API_KEY in the server environment."
      });
      return;
    }
    if (message.includes("RESOURCE_EXHAUSTED")) {
      res.status(429).json({ error: "The generation service is at capacity. Please try again shortly." });
      return;
    }
    if (message === "AI_UNREADABLE_RESPONSE") {
      res.status(502).json({
        error: "The generated portfolio could not be read. Please press Generate Portfolio again."
      });
      return;
    }
    if (message === "AI_TIMEOUT") {
      res.status(503).json({
        error: "The writing assistant took too long to answer. Nothing you typed was lost - press Generate again.",
        retryable: true
      });
      return;
    }
    if (geminiErrorStatus(err) === 503 || /UNAVAILABLE|high demand|overloaded/i.test(message)) {
      res.status(503).json({
        error: "Gemini is briefly overloaded right now. Your CV was kept - press Generate Portfolio again in a few seconds.",
        retryable: true
      });
      return;
    }
    res.status(500).json({ error: `Portfolio generation failed: ${message}` });
  }
});
aiRouter.post("/api/ai/portfolio-chat", requireAuth, async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: "GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets (or .env) to use the AI Portfolio Copilot.",
      missingKey: true
    });
    return;
  }
  try {
    const user = req.authUser;
    await ensureUserWorkspace(user);
    const body = req.body ?? {};
    const message = typeof body.message === "string" ? body.message.trim().slice(0, 4e3) : "";
    if (!message) {
      res.status(400).json({ error: "Please write a message for the portfolio assistant." });
      return;
    }
    const history = Array.isArray(body.history) ? body.history.filter(
      (h) => Boolean(h && typeof h === "object" && typeof h["text"] === "string")
    ).slice(-10) : [];
    const [profile, skills, projects, portfolio] = await Promise.all([
      repo.profiles.findByUserId(user.id),
      repo.skills.listByUserId(user.id),
      repo.projects.listByUserId(user.id),
      repo.portfolios.findByUserId(user.id)
    ]);
    const contextSnapshot = {
      profile: profile ? {
        fullName: profile.fullName,
        professionalTitle: profile.professionalTitle,
        aboutMe: profile.aboutMe,
        email: profile.email,
        phone: profile.phone,
        location: profile.location,
        socialLinks: profile.socialLinks,
        experience: profile.experience,
        education: profile.education,
        certifications: profile.certifications || []
      } : null,
      skills: skills.map((s) => ({ name: s.name, category: s.category, level: s.level })),
      projects: projects.map((p) => ({
        title: p.title,
        description: p.description,
        technologies: p.technologies,
        githubUrl: p.githubUrl,
        liveUrl: p.liveUrl,
        featured: p.featured
      })),
      portfolio: portfolio ? {
        slug: portfolio.slug,
        isPublished: portfolio.isPublished,
        templateId: portfolio.templateId,
        theme: portfolio.theme,
        sections: portfolio.sections
      } : null
    };
    const transcript = history.map((h) => `${h.role === "model" ? "Assistant" : "User"}: ${h.text}`).join("\n");
    const response = await generateContentWithRetry(ai, {
      model: "gemini-3.5-flash",
      contents: [
        "You are the interactive AI Portfolio Copilot inside PortfolioGenie.",
        "The user is chatting with you right alongside their live portfolio preview to edit, improve, organize, or customize their portfolio.",
        "Capabilities:",
        "- Reply naturally in the same language the user used (Arabic if they write in Arabic, English if in English).",
        "- Whenever the user asks to change, rewrite, add, remove, move, publish, or restyle something in their portfolio, populate the `mutations` object so the backend applies the changes immediately to their live database and refreshes the preview.",
        "- If the user mentions a certification (like CCNA, AWS, DEPI, CompTIA) or asks to move a certification out of Skills into Certifications, add it to `mutations.addCertifications` (and remove it from `mutations.removeSkillNames`), AND if that certification does not yet have an uploaded certificate file (`certificateFileUrl` is empty), include its name in `needsCertificateUploadFor` and politely ask the user to upload the certificate PDF or image using the upload button below.",
        "- Projects must show a real screenshot or preview image, never a blank card. Whenever a project in the portfolio has no `imageUrl`, include its exact title in `needsProjectImageFor` and ask the user, in their own language, to upload an image with the button below (for Arabic something like: \u0644\u0648 \u0639\u0646\u062F\u0643 \u0635\u0648\u0631\u0629 \u0644\u0644\u0645\u0634\u0631\u0648\u0639 \u062F\u0647 \u0627\u0631\u0641\u0639\u0647\u0627). If they say they have none, reassure them it is fine to continue without it and never block the rest of the work.",
        "- Only include fields inside `mutations` that actually need to change. Leave unrelated fields empty/omitted.",
        "",
        "--- CURRENT PORTFOLIO STATE ---",
        JSON.stringify(contextSnapshot),
        "",
        transcript ? `--- RECENT CHAT ---
${transcript}
` : "",
        `User Request: ${message}`
      ].filter(Boolean).join("\n"),
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: { type: Type.STRING },
            needsCertificateUploadFor: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            needsProjectImageFor: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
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
                    location: { type: Type.STRING }
                  }
                },
                addSkills: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      category: { type: Type.STRING },
                      level: { type: Type.STRING }
                    }
                  }
                },
                removeSkillNames: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING }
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
                      credentialUrl: { type: Type.STRING }
                    }
                  }
                },
                removeCertificationNames: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING }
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
                        items: { type: Type.STRING }
                      },
                      githubUrl: { type: Type.STRING },
                      liveUrl: { type: Type.STRING },
                      featured: { type: Type.BOOLEAN }
                    }
                  }
                },
                removeProjectTitles: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING }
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
                    showContact: { type: Type.BOOLEAN }
                  }
                }
              }
            }
          }
        }
      }
    });
    const parsed = JSON.parse((response.text ?? "{}").trim());
    const reply = typeof parsed["reply"] === "string" && parsed["reply"].trim() ? parsed["reply"].trim() : "\u062A\u0645 \u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0628\u0648\u0631\u062A\u0641\u0648\u0644\u064A\u0648 \u0648\u0641\u0642 \u0637\u0644\u0628\u0643.";
    const needsCertificateUploadFor = Array.isArray(parsed["needsCertificateUploadFor"]) ? parsed["needsCertificateUploadFor"].map((s) => String(s).trim()).filter(Boolean) : [];
    const needsProjectImageFor = Array.isArray(parsed["needsProjectImageFor"]) ? parsed["needsProjectImageFor"].map((s) => String(s).trim()).filter(Boolean) : [];
    const mutations = parsed["mutations"] || {};
    const appliedChanges = [];
    const currentProfile = await repo.profiles.findByUserId(user.id);
    const profilePatchRaw = mutations["profilePatch"] || {};
    const nextProfileFields = {};
    if (typeof profilePatchRaw["fullName"] === "string" && profilePatchRaw["fullName"].trim()) {
      nextProfileFields["fullName"] = profilePatchRaw["fullName"].trim().slice(0, 100);
      appliedChanges.push("Updated name");
    }
    if (typeof profilePatchRaw["professionalTitle"] === "string" && profilePatchRaw["professionalTitle"].trim()) {
      nextProfileFields["professionalTitle"] = profilePatchRaw["professionalTitle"].trim().slice(0, 140);
      appliedChanges.push("Updated title");
    }
    if (typeof profilePatchRaw["aboutMe"] === "string" && profilePatchRaw["aboutMe"].trim()) {
      nextProfileFields["aboutMe"] = profilePatchRaw["aboutMe"].trim().slice(0, 4e3);
      appliedChanges.push("Updated About section");
    }
    if (typeof profilePatchRaw["location"] === "string" && profilePatchRaw["location"].trim()) {
      nextProfileFields["location"] = profilePatchRaw["location"].trim().slice(0, 120);
      appliedChanges.push("Updated location");
    }
    if (typeof profilePatchRaw["phone"] === "string") {
      const cleaned = profilePatchRaw["phone"].trim().slice(0, 40);
      if (cleaned && cleaned !== currentProfile.phone) {
        nextProfileFields["phone"] = cleaned;
        appliedChanges.push("Updated phone");
      }
    }
    if (typeof profilePatchRaw["email"] === "string" && profilePatchRaw["email"].trim()) {
      nextProfileFields["email"] = profilePatchRaw["email"].trim().slice(0, 140);
      appliedChanges.push("Updated email");
    }
    let nextCertifications = [...currentProfile.certifications || []];
    if (Array.isArray(mutations["removeCertificationNames"]) && mutations["removeCertificationNames"].length > 0) {
      const toRemove = new Set(
        mutations["removeCertificationNames"].map((n) => String(n).trim().toLowerCase())
      );
      const before = nextCertifications.length;
      nextCertifications = nextCertifications.filter((c) => !toRemove.has(c.name.trim().toLowerCase()));
      if (nextCertifications.length !== before) {
        nextProfileFields["certifications"] = nextCertifications;
        appliedChanges.push("Removed certification");
      }
    }
    if (Array.isArray(mutations["addCertifications"]) && mutations["addCertifications"].length > 0) {
      const existingNames = new Set(nextCertifications.map((c) => c.name.trim().toLowerCase()));
      let addedCount = 0;
      for (const rawCert of mutations["addCertifications"]) {
        if (!rawCert || typeof rawCert !== "object") continue;
        const item = rawCert;
        const name = String(item["name"] ?? "").trim().slice(0, 160);
        if (!name || existingNames.has(name.toLowerCase())) continue;
        existingNames.add(name.toLowerCase());
        nextCertifications.push({
          id: `cert_${Date.now()}_${addedCount}`,
          name,
          issuer: String(item["issuer"] ?? "").trim().slice(0, 140),
          issueDate: String(item["issueDate"] ?? "").trim().slice(0, 40),
          credentialId: String(item["credentialId"] ?? "").trim().slice(0, 100),
          credentialUrl: normalizeSocialUrl(item["credentialUrl"], "website"),
          certificateFileUrl: ""
        });
        addedCount += 1;
      }
      if (addedCount > 0) {
        nextProfileFields["certifications"] = nextCertifications;
        appliedChanges.push(`Added ${addedCount} certification${addedCount > 1 ? "s" : ""}`);
      }
    }
    if (Object.keys(nextProfileFields).length > 0) {
      await repo.profiles.upsert(user.id, nextProfileFields);
    }
    if (Array.isArray(mutations["removeSkillNames"]) && mutations["removeSkillNames"].length > 0) {
      const toRemove = new Set(mutations["removeSkillNames"].map((s) => String(s).trim().toLowerCase()));
      for (const sk of skills) {
        if (toRemove.has(sk.name.trim().toLowerCase())) {
          await repo.skills.remove(sk.id, user.id);
          appliedChanges.push(`Removed skill ${sk.name}`);
        }
      }
    }
    if (Array.isArray(mutations["addSkills"]) && mutations["addSkills"].length > 0) {
      const latestSkills = await repo.skills.listByUserId(user.id);
      const existingSet = new Set(latestSkills.map((s) => s.name.trim().toLowerCase()));
      let order = latestSkills.length;
      let added = 0;
      for (const rawSkill of mutations["addSkills"]) {
        if (!rawSkill || typeof rawSkill !== "object") continue;
        const item = rawSkill;
        const name = String(item["name"] ?? "").trim().slice(0, 80);
        if (!name || existingSet.has(name.toLowerCase())) continue;
        existingSet.add(name.toLowerCase());
        await repo.skills.create(user.id, {
          name,
          category: String(item["category"] ?? "Core Stack").trim().slice(0, 60) || "Core Stack",
          level: normalizeSkillLevel(item["level"]),
          order: order++
        });
        added += 1;
      }
      if (added > 0) appliedChanges.push(`Added ${added} skill${added > 1 ? "s" : ""}`);
    }
    if (Array.isArray(mutations["removeProjectTitles"]) && mutations["removeProjectTitles"].length > 0) {
      const toRemove = new Set(mutations["removeProjectTitles"].map((t) => String(t).trim().toLowerCase()));
      for (const pr of projects) {
        if (toRemove.has(pr.title.trim().toLowerCase())) {
          await repo.projects.remove(pr.id, user.id);
          appliedChanges.push(`Removed project ${pr.title}`);
        }
      }
    }
    if (Array.isArray(mutations["addProjects"]) && mutations["addProjects"].length > 0) {
      const latestProjects = await repo.projects.listByUserId(user.id);
      const existingTitles = new Set(latestProjects.map((p) => p.title.trim().toLowerCase()));
      let order = latestProjects.length;
      let added = 0;
      for (const rawProj of mutations["addProjects"]) {
        if (!rawProj || typeof rawProj !== "object") continue;
        const item = rawProj;
        const title = String(item["title"] ?? "").trim().slice(0, 120);
        if (!title || existingTitles.has(title.toLowerCase())) continue;
        existingTitles.add(title.toLowerCase());
        const techs = Array.isArray(item["technologies"]) ? item["technologies"].map((t) => String(t).trim()).filter(Boolean).slice(0, 12) : [];
        await repo.projects.create(user.id, {
          title,
          description: String(item["description"] ?? "").trim().slice(0, 1500),
          technologies: techs,
          imageUrl: "",
          githubUrl: normalizeSocialUrl(item["githubUrl"], "github"),
          liveUrl: normalizeSocialUrl(item["liveUrl"], "website"),
          featured: Boolean(item["featured"] ?? true),
          source: "manual",
          order: order++
        });
        added += 1;
      }
      if (added > 0) appliedChanges.push(`Added ${added} project${added > 1 ? "s" : ""}`);
    }
    const currentPortfolio = await repo.portfolios.findByUserId(user.id);
    const pfPatch = mutations["portfolioPatch"] || {};
    const nextPortfolioFields = {};
    const nextTheme = { ...currentPortfolio.theme };
    const nextSections = { ...currentPortfolio.sections };
    let themeChanged = false;
    let sectionsChanged = false;
    if (typeof pfPatch["templateId"] === "string" && ALLOWED_TEMPLATES.includes(pfPatch["templateId"])) {
      nextPortfolioFields["templateId"] = pfPatch["templateId"];
      appliedChanges.push(`Switched template to ${pfPatch["templateId"]}`);
    }
    if (pfPatch["backgroundMode"] === "light" || pfPatch["backgroundMode"] === "dark") {
      nextTheme.backgroundMode = pfPatch["backgroundMode"];
      themeChanged = true;
      appliedChanges.push(`Switched surface to ${pfPatch["backgroundMode"]} mode`);
    }
    if (typeof pfPatch["primaryColor"] === "string" && /^#[0-9a-fA-F]{6}$/.test(pfPatch["primaryColor"])) {
      nextTheme.primaryColor = pfPatch["primaryColor"];
      themeChanged = true;
      appliedChanges.push(`Updated accent color to ${pfPatch["primaryColor"]}`);
    }
    if (typeof pfPatch["fontPairing"] === "string" && ALLOWED_FONTS.includes(pfPatch["fontPairing"])) {
      nextTheme.fontPairing = pfPatch["fontPairing"];
      themeChanged = true;
      appliedChanges.push("Updated typography");
    }
    if (pfPatch["layoutDensity"] === "compact" || pfPatch["layoutDensity"] === "comfortable") {
      nextTheme.layoutDensity = pfPatch["layoutDensity"];
      themeChanged = true;
      appliedChanges.push(`Set spacing to ${pfPatch["layoutDensity"]}`);
    }
    if (typeof pfPatch["isPublished"] === "boolean") {
      nextPortfolioFields["isPublished"] = pfPatch["isPublished"];
      appliedChanges.push(pfPatch["isPublished"] ? "Published portfolio" : "Set portfolio to draft");
    }
    const sectionMap = [
      ["showAbout", "about"],
      ["showSkills", "skills"],
      ["showProjects", "projects"],
      ["showExperience", "experience"],
      ["showEducation", "education"],
      ["showCertifications", "certifications"],
      ["showContact", "contact"]
    ];
    for (const [patchKey, sectionKey] of sectionMap) {
      if (typeof pfPatch[patchKey] === "boolean") {
        nextSections[sectionKey] = pfPatch[patchKey];
        sectionsChanged = true;
      }
    }
    if (themeChanged) nextPortfolioFields["theme"] = nextTheme;
    if (sectionsChanged) nextPortfolioFields["sections"] = nextSections;
    if (Object.keys(nextPortfolioFields).length > 0) {
      await repo.portfolios.upsert(user.id, nextPortfolioFields);
    }
    const [updatedProfile, updatedSkills, updatedProjects, updatedPortfolio] = await Promise.all([
      repo.profiles.findByUserId(user.id),
      repo.skills.listByUserId(user.id),
      repo.projects.listByUserId(user.id),
      repo.portfolios.findByUserId(user.id)
    ]);
    res.json({
      reply,
      appliedChanges,
      needsCertificateUploadFor,
      needsProjectImageFor,
      profile: updatedProfile,
      skills: updatedSkills,
      projects: updatedProjects,
      portfolio: updatedPortfolio
    });
  } catch (err) {
    console.error("Portfolio chat error:", err);
    const message = err instanceof Error ? err.message : "Chat failed";
    if (message.includes("API_KEY_INVALID") || message.includes("PERMISSION_DENIED")) {
      res.status(403).json({
        error: "The generation service is not configured correctly. Please check GEMINI_API_KEY in the server environment."
      });
      return;
    }
    if (message.includes("RESOURCE_EXHAUSTED")) {
      res.status(429).json({ error: "The generation service is at capacity. Please try again shortly." });
      return;
    }
    res.status(500).json({ error: `Portfolio chat failed: ${message}` });
  }
});

// server/routes/profileRoutes.ts
var profileRouter = Router3();
var MAX_AVATAR_BYTES = 4 * 1024 * 1024;
var MAX_CERT_BYTES = 8 * 1024 * 1024;
var UPLOADS_DIR = path2.resolve(".data", "uploads");
function detectImageExtension(mimeType, buf) {
  const normalized = mimeType.toLowerCase().trim();
  if (normalized === "image/png" && buf.length >= 8 && buf[0] === 137 && buf[1] === 80 && buf[2] === 78 && buf[3] === 71) {
    return "png";
  }
  if ((normalized === "image/jpeg" || normalized === "image/jpg") && buf.length >= 3 && buf[0] === 255 && buf[1] === 216 && buf[2] === 255) {
    return "jpg";
  }
  if (normalized === "image/webp" && buf.length >= 12 && buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") {
    return "webp";
  }
  return null;
}
async function saveAvatarFromBase64(user, mimeType, dataBase64) {
  const cleanBase64 = dataBase64.replace(/^data:[^;]+;base64,/i, "").trim();
  if (!cleanBase64) {
    throw new Error("Image payload is empty.");
  }
  const buf = Buffer.from(cleanBase64, "base64");
  if (buf.length === 0 || buf.length > MAX_AVATAR_BYTES) {
    throw new Error("Profile photo must be between 1 byte and 4 MB.");
  }
  const ext = detectImageExtension(mimeType, buf);
  if (!ext) {
    throw new Error("Unsupported or invalid image file. Please upload a valid PNG, JPG, or WebP photo.");
  }
  const mime = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
  const avatarUrl = `data:${mime};base64,${buf.toString("base64")}`;
  await ensureUserWorkspace(user);
  await Promise.all([
    repo.users.update(user.id, { avatarUrl }),
    repo.profiles.upsert(user.id, { avatarUrl })
  ]);
  return avatarUrl;
}
profileRouter.get("/api/profile", requireAuth, async (req, res) => {
  const user = req.authUser;
  await ensureUserWorkspace(user);
  const profile = await repo.profiles.findByUserId(user.id);
  res.json({ profile });
});
profileRouter.post("/api/profile/avatar", requireAuth, async (req, res) => {
  try {
    const user = req.authUser;
    const { mimeType, dataBase64 } = req.body ?? {};
    if (typeof mimeType !== "string" || typeof dataBase64 !== "string") {
      res.status(400).json({ error: "Both mimeType and dataBase64 are required." });
      return;
    }
    const avatarUrl = await saveAvatarFromBase64(user, mimeType, dataBase64);
    const profile = await repo.profiles.findByUserId(user.id);
    res.json({ avatarUrl, profile });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to upload profile photo.";
    res.status(400).json({ error: message });
  }
});
function detectCertificateExtension(mimeType, buf) {
  const normalized = mimeType.toLowerCase().trim();
  if (normalized === "application/pdf" && buf.length >= 5 && buf.subarray(0, 5).toString("ascii") === "%PDF-") {
    return "pdf";
  }
  return detectImageExtension(normalized, buf);
}
profileRouter.post("/api/profile/certificate", requireAuth, async (req, res) => {
  try {
    const user = req.authUser;
    const { certificationId, mimeType, dataBase64 } = req.body ?? {};
    if (typeof mimeType !== "string" || typeof dataBase64 !== "string") {
      res.status(400).json({ error: "Both mimeType and dataBase64 are required." });
      return;
    }
    const cleanBase64 = dataBase64.replace(/^data:[^;]+;base64,/i, "").trim();
    const buf = Buffer.from(cleanBase64, "base64");
    if (buf.length === 0 || buf.length > MAX_CERT_BYTES) {
      res.status(400).json({ error: "Certificate file must be between 1 byte and 8 MB." });
      return;
    }
    const ext = detectCertificateExtension(mimeType, buf);
    if (!ext) {
      res.status(400).json({ error: "Unsupported or invalid certificate file. Upload a valid PDF, PNG, JPG, or WebP." });
      return;
    }
    const normalizedMime = ext === "pdf" ? "application/pdf" : ext === "jpg" ? "image/jpeg" : `image/${ext}`;
    const certificateFileUrl = `data:${normalizedMime};base64,${cleanBase64}`;
    await ensureUserWorkspace(user);
    let profile = await repo.profiles.findByUserId(user.id);
    if (profile && typeof certificationId === "string" && certificationId.trim()) {
      const targetId = certificationId.trim();
      const hasMatch = (profile.certifications || []).some((c) => c.id === targetId);
      if (hasMatch) {
        const nextCerts = profile.certifications.map(
          (c) => c.id === targetId ? { ...c, certificateFileUrl } : c
        );
        profile = await repo.profiles.upsert(user.id, { certifications: nextCerts });
      }
    }
    res.json({ certificateFileUrl, profile });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to upload certificate file.";
    res.status(400).json({ error: message });
  }
});
profileRouter.put("/api/profile", requireAuth, async (req, res) => {
  try {
    const user = req.authUser;
    const body = req.body ?? {};
    const fullName = typeof body.fullName === "string" ? body.fullName.trim().slice(0, 100) : user.fullName;
    if (!fullName) {
      res.status(400).json({ error: "Full name is required." });
      return;
    }
    const social = body.socialLinks ?? {};
    const education = Array.isArray(body.education) ? body.education.filter((e) => Boolean(e && typeof e === "object")).slice(0, 20).map((e, idx) => ({
      id: typeof e["id"] === "string" && e["id"] ? e["id"] : `edu_${Date.now()}_${idx}`,
      institution: String(e["institution"] ?? "").trim().slice(0, 140),
      degree: String(e["degree"] ?? "").trim().slice(0, 140),
      field: String(e["field"] ?? "").trim().slice(0, 140),
      fieldAr: String(e["fieldAr"] ?? "").trim().slice(0, 140),
      degreeAr: String(e["degreeAr"] ?? "").trim().slice(0, 140),
      startYear: String(e["startYear"] ?? "").trim().slice(0, 20),
      endYear: String(e["endYear"] ?? "").trim().slice(0, 20),
      description: String(e["description"] ?? "").trim().slice(0, 800),
      descriptionAr: String(e["descriptionAr"] ?? "").trim().slice(0, 800)
    })) : [];
    const experience = Array.isArray(body.experience) ? body.experience.filter((e) => Boolean(e && typeof e === "object")).slice(0, 20).map((e, idx) => ({
      id: typeof e["id"] === "string" && e["id"] ? e["id"] : `exp_${Date.now()}_${idx}`,
      company: String(e["company"] ?? "").trim().slice(0, 140),
      role: String(e["role"] ?? "").trim().slice(0, 140),
      roleAr: String(e["roleAr"] ?? "").trim().slice(0, 140),
      companyAr: String(e["companyAr"] ?? "").trim().slice(0, 140),
      location: String(e["location"] ?? "").trim().slice(0, 100),
      startDate: String(e["startDate"] ?? "").trim().slice(0, 30),
      endDate: String(e["endDate"] ?? "").trim().slice(0, 30),
      current: Boolean(e["current"]),
      description: String(e["description"] ?? "").trim().slice(0, 1500),
      descriptionAr: String(e["descriptionAr"] ?? "").trim().slice(0, 1500)
    })) : [];
    const certifications = Array.isArray(body.certifications) ? body.certifications.filter((c) => Boolean(c && typeof c === "object")).slice(0, 30).map((c, idx) => ({
      id: typeof c["id"] === "string" && c["id"] ? c["id"] : `cert_${Date.now()}_${idx}`,
      name: String(c["name"] ?? "").trim().slice(0, 160),
      nameAr: String(c["nameAr"] ?? "").trim().slice(0, 160),
      issuerAr: String(c["issuerAr"] ?? "").trim().slice(0, 140),
      issuer: String(c["issuer"] ?? "").trim().slice(0, 140),
      issueDate: String(c["issueDate"] ?? "").trim().slice(0, 40),
      credentialId: String(c["credentialId"] ?? "").trim().slice(0, 100),
      credentialUrl: sanitizeUrl(c["credentialUrl"]),
      certificateFileUrl: sanitizeUrl(c["certificateFileUrl"])
    })).filter((c) => c.name) : [];
    const avatarUrl = sanitizeUrl(body.avatarUrl);
    const profile = await repo.profiles.upsert(user.id, {
      fullName,
      professionalTitle: typeof body.professionalTitle === "string" ? body.professionalTitle.trim().slice(0, 140) : "",
      avatarUrl,
      aboutMe: typeof body.aboutMe === "string" ? body.aboutMe.trim().slice(0, 4e3) : "",
      aboutMeAr: typeof body.aboutMeAr === "string" ? body.aboutMeAr.trim().slice(0, 4e3) : "",
      professionalTitleAr: typeof body.professionalTitleAr === "string" ? body.professionalTitleAr.trim().slice(0, 140) : "",
      locationAr: typeof body.locationAr === "string" ? body.locationAr.trim().slice(0, 120) : "",
      email: typeof body.email === "string" ? body.email.trim().slice(0, 140) : user.email,
      phone: typeof body.phone === "string" ? body.phone.trim().slice(0, 40) : "",
      location: typeof body.location === "string" ? body.location.trim().slice(0, 120) : "",
      socialLinks: {
        github: sanitizeUrl(social.github),
        linkedin: sanitizeUrl(social.linkedin),
        x: sanitizeUrl(social.x),
        website: sanitizeUrl(social.website)
      },
      education,
      experience,
      certifications
    });
    await repo.users.update(user.id, {
      fullName,
      avatarUrl: avatarUrl || user.avatarUrl
    });
    void warmTranslationsForUser(user.id).catch(() => void 0);
    res.json({ profile });
  } catch (err) {
    console.error("Profile update error:", err);
    res.status(500).json({ error: "Failed to update profile." });
  }
});

// server/routes/skillsRoutes.ts
import { Router as Router4 } from "express";
var skillsRouter = Router4();
var VALID_LEVELS = ["Beginner", "Intermediate", "Advanced", "Expert"];
skillsRouter.get("/api/skills", requireAuth, async (req, res) => {
  const skills = await repo.skills.listByUserId(req.authUser.id);
  res.json({ skills });
});
skillsRouter.post("/api/skills", requireAuth, async (req, res) => {
  try {
    const { name, category, level, order } = req.body ?? {};
    if (typeof name !== "string" || !name.trim()) {
      res.status(400).json({ error: "Skill name is required." });
      return;
    }
    const cleanLevel = VALID_LEVELS.includes(level) ? level : "Intermediate";
    const existing = await repo.skills.listByUserId(req.authUser.id);
    const skill = await repo.skills.create(req.authUser.id, {
      name: name.trim().slice(0, 60),
      category: typeof category === "string" && category.trim() ? category.trim().slice(0, 50) : "General",
      level: cleanLevel,
      order: typeof order === "number" ? order : existing.length + 1
    });
    res.status(201).json({ skill });
  } catch (err) {
    console.error("Create skill error:", err);
    res.status(500).json({ error: "Failed to add skill." });
  }
});
skillsRouter.put("/api/skills/:id", requireAuth, async (req, res) => {
  try {
    const id = req.params["id"];
    if (!id) {
      res.status(400).json({ error: "Skill ID is required." });
      return;
    }
    const { name, category, level, order } = req.body ?? {};
    const patch = {};
    if (typeof name === "string" && name.trim()) patch["name"] = name.trim().slice(0, 60);
    if (typeof category === "string" && category.trim()) patch["category"] = category.trim().slice(0, 50);
    if (VALID_LEVELS.includes(level)) patch["level"] = level;
    if (typeof order === "number") patch["order"] = order;
    const updated = await repo.skills.update(id, req.authUser.id, patch);
    if (!updated) {
      res.status(404).json({ error: "Skill not found." });
      return;
    }
    res.json({ skill: updated });
  } catch (err) {
    console.error("Update skill error:", err);
    res.status(500).json({ error: "Failed to update skill." });
  }
});
skillsRouter.delete("/api/skills/:id", requireAuth, async (req, res) => {
  const id = req.params["id"];
  if (!id) {
    res.status(400).json({ error: "Skill ID is required." });
    return;
  }
  const removed = await repo.skills.remove(id, req.authUser.id);
  if (!removed) {
    res.status(404).json({ error: "Skill not found." });
    return;
  }
  res.json({ ok: true });
});

// server/routes/projectsRoutes.ts
import { Router as Router5 } from "express";
var projectsRouter = Router5();
function parseTechnologies(input) {
  if (Array.isArray(input)) {
    return input.map((t) => String(t).trim()).filter(Boolean).slice(0, 20);
  }
  if (typeof input === "string") {
    return input.split(",").map((t) => t.trim()).filter(Boolean).slice(0, 20);
  }
  return [];
}
projectsRouter.get("/api/projects", requireAuth, async (req, res) => {
  const projects = await repo.projects.listByUserId(req.authUser.id);
  res.json({ projects });
});
projectsRouter.post("/api/projects", requireAuth, async (req, res) => {
  try {
    const body = req.body ?? {};
    if (typeof body.title !== "string" || !body.title.trim()) {
      res.status(400).json({ error: "Project title is required." });
      return;
    }
    const existing = await repo.projects.listByUserId(req.authUser.id);
    const project = await repo.projects.create(req.authUser.id, {
      title: body.title.trim().slice(0, 120),
      titleAr: typeof body.titleAr === "string" ? body.titleAr.trim().slice(0, 120) : "",
      description: typeof body.description === "string" ? body.description.trim().slice(0, 2500) : "",
      descriptionAr: typeof body.descriptionAr === "string" ? body.descriptionAr.trim().slice(0, 2500) : "",
      technologies: parseTechnologies(body.technologies),
      imageUrl: sanitizeUrl(body.imageUrl),
      githubUrl: sanitizeUrl(body.githubUrl),
      liveUrl: sanitizeUrl(body.liveUrl),
      featured: Boolean(body.featured),
      source: "manual",
      order: typeof body.order === "number" ? body.order : existing.length + 1
    });
    res.status(201).json({ project });
  } catch (err) {
    console.error("Create project error:", err);
    res.status(500).json({ error: "Failed to create project." });
  }
});
projectsRouter.put("/api/projects/:id", requireAuth, async (req, res) => {
  try {
    const id = req.params["id"];
    if (!id) {
      res.status(400).json({ error: "Project ID is required." });
      return;
    }
    const body = req.body ?? {};
    const patch = {};
    if (typeof body.title === "string" && body.title.trim()) patch["title"] = body.title.trim().slice(0, 120);
    if (typeof body.titleAr === "string") patch["titleAr"] = body.titleAr.trim().slice(0, 120);
    if (typeof body.descriptionAr === "string") patch["descriptionAr"] = body.descriptionAr.trim().slice(0, 2500);
    if (typeof body.description === "string") patch["description"] = body.description.trim().slice(0, 2500);
    if (body.technologies !== void 0) patch["technologies"] = parseTechnologies(body.technologies);
    if (body.imageUrl !== void 0) patch["imageUrl"] = sanitizeUrl(body.imageUrl);
    if (body.githubUrl !== void 0) patch["githubUrl"] = sanitizeUrl(body.githubUrl);
    if (body.liveUrl !== void 0) patch["liveUrl"] = sanitizeUrl(body.liveUrl);
    if (typeof body.featured === "boolean") patch["featured"] = body.featured;
    if (typeof body.order === "number") patch["order"] = body.order;
    const updated = await repo.projects.update(id, req.authUser.id, patch);
    if (!updated) {
      res.status(404).json({ error: "Project not found." });
      return;
    }
    res.json({ project: updated });
  } catch (err) {
    console.error("Update project error:", err);
    res.status(500).json({ error: "Failed to update project." });
  }
});
projectsRouter.delete("/api/projects/:id", requireAuth, async (req, res) => {
  const id = req.params["id"];
  if (!id) {
    res.status(400).json({ error: "Project ID is required." });
    return;
  }
  const removed = await repo.projects.remove(id, req.authUser.id);
  if (!removed) {
    res.status(404).json({ error: "Project not found." });
    return;
  }
  res.json({ ok: true });
});

// server/routes/portfolioRoutes.ts
import { Router as Router6 } from "express";
var portfolioRouter = Router6();
var VALID_TEMPLATES = [
  "editorial",
  "obsidian",
  "bento",
  "monograph",
  "aurora",
  "slate",
  "terminal",
  "gallery"
];
var VALID_FONTS = ["jakarta-dm", "fraunces-dm", "mono-jakarta"];
portfolioRouter.get("/api/portfolio", requireAuth, async (req, res) => {
  const user = req.authUser;
  await ensureUserWorkspace(user);
  const portfolio = await repo.portfolios.findByUserId(user.id);
  if (!portfolio) {
    res.json({ portfolio: null });
    return;
  }
  const saved = await findSavedBySlug(portfolio.slug);
  res.json({ portfolio: { ...portfolio, language: saved?.language || "en" } });
});
portfolioRouter.put("/api/portfolio", requireAuth, async (req, res) => {
  try {
    const user = req.authUser;
    await ensureUserWorkspace(user);
    const current = await repo.portfolios.findByUserId(user.id);
    const body = req.body ?? {};
    let nextSlug = current.slug;
    if (typeof body.slug === "string" && body.slug.trim()) {
      const cleaned = slugify(body.slug);
      if (cleaned.length < 3) {
        res.status(400).json({ error: "Portfolio URL slug must be at least 3 characters (letters, numbers, hyphens)." });
        return;
      }
      const existing = await repo.portfolios.findBySlug(cleaned);
      if (existing && existing.userId !== user.id) {
        res.status(409).json({ error: "This portfolio URL slug is already taken. Please choose another." });
        return;
      }
      nextSlug = cleaned;
    }
    const templateId = VALID_TEMPLATES.includes(body.templateId) ? body.templateId : current.templateId;
    const themeInput = body.theme ?? {};
    const primaryColor = typeof themeInput.primaryColor === "string" && /^#[0-9a-fA-F]{6}$/.test(themeInput.primaryColor) ? themeInput.primaryColor : current.theme.primaryColor;
    const nextTheme = {
      primaryColor,
      backgroundMode: themeInput.backgroundMode === "dark" || themeInput.backgroundMode === "light" ? themeInput.backgroundMode : current.theme.backgroundMode,
      fontPairing: VALID_FONTS.includes(themeInput.fontPairing) ? themeInput.fontPairing : current.theme.fontPairing,
      layoutDensity: themeInput.layoutDensity === "compact" || themeInput.layoutDensity === "comfortable" ? themeInput.layoutDensity : current.theme.layoutDensity,
      animationStyle: themeInput.animationStyle === "fade" || themeInput.animationStyle === "slide" || themeInput.animationStyle === "none" || themeInput.animationStyle === "subtle" ? themeInput.animationStyle : current.theme.animationStyle
    };
    const sectionsInput = body.sections ?? {};
    const nextSections = {
      hero: typeof sectionsInput.hero === "boolean" ? sectionsInput.hero : current.sections.hero,
      about: typeof sectionsInput.about === "boolean" ? sectionsInput.about : current.sections.about,
      skills: typeof sectionsInput.skills === "boolean" ? sectionsInput.skills : current.sections.skills,
      projects: typeof sectionsInput.projects === "boolean" ? sectionsInput.projects : current.sections.projects,
      experience: typeof sectionsInput.experience === "boolean" ? sectionsInput.experience : current.sections.experience,
      education: typeof sectionsInput.education === "boolean" ? sectionsInput.education : current.sections.education,
      certifications: typeof sectionsInput.certifications === "boolean" ? sectionsInput.certifications : current.sections.certifications,
      contact: typeof sectionsInput.contact === "boolean" ? sectionsInput.contact : current.sections.contact
    };
    const seoInput = body.seo ?? {};
    const nextSeo = {
      title: typeof seoInput.title === "string" ? seoInput.title.trim().slice(0, 120) : current.seo.title,
      description: typeof seoInput.description === "string" ? seoInput.description.trim().slice(0, 300) : current.seo.description,
      keywords: Array.isArray(seoInput.keywords) ? seoInput.keywords.map((k) => String(k).trim()).filter(Boolean).slice(0, 15) : current.seo.keywords
    };
    const isPublished = typeof body.isPublished === "boolean" ? body.isPublished : current.isPublished;
    const updated = await repo.portfolios.upsert(user.id, {
      slug: nextSlug,
      isPublished,
      templateId,
      theme: nextTheme,
      sections: nextSections,
      seo: nextSeo
    });
    res.json({ portfolio: updated });
  } catch (err) {
    console.error("Portfolio update error:", err);
    res.status(500).json({ error: "Failed to save portfolio settings." });
  }
});
portfolioRouter.get("/api/public/portfolio/:slug/translations/:lang", async (req, res) => {
  try {
    const slug = (req.params["slug"] || "").toLowerCase().trim();
    const lang = (req.params["lang"] || "").toLowerCase().trim();
    const portfolio = await repo.portfolios.findBySlug(slug);
    if (!portfolio || !portfolio.isPublished) {
      res.status(404).json({ error: "Portfolio not found." });
      return;
    }
    const entry = portfolio.translationCache?.[lang];
    if (!entry || !entry.map) {
      res.status(404).json({ error: "No cached translation for this content." });
      return;
    }
    const { hash } = await canonicalTranslationStrings(portfolio.userId);
    if (entry.hash !== hash) {
      res.status(404).json({ error: "Cached translation does not match the current content." });
      return;
    }
    res.json({ map: entry.map, hash });
  } catch (err) {
    console.error("Translation cache read error:", err);
    res.status(500).json({ error: "Unable to read cached translation." });
  }
});
portfolioRouter.get("/api/public/portfolio/:slug", async (req, res) => {
  try {
    const slug = (req.params["slug"] || "").toLowerCase().trim();
    if (!slug) {
      res.status(404).json({ error: "Portfolio not found." });
      return;
    }
    const portfolio = await repo.portfolios.findBySlug(slug);
    const savedForSlug = await findSavedBySlug(slug);
    if (!portfolio || !portfolio.isPublished) {
      const saved = savedForSlug;
      if (!saved || !saved.isPublished) {
        res.status(404).json({ error: "This portfolio is unpublished or does not exist." });
        return;
      }
      const owner = await repo.users.findById(saved.userId);
      if (!owner) {
        res.status(404).json({ error: "This portfolio is unpublished or does not exist." });
        return;
      }
      const isPreviewSaved = String(req.query["preview"] || "") === "1";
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
          updatedAt: saved.updatedAt
        },
        profile: saved.content.profile,
        skills: saved.content.skills,
        projects: saved.content.projects
      });
      return;
    }
    const [profile, skills, projects] = await Promise.all([
      repo.profiles.findByUserId(portfolio.userId),
      repo.skills.listByUserId(portfolio.userId),
      repo.projects.listByUserId(portfolio.userId)
    ]);
    const isPreview = String(req.query["preview"] || "") === "1";
    if (!isPreview) {
      await repo.portfolios.incrementViews(slug);
    }
    res.json({
      portfolio: {
        ...portfolio,
        language: savedForSlug?.language || "en",
        views: isPreview ? portfolio.views : portfolio.views + 1
      },
      profile,
      skills,
      projects
    });
  } catch (err) {
    console.error("Public portfolio fetch error:", err);
    res.status(500).json({ error: "Unable to load public portfolio." });
  }
});

// server/routes/savedPortfolioRoutes.ts
import { Router as Router7 } from "express";
var savedPortfolioRouter = Router7();
savedPortfolioRouter.get("/api/saved-portfolios", requireAuth, async (req, res) => {
  try {
    const user = req.authUser;
    await ensureUserWorkspace(user);
    await ensureSeeded(user);
    const active = await repo.portfolios.findByUserId(user.id);
    const portfolios = await listSaved(user);
    res.json({ portfolios, activeSlug: active?.slug || "" });
  } catch (err) {
    console.error("Saved portfolio list error:", err);
    res.status(500).json({ error: "Unable to read the saved portfolios." });
  }
});
savedPortfolioRouter.post("/api/saved-portfolios", requireAuth, async (req, res) => {
  try {
    const user = req.authUser;
    await ensureUserWorkspace(user);
    const name = typeof req.body?.name === "string" ? req.body.name : "";
    const saved = await createSavedFromWorkingSet(user, { name });
    if (!saved) {
      res.status(503).json({ error: "Saving portfolios needs the database connection." });
      return;
    }
    res.json({ portfolio: saved });
  } catch (err) {
    console.error("Saved portfolio create error:", err);
    res.status(500).json({ error: "Unable to save this portfolio." });
  }
});
savedPortfolioRouter.put("/api/saved-portfolios/language", requireAuth, async (req, res) => {
  try {
    const user = req.authUser;
    await ensureUserWorkspace(user);
    await ensureSeeded(user);
    const slug = typeof req.body?.slug === "string" ? req.body.slug : "";
    const language = req.body?.language === "ar" ? "ar" : "en";
    if (!slug) {
      res.status(400).json({ error: "A portfolio slug is required." });
      return;
    }
    const updated = await updateSavedLanguage(user.id, slug, language);
    if (!updated) {
      res.status(404).json({ error: "Portfolio not found." });
      return;
    }
    res.json({ slug, language });
  } catch (err) {
    console.error("Saved portfolio language error:", err);
    res.status(500).json({ error: "Unable to save the portfolio language." });
  }
});
savedPortfolioRouter.delete("/api/saved-portfolios/:id", requireAuth, async (req, res) => {
  try {
    const user = req.authUser;
    await ensureUserWorkspace(user);
    const active = await repo.portfolios.findByUserId(user.id);
    const result = await deleteSaved(user, req.params["id"] || "", active?.slug || "");
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    console.error("Saved portfolio delete error:", err);
    res.status(500).json({ error: "Unable to delete this portfolio." });
  }
});
savedPortfolioRouter.post("/api/saved-portfolios/:id/save", requireAuth, async (req, res) => {
  try {
    const user = req.authUser;
    await ensureUserWorkspace(user);
    const saved = await saveInto(user, req.params["id"] || "");
    if (!saved) {
      res.status(404).json({ error: "Portfolio not found." });
      return;
    }
    res.json({ portfolio: saved });
  } catch (err) {
    console.error("Saved portfolio save error:", err);
    res.status(500).json({ error: "Unable to save this portfolio." });
  }
});
savedPortfolioRouter.post("/api/saved-portfolios/:id/open", requireAuth, async (req, res) => {
  try {
    const user = req.authUser;
    await ensureUserWorkspace(user);
    const saved = await openSaved(user, req.params["id"] || "");
    if (!saved) {
      res.status(404).json({ error: "Portfolio not found." });
      return;
    }
    res.json({ portfolio: saved });
  } catch (err) {
    console.error("Saved portfolio open error:", err);
    res.status(500).json({ error: "Unable to open this portfolio." });
  }
});

// server/routes/githubRoutes.ts
import { Router as Router8 } from "express";
var githubRouter = Router8();
githubRouter.get("/api/github/status", requireAuth, async (req, res) => {
  const user = req.authUser;
  res.json({
    repoIntegrationConnected: Boolean(user.githubIntegrationToken),
    integrationUsername: user.githubIntegrationUsername || "",
    loginGithubUsername: user.githubUsername || "",
    oauthConfigured: Boolean(process.env["GITHUB_CLIENT_ID"] && process.env["GITHUB_CLIENT_SECRET"])
  });
});
githubRouter.post("/api/github/disconnect", requireAuth, async (req, res) => {
  await repo.users.update(req.authUser.id, {
    githubIntegrationToken: "",
    githubIntegrationUsername: ""
  });
  res.json({ ok: true });
});
githubRouter.get("/api/github/repos", requireAuth, async (req, res) => {
  try {
    const user = req.authUser;
    const queryUsername = typeof req.query["username"] === "string" ? req.query["username"].trim() : "";
    let apiUrl = "";
    const headers = {
      Accept: "application/vnd.github+json",
      "User-Agent": "PortfolioGenie-App"
    };
    if (queryUsername) {
      if (!/^[a-zA-Z0-9-]{1,39}$/.test(queryUsername)) {
        res.status(400).json({ error: "Invalid GitHub username format." });
        return;
      }
      apiUrl = `https://api.github.com/users/${encodeURIComponent(queryUsername)}/repos?type=owner&sort=updated&per_page=30`;
      if (user.githubIntegrationToken) {
        headers["Authorization"] = `Bearer ${user.githubIntegrationToken}`;
      }
    } else if (user.githubIntegrationToken) {
      apiUrl = "https://api.github.com/user/repos?visibility=public&affiliation=owner&sort=updated&per_page=40";
      headers["Authorization"] = `Bearer ${user.githubIntegrationToken}`;
    } else if (user.githubUsername) {
      apiUrl = `https://api.github.com/users/${encodeURIComponent(user.githubUsername)}/repos?type=owner&sort=updated&per_page=30`;
    } else {
      res.status(400).json({
        error: "Connect your GitHub account or enter a public GitHub username to browse repositories."
      });
      return;
    }
    const ghResp = await fetch(apiUrl, { headers });
    if (ghResp.status === 404) {
      res.status(404).json({ error: "GitHub user not found." });
      return;
    }
    if (ghResp.status === 403 || ghResp.status === 429) {
      res.status(429).json({
        error: "GitHub API rate limit reached. Connect your GitHub account via OAuth for higher rate limits."
      });
      return;
    }
    if (ghResp.status === 401) {
      res.status(400).json({
        error: "GitHub integration token expired or was revoked. Please reconnect GitHub."
      });
      return;
    }
    if (!ghResp.ok) {
      res.status(502).json({ error: "Unable to reach GitHub API right now." });
      return;
    }
    const rawRepos = await ghResp.json();
    const existingProjects = await repo.projects.listByUserId(user.id);
    const importedIds = new Set(existingProjects.map((p) => p.githubRepoId).filter(Boolean));
    const repos = rawRepos.map((r) => ({
      id: r.id,
      name: r.name,
      fullName: r.full_name,
      description: r.description || "",
      htmlUrl: r.html_url,
      homepage: r.homepage || "",
      stars: r.stargazers_count || 0,
      forks: r.forks_count || 0,
      language: r.language || "",
      topics: Array.isArray(r.topics) ? r.topics : [],
      updatedAt: r.updated_at,
      isFork: r.fork,
      alreadyImported: importedIds.has(r.id)
    }));
    res.json({ repos });
  } catch (err) {
    console.error("GitHub repos fetch error:", err);
    res.status(500).json({ error: "Failed to load repositories from GitHub." });
  }
});
githubRouter.post("/api/github/import", requireAuth, async (req, res) => {
  try {
    const user = req.authUser;
    const repos = req.body?.repos;
    if (!Array.isArray(repos) || repos.length === 0) {
      res.status(400).json({ error: "Select at least one repository to import." });
      return;
    }
    const existing = await repo.projects.listByUserId(user.id);
    let nextOrder = existing.length + 1;
    const imported = [];
    for (const item of repos.slice(0, 20)) {
      if (!item || typeof item !== "object") continue;
      const repoId = Number(item.id);
      if (!Number.isFinite(repoId)) continue;
      const duplicate = await repo.projects.findByGithubRepoId(user.id, repoId);
      if (duplicate) continue;
      const title = String(item.name || "").trim().slice(0, 120);
      if (!title) continue;
      const technologies = [];
      if (typeof item.language === "string" && item.language.trim()) {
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
        description: typeof item.description === "string" && item.description.trim() ? item.description.trim().slice(0, 2500) : `Open-source repository ${String(item.fullName || title)}.`,
        technologies: technologies.slice(0, 12),
        imageUrl: "",
        githubUrl: sanitizeUrl(item.htmlUrl),
        liveUrl: sanitizeUrl(item.homepage),
        featured: false,
        source: "github",
        githubRepoId: repoId,
        stars: typeof item.stars === "number" ? item.stars : 0,
        language: typeof item.language === "string" ? item.language : "",
        order: nextOrder++
      });
      imported.push(created);
    }
    res.status(201).json({ imported, count: imported.length });
  } catch (err) {
    console.error("GitHub import error:", err);
    res.status(500).json({ error: "Failed to import selected repositories." });
  }
});

// server.ts
async function createApp() {
  if (isDatabaseConfigured()) {
    void connectDatabase();
  } else {
    await connectDatabase();
  }
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "15mb" }));
  app.use(cookieParser());
  app.use(async (req, res, next) => {
    if (req.path === "/api/health") {
      next();
      return;
    }
    if (!isDatabaseConfigured() || isMongoConnected()) {
      next();
      return;
    }
    let connected = false;
    try {
      connected = await ensureDatabase();
    } catch {
      connected = false;
    }
    if (connected) {
      next();
      return;
    }
    res.setHeader("Retry-After", "2");
    res.status(503).json({ error: "The server is starting up. Please try again in a moment." });
  });
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", service: "PortfolioGenie" });
  });
  const uploadsDir = path3.resolve(".data", "uploads");
  app.get("/uploads/:filename", (req, res) => {
    const filename = req.params["filename"] ?? "";
    if (!/^[a-f0-9]{24}\.(png|jpg|jpeg|webp|pdf)$/.test(filename)) {
      res.status(404).end();
      return;
    }
    const resolved = path3.resolve(uploadsDir, filename);
    if (!resolved.startsWith(uploadsDir + path3.sep) || !fs2.existsSync(resolved)) {
      res.status(404).end();
      return;
    }
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    if (filename.endsWith(".pdf")) {
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `inline; filename="${filename}"`);
    }
    res.sendFile(resolved);
  });
  app.use(authRouter);
  app.use(profileRouter);
  app.use(skillsRouter);
  app.use(projectsRouter);
  app.use(portfolioRouter);
  app.use(savedPortfolioRouter);
  app.use(githubRouter);
  app.use(aiRouter);
  return app;
}
async function startServer() {
  const app = await createApp();
  const port = Number(process.env["PORT"] || 3e3);
  if (process.env["NODE_ENV"] !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path3.resolve("dist");
    app.use(express.static(distPath, { maxAge: "1y", immutable: true, index: false }));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path3.join(distPath, "index.html"));
    });
  }
  app.listen(port, "0.0.0.0", () => {
    console.log(`PortfolioGenie server running on http://0.0.0.0:${port}`);
  });
}
if (!process.env["VERCEL"]) {
  startServer().catch((err) => {
    console.error("Fatal server startup error:", err);
    process.exit(1);
  });
}

// server/vercel-entry.ts
var appPromise = null;
function getApp() {
  if (!appPromise) {
    appPromise = createApp().catch((err) => {
      appPromise = null;
      throw err;
    });
  }
  return appPromise;
}
async function handler(req, res) {
  const app = await getApp();
  return app(req, res);
}
export {
  handler as default
};
