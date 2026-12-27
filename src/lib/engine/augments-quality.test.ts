import { describe, expect, it } from 'vitest';
import fixture from '../__fixtures__/body-armour-fixture.json';
import phase2Raw from '../../../public/data/1.0.1.2.2/phase2.json';
import type { AugmentMeta, BaseItem, ModDef, Phase2Data } from '../data/types';
import { createItemFromBase } from './currency';
import { applyQualityCurrency, canApplyQualityCurrency, socketAugment, unsocketAugment } from './augments-quality';
import { computeDisplayStats } from './stats';

const base = fixture.base as BaseItem;
const mods = fixture.mods as Record<string, ModDef>;
const phase2 = phase2Raw as unknown as Phase2Data;

describe('Quality, Artificer & Socketed Runes/Soul Cores', () => {
  it('applies Armourer\'s Scrap and updates live Armour stat', () => {
    const scrap = phase2.qualityCurrencies.find((q) => q.key === 'armourers_scrap')!;
    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    expect(canApplyQualityCurrency(item, scrap, base).ok).toBe(true);

    const before = computeDisplayStats(item, base, mods).armour?.value ?? 0;
    const afterItem = applyQualityCurrency(item, scrap, base);
    expect(afterItem.quality).toBe(5);
    const after = computeDisplayStats(afterItem, base, mods).armour?.value ?? 0;
    expect(after).toBeGreaterThan(before);
  });

  it('sockets Glacial Rune into Body Armour and updates Cold Resistance live', () => {
    const glacial = phase2.augments.find((a) => a.name.en === 'Glacial Rune')!;
    const augMap = new Map<string, AugmentMeta>([[glacial.id, glacial]]);
    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });

    const { item: socketed, targetIndex } = socketAugment(item, glacial, base, 0);
    expect(targetIndex).toBe(0);
    expect(socketed.socketedAugments[0]).toBe(glacial.id);

    const statsWith = computeDisplayStats(socketed, base, mods, augMap);
    expect(statsWith.resistances.cold).toBeGreaterThan(0);

    const removed = unsocketAugment(socketed, 0);
    expect(removed.socketedAugments[0]).toBeNull();
    const statsWithout = computeDisplayStats(removed, base, mods, augMap);
    expect(statsWithout.resistances.cold).toBe(0);
  });

  it('allows Artificer\'s Orb only below max sockets', () => {
    const art = phase2.qualityCurrencies.find((q) => q.key === 'artificers_orb')!;
    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    item.sockets = 1;
    item.socketedAugments = [null];
    expect(canApplyQualityCurrency(item, art, base).ok).toBe(true);
    const next = applyQualityCurrency(item, art, base);
    expect(next.sockets).toBe(2);
    expect(canApplyQualityCurrency(next, art, base).ok).toBe(false);
  });
});
