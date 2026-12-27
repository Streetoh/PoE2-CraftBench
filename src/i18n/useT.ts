import { useCallback } from 'react';
import { useBench } from '../store/useBench';
import { resolveLangs, translate, type Lang, type LangMode } from './translate';
import type { TranslationKey } from './locales/en';

export type { Lang, LangMode, TranslationKey };
export { resolveLangs, translate };

export function useT() {
  const langMode = useBench((s) => s.settings.langMode);
  const { uiLang, dataLang } = resolveLangs(langMode);

  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>) => translate(uiLang, key, vars),
    [uiLang],
  );

  return { t, uiLang, dataLang, langMode };
}
