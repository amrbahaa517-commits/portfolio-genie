import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import type {
  PortfolioRecord,
  ProfileRecord,
  ProjectRecord,
  SkillRecord,
  UserRecord,
} from '../types.ts';

export interface LocalStoreData {
  users: UserRecord[];
  profiles: ProfileRecord[];
  skills: SkillRecord[];
  projects: ProjectRecord[];
  portfolios: PortfolioRecord[];
}

const DATA_DIR = path.resolve('.data');
const DATA_FILE = path.join(DATA_DIR, 'portfoliogenie.json');

let mongoConnected = false;
let localStore: LocalStoreData = {
  users: [],
  profiles: [],
  skills: [],
  projects: [],
  portfolios: [],
};

function createEmptyStore(): LocalStoreData {
  return {
    users: [],
    profiles: [],
    skills: [],
    projects: [],
    portfolios: [],
  };
}

function loadLocalStore(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<LocalStoreData>;
      localStore = {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        profiles: Array.isArray(parsed.profiles) ? parsed.profiles : [],
        skills: Array.isArray(parsed.skills) ? parsed.skills : [],
        projects: Array.isArray(parsed.projects) ? parsed.projects : [],
        portfolios: Array.isArray(parsed.portfolios) ? parsed.portfolios : [],
      };
    } else {
      localStore = createEmptyStore();
      persistLocalStore();
    }
  } catch (err) {
    console.error('Failed to load local fallback store, starting fresh:', err);
    localStore = createEmptyStore();
  }
}

export function persistLocalStore(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(localStore, null, 2), 'utf8');
    fs.renameSync(tmpFile, DATA_FILE);
  } catch (err) {
    console.error('Failed to persist local store:', err);
  }
}

export function getLocalStore(): LocalStoreData {
  return localStore;
}

export function isMongoConnected(): boolean {
  return mongoConnected && mongoose.connection.readyState === 1;
}

/**
 * Whether the deployment is configured to keep its data in MongoDB. When it is,
 * an empty in-memory store is never an acceptable stand-in: every account that
 * already exists lives in the database, so falling back to an empty store would
 * answer "account not found" for real people and sign them out.
 */
export function isDatabaseConfigured(): boolean {
  return Boolean(process.env['MONGODB_URI']?.trim());
}

/**
 * The JSON file store is for local development and self-hosted Docker only.
 * A serverless deployment has a read-only, throwaway filesystem, so falling back
 * there silently loses every account on the next cold start.
 */
function localFallbackAllowed(): boolean {
  if (process.env['VERCEL']) return false;
  if (process.env['NODE_ENV'] === 'production' && isDatabaseConfigured()) return false;
  return true;
}

let lastConnectError = '';
let connectInFlight: Promise<boolean> | null = null;

export function getDatabaseMode(): 'mongodb' | 'local' | 'unavailable' {
  if (isMongoConnected()) return 'mongodb';
  if (isDatabaseConfigured()) return 'unavailable';
  return 'local';
}

export function getLastDatabaseError(): string {
  return lastConnectError;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// A cold serverless instance can spend longer than a few seconds on DNS, TLS and
// the Atlas handshake. Cutting it short used to drop the whole instance into the
// empty local store, which signed every visitor out. Give it room, try again, and
// never answer data requests from a store that is not the real database.
const CONNECT_ATTEMPTS = 2;
const CONNECT_TIMEOUT_MS = 10000;

async function tryConnect(): Promise<boolean> {
  const uri = process.env['MONGODB_URI']?.trim();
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
          socketTimeoutMS: 45000,
          maxPoolSize: 10,
        });
        mongoConnected = mongoose.connection.readyState === 1;
        if (mongoConnected) {
          lastConnectError = '';
          console.log('Connected to MongoDB via Mongoose');
          return true;
        }
      }
    } catch (err) {
      mongoConnected = false;
      lastConnectError = err instanceof Error ? err.message : String(err);
      console.warn(
        `MongoDB connection attempt ${attempt}/${CONNECT_ATTEMPTS} failed: ${lastConnectError}`,
      );
      if (attempt < CONNECT_ATTEMPTS) await wait(400 * attempt);
    }
  }
  return false;
}

/**
 * Single-flight connection attempt. Any request that needs the database awaits
 * this instead of reading an empty fallback store, and a failed attempt is
 * retried on the next request rather than pinning the instance to "no database".
 */
export async function ensureDatabase(): Promise<boolean> {
  if (isMongoConnected()) return true;
  if (!isDatabaseConfigured()) return false;
  if (!connectInFlight) {
    connectInFlight = tryConnect().finally(() => {
      connectInFlight = null;
    });
  }
  return connectInFlight;
}

export async function connectDatabase(): Promise<{ mode: 'mongodb' | 'local' | 'unavailable' }> {
  if (!isDatabaseConfigured()) {
    console.log('MONGODB_URI not configured; using persistent JSON datastore (.data/portfoliogenie.json)');
    mongoConnected = false;
    loadLocalStore();
    return { mode: 'local' };
  }

  const connected = await ensureDatabase();
  if (connected) return { mode: 'mongodb' };

  if (localFallbackAllowed()) {
    console.warn('MongoDB unavailable; using the local JSON datastore.');
    mongoConnected = false;
    loadLocalStore();
    return { mode: 'local' };
  }

  // Keep the app up so /api/health and the pages still load. Requests that need
  // real data answer 503 (retryable) instead of pretending nobody is signed in.
  console.error(
    `MongoDB is configured but unreachable: ${lastConnectError || 'connection failed'}. ` +
      'Data requests will answer 503 until it reconnects.',
  );
  return { mode: 'unavailable' };
}
