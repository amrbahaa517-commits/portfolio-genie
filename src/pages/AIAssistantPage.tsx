import { useEffect, useState } from 'react';
import { AlertCircle, Bot, Check, Copy, Plus, RefreshCw } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { apiRequest } from '../lib/api.ts';
import type { PortfolioData, ProfileData, ProjectItem, SkillItem, SuggestedSkill } from '../types.ts';

type AiTab = 'about_me' | 'improve_project' | 'rewrite_experience' | 'suggest_skills' | 'seo_metadata';

export function AIAssistantPage() {
  const { providersStatus } = useAuth();
  const [activeTab, setActiveTab] = useState<AiTab>('about_me');
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [portfolio, setPortfolio] = useState<PortfolioData | null>(null);

  // Inputs & outputs
  const [targetRole, setTargetRole] = useState('');
  const [tone, setTone] = useState('confident and concise');
  const [notes, setNotes] = useState('');
  const [aboutOutput, setAboutOutput] = useState('');

  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [projectTech, setProjectTech] = useState('');
  const [projectDraft, setProjectDraft] = useState('');
  const [projectOutput, setProjectOutput] = useState('');

  const [rewriteRole, setRewriteRole] = useState('');
  const [rewriteDraft, setRewriteDraft] = useState('');
  const [rewriteOutput, setRewriteOutput] = useState('');
  const [copiedRewrite, setCopiedRewrite] = useState(false);

  const [suggestions, setSuggestions] = useState<SuggestedSkill[]>([]);
  const [addedSkills, setAddedSkills] = useState<Set<string>>(new Set());

  const [seoFocus, setSeoFocus] = useState('');
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDesc, setSeoDesc] = useState('');
  const [seoKeywords, setSeoKeywords] = useState('');

  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    Promise.all([
      apiRequest<{ profile: ProfileData }>('/api/profile'),
      apiRequest<{ projects: ProjectItem[] }>('/api/projects'),
      apiRequest<{ portfolio: PortfolioData }>('/api/portfolio'),
    ])
      .then(([pRes, prRes, pfRes]) => {
        setProfile(pRes.profile);
        setTargetRole(pRes.profile.professionalTitle || 'Full-Stack Developer');
        setProjects(prRes.projects);
        setPortfolio(pfRes.portfolio);
        if (prRes.projects.length > 0) {
          const first = prRes.projects[0];
          setSelectedProjectId(first.id);
          setProjectTitle(first.title);
          setProjectTech(first.technologies.join(', '));
          setProjectDraft(first.description);
        }
        if (pfRes.portfolio) {
          setSeoTitle(pfRes.portfolio.seo.title);
          setSeoDesc(pfRes.portfolio.seo.description);
          setSeoKeywords(pfRes.portfolio.seo.keywords.join(', '));
        }
      })
      .catch(() => {
        // Handled cleanly on interaction
      });
  }, []);

  const handleSelectProject = (id: string) => {
    setSelectedProjectId(id);
    const found = projects.find((p) => p.id === id);
    if (found) {
      setProjectTitle(found.title);
      setProjectTech(found.technologies.join(', '));
      setProjectDraft(found.description);
    }
  };

  const handleGenerate = async () => {
    setError('');
    setSuccessMsg('');
    setGenerating(true);
    try {
      if (activeTab === 'about_me') {
        const res = await apiRequest<{ result: string }>('/api/ai/generate', {
          method: 'POST',
          body: JSON.stringify({
            task: 'about_me',
            input: { targetRole, tone, notes },
          }),
        });
        setAboutOutput(res.result);
      } else if (activeTab === 'improve_project') {
        const res = await apiRequest<{ result: string }>('/api/ai/generate', {
          method: 'POST',
          body: JSON.stringify({
            task: 'improve_project',
            input: {
              title: projectTitle,
              technologies: projectTech,
              description: projectDraft,
            },
          }),
        });
        setProjectOutput(res.result);
      } else if (activeTab === 'rewrite_experience') {
        const res = await apiRequest<{ result: string }>('/api/ai/generate', {
          method: 'POST',
          body: JSON.stringify({
            task: 'rewrite_experience',
            input: { role: rewriteRole, text: rewriteDraft },
          }),
        });
        setRewriteOutput(res.result);
      } else if (activeTab === 'suggest_skills') {
        const res = await apiRequest<{ suggestions: SuggestedSkill[] }>('/api/ai/generate', {
          method: 'POST',
          body: JSON.stringify({
            task: 'suggest_skills',
            input: { targetRole },
          }),
        });
        setSuggestions(res.suggestions);
      } else if (activeTab === 'seo_metadata') {
        const res = await apiRequest<{
          seo: { title: string; description: string; keywords: string[] };
        }>('/api/ai/generate', {
          method: 'POST',
          body: JSON.stringify({
            task: 'seo_metadata',
            input: { focus: seoFocus },
          }),
        });
        setSeoTitle(res.seo.title);
        setSeoDesc(res.seo.description);
        setSeoKeywords(res.seo.keywords.join(', '));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const applyAboutToProfile = async () => {
    if (!profile || !aboutOutput.trim()) return;
    setSaving(true);
    setError('');
    try {
      const res = await apiRequest<{ profile: ProfileData }>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({ ...profile, aboutMe: aboutOutput.trim() }),
      });
      setProfile(res.profile);
      setSuccessMsg('Updated your About Me section in Profile.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save About Me.');
    } finally {
      setSaving(false);
    }
  };

  const applyProjectUpdate = async () => {
    if (!selectedProjectId || !projectOutput.trim()) return;
    setSaving(true);
    setError('');
    try {
      const res = await apiRequest<{ project: ProjectItem }>(`/api/projects/${selectedProjectId}`, {
        method: 'PUT',
        body: JSON.stringify({ description: projectOutput.trim() }),
      });
      setProjects((prev) => prev.map((p) => (p.id === selectedProjectId ? res.project : p)));
      setProjectDraft(res.project.description);
      setSuccessMsg(`Updated description for "${res.project.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update project.');
    } finally {
      setSaving(false);
    }
  };

  const addSuggestedSkill = async (s: SuggestedSkill) => {
    setError('');
    try {
      await apiRequest<{ skill: SkillItem }>('/api/skills', {
        method: 'POST',
        body: JSON.stringify({
          name: s.name,
          category: s.category || 'General',
          level: s.level || 'Intermediate',
        }),
      });
      setAddedSkills((prev) => new Set(prev).add(s.name));
      setSuccessMsg(`Added "${s.name}" to your Skills Manager.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add skill.');
    }
  };

  const applySeoToPortfolio = async () => {
    if (!portfolio) return;
    setSaving(true);
    setError('');
    try {
      const keywords = seoKeywords
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean);
      const res = await apiRequest<{ portfolio: PortfolioData }>('/api/portfolio', {
        method: 'PUT',
        body: JSON.stringify({
          seo: { title: seoTitle.trim(), description: seoDesc.trim(), keywords },
        }),
      });
      setPortfolio(res.portfolio);
      setSuccessMsg('Saved SEO metadata to your portfolio.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save SEO metadata.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout title="AI Writing Assistant" breadcrumb="Dashboard / AI Assistant">
      {!providersStatus.geminiConfigured && (
        <div className="mb-6 p-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-sm">
          <p className="font-semibold">Gemini API key not configured</p>
          <p className="mt-1 text-xs">
            Configure <code className="font-code">GEMINI_API_KEY</code> in your server <strong>environment variables</strong> or <code className="font-code">.env</code> file to run live AI generation.
          </p>
        </div>
      )}

      {error && (
        <div role="alert" className="mb-6 p-4 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="mb-6 p-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Segmented Tool Tabs */}
      <div className="mb-6 flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-fit">
        {(
          [
            { id: 'about_me', label: 'About Me Bio' },
            { id: 'improve_project', label: 'Project Rewriter' },
            { id: 'rewrite_experience', label: 'Content Rewriter' },
            { id: 'suggest_skills', label: 'Skill Suggestions' },
            { id: 'seo_metadata', label: 'SEO Metadata' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setActiveTab(tab.id);
              setError('');
              setSuccessMsg('');
            }}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === tab.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Controls */}
        <div className="lg:col-span-5 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          {activeTab === 'about_me' && (
            <>
              <h2 className="text-base font-semibold">Generate About Me</h2>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Target Role
                </label>
                <input
                  type="text"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Writing Tone
                </label>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="confident and concise">Confident & Concise</option>
                  <option value="executive architectural">Technical & Architectural</option>
                  <option value="warm narrative">Storytelling & Approachable</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Key Highlights to Include
                </label>
                <textarea
                  rows={4}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="DEPI graduate, built 3 React + MongoDB apps, interested in cloud systems..."
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </>
          )}

          {activeTab === 'improve_project' && (
            <>
              <h2 className="text-base font-semibold">Improve Project Description</h2>
              {projects.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    Select Existing Project
                  </label>
                  <select
                    value={selectedProjectId}
                    onChange={(e) => handleSelectProject(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Project Title
                </label>
                <input
                  type="text"
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Technologies
                </label>
                <input
                  type="text"
                  value={projectTech}
                  onChange={(e) => setProjectTech(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Draft Description
                </label>
                <textarea
                  rows={4}
                  value={projectDraft}
                  onChange={(e) => setProjectDraft(e.target.value)}
                  placeholder="Paste rough notes or your current project summary..."
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </>
          )}

          {activeTab === 'rewrite_experience' && (
            <>
              <h2 className="text-base font-semibold">Rewrite Content Professionally</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Polish work experience, internship summaries, or technical achievements into clear active-voice copy.
              </p>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Role or Section Context
                </label>
                <input
                  type="text"
                  value={rewriteRole}
                  onChange={(e) => setRewriteRole(e.target.value)}
                  placeholder="e.g. Backend Engineering Intern at NileCloud"
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Draft Content to Rewrite
                </label>
                <textarea
                  rows={5}
                  value={rewriteDraft}
                  onChange={(e) => setRewriteDraft(e.target.value)}
                  placeholder="Paste your rough notes or bullet points..."
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </>
          )}

          {activeTab === 'suggest_skills' && (
            <>
              <h2 className="text-base font-semibold">Recommend Relevant Skills</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Analyzes your current skill matrix and projects to suggest complementary capabilities.
              </p>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Target Engineering Role
                </label>
                <input
                  type="text"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </>
          )}

          {activeTab === 'seo_metadata' && (
            <>
              <h2 className="text-base font-semibold">Generate Portfolio SEO</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Generates a search-optimized page title, meta description, and keyword list for your public portfolio page.
              </p>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Optional Specialty or Region Keywords
                </label>
                <input
                  type="text"
                  value={seoFocus}
                  onChange={(e) => setSeoFocus(e.target.value)}
                  placeholder="e.g. Cairo, TypeScript, Cloud Engineering"
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </>
          )}

          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
          >
            {generating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Bot className="w-4 h-4" />}
            <span>{generating ? 'Generating...' : 'Generate with AI'}</span>
          </button>
        </div>

        {/* Right Editable Result */}
        <div className="lg:col-span-7 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          {activeTab === 'about_me' && (
            <>
              <h2 className="text-base font-semibold">Generated Bio (Editable)</h2>
              <textarea
                rows={9}
                value={aboutOutput}
                onChange={(e) => setAboutOutput(e.target.value)}
                placeholder="Your generated About Me copy will appear here. You can edit any sentence before saving it to your profile."
                className="w-full px-4 py-3 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 leading-relaxed"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={applyAboutToProfile}
                  disabled={!aboutOutput.trim() || saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-slate-900 dark:bg-blue-600 rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Apply to Profile'}
                </button>
              </div>
            </>
          )}

          {activeTab === 'improve_project' && (
            <>
              <h2 className="text-base font-semibold">Rewritten Project Summary (Editable)</h2>
              <textarea
                rows={8}
                value={projectOutput}
                onChange={(e) => setProjectOutput(e.target.value)}
                placeholder="Your improved project description will appear here for review and editing."
                className="w-full px-4 py-3 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 leading-relaxed"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={applyProjectUpdate}
                  disabled={!projectOutput.trim() || !selectedProjectId || saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-slate-900 dark:bg-blue-600 rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Updating...' : 'Save to Selected Project'}
                </button>
              </div>
            </>
          )}

          {activeTab === 'rewrite_experience' && (
            <>
              <h2 className="text-base font-semibold">Polished Content (Editable)</h2>
              <textarea
                rows={9}
                value={rewriteOutput}
                onChange={(e) => setRewriteOutput(e.target.value)}
                placeholder="Your professionally rewritten text will appear here for editing and copying."
                className="w-full px-4 py-3 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 leading-relaxed"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={!rewriteOutput.trim()}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(rewriteOutput.trim());
                      setCopiedRewrite(true);
                      setTimeout(() => setCopiedRewrite(false), 2000);
                    } catch {
                      // Ignore clipboard restrictions
                    }
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-slate-900 dark:bg-blue-600 rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  {copiedRewrite ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedRewrite ? 'Copied' : 'Copy Rewritten Text'}</span>
                </button>
              </div>
            </>
          )}

          {activeTab === 'suggest_skills' && (
            <>
              <h2 className="text-base font-semibold">Recommended Skills</h2>
              {suggestions.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400 py-8">
                  Run the recommender to generate targeted skill suggestions you can add with one click.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {suggestions.map((s) => {
                    const added = addedSkills.has(s.name);
                    return (
                      <div key={s.name} className="py-3.5 flex items-start justify-between gap-4">
                        <div>
                          <p className="text-sm font-semibold">
                            {s.name} <span className="text-xs font-normal text-slate-500">· {s.category} · {s.level}</span>
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{s.reason}</p>
                        </div>
                        <button
                          type="button"
                          disabled={added}
                          onClick={() => addSuggestedSkill(s)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 shrink-0 cursor-pointer"
                        >
                          {added ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Plus className="w-3.5 h-3.5" />}
                          <span>{added ? 'Added' : 'Add Skill'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {activeTab === 'seo_metadata' && (
            <>
              <h2 className="text-base font-semibold">Editable SEO Metadata</h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    SEO Page Title
                  </label>
                  <input
                    type="text"
                    value={seoTitle}
                    onChange={(e) => setSeoTitle(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    Meta Description
                  </label>
                  <textarea
                    rows={3}
                    value={seoDesc}
                    onChange={(e) => setSeoDesc(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    Keywords (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={seoKeywords}
                    onChange={(e) => setSeoKeywords(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={applySeoToPortfolio}
                    disabled={saving}
                    className="px-4 py-2 text-sm font-semibold text-white bg-slate-900 dark:bg-blue-600 rounded-lg cursor-pointer"
                  >
                    {saving ? 'Saving...' : 'Save SEO Metadata'}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
