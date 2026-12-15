
export type AuthProviderName = 'email' | 'google' | 'github';

export type SkillLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert';

export type TemplateId = 'editorial' | 'obsidian' | 'bento' | 'monograph';

export type FontPairingId = 'jakarta-dm' | 'fraunces-dm' | 'mono-jakarta';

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

export interface UserRecord {
  id: string;
  email: string;
  passwordHash?: string;
  fullName: string;
  avatarUrl: string;
  emailVerified: boolean;
  googleId?: string;
  githubId?: string;
  githubUsername?: string;
  githubIntegrationToken?: string;
  githubIntegrationUsername?: string;
  authProviders: AuthProviderName[];
  createdAt: string;
  updatedAt: string;
}

export interface ProfileRecord {
  id: string;
  userId: string;
  fullName: string;
  professionalTitle: string;
  professionalTitleAr?: string;
  avatarUrl: string;
  aboutMe: string;
  aboutMeAr?: string;
  email: string;
  phone: string;
  location: string;
  locationAr?: string;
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

export interface SkillRecord {
  id: string;
  userId: string;
  name: string;
  category: string;
  level: SkillLevel;
  order: number;
  createdAt: string;
}

export interface ProjectRecord {
  id: string;
  userId: string;
  title: string;
  titleAr?: string;
  description: string;
  descriptionAr?: string;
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

export interface PortfolioRecord {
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
    animationStyle?: 'subtle' | 'fade' | 'slide' | 'none';
  };
  sections: PortfolioSections;
  seo: {
    title: string;
    description: string;
    keywords: string[];
  };
  views: number;
  updatedAt: string;
  translationCache?: Record<string, { hash: string; map: Record<string, string>; updatedAt?: string }>;
}

