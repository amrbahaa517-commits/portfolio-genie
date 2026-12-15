
export type SkillLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert';
export type TemplateId =
  | 'editorial'
  | 'obsidian'
  | 'bento'
  | 'monograph'
  | 'aurora'
  | 'slate'
  | 'terminal'
  | 'gallery';
export type FontPairingId = 'jakarta-dm' | 'fraunces-dm' | 'mono-jakarta';
export type AnimationStyleId = 'subtle' | 'fade' | 'slide' | 'none';

export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string;
  emailVerified: boolean;
  hasPassword: boolean;
  googleConnected: boolean;
  githubConnected: boolean;
  githubUsername: string;
  githubRepoConnected: boolean;
  githubIntegrationUsername: string;
  authProviders: Array<'email' | 'google' | 'github'>;
  createdAt: string;
}

export interface ProvidersStatus {
  googleConfigured: boolean;
  githubConfigured: boolean;
  geminiConfigured: boolean;
  databaseMode: 'mongodb' | 'local';
}

export interface EducationItem {
  id: string;
  institution: string;
  degree: string;
  degreeAr?: string;
  field: string;
  fieldAr?: string;
  startYear: string;
  endYear: string;
  description: string;
  descriptionAr?: string;



}

export interface ExperienceItem {
  id: string;
  company: string;
  companyAr?: string;
  role: string;
  roleAr?: string;
  location: string;
  startDate: string;
  endDate: string;
  current: boolean;
  description: string;
  descriptionAr?: string;



}

export interface CertificationItem {
  id: string;
  name: string;
  nameAr?: string;
  issuer: string;
  issuerAr?: string;
  issueDate: string;
  credentialId: string;
  credentialUrl: string;
  certificateFileUrl: string;


}

export interface ProfileData {
  id: string;
  userId: string;
  fullName: string;
  professionalTitle: string;
  avatarUrl: string;
  aboutMe: string;
  email: string;
  phone: string;
  location: string;
  socialLinks: {
    github: string;
    linkedin: string;
    x: string;
    website: string;
  };
  education: EducationItem[];
  experience: ExperienceItem[];
  certifications: CertificationItem[];
  updatedAt: string;
}

export interface SkillItem {
  id: string;
  userId: string;
  name: string;
  category: string;
  level: SkillLevel;
  order: number;
  createdAt: string;
}

export interface ProjectItem {
  id: string;
  userId: string;
  title: string;
  description: string;
  technologies: string[];
  imageUrl: string;
  githubUrl: string;
  liveUrl: string;
  featured: boolean;
  source: 'manual' | 'github';
  githubRepoId?: number;
  stars?: number;
  language?: string;
  order: number;
  createdAt: string;
}

export interface PortfolioSections {
  hero: boolean;
  about: boolean;
  skills: boolean;
  projects: boolean;
  experience: boolean;
  education: boolean;
  certifications: boolean;
  contact: boolean;
}

export interface PortfolioData {
  id: string;
  userId: string;
  slug: string;
  isPublished: boolean;
  templateId: TemplateId;
  theme: {
    primaryColor: string;
    backgroundMode: 'light' | 'dark';
    fontPairing: FontPairingId;
    layoutDensity: 'comfortable' | 'compact';
    animationStyle: AnimationStyleId;
  };
  sections: PortfolioSections;
  seo: {
    title: string;
    description: string;
    keywords: string[];
  };
  views: number;
  updatedAt: string;
}

export interface GitHubRepoItem {
  id: number;
  name: string;
  fullName: string;
  description: string;
  htmlUrl: string;
  homepage: string;
  stars: number;
  forks: number;
  language: string;
  topics: string[];
  updatedAt: string;
  isFork: boolean;
  alreadyImported: boolean;
}

export interface SuggestedSkill {
  name: string;
  category: string;
  level: SkillLevel;
  reason: string;
}


