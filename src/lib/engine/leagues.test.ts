import { describe, expect, it } from 'vitest';
import fixture from '../__fixtures__/body-armour-fixture.json';
import baBasesRaw from '../../../public/data/1.0.1.2.2/bases/body-armour.json';
import fullModsRaw from '../../../public/data/1.0.1.2.2/mods/body-armour.json';
import thsBasesRaw from '../../../public/data/1.0.1.2.2/bases/two-hand-sword.json';
import thsModsRaw from '../../../public/data/1.0.1.2.2/mods/two-hand-sword.json';
import ringBasesRaw from '../../../public/data/1.0.1.2.2/bases/ring.json';
import ringModsRaw from '../../../public/data/1.0.1.2.2/mods/ring.json';
import glovesBasesRaw from '../../../public/data/1.0.1.2.2/bases/gloves.json';
import glovesModsRaw from '../../../public/data/1.0.1.2.2/mods/gloves.json';
import phase2Raw from '../../../public/data/1.0.1.2.2/phase2.json';
import type { BaseItem, ModDef, Phase2Data } from '../data/types';
import { createItemFromBase } from './currency';
import {
  applyBone,
  applyConquerorItem,
  canApplyBone,
  canApplyConquerorItem,
  chooseDesecrationOption,
  computeWellOfSoulsPool,
  rerollPendingDesecration,
} from './leagues';

const base = fixture.base as BaseItem;
const mods = fullModsRaw.mods as Record<string, ModDef>;
const phase2 = phase2Raw as unknown as Phase2Data;

describe('Rise of the Abyssal (0.3.0) & Conquerors of Wraeclast (1.0)', () => {
  it('Preserved Rib creates 3 Desecrated choices, supports Abyssal Echoes reroll, and reveals mod', () => {
    const rib = phase2.leagueItems.find((x) => x.key === 'preserved_rib')!;
    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    item.rarity = 'rare';

    const boneRes = applyBone(item, rib, { base, mods, phase2, activeOmens: ['abyssal_echoes'] }, 101);
    expect(boneRes.item.pendingDesecration).toBeTruthy();
    expect(boneRes.item.pendingDesecration!.options.length).toBeGreaterThanOrEqual(1);
    expect(boneRes.item.pendingDesecration!.canRerollEchoes).toBe(true);
    expect(boneRes.consumedOmens).toContain('abyssal_echoes');

    const rerolled = rerollPendingDesecration(boneRes.item, { base, mods, phase2 }, 505);
    expect(rerolled.item.pendingDesecration!.echoesUsed).toBe(true);

    const chosen = chooseDesecrationOption(rerolled.item, 0, { base, mods, phase2 });
    expect(chosen.item.pendingDesecration).toBeNull();
    expect(chosen.addedUids.length).toBe(1);
    const added = [...chosen.item.prefixes, ...chosen.item.suffixes][0];
    expect(added.desecrated).toBe(true);
    expect(chosen.historyPayload?.kind).toBe('desecrate-reveal');
  });

  it('Scarlet Hide (Forgemark) replaces chosen modifier and records history', () => {
    const hide = phase2.leagueItems.find((x) => x.key === 'scarlet_hide')!;
    const pMod = Object.values(mods).find((m) => m.side === 'prefix')!;
    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    item.rarity = 'rare';
    item.prefixes = [{ uid: 'p1', modId: pMod.id, values: [10], fractured: false, favorite: false }];

    const check = canApplyConquerorItem(item, hide, { base, mods, phase2 });
    expect(check.ok).toBe(true);

    const res = applyConquerorItem(item, hide, 'p1', { base, mods, phase2 }, 333);
    expect(res.addedUids.length).toBe(1);
    expect(res.historyPayload?.kind).toBe('forgemark');
    expect(res.historyPayload?.removed.length).toBe(1);
  });

  it('Bloodvial of Eldra replaces a non-fractured suffix with a Conqueror suffix', () => {
    const vial = phase2.leagueItems.find((x) => x.key === 'bloodvial_eldra')!;
    const sMod = Object.values(mods).find((m) => m.side === 'suffix')!;
    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    item.rarity = 'rare';
    item.suffixes = [{ uid: 's1', modId: sMod.id, values: [10], fractured: false, favorite: false }];

    const check = canApplyConquerorItem(item, vial, { base, mods, phase2 });
    expect(check.ok).toBe(true);

    const res = applyConquerorItem(item, vial, 's1', { base, mods, phase2 }, 444);
    expect(res.addedUids.length).toBe(1);
    expect(res.item.suffixes[0].conqueror).toBe(true);
    expect(res.historyPayload?.kind).toBe('bloodvial');
  });

  it('Preserved Rib with Dextral Necromancy removes 1 non-fractured suffix when suffixes are 3/3 full and never overflows past 3', () => {
    const rib = phase2.leagueItems.find((x) => x.key === 'preserved_rib')!;
    const sMods = Object.values(mods).filter((m) => m.side === 'suffix');
    const seen = new Set<string>();
    const threeSuffixes = [];
    for (const m of sMods) {
      if (seen.has(m.groups[0])) continue;
      seen.add(m.groups[0]);
      threeSuffixes.push(m);
      if (threeSuffixes.length === 3) break;
    }
    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    item.rarity = 'rare';
    item.suffixes = threeSuffixes.map((m, i) => ({
      uid: `s${i}`,
      modId: m.id,
      values: [m.stats[0].min],
      fractured: false,
      favorite: false,
    }));

    const boneRes = applyBone(
      item,
      rib,
      { base, mods, phase2, activeOmens: ['dextral_necromancy'] },
      777,
    );
    expect(boneRes.item.pendingDesecration).toBeTruthy();
    expect(boneRes.item.suffixes.length).toBe(2);
    expect(boneRes.item.pendingDesecration!.removedRecord?.side).toBe('suffix');

    const revealed = chooseDesecrationOption(boneRes.item, 0, { base, mods, phase2 });
    expect(revealed.item.suffixes.length).toBe(3);
    expect(revealed.item.suffixes.some((s) => s.desecrated)).toBe(true);
    expect(revealed.historyPayload?.removed.length).toBe(1);
    expect(revealed.historyPayload?.added.length).toBe(1);
  });

  it('computes exhaustive Well of Souls pools across hybrid armour, 2H sword, ring, and gloves respecting base tags, ilvl, groups, and Lich omens', () => {
    const rib = phase2.leagueItems.find((x) => x.key === 'preserved_rib')!;
    const jawbone = phase2.leagueItems.find((x) => x.key === 'preserved_jawbone')!;
    const collarbone = phase2.leagueItems.find((x) => x.key === 'preserved_collarbone')!;

    // 1. Hybrid Body Armour (Dastard Armour: str_dex_armour) vs Pure Str (Glorious Plate: str_armour)
    const dastard = (baBasesRaw.bases as BaseItem[]).find((b) => b.name.en === 'Dastard Armour')!;
    const glorious = (baBasesRaw.bases as BaseItem[]).find((b) => b.name.en === 'Glorious Plate')!;
    const dastardItem = createItemFromBase(dastard, 67, fixture.patch, { prefix: 3, suffix: 3 });
    dastardItem.rarity = 'rare';
    const gloriousItem = createItemFromBase(glorious, 67, fixture.patch, { prefix: 3, suffix: 3 });
    gloriousItem.rarity = 'rare';

    const dastardPool = computeWellOfSoulsPool(dastardItem, rib, { base: dastard, mods, phase2 });
    const gloriousPool = computeWellOfSoulsPool(gloriousItem, rib, { base: glorious, mods, phase2 });

    // Dastard Armour has BOTH eligible Prefixes (from standard class pool) AND Suffixes (Abyssal + standard)
    expect(dastardPool.prefixEligibleCount).toBeGreaterThan(10);
    expect(dastardPool.suffixEligibleCount).toBeGreaterThan(20);
    expect(dastardPool.eligible.filter((e) => e.source === 'abyssal').length).toBe(12);
    // Glorious Plate excludes str_armour:0 Abyssal mods (10 Abyssal vs 12 on Dastard Armour)
    expect(gloriousPool.eligible.filter((e) => e.source === 'abyssal').length).toBe(10);
    // Probabilities sum cleanly to 1.0
    const probSum = dastardPool.eligible.reduce((acc, e) => acc + e.probability, 0);
    expect(probSum).toBeCloseTo(1, 5);

    // ilvl blocking check: at ilvl 50, lvl-65 Abyssal mods are blocked with reason 'ilvl'
    const lowIlvlDastard = { ...dastardItem, ilvl: 50 };
    const lowPool = computeWellOfSoulsPool(lowIlvlDastard, rib, { base: dastard, mods, phase2 });
    expect(lowPool.eligible.filter((e) => e.source === 'abyssal').length).toBe(0);
    expect(lowPool.blocked.some((e) => e.source === 'abyssal' && e.blockReason === 'ilvl')).toBe(true);
    // Still has standard mods >= minModLevel 35 & <= ilvl 50!
    expect(lowPool.eligibleCount).toBeGreaterThan(20);

    // Lich Omen (Sovereign = Ulaman) restricts strictly to Ulaman Abyssal mods without leaking non-body-armour mods
    const lichPool = computeWellOfSoulsPool(dastardItem, rib, { base: dastard, mods, phase2 }, ['sovereign']);
    expect(lichPool.eligible.length).toBeGreaterThan(0);
    expect(lichPool.eligible.every((e) => e.source === 'abyssal')).toBe(true);
    expect(lichPool.eligible.every((e) => e.mod.weights.some((w) => w.tag === 'ulaman_mod'))).toBe(true);

    // Family/group blocking check
    const coldRes = Object.values(mods).find((m) => m.family === 'ColdResistance')!;
    const withCold = {
      ...dastardItem,
      suffixes: [{ uid: 's1', modId: coldRes.id, values: [30], fractured: false, favorite: false }],
    };
    const blockedColdPool = computeWellOfSoulsPool(withCold, rib, { base: dastard, mods, phase2 });
    expect(
      blockedColdPool.blocked.some(
        (e) => e.mod.family === 'ColdResistance' && e.blockReason === 'group',
      ),
    ).toBe(true);

    // 2. Two-Hand Sword (Arming Longsword)
    const arming = (thsBasesRaw.bases as BaseItem[]).find((b) => b.name.en === 'Arming Longsword')!;
    const thsMods = thsModsRaw.mods as Record<string, ModDef>;
    const swordItem = createItemFromBase(arming, 70, fixture.patch, { prefix: 3, suffix: 3 });
    swordItem.rarity = 'rare';
    const swordPool = computeWellOfSoulsPool(swordItem, jawbone, { base: arming, mods: thsMods, phase2 });
    expect(swordPool.eligible.filter((e) => e.source === 'abyssal').length).toBe(18);
    expect(swordPool.prefixEligibleCount).toBeGreaterThan(20);
    expect(swordPool.suffixEligibleCount).toBeGreaterThan(20);

    // 3. Ring (Prismatic Ring)
    const ring = (ringBasesRaw.bases as BaseItem[])[0];
    const ringMods = ringModsRaw.mods as Record<string, ModDef>;
    const ringItem = createItemFromBase(ring, 70, fixture.patch, { prefix: 3, suffix: 3 });
    ringItem.rarity = 'rare';
    const ringPool = computeWellOfSoulsPool(ringItem, collarbone, { base: ring, mods: ringMods, phase2 });
    expect(ringPool.eligible.filter((e) => e.source === 'abyssal').length).toBe(22);

    // 4. Gloves (Hardened Bracers)
    const bracers = (glovesBasesRaw.bases as BaseItem[]).find((b) => b.name.en === 'Hardened Bracers')!;
    const gloveMods = glovesModsRaw.mods as Record<string, ModDef>;
    const glovesItem = createItemFromBase(bracers, 70, fixture.patch, { prefix: 3, suffix: 3 });
    glovesItem.rarity = 'rare';
    const glovesPool = computeWellOfSoulsPool(glovesItem, rib, { base: bracers, mods: gloveMods, phase2 });
    expect(glovesPool.eligible.filter((e) => e.source === 'abyssal').length).toBe(10);
    expect(glovesPool.prefixEligibleCount).toBeGreaterThan(10);
  });

  it('replaces an existing non-fractured Desecrated modifier cleanly on selection and flags willOverwriteDesecrated in canApplyBone', () => {
    const rib = phase2.leagueItems.find((x) => x.key === 'preserved_rib')!;
    const pMod = Object.values(mods).find((m) => m.side === 'prefix')!;
    const item = createItemFromBase(base, 82, fixture.patch, { prefix: 3, suffix: 3 });
    item.rarity = 'rare';
    item.prefixes = [
      { uid: 'old-des', modId: pMod.id, values: [pMod.stats[0].min], fractured: false, favorite: false, desecrated: true },
    ];

    const check = canApplyBone(item, rib, { base, mods, phase2 });
    expect(check.ok).toBe(true);
    if (check.ok) {
      expect(check.willOverwriteDesecrated?.uid).toBe('old-des');
    }

    const boneRes = applyBone(item, rib, { base, mods, phase2 }, 909);
    // Existing desecrated mod remains visible until user confirms an option in Well of Souls
    expect(boneRes.item.prefixes.some((r) => r.uid === 'old-des')).toBe(true);

    const chosen = chooseDesecrationOption(boneRes.item, 0, { base, mods, phase2 });
    expect(chosen.item.prefixes.some((r) => r.uid === 'old-des')).toBe(false);
    expect(chosen.historyPayload?.removed.length).toBe(1);
    expect(chosen.historyPayload?.removed[0].modId).toBe(pMod.id);
    expect([...chosen.item.prefixes, ...chosen.item.suffixes].filter((r) => r.desecrated).length).toBe(1);
  });
});
