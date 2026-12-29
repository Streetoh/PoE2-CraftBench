import type {
  AffixSide,
  BaseItem,
  CraftLogEvent,
  CurrencyKey,
  HistoryEntry,
  HistoryModRecord,
  HistoryRerollRecord,
  Item,
  ModDef,
  ModRoll,
  OmenKey,
  Phase2Data,
  ReasonKey,
  WeightMode,
} from '../data/types';
import {
  CURRENCY_MIN_MOD_LEVEL,
  SOCKETS_BY_CLASS,
  VAAL_EXCEED_QUALITY_CLASSES,
  VAAL_EXCEED_SOCKET_CLASSES,
} from './currency-rules';
import {
  collectItemExplicitModTags,
  getRelevantOmensForCurrency,
  getRestrictedSideFromOmens,
  resolveAnnulRemovalTargets,
  resolveChaosRemovalTargets,
} from './omens';
import { computeCorruptedPool, computeModPool } from './pool';
import { buildTierLookup } from './tiers';
import { generateDeterministicRareName } from './rare-names';
import { nextInt, pickUniform, pickWeighted, type RngState } from './rng';

export interface CraftContext {
  base: BaseItem;
  mods: Record<string, ModDef>;
  implicitMods?: Record<string, ModDef>;
  corruptedMods?: Record<string, ModDef>;
  phase2?: Phase2Data;
  allMods?: Record<string, ModDef>;
  activeOmens?: OmenKey[];
  weightMode?: WeightMode;
}

export type CanApplyResult = { ok: true } | { ok: false; reason: ReasonKey };

export type CraftHistoryPayload = Omit<HistoryEntry, 'step'>;

export interface ApplyResult {
  item: Item;
  rngState: RngState;
  log: CraftLogEvent[];
  addedUids: string[];
  changedUids: string[];
  consumedOmens?: OmenKey[];
  historyPayload?: CraftHistoryPayload;
  mirrorCopy?: Item;
}

let uidCounter = 1;
export function nextUid(prefix = 'm'): string {
  return `${prefix}_${Date.now().toString(36)}_${(uidCounter++).toString(36)}`;
}

export function cloneItem(item: Item): Item {
  return {
    ...item,
    baseName: item.baseName ? { ...item.baseName } : undefined,
    affixLimits: { ...item.affixLimits },
    socketedAugments: Array.isArray(item.socketedAugments)
      ? [...item.socketedAugments]
      : Array(item.sockets).fill(null),
    customAugmentLines: Array.isArray(item.customAugmentLines)
      ? [...item.customAugmentLines]
      : undefined,
    pendingDesecration: item.pendingDesecration
      ? {
          ...item.pendingDesecration,
          options: item.pendingDesecration.options.map((o) => ({ ...o, values: [...o.values] })),
          omensUsed: [...item.pendingDesecration.omensUsed],
          removedRecord: item.pendingDesecration.removedRecord
            ? {
                ...item.pendingDesecration.removedRecord,
                values: [...item.pendingDesecration.removedRecord.values],
              }
            : undefined,
        }
      : item.pendingDesecration,
    implicits: item.implicits.map((r) => ({ ...r, values: [...r.values] })),
    corruptedImplicits: item.corruptedImplicits.map((r) => ({ ...r, values: [...r.values] })),
    prefixes: item.prefixes.map((r) => ({ ...r, values: [...r.values] })),
    suffixes: item.suffixes.map((r) => ({ ...r, values: [...r.values] })),
  };
}

export function createItemFromBase(
  base: BaseItem,
  ilvl: number,
  patch: string,
  affixLimits: { prefix: number; suffix: number },
  implicitMods: Record<string, ModDef> = {},
): Item {
  const implicits: ModRoll[] = base.implicits
    .filter((id) => Boolean(implicitMods[id]))
    .map((id) => {
      const def = implicitMods[id];
      return {
        uid: nextUid('imp'),
        modId: id,
        values: def.stats.map((s) => Math.round((s.min + s.max) / 2)),
        fractured: false,
        favorite: false,
      };
    });

  const sockets = SOCKETS_BY_CLASS[base.classSlug] ?? base.maxSockets ?? 0;

  return {
    uid: nextUid('item'),
    baseId: base.id,
    baseName: { ...base.name },
    classSlug: base.classSlug,
    ilvl: Math.max(1, Math.min(100, ilvl)),
    rarity: 'normal',
    corrupted: false,
    mirrored: false,
    quality: 0,
    sockets,
    socketedAugments: Array(sockets).fill(null),
    affixLimits: { ...affixLimits },
    implicits,
    corruptedImplicits: [],
    prefixes: [],
    suffixes: [],
    patch,
  };
}

export function getAllExplicitRolls(item: Item): Array<{ roll: ModRoll; side: AffixSide; index: number }> {
  const out: Array<{ roll: ModRoll; side: AffixSide; index: number }> = [];
  item.prefixes.forEach((roll, index) => out.push({ roll, side: 'prefix', index }));
  item.suffixes.forEach((roll, index) => out.push({ roll, side: 'suffix', index }));
  return out;
}

export function isModLocked(roll: ModRoll): boolean {
  return Boolean(roll.fractured || roll.forgemark);
}

export function hasMutableRange(mod: ModDef | undefined): boolean {
  if (!mod) return false;
  return mod.stats.some((s) => s.max > s.min);
}

export function getMutableExplicitRolls(item: Item, mods: Record<string, ModDef>): ModRoll[] {
  return [...item.prefixes, ...item.suffixes].filter(
    (r) => !isModLocked(r) && hasMutableRange(mods[r.modId]),
  );
}

export function getMutableImplicitRolls(item: Item, implicitMods: Record<string, ModDef> = {}): ModRoll[] {
  return item.implicits.filter((r) => hasMutableRange(implicitMods[r.modId]));
}

export function canApply(item: Item, currencyKey: CurrencyKey, ctx: CraftContext): CanApplyResult {
  if (item.corrupted) return { ok: false, reason: 'reason.corrupted' };
  if (item.mirrored) return { ok: false, reason: 'reason.mirrored' };

  const activeOmens = ctx.activeOmens ?? [];
  const explicits = getAllExplicitRolls(item);
  const nonFractured = explicits.filter((e) => !isModLocked(e.roll));
  const minModLevel = CURRENCY_MIN_MOD_LEVEL[currencyKey];

  const getModMap = () => ({ ...(ctx.allMods ?? ctx.mods), ...ctx.mods });

  switch (currencyKey) {
    case 'transmutation':
    case 'transmutation_greater':
    case 'transmutation_perfect': {
      if (item.rarity !== 'normal') return { ok: false, reason: 'reason.requiresNormal' };
      const pool = computeModPool(item, ctx.base, ctx.mods, {
        minModLevel,
        weightMode: ctx.weightMode,
        capMode: 'magic',
      });
      if (pool.candidates.length === 0) return { ok: false, reason: 'reason.noEligibleMods' };
      return { ok: true };
    }

    case 'augmentation':
    case 'augmentation_greater':
    case 'augmentation_perfect': {
      if (item.rarity !== 'magic') return { ok: false, reason: 'reason.requiresMagic' };
      if (explicits.length >= 2) return { ok: false, reason: 'reason.magicFull' };
      const pool = computeModPool(item, ctx.base, ctx.mods, {
        minModLevel,
        weightMode: ctx.weightMode,
        capMode: 'magic',
      });
      if (pool.candidates.length === 0) return { ok: false, reason: 'reason.noEligibleMods' };
      return { ok: true };
    }

    case 'regal':
    case 'regal_greater':
    case 'regal_perfect': {
      if (item.rarity !== 'magic') return { ok: false, reason: 'reason.requiresMagic' };
      const side = getRestrictedSideFromOmens(activeOmens, 'sinistral_coronation', 'dextral_coronation') ?? undefined;
      const requiredAnyModTag = activeOmens.includes('homogenising_coronation')
        ? collectItemExplicitModTags(item, getModMap())
        : undefined;
      const pool = computeModPool(item, ctx.base, ctx.mods, {
        side,
        minModLevel,
        weightMode: ctx.weightMode,
        requiredAnyModTag: requiredAnyModTag && requiredAnyModTag.size > 0 ? requiredAnyModTag : undefined,
        capMode: 'rare',
      });
      if (pool.candidates.length === 0) return { ok: false, reason: 'reason.noEligibleMods' };
      return { ok: true };
    }

    case 'alchemy': {
      if (item.rarity !== 'normal' && item.rarity !== 'magic') {
        return { ok: false, reason: 'reason.requiresNormalOrMagic' };
      }
      return { ok: true };
    }

    case 'exalted':
    case 'exalted_greater':
    case 'exalted_perfect': {
      if (item.rarity !== 'rare') return { ok: false, reason: 'reason.requiresRare' };
      const totalCap = item.affixLimits.prefix + item.affixLimits.suffix;
      if (explicits.length >= totalCap) return { ok: false, reason: 'reason.rareFull' };
      const side = getRestrictedSideFromOmens(activeOmens, 'sinistral_exaltation', 'dextral_exaltation') ?? undefined;
      if (side === 'prefix' && item.prefixes.length >= item.affixLimits.prefix) {
        return { ok: false, reason: 'reason.noOpenPrefix' };
      }
      if (side === 'suffix' && item.suffixes.length >= item.affixLimits.suffix) {
        return { ok: false, reason: 'reason.noOpenSuffix' };
      }
      const requiredAnyModTag = activeOmens.includes('homogenising_exaltation')
        ? collectItemExplicitModTags(item, getModMap())
        : undefined;
      const pool = computeModPool(item, ctx.base, ctx.mods, {
        side,
        minModLevel,
        weightMode: ctx.weightMode,
        requiredAnyModTag: requiredAnyModTag && requiredAnyModTag.size > 0 ? requiredAnyModTag : undefined,
        capMode: 'rare',
      });
      if (pool.candidates.length === 0) return { ok: false, reason: 'reason.noEligibleMods' };
      return { ok: true };
    }

    case 'chaos':
    case 'chaos_greater':
    case 'chaos_perfect': {
      if (item.rarity !== 'rare') return { ok: false, reason: 'reason.requiresRare' };
      if (nonFractured.length === 0) return { ok: false, reason: 'reason.noRemovableMod' };
      const rem = resolveChaosRemovalTargets(item, getModMap(), activeOmens);
      if (rem.targets.length === 0) {
        return { ok: false, reason: 'reason.noOmenTarget' };
      }
      const removableSides = {
        prefix: rem.targets.some((t) => t.side === 'prefix'),
        suffix: rem.targets.some((t) => t.side === 'suffix'),
      };
      const pool = computeModPool(item, ctx.base, ctx.mods, {
        minModLevel,
        weightMode: ctx.weightMode,
        allowFullSideIfRemovable: true,
        removableSides,
        capMode: 'rare',
      });
      if (pool.candidates.length === 0) return { ok: false, reason: 'reason.noEligibleMods' };
      return { ok: true };
    }

    case 'annulment': {
      if (item.rarity !== 'magic' && item.rarity !== 'rare') {
        return { ok: false, reason: 'reason.requiresMagicOrRare' };
      }
      if (nonFractured.length === 0) return { ok: false, reason: 'reason.noRemovableMod' };
      const rem = resolveAnnulRemovalTargets(item, activeOmens);
      if (rem.targets.length === 0) {
        return {
          ok: false,
          reason: activeOmens.includes('omen_of_light')
            ? 'reason.noDesecratedMod'
            : 'reason.noOmenTarget',
        };
      }
      return { ok: true };
    }

    case 'divine': {
      if (activeOmens.includes('blessed')) {
        if (getMutableImplicitRolls(item, ctx.implicitMods).length === 0) {
          return { ok: false, reason: 'reason.noRerollableImplicit' };
        }
        return { ok: true };
      }
      if (getMutableExplicitRolls(item, ctx.mods).length === 0) {
        return { ok: false, reason: 'reason.noRerollableMod' };
      }
      return { ok: true };
    }

    case 'fracturing': {
      if (item.rarity !== 'rare') return { ok: false, reason: 'reason.fractureMinMods' };
      if (explicits.some((e) => isModLocked(e.roll))) {
        return { ok: false, reason: 'reason.fractureAlreadyHas' };
      }
      if (explicits.length < 4) return { ok: false, reason: 'reason.fractureMinMods' };
      return { ok: true };
    }

    case 'vaal':
      return { ok: true };

    case 'mirror':
      return { ok: true };
  }
}

function rollModValues(state: RngState, mod: ModDef): { values: number[]; state: RngState } {
  let cur = state;
  const values: number[] = [];
  for (const s of mod.stats) {
    const r = nextInt(cur, s.min, s.max);
    values.push(r.value);
    cur = r.state;
  }
  return { values, state: cur };
}

function addRandomMod(
  item: Item,
  ctx: CraftContext,
  rngState: RngState,
  minModLevel: number,
  capMode: 'magic' | 'rare',
  extraOpts?: {
    side?: AffixSide;
    requiredAnyModTag?: Set<string>;
    catalystTagBoost?: { tag: string; mult: number };
  },
): { added: ModRoll | null; side?: AffixSide; tier?: number; rngState: RngState } {
  const pool = computeModPool(item, ctx.base, ctx.mods, {
    side: extraOpts?.side,
    minModLevel,
    weightMode: ctx.weightMode,
    requiredAnyModTag:
      extraOpts?.requiredAnyModTag && extraOpts.requiredAnyModTag.size > 0
        ? extraOpts.requiredAnyModTag
        : undefined,
    catalystTagBoost: extraOpts?.catalystTagBoost,
    capMode,
  });
  if (pool.candidates.length === 0) return { added: null, rngState };
  const picked = pickWeighted(rngState, pool.candidates, (c) => c.weight);
  const rolled = rollModValues(picked.state, picked.item.mod);
  const roll: ModRoll = {
    uid: nextUid('mod'),
    modId: picked.item.mod.id,
    values: rolled.values,
    fractured: false,
    favorite: false,
  };
  if (picked.item.side === 'prefix') {
    item.prefixes.push(roll);
  } else {
    item.suffixes.push(roll);
  }
  return { added: roll, side: picked.item.side, tier: picked.item.tier, rngState: rolled.state };
}

function valuesEqual(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function applyCurrency(
  sourceItem: Item,
  currencyKey: CurrencyKey,
  ctx: CraftContext,
  rngState: RngState,
): ApplyResult {
  const check = canApply(sourceItem, currencyKey, ctx);
  if (!check.ok) {
    return { item: sourceItem, rngState, log: [], addedUids: [], changedUids: [], consumedOmens: [] };
  }

  const item = cloneItem(sourceItem);
  let cur = rngState;
  const activeOmens = ctx.activeOmens ?? [];
  const consumedOmens = getRelevantOmensForCurrency(activeOmens, currencyKey);
  const minModLevel = CURRENCY_MIN_MOD_LEVEL[currencyKey];
  const tierLookup = buildTierLookup(ctx.mods);
  const fullMods = { ...(ctx.allMods ?? ctx.mods), ...ctx.mods };

  const toRecord = (roll: ModRoll, side: AffixSide | 'corrupted' | 'implicit', tier?: number): HistoryModRecord => ({
    modId: roll.modId,
    side,
    values: [...roll.values],
    tier: tier ?? tierLookup.get(roll.modId)?.tier,
  });

  switch (currencyKey) {
    case 'transmutation':
    case 'transmutation_greater':
    case 'transmutation_perfect': {
      item.rarity = 'magic';
      const { added, side, tier, rngState: ns } = addRandomMod(item, ctx, cur, minModLevel, 'magic');
      cur = ns;
      return {
        item,
        rngState: cur,
        log: added ? [{ type: 'added', currencyKey, modId: added.modId }] : [],
        addedUids: added ? [added.uid] : [],
        changedUids: [],
        consumedOmens,
        historyPayload: {
          kind: 'currency',
          currencyKey,
          added: added && side ? [toRecord(added, side, tier)] : [],
          removed: [],
          rerolled: [],
        },
      };
    }

    case 'augmentation':
    case 'augmentation_greater':
    case 'augmentation_perfect': {
      const { added, side, tier, rngState: ns } = addRandomMod(item, ctx, cur, minModLevel, 'magic');
      cur = ns;
      return {
        item,
        rngState: cur,
        log: added ? [{ type: 'added', currencyKey, modId: added.modId }] : [],
        addedUids: added ? [added.uid] : [],
        changedUids: [],
        consumedOmens,
        historyPayload: {
          kind: 'currency',
          currencyKey,
          added: added && side ? [toRecord(added, side, tier)] : [],
          removed: [],
          rerolled: [],
        },
      };
    }

    case 'regal':
    case 'regal_greater':
    case 'regal_perfect': {
      item.rarity = 'rare';
      const side = getRestrictedSideFromOmens(activeOmens, 'sinistral_coronation', 'dextral_coronation') ?? undefined;
      const requiredAnyModTag = activeOmens.includes('homogenising_coronation')
        ? collectItemExplicitModTags(item, fullMods)
        : undefined;
      const { added, side: addedSide, tier, rngState: ns } = addRandomMod(
        item,
        ctx,
        cur,
        minModLevel,
        'rare',
        { side, requiredAnyModTag },
      );
      cur = ns;
      if (!item.name) {
        item.name = generateDeterministicRareName(item.classSlug, cur);
      }
      return {
        item,
        rngState: cur,
        log: added ? [{ type: 'added', currencyKey, modId: added.modId }] : [],
        addedUids: added ? [added.uid] : [],
        changedUids: [],
        consumedOmens,
        historyPayload: {
          kind: 'currency',
          currencyKey,
          omensUsed: consumedOmens.length > 0 ? consumedOmens : undefined,
          added: added && addedSide ? [toRecord(added, addedSide, tier)] : [],
          removed: [],
          rerolled: [],
        },
      };
    }

    case 'alchemy': {
      const removedRecords: HistoryModRecord[] = getAllExplicitRolls(item).map((e) =>
        toRecord(e.roll, e.side),
      );
      item.rarity = 'rare';
      item.prefixes = [];
      item.suffixes = [];
      const addedUids: string[] = [];
      const addedRecords: HistoryModRecord[] = [];
      const maxPrefixFirst = activeOmens.includes('sinistral_alchemy');
      const maxSuffixFirst = activeOmens.includes('dextral_alchemy');

      for (let i = 0; i < 4; i++) {
        let side: AffixSide | undefined;
        if (maxPrefixFirst && item.prefixes.length < item.affixLimits.prefix) side = 'prefix';
        else if (maxSuffixFirst && item.suffixes.length < item.affixLimits.suffix) side = 'suffix';
        const res = addRandomMod(item, ctx, cur, 0, 'rare', { side });
        cur = res.rngState;
        if (res.added && res.side) {
          addedUids.push(res.added.uid);
          addedRecords.push(toRecord(res.added, res.side, res.tier));
        }
      }
      item.name = generateDeterministicRareName(item.classSlug, cur);
      return {
        item,
        rngState: cur,
        log: [{ type: 'alchemy', currencyKey, count: addedUids.length }],
        addedUids,
        changedUids: [],
        consumedOmens,
        historyPayload: {
          kind: 'currency',
          currencyKey,
          omensUsed: consumedOmens.length > 0 ? consumedOmens : undefined,
          added: addedRecords,
          removed: removedRecords,
          rerolled: [],
        },
      };
    }

    case 'exalted':
    case 'exalted_greater':
    case 'exalted_perfect': {
      const side = getRestrictedSideFromOmens(activeOmens, 'sinistral_exaltation', 'dextral_exaltation') ?? undefined;
      const requiredAnyModTag = activeOmens.includes('homogenising_exaltation')
        ? collectItemExplicitModTags(item, fullMods)
        : undefined;
      const catalystTagBoost =
        activeOmens.includes('catalysing_exaltation') && item.catalystType && item.quality > 0
          ? { tag: item.catalystType, mult: 1 + item.quality / 10 }
          : undefined;
      if (catalystTagBoost) {
        item.quality = 0;
        item.catalystType = undefined;
      }

      const addCount = activeOmens.includes('greater_exaltation') ? 2 : 1;
      const addedUids: string[] = [];
      const addedRecords: HistoryModRecord[] = [];
      for (let i = 0; i < addCount; i++) {
        const res = addRandomMod(item, ctx, cur, minModLevel, 'rare', {
          side,
          requiredAnyModTag,
          catalystTagBoost,
        });
        cur = res.rngState;
        if (res.added && res.side) {
          addedUids.push(res.added.uid);
          addedRecords.push(toRecord(res.added, res.side, res.tier));
        }
      }
      return {
        item,
        rngState: cur,
        log: addedRecords.length > 0 ? [{ type: 'added', currencyKey, modId: addedRecords[0].modId, count: addedRecords.length }] : [],
        addedUids,
        changedUids: [],
        consumedOmens,
        historyPayload: {
          kind: 'currency',
          currencyKey,
          omensUsed: consumedOmens.length > 0 ? consumedOmens : undefined,
          added: addedRecords,
          removed: [],
          rerolled: [],
        },
      };
    }

    case 'chaos':
    case 'chaos_greater':
    case 'chaos_perfect': {
      const rem = resolveChaosRemovalTargets(item, fullMods, activeOmens);
      const picked = pickUniform(cur, rem.targets);
      cur = picked.state;
      const target = picked.item;
      const removedRec = toRecord(target.roll, target.side);
      if (target.side === 'prefix') {
        item.prefixes.splice(target.index, 1);
      } else {
        item.suffixes.splice(target.index, 1);
      }
      const { added, side, tier, rngState: ns } = addRandomMod(item, ctx, cur, minModLevel, 'rare');
      cur = ns;
      return {
        item,
        rngState: cur,
        log: [
          {
            type: 'replaced',
            currencyKey,
            removedModId: target.roll.modId,
            modId: added?.modId,
          },
        ],
        addedUids: added ? [added.uid] : [],
        changedUids: [],
        consumedOmens: rem.appliedOmens,
        historyPayload: {
          kind: 'currency',
          currencyKey,
          omensUsed: rem.appliedOmens.length > 0 ? rem.appliedOmens : undefined,
          added: added && side ? [toRecord(added, side, tier)] : [],
          removed: [removedRec],
          rerolled: [],
        },
      };
    }

    case 'annulment': {
      const rem = resolveAnnulRemovalTargets(item, activeOmens);
      const removedRecords: HistoryModRecord[] = [];
      const removedUids = new Set<string>();
      for (let i = 0; i < rem.removeCount; i++) {
        const curTargets = resolveAnnulRemovalTargets(item, activeOmens).targets.filter(
          (t) => !removedUids.has(t.roll.uid),
        );
        if (curTargets.length === 0) break;
        const picked = pickUniform(cur, curTargets);
        cur = picked.state;
        const target = picked.item;
        removedUids.add(target.roll.uid);
        removedRecords.push(toRecord(target.roll, target.side));
        if (target.side === 'prefix') item.prefixes.splice(target.index, 1);
        else item.suffixes.splice(target.index, 1);
      }
      return {
        item,
        rngState: cur,
        log: removedRecords.length > 0 ? [{ type: 'removed', currencyKey, modId: removedRecords[0].modId, count: removedRecords.length }] : [],
        addedUids: [],
        changedUids: [],
        consumedOmens: rem.appliedOmens,
        historyPayload: {
          kind: 'currency',
          currencyKey,
          omensUsed: rem.appliedOmens.length > 0 ? rem.appliedOmens : undefined,
          added: [],
          removed: removedRecords,
          rerolled: [],
        },
      };
    }

    case 'divine': {
      const changedUids: string[] = [];
      const rerolled: HistoryRerollRecord[] = [];

      if (activeOmens.includes('blessed')) {
        // Omen of the Blessed: reroll IMPLICIT modifiers ONLY
        for (const roll of item.implicits) {
          const def = ctx.implicitMods?.[roll.modId];
          if (!hasMutableRange(def)) continue;
          const beforeValues = [...roll.values];
          const rolled = rollModValues(cur, def!);
          roll.values = rolled.values;
          cur = rolled.state;
          if (!valuesEqual(beforeValues, roll.values)) {
            changedUids.push(roll.uid);
            rerolled.push({ modId: roll.modId, beforeValues, afterValues: [...roll.values] });
          }
        }
        return {
          item,
          rngState: cur,
          log: [{ type: 'rerolled', currencyKey, count: changedUids.length }],
          addedUids: [],
          changedUids,
          consumedOmens,
          historyPayload: {
            kind: 'currency',
            currencyKey,
            omensUsed: consumedOmens.length > 0 ? consumedOmens : undefined,
            added: [],
            removed: [],
            rerolled,
          },
        };
      }

      // Standard Phase 1 rule: Explicit non-locked mods ONLY.
      for (const roll of [...item.prefixes, ...item.suffixes]) {
        if (isModLocked(roll)) continue;
        const def = fullMods[roll.modId];
        if (!hasMutableRange(def)) continue;
        const beforeValues = [...roll.values];
        const rolled = rollModValues(cur, def);
        roll.values = rolled.values;
        cur = rolled.state;
        if (!valuesEqual(beforeValues, roll.values)) {
          changedUids.push(roll.uid);
          rerolled.push({
            modId: roll.modId,
            beforeValues,
            afterValues: [...roll.values],
          });
        }
      }
      return {
        item,
        rngState: cur,
        log: [{ type: 'rerolled', currencyKey, count: changedUids.length }],
        addedUids: [],
        changedUids,
        consumedOmens,
        historyPayload: {
          kind: 'currency',
          currencyKey,
          added: [],
          removed: [],
          rerolled,
        },
      };
    }

    case 'fracturing': {
      const explicits = getAllExplicitRolls(item);
      const picked = pickUniform(cur, explicits);
      cur = picked.state;
      picked.item.roll.fractured = true;
      const fracRec = toRecord(picked.item.roll, picked.item.side);
      return {
        item,
        rngState: cur,
        log: [{ type: 'fractured', currencyKey, modId: picked.item.roll.modId }],
        addedUids: [],
        changedUids: [],
        consumedOmens,
        historyPayload: {
          kind: 'currency',
          currencyKey,
          added: [],
          removed: [],
          rerolled: [],
          fractured: { ...fracRec, locked: true },
        },
      };
    }

    case 'vaal': {
      item.corrupted = true;
      const noNothing = activeOmens.includes('corruption');
      const outcomes: Array<'nothing' | 'implicit' | 'reroll' | 'exceed'> = [];
      if (!noNothing) outcomes.push('nothing');

      const corruptedPool = computeCorruptedPool(item, ctx.base, ctx.corruptedMods, ctx.weightMode);
      const eligibleCorrupted = corruptedPool.candidates;
      if (eligibleCorrupted.length > 0) outcomes.push('implicit');
      if (getAllExplicitRolls(item).some((e) => !isModLocked(e.roll))) outcomes.push('reroll');

      const canExceedSocket = VAAL_EXCEED_SOCKET_CLASSES.has(ctx.base.classSlug);
      const canExceedQuality = VAAL_EXCEED_QUALITY_CLASSES.has(ctx.base.classSlug);
      if (canExceedSocket || canExceedQuality) outcomes.push('exceed');

      if (outcomes.length === 0) outcomes.push('nothing');

      const chosen = pickUniform(cur, outcomes);
      cur = chosen.state;

      if (chosen.item === 'exceed') {
        if (canExceedSocket) {
          const maxExceededSockets = Math.max(1, ctx.base.maxSockets || SOCKETS_BY_CLASS[ctx.base.classSlug] || 1) + 1;
          if (item.sockets < maxExceededSockets) {
            item.sockets += 1;
            item.socketedAugments = [...(item.socketedAugments ?? []), null];
          }
          return {
            item,
            rngState: cur,
            log: [{ type: 'corrupted-exceed-socket', currencyKey, count: item.sockets }],
            addedUids: [],
            changedUids: [],
            consumedOmens,
            historyPayload: {
              kind: 'currency',
              currencyKey,
              omensUsed: consumedOmens.length > 0 ? consumedOmens : undefined,
              added: [],
              removed: [],
              rerolled: [],
              corruptedOutcome: 'exceed-socket',
            },
          };
        }
        if (canExceedQuality) {
          const qRoll = nextInt(cur, 1, 23);
          cur = qRoll.state;
          item.quality = qRoll.value;
          return {
            item,
            rngState: cur,
            log: [{ type: 'corrupted-exceed-quality', currencyKey, count: item.quality }],
            addedUids: [],
            changedUids: [],
            consumedOmens,
            historyPayload: {
              kind: 'currency',
              currencyKey,
              omensUsed: consumedOmens.length > 0 ? consumedOmens : undefined,
              added: [],
              removed: [],
              rerolled: [],
              qualityValue: item.quality,
              corruptedOutcome: 'exceed-quality',
            },
          };
        }
      }

      if (chosen.item === 'implicit' && eligibleCorrupted.length > 0) {
        const impPick = pickWeighted(cur, eligibleCorrupted, (c) => c.weight);
        cur = impPick.state;
        const rolled = rollModValues(cur, impPick.item.mod);
        cur = rolled.state;
        const cRoll: ModRoll = {
          uid: nextUid('cimp'),
          modId: impPick.item.mod.id,
          values: rolled.values,
          fractured: false,
          favorite: false,
        };
        // PoE 2: Corrupted Enchantment is added WITHOUT removing natural item.implicits
        item.corruptedImplicits = [cRoll];
        return {
          item,
          rngState: cur,
          log: [{ type: 'corrupted-implicit', currencyKey, modId: impPick.item.mod.id }],
          addedUids: [],
          changedUids: [],
          consumedOmens,
          historyPayload: {
            kind: 'currency',
            currencyKey,
            omensUsed: consumedOmens.length > 0 ? consumedOmens : undefined,
            added: [toRecord(cRoll, 'corrupted')],
            removed: [],
            rerolled: [],
            corruptedOutcome: 'implicit',
          },
        };
      }

      if (chosen.item === 'reroll') {
        const removable = getAllExplicitRolls(item).filter((e) => !isModLocked(e.roll));
        const maxSwap = Math.min(3, removable.length);
        const countRoll = nextInt(cur, 1, maxSwap);
        cur = countRoll.state;
        const removedRecs: HistoryModRecord[] = [];
        const addedRecs: HistoryModRecord[] = [];
        for (let i = 0; i < countRoll.value; i++) {
          const curRem = getAllExplicitRolls(item).filter((e) => !isModLocked(e.roll));
          if (curRem.length === 0) break;
          const remPick = pickUniform(cur, curRem);
          cur = remPick.state;
          removedRecs.push(toRecord(remPick.item.roll, remPick.item.side));
          if (remPick.item.side === 'prefix') item.prefixes.splice(remPick.item.index, 1);
          else item.suffixes.splice(remPick.item.index, 1);
          const addRes = addRandomMod(item, ctx, cur, 0, item.rarity === 'magic' ? 'magic' : 'rare');
          cur = addRes.rngState;
          if (addRes.added && addRes.side) {
            addedRecs.push(toRecord(addRes.added, addRes.side, addRes.tier));
          }
        }
        return {
          item,
          rngState: cur,
          log: [{ type: 'corrupted-reroll', currencyKey, count: removedRecs.length }],
          addedUids: [],
          changedUids: [],
          consumedOmens,
          historyPayload: {
            kind: 'currency',
            currencyKey,
            omensUsed: consumedOmens.length > 0 ? consumedOmens : undefined,
            added: addedRecs,
            removed: removedRecs,
            rerolled: [],
            corruptedOutcome: 'reroll',
          },
        };
      }

      return {
        item,
        rngState: cur,
        log: [{ type: 'corrupted-nothing', currencyKey }],
        addedUids: [],
        changedUids: [],
        consumedOmens,
        historyPayload: {
          kind: 'currency',
          currencyKey,
          omensUsed: consumedOmens.length > 0 ? consumedOmens : undefined,
          added: [],
          removed: [],
          rerolled: [],
          corruptedOutcome: 'nothing',
        },
      };
    }

    case 'mirror': {
      const mirrorCopy = cloneItem(sourceItem);
      mirrorCopy.uid = nextUid('mirror');
      mirrorCopy.mirrored = true;
      return {
        item: cloneItem(sourceItem),
        mirrorCopy,
        rngState: cur,
        log: [{ type: 'mirrored', currencyKey }],
        addedUids: [],
        changedUids: [],
        consumedOmens: [],
        historyPayload: {
          kind: 'currency',
          currencyKey,
          added: [],
          removed: [],
          rerolled: [],
        },
      };
    }
  }
}
