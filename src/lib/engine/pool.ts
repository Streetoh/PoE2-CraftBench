import type { AffixSide, BaseItem, Item, ModDef, WeightMode } from '../data/types';
import { computeEffectiveWeight } from './community-weights';
import { buildTierLookup, getItemTagSet, modRawSpawnWeight } from './tiers';

export type ExclusionReason = 'noWeight' | 'ilvl' | 'minModLevel' | 'group' | 'sideFull' | 'homogenising';

export interface ModCandidate {
  mod: ModDef;
  side: AffixSide;
  tier: number;
  totalTiers: number;
  rawWeight: number;
  weight: number;
  eligible: boolean;
  probability: number; // 0..1 across all eligible candidates
  excludedBy?: ExclusionReason;
  blockedByGroup?: string;
}

export interface EligiblePoolOptions {
  side?: AffixSide;
  minModLevel?: number;
  weightMode?: WeightMode;
  /**
   * When previewing Chaos Orb on a full item (3P/3S or 2P/2S Jewel), Chaos removes
   * 1 non-fractured mod BEFORE adding 1. Therefore a full side with >= 1 non-fractured
   * mod MUST stay eligible (never blocked by sideFull).
   */
  allowFullSideIfRemovable?: boolean;
  /**
   * Optional per-side override when Omens (Erasure / Whittling) restrict which side
   * can have a mod removed on a full item.
   */
  removableSides?: { prefix: boolean; suffix: boolean };
  /**
   * Optional tag set required for Homogenising Exaltation / Coronation.
   */
  requiredAnyModTag?: Set<string>;
  /**
   * Optional catalyst tag boost for Omen of Catalysing Exaltation.
   */
  catalystTagBoost?: { tag: string; mult: number };
  /**
   * Optional override for testing/previewing after removing a specific mod.
   */
  ignoreRollUid?: string;
  /**
   * Force checking slots using Magic caps (1P/1S) or Rare caps (affixLimits).
   */
  capMode?: 'magic' | 'rare';
}

export interface EligiblePoolResult {
  candidates: ModCandidate[]; // eligible only, with normalized probabilities
  all: ModCandidate[]; // eligible + excluded with reasons
  totalWeight: number;
  eligibleBySide: { prefix: number; suffix: number };
  openSides: { prefix: boolean; suffix: boolean };
}

export function getExistingModGroups(item: Item, mods: Record<string, ModDef>, ignoreUid?: string): Set<string> {
  const groups = new Set<string>();
  const allRolls = [...item.prefixes, ...item.suffixes];
  for (const r of allRolls) {
    if (ignoreUid && r.uid === ignoreUid) continue;
    const def = mods[r.modId];
    if (!def) continue;
    for (const g of def.groups) groups.add(g);
  }
  return groups;
}

export function getItemEffectiveTags(base: BaseItem, item: Item, mods: Record<string, ModDef>): Set<string> {
  const added: string[] = [];
  for (const r of [...item.prefixes, ...item.suffixes]) {
    const def = mods[r.modId];
    if (def?.addsTags) added.push(...def.addsTags);
  }
  return getItemTagSet(base, added);
}

export function getSideCaps(item: Item, capMode?: 'magic' | 'rare'): { prefix: number; suffix: number } {
  const mode = capMode ?? (item.rarity === 'magic' ? 'magic' : 'rare');
  if (mode === 'magic') {
    return { prefix: 1, suffix: 1 };
  }
  return item.affixLimits;
}

export function applyGenerationWeights(mod: ModDef, baseWeight: number, itemTags: Set<string>): number {
  let w = baseWeight;
  for (const gw of mod.genWeights) {
    if (itemTags.has(gw.tag)) {
      w = (w * gw.weight) / 100;
    }
  }
  return w;
}

export function computeModPool(
  item: Item,
  base: BaseItem,
  mods: Record<string, ModDef>,
  opts: EligiblePoolOptions = {},
): EligiblePoolResult {
  const minModLevel = opts.minModLevel ?? 0;
  const weightMode: WeightMode = opts.weightMode ?? 'estimated';
  const itemTags = getItemEffectiveTags(base, item, mods);
  const existingGroups = getExistingModGroups(item, mods, opts.ignoreRollUid);
  const caps = getSideCaps(item, opts.capMode);
  const tierLookup = buildTierLookup(mods);

  const prefixRolls = item.prefixes.filter((r) => r.uid !== opts.ignoreRollUid);
  const suffixRolls = item.suffixes.filter((r) => r.uid !== opts.ignoreRollUid);

  const hasNonFracturedPrefix = opts.removableSides
    ? opts.removableSides.prefix
    : prefixRolls.some((r) => !r.fractured && !r.forgemark);
  const hasNonFracturedSuffix = opts.removableSides
    ? opts.removableSides.suffix
    : suffixRolls.some((r) => !r.fractured && !r.forgemark);

  const prefixOpen =
    prefixRolls.length < caps.prefix || (Boolean(opts.allowFullSideIfRemovable) && hasNonFracturedPrefix);
  const suffixOpen =
    suffixRolls.length < caps.suffix || (Boolean(opts.allowFullSideIfRemovable) && hasNonFracturedSuffix);

  const all: ModCandidate[] = [];
  const candidates: ModCandidate[] = [];
  let totalWeight = 0;

  for (const mod of Object.values(mods)) {
    if (mod.side !== 'prefix' && mod.side !== 'suffix') continue;
    if (opts.side && mod.side !== opts.side) continue;

    const rawWeight = modRawSpawnWeight(mod, itemTags);
    const tierInfo = tierLookup.get(mod.id) ?? { tier: 1, totalTiers: 1 };

    let excludedBy: ExclusionReason | undefined;
    let blockedByGroup: string | undefined;

    if (rawWeight <= 0) {
      excludedBy = 'noWeight';
    } else if (mod.reqLevel > item.ilvl) {
      excludedBy = 'ilvl';
    } else if (mod.reqLevel < minModLevel) {
      excludedBy = 'minModLevel';
    } else {
      const conflictGroup = mod.groups.find((g) => existingGroups.has(g));
      if (conflictGroup) {
        excludedBy = 'group';
        blockedByGroup = conflictGroup;
      } else if ((mod.side === 'prefix' && !prefixOpen) || (mod.side === 'suffix' && !suffixOpen)) {
        excludedBy = 'sideFull';
      } else if (
        opts.requiredAnyModTag &&
        opts.requiredAnyModTag.size > 0 &&
        !(mod.modTags ?? []).some((tg) => opts.requiredAnyModTag!.has(tg))
      ) {
        excludedBy = 'homogenising';
      }
    }

    const eligible = excludedBy === undefined;
    const baseEff = eligible
      ? computeEffectiveWeight(mod, rawWeight, weightMode, tierInfo.tier, tierInfo.totalTiers)
      : 0;
    let weight = eligible ? applyGenerationWeights(mod, baseEff, itemTags) : 0;
    if (
      eligible &&
      weight > 0 &&
      opts.catalystTagBoost &&
      (mod.modTags ?? []).includes(opts.catalystTagBoost.tag)
    ) {
      weight *= opts.catalystTagBoost.mult;
    }

    const cand: ModCandidate = {
      mod,
      side: mod.side,
      tier: tierInfo.tier,
      totalTiers: tierInfo.totalTiers,
      rawWeight,
      weight,
      eligible: eligible && weight > 0,
      probability: 0,
      excludedBy: eligible && weight <= 0 ? 'noWeight' : excludedBy,
      blockedByGroup,
    };

    all.push(cand);
    if (cand.eligible) {
      candidates.push(cand);
      totalWeight += cand.weight;
    }
  }

  let prefixCount = 0;
  let suffixCount = 0;
  if (totalWeight > 0) {
    for (const c of candidates) {
      c.probability = c.weight / totalWeight;
      if (c.side === 'prefix') prefixCount++;
      else suffixCount++;
    }
  }

  return {
    candidates,
    all,
    totalWeight,
    eligibleBySide: { prefix: prefixCount, suffix: suffixCount },
    openSides: { prefix: prefixOpen, suffix: suffixOpen },
  };
}

export interface CorruptedCandidate {
  mod: ModDef;
  weight: number;
  probability: number;
  eligible: boolean;
  excludedBy?: 'ilvl';
}

export interface CorruptedPoolResult {
  candidates: CorruptedCandidate[];
  all: CorruptedCandidate[];
  totalWeight: number;
}

function isJewelOnlyCorruptedMod(mod: ModDef): boolean {
  return (
    mod.id.startsWith('CorruptionJewel') ||
    (mod.weights.length === 1 && mod.weights[0].tag === 'default' && mod.weights[0].w > 0)
  );
}

/**
 * Computes the real PoE 2 Vaal Corrupted Enchantment pool for a base item and itemLevel.
 * Strictly separates Jewel-domain corrupted mods (`CorruptionJewel*`) from equipment mods.
 */
export function computeCorruptedPool(
  item: Item,
  base: BaseItem,
  corruptedMods: Record<string, ModDef> | undefined,
  weightMode: WeightMode = 'estimated',
): CorruptedPoolResult {
  if (!corruptedMods) {
    return { candidates: [], all: [], totalWeight: 0 };
  }
  const baseTags = getItemTagSet(base);
  const isJewelBase = base.classSlug === 'jewel' || baseTags.has('jewel');

  const all: CorruptedCandidate[] = [];
  let totalWeight = 0;

  for (const mod of Object.values(corruptedMods)) {
    const jewelMod = isJewelOnlyCorruptedMod(mod);
    if (jewelMod !== isJewelBase) continue;

    const rawW = modRawSpawnWeight(mod, baseTags);
    if (rawW <= 0) continue;

    if (mod.reqLevel > item.ilvl) {
      all.push({ mod, weight: 0, probability: 0, eligible: false, excludedBy: 'ilvl' });
      continue;
    }

    const weight = weightMode === 'uniform' ? 1 : Math.max(1, rawW);
    totalWeight += weight;
    all.push({ mod, weight, probability: 0, eligible: true });
  }

  if (totalWeight > 0) {
    for (const c of all) {
      if (c.eligible) c.probability = c.weight / totalWeight;
    }
  }

  all.sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    if (b.weight !== a.weight) return b.weight - a.weight;
    return a.mod.id.localeCompare(b.mod.id);
  });

  return {
    candidates: all.filter((c) => c.eligible),
    all,
    totalWeight,
  };
}
