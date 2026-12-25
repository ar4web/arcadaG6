// Interface language. English is the source text; Arabic comes from the dictionary below.
// A string with no Arabic entry falls back to English, so the app never shows a blank label.
// The language is stored as an arcada-…-v1 key, so it syncs with the server when signed in.
export type Lang = 'en' | 'ar';

let active: Lang = 'en';
export const setLanguage = (lang: Lang) => { active = lang; };
export const currentLanguage = () => active;

/** Translate an English source string into the active language. */
export function t(text: string): string {
  return active === 'ar' ? (ar[text] ?? text) : text;
}

/** Set the page direction and language attributes so the browser lays out RTL correctly. */
export function applyDocumentLanguage(lang: Lang) {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
}

const ar: Record<string, string> = {
  // Pages (navigation and titles)
  'Dashboard': 'لوحة المعلومات',
  'Employees': 'الموظفون',
  'Leave & attendance': 'الإجازات والحضور',
  'Recruitment': 'التوظيف',
  'Analytics': 'التحليلات',
  'Performance': 'الأداء',
  'Compliance': 'الامتثال',
  'Lifecycle': 'دورة حياة الموظف',
  'Reports & insights': 'التقارير والرؤى',
  'Document templates': 'قوالب المستندات',
  'AI connections': 'اتصالات الذكاء الاصطناعي',
  'Payroll': 'الرواتب',
  'Expenses': 'المصروفات',
  'Invoicing': 'الفواتير',
  'Settings': 'الإعدادات',
  'Help & resources': 'المساعدة والموارد',
  'Page not found': 'الصفحة غير موجودة',
  // Navigation groups and the top bar
  'WORKSPACE': 'مساحة العمل',
  'FINANCE': 'المالية',
  'Workspace': 'مساحة العمل',
  'Search anything...': 'ابحث عن أي شيء...',
  'Search workspace': 'البحث في مساحة العمل',
  'Open navigation': 'فتح القائمة',
  'Close navigation': 'إغلاق القائمة',
  'Main navigation': 'القائمة الرئيسية',
  'Help and resources': 'المساعدة والموارد',
  'Sign out': 'تسجيل الخروج',
  'Language': 'اللغة',
  'Switch to English': 'التبديل إلى الإنجليزية',
  'Switch to Arabic': 'التبديل إلى العربية',
  // Sign-in
  'Sign in to Arcada': 'تسجيل الدخول إلى Arcada',
  'Use the email and password your administrator gave you.': 'استخدم البريد الإلكتروني وكلمة المرور اللذين أعطاك إياهما المسؤول.',
  'Email': 'البريد الإلكتروني',
  'Password': 'كلمة المرور',
  'Sign in': 'تسجيل الدخول',
  'Signing in…': 'جارٍ تسجيل الدخول…',
  'Opening Arcada…': 'جارٍ فتح Arcada…',
  'Sign-in failed.': 'تعذر تسجيل الدخول.',
  // Common actions
  'Save changes': 'حفظ التغييرات',
  'Cancel': 'إلغاء',
  'Close': 'إغلاق',
  'Download HTML': 'تنزيل HTML',
  'Clear fields': 'مسح الحقول',
  'Compliance pack (HTML)': 'حزمة الامتثال (HTML)',
};
