import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Award, Check, FileText, Plus, Save, Trash2, Upload } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { SafeImage } from '../components/SafeImage.tsx';
import { apiRequest } from '../lib/api.ts';
import { useLanguage } from '../context/LanguageContext.tsx';
import type { CertificationItem, EducationItem, ExperienceItem, ProfileData } from '../types.ts';

export function ProfileEditorPage() {
  const { language } = useLanguage();
  const isAr = language === 'ar';
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingCertId, setUploadingCertId] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    apiRequest<{ profile: ProfileData }>('/api/profile')
      .then((res) => {
        if (active) setProfile(res.profile);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load profile.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    setError('');
    setSavedNotice(false);
    try {
      const res = await apiRequest<{ profile: ProfileData }>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify(profile),
      });
      setProfile(res.profile);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const addExperience = () => {
    if (!profile) return;
    const next: ExperienceItem = {
      id: `exp_${Date.now()}`,
      company: '',
      role: '',
      location: '',
      startDate: '',
      endDate: '',
      current: false,
      description: '',
    };
    setProfile({ ...profile, experience: [next, ...profile.experience] });
  };

  const updateExperience = (id: string, patch: Partial<ExperienceItem>) => {
    if (!profile) return;
    setProfile({
      ...profile,
      experience: profile.experience.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    });
  };

  const removeExperience = (id: string) => {
    if (!profile) return;
    setProfile({
      ...profile,
      experience: profile.experience.filter((item) => item.id !== id),
    });
  };

  const addEducation = () => {
    if (!profile) return;
    const next: EducationItem = {
      id: `edu_${Date.now()}`,
      institution: '',
      degree: '',
      field: '',
      startYear: '',
      endYear: '',
      description: '',
    };
    setProfile({ ...profile, education: [next, ...profile.education] });
  };

  const updateEducation = (id: string, patch: Partial<EducationItem>) => {
    if (!profile) return;
    setProfile({
      ...profile,
      education: profile.education.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    });
  };

  const removeEducation = (id: string) => {
    if (!profile) return;
    setProfile({
      ...profile,
      education: profile.education.filter((item) => item.id !== id),
    });
  };

  const addCertification = () => {
    if (!profile) return;
    const next: CertificationItem = {
      id: `cert_${Date.now()}`,
      name: '',
      issuer: '',
      issueDate: '',
      credentialId: '',
      credentialUrl: '',
      certificateFileUrl: '',
    };
    setProfile({
      ...profile,
      certifications: [next, ...(profile.certifications || [])],
    });
  };

  const updateCertification = (id: string, patch: Partial<CertificationItem>) => {
    if (!profile) return;
    setProfile({
      ...profile,
      certifications: (profile.certifications || []).map((c) =>
        c.id === id ? { ...c, ...patch } : c,
      ),
    });
  };

  const removeCertification = (id: string) => {
    if (!profile) return;
    setProfile({
      ...profile,
      certifications: (profile.certifications || []).filter((c) => c.id !== id),
    });
  };

  const handleCertFileUpload = async (certId: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !profile) return;

    const lower = file.name.toLowerCase();
    const mime = file.type.toLowerCase() || (lower.endsWith('.pdf') ? 'application/pdf' : '');
    const allowed = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!allowed.includes(mime)) {
      setError('Unsupported certificate format. Please upload a PDF, PNG, JPG, or WebP.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Certificate file must be 8 MB or smaller.');
      return;
    }

    setError('');
    setUploadingCertId(certId);
    try {
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const res = typeof reader.result === 'string' ? reader.result : '';
          const idx = res.indexOf(',');
          resolve(idx >= 0 ? res.slice(idx + 1) : res);
        };
        reader.onerror = () => reject(new Error('Failed to read certificate file.'));
        reader.readAsDataURL(file);
      });

      const res = await apiRequest<{ certificateFileUrl: string }>('/api/profile/certificate', {
        method: 'POST',
        body: JSON.stringify({
          certificationId: certId,
          mimeType: mime,
          dataBase64,
        }),
      });
      updateCertification(certId, { certificateFileUrl: res.certificateFileUrl });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload certificate.');
    } finally {
      setUploadingCertId(null);
    }
  };

  return (
    <DashboardLayout title="Profile Editor" breadcrumb="Dashboard / Profile">
      {error && (
        <div role="alert" className="mb-6 p-4 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {loading || !profile ? (
        <div className="h-64 rounded-xl bg-slate-200/70 dark:bg-slate-800/50 animate-pulse" />
      ) : (
        <form onSubmit={handleSave} className="space-y-8">
          {/* Basic Identity */}
          <section className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Identity & Bio</h2>
              {savedNotice && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  <Check className="w-3.5 h-3.5" />
                  Saved
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              <div className="md:col-span-3 flex flex-col items-start gap-3">
                <div className="w-28 h-28 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800">
                  <SafeImage
                    src={profile.avatarUrl}
                    alt={profile.fullName || 'Profile avatar'}
                    className="w-full h-full object-cover"
                    fallbackTitle="No Avatar"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setProfile({
                      ...profile,
                      avatarUrl: '/src/assets/images/avatar_developer_portrait_1797020705483.jpg',
                    })
                  }
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Use studio portrait sample
                </button>
              </div>

              <div className="md:col-span-9 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={profile.fullName}
                    onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    Professional Title
                  </label>
                  <input
                    type="text"
                    value={profile.professionalTitle}
                    onChange={(e) => setProfile({ ...profile, professionalTitle: e.target.value })}
                    placeholder="Senior Full-Stack Engineer"
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    Profile Picture URL
                  </label>
                  <input
                    type="text"
                    value={profile.avatarUrl}
                    onChange={(e) => setProfile({ ...profile, avatarUrl: e.target.value })}
                    placeholder="https://..."
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    About Me
                  </label>
                  <textarea
                    rows={5}
                    value={profile.aboutMe}
                    onChange={(e) => setProfile({ ...profile, aboutMe: e.target.value })}
                    placeholder="Summarize your engineering background, specialization, and impact..."
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Contact & Socials */}
          <section className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h2 className="text-base font-semibold">Contact & Social Links</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Public Contact Email
                </label>
                <input
                  type="email"
                  value={profile.email}
                  onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Phone Number
                </label>
                <input
                  type="text"
                  value={profile.phone}
                  onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                  placeholder="+20 100 ..."
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Location
                </label>
                <input
                  type="text"
                  value={profile.location}
                  onChange={(e) => setProfile({ ...profile, location: e.target.value })}
                  placeholder="Cairo, Egypt"
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  GitHub URL
                </label>
                <input
                  type="url"
                  value={profile.socialLinks.github}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      socialLinks: { ...profile.socialLinks, github: e.target.value },
                    })
                  }
                  placeholder="https://github.com/username"
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  LinkedIn URL
                </label>
                <input
                  type="url"
                  value={profile.socialLinks.linkedin}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      socialLinks: { ...profile.socialLinks, linkedin: e.target.value },
                    })
                  }
                  placeholder="https://linkedin.com/in/username"
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  X / Twitter URL
                </label>
                <input
                  type="url"
                  value={profile.socialLinks.x}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      socialLinks: { ...profile.socialLinks, x: e.target.value },
                    })
                  }
                  placeholder="https://x.com/username"
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Personal Website
                </label>
                <input
                  type="url"
                  value={profile.socialLinks.website}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      socialLinks: { ...profile.socialLinks, website: e.target.value },
                    })
                  }
                  placeholder="https://yourdomain.dev"
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
          </section>

          {/* Experience */}
          <section className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Experience</h2>
              <button
                type="button"
                onClick={addExperience}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Role</span>
              </button>
            </div>

            {profile.experience.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No experience entries yet. Add internships, freelance roles, or engineering positions.
              </p>
            ) : (
              <div className="space-y-4">
                {profile.experience.map((exp) => (
                  <div
                    key={exp.id}
                    className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        type="text"
                        placeholder="Role (e.g. Backend Engineer)"
                        value={exp.role}
                        onChange={(e) => updateExperience(exp.id, { role: e.target.value })}
                        className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <input
                        type="text"
                        placeholder="Company"
                        value={exp.company}
                        onChange={(e) => updateExperience(exp.id, { company: e.target.value })}
                        className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <input
                        type="text"
                        placeholder="Location"
                        value={exp.location}
                        onChange={(e) => updateExperience(exp.id, { location: e.target.value })}
                        className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                      <input
                        type="text"
                        placeholder="Start (e.g. 2023-05)"
                        value={exp.startDate}
                        onChange={(e) => updateExperience(exp.id, { startDate: e.target.value })}
                        className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <input
                        type="text"
                        placeholder="End (e.g. 2025-01)"
                        disabled={exp.current}
                        value={exp.current ? 'Present' : exp.endDate}
                        onChange={(e) => updateExperience(exp.id, { endDate: e.target.value })}
                        className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50"
                      />
                      <div className="flex items-center justify-between">
                        <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={exp.current}
                            onChange={(e) => updateExperience(exp.id, { current: e.target.checked })}
                            className="rounded border-slate-300"
                          />
                          <span>Current role</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => removeExperience(exp.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                          aria-label="Remove experience"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={2}
                      placeholder="Key achievements and technical contributions..."
                      value={exp.description}
                      onChange={(e) => updateExperience(exp.id, { description: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Education */}
          <section className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Education</h2>
              <button
                type="button"
                onClick={addEducation}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Education</span>
              </button>
            </div>

            {profile.education.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Add your university degree, DEPI training track, or engineering certifications.
              </p>
            ) : (
              <div className="space-y-4">
                {profile.education.map((edu) => (
                  <div
                    key={edu.id}
                    className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        placeholder="Institution (e.g. Cairo University)"
                        value={edu.institution}
                        onChange={(e) => updateEducation(edu.id, { institution: e.target.value })}
                        className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <input
                        type="text"
                        placeholder="Degree / Program"
                        value={edu.degree}
                        onChange={(e) => updateEducation(edu.id, { degree: e.target.value })}
                        className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-center">
                      <input
                        type="text"
                        placeholder="Field of Study"
                        value={edu.field}
                        onChange={(e) => updateEducation(edu.id, { field: e.target.value })}
                        className="sm:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <input
                        type="text"
                        placeholder="Start Year"
                        value={edu.startYear}
                        onChange={(e) => updateEducation(edu.id, { startYear: e.target.value })}
                        className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="End Year"
                          value={edu.endYear}
                          onChange={(e) => updateEducation(edu.id, { endYear: e.target.value })}
                          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                        <button
                          type="button"
                          onClick={() => removeEducation(edu.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                          aria-label="Remove education"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={2}
                      placeholder="Honors, coursework, or capstone summary..."
                      value={edu.description}
                      onChange={(e) => updateEducation(edu.id, { description: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Certifications & Credentials */}
          <section className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-blue-600" />
                <h2 className="text-base font-semibold">Certifications &amp; Credentials</h2>
              </div>
              <button
                type="button"
                onClick={addCertification}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Certification</span>
              </button>
            </div>

            {(profile.certifications || []).length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Add accredited certifications (e.g. CCNA, AWS, DEPI) and attach PDF or image proof so visitors can view them directly.
              </p>
            ) : (
              <div className="space-y-4">
                {(profile.certifications || []).map((cert) => (
                  <div
                    key={cert.id}
                    className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        type="text"
                        placeholder="Certification Name (e.g. Cisco CCNA)"
                        value={cert.name}
                        onChange={(e) => updateCertification(cert.id, { name: e.target.value })}
                        className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <input
                        type="text"
                        placeholder="Issuing Organization (e.g. Cisco)"
                        value={cert.issuer}
                        onChange={(e) => updateCertification(cert.id, { issuer: e.target.value })}
                        className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <input
                        type="text"
                        placeholder="Issue Date (e.g. 2025-01)"
                        value={cert.issueDate}
                        onChange={(e) => updateCertification(cert.id, { issueDate: e.target.value })}
                        className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                      <input
                        type="text"
                        placeholder="Credential ID (optional)"
                        value={cert.credentialId}
                        onChange={(e) => updateCertification(cert.id, { credentialId: e.target.value })}
                        className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <input
                        type="url"
                        placeholder="Verification URL (optional)"
                        value={cert.credentialUrl}
                        onChange={(e) => updateCertification(cert.id, { credentialUrl: e.target.value })}
                        className="sm:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex flex-wrap items-center gap-3">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                          <Upload className="w-3.5 h-3.5 text-blue-600" />
                          <span>
                            {uploadingCertId === cert.id
                              ? 'Uploading...'
                              : cert.certificateFileUrl
                                ? 'Replace Certificate File'
                                : 'Upload Certificate (PDF / Image)'}
                          </span>
                          <input
                            type="file"
                            accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
                            onChange={(e) => handleCertFileUpload(cert.id, e)}
                            className="hidden"
                          />
                        </label>
                        {cert.certificateFileUrl && (
                          <a
                            href={cert.certificateFileUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>Certificate Attached</span>
                          </a>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeCertification(cert.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                        aria-label="Remove certification"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Arabic content: every translatable field has an Arabic box here.
              A field left empty falls back to the primary text on the public page. */}
          <section className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <div>
              <h2 className="text-base font-semibold">Arabic content</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Write the Arabic version here. Any field you leave empty shows the English text on the public page.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Professional title</label>
                <input dir="rtl" type="text" value={profile.professionalTitleAr ?? ''} onChange={(e) => setProfile({ ...profile, professionalTitleAr: e.target.value })} placeholder={isAr ? 'مطوّر واجهات أمامية' : 'Front-end developer, in Arabic'} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Location</label>
                <input dir="rtl" type="text" value={profile.locationAr ?? ''} onChange={(e) => setProfile({ ...profile, locationAr: e.target.value })} placeholder={isAr ? 'دمنهور، مصر' : 'City, country, in Arabic'} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">About you</label>
                <textarea dir="rtl" rows={4} value={profile.aboutMeAr ?? ''} onChange={(e) => setProfile({ ...profile, aboutMeAr: e.target.value })} placeholder={isAr ? 'اكتب نبذتك بالعربي...' : 'Write your bio in Arabic'} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
            </div>
            {profile.experience.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold">Experience</h3>
                {profile.experience.map((exp) => (
                  <div key={exp.id} className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input dir="rtl" type="text" placeholder={isAr ? 'المسمى الوظيفي' : 'Job title, in Arabic'} value={exp.roleAr ?? ''} onChange={(e) => updateExperience(exp.id, { roleAr: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                      <input dir="rtl" type="text" placeholder={isAr ? 'اسم الشركة' : 'Company name, in Arabic'} value={exp.companyAr ?? ''} onChange={(e) => updateExperience(exp.id, { companyAr: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    </div>
                    <textarea dir="rtl" rows={2} placeholder={isAr ? 'وصف مختصر بالعربي' : 'Short description, in Arabic'} value={exp.descriptionAr ?? ''} onChange={(e) => updateExperience(exp.id, { descriptionAr: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  </div>
                ))}
              </div>
            )}
            {profile.education.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold">Education</h3>
                {profile.education.map((edu) => (
                  <div key={edu.id} className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input dir="rtl" type="text" placeholder={isAr ? 'الدرجة العلمية' : 'Degree, in Arabic'} value={edu.degreeAr ?? ''} onChange={(e) => updateEducation(edu.id, { degreeAr: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                      <input dir="rtl" type="text" placeholder={isAr ? 'التخصص' : 'Field of study, in Arabic'} value={edu.fieldAr ?? ''} onChange={(e) => updateEducation(edu.id, { fieldAr: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    </div>
                    <textarea dir="rtl" rows={2} placeholder={isAr ? 'وصف مختصر بالعربي' : 'Short description, in Arabic'} value={edu.descriptionAr ?? ''} onChange={(e) => updateEducation(edu.id, { descriptionAr: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  </div>
                ))}
              </div>
            )}
            {profile.certifications.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold">Certifications</h3>
                {profile.certifications.map((cert) => (
                  <div key={cert.id} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input dir="rtl" type="text" placeholder={isAr ? 'اسم الشهادة' : 'Certificate name, in Arabic'} value={cert.nameAr ?? ''} onChange={(e) => updateCertification(cert.id, { nameAr: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <input dir="rtl" type="text" placeholder={isAr ? 'جهة الإصدار' : 'Issuer, in Arabic'} value={cert.issuerAr ?? ''} onChange={(e) => updateCertification(cert.id, { issuerAr: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="flex items-center justify-end gap-3">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Profile'}</span>
            </button>
          </div>
        </form>
      )}
    </DashboardLayout>
  );
}

