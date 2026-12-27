import { describe, expect, it } from 'vitest';
import fixture from '../__fixtures__/body-armour-fixture.json';
import fullModsRaw from '../../../public/data/1.0.1.2.2/mods/body-armour.json';
import phase2Raw from '../../../public/data/1.0.1.2.2/phase2.json';
import type { BaseItem, ModDef, Phase2Data } from '../data/types';
import { createItemFromBase } from './currency';
import { applyEssence, canApplyEssence, resolveEssenceMod } from './essences';
import { previewTool } from '../preview/risk';

const base = fixture.base as BaseItem;
const mods = fullModsRaw.mods as Record<string, ModDef>;
const phase2 = phase2Raw as unknown as Phase2Data;

describe('Essences engine & ghost preview', () => {
  it('upgrades Magic item to Rare with guaranteed Essence modifier and ghost preview', () => {
    const ess = phase2.essences.find((e) => e.tier === 'greater' && e.familyKey === 'life')!;
    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    item.rarity = 'magic';

    const resolved = resolveEssenceMod(ess, base, mods, phase2);
    expect(resolved).not.toBeNull();

    const prev = previewTool(item, { kind: 'essence', key: ess.key }, { base, mods, phase2 });
    expect(prev.legal).toBe(true);
    expect(prev.ghostMod?.mod.id).toBe(resolved!.mod.id);
    expect(prev.ghostMod?.source).toBe('essence');

    const res = applyEssence(item, ess, { base, mods, phase2 }, 123);
    expect(res.item.rarity).toBe('rare');
    expect(res.addedUids.length).toBe(1);
    expect(res.historyPayload?.kind).toBe('essence');
  });

  it('respects Sinistral Crystallisation on Perfect Essence reroll and protects fractured mods', () => {
    const perfEss = phase2.essences.find((e) => e.tier === 'perfect' && e.familyKey === 'fireresist')!;
    const pMod = Object.values(mods).find((m) => m.side === 'prefix')!;
    const sMod = Object.values(mods).find((m) => m.side === 'suffix')!;
    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    item.rarity = 'rare';
    item.prefixes = [{ uid: 'p1', modId: pMod.id, values: [10], fractured: false, favorite: true }];
    item.suffixes = [{ uid: 's1', modId: sMod.id, values: [10], fractured: false, favorite: false }];

    const check = canApplyEssence(item, perfEss, {
      base,
      mods,
      phase2,
      activeOmens: ['sinistral_crystallisation'],
    });
    expect(check.ok).toBe(true);

    const prev = previewTool(item, { kind: 'essence', key: perfEss.key }, {
      base,
      mods,
      phase2,
      activeOmens: ['sinistral_crystallisation'],
    });
    expect(prev.lines['p1']).toEqual({ kind: 'remove', p: 1, guaranteed: true });
    expect(prev.lines['s1']).toEqual({ kind: 'protected', byOmen: true });
    expect(prev.favorites.length).toBe(1);

    const res = applyEssence(item, perfEss, {
      base,
      mods,
      phase2,
      activeOmens: ['sinistral_crystallisation'],
    }, 99);
    expect(res.item.prefixes.some((r) => r.uid === 'p1')).toBe(false);
    expect(res.item.suffixes.some((r) => r.uid === 's1')).toBe(true);
    expect(res.consumedOmens).toContain('sinistral_crystallisation');
  });
});
