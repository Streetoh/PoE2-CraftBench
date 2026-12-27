import { describe, expect, it } from 'vitest';
import fixture from '../../lib/__fixtures__/body-armour-fixture.json';
import type { BaseItem, ModDef } from '../../lib/data/types';
import { cloneItem, createItemFromBase } from '../../lib/engine/currency';
import { computeItemDiff } from './diffItems';

describe('Before/After Craft History Comparison diffItems', () => {
  const base = fixture.base as BaseItem;
  const mods = fixture.mods as Record<string, ModDef>;
  const lifeMod = mods.IncreasedLife13;
  const fireResMod = mods.FireResist8;

  it('detects added mods, Quality Armour & Resist gains, and reports a Power Gain verdict', () => {
    const before = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    const after = cloneItem(before);
    after.rarity = 'rare';
    after.quality = 20;
    after.prefixes.push({
      uid: 'p1',
      modId: lifeMod.id,
      values: [lifeMod.stats[0].max],
      fractured: false,
      favorite: false,
    });
    after.suffixes.push({
      uid: 's1',
      modId: fireResMod.id,
      values: [fireResMod.stats[0].max],
      fractured: false,
      favorite: false,
    });

    const diff = computeItemDiff(before, after, base, mods, mods);
    expect(diff.addedCount).toBe(2);
    expect(diff.removedCount).toBe(0);
    expect(diff.verdict).toBe('gain');
    expect(diff.statDeltas.some((d) => d.key === 'armour' && d.delta > 0)).toBe(true);
    expect(diff.statDeltas.some((d) => d.key === 'resists' && d.delta > 0)).toBe(true);
  });

  it('detects removed mods and reports Power Loss when resists drop', () => {
    const before = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    before.rarity = 'rare';
    before.suffixes.push({
      uid: 's1',
      modId: fireResMod.id,
      values: [fireResMod.stats[0].max],
      fractured: false,
      favorite: false,
    });
    const after = cloneItem(before);
    after.suffixes = [];

    const diff = computeItemDiff(before, after, base, mods, mods);
    expect(diff.removedCount).toBe(1);
    expect(diff.suffixes[0].status).toBe('removed');
    expect(diff.verdict).toBe('loss');
    expect(diff.statDeltas.find((d) => d.key === 'resists')?.delta).toBeLessThan(0);
  });

  it('detects Divine Orb value rerolls cleanly and distinguishes unchanged vs rerolled', () => {
    const before = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    before.rarity = 'rare';
    before.prefixes.push({
      uid: 'p1',
      modId: lifeMod.id,
      values: [lifeMod.stats[0].min],
      fractured: false,
      favorite: false,
    });
    before.suffixes.push({
      uid: 's1',
      modId: fireResMod.id,
      values: [fireResMod.stats[0].min],
      fractured: false,
      favorite: false,
    });

    const after = cloneItem(before);
    after.suffixes[0].values = [fireResMod.stats[0].max];

    const diff = computeItemDiff(before, after, base, mods, mods);
    expect(diff.rerolledCount).toBe(1);
    expect(diff.suffixes[0].status).toBe('rerolled');
    expect(diff.prefixes[0].status).toBe('unchanged');
    expect(diff.verdict).toBe('gain');
  });

  it('reports neutral verdict for identical items', () => {
    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    const diff = computeItemDiff(item, cloneItem(item), base, mods, mods);
    expect(diff.verdict).toBe('neutral');
    expect(diff.statDeltas).toHaveLength(0);
    expect(diff.addedCount).toBe(0);
    expect(diff.removedCount).toBe(0);
    expect(diff.rerolledCount).toBe(0);
  });
});
