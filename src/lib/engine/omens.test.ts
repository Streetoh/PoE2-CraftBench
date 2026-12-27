import { describe, expect, it } from 'vitest';
import fixture from '../__fixtures__/body-armour-fixture.json';
import fullModsRaw from '../../../public/data/1.0.1.2.2/mods/body-armour.json';
import type { BaseItem, ModDef } from '../data/types';
import { applyCurrency, createItemFromBase } from './currency';
import { resolveChaosRemovalTargets, toggleOmenSelection } from './omens';
import { previewCurrency } from '../preview/risk';

const base = fixture.base as BaseItem;
const mods = fullModsRaw.mods as Record<string, ModDef>;

function pickModsByLevel(side: 'prefix' | 'suffix', minLvl: number, maxLvl: number, count: number): ModDef[] {
  const seen = new Set<string>();
  const out: ModDef[] = [];
  for (const m of Object.values(mods)) {
    if (m.side !== side) continue;
    if (m.reqLevel < minLvl || m.reqLevel > maxLvl) continue;
    if (seen.has(m.groups[0])) continue;
    seen.add(m.groups[0]);
    out.push(m);
    if (out.length >= count) break;
  }
  return out;
}

describe('Ritual Omens engine & risk preview', () => {
  it('enforces mutual exclusion when toggling sinistral/dextral Omens', () => {
    let active = toggleOmenSelection([], 'sinistral_exaltation');
    expect(active).toEqual(['sinistral_exaltation']);
    active = toggleOmenSelection(active, 'dextral_exaltation');
    expect(active).toEqual(['dextral_exaltation']);
    active = toggleOmenSelection(active, 'greater_exaltation');
    expect(active).toEqual(['dextral_exaltation', 'greater_exaltation']);
  });

  it('Omen of Whittling guarantees removing strictly lowest-ilvl non-fractured mod', () => {
    const lowP = pickModsByLevel('prefix', 1, 15, 1)[0];
    const highP = pickModsByLevel('prefix', 55, 85, 1)[0];
    const highS = pickModsByLevel('suffix', 55, 85, 1)[0];
    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    item.rarity = 'rare';
    item.prefixes = [
      { uid: 'pLow', modId: lowP.id, values: [lowP.stats[0].min], fractured: false, favorite: true },
      { uid: 'pHigh', modId: highP.id, values: [highP.stats[0].min], fractured: false, favorite: false },
    ];
    item.suffixes = [
      { uid: 'sHigh', modId: highS.id, values: [highS.stats[0].min], fractured: false, favorite: false },
    ];

    const prev = previewCurrency(item, 'chaos', { base, mods, activeOmens: ['whittling'] });
    expect(prev.legal).toBe(true);
    expect(prev.lines['pLow']).toEqual({ kind: 'remove', p: 1, guaranteed: true });
    expect(prev.lines['pHigh']).toEqual({ kind: 'protected', byOmen: true });
    expect(prev.lines['sHigh']).toEqual({ kind: 'protected', byOmen: true });
    expect(prev.favorites[0].pLoseOrAlter).toBe(1);

    const applied = applyCurrency(item, 'chaos', { base, mods, activeOmens: ['whittling'] }, 42);
    expect(applied.item.prefixes.some((r) => r.uid === 'pLow')).toBe(false);
    expect(applied.item.prefixes.some((r) => r.uid === 'pHigh')).toBe(true);
    expect(applied.consumedOmens).toContain('whittling');
  });

  it('Omen of Whittling splits probability evenly on tied lowest-ilvl mods and skips fractured lowest', () => {
    const lowPair = Object.values(mods).filter((m) => m.side === 'prefix' && m.reqLevel === 1);
    const lowS = Object.values(mods).find((m) => m.side === 'suffix' && m.reqLevel === 1)!;
    const highS = pickModsByLevel('suffix', 60, 85, 1)[0];

    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    item.rarity = 'rare';
    item.prefixes = [
      // Fractured lowest-ilvl MUST be ignored by Whittling!
      { uid: 'pFrac', modId: lowPair[0].id, values: [1], fractured: true, favorite: false },
      { uid: 'pTie1', modId: lowPair[1].id, values: [1], fractured: false, favorite: false },
    ];
    item.suffixes = [
      { uid: 'sTie2', modId: lowS.id, values: [1], fractured: false, favorite: false },
      { uid: 'sHigh', modId: highS.id, values: [1], fractured: false, favorite: false },
    ];

    const res = resolveChaosRemovalTargets(item, mods, ['whittling']);
    expect(res.targets.map((t) => t.roll.uid).sort()).toEqual(['pTie1', 'sTie2']);
    expect(res.isUniqueGuaranteed).toBe(false);

    const prev = previewCurrency(item, 'chaos', { base, mods, activeOmens: ['whittling'] });
    expect(prev.lines['pFrac']).toEqual({ kind: 'protected' });
    expect(prev.lines['pTie1']).toEqual({ kind: 'remove', p: 0.5, whittlingTie: true });
    expect(prev.lines['sTie2']).toEqual({ kind: 'remove', p: 0.5, whittlingTie: true });
    expect(prev.lines['sHigh']).toEqual({ kind: 'protected', byOmen: true });
  });

  it('Sinistral Exaltation + Greater Exaltation adds 2 prefixes only', () => {
    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    item.rarity = 'rare';
    const res = applyCurrency(
      item,
      'exalted',
      { base, mods, activeOmens: ['sinistral_exaltation', 'greater_exaltation'] },
      777,
    );
    expect(res.item.prefixes.length).toBe(2);
    expect(res.item.suffixes.length).toBe(0);
    expect(res.addedUids.length).toBe(2);
    expect(res.consumedOmens?.sort()).toEqual(['greater_exaltation', 'sinistral_exaltation']);
  });

  it('Sinistral Annulment protects suffixes and recalculates prefix-only risk %', () => {
    const ps = pickModsByLevel('prefix', 1, 80, 2);
    const ss = pickModsByLevel('suffix', 1, 80, 2);
    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    item.rarity = 'rare';
    item.prefixes = ps.map((m, i) => ({ uid: `p${i}`, modId: m.id, values: [1], fractured: false, favorite: false }));
    item.suffixes = ss.map((m, i) => ({ uid: `s${i}`, modId: m.id, values: [1], fractured: false, favorite: false }));

    const prev = previewCurrency(item, 'annulment', { base, mods, activeOmens: ['sinistral_annulment'] });
    expect(prev.lines['p0']).toEqual({ kind: 'remove', p: 0.5 });
    expect(prev.lines['s0']).toEqual({ kind: 'protected', byOmen: true });
  });

  it('Homogenising Exaltation filters candidates to tags shared with existing mods', () => {
    const lifeMod = Object.values(mods).find((m) => m.family === 'IncreasedLife' && m.side === 'prefix')!;
    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    item.rarity = 'rare';
    item.prefixes = [{ uid: 'pLife', modId: lifeMod.id, values: [50], fractured: false, favorite: false }];

    const prev = previewCurrency(item, 'exalted', { base, mods, activeOmens: ['homogenising_exaltation'] });
    expect(prev.legal).toBe(true);
    expect(prev.pool?.candidates.length).toBeGreaterThan(0);
    const itemTags = new Set(lifeMod.modTags);
    for (const c of prev.pool?.candidates ?? []) {
      expect(c.mod.modTags.some((t) => itemTags.has(t))).toBe(true);
    }
  });

  it('Omen of the Blessed makes Divine Orb reroll implicits ONLY', () => {
    const impMod: ModDef = {
      id: 'ImpTest',
      side: 'implicit',
      family: 'ImpTest',
      groups: ['ImpTest'],
      reqLevel: 1,
      stats: [{ id: 'base_maximum_life', min: 10, max: 50 }],
      weights: [],
      genWeights: [],
      addsTags: [],
      modTags: [],
      name: { en: '', es: '' },
      text: { en: '', es: '' },
    };
    const item = createItemFromBase(
      { ...base, implicits: ['ImpTest'] },
      82,
      fixture.patch,
      { prefix: 3, suffix: 3 },
      { ImpTest: impMod },
    );
    const prev = previewCurrency(item, 'divine', {
      base,
      mods,
      implicitMods: { ImpTest: impMod },
      activeOmens: ['blessed'],
    });
    expect(prev.legal).toBe(true);
    expect(prev.implicitLines?.[item.implicits[0].uid]?.kind).toBe('reroll');

    const res = applyCurrency(
      item,
      'divine',
      { base, mods, implicitMods: { ImpTest: impMod }, activeOmens: ['blessed'] },
      9999,
    );
    expect(res.consumedOmens).toEqual(['blessed']);
    expect(res.historyPayload?.omensUsed).toEqual(['blessed']);
  });

  it('Omen of Corruption removes the no-change outcome from Vaal Orb', () => {
    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    const prev = previewCurrency(item, 'vaal', {
      base,
      mods,
      corruptedMods: fixture.corruptedMods as Record<string, ModDef>,
      activeOmens: ['corruption'],
    });
    expect(prev.terminal?.noNothing).toBe(true);
    expect(prev.terminal?.outcomes.some((o) => o.id === 'nothing')).toBe(false);
  });
});
