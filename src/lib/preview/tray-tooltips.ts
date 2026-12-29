import type { TranslationKey } from '../../i18n/locales/en';
import type {
  BaseItem,
  Item,
  LeagueItemMeta,
  LocalizedText,
  ModDef,
  OmenMeta,
  StatIndex,
} from '../data/types';
import { matchesLeagueSlot } from '../engine/leagues';
import { resolveChaosRemovalTargets } from '../engine/omens';
import { hasMutableRange } from '../engine/currency';
import { renderModLines, renderModRangeText } from '../i18n-data/render';

export interface OmenLiveTargetNote {
  summaryKey: TranslationKey;
  summaryParams?: Record<string, string | number>;
  /** Exact targeted modifier text for deterministic Omens such as Whittling */
  targetModText?: LocalizedText;
}

/**
 * Resolves a live contextual note for a Ritual Omen against the current bench item
 * (e.g. naming the exact lowest-iLvl mod targeted by Omen of Whittling).
 */
export function resolveOmenLiveNote(
  omen: OmenMeta,
  item: Item | null,
  allMods: Record<string, ModDef> | null,
  implicitMods?: Record<string, ModDef> | null,
  statsEn?: StatIndex,
  statsEs?: StatIndex,
): OmenLiveTargetNote | null {
  if (!item || !allMods) return null;

  if (omen.key === 'whittling') {
    if (item.rarity !== 'rare') {
      return { summaryKey: 'tray.omens.live.requiresRare' };
    }
    const res = resolveChaosRemovalTargets(item, allMods, ['whittling']);
    if (res.targets.length === 0) {
      return { summaryKey: 'tray.omens.live.noTarget' };
    }
    const first = res.targets[0];
    const def = allMods[first.roll.uid] ?? allMods[first.roll.modId];
    const textEn = def
      ? statsEn
        ? renderModLines(first.roll, def, 'en', statsEn).join(' / ')
        : renderModRangeText(def, 'en')
      : first.roll.modId;
    const textEs = def
      ? statsEs
        ? renderModLines(first.roll, def, 'es', statsEs).join(' / ')
        : renderModRangeText(def, 'es')
      : first.roll.modId;

    if (res.isUniqueGuaranteed) {
      return {
        summaryKey: 'tray.omens.live.whittlingExact',
        summaryParams: { ilvl: res.minReqLevel ?? def?.reqLevel ?? 1 },
        targetModText: { en: textEn, es: textEs },
      };
    }
    return {
      summaryKey: 'tray.omens.live.whittlingTie',
      summaryParams: { count: res.targets.length, ilvl: res.minReqLevel ?? def?.reqLevel ?? 1 },
      targetModText: { en: textEn, es: textEs },
    };
  }

  if (
    omen.key === 'sinistral_erasure' ||
    omen.key === 'sinistral_annulment' ||
    omen.key === 'sinistral_crystallisation'
  ) {
    const count = item.prefixes.filter((r) => !r.fractured).length;
    return {
      summaryKey: 'tray.omens.live.targetsSide',
      summaryParams: { count, side: 'P' },
    };
  }

  if (
    omen.key === 'dextral_erasure' ||
    omen.key === 'dextral_annulment' ||
    omen.key === 'dextral_crystallisation'
  ) {
    const count = item.suffixes.filter((r) => !r.fractured).length;
    return {
      summaryKey: 'tray.omens.live.targetsSide',
      summaryParams: { count, side: 'S' },
    };
  }

  if (omen.key === 'blessed') {
    const mutable = item.implicits.filter((imp) => hasMutableRange(implicitMods?.[imp.modId])).length;
    return {
      summaryKey: 'tray.omens.live.blessedImplicits',
      summaryParams: { count: mutable },
    };
  }

  if (omen.key === 'corruption') {
    return { summaryKey: 'tray.omens.live.corruption' };
  }

  return null;
}

export interface LeagueItemClarityInfo {
  matchesCurrentBase: boolean;
  slotLabelKey: TranslationKey;
  actionSummaryKey: TranslationKey;
  minModLevel: number;
}

const SLOT_LABEL_KEYS: Record<string, TranslationKey> = {
  weapon: 'tray.leagues.slot.weapon',
  weapon_only: 'tray.leagues.slot.weaponOnly',
  armour: 'tray.leagues.slot.armour',
  armour_only: 'tray.leagues.slot.armourOnly',
  armour_belt: 'tray.leagues.slot.armourBelt',
  jewellery: 'tray.leagues.slot.jewellery',
  ring_amulet: 'tray.leagues.slot.ringAmulet',
  amulet_belt: 'tray.leagues.slot.amuletBelt',
  jewel: 'tray.leagues.slot.jewel',
};

const ACTION_SUMMARY_KEYS: Record<LeagueItemMeta['action'], TranslationKey> = {
  desecrate: 'tray.leagues.action.desecrate',
  forgemark: 'tray.leagues.action.forgemark',
  upgrade_tier: 'tray.leagues.action.upgradeTier',
  bloodvial: 'tray.leagues.action.bloodvial',
};

/**
 * Resolves human-readable accepted item classes, compatibility with the current base,
 * and exact action summary for every Well of Souls bone and Conquerors (CoW) item.
 */
export function resolveLeagueItemInfo(
  leagueItem: LeagueItemMeta,
  base: BaseItem | null,
): LeagueItemClarityInfo {
  return {
    matchesCurrentBase: base ? matchesLeagueSlot(base, leagueItem.targetSlot) : false,
    slotLabelKey: SLOT_LABEL_KEYS[leagueItem.targetSlot] ?? 'tray.leagues.slot.armour',
    actionSummaryKey: ACTION_SUMMARY_KEYS[leagueItem.action],
    minModLevel: leagueItem.minModLevel,
  };
}
