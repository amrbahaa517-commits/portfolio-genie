# ملفات تسليم مشروع التخرج — PortfolioGenie

هذا المجلد يجمع كل متطلبات التسليم المطلوبة من المتدربين، كل متطلب في مجلد واضح باسمه.

**المشروع:** PortfolioGenie — منصة بناء بورتفوليو للمطورين
**المقدم:** عمرو بهاء حمودة — مسار React Front-End، مبادرة رواد مصر الرقمية (DEPI)
**التطبيق المباشر:** <https://portfolio-genie-app.vercel.app>
**المستودع:** <https://github.com/amrbahaa517-commits/portfolio-genie>

---

## 1. خريطة المتطلبات

| # | المتطلب | المجلد / الملف |
| --- | --- | --- |
| 1 | **Source Code** — الكود المصدري كاملًا | جذر المستودع: `src/` (الصفحات والمكوّنات والصور) و`server/` (الخادم والمسارات والنماذج) و`public/` و`scripts/` |
| 2 | **Project Documentation** — ملف PDF يوضح الفكرة والمشكلة والأهداف والميزات | [`01-project-documentation/PortfolioGenie-Project-Documentation.pdf`](01-project-documentation/PortfolioGenie-Project-Documentation.pdf) |
| 3 | **README.md** — وصف المشروع والتقنيات والاعتماديات وخطوات التشغيل | [`../README.md`](../README.md) |
| 4 | **API Integration** — الـ APIs المستخدمة وطريقة الربط | [`02-api-integration/API-Integration.pdf`](02-api-integration/API-Integration.pdf) و[`API-Integration.md`](02-api-integration/API-Integration.md) |
| 5 | **UI/UX Design** — ملفات التصميم أو رابط Figma | [`03-ui-ux/UI-UX-Design.pdf`](03-ui-ux/UI-UX-Design.pdf) و[`UI-UX-Design.md`](03-ui-ux/UI-UX-Design.md) و`screenshots/` |
| 6 | **Presentation** — ملف العرض التقديمي | [`05-presentation/`](05-presentation/) |
| 7 | **Infogram** — إنفوجرام المشروع | [`04-infographic/PortfolioGenie-Infographic.pdf`](04-infographic/PortfolioGenie-Infographic.pdf) و`PortfolioGenie-Infographic.png` |

---

## 2. تفاصيل كل مجلد

```
docs/
├── assets/                     الشعار وورقة أنماط الطباعة المشتركة
├── 01-project-documentation/
│   ├── PortfolioGenie-Project-Documentation.pdf   (12 صفحة)
│   └── PortfolioGenie-Project-Documentation.html  (المصدر القابل لإعادة التوليد)
├── 02-api-integration/
│   ├── API-Integration.pdf                        (9 صفحات)
│   ├── API-Integration.md                         (نسخة Markdown للقراءة على GitHub)
│   └── API-Integration.html
├── 03-ui-ux/
│   ├── UI-UX-Design.pdf                           (11 صفحة)
│   ├── UI-UX-Design.md
│   ├── UI-UX-Design.html
│   └── screenshots/                               15 لقطة شاشة من التطبيق المنشور
├── 04-infographic/
│   ├── PortfolioGenie-Infographic.pdf             (صفحة واحدة A4 عرضي)
│   ├── PortfolioGenie-Infographic.png
│   └── PortfolioGenie-Infographic.html
└── 05-presentation/
    └── PortfolioGenie-DEPI-Presentation.pptx / .pdf
```

---

## 3. ملاحظة عن UI/UX

**لا يوجد ملف Figma لهذا المشروع.** التصميم نُفّذ مباشرة في الكود بـ React وTailwind CSS، ولم يُسبق بملف تصميم
في أي أداة. لذلك يعتمد مستند UI/UX على لقطات حقيقية من التطبيق المنشور وعلى وصف نظام التصميم كما هو مكتوب في
الكود. هذا مذكور صراحة في أول صفحة من المستند.

---

## 4. إعادة توليد الملفات

المستندات مكتوبة بصيغة HTML/Markdown ويمكن إعادة توليد الـ PDF منها في أي وقت:

```bash
# ملفات Markdown -> PDF
pandoc 02-api-integration/API-Integration.md -t html5 -o /tmp/body.html
# ثم طباعة الصفحة إلى PDF من المتصفح (Ctrl+P → Save as PDF)
```

أو عبر سطر أوامر بمتصفح Chromium:

```bash
google-chrome --headless --no-pdf-header-footer \
  --print-to-pdf=01-project-documentation/PortfolioGenie-Project-Documentation.pdf \
  "file://$PWD/01-project-documentation/PortfolioGenie-Project-Documentation.html"
```

كل لقطات الشاشة مأخوذة من النسخة المنشورة على Vercel، وملفاتها الأصلية موجودة في `03-ui-ux/screenshots/`.
