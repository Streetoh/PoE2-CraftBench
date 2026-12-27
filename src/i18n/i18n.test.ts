import { describe, expect, it } from 'vitest';
import { en } from './locales/en';
import { es } from './locales/es';
import { normalizeLangMode, resolveLangs, translate } from './translate';
import { DEFAULT_SETTINGS } from '../store/useBench';

describe('i18n parity, independent EN/ES modes, and legacy migration', () => {
  const enKeys = Object.keys(en).sort();
  const esKeys = Object.keys(es).sort();

  it('has identical key sets between en and es with zero orphan mixed-mode keys', () => {
    expect(esKeys).toEqual(enKeys);
    expect(enKeys).not.toContain('topbar.lang.esUiEnData');
  });

  it('has zero empty or whitespace-only values', () => {
    for (const [k, v] of Object.entries(en)) {
      expect(v.trim().length, `en.${k} is empty`).toBeGreaterThan(0);
    }
    for (const [k, v] of Object.entries(es)) {
      expect(v.trim().length, `es.${k} is empty`).toBeGreaterThan(0);
    }
  });

  it('defaults new users to English (en) and resolves only independent EN or ES', () => {
    expect(DEFAULT_SETTINGS.langMode).toBe('en');
    expect(resolveLangs('en')).toEqual({ uiLang: 'en', dataLang: 'en' });
    expect(resolveLangs('es')).toEqual({ uiLang: 'es', dataLang: 'es' });
  });

  it('migrates legacy mixed mode (es-ui_en-data) to es and unknown values to en', () => {
    expect(normalizeLangMode('es-ui_en-data')).toBe('es');
    expect(resolveLangs('es-ui_en-data')).toEqual({ uiLang: 'es', dataLang: 'es' });
    expect(normalizeLangMode('fr')).toBe('en');
    expect(normalizeLangMode('')).toBe('en');
    expect(normalizeLangMode(undefined)).toBe('en');
    expect(normalizeLangMode(null)).toBe('en');
  });

  it('interpolates template variables in both languages', () => {
    expect(translate('es', 'card.riskChip', { pct: '25%' })).toBe('25% RIESGO');
    expect(translate('en', 'card.riskChip', { pct: '25%' })).toBe('25% RISK');
  });
});
