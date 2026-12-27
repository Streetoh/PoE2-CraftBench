import { describe, expect, it } from 'vitest';
import fixture from '../__fixtures__/body-armour-fixture.json';
import type { BaseItem, ModDef } from '../data/types';
import { createItemFromBase } from './currency';
import { computeModPool } from './pool';
import { modRawSpawnWeight, buildFamiliesForBase } from './tiers';

const base = fixture.base as BaseItem;
const mods = fixture.mods as Record<string, ModDef>;

describe('mod pool, weights & tiers', () => {
  it('uses FIRST matching tag in spawn_weights (never sums)', () => {
    const testMod: ModDef = {
      id: 'TestFirstTag',
      side: 'prefix',
      family: 'Test',
      groups: ['Test'],
      reqLevel: 1,
      stats: [],
      weights: [
        { tag: 'str_armour', w: 50 },
        { tag: 'body_armour', w: 200 },
        { tag: 'default', w: 10 },
      ],
      genWeights: [],
      addsTags: [],
      modTags: [],
      name: { en: 'T', es: 'T' },
      text: { en: 'T', es: 'T' },
    };
    const tags = new Set(['str_armour', 'body_armour']);
    expect(modRawSpawnWeight(testMod, tags)).toBe(50);
  });

  it('orders tiers descending by required level (T1 = highest)', () => {
    const families = buildFamiliesForBase(mods, base);
    const life = families.find((f) => f.family === 'IncreasedLife');
    expect(life).toBeDefined();
    expect(life!.tiers.length).toBeGreaterThan(3);
    expect(life!.tiers[0].tier).toBe(1);
    expect(life!.tiers[0].mod.reqLevel).toBeGreaterThanOrEqual(life!.tiers[1].mod.reqLevel);
  });

  it('filters out mods above item level and below minModLevel', () => {
    const lowItem = createItemFromBase(base, 10, fixture.patch, { prefix: 3, suffix: 3 });
    const lowPool = computeModPool(lowItem, base, mods, { capMode: 'rare' });
    expect(lowPool.candidates.every((c) => c.mod.reqLevel <= 10)).toBe(true);
    expect(lowPool.all.some((c) => c.excludedBy === 'ilvl')).toBe(true);

    const highItem = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    const greaterPool = computeModPool(highItem, base, mods, { minModLevel: 35, capMode: 'rare' });
    expect(greaterPool.candidates.every((c) => c.mod.reqLevel >= 35)).toBe(true);
    expect(greaterPool.all.some((c) => c.excludedBy === 'minModLevel')).toBe(true);
  });

  it('blocks duplicate mod groups on the same item', () => {
    const lifeMod = Object.values(mods).find((m) => m.family === 'IncreasedLife' && m.reqLevel <= 50)!;
    const item = createItemFromBase(base, 80, fixture.patch, { prefix: 3, suffix: 3 });
    item.rarity = 'rare';
    item.prefixes = [{ uid: 'p1', modId: lifeMod.id, values: [15], fractured: false, favorite: false }];

    const pool = computeModPool(item, base, mods, { capMode: 'rare' });
    expect(pool.candidates.some((c) => c.mod.groups.includes('IncreasedLife'))).toBe(false);
    expect(pool.all.some((c) => c.excludedBy === 'group' && c.blockedByGroup === 'IncreasedLife')).toBe(true);
  });

  it('keeps full sides eligible when allowFullSideIfRemovable is true (Chaos 3P/3S rule)', () => {
    const prefixes = Object.values(mods)
      .filter((m) => m.side === 'prefix')
      .reduce<ModDef[]>((acc, m) => {
        if (!acc.some((x) => x.groups[0] === m.groups[0]) && acc.length < 3) acc.push(m);
        return acc;
      }, []);
    const suffixes = Object.values(mods)
      .filter((m) => m.side === 'suffix')
      .reduce<ModDef[]>((acc, m) => {
        if (!acc.some((x) => x.groups[0] === m.groups[0]) && acc.length < 3) acc.push(m);
        return acc;
      }, []);

    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    item.rarity = 'rare';
    item.prefixes = prefixes.map((m, i) => ({ uid: `p${i}`, modId: m.id, values: [10], fractured: false, favorite: false }));
    item.suffixes = suffixes.map((m, i) => ({ uid: `s${i}`, modId: m.id, values: [10], fractured: false, favorite: false }));

    const blockedPool = computeModPool(item, base, mods, { capMode: 'rare' });
    expect(blockedPool.candidates.length).toBe(0);

    const chaosPool = computeModPool(item, base, mods, {
      capMode: 'rare',
      allowFullSideIfRemovable: true,
    });
    expect(chaosPool.candidates.length).toBeGreaterThan(0);
    expect(chaosPool.openSides).toEqual({ prefix: true, suffix: true });
  });

  it('gives equal probability in uniform mode', () => {
    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    const uni = computeModPool(item, base, mods, { weightMode: 'uniform', capMode: 'rare' });
    const expected = 1 / uni.candidates.length;
    expect(uni.candidates.every((c) => Math.abs(c.probability - expected) < 1e-9)).toBe(true);
  });
});
