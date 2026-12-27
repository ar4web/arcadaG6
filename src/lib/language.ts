// Interface language. Each user's choice is saved on their account (PUT /api/me/language) and applied at sign-in.
// Before sign-in, the device remembers the last choice, so the sign-in screen opens in that language.
// The device key is not workspace data: the workspace loader clears only arcada-…-v1 keys, so this one survives.
import { useEffect, useState } from 'react';
import { setLanguage, applyDocumentLanguage, currentLanguage, type Lang } from './i18n';

const DEVICE_KEY = 'arcada.language';
const EVENT = 'arcada:language';

export function deviceLanguage(): Lang {
  try { return localStorage.getItem(DEVICE_KEY) === 'ar' ? 'ar' : 'en'; } catch { return 'en'; }
}

function apply(lang: Lang) {
  setLanguage(lang);
  applyDocumentLanguage(lang);
  try { localStorage.setItem(DEVICE_KEY, lang); } catch { /* storage unavailable */ }
  window.dispatchEvent(new CustomEvent<Lang>(EVENT, { detail: lang }));
}

/** Apply the language saved on the signed-in account (English when none is saved). */
export function adoptLanguage(lang: string | undefined) {
  apply(lang === 'ar' ? 'ar' : 'en');
}

/** The user picked a language: apply it here and save it to their account. Saving fails quietly before sign-in. */
export async function changeLanguage(lang: Lang): Promise<void> {
  apply(lang);
  await fetch('/api/me/language', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ language: lang }),
  }).catch(() => undefined);
}

/** Re-renders a component when the language changes. */
export function useLanguage(): Lang {
  const [lang, setLang] = useState<Lang>(currentLanguage());
  useEffect(() => {
    const onChange = (e: Event) => setLang((e as CustomEvent<Lang>).detail);
    window.addEventListener(EVENT, onChange);
    return () => window.removeEventListener(EVENT, onChange);
  }, []);
  return lang;
}
