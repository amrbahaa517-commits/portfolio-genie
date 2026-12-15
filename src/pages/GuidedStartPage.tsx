import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Download, Plus, Trash2 } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { apiRequest } from '../lib/api.ts';
import type { PortfolioData, ProfileData, TemplateId } from '../types.ts';

interface SkillRow { name: string; category: string; level: string }
interface ProjectRow { title: string; description: string; technologies: string; githubUrl: string; liveUrl: string }
interface ExperienceRow { company: string; role: string; startDate: string; endDate: string; current: boolean; description: string }
interface EducationRow { institution: string; degree: string; field: string; startYear: string; endYear: string }

const TEMPLATE_OPTIONS: Array<{ id: TemplateId; label: string }> = [
  { id: 'editorial', label: 'Editorial' },
  { id: 'obsidian', label: 'Obsidian (Dark)' },
  { id: 'bento', label: 'Bento Grid' },
  { id: 'monograph', label: 'Monograph' },
  { id: 'aurora', label: 'Aurora (Dark Gradient)' },
  { id: 'slate', label: 'Slate (Minimal Light)' },
  { id: 'terminal', label: 'Terminal (Mono Dark)' },
  { id: 'gallery', label: 'Gallery (Image First)' },
];

const LEVELS = ['Beginner', 'Intermediate', 'Advanced', 'Expert'];

const emptyProject = (): ProjectRow => ({ title: '', description: '', technologies: '', githubUrl: '', liveUrl: '' });
const emptyExperience = (): ExperienceRow => ({
  company: '', role: '', startDate: '', endDate: '', current: false, description: '',
});
const emptyEducation = (): EducationRow => ({ institution: '', degree: '', field: '', startYear: '', endYear: '' });

const inputClass =
  'w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100';
const labelClass = 'block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1';

export function GuidedStartPage() {
  const { user } = useAuth();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [professionalTitle, setProfessionalTitle] = useState('');
  const [location, setLocation] = useState('');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState('');
  const [github, setGithub] = useState('');
  const [linkedin, setLinkedin] = useState('');
  const [website, setWebsite] = useState('');
  const [aboutMe, setAboutMe] = useState('');

  const [skillRows, setSkillRows] = useState<SkillRow[]>([{ name: '', category: 'Frontend', level: 'Intermediate' }]);
  const [projectRows, setProjectRows] = useState<ProjectRow[]>([emptyProject()]);
  const [experienceRows, setExperienceRows] = useState<ExperienceRow[]>([emptyExperience()]);
  const [educationRows, setEducationRows] = useState<EducationRow[]>([emptyEducation()]);
  const [templateId, setTemplateId] = useState<TemplateId>('editorial');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [slug, setSlug] = useState('');

  const updateSkill = (index: number, patch: Partial<SkillRow>) => {
    setSkillRows((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };
  const updateProject = (index: number, patch: Partial<ProjectRow>) => {
    setProjectRows((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };
  const updateExperience = (index: number, patch: Partial<ExperienceRow>) => {
    setExperienceRows((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };
  const updateEducation = (index: number, patch: Partial<EducationRow>) => {
    setEducationRows((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!fullName.trim()) {
      setError('Your full name is required.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      const experience = experienceRows.filter((row) => row.company.trim() || row.role.trim());
      const education = educationRows.filter((row) => row.institution.trim() || row.degree.trim());
      const skills = skillRows.filter((row) => row.name.trim());
      const projects = projectRows.filter((row) => row.title.trim());

      await apiRequest<{ profile: ProfileData }>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          fullName: fullName.trim(),
          professionalTitle: professionalTitle.trim(),
          aboutMe: aboutMe.trim(),
          email: email.trim(),
          phone: phone.trim(),
          location: location.trim(),
          avatarUrl: user?.avatarUrl || '',
          socialLinks: { github: github.trim(), linkedin: linkedin.trim(), x: '', website: website.trim() },
          experience,
          education,
          certifications: [],
        }),
      });

      for (const row of skills) {
        await apiRequest('/api/skills', {
          method: 'POST',
          body: JSON.stringify({
            name: row.name.trim(),
            category: row.category.trim() || 'General',
            level: row.level,
          }),
        });
      }

      for (const row of projects) {
        await apiRequest('/api/projects', {
          method: 'POST',
          body: JSON.stringify({
            title: row.title.trim(),
            description: row.description.trim(),
            technologies: row.technologies,
            githubUrl: row.githubUrl.trim(),
            liveUrl: row.liveUrl.trim(),
          }),
        });
      }

      const saved = await apiRequest<{ portfolio: PortfolioData }>('/api/portfolio', {
        method: 'PUT',
        body: JSON.stringify({ templateId, isPublished: true }),
      });
      setSlug(saved.portfolio.slug);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your details.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout title="Start from scratch" breadcrumb="No CV? Fill this in">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Build your portfolio and CV without a CV file</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Fill in what you have. Everything you type here becomes your published portfolio and your downloadable CV, from the same data.
          </p>
        </div>

        {slug && (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-5">
            <p className="flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="w-4 h-4" /> Your portfolio is live and your CV is ready.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link
                to={'/p/' + slug}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
              >
                Open my portfolio <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                to={'/cv/' + slug}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
              >
                <Download className="w-3.5 h-3.5" /> View and download my CV
              </Link>
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">1. Who you are</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass}>Full name</label>
                <input className={inputClass} value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Your name as it should appear" />
              </div>
              <div>
                <label className={labelClass}>Professional title</label>
                <input className={inputClass} value={professionalTitle} onChange={(e) => setProfessionalTitle(e.target.value)} placeholder="Front-end developer" />
              </div>
              <div>
                <label className={labelClass}>Location</label>
                <input className={inputClass} value={location} onChange={(e) => setLocation(e.target.value)} placeholder="City, Country" />
              </div>
              <div>
                <label className={labelClass}>Email</label>
                <input className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
              </div>
              <div>
                <label className={labelClass}>Phone</label>
                <input className={inputClass} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+20 ..." />
              </div>
              <div>
                <label className={labelClass}>About you</label>
                <textarea className={inputClass} rows={3} value={aboutMe} onChange={(e) => setAboutMe(e.target.value)} placeholder="Two or three sentences about what you build and what you are learning." />
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">2. Links</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className={labelClass}>GitHub</label>
                <input className={inputClass} value={github} onChange={(e) => setGithub(e.target.value)} placeholder="github.com/you" />
              </div>
              <div>
                <label className={labelClass}>LinkedIn</label>
                <input className={inputClass} value={linkedin} onChange={(e) => setLinkedin(e.target.value)} placeholder="linkedin.com/in/you" />
              </div>
              <div>
                <label className={labelClass}>Website</label>
                <input className={inputClass} value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="yoursite.com" />
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">3. Skills</h2>
              <button
                type="button"
                onClick={() => setSkillRows((prev) => [...prev, { name: '', category: 'Frontend', level: 'Intermediate' }])}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                <Plus className="w-3.5 h-3.5" /> Add skill
              </button>
            </div>
            {skillRows.map((row, index) => (
              <div key={index} className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto] items-center">
                <input className={inputClass} value={row.name} onChange={(e) => updateSkill(index, { name: e.target.value })} placeholder="React" />
                <input className={inputClass} value={row.category} onChange={(e) => updateSkill(index, { category: e.target.value })} placeholder="Frontend" />
                <select className={inputClass} value={row.level} onChange={(e) => updateSkill(index, { level: e.target.value })}>
                  {LEVELS.map((level) => (
                    <option key={level} value={level}>{level}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setSkillRows((prev) => prev.filter((_, i) => i !== index))}
                  className="p-2 text-slate-400 hover:text-red-600"
                  aria-label="Remove skill"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">4. Projects</h2>
              <button
                type="button"
                onClick={() => setProjectRows((prev) => [...prev, emptyProject()])}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                <Plus className="w-3.5 h-3.5" /> Add project
              </button>
            </div>
            {projectRows.map((row, index) => (
              <div key={index} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500">Project {index + 1}</span>
                  <button
                    type="button"
                    onClick={() => setProjectRows((prev) => prev.filter((_, i) => i !== index))}
                    className="p-1 text-slate-400 hover:text-red-600"
                    aria-label="Remove project"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input className={inputClass} value={row.title} onChange={(e) => updateProject(index, { title: e.target.value })} placeholder="Project name" />
                  <input className={inputClass} value={row.technologies} onChange={(e) => updateProject(index, { technologies: e.target.value })} placeholder="React, Node.js" />
                  <input className={inputClass} value={row.githubUrl} onChange={(e) => updateProject(index, { githubUrl: e.target.value })} placeholder="GitHub link" />
                  <input className={inputClass} value={row.liveUrl} onChange={(e) => updateProject(index, { liveUrl: e.target.value })} placeholder="Live link" />
                </div>
                <textarea className={inputClass} rows={2} value={row.description} onChange={(e) => updateProject(index, { description: e.target.value })} placeholder="What it does and what you built." />
              </div>
            ))}
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">5. Experience</h2>
              <button
                type="button"
                onClick={() => setExperienceRows((prev) => [...prev, emptyExperience()])}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                <Plus className="w-3.5 h-3.5" /> Add experience
              </button>
            </div>
            {experienceRows.map((row, index) => (
              <div key={index} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                <div className="grid gap-2 sm:grid-cols-2">
                  <input className={inputClass} value={row.role} onChange={(e) => updateExperience(index, { role: e.target.value })} placeholder="Role" />
                  <input className={inputClass} value={row.company} onChange={(e) => updateExperience(index, { company: e.target.value })} placeholder="Company" />
                  <input className={inputClass} value={row.startDate} onChange={(e) => updateExperience(index, { startDate: e.target.value })} placeholder="Start (2024)" />
                  <input className={inputClass} value={row.endDate} onChange={(e) => updateExperience(index, { endDate: e.target.value })} placeholder="End (2025 or Present)" />
                </div>
                <textarea className={inputClass} rows={2} value={row.description} onChange={(e) => updateExperience(index, { description: e.target.value })} placeholder="What you did." />
                <button
                  type="button"
                  onClick={() => setExperienceRows((prev) => prev.filter((_, i) => i !== index))}
                  className="text-xs text-slate-400 hover:text-red-600"
                >
                  Remove
                </button>
              </div>
            ))}
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">6. Education</h2>
              <button
                type="button"
                onClick={() => setEducationRows((prev) => [...prev, emptyEducation()])}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                <Plus className="w-3.5 h-3.5" /> Add education
              </button>
            </div>
            {educationRows.map((row, index) => (
              <div key={index} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                <div className="grid gap-2 sm:grid-cols-2">
                  <input className={inputClass} value={row.institution} onChange={(e) => updateEducation(index, { institution: e.target.value })} placeholder="University / school" />
                  <input className={inputClass} value={row.degree} onChange={(e) => updateEducation(index, { degree: e.target.value })} placeholder="Degree" />
                  <input className={inputClass} value={row.field} onChange={(e) => updateEducation(index, { field: e.target.value })} placeholder="Field" />
                  <div className="grid grid-cols-2 gap-2">
                    <input className={inputClass} value={row.startYear} onChange={(e) => updateEducation(index, { startYear: e.target.value })} placeholder="2023" />
                    <input className={inputClass} value={row.endYear} onChange={(e) => updateEducation(index, { endYear: e.target.value })} placeholder="2027" />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEducationRows((prev) => prev.filter((_, i) => i !== index))}
                  className="text-xs text-slate-400 hover:text-red-600"
                >
                  Remove
                </button>
              </div>
            ))}
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">7. Look</h2>
            <select className={inputClass} value={templateId} onChange={(e) => setTemplateId(e.target.value as TemplateId)}>
              {TEMPLATE_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>{option.label}</option>
              ))}
            </select>
          </section>

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {saving ? 'Building...' : 'Build my portfolio and CV'}
            </button>
            <span className="text-xs text-slate-500">Both are generated from these fields, and you can edit any of them later.</span>
          </div>
        </form>
      </div>
    </DashboardLayout>
  );
}
