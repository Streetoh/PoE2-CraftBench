import type {
  AffixSide,
  BaseItem,
  EssenceMeta,
  HistoryModRecord,
  Item,
  ModDef,
  ModRoll,
  OmenKey,
  Phase2Data,
  ReasonKey,
} from '../data/types';
import { cloneItem, nextUid, type ApplyResult, type CraftContext } from './currency';
import { resolveEssenceRemovalTargets } from './omens';
import { generateDeterministicRareName } from './rare-names';
import { nextInt, pickUniform, type RngState } from './rng';
import { buildFamiliesForBase, getItemTagSet, modRawSpawnWeight } from './tiers';

export interface ResolvedEssenceMod {
  mod: ModDef;
  side: AffixSide;
  tier: number;
  totalTiers: number;
}

const FAMILY_TO_TAG_HINTS: Record<string, string[]> = {
  life: ['life'],
  mana: ['mana'],
  defences: ['defences', 'armour', 'evasion', 'energy_shield'],
  physical: ['physical'],
  fire: ['fire'],
  cold: ['cold'],
  lightning: ['lightning'],
  chaos: ['chaos'],
  attack: ['attack'],
  caster: ['caster'],
  speed: ['speed', 'attack'],
  speedcaster: ['speed', 'caster'],
  attribute: ['attribute'],
  critical: ['critical'],
  fireresist: ['fire_resistance'],
  coldresist: ['cold_resistance'],
  lightningresist: ['lightning_resistance'],
  rarity: ['drop'],
  ally: ['minion'],
};

const CASTER_SLUGS = new Set(['wand', 'staff', 'sceptre', 'focus']);
const MARTIAL_SLUGS = new Set([
  'one-hand-sword',
  'one-hand-axe',
  'one-hand-mace',
  'spear',
  'claw',
  'dagger',
  'flail',
  'two-hand-sword',
  'two-hand-axe',
  'two-hand-mace',
  'warstaff',
  'bow',
  'crossbow',
  'talisman',
]);
const ARMOUR_SLUGS = new Set(['body-armour', 'helmet', 'gloves', 'boots']);

function pickTierIndex(totalTiers: number, tier: EssenceMeta['tier']): number {
  if (totalTiers <= 1) return 0;
  switch (tier) {
    case 'perfect':
      return 0; // T1 (highest tier)
    case 'greater':
      return Math.min(totalTiers - 1, Math.floor(totalTiers * 0.25));
    case 'regular':
      return Math.min(totalTiers - 1, Math.floor(totalTiers * 0.5));
    case 'lesser':
      return Math.min(totalTiers - 1, Math.floor(totalTiers * 0.72));
    case 'corrupted':
      return 0;
  }
}

/**
 * Deterministically resolves the guaranteed modifier an Essence adds for a given base.
 */
export function resolveEssenceMod(
  essence: EssenceMeta,
  base: BaseItem,
  classMods: Record<string, ModDef>,
  phase2?: Phase2Data,
): ResolvedEssenceMod | null {
  const specials = phase2?.essenceSpecialMods ?? {};

  // Corrupted & Conquerors Essences map directly to special RePoE item-domain mods
  if (essence.tier === 'corrupted') {
    if (essence.familyKey === 'hysteria' && specials.EssenceLocalRuneAndSoulCoreEffect1) {
      if (!ARMOUR_SLUGS.has(base.classSlug) && !MARTIAL_SLUGS.has(base.classSlug)) return null;
      return {
        mod: specials.EssenceLocalRuneAndSoulCoreEffect1,
        side: 'suffix',
        tier: 1,
        totalTiers: 1,
      };
    }
    if (essence.familyKey === 'horror' && specials.EssenceCorruptForTwoEnchantments1) {
      if (!ARMOUR_SLUGS.has(base.classSlug) && !MARTIAL_SLUGS.has(base.classSlug) && base.classSlug !== 'helmet') return null;
      return {
        mod: specials.EssenceCorruptForTwoEnchantments1,
        side: 'suffix',
        tier: 1,
        totalTiers: 1,
      };
    }
    if (essence.familyKey === 'abyss' && specials.EssenceAbyssPrefix) {
      return {
        mod: specials.EssenceAbyssPrefix,
        side: 'prefix',
        tier: 1,
        totalTiers: 1,
      };
    }
    if (essence.familyKey === 'breach' && specials.EssenceBreach) {
      if (!ARMOUR_SLUGS.has(base.classSlug) && !MARTIAL_SLUGS.has(base.classSlug) && base.classSlug !== 'ring' && base.classSlug !== 'amulet') {
        return null;
      }
      return {
        mod: specials.EssenceBreach,
        side: 'prefix',
        tier: 1,
        totalTiers: 1,
      };
    }
    if (essence.familyKey === 'sanguaressence' && specials.EssenceVampireCorruptedBloodWithEmpoweredSpells1) {
      if (!CASTER_SLUGS.has(base.classSlug)) return null;
      return {
        mod: specials.EssenceVampireCorruptedBloodWithEmpoweredSpells1,
        side: 'suffix',
        tier: 1,
        totalTiers: 1,
      };
    }
    if (essence.familyKey === 'bloodboundessence' && specials.EssenceVampireCorruptedBloodWithCriticalHits1) {
      if (!MARTIAL_SLUGS.has(base.classSlug)) return null;
      return {
        mod: specials.EssenceVampireCorruptedBloodWithCriticalHits1,
        side: 'suffix',
        tier: 1,
        totalTiers: 1,
      };
    }
    // Delirium / Insanity fallback: top-tier thematic mod on base
    const fallbackTags =
      essence.familyKey === 'delirium'
        ? ['chaos', 'critical', 'caster']
        : ['speed', 'attack', 'critical'];
    const fams = buildFamiliesForBase(classMods, base);
    const match = fams.find((f) => fallbackTags.some((t) => f.tags.includes(t)));
    if (match && match.tiers[0]) {
      return {
        mod: match.tiers[0].mod,
        side: match.side,
        tier: match.tiers[0].tier,
        totalTiers: match.tiers.length,
      };
    }
    return null;
  }

  // Standard tiered Essences: find the best matching RePoE mod family for this base
  const tagHints = FAMILY_TO_TAG_HINTS[essence.familyKey] ?? [essence.familyKey];
  const baseTags = getItemTagSet(base);
  const families = buildFamiliesForBase(classMods, base);

  let bestFam = families.find((f) => {
    if (essence.familyKey === 'fireresist') return f.family.toLowerCase().includes('fireresistance');
    if (essence.familyKey === 'coldresist') return f.family.toLowerCase().includes('coldresistance');
    if (essence.familyKey === 'lightningresist') return f.family.toLowerCase().includes('lightningresistance');
    if (essence.familyKey === 'rarity') return f.family.toLowerCase().includes('rarity');
    if (essence.familyKey === 'speedcaster') return f.family.toLowerCase().includes('castspeed') || (f.tags.includes('speed') && f.tags.includes('caster'));
    if (essence.familyKey === 'speed') return f.family.toLowerCase().includes('attackspeed') || f.family.toLowerCase().includes('movementspeed') || f.tags.includes('speed');
    if (essence.familyKey === 'life') return f.family === 'IncreasedLife' || f.tags.includes('life');
    if (essence.familyKey === 'mana') return f.family === 'IncreasedMana' || f.tags.includes('mana');
    if (essence.familyKey === 'defences') return f.tags.includes('defences') && f.tiers.some((t) => modRawSpawnWeight(t.mod, baseTags) > 0);
    if (essence.familyKey === 'attribute') return f.family === 'Strength' || f.family === 'Dexterity' || f.family === 'Intelligence' || f.tags.includes('attribute');
    return tagHints.some((th) => f.tags.includes(th));
  });

  if (!bestFam) return null;
  const idx = pickTierIndex(bestFam.tiers.length, essence.tier);
  const chosen = bestFam.tiers[idx];
  return {
    mod: chosen.mod,
    side: bestFam.side,
    tier: chosen.tier,
    totalTiers: bestFam.tiers.length,
  };
}

export function canApplyEssence(
  item: Item,
  essence: EssenceMeta,
  ctx: CraftContext,
): { ok: true; resolved: ResolvedEssenceMod; activeOmens: OmenKey[] } | { ok: false; reason: ReasonKey } {
  if (item.corrupted) return { ok: false, reason: 'reason.corrupted' };
  if (item.mirrored) return { ok: false, reason: 'reason.mirrored' };

  const resolved = resolveEssenceMod(essence, ctx.base, ctx.mods, ctx.phase2);
  if (!resolved) return { ok: false, reason: 'reason.essenceIncompatible' };

  const allMods = { ...(ctx.allMods ?? ctx.mods), ...ctx.mods };
  const activeOmens = ctx.activeOmens ?? [];

  if (essence.mode === 'upgrade_magic') {
    if (item.rarity !== 'magic') return { ok: false, reason: 'reason.requiresMagic' };
    // Check group conflict with existing mods
    const existingGroups = new Set<string>();
    for (const r of [...item.prefixes, ...item.suffixes]) {
      for (const g of allMods[r.modId]?.groups ?? []) existingGroups.add(g);
    }
    if (resolved.mod.groups.some((g) => existingGroups.has(g))) {
      return { ok: false, reason: 'reason.essenceGroupConflict' };
    }
    const sideCount = resolved.side === 'prefix' ? item.prefixes.length : item.suffixes.length;
    const cap = resolved.side === 'prefix' ? item.affixLimits.prefix : item.affixLimits.suffix;
    if (sideCount >= cap) {
      return { ok: false, reason: resolved.side === 'prefix' ? 'reason.noOpenPrefix' : 'reason.noOpenSuffix' };
    }
    return { ok: true, resolved, activeOmens: [] };
  }

  // reroll_rare (Perfect / Corrupted / Conquerors Essences)
  if (item.rarity !== 'rare') return { ok: false, reason: 'reason.requiresRare' };
  const existingGroupsRare = new Set<string>();
  for (const r of [...item.prefixes, ...item.suffixes]) {
    for (const g of allMods[r.modId]?.groups ?? []) existingGroupsRare.add(g);
  }
  if (resolved.mod.groups.some((g) => existingGroupsRare.has(g))) {
    return { ok: false, reason: 'reason.essenceGroupConflict' };
  }
  const rem = resolveEssenceRemovalTargets(item, activeOmens);
  if (rem.targets.length === 0) {
    return { ok: false, reason: rem.restrictedSide ? 'reason.noOmenTarget' : 'reason.noRemovableMod' };
  }
  return { ok: true, resolved, activeOmens: rem.appliedOmens };
}

export function applyEssence(
  sourceItem: Item,
  essence: EssenceMeta,
  ctx: CraftContext,
  rngState: RngState,
): ApplyResult {
  const check = canApplyEssence(sourceItem, essence, ctx);
  if (!check.ok) {
    return { item: sourceItem, rngState, log: [], addedUids: [], changedUids: [], consumedOmens: [] };
  }

  const item = cloneItem(sourceItem);
  let cur = rngState;
  const { resolved, activeOmens } = check;
  const removedRecords: HistoryModRecord[] = [];

  if (essence.mode === 'upgrade_magic') {
    item.rarity = 'rare';
    item.name = generateDeterministicRareName(item.classSlug, cur);
  } else {
    const rem = resolveEssenceRemovalTargets(item, activeOmens);
    const picked = pickUniform(cur, rem.targets);
    cur = picked.state;
    const t = picked.item;
    removedRecords.push({ modId: t.roll.modId, side: t.side, values: [...t.roll.values] });
    if (t.side === 'prefix') item.prefixes.splice(t.index, 1);
    else item.suffixes.splice(t.index, 1);
  }

  const values: number[] = [];
  for (const s of resolved.mod.stats) {
    const r = nextInt(cur, s.min, s.max);
    values.push(r.value);
    cur = r.state;
  }

  const roll: ModRoll = {
    uid: nextUid('ess'),
    modId: resolved.mod.id,
    values,
    fractured: false,
    favorite: false,
    essence: essence.tier === 'corrupted',
  };

  if (resolved.side === 'prefix') item.prefixes.push(roll);
  else item.suffixes.push(roll);

  return {
    item,
    rngState: cur,
    log: [],
    addedUids: [roll.uid],
    changedUids: [],
    consumedOmens: activeOmens,
    historyPayload: {
      kind: 'essence',
      toolIcon: essence.icon,
      toolRemoteIcon: essence.remoteIcon,
      toolName: essence.name,
      omensUsed: activeOmens.length > 0 ? activeOmens : undefined,
      added: [{ modId: roll.modId, side: resolved.side, values: [...roll.values], tier: resolved.tier }],
      removed: removedRecords,
      rerolled: [],
    },
  };
}
