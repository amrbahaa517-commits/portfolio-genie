# توثيق تكامل الـ APIs في PortfolioGenie

**المشروع:** PortfolioGenie — منصة بناء بورتفوليو للمطورين
**المسار:** React Front-End — مبادرة رواد مصر الرقمية (DEPI)
**التطبيق المباشر:** <https://portfolio-genie-app.vercel.app>
**المستودع:** <https://github.com/amrbahaa517-commits/portfolio-genie>

---

## 1. نظرة عامة

الواجهة (React) والخلفية (Express) في تطبيق واحد. الواجهة لا تتصل بأي خدمة خارجية مباشرة: كل الطلبات تمر على
الـ API الداخلي تحت `/api/*`، وهو الذي يتولى بدوره الاتصال بـ Google وGitHub وGemini وMongoDB. السبب أن مفاتيح
الخدمات وأسرارها تبقى على الخادم ولا تظهر في أي كود يصل إلى المتصفح.

```
React (src/lib/api.ts)  ──fetch /api/*──►  Express (server/routes/*)  ──►  MongoDB
                                                    │
                                                    ├──► Google OAuth 2.0
                                                    ├──► GitHub OAuth + GitHub REST API
                                                    └──► Gemini (@google/genai)
```

| النوع | العدد | المسار في الكود |
| --- | --- | --- |
| مسارات API داخلية | 42 مسارًا | `server/routes/*.ts` و`server.ts` |
| مسارا رجوع OAuth | 2 | `server/routes/authRoutes.ts` |
| تكاملات خارجية | 4 | Google OAuth، GitHub OAuth، GitHub REST، Gemini |
| قاعدة البيانات | MongoDB | `server/db/` و`server/models/` |

---

## 2. طبقة الاتصال في الواجهة

كل نداء يمر بدالة واحدة في `src/lib/api.ts`:

- تضيف رأس `Authorization: Bearer <token>` إن وُجد رمز جلسة محفوظ، والكوكي `HttpOnly` تحمل الجلسة في كل الأحوال.
- تضبط `Content-Type: application/json` تلقائيًا عند وجود جسم للطلب.
- تحوّل أخطاء الخادم الخام (صفحات HTML أو JSON غير مفهوم) إلى رسالة عربية/إنجليزية مفهومة للمستخدم.
- عند استجابة `401` تستدعي معالج انتهاء الجلسة فيسجّل المستخدم الخروج ويعود إلى صفحة الدخول.

```ts
export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (memoryToken && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${memoryToken}`);

  const response = await fetch(path, { ...options, headers });
  // ... تحويل الأخطاء إلى رسالة مفهومة ورمي ApiError
}
```

---

## 3. المصادقة (Auth)

| الطريقة | المسار | الحماية | الوظيفة |
| --- | --- | --- | --- |
| GET | `/api/auth/providers-status` | عام | يخبر الواجهة أي مزوّد دخول مُهيّأ على الخادم |
| POST | `/api/auth/register` | عام | إنشاء حساب بالبريد وكلمة المرور |
| POST | `/api/auth/login` | عام | تسجيل الدخول |
| GET | `/api/auth/me` | جلسة | بيانات المستخدم الحالي |
| POST | `/api/auth/logout` | عام | إنهاء الجلسة ومسح الكوكي |
| PATCH | `/api/auth/password` | جلسة | تغيير كلمة المرور |
| DELETE | `/api/auth/provider/:provider` | جلسة | فصل Google أو GitHub عن الحساب |
| DELETE | `/api/auth/account` | جلسة | حذف الحساب وبياناته |
| GET | `/api/auth/google/url` | عام / جلسة | يرجّع رابط تفويض Google (`mode=login` أو `mode=link`) |
| GET | `/api/auth/github/url` | عام / جلسة | يرجّع رابط تفويض GitHub (`mode=login` أو `link` أو `repos`) |
| GET | `/auth/google/callback` | — | مسار رجوع Google |
| GET | `/auth/github/callback` | — | مسار رجوع GitHub |

مثال — تسجيل حساب:

```http
POST /api/auth/register
Content-Type: application/json

{ "email": "user@example.com", "password": "••••••••", "fullName": "Amr Bahaa" }
```

```json
{ "token": "<jwt>", "user": { "id": "…", "email": "user@example.com", "fullName": "Amr Bahaa", "authProviders": ["email"] } }
```

الجلسة تُعاد مرتين: رمز JWT في جسم الاستجابة (لطلبات الـ API)، وكوكي `HttpOnly; Secure; SameSite=None` للمتصفح.
كلمة المرور تُخزَّن كهرومنة بـ bcrypt ولا تُعاد في أي استجابة.

---

## 4. تكامل Google OAuth 2.0

**الغرض:** تسجيل الدخول بحساب Google، أو ربط Google بحساب قائم من الإعدادات.

| البند | القيمة |
| --- | --- |
| نقطة التفويض | `https://accounts.google.com/o/oauth2/v2/auth` |
| الصلاحيات (scope) | `openid email profile` |
| معاملات إضافية | `response_type=code`، `prompt=select_account`، `state` |
| مسار الرجوع | `<APP_URL>/auth/google/callback` |
| تبادل الرمز | `POST https://oauth2.googleapis.com/token` (`grant_type=authorization_code`) |
| قراءة البيانات | `https://openidconnect.googleapis.com/v1/userinfo` |

**آلية الأمان:** قبل التحويل يولّد الخادم `state` عشوائيًا ويربطه بـ nonce يُخزَّن في كوكي `HttpOnly` محدودة
بمسار الرجوع. عند العودة يقارن الخادم القيمتين بـ `timingSafeEqual`، ويرفض أي طلب لا يطابق. بعد التحقق:

1. يوجد مستخدم مرتبط بمعرّف Google ⟶ تسجيل دخول مباشر.
2. لا يوجد، والبريد موثّق ويطابق حسابًا قائمًا ⟶ ربط تلقائي.
3. البريد يطابق حسابًا غير موثّق ⟶ يُرفض الربط التلقائي ويُطلب من المستخدم الدخول بطرقته الأصلية ثم الربط من الإعدادات.
4. لا يوجد تطابق ⟶ إنشاء مستخدم جديد مع ملف شخصي ومساحة بورتفوليو.

---

## 5. تكامل GitHub

### 5.1 الدخول بحساب GitHub

| البند | القيمة |
| --- | --- |
| نقطة التفويض | `https://github.com/login/oauth/authorize` |
| الصلاحيات | `read:user user:email` (دخول) · `read:user public_repo` (استيراد المستودعات) |
| مسار الرجوع | `<APP_URL>/auth/github/callback` |
| تبادل الرمز | `POST https://github.com/login/oauth/access_token` |
| قراءة المستخدم | `https://api.github.com/user` و`/user/emails` |

الوضع `mode=repos` يسمح لحساب مسجَّل بالبريد أو Google أن يمنح التطبيق وصولًا للقراءة إلى مستودعاته العامة
دون تغيير طريقة دخوله.

### 5.2 استيراد المستودعات (GitHub REST API)

| الطريقة | المسار | الوظيفة |
| --- | --- | --- |
| GET | `/api/github/status` | هل الحساب مرتبط بـ GitHub؟ وما اسم المستخدم؟ |
| GET | `/api/github/repos?username=<login>` | جلب مستودعات مستخدم عام (أو الحساب المرتبط) |
| POST | `/api/github/import` | تحويل مستودع مختار إلى مشروع في البورتفوليو |
| POST | `/api/github/disconnect` | فصل تكامل GitHub |

```http
GET https://api.github.com/users/<username>/repos?type=owner&sort=updated&per_page=30
Accept: application/vnd.github+json
User-Agent: PortfolioGenie-App
```

اسم المستخدم يُتحقق منه على الخادم بتعبير نمطي (`^[a-zA-Z0-9-]{1,39}$`) قبل بناء الرابط. كل مستودع يُحوَّل إلى
مشروع بالحقول: الاسم عنوانًا، والوصف نصًا، واللغة والتقنيات، ورابط المستودع، ورابط الصفحة إن وُجد، وعدد النجوم،
مع `source: "github"` و`githubRepoId` لمنع التكرار.

---

## 6. تكامل Gemini (المساعد الذكي)

| البند | القيمة |
| --- | --- |
| المكتبة | `@google/genai` (Google Gen AI SDK) |
| مكان الاستدعاء | الخادم فقط — `server/routes/aiRoutes.ts` |
| النموذج الأساسي | `gemini-3.5-flash` |
| نماذج احتياطية | `gemini-3.8-flash` ← `gemini-3.5-flash-lite` ← `gemini-3.1-flash-lite` |
| المفتاح | `GEMINI_API_KEY` في متغيرات بيئة الخادم |
| المخرجات | نص، أو JSON منظم عبر `responseSchema` عند الحاجة |

**التعامل مع الأعطال:** إذا ردّ النموذج بـ `429` (تجاوز الحد) أو `503` (ضغط على الخدمة) يعيد الخادم المحاولة
مرتين بفاصل قصير، ثم ينتقل تلقائيًا إلى النموذج الاحتياطي التالي. وإذا لم يكن المفتاح مضبوطًا يرجّع الخادم
`503` مع `missingKey: true` ويظل باقي التطبيق عاملًا بالكامل.

### 6.1 نقاط النهاية

| الطريقة | المسار | الحماية | الوظيفة |
| --- | --- | --- | --- |
| POST | `/api/ai/generate` | جلسة | كتابة/تحسين نص واحد حسب المهمة المطلوبة |
| POST | `/api/ai/generate-portfolio` | جلسة | توليد بورتفوليو كامل من السيرة الذاتية المرفوعة |
| POST | `/api/ai/portfolio-chat` | جلسة | محادثة تعدّل بيانات البورتفوليو مباشرة |
| POST | `/api/translate` | عام | ترجمة نصوص البورتفوليو لزائر الصفحة العامة |

المهام المدعومة في `/api/ai/generate` عبر الحقل `task`:

| القيمة | ما تُنتجه |
| --- | --- |
| `about_me` | نبذة شخصية من 90–140 كلمة بنبرة مختارة |
| `improve_project` | إعادة كتابة وصف مشروع بشكل أوضح وأقوى |
| `rewrite_experience` | صياغة خبرة عملية بإنجازات قابلة للقياس |
| `suggest_skills` | اقتراح مهارات مبنية على المشاريع والخبرات |
| `seo_metadata` | عنوان ووصف وكلمات مفتاحية لبيانات SEO |

```http
POST /api/ai/generate
Authorization: Bearer <jwt>
Content-Type: application/json

{ "task": "about_me", "input": { "tone": "confident and concise", "targetRole": "Front-End Developer" } }
```

**بيانات السياق:** الخادم لا يعتمد على ما يرسله المتصفح وحده؛ يقرأ الملف الشخصي والمهارات والمشاريع من قاعدة
البيانات ويبني منها سياق الطلب، فلا يستطيع العميل تزوير محتوى يُنسب للمستخدم.

---

## 7. قاعدة البيانات (MongoDB / Mongoose)

| البند | القيمة |
| --- | --- |
| المكتبة | `mongoose` 9 |
| متغير الاتصال | `MONGODB_URI` |
| النماذج | User، Profile، Skill، Project، Portfolio، SavedPortfolio |
| طبقة الوصول | `server/db/repository.ts` — كل الاستعلامات تمر منها |
| البديل | عند غياب الاتصال يُستخدم ملف `.data/portfoliogenie.json` فيعمل التطبيق محليًا بلا قاعدة بيانات |

الفهرسة: `email` فريد، و`googleId` / `githubId` فريدان مع `sparse`، و`slug` فريد لكل بورتفوليو.

---

## 8. الرفع والملفات

| الطريقة | المسار | الوظيفة |
| --- | --- | --- |
| POST | `/api/profile/avatar` | رفع الصورة الشخصية |
| POST | `/api/profile/certificate` | رفع ملف شهادة |
| GET | `/uploads/:filename` | تقديم الملف المرفوع |

تُستقبل الصورة كـ base64 في جسم الطلب، وتُكتب باسم `<ObjectId>.<ext>` داخل `.data/uploads`. مسار التقديم يتحقق من
اسم الملف بتعبير نمطي صارم (ObjectId + امتداد صورة أو PDF) ويرفض أي مسار خارج المجلد، ويضيف `X-Content-Type-Options: nosniff`.

---

## 9. بقية مسارات الـ API

| المجموعة | المسارات |
| --- | --- |
| الملف الشخصي | `GET /api/profile` · `PUT /api/profile` |
| المهارات | `GET /api/skills` · `POST /api/skills` · `PUT /api/skills/:id` · `DELETE /api/skills/:id` |
| المشاريع | `GET /api/projects` · `POST /api/projects` · `PUT /api/projects/:id` · `DELETE /api/projects/:id` |
| البورتفوليو | `GET /api/portfolio` · `PUT /api/portfolio` |
| العام | `GET /api/public/portfolio/:slug` · `GET /api/public/portfolio/:slug/translations/:lang` |
| النسخ المحفوظة | `GET /api/saved-portfolios` · `POST /api/saved-portfolios` · `PUT /api/saved-portfolios/language` · `DELETE /api/saved-portfolios/:id` · `POST /api/saved-portfolios/:id/save` · `POST /api/saved-portfolios/:id/open` |
| الصحة | `GET /api/health` |

الصفحتان العامتان `/api/public/portfolio/:slug` و`/translations/:lang` بلا مصادقة لأن زائر البورتفوليو لا يملك
حسابًا؛ تُخدَّم منهما بيانات البورتفوليو المنشور فقط، ولا تُكشف أي بيانات خاصة بالحساب.

---

## 10. رموز الأخطاء والتعامل معها

| الرمز | المعنى | ما تعرضه الواجهة |
| --- | --- | --- |
| 400 | بيانات ناقصة أو غير صحيحة | نص الخطأ المحدد من الخادم |
| 401 | جلسة منتهية أو غير صالحة | تسجيل خروج وإعادة توجيه للدخول |
| 404 | عنصر غير موجود | رسالة "غير موجود" |
| 413 | ملف أكبر من الحد | "الملف كبير جدًا" |
| 429 / 503 | ضغط على الخدمة أو تجاوز الحد | "الخادم مشغول، حاول بعد لحظات" مع إعادة محاولة تلقائية للنموذج |
| 500 | خطأ داخلي | رسالة عامة دون كشف تفاصيل تقنية |

---

## 11. تجربة التحقق من التكاملات

| التكامل | كيف تحققنا منه |
| --- | --- |
| البريد وكلمة المرور | إنشاء حساب، خروج، دخول، تغيير كلمة المرور من الإعدادات |
| Google OAuth | تسجيل دخول كامل من صفحة الدخول على النسخة المنشورة، وربط Google بحساب قائم |
| GitHub OAuth | تسجيل دخول بحساب GitHub، ثم وضع `mode=repos` لاستيراد المستودعات |
| GitHub REST | البحث عن مستخدم عام واستيراد مستودع، وظهوره في صفحة المشاريع |
| Gemini | تشغيل المهام الخمس، ومحادثة تعديل البورتفوليو، وتوليد بورتفوليو كامل من CV |
| MongoDB | إضافة مهارات ومشاريع وإعادة تحميل الصفحة للتأكد من بقاء البيانات |
| النشر | النسخة الحية على Vercel: صفحات عامة ولوحة تحكم ومسارات `/api/*` |

---

## 12. متغيرات البيئة المتعلقة بالتكاملات

| المتغير | يستخدمه |
| --- | --- |
| `APP_URL` | بناء روابط رجوع OAuth وفحص أصل الطلب |
| `JWT_SECRET` | توقيع رموز الجلسة |
| `MONGODB_URI` | الاتصال بقاعدة البيانات |
| `GEMINI_API_KEY` | المساعد الذكي والترجمة |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OAuth |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | GitHub OAuth |
