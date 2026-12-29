import type {
  AffixSide,
  BaseItem,
  HistoryModRecord,
  Item,
  LeagueItemMeta,
  ModDef,
  ModRoll,
  OmenKey,
  PendingDesecration,
  ReasonKey,
} from '../data/types';
import { cloneItem, getAllExplicitRolls, isModLocked, nextUid, type ApplyResult, type CraftContext } from './currency';
import { computeEffectiveWeight } from './community-weights';
import { getOmenLichTag, getRelevantOmensForBone, getRestrictedSideFromOmens } from './omens';
import { computeModPool } from './pool';
import { nextInt, pickUniform, pickWeighted, type RngState } from './rng';
import { buildTierLookup, getItemTagSet, modRawSpawnWeight } from './tiers';

const WEAPON_SLUGS = new Set([
  'one-hand-sword',
  'one-hand-axe',
  'one-hand-mace',
  'spear',
  'claw',
  'dagger',
  'flail',
  'wand',
  'sceptre',
  'two-hand-sword',
  'two-hand-axe',
  'two-hand-mace',
  'warstaff',
  'staff',
  'bow',
  'crossbow',
  'talisman',
]);
const ARMOUR_SLUGS = new Set([
  'body-armour',
  'helmet',
  'gloves',
  'boots',
  'tower-shield',
  'targe',
  'crest-shield',
  'buckler',
  'focus',
]);

export function matchesLeagueSlot(base: BaseItem, targetSlot: string): boolean {
  const s = base.classSlug;
  switch (targetSlot) {
    case 'weapon':
      return WEAPON_SLUGS.has(s) || s === 'quiver';
    case 'weapon_only':
      return WEAPON_SLUGS.has(s);
    case 'armour':
      return ARMOUR_SLUGS.has(s);
    case 'armour_only':
      return ARMOUR_SLUGS.has(s);
    case 'armour_belt':
      return ARMOUR_SLUGS.has(s) || s === 'belt';
    case 'jewellery':
      return s === 'ring' || s === 'amulet' || s === 'belt';
    case 'ring_amulet':
      return s === 'ring' || s === 'amulet';
    case 'amulet_belt':
      return s === 'amulet' || s === 'belt';
    case 'jewel':
      return s === 'jewel';
    default:
      return false;
  }
}

export type WellPoolBlockReason =
  | 'ilvl'
  | 'minModLevel'
  | 'group'
  | 'sideFull'
  | 'omenSide'
  | 'omenLich';

export interface WellPoolEntry {
  mod: ModDef;
  side: AffixSide;
  source: 'abyssal' | 'standard';
  tier?: number;
  totalTiers?: number;
  weight: number;
  probability: number;
  eligible: boolean;
  blockReason?: WellPoolBlockReason;
  requiredIlvl?: number;
}

export interface WellOfSoulsPoolResult {
  entries: WellPoolEntry[];
  eligible: WellPoolEntry[];
  blocked: WellPoolEntry[];
  eligibleCount: number;
  prefixEligibleCount: number;
  suffixEligibleCount: number;
  totalWeight: number;
}

function findReplaceableDesecratedRoll(
  item: Item,
): { roll: ModRoll; side: AffixSide; index: number } | null {
  for (let i = 0; i < item.prefixes.length; i++) {
    const r = item.prefixes[i];
    if (r.desecrated && !r.fractured) return { roll: r, side: 'prefix', index: i };
  }
  for (let i = 0; i < item.suffixes.length; i++) {
    const r = item.suffixes[i];
    if (r.desecrated && !r.fractured) return { roll: r, side: 'suffix', index: i };
  }
  return null;
}

/**
 * Computes the complete Well of Souls modifier pool for an item base & bone,
 * combining BOTH Abyssal-exclusive `desecratedMods` AND standard craftable `ctx.mods`
 * (respecting base tags without lich-tag pollution, itemLevel, bone minModLevel,
 * existing modifier groups/families, open prefix/suffix sides, and active Abyssal Omens).
 */
export function computeWellOfSoulsPool(
  item: Item,
  bone: LeagueItemMeta | null,
  ctx: CraftContext,
  activeOmens: OmenKey[] = [],
  opts?: { willRemoveFirst?: boolean; ignoreSideFull?: boolean },
): WellOfSoulsPoolResult {
  const desecratedMods = ctx.phase2?.desecratedMods ?? {};
  const standardMods = ctx.mods ?? {};
  const baseTags = getItemTagSet(ctx.base);
  const lichTag = getOmenLichTag(activeOmens);
  const restrictedSide = getRestrictedSideFromOmens(
    activeOmens,
    'sinistral_necromancy',
    'dextral_necromancy',
  );
  const minModLevel = bone?.minModLevel ?? 0;
  const weightMode = ctx.weightMode ?? 'estimated';
  const tierLookup = buildTierLookup(standardMods);

  // If the item already has a replaceable non-fractured desecrated mod, its slot & groups will be freed on reveal
  const existingDes = findReplaceableDesecratedRoll(item);
  const effPrefixCount = item.prefixes.length - (existingDes?.side === 'prefix' ? 1 : 0);
  const effSuffixCount = item.suffixes.length - (existingDes?.side === 'suffix' ? 1 : 0);
  const fullP = effPrefixCount >= item.affixLimits.prefix;
  const fullS = effSuffixCount >= item.affixLimits.suffix;

  const existingGroups = new Set<string>();
  const allMods = { ...(ctx.allMods ?? standardMods), ...standardMods, ...desecratedMods };
  for (const r of [...item.prefixes, ...item.suffixes]) {
    if (existingDes && r.uid === existingDes.roll.uid) continue;
    for (const g of allMods[r.modId]?.groups ?? []) existingGroups.add(g);
  }

  const rawList: Array<{
    mod: ModDef;
    side: AffixSide;
    source: 'abyssal' | 'standard';
    rawW: number;
    tier?: number;
    totalTiers?: number;
    blockReason?: WellPoolBlockReason;
    requiredIlvl?: number;
  }> = [];

  const evaluateMod = (mod: ModDef, source: 'abyssal' | 'standard') => {
    if (mod.side !== 'prefix' && mod.side !== 'suffix') return;
    // Strictly check real base tags (never pollute baseTags with lichTag)
    const rawW = modRawSpawnWeight(mod, baseTags);
    if (rawW <= 0) return;

    const side: AffixSide = mod.side;
    const ti = source === 'standard' ? tierLookup.get(mod.id) : undefined;
    let blockReason: WellPoolBlockReason | undefined;
    let requiredIlvl: number | undefined;

    if (lichTag) {
      const matchesLich =
        source === 'abyssal' &&
        (mod.modTags.includes(lichTag) || mod.weights.some((w) => w.tag === lichTag && w.w > 0));
      if (!matchesLich) blockReason = 'omenLich';
    }
    if (!blockReason && restrictedSide && side !== restrictedSide) {
      blockReason = 'omenSide';
    }
    if (!blockReason && mod.reqLevel > item.ilvl) {
      blockReason = 'ilvl';
      requiredIlvl = mod.reqLevel;
    }
    if (!blockReason && mod.reqLevel < minModLevel) {
      blockReason = 'minModLevel';
    }
    if (!blockReason && mod.groups.some((g) => existingGroups.has(g))) {
      blockReason = 'group';
    }
    if (!blockReason && !opts?.willRemoveFirst && !opts?.ignoreSideFull) {
      if ((side === 'prefix' && fullP) || (side === 'suffix' && fullS)) {
        blockReason = 'sideFull';
      }
    }

    rawList.push({
      mod,
      side,
      source,
      rawW,
      tier: ti?.tier,
      totalTiers: ti?.totalTiers,
      blockReason,
      requiredIlvl,
    });
  };

  const seenIds = new Set<string>();
  for (const m of Object.values(desecratedMods)) {
    seenIds.add(m.id);
    evaluateMod(m, 'abyssal');
  }
  for (const m of Object.values(standardMods)) {
    if (seenIds.has(m.id)) continue;
    evaluateMod(m, 'standard');
  }

  // Weight eligible mods cleanly (Abyssal-exclusive mods receive full base weight, standard mods use tier-scaled community weights)
  let totalWeight = 0;
  const entries: WellPoolEntry[] = rawList.map((r) => {
    const eligible = !r.blockReason;
    const weight = eligible
      ? r.source === 'abyssal'
        ? weightMode === 'uniform'
          ? 1
          : 1000
        : computeEffectiveWeight(r.mod, r.rawW, weightMode, r.tier ?? 1, r.totalTiers ?? 1)
      : 0;
    if (eligible) totalWeight += weight;
    return {
      mod: r.mod,
      side: r.side,
      source: r.source,
      tier: r.tier,
      totalTiers: r.totalTiers,
      weight,
      probability: 0,
      eligible,
      blockReason: r.blockReason,
      requiredIlvl: r.requiredIlvl,
    };
  });

  if (totalWeight > 0) {
    for (const e of entries) {
      if (e.eligible) e.probability = e.weight / totalWeight;
    }
  }

  // Sort: Abyssal first, then highest probability / lowest tier number, then reqLevel desc
  entries.sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    if (a.source !== b.source) return a.source === 'abyssal' ? -1 : 1;
    if (b.weight !== a.weight) return b.weight - a.weight;
    if (b.mod.reqLevel !== a.mod.reqLevel) return b.mod.reqLevel - a.mod.reqLevel;
    return a.mod.id.localeCompare(b.mod.id);
  });

  const eligible = entries.filter((e) => e.eligible);
  const blocked = entries.filter((e) => !e.eligible);
  return {
    entries,
    eligible,
    blocked,
    eligibleCount: eligible.length,
    prefixEligibleCount: eligible.filter((e) => e.side === 'prefix').length,
    suffixEligibleCount: eligible.filter((e) => e.side === 'suffix').length,
    totalWeight,
  };
}

function getEligibleDesecratedEntries(
  item: Item,
  bone: LeagueItemMeta,
  ctx: CraftContext,
  activeOmens: OmenKey[],
  willRemoveFirst = false,
): WellPoolEntry[] {
  return computeWellOfSoulsPool(item, bone, ctx, activeOmens, { willRemoveFirst }).eligible;
}

function rollDesecrationOptions(
  pool: WellPoolEntry[],
  rngState: RngState,
): { options: PendingDesecration['options']; rngState: RngState } {
  let remaining = [...pool];
  const options: PendingDesecration['options'] = [];
  let cur = rngState;
  const count = Math.min(3, remaining.length);
  for (let i = 0; i < count; i++) {
    if (remaining.length === 0) break;
    const picked = pickWeighted(cur, remaining, (e) => Math.max(1, e.weight));
    cur = picked.state;
    const mod = picked.item.mod;
    const values: number[] = [];
    for (const st of mod.stats) {
      const r = nextInt(cur, st.min, st.max);
      values.push(r.value);
      cur = r.state;
    }
    options.push({
      modId: mod.id,
      side: mod.side === 'suffix' ? 'suffix' : 'prefix',
      values,
    });
    // Never offer two tiers of the same family/group in the same 3-option reveal
    const pickedGroups = new Set(mod.groups);
    remaining = remaining.filter(
      (e) =>
        e.mod.id !== mod.id &&
        !(e.side === picked.item.side && e.mod.family === mod.family) &&
        !e.mod.groups.some((g) => pickedGroups.has(g)),
    );
  }
  return { options, rngState: cur };
}

export function canApplyBone(
  item: Item,
  bone: LeagueItemMeta,
  ctx: CraftContext,
):
  | {
      ok: true;
      willRemoveFirst: boolean;
      willOverwriteDesecrated?: { uid: string; modId: string; side: AffixSide };
      activeOmens: OmenKey[];
    }
  | { ok: false; reason: ReasonKey } {
  if (item.corrupted) return { ok: false, reason: 'reason.corrupted' };
  if (item.mirrored) return { ok: false, reason: 'reason.mirrored' };
  if (item.rarity !== 'rare') return { ok: false, reason: 'reason.requiresRare' };
  if (!matchesLeagueSlot(ctx.base, bone.targetSlot)) {
    return { ok: false, reason: 'reason.wrongItemClass' };
  }
  const existingDes = findReplaceableDesecratedRoll(item);
  const hasAnyDesecrated = [...item.prefixes, ...item.suffixes].some((r) => Boolean(r.desecrated));
  if (hasAnyDesecrated || existingDes) {
    return { ok: false, reason: 'reason.alreadyDesecrated' };
  }
  const activeOmens = getRelevantOmensForBone(ctx.activeOmens ?? []);
  const restrictedSide = getRestrictedSideFromOmens(
    activeOmens,
    'sinistral_necromancy',
    'dextral_necromancy',
  );
  const effP = item.prefixes.length;
  const effS = item.suffixes.length;
  const fullP = effP >= item.affixLimits.prefix;
  const fullS = effS >= item.affixLimits.suffix;
  const mustRemoveFirst =
    (restrictedSide === 'prefix' && fullP) ||
    (restrictedSide === 'suffix' && fullS) ||
    (!restrictedSide && fullP && fullS);

  const eligibleNoRemove = getEligibleDesecratedEntries(item, bone, ctx, activeOmens, false);
  const eligibleAny = getEligibleDesecratedEntries(item, bone, ctx, activeOmens, true);

  let willRemoveFirst = mustRemoveFirst;
  if (!willRemoveFirst && eligibleNoRemove.length === 0 && eligibleAny.length > 0) {
    willRemoveFirst = true;
  }

  if (willRemoveFirst) {
    const allowedRemoveSides = new Set(eligibleAny.map((e) => e.side));
    const removable = getAllExplicitRolls(item).filter(
      (e) =>
        !isModLocked(e.roll) &&
        (!restrictedSide || e.side === restrictedSide) &&
        (mustRemoveFirst || allowedRemoveSides.has(e.side)),
    );
    if (removable.length === 0) return { ok: false, reason: 'reason.noRemovableMod' };
  }

  const finalEligible = willRemoveFirst ? eligibleAny : eligibleNoRemove;
  if (finalEligible.length === 0) {
    return { ok: false, reason: 'reason.noDesecratedPool' };
  }
  return {
    ok: true,
    willRemoveFirst,
    activeOmens,
  };
}

export function applyBone(
  sourceItem: Item,
  bone: LeagueItemMeta,
  ctx: CraftContext,
  rngState: RngState,
): { item: Item; rngState: RngState; consumedOmens: OmenKey[] } {
  const check = canApplyBone(sourceItem, bone, ctx);
  if (!check.ok) return { item: sourceItem, rngState, consumedOmens: [] };

  const item = cloneItem(sourceItem);
  let cur = rngState;
  let removedRecord: HistoryModRecord | undefined;

  if (check.willRemoveFirst) {
    const restrictedSide = getRestrictedSideFromOmens(
      check.activeOmens,
      'sinistral_necromancy',
      'dextral_necromancy',
    );
    const existingDes = findReplaceableDesecratedRoll(item);
    const eligibleAny = getEligibleDesecratedEntries(item, bone, ctx, check.activeOmens, true);
    const effP = item.prefixes.length - (existingDes?.side === 'prefix' ? 1 : 0);
    const effS = item.suffixes.length - (existingDes?.side === 'suffix' ? 1 : 0);
    const fullP = effP >= item.affixLimits.prefix;
    const fullS = effS >= item.affixLimits.suffix;
    const needSide = new Set(
      eligibleAny
        .filter((e) => (e.side === 'prefix' && fullP) || (e.side === 'suffix' && fullS))
        .map((e) => e.side),
    );
    const remPool = getAllExplicitRolls(item).filter(
      (e) =>
        !isModLocked(e.roll) &&
        (!existingDes || e.roll.uid !== existingDes.roll.uid) &&
        (!restrictedSide || e.side === restrictedSide) &&
        (needSide.size === 0 || needSide.has(e.side)),
    );
    const fallbackPool =
      remPool.length > 0 ? remPool : getAllExplicitRolls(item).filter((e) => !isModLocked(e.roll));
    const picked = pickUniform(cur, fallbackPool);
    cur = picked.state;
    const t = picked.item;
    removedRecord = { modId: t.roll.modId, side: t.side, values: [...t.roll.values] };
    if (t.side === 'prefix') item.prefixes.splice(t.index, 1);
    else item.suffixes.splice(t.index, 1);
  }

  const eligible = getEligibleDesecratedEntries(item, bone, ctx, check.activeOmens, false);
  const rolled = rollDesecrationOptions(eligible, cur);
  cur = rolled.rngState;

  item.pendingDesecration = {
    boneKey: bone.key,
    options: rolled.options,
    canRerollEchoes: check.activeOmens.includes('abyssal_echoes'),
    echoesUsed: false,
    removedRecord,
    omensUsed: check.activeOmens,
  };

  return { item, rngState: cur, consumedOmens: check.activeOmens };
}

export function rerollPendingDesecration(
  sourceItem: Item,
  ctx: CraftContext,
  rngState: RngState,
): { item: Item; rngState: RngState } {
  const pending = sourceItem.pendingDesecration;
  if (!pending || !pending.canRerollEchoes || pending.echoesUsed) {
    return { item: sourceItem, rngState };
  }
  const bone = ctx.phase2?.leagueItems.find((li) => li.key === pending.boneKey);
  if (!bone) return { item: sourceItem, rngState };
  const item = cloneItem(sourceItem);
  const eligible = getEligibleDesecratedEntries(item, bone, ctx, pending.omensUsed);
  if (eligible.length === 0) return { item: sourceItem, rngState };
  const rolled = rollDesecrationOptions(eligible, rngState);
  item.pendingDesecration = {
    ...pending,
    options: rolled.options,
    echoesUsed: true,
  };
  return { item, rngState: rolled.rngState };
}

export function chooseDesecrationOption(
  sourceItem: Item,
  optionIndex: number,
  ctx: CraftContext,
): ApplyResult {
  const pending = sourceItem.pendingDesecration;
  if (!pending || optionIndex < 0 || optionIndex >= pending.options.length) {
    return { item: sourceItem, rngState: 0, log: [], addedUids: [], changedUids: [] };
  }
  const item = cloneItem(sourceItem);
  const opt = pending.options[optionIndex];
  const bone = ctx.phase2?.leagueItems.find((li) => li.key === pending.boneKey);

  const removedList: HistoryModRecord[] = [];
  if (pending.removedRecord) removedList.push(pending.removedRecord);

  // If the item still holds a previous non-fractured desecrated mod, replace it cleanly on selection
  const existingDes = findReplaceableDesecratedRoll(item);
  if (existingDes) {
    removedList.push({
      modId: existingDes.roll.modId,
      side: existingDes.side,
      values: [...existingDes.roll.values],
    });
    if (existingDes.side === 'prefix') item.prefixes.splice(existingDes.index, 1);
    else item.suffixes.splice(existingDes.index, 1);
  }

  const roll: ModRoll = {
    uid: nextUid('des'),
    modId: opt.modId,
    values: [...opt.values],
    fractured: false,
    favorite: false,
    desecrated: true,
  };
  if (opt.side === 'prefix') item.prefixes.push(roll);
  else item.suffixes.push(roll);
  item.pendingDesecration = null;

  return {
    item,
    rngState: 0,
    log: [],
    addedUids: [roll.uid],
    changedUids: [],
    historyPayload: {
      kind: 'desecrate-reveal',
      toolIcon: bone?.icon,
      toolRemoteIcon: bone?.remoteIcon,
      toolName: bone?.name,
      omensUsed: pending.omensUsed.length > 0 ? pending.omensUsed : undefined,
      added: [{ modId: roll.modId, side: opt.side, values: [...roll.values] }],
      removed: removedList,
      rerolled: [],
    },
  };
}

// ── Conquerors of Wraeclast (1.0) Reforging Bench ──

export interface ConquerorTargetInfo {
  roll: ModRoll;
  side: AffixSide;
  index: number;
  label: string;
  nextMod?: ModDef;
  nextTier?: number;
}

export function getEligibleConquerorTargets(
  item: Item,
  leagueItem: LeagueItemMeta,
  ctx: CraftContext,
): ConquerorTargetInfo[] {
  if (item.corrupted || item.mirrored) return [];
  if (!matchesLeagueSlot(ctx.base, leagueItem.targetSlot)) return [];

  const tierLookup = buildTierLookup(ctx.mods);
  const explicits = getAllExplicitRolls(item).filter((e) => !isModLocked(e.roll));

  if (leagueItem.action === 'forgemark') {
    return explicits.map((e) => ({
      roll: e.roll,
      side: e.side,
      index: e.index,
      label: 'FORGEMARK',
    }));
  }

  if (leagueItem.action === 'upgrade_tier') {
    const out: ConquerorTargetInfo[] = [];
    for (const e of explicits) {
      if (e.roll.desecrated || e.roll.conqueror) continue;
      const def = ctx.mods[e.roll.modId];
      const ti = tierLookup.get(e.roll.modId);
      if (!def || !ti || ti.tier <= 1) continue;
      // Find tier - 1 in same family and side with reqLevel <= item.ilvl
      const upgraded = Object.values(ctx.mods)
        .filter((m) => m.side === def.side && m.family === def.family && m.reqLevel > def.reqLevel && m.reqLevel <= item.ilvl)
        .sort((a, b) => a.reqLevel - b.reqLevel)[0];
      if (!upgraded) continue;
      const upTi = tierLookup.get(upgraded.id);
      out.push({
        roll: e.roll,
        side: e.side,
        index: e.index,
        label: `T${ti.tier}→T${upTi?.tier ?? ti.tier - 1}`,
        nextMod: upgraded,
        nextTier: upTi?.tier,
      });
    }
    return out;
  }

  if (leagueItem.action === 'bloodvial') {
    const conqMods = Object.values(ctx.phase2?.conquerorsMods ?? {});
    const baseTags = getItemTagSet(ctx.base);
    const hasEligible = conqMods.some(
      (m) => m.side === 'suffix' && m.reqLevel <= item.ilvl && modRawSpawnWeight(m, baseTags) > 0,
    );
    if (!hasEligible) return [];
    return explicits
      .filter((e) => e.side === 'suffix' && !e.roll.conqueror)
      .map((e) => ({
        roll: e.roll,
        side: e.side,
        index: e.index,
        label: 'BLOODMARK',
      }));
  }

  return [];
}

export function canApplyConquerorItem(
  item: Item,
  leagueItem: LeagueItemMeta,
  ctx: CraftContext,
): { ok: true; targets: ConquerorTargetInfo[] } | { ok: false; reason: ReasonKey } {
  if (item.corrupted) return { ok: false, reason: 'reason.corrupted' };
  if (item.mirrored) return { ok: false, reason: 'reason.mirrored' };
  if (!matchesLeagueSlot(ctx.base, leagueItem.targetSlot)) {
    return { ok: false, reason: 'reason.wrongItemClass' };
  }
  const allRolls = [...item.prefixes, ...item.suffixes];
  if (leagueItem.action === 'forgemark' || leagueItem.action === 'upgrade_tier') {
    if (allRolls.some((r) => Boolean(r.forgemark || r.conqueror))) {
      return { ok: false, reason: 'reason.alreadyForgemarked' };
    }
    if (allRolls.some((r) => Boolean(r.fractured))) {
      return { ok: false, reason: 'reason.cannotForgemarkFractured' };
    }
  } else if (leagueItem.action === 'bloodvial') {
    if (
      item.suffixes.some((r) => Boolean(r.conqueror || r.forgemark)) ||
      allRolls.some((r) => Boolean(r.forgemark))
    ) {
      return { ok: false, reason: 'reason.alreadyConquerorSuffix' };
    }
    if (allRolls.some((r) => Boolean(r.fractured))) {
      return { ok: false, reason: 'reason.cannotForgemarkFractured' };
    }
  }
  const targets = getEligibleConquerorTargets(item, leagueItem, ctx);
  if (targets.length === 0) {
    return {
      ok: false,
      reason:
        leagueItem.action === 'upgrade_tier'
          ? 'reason.noUpgradeableMod'
          : leagueItem.action === 'bloodvial'
          ? 'reason.noBloodmarkTarget'
          : 'reason.noRemovableMod',
    };
  }
  return { ok: true, targets };
}

export function applyConquerorItem(
  sourceItem: Item,
  leagueItem: LeagueItemMeta,
  targetUid: string,
  ctx: CraftContext,
  rngState: RngState,
): ApplyResult {
  const check = canApplyConquerorItem(sourceItem, leagueItem, ctx);
  if (!check.ok) return { item: sourceItem, rngState, log: [], addedUids: [], changedUids: [] };

  const target = check.targets.find((t) => t.roll.uid === targetUid);
  if (!target) return { item: sourceItem, rngState, log: [], addedUids: [], changedUids: [] };

  const item = cloneItem(sourceItem);
  let cur = rngState;
  const removedRec: HistoryModRecord = {
    modId: target.roll.modId,
    side: target.side,
    values: [...target.roll.values],
  };

  if (target.side === 'prefix') item.prefixes.splice(target.index, 1);
  else item.suffixes.splice(target.index, 1);

  let chosenMod: ModDef | null = null;
  let chosenTier: number | undefined;
  let isConqueror = false;

  if (leagueItem.action === 'upgrade_tier' && target.nextMod) {
    chosenMod = target.nextMod;
    chosenTier = target.nextTier;
  } else if (leagueItem.action === 'bloodvial') {
    const baseTags = getItemTagSet(ctx.base);
    const conqPool = Object.values(ctx.phase2?.conquerorsMods ?? {}).filter(
      (m) => m.side === 'suffix' && m.reqLevel <= item.ilvl && modRawSpawnWeight(m, baseTags) > 0,
    );
    if (conqPool.length === 0) return { item: sourceItem, rngState, log: [], addedUids: [], changedUids: [] };
    const picked = pickUniform(cur, conqPool);
    cur = picked.state;
    chosenMod = picked.item;
    isConqueror = true;
  } else {
    const pool = computeModPool(item, ctx.base, ctx.mods, {
      minModLevel: leagueItem.minModLevel,
      weightMode: ctx.weightMode,
      capMode: 'rare',
    });
    if (pool.candidates.length === 0) return { item: sourceItem, rngState, log: [], addedUids: [], changedUids: [] };
    const picked = pickWeighted(cur, pool.candidates, (c) => c.weight);
    cur = picked.state;
    chosenMod = picked.item.mod;
    chosenTier = picked.item.tier;
  }

  const values: number[] = [];
  for (const s of chosenMod.stats) {
    const r = nextInt(cur, s.min, s.max);
    values.push(r.value);
    cur = r.state;
  }

  const side: AffixSide = chosenMod.side === 'suffix' ? 'suffix' : 'prefix';
  const roll: ModRoll = {
    uid: nextUid(isConqueror ? 'conq' : 'fg'),
    modId: chosenMod.id,
    values,
    fractured: false,
    favorite: false,
    conqueror: true,
    forgemark: true,
  };

  if (side === 'prefix') item.prefixes.push(roll);
  else item.suffixes.push(roll);

  return {
    item,
    rngState: cur,
    log: [],
    addedUids: [roll.uid],
    changedUids: [],
    historyPayload: {
      kind: leagueItem.action === 'upgrade_tier' ? 'upgrade-tier' : leagueItem.action === 'bloodvial' ? 'bloodvial' : 'forgemark',
      toolIcon: leagueItem.icon,
      toolRemoteIcon: leagueItem.remoteIcon,
      toolName: leagueItem.name,
      added: [{ modId: roll.modId, side, values: [...roll.values], tier: chosenTier }],
      removed: [removedRec],
      rerolled: [],
    },
  };
}
