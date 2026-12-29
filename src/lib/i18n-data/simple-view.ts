import type { AugmentMeta, BaseItem, Item, ModDef, ModRoll, StatIndex } from '../data/types';
import { matchAugmentEffectForBase } from '../engine/augments-quality';
import type { LinePreview } from '../preview/risk';
import { renderModLines, renderStatValuesMap, type DataLang } from './render';

export type SimpleLineTone = 'normal' | 'desecrated' | 'conqueror' | 'cow-locked' | 'fractured';

export interface SimpleModLine {
  text: string;
  tone: SimpleLineTone;
}

export interface SimpleModLineEntry extends SimpleModLine {
  /** Roll UIDs that contributed to this aggregated Simple View line (used for risk/preview overlays) */
  sourceUids: string[];
}

const TONE_ORDER: SimpleLineTone[] = [
  'normal',
  'desecrated',
  'conqueror',
  'cow-locked',
  'fractured',
];

export function getSimpleLineTone(roll: ModRoll): SimpleLineTone {
  if (roll.conqueror && (roll.fractured || roll.forgemark)) return 'cow-locked';
  if (roll.fractured) return 'fractured';
  if (roll.desecrated) return 'desecrated';
  if (roll.conqueror) return 'conqueror';
  return 'normal';
}

/**
 * Pure aggregator for PoE 2's Simple tooltip view (no `Alt` held):
 * - Sums raw rolled values across explicit modifiers sharing the same `stat_id` BEFORE applying
 *   `index_handlers` (preserving exact decimal precision for per-minute/permyriad and min-max damage).
 * - Preserves visual origin boundaries so Fractured (gold), CoW/Forgemark (gold + red bar),
 *   Conqueror (red), and Desecrated (emerald) lines never silently merge into plain blue lines.
 * - Formats cleanly without `(min-max)` ranges or Tier/iLvl metadata in canonical PoE 2 stat order.
 */
export function buildSimpleExplicitLineEntries(
  item: Item,
  allMods: Record<string, ModDef>,
  statsIndex: StatIndex,
  lang: DataLang,
): SimpleModLineEntry[] {
  const rolls: ModRoll[] = [...item.prefixes, ...item.suffixes];
  if (rolls.length === 0) return [];

  const buckets = new Map<SimpleLineTone, ModRoll[]>();
  for (const roll of rolls) {
    const tone = getSimpleLineTone(roll);
    const list = buckets.get(tone);
    if (list) list.push(roll);
    else buckets.set(tone, [roll]);
  }

  const out: SimpleModLineEntry[] = [];

  for (const tone of TONE_ORDER) {
    const toneRolls = buckets.get(tone);
    if (!toneRolls || toneRolls.length === 0) continue;

    const summedStats = new Map<string, number>();
    const statContributors = new Map<string, Set<string>>();
    const fallbackRefs: Array<{ roll: ModRoll; def: ModDef }> = [];

    for (const roll of toneRolls) {
      const def = allMods[roll.modId];
      if (!def) {
        out.push({ text: roll.modId, tone, sourceUids: [roll.uid] });
        continue;
      }
      fallbackRefs.push({ roll, def });
      for (let i = 0; i < def.stats.length; i++) {
        const st = def.stats[i];
        const v = roll.values[i] ?? Math.round((st.min + st.max) / 2);
        summedStats.set(st.id, (summedStats.get(st.id) ?? 0) + v);
        let contributors = statContributors.get(st.id);
        if (!contributors) {
          contributors = new Set<string>();
          statContributors.set(st.id, contributors);
        }
        contributors.add(roll.uid);
      }
    }

    const { detailedLines, usedStatIds } = renderStatValuesMap(summedStats, statsIndex);
    for (const { text, statIds } of detailedLines) {
      const uids = new Set<string>();
      for (const sid of statIds) {
        const c = statContributors.get(sid);
        if (c) for (const uid of c) uids.add(uid);
      }
      out.push({ text, tone, sourceUids: [...uids] });
    }

    // Fallback for any stat IDs missing from statsIndex (e.g. class-specific mod.text-only stats)
    const emittedFallbackKeys = new Set<string>();
    for (const { def } of fallbackRefs) {
      const hasUncovered = def.stats.some((st) => !usedStatIds.has(st.id));
      if (!hasUncovered) continue;
      const key = def.stats.map((st) => st.id).join('|');
      if (emittedFallbackKeys.has(key)) continue;
      emittedFallbackKeys.add(key);

      const summedVals = def.stats.map(
        (st) => summedStats.get(st.id) ?? Math.round((st.min + st.max) / 2),
      );
      const uids = new Set<string>();
      for (const st of def.stats) {
        const c = statContributors.get(st.id);
        if (c) for (const uid of c) uids.add(uid);
      }
      const rendered = renderModLines({ values: summedVals }, def, lang, statsIndex);
      for (const text of rendered) {
        out.push({ text, tone, sourceUids: [...uids] });
      }
      def.stats.forEach((st) => usedStatIds.add(st.id));
    }
  }

  return out;
}

export function buildSimpleExplicitLines(
  item: Item,
  allMods: Record<string, ModDef>,
  statsIndex: StatIndex,
  lang: DataLang,
): SimpleModLine[] {
  return buildSimpleExplicitLineEntries(item, allMods, statsIndex, lang).map(({ text, tone }) => ({
    text,
    tone,
  }));
}

/**
 * Resolves the effective crafting risk/preview overlay for a Simple View line
 * backed by one or more contributing `ModRoll` UIDs.
 */
export function resolveSimpleLinePreview(
  sourceUids: string[],
  previewLines?: Record<string, LinePreview>,
): LinePreview | undefined {
  if (!previewLines || sourceUids.length === 0) return undefined;
  const previews = sourceUids
    .map((uid) => previewLines[uid])
    .filter((p): p is LinePreview => Boolean(p));
  if (previews.length === 0) return undefined;
  if (previews.length === 1) return previews[0];

  const removes = previews.filter(
    (p): p is Extract<LinePreview, { kind: 'remove' }> => p.kind === 'remove',
  );
  if (removes.length > 0) {
    const guaranteed = removes.find((r) => r.guaranteed);
    if (guaranteed) return guaranteed;
    const combinedP = Math.min(
      1,
      removes.reduce((sum, r) => sum + r.p, 0),
    );
    return {
      kind: 'remove',
      p: combinedP,
      whittlingTie: removes.some((r) => r.whittlingTie),
    };
  }

  if (previews.some((p) => p.kind === 'vaal-risk')) {
    return { kind: 'vaal-risk' };
  }

  const forgemark = previews.find(
    (p): p is Extract<LinePreview, { kind: 'forgemark-target' }> => p.kind === 'forgemark-target',
  );
  if (forgemark) return forgemark;

  const fractures = previews.filter(
    (p): p is Extract<LinePreview, { kind: 'fracture' }> => p.kind === 'fracture',
  );
  if (fractures.length > 0) {
    return {
      kind: 'fracture',
      p: Math.min(
        1,
        fractures.reduce((sum, f) => sum + f.p, 0),
      ),
    };
  }

  const rerolls = previews.filter(
    (p): p is Extract<LinePreview, { kind: 'reroll' }> => p.kind === 'reroll',
  );
  if (rerolls.length > 0) {
    return {
      kind: 'reroll',
      pChange: Math.max(...rerolls.map((r) => r.pChange)),
    };
  }

  const protectedList = previews.filter(
    (p): p is Extract<LinePreview, { kind: 'protected' }> => p.kind === 'protected',
  );
  if (protectedList.length === previews.length) {
    return {
      kind: 'protected',
      byOmen: protectedList.some((p) => p.byOmen),
    };
  }

  return previews[0];
}

/**
 * Pure aggregator for socketed Rune / Soul Core lines in Simple view:
 * combines identical single-number rune effects (e.g. `16%` + `14%` -> `30% increased Physical Damage`)
 * while preserving order and custom unmatched rune lines without ranges.
 */
export function buildSimpleRuneLines(
  item: Item,
  base: BaseItem,
  augmentsById: Map<string, AugmentMeta>,
  lang: DataLang,
): string[] {
  const rawLines: string[] = [];
  for (let i = 0; i < item.sockets; i++) {
    const id = item.socketedAugments?.[i];
    if (id) {
      const aug = augmentsById.get(id);
      if (!aug) continue;
      const eff = matchAugmentEffectForBase(aug, base);
      const lines = eff?.text[lang]?.length ? eff.text[lang] : eff?.text.en ?? [aug.name[lang]];
      rawLines.push(...lines);
    } else {
      const custom = item.customAugmentLines?.[i];
      if (custom) rawLines.push(custom);
    }
  }
  if (rawLines.length <= 1) return rawLines;

  // Group identical single-numeric-token rune lines (e.g. "+18% to Fire Resistance" x2 -> "+36% to Fire Resistance")
  const groups: Array<{ template: string; sum: number; hasPlus: boolean; isRaw: boolean; raw: string }> = [];
  const byTemplate = new Map<string, number>();

  for (const line of rawLines) {
    const matches = [...line.matchAll(/([+-]?\d+(?:\.\d+)?)/g)];
    if (matches.length !== 1) {
      groups.push({ template: '', sum: 0, hasPlus: false, isRaw: true, raw: line });
      continue;
    }
    const numStr = matches[0][1];
    const numVal = Number(numStr);
    const hasPlus = numStr.startsWith('+');
    const template = line.replace(/([+-]?\d+(?:\.\d+)?)/, '{0}');
    const existingIdx = byTemplate.get(template);
    if (existingIdx !== undefined) {
      groups[existingIdx].sum += numVal;
    } else {
      byTemplate.set(template, groups.length);
      groups.push({ template, sum: numVal, hasPlus, isRaw: false, raw: line });
    }
  }

  return groups.map((g) => {
    if (g.isRaw) return g.raw;
    const formattedNum = Number.isInteger(g.sum) ? String(g.sum) : g.sum.toFixed(2).replace(/\.?0+$/, '');
    const signed = g.hasPlus && g.sum >= 0 ? `+${formattedNum}` : formattedNum;
    return g.template.replace('{0}', signed);
  });
}
