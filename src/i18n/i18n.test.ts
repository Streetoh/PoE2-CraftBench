import { describe, expect, it } from 'vitest';
import { en } from './locales/en';
import { es } from './locales/es';
import { resolveLangs, translate } from './translate';

describe('i18n parity & 3-mode resolver', () => {
  const enKeys = Object.keys(en).sort();
  const esKeys = Object.keys(es).sort();

  it('has identical key sets between en and es', () => {
    expect(esKeys).toEqual(enKeys);
  });

  it('has zero empty or whitespace-only values', () => {
    for (const [k, v] of Object.entries(en)) {
      expect(v.trim().length, `en.${k} is empty`).toBeGreaterThan(0);
    }
    for (const [k, v] of Object.entries(es)) {
      expect(v.trim().length, `es.${k} is empty`).toBeGreaterThan(0);
    }
  });

  it('resolves all 3 bilingual modes accurately', () => {
    expect(resolveLangs('es-ui_en-data')).toEqual({ uiLang: 'es', dataLang: 'en' });
    expect(resolveLangs('en')).toEqual({ uiLang: 'en', dataLang: 'en' });
    expect(resolveLangs('es')).toEqual({ uiLang: 'es', dataLang: 'es' });
  });

  it('interpolates template variables', () => {
    expect(translate('es', 'card.riskChip', { pct: '25%' })).toBe('25% RIESGO');
    expect(translate('en', 'card.riskChip', { pct: '25%' })).toBe('25% RISK');
  });
});
