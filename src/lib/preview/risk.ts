import type { TranslationKey } from '../../i18n/locales/en';
import type {
  AffixSide,
  BenchTool,
  CurrencyKey,
  Item,
  ModDef,
  OmenKey,
  ReasonKey,
} from '../data/types';
import {
  CURRENCY_MIN_MOD_LEVEL,
  VAAL_EXCEED_QUALITY_CLASSES,
  VAAL_EXCEED_SOCKET_CLASSES,
  VAAL_OUTCOMES,
  type VaalOutcomeSpec,
} from '../engine/currency-rules';
import { canApply, getAllExplicitRolls, hasMutableRange, isModLocked, type CraftContext } from '../engine/currency';
import {
  collectItemExplicitModTags,
  getRelevantOmensForBone,
  getRelevantOmensForCurrency,
  getRestrictedSideFromOmens,
  resolveAnnulRemovalTargets,
  resolveChaosRemovalTargets,
  resolveEssenceRemovalTargets,
} from '../engine/omens';
import { canApplyEssence } from '../engine/essences';
import { canApplyQualityCurrency, canSocketAugment } from '../engine/augments-quality';
import { canApplyBone, canApplyConquerorItem } from '../engine/leagues';
import {
  computeCorruptedPool,
  computeModPool,
  type CorruptedPoolResult,
  type EligiblePoolResult,
} from '../engine/pool';

export type LinePreview =
  | { kind: 'remove'; p: number; guaranteed?: boolean; whittlingTie?: boolean }
  | { kind: 'vaal-risk' }
  | { kind: 'protected'; byOmen?: boolean }
  | { kind: 'reroll'; pChange: number }
  | { kind: 'fracture'; p: number }
  | { kind: 'forgemark-target'; label: string };

export interface OpenSlotPreview {
  side: AffixSide;
  index: number;
  p: number;
}

export interface FavoriteRisk {
  uid: string;
  modId: string;
  pLoseOrAlter: number | 'unknown';
}

export interface GhostModPreview {
  side: AffixSide;
  mod: ModDef;
  tier?: number;
  source: 'essence' | 'desecrate';
}

export interface Preview {
  legal: boolean;
  reason?: ReasonKey;
  currencyKey?: CurrencyKey;
  tool: BenchTool;
  lines: Record<string, LinePreview>;
  implicitLines?: Record<string, LinePreview>;
  openSlots: OpenSlotPreview[];
  pool?: EligiblePoolResult;
  corruptedPool?: CorruptedPoolResult;
  favorites: FavoriteRisk[];
  terminal?: {
    outcomes: readonly VaalOutcomeSpec[];
    noNothing?: boolean;
    exceedMode?: 'socket' | 'quality' | 'none';
  };
  alchemyFromMagic?: boolean;
  chaosFullAffixNote?: boolean;
  vaalFullAffixNote?: boolean;
  minModLevel?: number;
  activeOmensApplied?: OmenKey[];
  ghostMod?: GhostModPreview;
  isDesecratePreview?: boolean;
  socketHighlight?: boolean;
  whittlingMinLevel?: number;
}

function divineChangeProbability(mod: ModDef | undefined): number {
  if (!mod || !hasMutableRange(mod)) return 0;
  let combinations = 1;
  for (const s of mod.stats) {
    combinations *= Math.max(1, s.max - s.min + 1);
  }
  if (combinations <= 1) return 0;
  return 1 - 1 / combinations;
}

function buildOpenSlots(
  item: Item,
  pool: EligiblePoolResult,
  capMode: 'magic' | 'rare',
): OpenSlotPreview[] {
  const maxP = capMode === 'magic' ? 1 : item.affixLimits.prefix;
  const maxS = capMode === 'magic' ? 1 : item.affixLimits.suffix;

  const openP = Math.max(0, maxP - item.prefixes.length);
  const openS = Math.max(0, maxS - item.suffixes.length);

  let pPrefixSide = 0;
  let pSuffixSide = 0;
  for (const c of pool.candidates) {
    if (c.side === 'prefix') pPrefixSide += c.probability;
    else pSuffixSide += c.probability;
  }

  const slots: OpenSlotPreview[] = [];
  if (openP > 0 && pPrefixSide > 0) {
    for (let i = item.prefixes.length; i < maxP; i++) {
      slots.push({ side: 'prefix', index: i, p: pPrefixSide / openP });
    }
  }
  if (openS > 0 && pSuffixSide > 0) {
    for (let i = item.suffixes.length; i < maxS; i++) {
      slots.push({ side: 'suffix', index: i, p: pSuffixSide / openS });
    }
  }
  return slots;
}

/**
 * Deterministic risk & outcome preview engine — NEVER uses RNG.
 */
export function previewCurrency(item: Item, currencyKey: CurrencyKey, ctx: CraftContext): Preview {
  const tool: BenchTool = { kind: 'orb', key: currencyKey };
  const check = canApply(item, currencyKey, ctx);
  const activeOmens = ctx.activeOmens ?? [];
  const relevantOmens = getRelevantOmensForCurrency(activeOmens, currencyKey);

  if (!check.ok) {
    return {
      legal: false,
      reason: check.reason,
      currencyKey,
      tool,
      lines: {},
      openSlots: [],
      favorites: [],
      activeOmensApplied: relevantOmens,
    };
  }

  const minModLevel = CURRENCY_MIN_MOD_LEVEL[currencyKey];
  const fullMods = { ...(ctx.allMods ?? ctx.mods), ...ctx.mods };
  const explicits = getAllExplicitRolls(item);
  const lines: Record<string, LinePreview> = {};
  let implicitLines: Record<string, LinePreview> | undefined;
  const favorites: FavoriteRisk[] = [];
  let openSlots: OpenSlotPreview[] = [];
  let pool: EligiblePoolResult | undefined;

  switch (currencyKey) {
    case 'transmutation':
    case 'transmutation_greater':
    case 'transmutation_perfect':
    case 'augmentation':
    case 'augmentation_greater':
    case 'augmentation_perfect': {
      pool = computeModPool(item, ctx.base, ctx.mods, {
        minModLevel,
        weightMode: ctx.weightMode,
        capMode: 'magic',
      });
      openSlots = buildOpenSlots(item, pool, 'magic');
      break;
    }

    case 'regal':
    case 'regal_greater':
    case 'regal_perfect': {
      const side = getRestrictedSideFromOmens(activeOmens, 'sinistral_coronation', 'dextral_coronation') ?? undefined;
      const requiredAnyModTag = activeOmens.includes('homogenising_coronation')
        ? collectItemExplicitModTags(item, fullMods)
        : undefined;
      pool = computeModPool(item, ctx.base, ctx.mods, {
        side,
        minModLevel,
        weightMode: ctx.weightMode,
        requiredAnyModTag: requiredAnyModTag && requiredAnyModTag.size > 0 ? requiredAnyModTag : undefined,
        capMode: 'rare',
      });
      openSlots = buildOpenSlots(item, pool, 'rare');
      break;
    }

    case 'alchemy': {
      const fromMagic = item.rarity === 'magic';
      if (fromMagic) {
        for (const e of explicits) {
          lines[e.roll.uid] = { kind: 'remove', p: 1 };
          if (e.roll.favorite) {
            favorites.push({ uid: e.roll.uid, modId: e.roll.modId, pLoseOrAlter: 1 });
          }
        }
      }
      pool = computeModPool(
        { ...item, rarity: 'rare', prefixes: [], suffixes: [] },
        ctx.base,
        ctx.mods,
        { minModLevel: 0, weightMode: ctx.weightMode, capMode: 'rare' },
      );
      openSlots = buildOpenSlots({ ...item, rarity: 'rare', prefixes: [], suffixes: [] }, pool, 'rare');
      return {
        legal: true,
        currencyKey,
        tool,
        lines,
        openSlots,
        pool,
        favorites,
        alchemyFromMagic: fromMagic,
        activeOmensApplied: relevantOmens,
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
      pool = computeModPool(item, ctx.base, ctx.mods, {
        side,
        minModLevel,
        weightMode: ctx.weightMode,
        requiredAnyModTag: requiredAnyModTag && requiredAnyModTag.size > 0 ? requiredAnyModTag : undefined,
        catalystTagBoost,
        capMode: 'rare',
      });
      openSlots = buildOpenSlots(item, pool, 'rare');
      break;
    }

    case 'chaos':
    case 'chaos_greater':
    case 'chaos_perfect': {
      const rem = resolveChaosRemovalTargets(item, fullMods, activeOmens);
      const targetUids = new Set(rem.targets.map((t) => t.roll.uid));
      const pRemove = rem.targets.length > 0 ? 1 / rem.targets.length : 0;

      for (const e of explicits) {
        if (isModLocked(e.roll)) {
          lines[e.roll.uid] = { kind: 'protected' };
        } else if (targetUids.has(e.roll.uid)) {
          const line: LinePreview = { kind: 'remove', p: pRemove };
          if (rem.isUniqueGuaranteed) line.guaranteed = true;
          if (rem.isWhittling && rem.targets.length > 1) line.whittlingTie = true;
          lines[e.roll.uid] = line;
          if (e.roll.favorite) {
            favorites.push({ uid: e.roll.uid, modId: e.roll.modId, pLoseOrAlter: pRemove });
          }
        } else {
          lines[e.roll.uid] = { kind: 'protected', byOmen: true };
        }
      }

      const removableSides = {
        prefix: rem.targets.some((t) => t.side === 'prefix'),
        suffix: rem.targets.some((t) => t.side === 'suffix'),
      };
      const guaranteedUid =
        rem.isUniqueGuaranteed && rem.targets.length === 1 ? rem.targets[0].roll.uid : undefined;
      pool = computeModPool(item, ctx.base, ctx.mods, {
        minModLevel,
        weightMode: ctx.weightMode,
        allowFullSideIfRemovable: true,
        removableSides,
        ignoreRollUid: guaranteedUid,
        capMode: 'rare',
      });
      const isFull =
        item.prefixes.length >= item.affixLimits.prefix &&
        item.suffixes.length >= item.affixLimits.suffix;
      openSlots = buildOpenSlots(item, pool, 'rare');
      return {
        legal: true,
        currencyKey,
        tool,
        lines,
        openSlots,
        pool,
        favorites,
        chaosFullAffixNote: isFull,
        minModLevel: minModLevel > 0 ? minModLevel : undefined,
        activeOmensApplied: rem.appliedOmens,
        whittlingMinLevel: rem.isWhittling ? rem.minReqLevel : undefined,
      };
    }

    case 'annulment': {
      const rem = resolveAnnulRemovalTargets(item, activeOmens);
      const targetUids = new Set(rem.targets.map((t) => t.roll.uid));
      const pRemove = rem.targets.length > 0 ? Math.min(1, rem.removeCount / rem.targets.length) : 0;
      for (const e of explicits) {
        if (isModLocked(e.roll)) {
          lines[e.roll.uid] = { kind: 'protected' };
        } else if (targetUids.has(e.roll.uid)) {
          const line: LinePreview = { kind: 'remove', p: pRemove };
          if (pRemove >= 0.999) line.guaranteed = true;
          lines[e.roll.uid] = line;
          if (e.roll.favorite) {
            favorites.push({ uid: e.roll.uid, modId: e.roll.modId, pLoseOrAlter: pRemove });
          }
        } else {
          lines[e.roll.uid] = { kind: 'protected', byOmen: true };
        }
      }
      return {
        legal: true,
        currencyKey,
        tool,
        lines,
        openSlots: [],
        favorites,
        activeOmensApplied: rem.appliedOmens,
      };
    }

    case 'divine': {
      if (activeOmens.includes('blessed')) {
        implicitLines = {};
        for (const imp of item.implicits) {
          const pChange = divineChangeProbability(ctx.implicitMods?.[imp.modId]);
          if (pChange > 0) {
            implicitLines[imp.uid] = { kind: 'reroll', pChange };
          }
        }
        return {
          legal: true,
          currencyKey,
          tool,
          lines: {},
          implicitLines,
          openSlots: [],
          favorites: [],
          activeOmensApplied: ['blessed'],
        };
      }

      // Standard Phase 1 rule: explicit non-locked mods only
      for (const e of explicits) {
        if (isModLocked(e.roll)) {
          lines[e.roll.uid] = { kind: 'protected' };
          continue;
        }
        const pChange = divineChangeProbability(fullMods[e.roll.modId]);
        if (pChange > 0) {
          lines[e.roll.uid] = { kind: 'reroll', pChange };
          if (e.roll.favorite) {
            favorites.push({ uid: e.roll.uid, modId: e.roll.modId, pLoseOrAlter: pChange });
          }
        }
      }
      break;
    }

    case 'fracturing': {
      const pLock = 1 / explicits.length;
      for (const e of explicits) {
        lines[e.roll.uid] = { kind: 'fracture', p: pLock };
      }
      break;
    }

    case 'vaal': {
      const noNothing = activeOmens.includes('corruption');
      const canExceedSocket = VAAL_EXCEED_SOCKET_CLASSES.has(ctx.base.classSlug);
      const canExceedQuality = VAAL_EXCEED_QUALITY_CLASSES.has(ctx.base.classSlug);
      const exceedMode: 'socket' | 'quality' | 'none' = canExceedSocket
        ? 'socket'
        : canExceedQuality
        ? 'quality'
        : 'none';

      const outcomes = VAAL_OUTCOMES.filter((o) => {
        if (noNothing && o.id === 'nothing') return false;
        if (o.id === 'exceed' && exceedMode === 'none') return false;
        return true;
      });

      const removableSides = {
        prefix: item.prefixes.some((r) => !isModLocked(r)),
        suffix: item.suffixes.some((r) => !isModLocked(r)),
      };

      for (const e of explicits) {
        if (isModLocked(e.roll)) {
          lines[e.roll.uid] = { kind: 'protected' };
        } else {
          lines[e.roll.uid] = { kind: 'vaal-risk' };
          if (e.roll.favorite) {
            favorites.push({ uid: e.roll.uid, modId: e.roll.modId, pLoseOrAlter: 'unknown' });
          }
        }
      }

      const corruptedPool = computeCorruptedPool(item, ctx.base, ctx.corruptedMods, ctx.weightMode);
      pool = computeModPool(item, ctx.base, ctx.mods, {
        minModLevel: 0,
        weightMode: ctx.weightMode,
        allowFullSideIfRemovable: true,
        removableSides,
        capMode: item.rarity === 'magic' ? 'magic' : 'rare',
      });
      const isFull =
        item.prefixes.length >= item.affixLimits.prefix &&
        item.suffixes.length >= item.affixLimits.suffix;

      return {
        legal: true,
        currencyKey,
        tool,
        lines,
        openSlots: [],
        pool,
        corruptedPool,
        favorites,
        vaalFullAffixNote: isFull && (removableSides.prefix || removableSides.suffix),
        terminal: { outcomes, noNothing, exceedMode },
        activeOmensApplied: relevantOmens,
      };
    }

    case 'mirror':
      break;
  }

  return {
    legal: true,
    currencyKey,
    tool,
    lines,
    implicitLines,
    openSlots,
    pool,
    favorites,
    minModLevel: minModLevel > 0 ? minModLevel : undefined,
    activeOmensApplied: relevantOmens,
  };
}

/**
 * Unified deterministic preview dispatcher for ALL Phase 1 & Phase 2 tools.
 */
export function previewTool(item: Item, tool: BenchTool, ctx: CraftContext): Preview {
  if (tool.kind === 'orb') {
    return previewCurrency(item, tool.key, ctx);
  }

  if (tool.kind === 'essence') {
    const essence = ctx.phase2?.essences.find((e) => e.key === tool.key);
    if (!essence) {
      return { legal: false, reason: 'reason.essenceIncompatible', tool, lines: {}, openSlots: [], favorites: [] };
    }
    const check = canApplyEssence(item, essence, ctx);
    if (!check.ok) {
      return { legal: false, reason: check.reason, tool, lines: {}, openSlots: [], favorites: [] };
    }

    const lines: Record<string, LinePreview> = {};
    const favorites: FavoriteRisk[] = [];
    if (essence.mode === 'reroll_rare') {
      const rem = resolveEssenceRemovalTargets(item, ctx.activeOmens ?? []);
      const targetUids = new Set(rem.targets.map((t) => t.roll.uid));
      const pRemove = rem.targets.length > 0 ? 1 / rem.targets.length : 0;
      for (const e of getAllExplicitRolls(item)) {
        if (isModLocked(e.roll)) {
          lines[e.roll.uid] = { kind: 'protected' };
        } else if (targetUids.has(e.roll.uid)) {
          lines[e.roll.uid] = {
            kind: 'remove',
            p: pRemove,
            guaranteed: rem.isUniqueGuaranteed,
          };
          if (e.roll.favorite) {
            favorites.push({ uid: e.roll.uid, modId: e.roll.modId, pLoseOrAlter: pRemove });
          }
        } else {
          lines[e.roll.uid] = { kind: 'protected', byOmen: true };
        }
      }
    }

    return {
      legal: true,
      tool,
      lines,
      openSlots: [],
      favorites,
      activeOmensApplied: check.activeOmens,
      ghostMod: {
        side: check.resolved.side,
        mod: check.resolved.mod,
        tier: check.resolved.tier,
        source: 'essence',
      },
    };
  }

  if (tool.kind === 'quality') {
    const qMeta = ctx.phase2?.qualityCurrencies.find((q) => q.key === tool.key);
    if (!qMeta) {
      return { legal: false, reason: 'reason.wrongItemClass', tool, lines: {}, openSlots: [], favorites: [] };
    }
    const check = canApplyQualityCurrency(item, qMeta, ctx.base);
    if (!check.ok) {
      return { legal: false, reason: check.reason, tool, lines: {}, openSlots: [], favorites: [] };
    }
    return {
      legal: true,
      tool,
      lines: {},
      openSlots: [],
      favorites: [],
      socketHighlight: qMeta.kind === 'artificer',
    };
  }

  if (tool.kind === 'augment') {
    const aug = ctx.phase2?.augments.find((a) => a.id === tool.id);
    if (!aug) {
      return { legal: false, reason: 'reason.augmentIncompatible', tool, lines: {}, openSlots: [], favorites: [] };
    }
    const check = canSocketAugment(item, aug, ctx.base);
    if (!check.ok) {
      return { legal: false, reason: check.reason, tool, lines: {}, openSlots: [], favorites: [] };
    }
    return {
      legal: true,
      tool,
      lines: {},
      openSlots: [],
      favorites: [],
      socketHighlight: true,
    };
  }

  // League items (Abyssal Bones & Conquerors Reforging)
  const li = ctx.phase2?.leagueItems.find((x) => x.key === tool.key);
  if (!li) {
    return { legal: false, reason: 'reason.wrongItemClass', tool, lines: {}, openSlots: [], favorites: [] };
  }

  if (li.action === 'desecrate') {
    const check = canApplyBone(item, li, ctx);
    if (!check.ok) {
      return { legal: false, reason: check.reason, tool, lines: {}, openSlots: [], favorites: [] };
    }
    const lines: Record<string, LinePreview> = {};
    const favorites: FavoriteRisk[] = [];
    const overwriteUid = check.willOverwriteDesecrated?.uid;

    if (check.willRemoveFirst || overwriteUid) {
      const restrictedSide = getRestrictedSideFromOmens(
        check.activeOmens,
        'sinistral_necromancy',
        'dextral_necromancy',
      );
      const pool = check.willRemoveFirst
        ? getAllExplicitRolls(item).filter(
            (e) =>
              !isModLocked(e.roll) &&
              (!overwriteUid || e.roll.uid !== overwriteUid) &&
              (!restrictedSide || e.side === restrictedSide),
          )
        : [];
      const targetPool =
        check.willRemoveFirst && pool.length === 0
          ? getAllExplicitRolls(item).filter((e) => !isModLocked(e.roll))
          : pool;
      const p = targetPool.length > 0 ? 1 / targetPool.length : 0;
      const targetUids = new Set(targetPool.map((t) => t.roll.uid));

      for (const e of getAllExplicitRolls(item)) {
        if (isModLocked(e.roll)) {
          lines[e.roll.uid] = { kind: 'protected' };
        } else if (overwriteUid && e.roll.uid === overwriteUid) {
          lines[e.roll.uid] = { kind: 'remove', p: 1, guaranteed: true };
          if (e.roll.favorite) {
            favorites.push({ uid: e.roll.uid, modId: e.roll.modId, pLoseOrAlter: 1 });
          }
        } else if (targetUids.has(e.roll.uid)) {
          lines[e.roll.uid] = { kind: 'remove', p, guaranteed: targetPool.length === 1 };
          if (e.roll.favorite) {
            favorites.push({ uid: e.roll.uid, modId: e.roll.modId, pLoseOrAlter: p });
          }
        } else {
          lines[e.roll.uid] = { kind: 'protected', byOmen: true };
        }
      }
    }
    const openSlots: OpenSlotPreview[] = [];
    const restrictedSide = getRestrictedSideFromOmens(
      check.activeOmens,
      'sinistral_necromancy',
      'dextral_necromancy',
    );
    if (!restrictedSide || restrictedSide === 'prefix') {
      for (let i = item.prefixes.length; i < item.affixLimits.prefix; i++) {
        openSlots.push({ side: 'prefix', index: i, p: 0.5 });
      }
    }
    if (!restrictedSide || restrictedSide === 'suffix') {
      for (let i = item.suffixes.length; i < item.affixLimits.suffix; i++) {
        openSlots.push({ side: 'suffix', index: i, p: 0.5 });
      }
    }
    return {
      legal: true,
      tool,
      lines,
      openSlots,
      favorites,
      isDesecratePreview: true,
      activeOmensApplied: getRelevantOmensForBone(ctx.activeOmens ?? []),
    };
  }

  // Conquerors Forgemark / Upgrade Tier / Bloodvial
  const check = canApplyConquerorItem(item, li, ctx);
  if (!check.ok) {
    return { legal: false, reason: check.reason, tool, lines: {}, openSlots: [], favorites: [] };
  }
  const lines: Record<string, LinePreview> = {};
  for (const t of check.targets) {
    lines[t.roll.uid] = { kind: 'forgemark-target', label: t.label };
  }
  for (const e of getAllExplicitRolls(item)) {
    if (isModLocked(e.roll)) lines[e.roll.uid] = { kind: 'protected' };
  }
  return {
    legal: true,
    tool,
    lines,
    openSlots: [],
    favorites: [],
  };
}

export type ActionRiskSeverity = 'none' | 'reroll' | 'replace' | 'remove' | 'terminal';

export interface ModRiskEntry {
  uid: string;
  modId: string;
  side: AffixSide;
  probability: number | 'unknown';
  guaranteed: boolean;
  kind: 'remove' | 'replace' | 'reroll' | 'target';
}

export interface ActionRiskSummary {
  hasRisk: boolean;
  severity: ActionRiskSeverity;
  summaryKey: TranslationKey | null;
  summaryParams?: Record<string, string | number>;
  atRiskMods: ModRiskEntry[];
  protectedUids: string[];
  isGuaranteedSingle: boolean;
  isReplacement: boolean;
  maxProbability: number | 'unknown';
}

function fmtRiskPct(p: number): string {
  const val = p * 100;
  return val >= 10 ? `${Math.round(val)}%` : `${val.toFixed(1)}%`;
}

/**
 * Pure exhaustive pre-action risk analyzer for ALL crafting tools (orbs, essences,
 * Abyssal Well of Souls bones, Conquerors items) respecting Fractured locks and active Omens.
 */
export function getActionRiskSummary(
  item: Item,
  tool: BenchTool,
  ctx: CraftContext,
  precomputed?: Preview | null,
): ActionRiskSummary {
  const preview = precomputed ?? previewTool(item, tool, ctx);
  const empty: ActionRiskSummary = {
    hasRisk: false,
    severity: 'none',
    summaryKey: null,
    atRiskMods: [],
    protectedUids: [],
    isGuaranteedSingle: false,
    isReplacement: false,
    maxProbability: 0,
  };
  if (!preview.legal) return empty;

  const explicits = getAllExplicitRolls(item);
  const protectedUids: string[] = [];
  const atRiskMods: ModRiskEntry[] = [];

  for (const e of explicits) {
    const lp = preview.lines[e.roll.uid];
    if (!lp) continue;
    if (lp.kind === 'protected') {
      protectedUids.push(e.roll.uid);
    } else if (lp.kind === 'remove') {
      const isReplace =
        (tool.kind === 'orb' && (tool.key.startsWith('chaos') || tool.key === 'alchemy')) ||
        tool.kind === 'essence' ||
        tool.kind === 'league';
      atRiskMods.push({
        uid: e.roll.uid,
        modId: e.roll.modId,
        side: e.side,
        probability: lp.p,
        guaranteed: Boolean(lp.guaranteed) || lp.p >= 0.999,
        kind: isReplace ? 'replace' : 'remove',
      });
    } else if (lp.kind === 'reroll') {
      atRiskMods.push({
        uid: e.roll.uid,
        modId: e.roll.modId,
        side: e.side,
        probability: lp.pChange,
        guaranteed: false,
        kind: 'reroll',
      });
    } else if (lp.kind === 'forgemark-target') {
      atRiskMods.push({
        uid: e.roll.uid,
        modId: e.roll.modId,
        side: e.side,
        probability: 1,
        guaranteed: true,
        kind: 'target',
      });
    }
  }

  if (preview.terminal) {
    for (const e of explicits) {
      if (!isModLocked(e.roll)) {
        atRiskMods.push({
          uid: e.roll.uid,
          modId: e.roll.modId,
          side: e.side,
          probability: 'unknown',
          guaranteed: false,
          kind: 'replace',
        });
      }
    }
    return {
      hasRisk: true,
      severity: 'terminal',
      summaryKey: 'risk.action.vaal',
      atRiskMods,
      protectedUids,
      isGuaranteedSingle: false,
      isReplacement: true,
      maxProbability: 'unknown',
    };
  }

  if (atRiskMods.length === 0) return empty;

  const firstKind = atRiskMods[0].kind;
  const maxProb = atRiskMods.reduce<number>(
    (acc, r) => (typeof r.probability === 'number' ? Math.max(acc, r.probability) : acc),
    0,
  );

  if (firstKind === 'target') {
    const li = tool.kind === 'league' ? ctx.phase2?.leagueItems.find((x) => x.key === tool.key) : null;
    const isUpgrade = li?.action === 'upgrade_tier';
    return {
      hasRisk: true,
      severity: 'replace',
      summaryKey: isUpgrade ? 'risk.action.upgradeTarget' : 'risk.action.replaceTarget',
      summaryParams: { count: atRiskMods.length },
      atRiskMods,
      protectedUids,
      isGuaranteedSingle: true,
      isReplacement: true,
      maxProbability: 1,
    };
  }

  if (firstKind === 'reroll') {
    return {
      hasRisk: true,
      severity: 'reroll',
      summaryKey: 'risk.action.rerollValues',
      summaryParams: { count: atRiskMods.length },
      atRiskMods,
      protectedUids,
      isGuaranteedSingle: false,
      isReplacement: false,
      maxProbability: maxProb,
    };
  }

  const isReplacement = firstKind === 'replace';
  const allGuaranteed = atRiskMods.every((m) => m.guaranteed);
  const guaranteedSingle = atRiskMods.length === 1 && allGuaranteed;

  let summaryKey: TranslationKey;
  let summaryParams: Record<string, string | number> | undefined;

  if (guaranteedSingle) {
    summaryKey = isReplacement ? 'risk.action.replaceGuaranteed' : 'risk.action.removeGuaranteed';
    summaryParams = { pct: '100%' };
  } else if (allGuaranteed && atRiskMods.length > 1) {
    summaryKey = isReplacement ? 'risk.action.replaceAll' : 'risk.action.removeMultiple';
    summaryParams = { count: atRiskMods.length, pct: '100%' };
  } else {
    const pctStr = fmtRiskPct(maxProb);
    summaryKey = isReplacement ? 'risk.action.replaceRandom' : 'risk.action.removeRandom';
    summaryParams = { count: atRiskMods.length, pct: pctStr };
  }

  return {
    hasRisk: true,
    severity: isReplacement ? 'replace' : 'remove',
    summaryKey,
    summaryParams,
    atRiskMods,
    protectedUids,
    isGuaranteedSingle: guaranteedSingle,
    isReplacement,
    maxProbability: maxProb,
  };
}
