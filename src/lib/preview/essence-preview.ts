import type {
  AffixSide,
  BaseItem,
  EssenceMeta,
  Item,
  LocalizedText,
  ModDef,
  Phase2Data,
  StatIndex,
} from '../data/types';
import { resolveEssenceMod } from '../engine/essences';
import { renderModLines, renderModRangeText } from '../i18n-data/render';

export type EssenceConflictBehavior = 'none' | 'blocked_duplicate' | 'reroll_allows_replace';

export interface EssencePreviewForItem {
  essence: EssenceMeta;
  applicable: boolean;
  side: AffixSide | null;
  tier: number | null;
  totalTiers: number | null;
  mod: ModDef | null;
  /** Full modifier text with real ranges (newlines preserved for rich tooltips) */
  modText: LocalizedText;
  /** Compact single-line modifier text (newlines joined with ' / ') for CurrencyTray rows */
  compactModText: LocalizedText;
  tags: string[];
  hasGroupConflict: boolean;
  conflictingModText: LocalizedText | null;
  conflictBehavior: EssenceConflictBehavior;
}

function toCompactLine(raw: string): string {
  return raw
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
    .join(' / ');
}

/**
 * Pure deterministic Essence preview resolver against local RePoE data:
 * - Resolves the exact modifier, ranges, side, and tags an Essence grants for the equipped base class.
 * - Detects mod group/family conflicts with modifiers already present on the current item.
 * - Reports exact simulator behavior (`blocked_duplicate` for Magic->Rare, `reroll_allows_replace` for Perfect/Corrupted).
 */
export function resolveEssencePreviewForItem(
  essence: EssenceMeta,
  item: Item | null,
  base: BaseItem | null,
  classMods: Record<string, ModDef> | null,
  phase2: Phase2Data | null,
  opts?: {
    allMods?: Record<string, ModDef>;
    statsEn?: StatIndex;
    statsEs?: StatIndex;
  },
): EssencePreviewForItem {
  if (!base || !classMods) {
    return {
      essence,
      applicable: false,
      side: null,
      tier: null,
      totalTiers: null,
      mod: null,
      modText: { en: '', es: '' },
      compactModText: { en: '', es: '' },
      tags: [],
      hasGroupConflict: false,
      conflictingModText: null,
      conflictBehavior: 'none',
    };
  }

  const resolved = resolveEssenceMod(essence, base, classMods, phase2 ?? undefined);
  if (!resolved) {
    return {
      essence,
      applicable: false,
      side: null,
      tier: null,
      totalTiers: null,
      mod: null,
      modText: { en: '', es: '' },
      compactModText: { en: '', es: '' },
      tags: [],
      hasGroupConflict: false,
      conflictingModText: null,
      conflictBehavior: 'none',
    };
  }

  const textEn = renderModRangeText(resolved.mod, 'en');
  const textEs = renderModRangeText(resolved.mod, 'es');
  const modText: LocalizedText = { en: textEn, es: textEs };
  const compactModText: LocalizedText = {
    en: toCompactLine(textEn),
    es: toCompactLine(textEs),
  };

  const fullMods = {
    ...(opts?.allMods ?? {}),
    ...classMods,
    ...(phase2?.desecratedMods ?? {}),
    ...(phase2?.conquerorsMods ?? {}),
    ...(phase2?.essenceSpecialMods ?? {}),
  };

  let hasGroupConflict = false;
  let conflictingModText: LocalizedText | null = null;

  if (item) {
    const targetGroups = new Set(resolved.mod.groups);
    const existingRolls = [...item.prefixes, ...item.suffixes];
    for (const roll of existingRolls) {
      const def = fullMods[roll.modId];
      if (!def) continue;
      const sharesGroup = def.groups.some((g) => targetGroups.has(g));
      const sameFamilySameSide =
        def.side === resolved.side && def.family === resolved.mod.family;
      if (sharesGroup || sameFamilySameSide) {
        hasGroupConflict = true;
        const cEn = opts?.statsEn
          ? renderModLines(roll, def, 'en', opts.statsEn).join(' / ')
          : toCompactLine(renderModRangeText(def, 'en'));
        const cEs = opts?.statsEs
          ? renderModLines(roll, def, 'es', opts.statsEs).join(' / ')
          : toCompactLine(renderModRangeText(def, 'es'));
        conflictingModText = { en: cEn, es: cEs };
        break;
      }
    }
  }

  const conflictBehavior: EssenceConflictBehavior = !hasGroupConflict
    ? 'none'
    : essence.mode === 'upgrade_magic'
    ? 'blocked_duplicate'
    : 'reroll_allows_replace';

  return {
    essence,
    applicable: true,
    side: resolved.side,
    tier: resolved.tier,
    totalTiers: resolved.totalTiers,
    mod: resolved.mod,
    modText,
    compactModText,
    tags: [...resolved.mod.modTags],
    hasGroupConflict,
    conflictingModText,
    conflictBehavior,
  };
}

/**
 * Pure multi-field search matcher for `CurrencyTray -> Essences`:
 * matches Essence name (EN/ES), familyKey, tier, guaranteed modifier text (EN/ES),
 * side (`prefix`/`suffix`/`prefijo`/`sufijo`), and RePoE modifier tags.
 */
export function matchesEssenceSearch(
  preview: EssencePreviewForItem,
  rawQuery: string,
): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;

  const { essence } = preview;
  const sideKeywords =
    preview.side === 'prefix'
      ? 'prefix prefijo'
      : preview.side === 'suffix'
      ? 'suffix sufijo'
      : '';

  const haystack = [
    essence.name.en,
    essence.name.es,
    essence.familyKey,
    essence.tier,
    preview.modText.en,
    preview.modText.es,
    preview.mod?.family ?? '',
    sideKeywords,
    ...preview.tags,
  ]
    .join(' ')
    .toLowerCase();

  // Support multi-word queries (e.g. "fire res", "prefix life")
  const tokens = q.split(/\s+/).filter(Boolean);
  return tokens.every((tok) => haystack.includes(tok));
}
