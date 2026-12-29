import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { BaseItem, ClassData, Item, Manifest, ModDef, Phase2Data } from '../data/types';
import { cloneItem, createItemFromBase, type CraftContext } from '../engine/currency';
import { computeWellOfSoulsPool } from '../engine/leagues';
import { computeModPool } from '../engine/pool';
import { buildTierLookup } from '../engine/tiers';
import { resolveInspectorPool } from './inspector-pool';

const DATA_DIR = path.resolve(process.cwd(), 'public/data/1.0.1.2.2');

function loadJson<T>(rel: string): T {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, rel), 'utf8')) as T;
}

const manifest = loadJson<Manifest>('manifest.json');
const phase2 = loadJson<Phase2Data>('phase2.json');
const helmMeta = manifest.classes.find((c) => c.slug === 'helmet')!;
const helmBases = loadJson<{ bases: BaseItem[]; implicitMods: Record<string, ModDef> }>(
  'bases/helmet.json',
);
const helmMods = loadJson<{ mods: Record<string, ModDef> }>('mods/helmet.json');
const helmClass: ClassData = {
  classMeta: helmMeta,
  bases: helmBases.bases,
  implicitMods: helmBases.implicitMods,
  mods: helmMods.mods,
  statsEn: loadJson<ClassData['statsEn']>('i18n/stats.helmet.en.json'),
  statsEs: loadJson<ClassData['statsEs']>('i18n/stats.helmet.es.json'),
};

const warmongerGreathelm =
  helmClass.bases.find((b) => b.name.en === 'Warmonger Greathelm') ?? helmClass.bases[0];

const tierLookup = buildTierLookup(helmClass.mods);

function buildSixModGreathelmIlvl78(): {
  item: Item;
  lifeT2: ModDef;
  rarityT1: ModDef;
  manaLow: ModDef;
  fireT2: ModDef;
} {
  const prefixes = Object.values(helmClass.mods).filter((m) => m.side === 'prefix');
  const suffixes = Object.values(helmClass.mods).filter((m) => m.side === 'suffix');

  const lifeT2 = prefixes.find(
    (m) =>
      m.groups.includes('IncreasedLife') &&
      m.stats.length === 1 &&
      m.stats[0].id === 'base_maximum_life' &&
      tierLookup.get(m.id)?.tier === 2 &&
      m.reqLevel <= 78,
  )!;
  const rarityT1 = prefixes.find(
    (m) =>
      m.family.toLowerCase().includes('rarity') &&
      tierLookup.get(m.id)?.tier === 1 &&
      m.reqLevel <= 78,
  )!;
  const manaLow = prefixes.find(
    (m) =>
      m.groups.includes('IncreasedMana') &&
      m.stats.length === 1 &&
      m.reqLevel <= 30,
  )!;
  const fireT2 = suffixes.find(
    (m) =>
      m.groups.includes('FireResistance') &&
      tierLookup.get(m.id)?.tier === 2 &&
      m.reqLevel <= 78,
  )!;
  const lightRes = suffixes.find(
    (m) =>
      m.groups.includes('LightningResistance') &&
      tierLookup.get(m.id)?.tier === 2 &&
      m.reqLevel <= 78,
  )!;
  const strMod = suffixes.find(
    (m) =>
      m.groups.includes('Strength') &&
      tierLookup.get(m.id)?.tier === 3 &&
      m.reqLevel <= 78,
  )!;

  const toRoll = (uid: string, mod: ModDef) => ({
    uid,
    modId: mod.id,
    values: mod.stats.map((s) => s.min),
    fractured: false,
    favorite: false,
  });

  const item = createItemFromBase(warmongerGreathelm, 78, manifest.patch, { prefix: 3, suffix: 3 });
  item.rarity = 'rare';
  item.name = 'Onslaught Guardian';
  item.prefixes = [
    toRoll('p1', lifeT2),
    toRoll('p2', rarityT1),
    toRoll('p3', manaLow),
  ];
  item.suffixes = [
    toRoll('s1', fireT2),
    toRoll('s2', lightRes),
    toRoll('s3', strMod),
  ];

  return { item, lifeT2, rarityT1, manaLow, fireT2 };
}

function buildCtx(overrides?: Partial<CraftContext>): CraftContext {
  return {
    base: warmongerGreathelm,
    mods: helmClass.mods,
    implicitMods: helmClass.implicitMods,
    phase2,
    allMods: {
      ...helmClass.mods,
      ...phase2.desecratedMods,
      ...phase2.conquerorsMods,
      ...phase2.essenceSpecialMods,
    },
    activeOmens: [],
    weightMode: 'estimated',
    ...overrides,
  };
}

describe('resolveInspectorPool (single source of truth for dynamic ModPoolInspector)', () => {
  it('returns >0 Forgemark mods with reqLevel >= 35 for Incurable Hide on a 6-mod Greathelm and matches engine 1:1 on mod hover', () => {
    const { item, lifeT2, fireT2 } = buildSixModGreathelmIlvl78();
    const ctx = buildCtx();
    const tool = { kind: 'league' as const, key: 'incurable_hide' };

    // General view (no mod hovered yet): ignores Side full on both sides
    const general = resolveInspectorPool(item, tool, ctx, {
      statsEn: helmClass.statsEn,
      statsEs: helmClass.statsEs,
    });
    expect(general.mode).toBe('forgemark');
    expect(general.minModLevel).toBe(35);
    expect(general.standardPool).not.toBeNull();
    expect(general.standardPool!.candidates.length).toBeGreaterThan(0);
    expect(general.standardPool!.eligibleBySide.prefix).toBeGreaterThan(0);
    expect(general.standardPool!.eligibleBySide.suffix).toBeGreaterThan(0);
    expect(general.standardPool!.candidates.every((c) => c.mod.reqLevel >= 35)).toBe(true);
    expect(general.standardPool!.all.some((c) => c.excludedBy === 'sideFull')).toBe(false);

    // Hovering Prefix p1 (maximum Life): exact 1:1 parity with applyConquerorItem splicing out p1
    const hoverPrefix = resolveInspectorPool(item, tool, ctx, {
      hoveredModUid: 'p1',
      statsEn: helmClass.statsEn,
      statsEs: helmClass.statsEs,
    });
    expect(hoverPrefix.hoveredTarget?.slotLabel).toBe('P1');

    const itemWithoutP1 = cloneItem(item);
    itemWithoutP1.prefixes.splice(0, 1);
    const enginePrefixPool = computeModPool(itemWithoutP1, ctx.base, ctx.mods, {
      minModLevel: 35,
      weightMode: ctx.weightMode,
      capMode: 'rare',
    });

    expect(hoverPrefix.standardPool!.candidates.map((c) => c.mod.id)).toEqual(
      enginePrefixPool.candidates.map((c) => c.mod.id),
    );
    expect(hoverPrefix.standardPool!.eligibleBySide.prefix).toBeGreaterThan(0);
    expect(hoverPrefix.standardPool!.eligibleBySide.suffix).toBe(0);
    // Life family is freed when replacing p1
    expect(
      hoverPrefix.standardPool!.candidates.some((c) => c.mod.groups.includes(lifeT2.groups[0])),
    ).toBe(true);

    // Hovering Suffix s1 (Fire Resistance): exact 1:1 parity with applyConquerorItem splicing out s1
    const hoverSuffix = resolveInspectorPool(item, tool, ctx, {
      hoveredModUid: 's1',
      statsEn: helmClass.statsEn,
      statsEs: helmClass.statsEs,
    });
    expect(hoverSuffix.hoveredTarget?.slotLabel).toBe('S1');

    const itemWithoutS1 = cloneItem(item);
    itemWithoutS1.suffixes.splice(0, 1);
    const engineSuffixPool = computeModPool(itemWithoutS1, ctx.base, ctx.mods, {
      minModLevel: 35,
      weightMode: ctx.weightMode,
      capMode: 'rare',
    });

    expect(hoverSuffix.standardPool!.candidates.map((c) => c.mod.id)).toEqual(
      engineSuffixPool.candidates.map((c) => c.mod.id),
    );
    expect(hoverSuffix.standardPool!.eligibleBySide.suffix).toBeGreaterThan(0);
    expect(hoverSuffix.standardPool!.eligibleBySide.prefix).toBe(0);
    expect(
      hoverSuffix.standardPool!.candidates.some((c) => c.mod.groups.includes(fireT2.groups[0])),
    ).toBe(true);
  });

  it('shows eligible Conqueror (CoW) suffixes for Bloodvial of Eldra even when all 3 suffixes are full', () => {
    const { item } = buildSixModGreathelmIlvl78();
    const ctx = buildCtx();
    const res = resolveInspectorPool(item, { kind: 'league', key: 'bloodvial_eldra' }, ctx, {
      hoveredModUid: 's1',
      statsEn: helmClass.statsEn,
      statsEs: helmClass.statsEs,
    });

    expect(res.mode).toBe('bloodvial');
    expect(res.bloodvialPool).not.toBeNull();
    expect(res.bloodvialPool!.eligibleCount).toBeGreaterThan(0);
    expect(res.bloodvialPool!.eligible.every((c) => c.side === 'suffix' && c.mod.reqLevel <= 78)).toBe(true);
    const probSum = res.bloodvialPool!.eligible.reduce((s, c) => s + c.probability, 0);
    expect(probSum).toBeCloseTo(1, 5);
    expect(res.hoveredTarget?.slotLabel).toBe('S1');
  });

  it('shows Desecrated Well of Souls pool filtered by minModLevel for Preserved Rib (35+) and Ancient Rib (65+)', () => {
    const { item } = buildSixModGreathelmIlvl78();
    const ctx = buildCtx();

    const preserved = resolveInspectorPool(item, { kind: 'league', key: 'preserved_rib' }, ctx);
    expect(preserved.mode).toBe('desecrate');
    expect(preserved.minModLevel).toBe(35);
    expect(preserved.willRemoveFirst).toBe(true);
    expect(preserved.wellPool!.eligibleCount).toBeGreaterThan(0);
    expect(preserved.wellPool!.eligible.every((e) => e.mod.reqLevel >= 35 && e.mod.reqLevel <= 78)).toBe(true);

    // 1:1 parity with computeWellOfSoulsPool used by applyBone
    const preservedBone = phase2.leagueItems.find((l) => l.key === 'preserved_rib')!;
    const engineWell = computeWellOfSoulsPool(item, preservedBone, ctx, [], { willRemoveFirst: true });
    expect(preserved.wellPool!.eligible.map((e) => e.mod.id)).toEqual(
      engineWell.eligible.map((e) => e.mod.id),
    );

    const ancient = resolveInspectorPool(item, { kind: 'league', key: 'ancient_rib' }, ctx);
    expect(ancient.mode).toBe('desecrate');
    expect(ancient.minModLevel).toBe(65);
    expect(ancient.wellPool!.eligibleCount).toBeGreaterThan(0);
    expect(ancient.wellPool!.eligible.every((e) => e.mod.reqLevel >= 65 && e.mod.reqLevel <= 78)).toBe(true);
  });

  it('lists upgradeable modifiers and exact next tiers for Sanguar Thread while marking T1 mods as max_tier', () => {
    const { item } = buildSixModGreathelmIlvl78();
    const ctx = buildCtx();

    const res = resolveInspectorPool(item, { kind: 'league', key: 'sanguar_thread' }, ctx, {
      hoveredModUid: 'p1',
      statsEn: helmClass.statsEn,
      statsEs: helmClass.statsEs,
    });

    expect(res.mode).toBe('upgrade_tier');
    expect(res.upgradeRows.length).toBe(6);

    const lifeRow = res.upgradeRows.find((r) => r.roll.uid === 'p1')!;
    expect(lifeRow.isHovered).toBe(true);
    expect(lifeRow.currentTier).toBe(2);
    // At ilvl 78, if T1 requires <=78 it's upgradeable -> T1; if T1 requires >78 it's ilvl_locked with nextTier 1
    expect(['upgradeable', 'ilvl_locked']).toContain(lifeRow.status);
    expect(lifeRow.nextTier).toBe(1);
    expect(lifeRow.nextRangeText?.en.toLowerCase()).toContain('maximum life');

    const rarityRow = res.upgradeRows.find((r) => r.roll.uid === 'p2')!;
    expect(rarityRow.currentTier).toBe(1);
    expect(rarityRow.status).toBe('max_tier');

    const manaRow = res.upgradeRows.find((r) => r.roll.uid === 'p3')!;
    expect(manaRow.status).toBe('upgradeable');
    expect(manaRow.nextMod).not.toBeNull();
    expect(manaRow.nextTier).toBeLessThan(manaRow.currentTier!);
  });

  it('handles Perfect Essence, Chaos + Omen of Whittling on 6-mod items, and returns cleanly to standard pool on release', () => {
    const { item, manaLow } = buildSixModGreathelmIlvl78();
    const ctx = buildCtx();

    // Perfect Essence of the Body on 6-mod Rare -> essence spotlight mode (never 0 ELIGIBLE / Side full)
    const perfBody = phase2.essences.find((e) => e.tier === 'perfect' && e.name.en.includes('Body'))!;
    const essRes = resolveInspectorPool(item, { kind: 'essence', key: perfBody.key }, ctx, {
      statsEn: helmClass.statsEn,
      statsEs: helmClass.statsEs,
    });
    expect(essRes.mode).toBe('essence');
    expect(essRes.essencePreview?.applicable).toBe(true);
    expect(essRes.essencePreview?.compactModText.en.toLowerCase()).toContain('maximum life');

    // Chaos Orb + Omen of Whittling -> unlocks lowest-iLvl mod's family (manaLow) on full 6-mod item
    const whittlingCtx = buildCtx({ activeOmens: ['whittling'] });
    const whittlingRes = resolveInspectorPool(item, { kind: 'orb', key: 'chaos' }, whittlingCtx);
    expect(whittlingRes.mode).toBe('standard');
    expect(whittlingRes.ignoredRollUid).toBe('p3');
    expect(whittlingRes.standardPool!.candidates.length).toBeGreaterThan(0);
    expect(
      whittlingRes.standardPool!.candidates.some((c) => c.mod.groups.includes(manaLow.groups[0])),
    ).toBe(true);

    // Releasing tool (null) returns immediately to standard pool (6/6 full -> 0 eligible)
    const released = resolveInspectorPool(item, null, ctx);
    expect(released.mode).toBe('standard');
    expect(released.leagueItem).toBeUndefined();
    expect(released.standardPool!.candidates.length).toBe(0);
  });
});
