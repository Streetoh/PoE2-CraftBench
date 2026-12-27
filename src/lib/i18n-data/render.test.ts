import { describe, expect, it } from 'vitest';
import fixture from '../__fixtures__/body-armour-fixture.json';
import type { ModDef, StatIndex } from '../data/types';
import {
  renderModInlineTokens,
  renderModLines,
  renderModLinesWithRanges,
  sanitizePoE2Text,
  splitModNumericSegments,
} from './render';

const mods = fixture.mods as Record<string, ModDef>;
const statsEn = fixture.statsEn as StatIndex;
const statsEs = fixture.statsEs as StatIndex;

describe('i18n-data render', () => {
  it('sanitizes PoE 2 bracket and Spanish gender markup', () => {
    expect(sanitizePoE2Text('+(10-19) to [Life|maximum Life]')).toBe('+(10-19) to maximum Life');
    expect(sanitizePoE2Text('<if:MS>{preciso}<elif:FS>{precisa}')).toBe('preciso');
    expect(sanitizePoE2Text('Increases [Armour] rating')).toBe('Increases Armour rating');
  });

  it('renders rolled life modifier in EN and ES', () => {
    const lifeMod = Object.values(mods).find((m) => m.family === 'IncreasedLife' && m.reqLevel === 1);
    expect(lifeMod).toBeDefined();
    const enLines = renderModLines({ values: [15] }, lifeMod!, 'en', statsEn);
    const esLines = renderModLines({ values: [15] }, lifeMod!, 'es', statsEs);
    expect(enLines[0]).toContain('15');
    expect(enLines[0].toLowerCase()).toContain('life');
    expect(esLines[0]).toContain('15');
    expect(esLines[0].toLowerCase()).toContain('vida');
  });

  it('renders PoE 2 Alt-inspect inline ranges right after each rolled value', () => {
    const lifeMod = Object.values(mods).find((m) => m.family === 'IncreasedLife' && m.reqLevel === 1)!;
    const inline = renderModLinesWithRanges({ values: [15] }, lifeMod, 'en', statsEn);
    expect(inline[0]).toBe(`+15(${lifeMod.stats[0].min}-${lifeMod.stats[0].max}) to maximum Life`);

    const tokens = renderModInlineTokens({ values: [15] }, lifeMod, 'en', statsEn, true);
    expect(tokens[0]).toEqual([
      { text: '+15', kind: 'value' },
      { text: `(${lifeMod.stats[0].min}-${lifeMod.stats[0].max})`, kind: 'range' },
      { text: ' to maximum Life', kind: 'text' },
    ]);
  });

  it('splits numeric segments cleanly for Divine Orb highlighting', () => {
    const segs = splitModNumericSegments('+42 to maximum Life');
    expect(segs).toEqual([
      { text: '+42', isValue: true },
      { text: ' to maximum Life', isValue: false },
    ]);
  });

  it('falls back safely to mod text when statIndex is empty', () => {
    const lifeMod = Object.values(mods).find((m) => m.family === 'IncreasedLife' && m.reqLevel === 1)!;
    const lines = renderModLines({ values: [14] }, lifeMod, 'en', {});
    expect(lines[0]).toContain('14');
  });
});
