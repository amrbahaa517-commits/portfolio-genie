import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext.tsx';
import {
  AlertCircle,
  Award,
  Bot,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  FileText,
  Monitor,
  Palette,
  RefreshCw,
  Send,
  Smartphone,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { PortfolioRenderer } from '../components/PortfolioRenderer.tsx';
import { SafeImage } from '../components/SafeImage.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { apiRequest, ApiError } from '../lib/api.ts';
import { compressImageFile } from '../lib/imageCompress.ts';
import type { PortfolioData, ProfileData, ProjectItem, SkillItem, TemplateId } from '../types.ts';

interface GenerationResult {
  profile: ProfileData;
  skills: SkillItem[];
  projects: ProjectItem[];
  portfolio: PortfolioData;
  projectsNeedingImages?: Array<{ id: string; title: string }>;
  stats: {
    skillsAdded: number;
    projectsAdded: number;
    experienceCount: number;
    educationCount: number;
    certificationsCount?: number;
  };
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  appliedChanges?: string[];
  needsCertificateUploadFor?: string[];
  needsProjectImageFor?: string[];
}

interface ChatResponse {
  reply: string;
  appliedChanges: string[];
  needsCertificateUploadFor: string[];
  needsProjectImageFor: string[];
  profile: ProfileData;
  skills: SkillItem[];
  projects: ProjectItem[];
  portfolio: PortfolioData;
}

interface SelectedCvFile {
  name: string;
  size: number;
  mimeType: string;
  dataBase64: string;
}

const QUICK_CHAT_PROMPTS: Record<'en' | 'ar', string[]> = {
  en: [
    'Tighten the About Me section into a professional, concise bio',
    'Switch to dark mode and make the design look modern',
    'Add my CCNA certificate to the Certifications section',
    'Feature my best projects and group the skills',
  ],
  ar: [
    'حسّن قسم About Me ليكون احترافياً ومختصراً',
    'فعّل الوضع الداكن واجعل التصميم عصرياً',
    'أضف شهادة CCNA في قسم الشهادات',
    'اجعل المشاريع مميزة ورتّب المهارات',
  ],
};

const WELCOME_TEXT: Record<'en' | 'ar', string> = {
  en: "Welcome! I'm the portfolio assistant. Upload your photo and CV above and generate the portfolio, then talk to me here to edit any part directly (change the template or colours, improve the bio, move certificates like CCNA into the Certifications section and attach the certificate file, or add projects).",
  ar: 'أهلاً بك! أنا مساعد البورتفوليو. تقدر ترفع صورتك والـ CV فوق وتولّد البورتفوليو، وبعدها تكلمني هنا لتعديل أي جزء مباشرة (تغيير القالب أو الألوان، تحسين النبذة، نقل الشهادات مثل CCNA لقسم الشهادات ورفع ملف الشهادة، أو إضافة مشاريع).',
};

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// A failed generation must never show a bare server error. The message follows the app
// language and always says what to do next.
function describeGenerationFailure(err: unknown, isAr: boolean): string {
  const status = err instanceof ApiError ? err.status : 0;
  const raw = err instanceof Error ? err.message : '';
  if (status === 401) {
    return isAr
      ? 'انتهت الجلسة. سجّل الدخول تاني وبعدها اضغط زرار التوليد.'
      : 'Your session expired. Sign in again, then press Generate.';
  }
  if (status === 429 || /quota|rate limit|too many requests/i.test(raw)) {
    return isAr
      ? 'خدمة التوليد وصلت للحد المسموح مؤقتاً. استنى دقيقة واضغط زرار التوليد تاني.'
      : 'Generation hit its temporary limit. Wait a minute, then press Generate again.';
  }
  if (
    status === 502 ||
    status === 503 ||
    status === 504 ||
    /overload|busy|high demand|unavailable|try again in a few seconds|server was busy/i.test(raw)
  ) {
    return isAr
      ? 'خدمة التوليد مشغولة دلوقتي. الـ CV اللي رفعته لسه موجود فوق، اضغط زرار التوليد تاني بعد شوية ثواني.'
      : 'Generation is busy right now. The CV you uploaded is still there - press Generate again in a few seconds.';
  }
  return isAr
    ? 'حصلت مشكلة وأحنا بنولّد البورتفوليو، ومفيش حاجة اتغيرت في بياناتك. جرّب تاني بعد شوية، ولو المشكلة كملت كلّمني وأنا أظبطها.'
    : 'Something went wrong while generating the portfolio, and nothing in your data changed. Try again in a moment, and if it keeps happening get in touch and I will fix it.';
}

export function GeneratePortfolioPage() {
  const { language } = useLanguage();
  const isAr = language === 'ar';
  const { user, providersStatus, refreshSession } = useAuth();
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const cvInputRef = useRef<HTMLInputElement | null>(null);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [portfolio, setPortfolio] = useState<PortfolioData | null>(null);

  const [avatarUrl, setAvatarUrl] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingCertId, setUploadingCertId] = useState<string | null>(null);
  const [uploadingProjectId, setUploadingProjectId] = useState<string | null>(null);

  const [cvFile, setCvFile] = useState<SelectedCvFile | null>(null);
  const [cvText, setCvText] = useState('');
  const [targetRole, setTargetRole] = useState('');
  const [preferredTemplate, setPreferredTemplate] = useState<'auto' | TemplateId>('auto');
  const [animationStyle, setAnimationStyle] = useState<'subtle' | 'fade' | 'slide' | 'none'>('subtle');
  const [autoPublish, setAutoPublish] = useState(true);

  const [builderOpen, setBuilderOpen] = useState(true);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [togglingPublish, setTogglingPublish] = useState(false);

  const [loadingWorkspace, setLoadingWorkspace] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [result, setResult] = useState<GenerationResult | null>(null);

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome',
      role: 'model',
      text: WELCOME_TEXT[isAr ? 'ar' : 'en'],
    },
  ]);

  // The welcome bubble is app copy, not a reply, so it follows the interface language.
  useEffect(() => {
    setChatMessages((prev) =>
      prev.map((msg) =>
        msg.id === 'welcome' ? { ...msg, text: WELCOME_TEXT[isAr ? 'ar' : 'en'] } : msg,
      ),
    );
  }, [isAr]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [pRes, sRes, prRes, pfRes] = await Promise.all([
          apiRequest<{ profile: ProfileData }>('/api/profile'),
          apiRequest<{ skills: SkillItem[] }>('/api/skills'),
          apiRequest<{ projects: ProjectItem[] }>('/api/projects'),
          apiRequest<{ portfolio: PortfolioData }>('/api/portfolio'),
        ]);
        if (!active) return;
        setProfile(pRes.profile);
        setSkills(sRes.skills);
        setProjects(prRes.projects);
        setPortfolio(pfRes.portfolio);
        setAvatarUrl(pRes.profile.avatarUrl || user?.avatarUrl || '');
        if (
          pRes.profile.professionalTitle &&
          pRes.profile.professionalTitle !== 'Full-Stack Software Developer'
        ) {
          setTargetRole(pRes.profile.professionalTitle);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load account context.');
      } finally {
        if (active) setLoadingWorkspace(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [user?.avatarUrl]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [chatMessages, chatLoading]);

  const handlePhotoSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!allowed.includes(file.type.toLowerCase())) {
      setError('Please select a PNG, JPG, or WebP photo.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError('Profile photo must be 4 MB or smaller.');
      return;
    }

    setError('');
    setStatusMessage('');
    setUploadingPhoto(true);
    try {
      const compressed = await compressImageFile(file, 900, 0.82);
      const res = await apiRequest<{ avatarUrl: string; profile: ProfileData }>('/api/profile/avatar', {
        method: 'POST',
        body: JSON.stringify({
          mimeType: compressed.mimeType,
          dataBase64: compressed.base64,
        }),
      });
      setAvatarUrl(res.avatarUrl);
      setProfile(res.profile);
      await refreshSession();
      setStatusMessage(
        isAr
          ? 'تم رفع الصورة الشخصية وتحديث المعاينة بنجاح.'
          : 'Profile photo uploaded and the preview is updated.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload profile photo.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleCvSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const lower = file.name.toLowerCase();
    const mime = file.type.toLowerCase();
    const isSupported =
      mime === 'application/pdf' ||
      mime === 'text/plain' ||
      mime === 'text/markdown' ||
      mime === 'image/png' ||
      mime === 'image/jpeg' ||
      mime === 'image/jpg' ||
      mime === 'image/webp' ||
      lower.endsWith('.pdf') ||
      lower.endsWith('.txt') ||
      lower.endsWith('.md');

    if (!isSupported) {
      setError('Unsupported CV format. Please upload a PDF, TXT, Markdown (.md), or PNG/JPG/WebP image.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('CV file must be 8 MB or smaller.');
      return;
    }

    setError('');
    try {
      const dataBase64 = await readFileAsBase64(file);
      setCvFile({
        name: file.name,
        size: file.size,
        mimeType:
          file.type ||
          (lower.endsWith('.md') ? 'text/markdown' : lower.endsWith('.txt') ? 'text/plain' : 'application/pdf'),
        dataBase64,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read CV file.');
    }
  };

  const handleUploadCertificateForId = async (certId: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const lower = file.name.toLowerCase();
    const mime = file.type.toLowerCase() || (lower.endsWith('.pdf') ? 'application/pdf' : '');
    const allowed = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!allowed.includes(mime)) {
      setError('Unsupported certificate format. Upload PDF, PNG, JPG, or WebP.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Certificate file must be 8 MB or smaller.');
      return;
    }

    setError('');
    setUploadingCertId(certId);
    try {
      let uploadMime = mime;
      let dataBase64: string;
      if (mime.indexOf('image/') === 0) {
        const compressed = await compressImageFile(file, 1200, 0.8);
        uploadMime = compressed.mimeType;
        dataBase64 = compressed.base64;
      } else {
        dataBase64 = await readFileAsBase64(file);
      }
      const res = await apiRequest<{ certificateFileUrl: string; profile: ProfileData }>(
        '/api/profile/certificate',
        {
          method: 'POST',
          body: JSON.stringify({
            certificationId: certId,
            mimeType: uploadMime,
            dataBase64,
          }),
        },
      );
      if (res.profile) setProfile(res.profile);
      setStatusMessage(
        isAr
          ? 'تم رفع ملف الشهادة وربطه بالبورتفوليو بنجاح.'
          : 'Certificate file uploaded and linked to the portfolio.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload certificate.');
    } finally {
      setUploadingCertId(null);
    }
  };

  const handleUploadProjectImage = async (projectId: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const mime = (file.type || '').toLowerCase();
    const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!allowed.includes(mime)) {
      setError('Unsupported image format. Upload a PNG, JPG, or WebP image.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError('Project image must be 4 MB or smaller.');
      return;
    }

    setError('');
    setUploadingProjectId(projectId);
    try {
      const dataUrl = (await compressImageFile(file, 1200, 0.82)).dataUrl;
      const res = await apiRequest<{ project: ProjectItem }>(`/api/projects/${projectId}`, {
        method: 'PUT',
        body: JSON.stringify({ imageUrl: dataUrl }),
      });
      setProjects((prev) => prev.map((p) => (p.id === res.project.id ? res.project : p)));
      setStatusMessage(
        isAr
          ? 'تم رفع صورة المشروع وربطها بالبورتفوليو.'
          : 'Project image uploaded and linked to the portfolio.',
      );
      setChatMessages((prev) => [
        ...prev,
        {
          id: `pimg_${Date.now()}`,
          role: 'model',
          text: isAr
            ? `تم رفع صورة مشروع "${res.project.title}" وهي ظاهرة دلوقتي على البورتفوليو المنشور.`
            : `The ${res.project.title} project image is uploaded and now shows on the published portfolio.`,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload project image.');
    } finally {
      setUploadingProjectId(null);
    }
  };

  const handleGeneratePortfolio = async () => {
    setError('');
    setStatusMessage('');
    setResult(null);
    setGenerating(true);

    try {
      const data = await apiRequest<GenerationResult>('/api/ai/generate-portfolio', {
        method: 'POST',
        body: JSON.stringify({
          avatarUrl,
          cvFile: cvFile
            ? {
                name: cvFile.name,
                mimeType: cvFile.mimeType,
                dataBase64: cvFile.dataBase64,
              }
            : undefined,
          cvText: cvText.trim(),
          targetRole: targetRole.trim(),
          preferredTemplate,
          autoPublish,
          language,
        }),
      });
      setProfile(data.profile);
      setSkills(data.skills);
      setProjects(data.projects);
      setPortfolio(data.portfolio);
      setResult(data);
      setStatusMessage(
        isAr
          ? 'تم بناء البورتفوليو الكامل وتحديث المعاينة المباشرة.'
          : 'Full portfolio built and the live preview is updated.',
      );

      const missingCerts = (data.profile.certifications || []).filter((c) => !c.certificateFileUrl);
      if (missingCerts.length > 0) {
        setChatMessages((prev) => [
          ...prev,
          {
            id: `gen_${Date.now()}`,
            role: 'model',
            text: isAr
              ? `تم استخراج ${missingCerts.length} شهادة مهنية (${missingCerts.map((c) => c.name).join('، ')}) وإضافتها لقسم الشهادات. لو عندك ملفات PDF أو صور لهذه الشهادات، تقدر ترفعها مباشرة من الزر بالأسفل علشان الزوار يشوفوها.`
              : `Found ${missingCerts.length} professional ${missingCerts.length === 1 ? 'certificate' : 'certificates'} (${missingCerts.map((c) => c.name).join(', ')}) and added ${missingCerts.length === 1 ? 'it' : 'them'} to the Certifications section. If you have PDFs or images for them, upload them with the button below so visitors can see them.`,
            needsCertificateUploadFor: missingCerts.map((c) => c.name),
          },
        ]);
      }

      const missingProjectImages = data.projectsNeedingImages?.length
        ? data.projectsNeedingImages
        : (data.projects || [])
            .filter((p) => !p.imageUrl)
            .map((p) => ({ id: p.id, title: p.title }));
      if (missingProjectImages.length > 0) {
        setChatMessages((prev) => [
          ...prev,
          {
            id: `genimg_${Date.now()}`,
            role: 'model',
            text: isAr
              ? `البورتفوليو جاهز. المشاريع اللي لسه من غير صورة: ${missingProjectImages
                  .map((p) => p.title)
                  .join('، ')}. لو عندك صورة للمشروع ده ارفعها من الزر اللي تحت وهتظهر على البورتفوليو على طول. لو مش عندك صورة لمشروع، سيبه زي ما هو والبروجكت هيكمل عادي.`
              : `Your portfolio is ready. Projects still without an image: ${missingProjectImages
                  .map((p) => p.title)
                  .join(', ')}. If you have an image for one of them, upload it with the button below and it shows on the portfolio right away. If a project has no image, leave it as it is - the project still shows fine.`,
            needsProjectImageFor: missingProjectImages.map((p) => p.title),
          },
        ]);
      }
    } catch (err) {
      setError(describeGenerationFailure(err, isAr));
    } finally {
      setGenerating(false);
    }
  };

  const sendChatMessage = async (textOverride?: string) => {
    const text = (textOverride ?? chatInput).trim();
    if (!text || chatLoading) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text,
    };
    const nextMessages = [...chatMessages, userMsg];
    setChatMessages(nextMessages);
    if (!textOverride) setChatInput('');
    setChatLoading(true);
    setError('');

    try {
      const historyPayload = nextMessages.slice(-8).map((m) => ({ role: m.role, text: m.text }));
      const res = await apiRequest<ChatResponse>('/api/ai/portfolio-chat', {
        method: 'POST',
        body: JSON.stringify({
          message: text,
          history: historyPayload,
        }),
      });

      setProfile(res.profile);
      setSkills(res.skills);
      setProjects(res.projects);
      setPortfolio(res.portfolio);

      setChatMessages((prev) => [
        ...prev,
        {
          id: `m_${Date.now()}`,
          role: 'model',
          text: res.reply,
          appliedChanges: res.appliedChanges,
          needsCertificateUploadFor: res.needsCertificateUploadFor,
          needsProjectImageFor: res.needsProjectImageFor,
        },
      ]);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Chat failed';
      setError(errMsg);
      setChatMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'model',
          text: isAr
            ? `حدث خطأ أثناء تنفيذ الطلب: ${errMsg}`
            : `Something went wrong with that request: ${errMsg}`,
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleChatSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendChatMessage();
  };

  const handleAnimationChange = async (value: 'subtle' | 'fade' | 'slide' | 'none') => {
    setAnimationStyle(value);
    if (!portfolio) return;
    setPortfolio({ ...portfolio, theme: { ...portfolio.theme, animationStyle: value } });
    try {
      const res = await apiRequest<{ portfolio: PortfolioData }>('/api/portfolio', {
        method: 'PUT',
        body: JSON.stringify({ theme: { animationStyle: value } }),
      });
      setPortfolio(res.portfolio);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save the animation setting.');
    }
  };

  const handleTogglePublish = async () => {
    if (!portfolio) return;
    setTogglingPublish(true);
    setError('');
    try {
      const res = await apiRequest<{ portfolio: PortfolioData }>('/api/portfolio', {
        method: 'PUT',
        body: JSON.stringify({ isPublished: !portfolio.isPublished }),
      });
      setPortfolio(res.portfolio);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update publish status.');
    } finally {
      setTogglingPublish(false);
    }
  };

  const githubHandle = user?.githubIntegrationUsername || user?.githubUsername || '';
  const certifications = profile?.certifications || [];

  return (
    <DashboardLayout
      title="Generate Portfolio Studio"
      breadcrumb="Dashboard / Generate Portfolio"
      actions={
        portfolio && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePublish}
              disabled={togglingPublish}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg text-white cursor-pointer whitespace-nowrap ${
                portfolio.isPublished
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              {togglingPublish
                ? 'Updating...'
                : portfolio.isPublished
                  ? 'Published · Unpublish'
                  : 'Publish Live'}
            </button>
            {portfolio.isPublished && (
              <Link
                to={`/p/${portfolio.slug}`}
                target="_blank"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-900 whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Public Page</span>
              </Link>
            )}
          </div>
        )
      }
    >
      {!providersStatus.geminiConfigured && (
        <div className="mb-6 p-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-sm">
          <p className="font-semibold">{isAr ? 'مطلوب مفتاح Gemini API' : 'Gemini API key required'}</p>
          <p className="mt-1 text-xs">
            {isAr ? (
              <>
                أضف <code className="font-code">GEMINI_API_KEY</code> في الإعدادات ← الأسرار (أو{' '}
                <code className="font-code">.env</code>) لتشغيل توليد السيرة الذاتية ومحادثة البورتفوليو.
              </>
            ) : (
              <>
                Configure <code className="font-code">GEMINI_API_KEY</code> in Settings &gt; Secrets (or{' '}
                <code className="font-code">.env</code>) to run automated CV generation and portfolio chat.
              </>
            )}
          </p>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300 flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {statusMessage && (
        <div className="mb-6 p-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      <div className="space-y-6">
        {/* COLLAPSIBLE PHOTO + CV GENERATOR PANEL */}
        <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <button
            type="button"
            onClick={() => setBuilderOpen((v) => !v)}
            className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 shrink-0">
                <Wand2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-semibold">
                  1. Upload Photo &amp; CV + Account Sync
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {profile?.fullName || user?.fullName} · {skills.length} skills ·{' '}
                  {certifications.length} certifications · {projects.length} projects
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 shrink-0">
              <span>{builderOpen ? 'Hide Setup' : 'Expand Setup'}</span>
              {builderOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </span>
          </button>

          {builderOpen && (
            <div className="p-6 pt-2 border-t border-slate-200 dark:border-slate-800 space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Photo Upload */}
                <div className="lg:col-span-4 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-4">
                  <div>
                    <p className="text-xs font-medium text-blue-600 dark:text-blue-400">Step 01</p>
                    <h3 className="text-sm font-semibold mt-0.5">Portrait Photo</h3>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="w-20 h-24 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
                      <SafeImage
                        key={avatarUrl || 'empty-avatar'}
                        src={avatarUrl}
                        alt={profile?.fullName || user?.fullName || 'Profile portrait'}
                        className="w-full h-full object-cover object-top"
                        fallbackTitle="No photo"
                      />
                    </div>
                    <div className="space-y-2">
                      <input
                        ref={photoInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handlePhotoSelect}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => photoInputRef.current?.click()}
                        disabled={uploadingPhoto}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-60"
                      >
                        {uploadingPhoto ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Camera className="w-3.5 h-3.5" />
                        )}
                        <span>{uploadingPhoto ? 'Uploading...' : avatarUrl ? 'Change Photo' : 'Upload Photo'}</span>
                      </button>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        PNG, JPG, WebP up to 4 MB
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-xs space-y-1 text-slate-500 dark:text-slate-400">
                    <p className="truncate">
                      <strong className="text-slate-700 dark:text-slate-200">Account:</strong>{' '}
                      {profile?.email || user?.email}
                    </p>
                    <p className="truncate">
                      <strong className="text-slate-700 dark:text-slate-200">GitHub:</strong>{' '}
                      {githubHandle ? `@${githubHandle}` : 'Not linked'}
                    </p>
                  </div>
                </div>

                {/* CV Upload */}
                <div className="lg:col-span-5 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-3.5">
                  <div>
                    <p className="text-xs font-medium text-blue-600 dark:text-blue-400">Step 02</p>
                    <h3 className="text-sm font-semibold mt-0.5">Upload CV / Resume</h3>
                  </div>

                  <input
                    ref={cvInputRef}
                    type="file"
                    accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown,image/png,image/jpeg,image/webp"
                    onChange={handleCvSelect}
                    className="hidden"
                  />

                  {cvFile ? (
                    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-medium truncate">{cvFile.name}</p>
                          <p className="text-[11px] text-slate-500">{formatBytes(cvFile.size)}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => cvInputRef.current?.click()}
                          className="px-2.5 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
                        >
                          {isAr ? 'استبدال' : 'Replace'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCvFile(null)}
                          aria-label="Remove CV"
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => cvInputRef.current?.click()}
                      className="w-full p-4 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500/70 bg-white dark:bg-slate-900 flex flex-col items-center justify-center text-center cursor-pointer"
                    >
                      <Upload className="w-5 h-5 text-blue-600 mb-1.5" />
                      <span className="text-xs font-semibold">Choose CV File (PDF, TXT, MD, Image)</span>
                      <span className="text-[11px] text-slate-500 mt-0.5">Max 8 MB</span>
                    </button>
                  )}

                  <textarea
                    rows={3}
                    value={cvText}
                    onChange={(e) => setCvText(e.target.value)}
                    placeholder={isAr ? 'أو الصق إنجازات أو شهادات أو نبذة إضافية...' : 'Or paste extra highlights / certifications / summary...'}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>

                {/* Options + Generate */}
                <div className="lg:col-span-3 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div>
                      <p className="text-xs font-medium text-blue-600 dark:text-blue-400">Step 03</p>
                      <h3 className="text-sm font-semibold mt-0.5">Generate Settings</h3>
                    </div>

                    <input
                      type="text"
                      value={targetRole}
                      onChange={(e) => setTargetRole(e.target.value)}
                      placeholder="Target Role (optional)"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />

                    <select
                      value={preferredTemplate}
                      onChange={(e) => setPreferredTemplate(e.target.value as 'auto' | TemplateId)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="auto">Auto Template</option>
                      <option value="editorial">Editorial</option>
                      <option value="obsidian">Obsidian (Dark)</option>
                      <option value="bento">Bento Grid</option>
                      <option value="monograph">Monograph</option>
                      <option value="aurora">Aurora (Dark Gradient)</option>
                      <option value="slate">Slate (Minimal Light)</option>
                      <option value="terminal">Terminal (Mono Dark)</option>
                      <option value="gallery">Gallery (Image First)</option>
                    </select>

                    <select
                      value={portfolio?.theme.animationStyle ?? animationStyle}
                      onChange={(e) => handleAnimationChange(e.target.value as 'subtle' | 'fade' | 'slide' | 'none')}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      aria-label="Animation style"
                    >
                      <option value="subtle">Animation: Subtle</option>
                      <option value="fade">Animation: Fade</option>
                      <option value="slide">Animation: Slide</option>
                      <option value="none">Animation: None</option>
                    </select>

                    <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoPublish}
                        onChange={(e) => setAutoPublish(e.target.checked)}
                        className="rounded border-slate-300 text-blue-600"
                      />
                      <span>Publish immediately</span>
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={handleGeneratePortfolio}
                    disabled={generating || uploadingPhoto}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {generating ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="w-3.5 h-3.5" />
                    )}
                    <span>{generating ? 'Generating...' : 'Generate Portfolio'}</span>
                  </button>
                </div>
              </div>

              {/* Extracted Certifications & Quick Certificate Proof Uploader */}
              {certifications.length > 0 && (
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Award className="w-4 h-4 text-blue-600" />
                      <h3 className="text-xs font-semibold">
                        Certifications ({certifications.length}) — Attach Certificate Files
                      </h3>
                    </div>
                    <Link to="/dashboard/profile" className="text-xs text-blue-600 hover:underline">
                      Edit All
                    </Link>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {certifications.map((cert) => (
                      <div
                        key={cert.id}
                        className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">{cert.name}</p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {cert.issuer || 'Certification'}
                          </p>
                        </div>
                        <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0">
                          {uploadingCertId === cert.id ? (
                            <RefreshCw className="w-3 h-3 animate-spin" />
                          ) : (
                            <Upload className="w-3 h-3 text-blue-600" />
                          )}
                          <span>
                            {cert.certificateFileUrl
                              ? isAr
                                ? 'مرفق ✓'
                                : 'Attached ✓'
                              : isAr
                                ? 'ارفع ملف'
                                : 'Upload File'}
                          </span>
                          <input
                            type="file"
                            accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
                            onChange={(e) => handleUploadCertificateForId(cert.id, e)}
                            className="hidden"
                          />
                        </label>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {result && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-slate-600 dark:text-slate-300">
                  <span>
                    {isAr ? (
                      <>
                        تم التحديث: <strong>+{result.stats.skillsAdded}</strong> مهارة ·{' '}
                        <strong>+{result.stats.projectsAdded}</strong> مشروع ·{' '}
                        <strong>{result.stats.certificationsCount ?? certifications.length}</strong>{' '}
                        شهادة · <strong>{result.stats.experienceCount}</strong> خبرة
                      </>
                    ) : (
                      <>
                        Updated: <strong>+{result.stats.skillsAdded}</strong> skills ·{' '}
                        <strong>+{result.stats.projectsAdded}</strong> projects ·{' '}
                        <strong>{result.stats.certificationsCount ?? certifications.length}</strong>{' '}
                        certifications · <strong>{result.stats.experienceCount}</strong> experience
                      </>
                    )}
                  </span>
                  <div className="flex items-center gap-3">
                    <Link to="/dashboard/customize" className="inline-flex items-center gap-1 text-blue-600 hover:underline">
                      <Palette className="w-3.5 h-3.5" />
                      <span>{isAr ? 'التخصيص الكامل' : 'Full Customizer'}</span>
                    </Link>
                    <Link to="/dashboard/preview" className="inline-flex items-center gap-1 text-blue-600 hover:underline">
                      <Eye className="w-3.5 h-3.5" />
                      <span>{isAr ? 'معاينة بملء الشاشة' : 'Full-Screen Preview'}</span>
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* SIDE-BY-SIDE INTERACTIVE PORTFOLIO CHAT + LIVE PREVIEW */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT: PORTFOLIO CHAT PANEL */}
          <section className="xl:col-span-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col h-[520px] xl:h-[680px]">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
                  <Bot className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold">{isAr ? 'محادثة البورتفوليو' : 'Portfolio Chat'}</h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isAr
                      ? 'اطلب أي تعديل وسيُنفّذ مباشرة في البورتفوليو'
                      : 'Ask for any change and it is applied to the portfolio right away'}
                  </p>
                </div>
              </div>
            </div>

            {/* Messages Thread */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    dir="auto"
                    className={`max-w-[90%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.text}</p>

                    {msg.appliedChanges && msg.appliedChanges.length > 0 && (
                      <div className="mt-2.5 pt-2 border-t border-slate-200/60 dark:border-slate-700 text-[11px] text-emerald-700 dark:text-emerald-300 space-y-0.5">
                        {msg.appliedChanges.map((change, idx) => (
                          <p key={idx}>✓ {change}</p>
                        ))}
                      </div>
                    )}

                    {msg.needsCertificateUploadFor && msg.needsCertificateUploadFor.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-700 space-y-2">
                        {msg.needsCertificateUploadFor.map((certName) => {
                          const matched = certifications.find(
                            (c) => c.name.toLowerCase().includes(certName.toLowerCase()),
                          );
                          if (!matched) return null;
                          return (
                            <label
                              key={matched.id}
                              className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-lg bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800 cursor-pointer hover:bg-blue-50 dark:hover:bg-slate-950"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              <span>
                                {matched.certificateFileUrl
                                  ? isAr
                                    ? `${matched.name} (تم الرفع ✓)`
                                    : `${matched.name} (Uploaded ✓)`
                                  : isAr
                                    ? `ارفع شهادة ${matched.name} (PDF / صورة)`
                                    : `Upload the ${matched.name} certificate (PDF / image)`}
                              </span>
                              <input
                                type="file"
                                accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
                                onChange={(e) => handleUploadCertificateForId(matched.id, e)}
                                className="hidden"
                              />
                            </label>
                          );
                        })}
                      </div>
                    )}

                    {msg.needsProjectImageFor && msg.needsProjectImageFor.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-700 space-y-2">
                        {msg.needsProjectImageFor.map((projectTitle) => {
                          const needle = projectTitle.toLowerCase();
                          const matched = projects.find(
                            (p) =>
                              p.title.toLowerCase().includes(needle) ||
                              needle.includes(p.title.toLowerCase()),
                          );
                          if (!matched) return null;
                          return (
                            <label
                              key={matched.id}
                              className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-lg bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 cursor-pointer hover:bg-emerald-50 dark:hover:bg-slate-950"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              <span>
                                {matched.imageUrl
                                  ? isAr
                                    ? `${matched.title} (تم الرفع ✓)`
                                    : `${matched.title} (Uploaded ✓)`
                                  : isAr
                                    ? `ارفع صورة مشروع ${matched.title}`
                                    : `Upload an image for ${matched.title}`}
                              </span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                onChange={(e) => handleUploadProjectImage(matched.id, e)}
                                className="hidden"
                              />
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {chatLoading && (
                <div className="flex items-start">
                  <div className="rounded-xl px-4 py-3 bg-slate-100 dark:bg-slate-800 text-xs text-slate-500 flex items-center gap-2">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>{isAr ? 'جاري تعديل البورتفوليو...' : 'Updating the portfolio...'}</span>
                  </div>
                </div>
              )}
              <div ref={chatBottomRef} />
            </div>

            {/* Quick Suggestion Prompts */}
            <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-1.5">
              {(isAr ? QUICK_CHAT_PROMPTS.ar : QUICK_CHAT_PROMPTS.en).map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={chatLoading}
                  onClick={() => sendChatMessage(prompt)}
                  dir="auto"
                  className="px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>

            {/* Chat Input */}
            <form
              onSubmit={handleChatSubmit}
              className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
            >
              <input
                type="text"
                dir="auto"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={
                  isAr
                    ? 'اكتب طلبك لتعديل البورتفوليو...'
                    : 'Type the change you want in the portfolio...'
                }
                disabled={chatLoading}
                className="flex-1 px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                disabled={chatLoading || !chatInput.trim()}
                aria-label="Send message"
                className="p-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </section>

          {/* RIGHT: LIVE PORTFOLIO PREVIEW */}
          <section className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col h-[560px] xl:h-[680px]">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Eye className="w-4 h-4 text-blue-600 shrink-0" />
                <span className="text-xs font-semibold truncate">Live Portfolio Preview</span>
                {portfolio && (
                  <span className="text-[11px] font-code text-slate-500 truncate hidden sm:inline">
                    /p/{portfolio.slug}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPreviewViewport('desktop')}
                  aria-label="Desktop preview"
                  className={`p-1.5 rounded cursor-pointer ${
                    previewViewport === 'desktop'
                      ? 'bg-white dark:bg-slate-800 shadow-xs text-slate-900 dark:text-white'
                      : 'text-slate-500'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewViewport('mobile')}
                  aria-label="Mobile preview"
                  className={`p-1.5 rounded cursor-pointer ${
                    previewViewport === 'mobile'
                      ? 'bg-white dark:bg-slate-800 shadow-xs text-slate-900 dark:text-white'
                      : 'text-slate-500'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto bg-slate-100 dark:bg-slate-950 flex justify-center items-start">
              {loadingWorkspace || !portfolio || !profile ? (
                <div className="w-full p-6 space-y-4">
                  <div className="h-40 rounded-xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
                  <div className="h-64 rounded-xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
                </div>
              ) : (
                <div
                  className={`w-full transition-all ${
                    previewViewport === 'mobile' ? 'max-w-[390px] my-4 rounded-2xl overflow-x-hidden border border-slate-200 dark:border-slate-800 shadow-lg' : 'max-w-full'
                  }`}
                >
                  <PortfolioRenderer
                    portfolio={portfolio}
                    profile={profile}
                    skills={skills}
                    projects={projects}
                    languageOverride={
                      (portfolio as PortfolioData & { language?: 'en' | 'ar' })?.language === 'ar' ? 'ar' : 'en'
                    }
                  />
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </DashboardLayout>
  );
               }






