// Neutral placeholder content used by the template preview and by the template
// thumbnails. There are no people in here: no invented names, companies or
// schools, and the avatar is an abstract mark rather than anyone's initials.
// Nothing in this file is ever written to an account.
import type { PortfolioData, ProfileData, ProjectItem, SkillItem, TemplateId } from '../types.ts';

type Mode = 'light' | 'dark';
type Font = 'jakarta-dm' | 'fraunces-dm' | 'mono-jakarta';

export interface TemplateDemo {
  mode: Mode;
  font: Font;
  accent: string;
  payload: {
    portfolio: PortfolioData;
    profile: ProfileData;
    skills: SkillItem[];
    projects: ProjectItem[];
  };
}

// Abstract geometric mark, tinted to the template accent. No letters, no face.
function abstractMark(accent: string, background: string): string {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">' +
    '<rect width="512" height="512" rx="104" fill="' + background + '"/>' +
    '<circle cx="196" cy="196" r="86" fill="' + accent + '" opacity="0.9"/>' +
    '<rect x="286" y="146" width="120" height="120" rx="34" fill="' + accent + '" opacity="0.55"/>' +
    '<circle cx="196" cy="336" r="58" fill="' + accent + '" opacity="0.35"/>' +
    '<rect x="286" y="300" width="120" height="34" rx="17" fill="' + accent + '" opacity="0.7"/>' +
    '</svg>';
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

const MODES: Record<string, { mode: Mode; font: Font; accent: string; avatarBg: string }> = {
  editorial: { mode: 'light', font: 'jakarta-dm', accent: '#2563EB', avatarBg: '#F1F5F9' },
  obsidian: { mode: 'dark', font: 'mono-jakarta', accent: '#10B981', avatarBg: '#0B1220' },
  bento: { mode: 'light', font: 'jakarta-dm', accent: '#4F46E5', avatarBg: '#EEF2FF' },
  monograph: { mode: 'light', font: 'fraunces-dm', accent: '#B45309', avatarBg: '#FDF6EC' },
  aurora: { mode: 'dark', font: 'jakarta-dm', accent: '#6366F1', avatarBg: '#0B1220' },
  slate: { mode: 'light', font: 'jakarta-dm', accent: '#0F172A', avatarBg: '#F1F5F9' },
  terminal: { mode: 'dark', font: 'mono-jakarta', accent: '#10B981', avatarBg: '#05070A' },
  gallery: { mode: 'light', font: 'fraunces-dm', accent: '#DB2777', avatarBg: '#FDF2F8' },
};

interface Placeholder {
  fullName: string;
  role: string;
  about: string;
  location: string;
  email: string;
  skills: Array<[string, string, 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert']>;
  projects: Array<[string, string, string[]]>;
  experience: Array<[string, string, string, string, string, boolean, string]>;
  certifications: Array<[string, string, string]>;
  education: Array<[string, string, string, string, string]>;
}

const COPY: Record<'ar' | 'en', Placeholder> = {
  en: {
    fullName: 'Your Name',
    role: 'Your Role',
    about:
      'A short introduction goes here: what you do, the kind of work you take on, and what you are looking for next. Two or three sentences is enough.',
    location: 'Your City, Country',
    email: 'you@example.com',
    skills: [
      ['Skill One', 'Category', 'Expert'],
      ['Skill Two', 'Category', 'Advanced'],
      ['Skill Three', 'Category', 'Advanced'],
      ['Skill Four', 'Category', 'Intermediate'],
      ['Skill Five', 'Category', 'Intermediate'],
      ['Skill Six', 'Category', 'Beginner'],
    ],
    projects: [
      ['Project One', 'A short project description: what you built, the problem it solved, and the result you can point to.', ['Technology', 'Technology']],
      ['Project Two', 'A short project description: what you built, the problem it solved, and the result you can point to.', ['Technology', 'Technology']],
    ],
    experience: [
      ['Company Name', 'Your Role', 'City', '2022', 'Present', true, 'One or two lines on what you owned and what changed because of it.'],
      ['Company Name', 'Previous Role', 'City', '2019', '2022', false, 'One or two lines on what you owned and what changed because of it.'],
    ],
    certifications: [['Certification Name', 'Issuing Organisation', '2023']],
    education: [['University Name', 'Degree Name', 'Field of Study', '2017', '2019']],
  },
  ar: {
    fullName: 'اسمك هنا',
    role: 'مسماك الوظيفي',
    about:
      'هنا تُكتب نبذة قصيرة عنك: ماذا تعمل، ونوع الأعمال التي تقبلها، وما تبحث عنه بعد ذلك. سطران أو ثلاثة تكفي.',
    location: 'مدينتك، بلدك',
    email: 'you@example.com',
    skills: [
      ['مهارة أولى', 'تصنيف', 'Expert'],
      ['مهارة ثانية', 'تصنيف', 'Advanced'],
      ['مهارة ثالثة', 'تصنيف', 'Advanced'],
      ['مهارة رابعة', 'تصنيف', 'Intermediate'],
      ['مهارة خامسة', 'تصنيف', 'Intermediate'],
      ['مهارة سادسة', 'تصنيف', 'Beginner'],
    ],
    projects: [
      ['مشروع أول', 'وصف قصير للمشروع: ما الذي بنيته، وما المشكلة التي حلها، وما النتيجة التي تستطيع ذكرها.', ['تقنية', 'تقنية']],
      ['مشروع ثانٍ', 'وصف قصير للمشروع: ما الذي بنيته، وما المشكلة التي حلها، وما النتيجة التي تستطيع ذكرها.', ['تقنية', 'تقنية']],
    ],
    experience: [
      ['اسم الشركة', 'مسماك الوظيفي', 'المدينة', '2022', 'الآن', true, 'سطر أو سطران عمّا توليته وما الذي تغيّر بسببه.'],
      ['اسم الشركة', 'مسمى سابق', 'المدينة', '2019', '2022', false, 'سطر أو سطران عمّا توليته وما الذي تغيّر بسببه.'],
    ],
    certifications: [['اسم الشهادة', 'الجهة المانحة', '2023']],
    education: [['اسم الجامعة', 'اسم الدرجة', 'التخصص', '2017', '2019']],
  },
};

function buildDemo(templateId: string, arabic: boolean): TemplateDemo | null {
  const preset = MODES[templateId];
  if (!preset) return null;
  const copy = arabic ? COPY.ar : COPY.en;
  const now = '2026-01-01T00:00:00.000Z';

  const portfolio: PortfolioData = {
    id: 'demo-' + templateId,
    userId: 'demo',
    slug: 'demo-' + templateId,
    isPublished: false,
    templateId: templateId as TemplateId,
    theme: {
      primaryColor: preset.accent,
      backgroundMode: preset.mode,
      fontPairing: preset.font,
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
      title: copy.fullName + ' — ' + copy.role,
      description: copy.about.slice(0, 140),
      keywords: [],
    },
    views: 0,
    updatedAt: now,
  };

  const profile: ProfileData = {
    id: 'demo-profile-' + templateId,
    userId: 'demo',
    fullName: copy.fullName,
    professionalTitle: copy.role,
    avatarUrl: abstractMark(preset.accent, preset.avatarBg),
    aboutMe: copy.about,
    email: copy.email,
    phone: '',
    location: copy.location,
    socialLinks: {
      github: 'https://example.com',
      linkedin: 'https://example.com',
      x: '',
      website: 'https://example.com',
    },
    education: copy.education.map(function (e, i) {
      return {
        id: 'demo-edu-' + templateId + '-' + i,
        institution: e[0],
        degree: e[1],
        field: e[2],
        startYear: e[3],
        endYear: e[4],
        description: '',
      };
    }),
    experience: copy.experience.map(function (x, i) {
      return {
        id: 'demo-exp-' + templateId + '-' + i,
        company: x[0],
        role: x[1],
        location: x[2],
        startDate: x[3],
        endDate: x[4],
        current: x[5],
        description: x[6],
      };
    }),
    certifications: copy.certifications.map(function (c, i) {
      return {
        id: 'demo-cert-' + templateId + '-' + i,
        name: c[0],
        issuer: c[1],
        issueDate: c[2],
        credentialId: '',
        credentialUrl: '',
        certificateFileUrl: '',
      };
    }),
    updatedAt: now,
  };

  const skills: SkillItem[] = copy.skills.map(function (s, i) {
    return {
      id: 'demo-skill-' + templateId + '-' + i,
      userId: 'demo',
      name: s[0],
      category: s[1],
      level: s[2],
      order: i,
      createdAt: now,
    };
  });

  const projects: ProjectItem[] = copy.projects.map(function (p, i) {
    return {
      id: 'demo-project-' + templateId + '-' + i,
      userId: 'demo',
      title: p[0],
      description: p[1],
      technologies: p[2],
      imageUrl: '',
      githubUrl: 'https://example.com',
      liveUrl: '',
      featured: i === 0,
      source: 'manual',
      order: i,
      createdAt: now,
    };
  });

  return { mode: preset.mode, font: preset.font, accent: preset.accent, payload: { portfolio, profile, skills, projects } };
}

export function demoFor(templateId: string, arabic: boolean): TemplateDemo | null {
  if (!templateId) return null;
  if (!Object.prototype.hasOwnProperty.call(MODES, templateId)) return null;
  return buildDemo(templateId, arabic);
}
