import { Check, Sparkles } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { ComingSoonBadge, ComingSoonButton } from '../components/ComingSoonBadge.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';

// The plans screen. Everything on the free plan is live today; the paid plans
// are shown as planned, with their subscribe button visibly inactive until
// billing exists. Nothing here charges, redirects to a checkout, or pretends to.
export function PlansPage() {
  const { language } = useLanguage();
  const isAr = language === 'ar';

  const freePoints = isAr
    ? [
        'بورتفوليو منشور على رابط خاص بك',
        'كل القوالب والتخصيص والوضع الداكن',
        'نسخة عربية وإنجليزية وصفحة سيرة PDF',
        'استيراد مستودعات GitHub',
        'مساعد الكتابة الذكي داخل اللوحة',
      ]
    : [
        'A published portfolio on your own link',
        'All templates, customization and dark mode',
        'Arabic and English versions plus a CV/PDF page',
        'GitHub repository import',
        'The AI writing assistant inside the dashboard',
      ];

  const proPoints = isAr
    ? [
        'كل اللي في الخطة المجانية',
        'أكتر من بورتفوليو واحد على نفس الحساب',
        'دومين خاص بالبورتفوليو',
        'دعم أسرع وأولوية في الميزات الجديدة',
      ]
    : [
        'Everything in Free',
        'More than one portfolio on the same account',
        'A custom domain for your portfolio',
        'Faster support and early access to new features',
      ];

  return (
    <DashboardLayout title={isAr ? 'الخطط والاشتراك' : 'Plans & Billing'} breadcrumb={isAr ? 'لوحة التحكم / الخطط' : 'Dashboard / Plans'}>
      <div className="max-w-4xl space-y-6">
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-blue-600" />
            <div>
              <h2 className="text-base font-semibold">
                {isAr ? 'خطتك الحالية: المجانية' : 'Your plan: Free'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {isAr
                  ? 'كل حاجة في التطبيق شغالة معاك مجاناً دلوقتي. الاشتراك المدفوع لسه بيتجهز وهيفتح قريباً.'
                  : 'Everything in the app works on the free plan today. Paid subscriptions are still being built and open soon.'}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-900 ring-1 ring-emerald-200 dark:ring-emerald-900 p-6 flex flex-col">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold">{isAr ? 'المجانية' : 'Free'}</h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900 whitespace-nowrap">
                {isAr ? 'خطتك الحالية' : 'Current plan'}
              </span>
            </div>
            <p className="mt-4 font-display text-3xl font-bold">
              $0
              <span className="text-sm font-medium text-slate-500 dark:text-slate-400"> / {isAr ? 'للأبد' : 'forever'}</span>
            </p>
            <ul className="mt-5 space-y-2.5 text-sm text-slate-600 dark:text-slate-300 flex-1">
              {freePoints.map((point) => (
                <li key={point} className="flex items-start gap-2">
                  <Check className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="mt-6 w-full inline-flex items-center justify-center px-4 py-2.5 text-sm font-semibold rounded-lg bg-emerald-600 text-white cursor-default select-none"
            >
              {isAr ? 'مفعّلة' : 'Active'}
            </button>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-6 flex flex-col">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold">Pro</h3>
              <ComingSoonBadge label={isAr ? 'قريباً' : 'Coming soon'} />
            </div>
            <p className="mt-4 font-display text-3xl font-bold">
              $5
              <span className="text-sm font-medium text-slate-500 dark:text-slate-400"> / {isAr ? 'للمشروع' : 'per project'}</span>
              <span className="mx-2 text-sm font-medium text-slate-400 dark:text-slate-500">{isAr ? 'أو' : 'or'}</span>
              $15
              <span className="text-sm font-medium text-slate-500 dark:text-slate-400"> / {isAr ? 'بالشهر' : 'per month'}</span>
            </p>
            <ul className="mt-5 space-y-2.5 text-sm text-slate-500 dark:text-slate-400 flex-1">
              {proPoints.map((point) => (
                <li key={point} className="flex items-start gap-2">
                  <Check className="w-4 h-4 mt-0.5 shrink-0 text-slate-400 dark:text-slate-500" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
            <ComingSoonButton
              className="mt-6"
              label={isAr ? 'قريباً' : 'Coming soon'}
              hint={isAr ? 'مفيش دفع ولا اشتراك بيتم من هنا — هيفتح قريباً' : 'No payment or subscription happens here — opening soon'}
            >
              {isAr ? 'اشترك في Pro' : 'Subscribe to Pro'}
            </ComingSoonButton>
          </div>
        </div>

        <p className="text-[11px] text-slate-400 dark:text-slate-500">
          {isAr
            ? 'الأسعار والخطط مقترحة لسه، ومفيش أي مبالغ بتتحصّل من التطبيق.'
            : 'Prices and plans are still a proposal; the app does not collect any money.'}
        </p>
      </div>
    </DashboardLayout>
  );
}
