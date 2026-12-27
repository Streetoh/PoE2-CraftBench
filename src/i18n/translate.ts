import { en, type TranslationKey } from './locales/en';
import { es } from './locales/es';

export type Lang = 'en' | 'es';
export type LangMode = Lang;

/**
 * Normalizes any persisted or legacy language setting into independent 'en' | 'es':
 * - Legacy mixed mode ('es-ui_en-data') migrates to 'es'.
 * - 'es' remains 'es'.
 * - 'en' and any unknown/missing value defaults to 'en'.
 */
export function normalizeLangMode(raw: unknown): LangMode {
  if (raw === 'es' || raw === 'es-ui_en-data') return 'es';
  return 'en';
}

export function resolveLangs(mode: unknown): { uiLang: Lang; dataLang: Lang } {
  const lang = normalizeLangMode(mode);
  return { uiLang: lang, dataLang: lang };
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
