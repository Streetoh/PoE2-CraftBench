import { describe, expect, it } from 'vitest';
import fixture from '../../lib/__fixtures__/body-armour-fixture.json';
import type { BaseItem, ModDef } from '../../lib/data/types';
import { cloneItem, createItemFromBase } from '../../lib/engine/currency';
import { buildAlignedCurtainRows, computeItemDiff } from './diffItems';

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

  it('buildAlignedCurtainRows pairs 1-to-1 suffix substitution into the exact same slot row', () => {
    const coldResMod = Object.values(mods).find((m) => m.family === 'ColdResistance')!;
    const lightningResMod = Object.values(mods).find((m) => m.family === 'LightningResistance')!;
    const before = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    before.rarity = 'rare';
    before.suffixes = [
      { uid: 's1', modId: lightningResMod.id, values: [lightningResMod.stats[0].max], fractured: false, favorite: false },
      { uid: 's2', modId: coldResMod.id, values: [coldResMod.stats[0].max], fractured: false, favorite: false },
    ];
    const after = cloneItem(before);
    // Replace s1 (Lightning Res) with new Fire Res s3 while keeping s2 unchanged
    after.suffixes = [
      { uid: 's2', modId: coldResMod.id, values: [coldResMod.stats[0].max], fractured: false, favorite: false },
      { uid: 's3', modId: fireResMod.id, values: [fireResMod.stats[0].max], fractured: false, favorite: false },
    ];

    const diff = computeItemDiff(before, after, base, mods, mods);
    const aligned = buildAlignedCurtainRows(diff.suffixes, 'suffix');

    expect(aligned).toHaveLength(2);
    // Row 0 pairs removed Lightning Res (Before) directly with added Fire Res (After)
    expect(aligned[0].kind).toBe('replaced');
    expect(aligned[0].before?.modId).toBe(lightningResMod.id);
    expect(aligned[0].after?.modId).toBe(fireResMod.id);
    // Row 1 keeps Cold Res unchanged in both layers
    expect(aligned[1].kind).toBe('unchanged');
    expect(aligned[1].before?.uid).toBe('s2');
    expect(aligned[1].after?.uid).toBe('s2');
  });

  it('buildAlignedCurtainRows inserts ghost empty slots on unpaired additions and removals so both layers match row count', () => {
    const before = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    before.rarity = 'rare';
    before.prefixes = [
      { uid: 'p1', modId: lifeMod.id, values: [lifeMod.stats[0].min], fractured: false, favorite: false },
    ];
    const after = cloneItem(before);
    // Remove p1 (leaves empty slot on After) and add s1 (ghost empty slot on Before)
    after.prefixes = [];
    after.suffixes = [
      { uid: 's1', modId: fireResMod.id, values: [fireResMod.stats[0].max], fractured: false, favorite: false },
    ];

    const diff = computeItemDiff(before, after, base, mods, mods);
    const alignedP = buildAlignedCurtainRows(diff.prefixes, 'prefix');
    const alignedS = buildAlignedCurtainRows(diff.suffixes, 'suffix');

    expect(alignedP).toHaveLength(1);
    expect(alignedP[0].kind).toBe('removed');
    expect(alignedP[0].before?.uid).toBe('p1');
    expect(alignedP[0].after).toBeNull();

    expect(alignedS).toHaveLength(1);
    expect(alignedS[0].kind).toBe('added');
    expect(alignedS[0].before).toBeNull();
    expect(alignedS[0].after?.uid).toBe('s1');
  });

  it('buildAlignedCurtainRows aligns Divine Orb rerolls onto the exact same row index', () => {
    const before = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    before.rarity = 'rare';
    before.prefixes = [
      { uid: 'p1', modId: lifeMod.id, values: [lifeMod.stats[0].min], fractured: false, favorite: false },
    ];
    before.suffixes = [
      { uid: 's1', modId: fireResMod.id, values: [fireResMod.stats[0].min], fractured: false, favorite: false },
    ];
    const after = cloneItem(before);
    after.prefixes[0].values = [lifeMod.stats[0].max];

    const diff = computeItemDiff(before, after, base, mods, mods);
    const alignedP = buildAlignedCurtainRows(diff.prefixes, 'prefix');
    const alignedS = buildAlignedCurtainRows(diff.suffixes, 'suffix');

    expect(alignedP).toHaveLength(1);
    expect(alignedP[0].kind).toBe('rerolled');
    expect(alignedP[0].before?.beforeRoll?.values).toEqual([lifeMod.stats[0].min]);
    expect(alignedP[0].after?.afterRoll?.values).toEqual([lifeMod.stats[0].max]);
    expect(alignedS).toHaveLength(1);
    expect(alignedS[0].kind).toBe('unchanged');
  });
});
