import type {
  AugmentMeta,
  BaseItem,
  BenchTool,
  CurrencyMeta,
  EssenceMeta,
  Item,
  LeagueItemMeta,
  OmenMeta,
  QualityCurrencyMeta,
  ReasonKey,
} from '../data/types';
import { canApplyQualityCurrency, canSocketAugment } from '../engine/augments-quality';
import { canApply, isModLocked, type CraftContext } from '../engine/currency';
import { canApplyEssence } from '../engine/essences';
import { canApplyBone, canApplyConquerorItem } from '../engine/leagues';

/**
 * Single source of truth for whether any BenchTool (Orb, Essence, Quality, Augment, League item)
 * can be applied to the current item — delegates 1:1 to the real crafting engine validators.
 */
export function canApplyCurrencyTool(
  item: Item | null,
  tool: BenchTool,
  ctx: CraftContext | null,
): { ok: true } | { ok: false; reason: ReasonKey } {
  if (!item || !ctx) return { ok: false, reason: 'reason.wrongItemClass' };
  switch (tool.kind) {
    case 'orb':
      return canApply(item, tool.key, ctx);
    case 'essence': {
      const ess = ctx.phase2?.essences.find((e) => e.key === tool.key);
      if (!ess) return { ok: false, reason: 'reason.essenceIncompatible' };
      const res = canApplyEssence(item, ess, ctx);
      return res.ok ? { ok: true } : res;
    }
    case 'quality': {
      const q = ctx.phase2?.qualityCurrencies.find((x) => x.key === tool.key);
      if (!q) return { ok: false, reason: 'reason.wrongItemClass' };
      return canApplyQualityCurrency(item, q, ctx.base);
    }
    case 'augment': {
      const aug = ctx.phase2?.augments.find((a) => a.id === tool.id);
      if (!aug) return { ok: false, reason: 'reason.augmentIncompatible' };
      const res = canSocketAugment(item, aug, ctx.base);
      return res.ok ? { ok: true } : res;
    }
    case 'league': {
      const li = ctx.phase2?.leagueItems.find((x) => x.key === tool.key);
      if (!li) return { ok: false, reason: 'reason.wrongItemClass' };
      if (li.action === 'desecrate') {
        const res = canApplyBone(item, li, ctx);
        return res.ok ? { ok: true } : res;
      }
      const res = canApplyConquerorItem(item, li, ctx);
      return res.ok ? { ok: true } : res;
    }
  }
}

/**
 * Pure usability check for Ritual Omens given the current item & base.
 * Used by CurrencyTray's "Usable only" filter.
 */
export function isOmenUsableOnItem(
  item: Item | null,
  omen: OmenMeta,
  ctx: CraftContext | null,
): boolean {
  if (!item || !ctx) return false;
  if (item.corrupted || item.mirrored) return false;

  const fullP = item.prefixes.length >= item.affixLimits.prefix;
  const fullS = item.suffixes.length >= item.affixLimits.suffix;
  const hasNonFracP = item.prefixes.some((r) => !isModLocked(r));
  const hasNonFracS = item.suffixes.some((r) => !isModLocked(r));
  const hasAnyNonFrac = hasNonFracP || hasNonFracS;

  switch (omen.group) {
    case 'alchemy':
      return item.rarity === 'normal' || item.rarity === 'magic';
    case 'regal':
      if (item.rarity !== 'magic') return false;
      if (omen.key === 'sinistral_coronation') return !fullP;
      if (omen.key === 'dextral_coronation') return !fullS;
      return true;
    case 'exalted':
      if (item.rarity !== 'rare') return false;
      if (omen.key === 'sinistral_exaltation') return !fullP;
      if (omen.key === 'dextral_exaltation') return !fullS;
      if (omen.key === 'catalysing_exaltation') return Boolean(item.catalystType && item.quality > 0);
      return !fullP || !fullS;
    case 'chaos':
      if (item.rarity !== 'rare' || !hasAnyNonFrac) return false;
      if (omen.key === 'sinistral_erasure') return hasNonFracP;
      if (omen.key === 'dextral_erasure') return hasNonFracS;
      return true;
    case 'annulment':
      if ((item.rarity !== 'magic' && item.rarity !== 'rare') || !hasAnyNonFrac) return false;
      if (omen.key === 'sinistral_annulment') return hasNonFracP;
      if (omen.key === 'dextral_annulment') return hasNonFracS;
      if (omen.key === 'omen_of_light') {
        return [...item.prefixes, ...item.suffixes].some((r) => !isModLocked(r) && Boolean(r.desecrated));
      }
      return true;
    case 'essence':
      if (item.rarity !== 'rare' || !hasAnyNonFrac) return false;
      if (omen.key === 'sinistral_crystallisation') return hasNonFracP;
      if (omen.key === 'dextral_crystallisation') return hasNonFracS;
      return true;
    case 'special':
      if (omen.key === 'blessed') {
        return item.implicits.length > 0;
      }
      // Omen of Corruption applies to Vaal Orb on any non-corrupted non-mirrored item
      return true;
    case 'abyssal':
      if (item.rarity !== 'rare') return false;
      // Check if at least one Abyssal bone matches this base class
      return (ctx.phase2?.leagueItems ?? []).some(
        (li) => li.action === 'desecrate' && canApplyBone(item, li, ctx).ok,
      );
    default:
      return true;
  }
}

export function isOrbUsableOnItem(
  item: Item | null,
  currency: CurrencyMeta,
  ctx: CraftContext | null,
): boolean {
  if (!item || !ctx) return false;
  return canApply(item, currency.key, ctx).ok;
}

export function isEssenceUsableOnItem(
  item: Item | null,
  essence: EssenceMeta,
  ctx: CraftContext | null,
): boolean {
  if (!item || !ctx) return false;
  return canApplyEssence(item, essence, ctx).ok;
}

export function isQualityUsableOnItem(
  item: Item | null,
  qMeta: QualityCurrencyMeta,
  base: BaseItem | null,
): boolean {
  if (!item || !base) return false;
  return canApplyQualityCurrency(item, qMeta, base).ok;
}

export function isAugmentUsableOnItem(
  item: Item | null,
  aug: AugmentMeta,
  base: BaseItem | null,
): boolean {
  if (!item || !base) return false;
  return canSocketAugment(item, aug, base).ok;
}

export function isLeagueItemUsableOnItem(
  item: Item | null,
  li: LeagueItemMeta,
  ctx: CraftContext | null,
): boolean {
  if (!item || !ctx) return false;
  if (li.action === 'desecrate') return canApplyBone(item, li, ctx).ok;
  return canApplyConquerorItem(item, li, ctx).ok;
}
