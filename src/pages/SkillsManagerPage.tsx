import { useEffect, useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { apiRequest } from '../lib/api.ts';
import type { SkillItem, SkillLevel } from '../types.ts';

const CATEGORIES = ['Frontend', 'Backend', 'Languages', 'Database', 'DevOps', 'Mobile', 'AI & Data', 'Testing'];
const LEVELS: SkillLevel[] = ['Beginner', 'Intermediate', 'Advanced', 'Expert'];

export function SkillsManagerPage() {
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterCategory, setFilterCategory] = useState('All');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Frontend');
  const [level, setLevel] = useState<SkillLevel>('Advanced');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<{ skills: SkillItem[] }>('/api/skills')
      .then((res) => setSkills(res.skills))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load skills.'))
      .finally(() => setLoading(false));
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setCategory('Frontend');
    setLevel('Advanced');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    setError('');
    try {
      if (editingId) {
        const res = await apiRequest<{ skill: SkillItem }>(`/api/skills/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify({ name: name.trim(), category, level }),
        });
        setSkills((prev) => prev.map((s) => (s.id === editingId ? res.skill : s)));
      } else {
        const res = await apiRequest<{ skill: SkillItem }>('/api/skills', {
          method: 'POST',
          body: JSON.stringify({ name: name.trim(), category, level }),
        });
        setSkills((prev) => [...prev, res.skill]);
      }
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save skill.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = (skill: SkillItem) => {
    setEditingId(skill.id);
    setName(skill.name);
    setCategory(skill.category);
    setLevel(skill.level);
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/api/skills/${id}`, { method: 'DELETE' });
      setSkills((prev) => prev.filter((s) => s.id !== id));
      if (editingId === id) resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete skill.');
    }
  };

  const availableCategories = ['All', ...Array.from(new Set(skills.map((s) => s.category)))];
  const filteredSkills =
    filterCategory === 'All' ? skills : skills.filter((s) => s.category === filterCategory);

  const grouped = filteredSkills.reduce<Record<string, SkillItem[]>>((acc, item) => {
    const key = item.category || 'General';
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {});

  return (
    <DashboardLayout title="Skills Manager" breadcrumb="Dashboard / Skills">
      {error && (
        <div role="alert" className="mb-6 p-4 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-4 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">
              {editingId ? 'Edit Skill' : 'Add New Skill'}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Cancel
              </button>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Skill Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. TypeScript, MongoDB, Docker"
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Proficiency Level
            </label>
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value as SkillLevel)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{submitting ? 'Saving...' : editingId ? 'Update Skill' : 'Add Skill'}</span>
          </button>
        </form>

        {/* Skills List */}
        <div className="lg:col-span-8 space-y-5">
          {skills.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-fit">
              {availableCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilterCategory(cat)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    filterCategory === cat
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          {loading ? (
            <div className="h-48 rounded-xl bg-slate-200/70 dark:bg-slate-800/50 animate-pulse" />
          ) : filteredSkills.length === 0 ? (
            <div className="p-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
              <p className="text-sm font-medium">No skills added yet</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Add your languages, frameworks, and tools using the form on the left, or get AI suggestions.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {Object.entries(grouped).map(([cat, items]) => (
                <div
                  key={cat}
                  className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                >
                  <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100 dark:border-slate-800">
                    <h3 className="text-sm font-semibold">{cat}</h3>
                    <span className="text-xs text-slate-500 tabular-nums">{items.length}</span>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {items.map((sk) => (
                      <div key={sk.id} className="py-2.5 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{sk.name}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">{sk.level}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleEdit(sk)}
                            aria-label={`Edit ${sk.name}`}
                            className="p-1.5 text-slate-400 hover:text-blue-600 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(sk.id)}
                            aria-label={`Delete ${sk.name}`}
                            className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
