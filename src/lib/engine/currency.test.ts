import { describe, expect, it } from 'vitest';
import fixture from '../__fixtures__/body-armour-fixture.json';
import type { BaseItem, ModDef } from '../data/types';
import { applyCurrency, canApply, createItemFromBase, type CraftContext } from './currency';
import { SOCKETS_BY_CLASS } from './currency-rules';

const base = fixture.base as BaseItem;
const mods = fixture.mods as Record<string, ModDef>;
const corruptedMods = fixture.corruptedMods as Record<string, ModDef>;
const ctx: CraftContext = { base, mods, corruptedMods, weightMode: 'estimated' };

describe('currency rules engine', () => {
  it('enforces Issue #4 sockets by class', () => {
    expect(SOCKETS_BY_CLASS['ring']).toBe(0);
    expect(SOCKETS_BY_CLASS['amulet']).toBe(0);
    expect(SOCKETS_BY_CLASS['belt']).toBe(0);
    expect(SOCKETS_BY_CLASS['quiver']).toBe(0);
    expect(SOCKETS_BY_CLASS['jewel']).toBe(0);
    expect(SOCKETS_BY_CLASS['body-armour']).toBe(2);
    expect(SOCKETS_BY_CLASS['two-hand-sword']).toBe(2);
    expect(SOCKETS_BY_CLASS['bow']).toBe(2);
    expect(SOCKETS_BY_CLASS['helmet']).toBe(1);
    expect(SOCKETS_BY_CLASS['focus']).toBe(1);
    expect(SOCKETS_BY_CLASS['one-hand-sword']).toBe(1);
  });

  it('performs Normal -> Magic -> Rare rarity progression cleanly', () => {
    let item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    let rng = 12345;

    // Exalted illegal on Normal
    expect(canApply(item, 'exalted', ctx).ok).toBe(false);

    // Transmutation -> Magic (1 mod)
    ({ item, rngState: rng } = applyCurrency(item, 'transmutation', ctx, rng));
    expect(item.rarity).toBe('magic');
    expect(item.prefixes.length + item.suffixes.length).toBe(1);

    // Augmentation -> Magic (2 mods)
    ({ item, rngState: rng } = applyCurrency(item, 'augmentation', ctx, rng));
    expect(item.rarity).toBe('magic');
    expect(item.prefixes.length + item.suffixes.length).toBe(2);
    expect(canApply(item, 'augmentation', ctx).ok).toBe(false);

    // Regal -> Rare (3 mods)
    ({ item, rngState: rng } = applyCurrency(item, 'regal', ctx, rng));
    expect(item.rarity).toBe('rare');
    expect(item.prefixes.length + item.suffixes.length).toBe(3);

    // Exalted -> Rare (4 mods)
    ({ item, rngState: rng } = applyCurrency(item, 'exalted', ctx, rng));
    expect(item.prefixes.length + item.suffixes.length).toBe(4);
  });

  it('allows Alchemy on both Normal and Magic (replaces magic mods with 4 rare mods)', () => {
    let item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    let rng = 42;
    ({ item, rngState: rng } = applyCurrency(item, 'transmutation', ctx, rng));
    expect(item.rarity).toBe('magic');
    expect(canApply(item, 'alchemy', ctx).ok).toBe(true);
    ({ item, rngState: rng } = applyCurrency(item, 'alchemy', ctx, rng));
    expect(item.rarity).toBe('rare');
    expect(item.prefixes.length + item.suffixes.length).toBe(4);
  });

  it('protects fractured mods against Chaos & Annulment and enforces max 1 fractured', () => {
    let item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    let rng = 999;
    ({ item, rngState: rng } = applyCurrency(item, 'alchemy', ctx, rng));
    expect(canApply(item, 'fracturing', ctx).ok).toBe(true);

    ({ item, rngState: rng } = applyCurrency(item, 'fracturing', ctx, rng));
    const fractured = [...item.prefixes, ...item.suffixes].find((r) => r.fractured);
    expect(fractured).toBeDefined();

    // Second Fracturing must be illegal (Issue #6)
    expect(canApply(item, 'fracturing', ctx)).toEqual({
      ok: false,
      reason: 'reason.fractureAlreadyHas',
    });

    // Apply 20 Chaos & Annul attempts: fractured mod MUST survive every time
    for (let i = 0; i < 20; i++) {
      const res = applyCurrency(item, 'chaos', ctx, rng);
      item = res.item;
      rng = res.rngState;
      expect([...item.prefixes, ...item.suffixes].some((r) => r.uid === fractured!.uid && r.fractured)).toBe(true);
    }
  });

  it('blocks Divine Orb when ONLY implicit has a range (explicit-only rule)', () => {
    const impMod: ModDef = {
      id: 'ImpLife',
      side: 'implicit',
      family: 'ImpLife',
      groups: ['ImpLife'],
      reqLevel: 1,
      stats: [{ id: 'base_maximum_life', min: 10, max: 30 }],
      weights: [],
      genWeights: [],
      addsTags: [],
      modTags: [],
      name: { en: '', es: '' },
      text: { en: '', es: '' },
    };
    const item = createItemFromBase(
      { ...base, implicits: ['ImpLife'] },
      82,
      fixture.patch,
      { prefix: 3, suffix: 3 },
      { ImpLife: impMod },
    );
    expect(item.implicits.length).toBe(1);
    expect(canApply(item, 'divine', { ...ctx, implicitMods: { ImpLife: impMod } })).toEqual({
      ok: false,
      reason: 'reason.noRerollableMod',
    });
  });

  it('enforces Vaal corruption as terminal and Mirror as read-only copy', () => {
    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    const mirrorRes = applyCurrency(item, 'mirror', ctx, 7);
    expect(mirrorRes.mirrorCopy?.mirrored).toBe(true);
    expect(canApply(mirrorRes.mirrorCopy!, 'alchemy', ctx)).toEqual({
      ok: false,
      reason: 'reason.mirrored',
    });

    const vaalRes = applyCurrency(item, 'vaal', ctx, 11);
    expect(vaalRes.item.corrupted).toBe(true);
    expect(canApply(vaalRes.item, 'alchemy', ctx)).toEqual({
      ok: false,
      reason: 'reason.corrupted',
    });
  });

  it('enforces Greater/Perfect minModLevel thresholds', () => {
    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    const res = applyCurrency(item, 'transmutation_perfect', ctx, 55);
    const added = [...res.item.prefixes, ...res.item.suffixes][0];
    expect(added).toBeDefined();
    expect(mods[added.modId].reqLevel).toBeGreaterThanOrEqual(70);
    expect(res.addedUids).toEqual([added.uid]);
  });

  it('reports exact newly added mod UIDs for Alchemy (4), Chaos (1), and non-adding orbs (0)', () => {
    let item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    const alch = applyCurrency(item, 'alchemy', ctx, 101);
    expect(alch.addedUids.length).toBe(4);
    const allAlchUids = [...alch.item.prefixes, ...alch.item.suffixes].map((r) => r.uid);
    expect(alch.addedUids.every((u) => allAlchUids.includes(u))).toBe(true);

    const chaos = applyCurrency(alch.item, 'chaos', ctx, alch.rngState);
    expect(chaos.addedUids.length).toBe(1);
    expect(allAlchUids.includes(chaos.addedUids[0])).toBe(false);

    const annul = applyCurrency(chaos.item, 'annulment', ctx, chaos.rngState);
    expect(annul.addedUids).toEqual([]);

    const div = applyCurrency(chaos.item, 'divine', ctx, chaos.rngState);
    expect(div.addedUids).toEqual([]);
  });

  it('detects exact changed explicit mods on Divine Orb and skips fractured mods', () => {
    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    const alch = applyCurrency(item, 'alchemy', ctx, 202);
    // Lock the first prefix as fractured
    alch.item.prefixes[0].fractured = true;
    const fracturedUid = alch.item.prefixes[0].uid;

    const div = applyCurrency(alch.item, 'divine', ctx, 98765);
    expect(div.changedUids.includes(fracturedUid)).toBe(false);
    expect(div.historyPayload?.rerolled.length).toBe(div.changedUids.length);
    for (const r of div.historyPayload?.rerolled ?? []) {
      expect(r.beforeValues).not.toEqual(r.afterValues);
    }
  });
});
