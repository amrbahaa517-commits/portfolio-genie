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

export async function connectDatabase(): Promise<{ mode: 'mongodb' | 'local' }> {
  const uri = process.env['MONGODB_URI']?.trim();
  if (uri && !uri.includes('localhost:27017/portfoliogenie')) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 4000 });
      mongoConnected = true;
      console.log('Connected to MongoDB via Mongoose');
      return { mode: 'mongodb' };
    } catch (err) {
      console.warn('MongoDB connection unavailable, using persistent local store:', err instanceof Error ? err.message : err);
    }
  } else if (uri) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 2000 });
      mongoConnected = true;
      console.log('Connected to local MongoDB via Mongoose');
      return { mode: 'mongodb' };
    } catch {
      console.log('Local MongoDB daemon not running; using persistent JSON datastore (.data/portfoliogenie.json)');
    }
  } else {
    console.log('MONGODB_URI not configured; using persistent JSON datastore (.data/portfoliogenie.json)');
  }

  mongoConnected = false;
  loadLocalStore();
  return { mode: 'local' };
}
