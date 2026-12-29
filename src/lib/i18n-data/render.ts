import type { ModDef, ModRoll, StatCondition, StatIndex } from '../data/types';

export type DataLang = 'en' | 'es';

export function sanitizePoE2Text(raw: string): string {
  if (!raw) return '';
  let s = raw;
  s = s.replace(/<if:[^>]+>\{([^}]*)\}(?:<elif:[^>]+>\{[^}]*\})*(?:<else>\{[^}]*\})?/g, '$1');
  s = s.replace(
    /<\/?(?:if|elif|else|size|default|uniqueitem|rareitem|magicitem|normalitem|currencyitem|gemitem|corrupted|augmented|enchanted|whiteitem)[^>]*>/gi,
    '',
  );
  s = s.replace(/\[([^|\]]+)\|([^\]]+)\]/g, '$2');
  s = s.replace(/\[([^\]]+)\]/g, '$1');
  return s.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim();
}

function fmtDp(val: number, dp: number, trimTrailing: boolean): string {
  const fixed = val.toFixed(dp);
  if (!trimTrailing) return fixed;
  return fixed.replace(/\.?0+$/, '');
}

const KNOWN_HANDLERS: Record<string, (v: number) => number | string> = {
  negate: (v) => -v,
  negate_and_double: (v) => -v * 2,
  double: (v) => v * 2,
  add_one: (v) => v + 1,
  subtract_one: (v) => v - 1,
  times_twenty: (v) => v * 20,
  plus_two_hundred: (v) => v + 200,
  divide_by_two_0dp: (v) => Math.round(v / 2),
  divide_by_three: (v) => fmtDp(v / 3, 1, true),
  divide_by_four: (v) => fmtDp(v / 4, 1, true),
  divide_by_five: (v) => fmtDp(v / 5, 1, true),
  divide_by_ten_0dp: (v) => Math.round(v / 10),
  divide_by_ten_1dp: (v) => fmtDp(v / 10, 1, false),
  divide_by_ten_1dp_if_required: (v) => fmtDp(v / 10, 1, true),
  divide_by_fifteen_0dp: (v) => Math.round(v / 15),
  divide_by_twenty_then_double_0dp: (v) => Math.round((v / 20) * 2),
  divide_by_fifty: (v) => fmtDp(v / 50, 2, true),
  divide_by_one_hundred: (v) => fmtDp(v / 100, 2, true),
  divide_by_one_hundred_1dp: (v) => fmtDp(v / 100, 1, false),
  divide_by_one_hundred_2dp: (v) => fmtDp(v / 100, 2, false),
  divide_by_one_hundred_2dp_if_required: (v) => fmtDp(v / 100, 2, true),
  divide_by_one_hundred_and_negate: (v) => fmtDp(-v / 100, 2, true),
  per_minute_to_per_second: (v) => fmtDp(v / 60, 1, true),
  per_minute_to_per_second_0dp: (v) => Math.round(v / 60),
  per_minute_to_per_second_1dp: (v) => fmtDp(v / 60, 1, false),
  per_minute_to_per_second_2dp: (v) => fmtDp(v / 60, 2, false),
  per_minute_to_per_second_2dp_if_required: (v) => fmtDp(v / 60, 2, true),
  milliseconds_to_seconds: (v) => fmtDp(v / 1000, 2, true),
  milliseconds_to_seconds_0dp: (v) => Math.round(v / 1000),
  milliseconds_to_seconds_1dp: (v) => fmtDp(v / 1000, 1, false),
  milliseconds_to_seconds_2dp: (v) => fmtDp(v / 1000, 2, false),
  milliseconds_to_seconds_2dp_if_required: (v) => fmtDp(v / 1000, 2, true),
  deciseconds_to_seconds: (v) => fmtDp(v / 10, 1, true),
};

export function hasUnknownHandler(handlers: string[]): boolean {
  return handlers.some((h) => !(h in KNOWN_HANDLERS));
}

const INVERSE_HANDLERS: Record<string, (v: number) => number> = {
  negate: (v) => -v,
  negate_and_double: (v) => -v / 2,
  double: (v) => v / 2,
  add_one: (v) => v - 1,
  subtract_one: (v) => v + 1,
  times_twenty: (v) => v / 20,
  plus_two_hundred: (v) => v - 200,
  divide_by_two_0dp: (v) => v * 2,
  divide_by_three: (v) => v * 3,
  divide_by_four: (v) => v * 4,
  divide_by_five: (v) => v * 5,
  divide_by_ten_0dp: (v) => v * 10,
  divide_by_ten_1dp: (v) => v * 10,
  divide_by_ten_1dp_if_required: (v) => v * 10,
  divide_by_fifteen_0dp: (v) => v * 15,
  divide_by_twenty_then_double_0dp: (v) => v * 10,
  divide_by_fifty: (v) => v * 50,
  divide_by_one_hundred: (v) => v * 100,
  divide_by_one_hundred_1dp: (v) => v * 100,
  divide_by_one_hundred_2dp: (v) => v * 100,
  divide_by_one_hundred_2dp_if_required: (v) => v * 100,
  divide_by_one_hundred_and_negate: (v) => -v * 100,
  per_minute_to_per_second: (v) => v * 60,
  per_minute_to_per_second_0dp: (v) => v * 60,
  per_minute_to_per_second_1dp: (v) => v * 60,
  per_minute_to_per_second_2dp: (v) => v * 60,
  per_minute_to_per_second_2dp_if_required: (v) => v * 60,
  milliseconds_to_seconds: (v) => v * 1000,
  milliseconds_to_seconds_0dp: (v) => v * 1000,
  milliseconds_to_seconds_1dp: (v) => v * 1000,
  milliseconds_to_seconds_2dp: (v) => v * 1000,
  milliseconds_to_seconds_2dp_if_required: (v) => v * 1000,
  deciseconds_to_seconds: (v) => v * 10,
};

/**
 * Inverts a RePoE `index_handlers` pipeline (applied in reverse order) to recover
 * the raw integer stat value from a formatted display value (e.g. `4.4 -> 264`, `8.11 -> 811`).
 */
export function invertStatHandlers(displayVal: number, handlers: string[]): number {
  let cur = displayVal;
  for (let i = handlers.length - 1; i >= 0; i--) {
    const fn = INVERSE_HANDLERS[handlers[i]];
    if (fn) cur = fn(cur);
  }
  return Math.round(cur);
}

/**
 * Returns the maximum raw rounding tolerance for an inverted display value
 * (e.g., `per_minute_to_per_second` rounds to 1dp => ±0.05 * 60 = ±3 raw units).
 */
export function getInverseHandlerTolerance(handlers: string[]): number {
  let tol = 0;
  for (const h of handlers) {
    if (h.startsWith('per_minute_to_per_second_0dp')) tol = Math.max(tol, 30);
    else if (h.startsWith('per_minute_to_per_second')) tol = Math.max(tol, 4);
    else if (h.startsWith('milliseconds_to_seconds_0dp')) tol = Math.max(tol, 500);
    else if (h.startsWith('milliseconds_to_seconds_1dp')) tol = Math.max(tol, 55);
    else if (h.startsWith('milliseconds_to_seconds')) tol = Math.max(tol, 10);
    else if (h.startsWith('divide_by_one_hundred_1dp')) tol = Math.max(tol, 6);
    else if (h.startsWith('divide_by_one_hundred')) tol = Math.max(tol, 2);
    else if (h.startsWith('divide_by_fifty')) tol = Math.max(tol, 2);
    else if (h.startsWith('divide_by_ten_0dp') || h.startsWith('divide_by_twenty_then_double_0dp')) tol = Math.max(tol, 5);
    else if (h.startsWith('divide_by_ten') || h === 'deciseconds_to_seconds') tol = Math.max(tol, 1);
    else if (h.startsWith('divide_by_fifteen')) tol = Math.max(tol, 8);
    else if (h.startsWith('divide_by_five') || h.startsWith('divide_by_four') || h.startsWith('divide_by_three') || h.startsWith('divide_by_two')) tol = Math.max(tol, 2);
  }
  return tol;
}

/**
 * Resolves the `index_handlers` array for each stat of a `ModDef` using the active `StatIndex`.
 * Also handles fallback heuristics for known per-minute / permyriad stat IDs when missing from the index.
 */
export function getStatHandlersForMod(modDef: ModDef, statsIndex: StatIndex): string[][] {
  const result: string[][] = modDef.stats.map(() => []);
  const byId = new Map<string, number>();
  modDef.stats.forEach((st, idx) => byId.set(st.id, idx));

  const midVals = modDef.stats.map((st) => Math.round((st.min + st.max) / 2));

  for (const entry of Object.values(statsIndex)) {
    if (!entry.ids.every((id) => byId.has(id))) continue;
    const vals = entry.ids.map((id) => midVals[byId.get(id)!]);
    const variant = entry.variants.find((v) => matchesCondition(vals, v.condition)) ?? entry.variants[0];
    if (!variant) continue;
    for (let i = 0; i < entry.ids.length; i++) {
      const modIdx = byId.get(entry.ids[i])!;
      const h = variant.index_handlers[i];
      if (h && h.length > 0 && result[modIdx].length === 0) {
        result[modIdx] = [...h];
      }
    }
  }

  // Fallback for known scaled stat IDs if stat_translations didn't list them
  for (let i = 0; i < modDef.stats.length; i++) {
    if (result[i].length > 0) continue;
    const sid = modDef.stats[i].id;
    if (sid.endsWith('_per_minute')) result[i] = ['per_minute_to_per_second'];
    else if (sid.endsWith('_permyriad')) result[i] = ['divide_by_one_hundred'];
  }

  return result;
}

function applyHandlers(rawVal: number, handlers: string[]): { value: string; num: number } {
  let cur: number | string = rawVal;
  let numVal = rawVal;
  for (const h of handlers) {
    const fn = KNOWN_HANDLERS[h];
    if (!fn) continue;
    const baseNum = typeof cur === 'number' ? cur : Number(cur);
    const out = fn(baseNum);
    cur = out;
    numVal = typeof out === 'number' ? out : Number(out);
  }
  return {
    value: typeof cur === 'number' ? (Number.isInteger(cur) ? String(cur) : fmtDp(cur, 2, true)) : cur,
    num: numVal,
  };
}

function formatWithSpec(rawVal: number, format: string, handlers: string[]): string {
  const { value, num } = applyHandlers(rawVal, handlers);
  if (format === 'ignore') return '';
  if (format === '+#') {
    return num >= 0 ? `+${value}` : `${value}`;
  }
  return value;
}

function formatInlineRange(minVal: number, maxVal: number, handlers: string[]): string | null {
  if (minVal === maxVal) return null;
  const a = applyHandlers(minVal, handlers);
  const b = applyHandlers(maxVal, handlers);
  const lo = a.num <= b.num ? a.value : b.value;
  const hi = a.num <= b.num ? b.value : a.value;
  if (lo === hi) return null;
  return `(${lo}-${hi})`;
}

function matchesCondition(values: number[], conditions: StatCondition[]): boolean {
  for (let i = 0; i < conditions.length; i++) {
    const cond = conditions[i];
    const v = values[i] ?? 0;
    if (cond.min !== undefined && v < cond.min) return false;
    if (cond.max !== undefined && v > cond.max) return false;
  }
  return true;
}

function buildStatMap(
  modDef: ModDef,
  values: number[],
): Map<string, { val: number; min: number; max: number }> {
  const map = new Map<string, { val: number; min: number; max: number }>();
  for (let i = 0; i < modDef.stats.length; i++) {
    const st = modDef.stats[i];
    const v = values[i] ?? Math.round((st.min + st.max) / 2);
    map.set(st.id, { val: v, min: st.min, max: st.max });
  }
  return map;
}

export interface RenderedSegment {
  text: string;
  isValue: boolean;
}

export interface InlineToken {
  text: string;
  kind: 'text' | 'value' | 'range';
}

const PLACEHOLDER_RE = /\{(\d+)\}/g;

function tokenizeTemplate(
  template: string,
  tokensByIdx: Map<number, { value: string; range: string | null }>,
): InlineToken[][] {
  const rawLines = template.split('\n');
  const out: InlineToken[][] = [];

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const tokens: InlineToken[] = [];
    let last = 0;
    let m: RegExpExecArray | null;
    PLACEHOLDER_RE.lastIndex = 0;

    while ((m = PLACEHOLDER_RE.exec(trimmed)) !== null) {
      if (m.index > last) {
        tokens.push({ text: trimmed.slice(last, m.index), kind: 'text' });
      }
      const idx = Number(m[1]);
      const info = tokensByIdx.get(idx);
      if (info) {
        if (info.value) tokens.push({ text: info.value, kind: 'value' });
        if (info.range) tokens.push({ text: info.range, kind: 'range' });
      }
      last = PLACEHOLDER_RE.lastIndex;
    }

    if (last < trimmed.length) {
      tokens.push({ text: trimmed.slice(last), kind: 'text' });
    }
    if (tokens.length > 0) out.push(tokens);
  }

  return out;
}

function fallbackTokenize(text: string, values: number[], includeRanges: boolean): InlineToken[][] {
  if (!text) return [];
  const clean = sanitizePoE2Text(text);
  let idx = 0;
  const out: InlineToken[][] = [];

  for (const rawLine of clean.split('\n')) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const tokens: InlineToken[] = [];
    const re = /\((-?\d+(?:\.\d+)?)\s*-\s*(-?\d+(?:\.\d+)?)\)/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(trimmed)) !== null) {
      if (m.index > last) {
        tokens.push({ text: trimmed.slice(last, m.index), kind: 'text' });
      }
      const v = values[idx++];
      if (v !== undefined) {
        tokens.push({ text: String(Math.abs(v)), kind: 'value' });
        if (includeRanges && m[1] !== m[2]) {
          tokens.push({ text: `(${m[1]}-${m[2]})`, kind: 'range' });
        }
      } else {
        tokens.push({ text: m[0], kind: 'range' });
      }
      last = re.lastIndex;
    }
    if (last < trimmed.length) {
      tokens.push({ text: trimmed.slice(last), kind: 'text' });
    }
    if (tokens.length > 0) out.push(tokens);
  }
  return out;
}

/**
 * Renders a rolled modifier into structured PoE 2 Alt-inspect lines with inline ranges
 * directly after each rolled numeric value, e.g. `+108(100-119) to maximum Life`.
 */
export function renderModInlineTokens(
  roll: Pick<ModRoll, 'values'>,
  modDef: ModDef,
  lang: DataLang,
  statsIndex: StatIndex,
  includeRanges = true,
): InlineToken[][] {
  const statMap = buildStatMap(modDef, roll.values);
  const used = new Set<string>();
  const lines: InlineToken[][] = [];

  for (const entry of Object.values(statsIndex)) {
    if (!entry.ids.every((id) => statMap.has(id))) continue;
    if (entry.ids.every((id) => used.has(id))) continue;

    const vals = entry.ids.map((id) => statMap.get(id)!.val);
    const variant = entry.variants.find((v) => matchesCondition(vals, v.condition));
    if (!variant) continue;

    const anyUnknown = variant.index_handlers.some((arr) => hasUnknownHandler(arr));
    if (anyUnknown) continue;

    const tokensByIdx = new Map<number, { value: string; range: string | null }>();
    for (let i = 0; i < entry.ids.length; i++) {
      const st = statMap.get(entry.ids[i])!;
      const fmt = variant.format[i] ?? '#';
      const handlers = variant.index_handlers[i] ?? [];
      const valStr = formatWithSpec(st.val, fmt, handlers);
      const rangeStr =
        includeRanges && fmt !== 'ignore' ? formatInlineRange(st.min, st.max, handlers) : null;
      tokensByIdx.set(i, { value: valStr, range: rangeStr });
      used.add(entry.ids[i]);
    }

    lines.push(...tokenizeTemplate(variant.string, tokensByIdx));
  }

  if (lines.length === 0 || used.size < modDef.stats.length) {
    const fb = fallbackTokenize(modDef.text[lang] || modDef.text.en, roll.values, includeRanges);
    if (fb.length > 0) return fb;
  }

  return lines.length > 0 ? lines : [[{ text: modDef.name[lang] || modDef.id, kind: 'text' }]];
}

export function inlineTokensToString(lines: InlineToken[][]): string[] {
  return lines.map((line) => line.map((t) => t.text).join(''));
}

/**
 * Formats an aggregated `stat_id -> raw summed value` map through `statsIndex`
 * in canonical PoE 2 `stat_translations` order without inline ranges.
 * Used by Simple View to render summed explicit/rune stats identically to the in-game tooltip.
 */
export function renderStatValuesMap(
  statValues: Map<string, number>,
  statsIndex: StatIndex,
): {
  lines: string[];
  detailedLines: Array<{ text: string; statIds: string[] }>;
  usedStatIds: Set<string>;
} {
  const usedStatIds = new Set<string>();
  const lines: string[] = [];
  const detailedLines: Array<{ text: string; statIds: string[] }> = [];

  for (const entry of Object.values(statsIndex)) {
    if (entry.ids.length === 0) continue;
    if (!entry.ids.every((id) => statValues.has(id))) continue;
    if (entry.ids.some((id) => usedStatIds.has(id))) continue;

    const vals = entry.ids.map((id) => statValues.get(id)!);
    const variant = entry.variants.find((v) => matchesCondition(vals, v.condition));
    if (!variant) continue;

    const anyUnknown = variant.index_handlers.some((arr) => hasUnknownHandler(arr));
    if (anyUnknown) continue;

    const tokensByIdx = new Map<number, { value: string; range: string | null }>();
    for (let i = 0; i < entry.ids.length; i++) {
      const fmt = variant.format[i] ?? '#';
      const handlers = variant.index_handlers[i] ?? [];
      const valStr = formatWithSpec(vals[i], fmt, handlers);
      tokensByIdx.set(i, { value: valStr, range: null });
      usedStatIds.add(entry.ids[i]);
    }

    const rendered = inlineTokensToString(tokenizeTemplate(variant.string, tokensByIdx));
    for (const text of rendered) {
      lines.push(text);
      detailedLines.push({ text, statIds: [...entry.ids] });
    }
  }

  return { lines, detailedLines, usedStatIds };
}

/**
 * Renders a rolled modifier into plain display lines (without inline range parentheses).
 */
export function renderModLines(
  roll: Pick<ModRoll, 'values'>,
  modDef: ModDef,
  lang: DataLang,
  statsIndex: StatIndex,
): string[] {
  return inlineTokensToString(renderModInlineTokens(roll, modDef, lang, statsIndex, false));
}

/**
 * Renders a rolled modifier with inline ranges as strings (used in History & tooltips).
 */
export function renderModLinesWithRanges(
  roll: Pick<ModRoll, 'values'>,
  modDef: ModDef,
  lang: DataLang,
  statsIndex: StatIndex,
): string[] {
  return inlineTokensToString(renderModInlineTokens(roll, modDef, lang, statsIndex, true));
}

export function splitModNumericSegments(line: string): RenderedSegment[] {
  const segments: RenderedSegment[] = [];
  const re = /([+-]?\d+(?:\.\d+)?)/g;
  let lastIdx = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line)) !== null) {
    if (m.index > lastIdx) {
      segments.push({ text: line.slice(lastIdx, m.index), isValue: false });
    }
    segments.push({ text: m[1], isValue: true });
    lastIdx = re.lastIndex;
  }
  if (lastIdx < line.length) {
    segments.push({ text: line.slice(lastIdx), isValue: false });
  }
  return segments;
}

export function renderModRangeText(modDef: ModDef, lang: DataLang): string {
  const txt = modDef.text[lang] || modDef.text.en;
  if (txt) return sanitizePoE2Text(txt);
  return modDef.name[lang] || modDef.id;
}
