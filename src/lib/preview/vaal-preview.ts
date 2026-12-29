import type { BaseItem, Item } from '../data/types';
import { getAllExplicitRolls, isModLocked } from '../engine/currency';
import {
  SOCKETS_BY_CLASS,
  VAAL_EXCEED_QUALITY_CLASSES,
  VAAL_EXCEED_SOCKET_CLASSES,
} from '../engine/currency-rules';
import type { Preview } from './risk';

export type VaalOutcomeId = 'nothing' | 'implicit' | 'reroll' | 'exceed';
export type VaalHoverOutcome = VaalOutcomeId | null;

export interface VaalOutcomeCardData {
  id: VaalOutcomeId;
  /** True when Omen of Corruption eliminates the 'nothing' outcome */
  disabledByOmen: boolean;
  /** Whether this outcome can currently occur on this item/base */
  applicable: boolean;
  /** Dynamic badge/metric data per card */
  enchantEligibleCount?: number;
  atRiskModCount?: number;
  protectedModCount?: number;
  exceedMode?: 'socket' | 'quality' | 'none';
  currentSockets?: number;
  nextSockets?: number;
  maxCorruptedSockets?: number;
  currentQuality?: number;
  maxCorruptedQuality?: number;
}

export interface VaalSplitModel {
  noNothing: boolean;
  exceedMode: 'socket' | 'quality' | 'none';
  cards: [
    VaalOutcomeCardData,
    VaalOutcomeCardData,
    VaalOutcomeCardData,
    VaalOutcomeCardData,
  ];
}

/**
 * Pure deterministic builder for the 4 Minimal Vaal Orb outcome cards.
 * Never invents percentages (every outcome remains "probability unpublished").
 */
export function buildVaalSplitModel(
  item: Item,
  base: BaseItem,
  preview: Preview,
): VaalSplitModel {
  const noNothing = Boolean(preview.terminal?.noNothing);
  const canExceedSocket = VAAL_EXCEED_SOCKET_CLASSES.has(base.classSlug);
  const canExceedQuality = VAAL_EXCEED_QUALITY_CLASSES.has(base.classSlug);
  const exceedMode: 'socket' | 'quality' | 'none' =
    preview.terminal?.exceedMode ??
    (canExceedSocket ? 'socket' : canExceedQuality ? 'quality' : 'none');

  const explicits = getAllExplicitRolls(item);
  const protectedModCount = explicits.filter((e) => isModLocked(e.roll)).length;
  const atRiskModCount = explicits.length - protectedModCount;
  const enchantEligibleCount = preview.corruptedPool?.candidates.length ?? 0;

  const maxNormalSockets = Math.max(
    0,
    base.maxSockets || SOCKETS_BY_CLASS[base.classSlug] || 0,
  );
  const maxCorruptedSockets = maxNormalSockets > 0 ? maxNormalSockets + 1 : 0;
  const currentSockets = item.sockets;
  const nextSockets =
    exceedMode === 'socket' && maxCorruptedSockets > 0
      ? Math.min(maxCorruptedSockets, currentSockets + 1)
      : currentSockets;

  const nothingCard: VaalOutcomeCardData = {
    id: 'nothing',
    disabledByOmen: noNothing,
    applicable: !noNothing,
  };

  const implicitCard: VaalOutcomeCardData = {
    id: 'implicit',
    disabledByOmen: false,
    applicable: enchantEligibleCount > 0,
    enchantEligibleCount,
  };

  const rerollCard: VaalOutcomeCardData = {
    id: 'reroll',
    disabledByOmen: false,
    applicable: atRiskModCount > 0,
    atRiskModCount,
    protectedModCount,
  };

  const exceedCard: VaalOutcomeCardData = {
    id: 'exceed',
    disabledByOmen: false,
    applicable: exceedMode !== 'none',
    exceedMode,
    currentSockets,
    nextSockets,
    maxCorruptedSockets,
    currentQuality: item.quality,
    maxCorruptedQuality: 23,
  };

  return {
    noNothing,
    exceedMode,
    cards: [nothingCard, implicitCard, rerollCard, exceedCard],
  };
}
