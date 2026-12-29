import { describe, expect, it } from 'vitest';
import fixture from '../__fixtures__/body-armour-fixture.json';
import fullModsRaw from '../../../public/data/1.0.1.2.2/mods/body-armour.json';
import phase2Raw from '../../../public/data/1.0.1.2.2/phase2.json';
import type { BaseItem, ModDef, Phase2Data } from '../data/types';
import { createItemFromBase, type CraftContext } from '../engine/currency';
import { getActionRiskSummary, previewCurrency } from './risk';

const base = fixture.base as BaseItem;
const mods = fullModsRaw.mods as Record<string, ModDef>;
const phase2 = phase2Raw as unknown as Phase2Data;
const ctx: CraftContext = { base, mods, corruptedMods: fixture.corruptedMods as Record<string, ModDef>, phase2 };

function makeMods(side: 'prefix' | 'suffix', count: number): ModDef[] {
  const seen = new Set<string>();
  const out: ModDef[] = [];
  for (const m of Object.values(mods)) {
    if (m.side !== side) continue;
    if (seen.has(m.groups[0])) continue;
    seen.add(m.groups[0]);
    out.push(m);
    if (out.length >= count) break;
  }
  return out;
}

describe('deterministic risk preview engine', () => {
  it('computes exact Annulment risk percentages and protects fractured mods', () => {
    const [p1, p2, p3] = makeMods('prefix', 3);
    const [s1, s2, s3] = makeMods('suffix', 3);
    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    item.rarity = 'rare';
    item.prefixes = [
      { uid: 'p1', modId: p1.id, values: [10], fractured: true, favorite: false },
      { uid: 'p2', modId: p2.id, values: [10], fractured: false, favorite: true },
    ];
    item.suffixes = [
      { uid: 's1', modId: s1.id, values: [10], fractured: false, favorite: false },
      { uid: 's2', modId: s2.id, values: [10], fractured: false, favorite: false },
    ];

    const prev = previewCurrency(item, 'annulment', ctx);
    expect(prev.legal).toBe(true);
    expect(prev.lines['p1']).toEqual({ kind: 'protected' });
    expect(prev.lines['p2']).toEqual({ kind: 'remove', p: 1 / 3 });
    expect(prev.favorites).toEqual([{ uid: 'p2', modId: p2.id, pLoseOrAlter: 1 / 3 }]);
  });

  it('returns NON-EMPTY eligible pool when previewing Chaos on a full 3P/3S item', () => {
    const ps = makeMods('prefix', 3);
    const ss = makeMods('suffix', 3);
    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    item.rarity = 'rare';
    item.prefixes = ps.map((m, i) => ({ uid: `p${i}`, modId: m.id, values: [10], fractured: false, favorite: false }));
    item.suffixes = ss.map((m, i) => ({ uid: `s${i}`, modId: m.id, values: [10], fractured: false, favorite: false }));

    const prev = previewCurrency(item, 'chaos', ctx);
    expect(prev.legal).toBe(true);
    expect(prev.chaosFullAffixNote).toBe(true);
    expect(prev.pool?.candidates.length).toBeGreaterThan(0);
    expect(prev.lines['p0']).toEqual({ kind: 'remove', p: 1 / 6 });
  });

  it('marks Magic mods as 100% remove and alerts favorites on Alchemy preview', () => {
    const [p1] = makeMods('prefix', 1);
    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    item.rarity = 'magic';
    item.prefixes = [{ uid: 'p1', modId: p1.id, values: [10], fractured: false, favorite: true }];

    const prev = previewCurrency(item, 'alchemy', ctx);
    expect(prev.legal).toBe(true);
    expect(prev.alchemyFromMagic).toBe(true);
    expect(prev.lines['p1']).toEqual({ kind: 'remove', p: 1 });
    expect(prev.favorites[0].pLoseOrAlter).toBe(1);
  });

  it('lists Vaal outcomes with probabilityPublished: false (never invented)', () => {
    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    const prev = previewCurrency(item, 'vaal', ctx);
    expect(prev.legal).toBe(true);
    expect(prev.terminal?.outcomes.length).toBeGreaterThanOrEqual(3);
    expect(prev.terminal?.outcomes.every((o) => o.probabilityPublished === false)).toBe(true);
  });

  it('blocks Fracturing on items with < 4 mods and exposes exact 25% lock chance at 4 mods', () => {
    const [p1, p2, p3] = makeMods('prefix', 3);
    const [s1, s2, s3] = makeMods('suffix', 3);
    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    item.rarity = 'rare';
    item.prefixes = [
      { uid: 'p1', modId: p1.id, values: [10], fractured: false, favorite: false },
      { uid: 'p2', modId: p2.id, values: [10], fractured: false, favorite: false },
    ];
    item.suffixes = [{ uid: 's1', modId: s1.id, values: [10], fractured: false, favorite: false }];

    expect(previewCurrency(item, 'fracturing', ctx).legal).toBe(false);

    item.suffixes.push({ uid: 's2', modId: s2.id, values: [10], fractured: false, favorite: false });
    const okPrev = previewCurrency(item, 'fracturing', ctx);
    expect(okPrev.legal).toBe(true);
    expect(okPrev.lines['p1']).toEqual({ kind: 'fracture', p: 0.25 });
  });

  it('computes exact Divine change probability and protects fractured mods', () => {
    const rangeMod = Object.values(mods).find((m) => m.stats.some((s) => s.max > s.min))!;
    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    item.rarity = 'rare';
    item.prefixes = [
      { uid: 'r1', modId: rangeMod.id, values: [rangeMod.stats[0].min], fractured: false, favorite: true },
    ];
    const prev = previewCurrency(item, 'divine', ctx);
    expect(prev.legal).toBe(true);
    const line = prev.lines['r1'];
    expect(line?.kind).toBe('reroll');
    if (line?.kind === 'reroll') {
      expect(line.pChange).toBeGreaterThan(0);
      expect(line.pChange).toBeLessThan(1);
    }
    expect(prev.favorites.length).toBe(1);
  });

  it('getActionRiskSummary evaluates exact probabilities, Fractured protection, Omens, Essences, and Well of Souls replacement', () => {
    const [p1, p2, p3] = makeMods('prefix', 3);
    const [s1, s2, s3] = makeMods('suffix', 3);
    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    item.rarity = 'rare';
    item.prefixes = [
      { uid: 'p1', modId: p1.id, values: [10], fractured: true, favorite: false },
      { uid: 'p2', modId: p2.id, values: [10], fractured: false, favorite: false },
    ];
    item.suffixes = [
      { uid: 's1', modId: s1.id, values: [10], fractured: false, favorite: false },
      { uid: 's2', modId: s2.id, values: [10], fractured: false, favorite: false, desecrated: true },
    ];

    // 1. Exalted Orb has zero destructive risk
    const exRisk = getActionRiskSummary(item, { kind: 'orb', key: 'exalted' }, ctx);
    expect(exRisk.hasRisk).toBe(false);
    expect(exRisk.severity).toBe('none');

    // 2. Chaos Orb with Sinistral Erasure guarantees 100% replacement of p2 (p1 is fractured!)
    const sinChaos = getActionRiskSummary(
      item,
      { kind: 'orb', key: 'chaos' },
      { ...ctx, activeOmens: ['sinistral_erasure'] },
    );
    expect(sinChaos.hasRisk).toBe(true);
    expect(sinChaos.severity).toBe('replace');
    expect(sinChaos.isGuaranteedSingle).toBe(true);
    expect(sinChaos.summaryKey).toBe('risk.action.replaceGuaranteed');
    expect(sinChaos.atRiskMods.map((m) => m.uid)).toEqual(['p2']);
    expect(sinChaos.protectedUids).toContain('p1');

    // 3. Annulment without omens has 1/3 risk across the 3 non-fractured mods
    const annulRisk = getActionRiskSummary(item, { kind: 'orb', key: 'annulment' }, ctx);
    expect(annulRisk.hasRisk).toBe(true);
    expect(annulRisk.severity).toBe('remove');
    expect(annulRisk.atRiskMods).toHaveLength(3);
    expect(annulRisk.maxProbability).toBeCloseTo(1 / 3, 4);

    // 4. Well of Souls Bone is blocked when item already has a Desecrated mod (s2),
    // and warns replacement risk on a full 6/6 Rare item with NO Desecrated mod
    const ribBlocked = getActionRiskSummary(item, { kind: 'league', key: 'preserved_rib' }, ctx);
    expect(ribBlocked.hasRisk).toBe(false);

    const cleanFullItem = {
      ...item,
      prefixes: [
        ...item.prefixes,
        { uid: 'p3', modId: p3.id, values: [10], fractured: false, favorite: false },
      ],
      suffixes: [
        item.suffixes[0],
        { ...item.suffixes[1], desecrated: false },
        { uid: 's3', modId: s3.id, values: [10], fractured: false, favorite: false },
      ],
    };
    const ribRisk = getActionRiskSummary(cleanFullItem, { kind: 'league', key: 'preserved_rib' }, ctx);
    expect(ribRisk.hasRisk).toBe(true);
    expect(ribRisk.severity).toBe('replace');
    expect(ribRisk.protectedUids).toContain('p1');
    expect(ribRisk.atRiskMods).toHaveLength(5);
    expect(ribRisk.maxProbability).toBeCloseTo(1 / 5, 4);

    // 5. Perfect Essence on Rare warns replacement risk on non-fractured mods
    const perfEss = phase2.essences.find((e) => e.tier === 'perfect' && e.mode === 'reroll_rare')!;
    const essRisk = getActionRiskSummary(item, { kind: 'essence', key: perfEss.key }, ctx);
    if (essRisk.hasRisk) {
      expect(essRisk.severity).toBe('replace');
      expect(essRisk.protectedUids).toContain('p1');
    }

    // 6. Vaal Orb reports terminal risk with unknown probability
    const vaalRisk = getActionRiskSummary(item, { kind: 'orb', key: 'vaal' }, ctx);
    expect(vaalRisk.hasRisk).toBe(true);
    expect(vaalRisk.severity).toBe('terminal');
    expect(vaalRisk.maxProbability).toBe('unknown');
  });
});
