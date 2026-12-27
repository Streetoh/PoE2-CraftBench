import { describe, expect, it } from 'vitest';
import bodyArmourRaw from '../../../public/data/1.0.1.2.2/mods/body-armour.json';
import twoHandSwordRaw from '../../../public/data/1.0.1.2.2/mods/two-hand-sword.json';
import glovesRaw from '../../../public/data/1.0.1.2.2/mods/gloves.json';
import wandRaw from '../../../public/data/1.0.1.2.2/mods/wand.json';
import bodyBasesRaw from '../../../public/data/1.0.1.2.2/bases/body-armour.json';
import swordBasesRaw from '../../../public/data/1.0.1.2.2/bases/two-hand-sword.json';
import glovesBasesRaw from '../../../public/data/1.0.1.2.2/bases/gloves.json';
import wandBasesRaw from '../../../public/data/1.0.1.2.2/bases/wand.json';
import jewelBasesRaw from '../../../public/data/1.0.1.2.2/bases/jewel.json';
import corruptedRaw from '../../../public/data/1.0.1.2.2/corrupted.json';
import type { BaseItem, CorruptedData, ModDef } from '../data/types';
import { applyCurrency, createItemFromBase, type CraftContext } from './currency';
import { computeCorruptedPool } from './pool';
import { previewCurrency } from '../preview/risk';

const bodyMods = (bodyArmourRaw as unknown as { mods: Record<string, ModDef> }).mods;
const bodyImplicits = (bodyBasesRaw as unknown as { implicitMods?: Record<string, ModDef> }).implicitMods ?? {};
const swordMods = (twoHandSwordRaw as unknown as { mods: Record<string, ModDef> }).mods;
const swordImplicits = (swordBasesRaw as unknown as { implicitMods?: Record<string, ModDef> }).implicitMods ?? {};
const glovesMods = (glovesRaw as unknown as { mods: Record<string, ModDef> }).mods;
const glovesImplicits = (glovesBasesRaw as unknown as { implicitMods?: Record<string, ModDef> }).implicitMods ?? {};
const wandMods = (wandRaw as unknown as { mods: Record<string, ModDef> }).mods;
const wandImplicits = (wandBasesRaw as unknown as { implicitMods?: Record<string, ModDef> }).implicitMods ?? {};
const corruptedData = corruptedRaw as unknown as CorruptedData;

const dastardBase = (bodyBasesRaw.bases as BaseItem[]).find((b) => b.name.en === 'Dastard Armour')!;
const longswordBase = (swordBasesRaw.bases as BaseItem[]).find((b) => b.name.en === 'Arming Longsword')!;
const bracersBase = (glovesBasesRaw.bases as BaseItem[]).find((b) => b.name.en === 'Hardened Bracers')!;
const wandBase = (wandBasesRaw.bases as BaseItem[])[0]!;
const jewelBase = (jewelBasesRaw.bases as BaseItem[])[0]!;

const CAPS_6 = { prefix: 3, suffix: 3 };
const CAPS_4 = { prefix: 2, suffix: 2 };

describe('Vaal Orb corrupted enchantments & 4 PoE 2 outcomes', () => {
  it('filters real Vaal corrupted enchantments by base tags, domain, and ilvl (excluding Jewel mods from equipment)', () => {
    const armourItem = createItemFromBase(dastardBase, 67, '1.0.1.2.2', CAPS_6, bodyImplicits);
    const armourPool = computeCorruptedPool(armourItem, dastardBase, corruptedData.mods, 'estimated');
    expect(armourPool.candidates.length).toBeGreaterThan(0);
    expect(armourPool.candidates.every((c) => !c.mod.id.startsWith('CorruptionJewel'))).toBe(true);
    const armourProbSum = armourPool.candidates.reduce((s, c) => s + c.probability, 0);
    expect(armourProbSum).toBeCloseTo(1, 5);

    const swordItem = createItemFromBase(longswordBase, 65, '1.0.1.2.2', CAPS_6, swordImplicits);
    const swordPool = computeCorruptedPool(swordItem, longswordBase, corruptedData.mods, 'estimated');
    expect(swordPool.candidates.length).toBeGreaterThan(0);
    expect(swordPool.candidates.every((c) => !c.mod.id.startsWith('CorruptionJewel'))).toBe(true);

    const glovesItem = createItemFromBase(bracersBase, 58, '1.0.1.2.2', CAPS_6, glovesImplicits);
    const glovesPool = computeCorruptedPool(glovesItem, bracersBase, corruptedData.mods, 'estimated');
    expect(glovesPool.candidates.length).toBeGreaterThan(0);
    expect(glovesPool.candidates.every((c) => !c.mod.id.startsWith('CorruptionJewel'))).toBe(true);

    // Jewel must ONLY get CorruptionJewel* enchantments
    const jewelItem = createItemFromBase(jewelBase, 60, '1.0.1.2.2', CAPS_4);
    const jewelPool = computeCorruptedPool(jewelItem, jewelBase, corruptedData.mods, 'estimated');
    expect(jewelPool.candidates.length).toBeGreaterThan(0);
    expect(jewelPool.candidates.every((c) => c.mod.id.startsWith('CorruptionJewel'))).toBe(true);

    // Low ilvl filters higher-level corrupted enchantments cleanly if any have reqLevel > 1
    const lowIlvlArmour = createItemFromBase(dastardBase, 1, '1.0.1.2.2', CAPS_6, bodyImplicits);
    const lowPool = computeCorruptedPool(lowIlvlArmour, dastardBase, corruptedData.mods, 'estimated');
    expect(lowPool.candidates.every((c) => c.mod.reqLevel <= 1)).toBe(true);
    expect(lowPool.all.length).toBe(armourPool.all.length);
  });

  it('triggers +1 extra rune socket exceeding maxSockets on Body Armour (2->3), 2H Sword (2->3), and Gloves (1->2)', () => {
    const cases: Array<{
      base: BaseItem;
      mods: Record<string, ModDef>;
      implicits: Record<string, ModDef>;
      expectedMax: number;
      expectedExceeded: number;
    }> = [
      { base: dastardBase, mods: bodyMods, implicits: bodyImplicits, expectedMax: 2, expectedExceeded: 3 },
      { base: longswordBase, mods: swordMods, implicits: swordImplicits, expectedMax: 2, expectedExceeded: 3 },
      { base: bracersBase, mods: glovesMods, implicits: glovesImplicits, expectedMax: 1, expectedExceeded: 2 },
    ];

    for (const tc of cases) {
      const item = createItemFromBase(tc.base, 70, '1.0.1.2.2', CAPS_6, tc.implicits);
      item.sockets = tc.expectedMax;
      item.rarity = 'rare';
      const ctx: CraftContext = {
        base: tc.base,
        mods: tc.mods,
        implicitMods: tc.implicits,
        corruptedMods: corruptedData.mods,
      };

      let hitExceedSocket = false;
      for (let seed = 1; seed <= 80; seed++) {
        const res = applyCurrency(item, 'vaal', ctx, seed * 7919);
        if (res.historyPayload?.corruptedOutcome === 'exceed-socket') {
          expect(res.item.corrupted).toBe(true);
          expect(res.item.sockets).toBe(tc.expectedExceeded);
          expect(res.item.sockets).toBeGreaterThan(tc.base.maxSockets);
          hitExceedSocket = true;
          break;
        }
      }
      expect(hitExceedSocket).toBe(true);
    }
  });

  it('keeps natural base implicit intact when Vaal Orb adds a Corrupted Enchantment', () => {
    const item = createItemFromBase(dastardBase, 67, '1.0.1.2.2', CAPS_6, bodyImplicits);
    expect(item.implicits.length).toBeGreaterThan(0);
    const originalImplicitModIds = item.implicits.map((m) => m.modId);

    const ctx: CraftContext = {
      base: dastardBase,
      mods: bodyMods,
      implicitMods: bodyImplicits,
      corruptedMods: corruptedData.mods,
    };

    let hitImplicit = false;
    for (let seed = 1; seed <= 80; seed++) {
      const res = applyCurrency(item, 'vaal', ctx, seed * 3571);
      if (res.historyPayload?.corruptedOutcome === 'implicit') {
        expect(res.item.corruptedImplicits.length).toBe(1);
        expect(res.item.implicits.map((m) => m.modId)).toEqual(originalImplicitModIds);
        hitImplicit = true;
        break;
      }
    }
    expect(hitImplicit).toBe(true);
  });

  it('modifies quality up to +23% on Wands when Vaal exceeds item limit', () => {
    const wandItem = createItemFromBase(wandBase, 70, '1.0.1.2.2', CAPS_6, wandImplicits);
    wandItem.quality = 20;
    const ctx: CraftContext = {
      base: wandBase,
      mods: wandMods,
      implicitMods: wandImplicits,
      corruptedMods: corruptedData.mods,
    };

    let hitExceedQuality = false;
    let sawAbove20 = false;
    for (let seed = 1; seed <= 300; seed++) {
      const res = applyCurrency(wandItem, 'vaal', ctx, seed * 104729);
      if (res.historyPayload?.corruptedOutcome === 'exceed-quality') {
        hitExceedQuality = true;
        expect(res.item.quality).toBeGreaterThanOrEqual(1);
        expect(res.item.quality).toBeLessThanOrEqual(23);
        if (res.item.quality > 20) sawAbove20 = true;
      }
    }
    expect(hitExceedQuality).toBe(true);
    expect(sawAbove20).toBe(true);
  });

  it('previews 4 Vaal outcomes, corruptedPool, and non-empty reroll pool even on a 6/6 full item', () => {
    const item = createItemFromBase(dastardBase, 67, '1.0.1.2.2', CAPS_6, bodyImplicits);
    item.rarity = 'rare';
    const pickSide = (side: 'prefix' | 'suffix', count: number): ModDef[] => {
      const seen = new Set<string>();
      const out: ModDef[] = [];
      for (const m of Object.values(bodyMods)) {
        if (m.side !== side || seen.has(m.groups[0])) continue;
        seen.add(m.groups[0]);
        out.push(m);
        if (out.length >= count) break;
      }
      return out;
    };
    const ps = pickSide('prefix', 3);
    const ss = pickSide('suffix', 3);
    item.prefixes = ps.map((m, i) => ({
      uid: `p${i}`,
      modId: m.id,
      values: m.stats.map((s) => s.min),
      fractured: i === 0,
      favorite: false,
    }));
    item.suffixes = ss.map((m, i) => ({
      uid: `s${i}`,
      modId: m.id,
      values: m.stats.map((s) => s.min),
      fractured: false,
      favorite: false,
    }));

    const ctx: CraftContext = {
      base: dastardBase,
      mods: bodyMods,
      implicitMods: bodyImplicits,
      corruptedMods: corruptedData.mods,
    };

    const prev = previewCurrency(item, 'vaal', ctx);
    expect(prev.legal).toBe(true);
    expect(prev.terminal?.outcomes.length).toBe(4);
    expect(prev.terminal?.exceedMode).toBe('socket');
    expect(prev.corruptedPool?.candidates.length).toBeGreaterThan(0);
    expect(prev.vaalFullAffixNote).toBe(true);
    expect(prev.pool?.candidates.length).toBeGreaterThan(0);
    expect(prev.lines['p0']).toEqual({ kind: 'protected' });
    expect(prev.lines['p1']).toEqual({ kind: 'vaal-risk' });
    expect(prev.lines['s0']).toEqual({ kind: 'vaal-risk' });

    // Omen of Corruption removes "nothing" -> 3 outcomes
    const prevOmen = previewCurrency(item, 'vaal', { ...ctx, activeOmens: ['corruption'] });
    expect(prevOmen.terminal?.outcomes.length).toBe(3);
    expect(prevOmen.terminal?.outcomes.some((o) => o.id === 'nothing')).toBe(false);
  });
});
