import { en, type TranslationKey } from './locales/en';
import { es } from './locales/es';

export type LangMode = 'es-ui_en-data' | 'en' | 'es';
export type Lang = 'en' | 'es';

export function resolveLangs(mode: LangMode): { uiLang: Lang; dataLang: Lang } {
  switch (mode) {
    case 'en':
      return { uiLang: 'en', dataLang: 'en' };
    case 'es':
      return { uiLang: 'es', dataLang: 'es' };
    case 'es-ui_en-data':
    default:
      return { uiLang: 'es', dataLang: 'en' };
  }
}

export function translate(
  lang: Lang,
  key: TranslationKey,
  vars?: Record<string, string | number>,
): string {
  const dict = lang === 'es' ? es : en;
  let text: string = dict[key];
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replaceAll(`{${k}}`, String(v));
    }
  }
  return text;
}
