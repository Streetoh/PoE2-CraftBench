import type {
  AffixSide,
  AugmentMeta,
  BaseItem,
  CatalystType,
  ClassData,
  CorruptedData,
  Item,
  ItemRequirements,
  ModDef,
  ModRoll,
  Phase2Data,
  StatCondition,
  StatIndex,
} from '../data/types';
import { matchAugmentEffectForBase } from '../engine/augments-quality';
import { createItemFromBase, nextUid } from '../engine/currency';
import { computeDisplayStats } from '../engine/stats';
import {
  getInverseHandlerTolerance,
  getStatHandlersForMod,
  hasUnknownHandler,
  invertStatHandlers,
  renderModLines,
  sanitizePoE2Text,
} from '../i18n-data/render';

export interface StatDiscrepancy {
  field: string;
  label: string;
  expected: string;
  actual: string;
}

export interface ImportVerificationReport {
  ok: boolean;
  usedAdvancedFormat: boolean;
  recommendAdvancedCopy: boolean;
  expectedCounts?: {
    prefix: number;
    suffix: number;
    implicit: number;
    corruptedImplicit: number;
  };
  actualCounts: {
    prefix: number;
    suffix: number;
    implicit: number;
    corruptedImplicit: number;
  };
  discrepancies: StatDiscrepancy[];
  unresolvedLines: string[];
  diagnosticReport: string;
}

export interface ParseItemResult {
  ok: boolean;
  item?: Item;
  base?: BaseItem;
  detectedLang: 'en' | 'es';
  matchedCount: number;
  unresolvedLines: string[];
  verification?: ImportVerificationReport;
  error?: string;
}

export interface ReportedHeaderStats {
  armour?: number;
  evasion?: number;
  energyShield?: number;
  ward?: number;
  runicWard?: number;
  block?: number;
  quality?: number;
  physDamage?: { min: number; max: number };
  fireDamage?: { min: number; max: number };
  coldDamage?: { min: number; max: number };
  lightningDamage?: { min: number; max: number };
  chaosDamage?: { min: number; max: number };
  critChance?: number;
  aps?: number;
}

export interface ExtractedLineTokens {
  raw: string;
  clean: string;
  pattern: string;
  numbers: number[];
  inlineRanges: Array<{ min: number; max: number } | null>;
  tags: {
    implicit: boolean;
    fractured: boolean;
    desecrated: boolean;
    conqueror: boolean;
    forgemark: boolean;
    essence: boolean;
    rune: boolean;
  };
}

const CATALYST_NAME_MAP: Array<[RegExp, CatalystType]> = [
  [/life|vida/i, 'life'],
  [/mana|maná/i, 'mana'],
  [/defence|defensa/i, 'defences'],
  [/physical|físico|fisico/i, 'physical'],
  [/fire|fuego/i, 'fire'],
  [/cold|frío|frio|hielo/i, 'cold'],
  [/lightning|rayo/i, 'lightning'],
  [/chaos|caos/i, 'chaos'],
  [/attack|ataque/i, 'attack'],
  [/caster|hechizo|lanzador/i, 'caster'],
  [/speed|velocidad/i, 'speed'],
  [/attribute|atributo/i, 'attribute'],
  [/minion|esbirro/i, 'minion'],
];

const IGNORE_PREFIXES = [
  'Item Class:',
  'Clase de objeto:',
  'Rarity:',
  'Rareza:',
  'Requirements:',
  'Requisitos:',
  'Requires:',
  'Requiere:',
  'Level:',
  'Nivel:',
  'Str:',
  'Fue:',
  'Dex:',
  'Des:',
  'Int:',
  'Armour:',
  'Armadura:',
  'Evasion Rating:',
  'Evasion:',
  'Evasión:',
  'Energy Shield:',
  'Escudo de energía:',
  'Escudo de energia:',
  'Ward:',
  'Resguardo:',
  'Runic Ward:',
  'Resguardo rúnico:',
  'Resguardo runico:',
  'Block Chance:',
  'Probabilidad de bloqueo:',
  'Physical Damage:',
  'Daño físico:',
  'Daño fisico:',
  'Elemental Damage:',
  'Daño elemental:',
  'Fire Damage:',
  'Daño de fuego:',
  'Cold Damage:',
  'Daño de frío:',
  'Daño de frio:',
  'Lightning Damage:',
  'Daño de rayo:',
  'Chaos Damage:',
  'Daño de caos:',
  'Critical Hit Chance:',
  'Probabilidad de impacto crítico:',
  'Probabilidad de impacto critico:',
  'Attacks per Second:',
  'Ataques por segundo:',
  'Weapon Range:',
  'Alcance del arma:',
  'Item Level:',
  'Nivel de objeto:',
  'Quality:',
  'Calidad:',
  'Sockets:',
  'Engarces:',
  'Note:',
  'Nota:',
  'Unidentified',
  'Sin identificar',
  'Cannot use',
  'You cannot use',
  'No puedes usar',
  'Equipped',
  'Equipado',
];

const TRAILING_TAG_RE =
  /\s*\((?:implicit|implícito|implicito|fractured|fracturado|desecrated|profanado|conqueror|conquistador|cow|forgemark|forjamarca|augmented|aumentado|rune|runa|enchant|encantado|crafted|esencia|essence|unscalable|no escalable)\)\s*$/i;

const NUMBER_WITH_RANGE_RE =
  /([+-]?\d+(?:\.\d+)?)(?:\s*\(\s*([+-]?\d+(?:\.\d+)?)\s*[-–—]\s*([+-]?\d+(?:\.\d+)?)\s*\))?/g;

const STANDALONE_RANGE_RE =
  /\(\s*([+-]?\d+(?:\.\d+)?)\s*[-–—]\s*([+-]?\d+(?:\.\d+)?)\s*\)/g;

/**
 * Normalizes a single modifier stat line to a canonical, order-independent,
 * number-stripped signature (e.g. "+28(24-32) to Armour" -> "# to armour").
 */
export function normalizeLinePattern(s: string): string {
  const sanitized = sanitizePoE2Text(s);
  return sanitized
    .toLowerCase()
    .replace(STANDALONE_RANGE_RE, '#')
    .replace(/[+-]?\d+(?:\.\d+)?/g, '#')
    .replace(/\+\s*#/g, '#')
    .replace(/\s+/g, ' ')
    .replace(/[.。]+$/, '')
    .trim();
}

/**
 * Parses a single pasted stat line into its canonical pattern, rolled numeric tokens,
 * optional Ctrl+Alt+C inline ranges `(min-max)`, and trailing PoE 2 modifier tags.
 */
export function extractLineTokens(rawLine: string): ExtractedLineTokens {
  let s = rawLine.trim();
  const tags = {
    implicit: false,
    fractured: false,
    desecrated: false,
    conqueror: false,
    forgemark: false,
    essence: false,
    rune: false,
  };

  while (TRAILING_TAG_RE.test(s)) {
    const m = s.match(TRAILING_TAG_RE);
    if (m) {
      const tagText = m[0].toLowerCase();
      if (/implicit|implícito|implicito/.test(tagText)) tags.implicit = true;
      if (/fractured|fracturado/.test(tagText)) tags.fractured = true;
      if (/desecrated|profanado/.test(tagText)) tags.desecrated = true;
      if (/conqueror|conquistador|cow|forgemark|forjamarca/.test(tagText)) tags.conqueror = true;
      if (/forgemark|forjamarca/.test(tagText)) tags.forgemark = true;
      if (/essence|esencia/.test(tagText)) tags.essence = true;
      if (/rune|runa/.test(tagText)) tags.rune = true;
    }
    s = s.replace(TRAILING_TAG_RE, '').trim();
  }

  s = sanitizePoE2Text(s);

  const numbers: number[] = [];
  const inlineRanges: Array<{ min: number; max: number } | null> = [];

  NUMBER_WITH_RANGE_RE.lastIndex = 0;
  const clean = s.replace(
    NUMBER_WITH_RANGE_RE,
    (_full, numStr: string, rMin?: string, rMax?: string) => {
      numbers.push(Number(numStr));
      if (rMin !== undefined && rMax !== undefined) {
        inlineRanges.push({ min: Number(rMin), max: Number(rMax) });
      } else {
        inlineRanges.push(null);
      }
      return numStr;
    },
  );

  const pattern = normalizeLinePattern(clean);
  return { raw: rawLine, clean, pattern, numbers, inlineRanges, tags };
}

interface NumberSlot {
  tokenIdx: number;
  statIdx: number;
  handlers: string[];
}

interface LiteralNumberExpectation {
  tokenIdx: number;
  value: number;
}

interface CandidateLineSpec {
  pattern: string;
  numberSlots: NumberSlot[];
  literalNumbers: LiteralNumberExpectation[];
}

interface CandidateVariant {
  mod: ModDef;
  lines: CandidateLineSpec[];
  multisetKey: string;
  origin: 'explicit' | 'implicit' | 'corrupted' | 'desecrated' | 'conqueror' | 'essence';
}

type PoolIndex = Map<string, CandidateVariant[]>;

function buildMultisetKey(patterns: string[]): string {
  if (patterns.length === 1) return patterns[0];
  return [...patterns].sort().join('\0');
}

function conditionReachable(
  stats: Array<{ min: number; max: number }>,
  conditions: StatCondition[],
): boolean {
  for (let i = 0; i < conditions.length; i++) {
    const cond = conditions[i];
    const st = stats[i];
    if (!st) continue;
    const sLo = Math.min(st.min, st.max);
    const sHi = Math.max(st.min, st.max);
    const cLo = cond.min ?? -Infinity;
    const cHi = cond.max ?? Infinity;
    if (Math.max(sLo, cLo) > Math.min(sHi, cHi)) return false;
  }
  return true;
}

/**
 * Parses a single template line (with `{0}`, `{1}` placeholders) from `stat_translations`
 * into a `CandidateLineSpec` that distinguishes stat placeholder slots from literal numbers
 * (e.g. "Gain 1 Tailwind after expending a total of {0} Combo" -> literal 1 at idx 0, stat at idx 1).
 */
function parseTemplateLineToSpec(
  rawTemplateLine: string,
  entryIds: string[],
  statIdxById: Map<string, number>,
  formats: string[],
  handlersList: string[][],
): CandidateLineSpec | null {
  const sanitized = sanitizePoE2Text(rawTemplateLine);
  if (!sanitized) return null;

  const numberSlots: NumberSlot[] = [];
  const literalNumbers: LiteralNumberExpectation[] = [];
  let tokenIdx = 0;
  let patternSource = '';

  const tokenRe = /\{(\d+)\}|([+-]?\d+(?:\.\d+)?)/g;
  let last = 0;
  let m: RegExpExecArray | null;

  while ((m = tokenRe.exec(sanitized)) !== null) {
    if (m.index > last) {
      patternSource += sanitized.slice(last, m.index);
    }
    if (m[1] !== undefined) {
      const argIdx = Number(m[1]);
      const fmt = formats[argIdx] ?? '#';
      if (fmt === 'ignore') {
        // Ignored placeholder emits nothing in rendered output
      } else {
        const sid = entryIds[argIdx];
        const statIdx = sid !== undefined ? statIdxById.get(sid) : undefined;
        if (statIdx !== undefined) {
          numberSlots.push({
            tokenIdx,
            statIdx,
            handlers: handlersList[argIdx] ?? [],
          });
          tokenIdx += 1;
          patternSource += '#';
        }
      }
    } else if (m[2] !== undefined) {
      literalNumbers.push({ tokenIdx, value: Number(m[2]) });
      tokenIdx += 1;
      patternSource += '#';
    }
    last = tokenRe.lastIndex;
  }

  if (last < sanitized.length) {
    patternSource += sanitized.slice(last);
  }

  const pattern = normalizeLinePattern(patternSource);
  if (!pattern) return null;
  return { pattern, numberSlots, literalNumbers };
}

/**
 * Builds fallback `CandidateLineSpec[]` directly from `mod.text[lang]` (when `statsIndex`
 * does not cover all stats of a mod, or when `mod.text` has alternate wording).
 */
function buildFallbackLineSpecsFromModText(
  mod: ModDef,
  lang: 'en' | 'es',
  statsIndex: StatIndex,
): CandidateLineSpec[] | null {
  const rawText = mod.text[lang] || mod.text.en;
  if (!rawText) return null;
  const cleanText = sanitizePoE2Text(rawText);
  const rawLines = cleanText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (rawLines.length === 0) return null;

  const handlers = getStatHandlersForMod(mod, statsIndex);
  const usedStats = new Set<number>();

  // Precompute display values for fixed-value stats (min === max)
  const fixedDisplayByStat = new Map<number, number>();
  for (let i = 0; i < mod.stats.length; i++) {
    const st = mod.stats[i];
    if (st.min === st.max) {
      // Compute display value using forward heuristic (inverse of invertStatHandlers)
      const h = handlers[i] ?? [];
      let v = st.min;
      for (const hh of h) {
        if (hh === 'negate') v = -v;
        else if (hh.startsWith('per_minute_to_per_second')) v = v / 60;
        else if (hh.startsWith('divide_by_one_hundred_and_negate')) v = -v / 100;
        else if (hh.startsWith('divide_by_one_hundred')) v = v / 100;
        else if (hh.startsWith('divide_by_ten') || hh === 'deciseconds_to_seconds') v = v / 10;
        else if (hh.startsWith('milliseconds_to_seconds')) v = v / 1000;
      }
      fixedDisplayByStat.set(i, v);
    }
  }

  const pickRangeStat = (rLo: number, rHi: number): number | undefined => {
    // Prefer an unused stat whose range matches (rLo, rHi) after inverse handlers
    for (let i = 0; i < mod.stats.length; i++) {
      if (usedStats.has(i)) continue;
      const st = mod.stats[i];
      if (st.min === st.max) continue;
      const h = handlers[i] ?? [];
      const tol = getInverseHandlerTolerance(h);
      const invA = invertStatHandlers(rLo, h);
      const invB = invertStatHandlers(rHi, h);
      const lo = Math.min(st.min, st.max);
      const hi = Math.max(st.min, st.max);
      if (
        Math.abs(Math.min(invA, invB) - lo) <= tol + 1 &&
        Math.abs(Math.max(invA, invB) - hi) <= tol + 1
      ) {
        usedStats.add(i);
        return i;
      }
    }
    // Fallback: next unused ranged stat
    for (let i = 0; i < mod.stats.length; i++) {
      if (usedStats.has(i)) continue;
      if (mod.stats[i].min !== mod.stats[i].max) {
        usedStats.add(i);
        return i;
      }
    }
    return undefined;
  };

  const pickFixedStat = (numVal: number): number | undefined => {
    for (let i = 0; i < mod.stats.length; i++) {
      if (usedStats.has(i)) continue;
      const expected = fixedDisplayByStat.get(i);
      if (expected !== undefined && (Math.abs(expected - numVal) < 0.05 || Math.abs(Math.abs(expected) - Math.abs(numVal)) < 0.05)) {
        usedStats.add(i);
        return i;
      }
    }
    return undefined;
  };

  const specs: CandidateLineSpec[] = [];
  for (const line of rawLines) {
    const numberSlots: NumberSlot[] = [];
    const literalNumbers: LiteralNumberExpectation[] = [];
    let tokenIdx = 0;

    const tokenRe =
      /\(\s*([+-]?\d+(?:\.\d+)?)\s*[-–—]\s*([+-]?\d+(?:\.\d+)?)\s*\)|([+-]?\d+(?:\.\d+)?)/g;
    let m: RegExpExecArray | null;
    while ((m = tokenRe.exec(line)) !== null) {
      if (m[1] !== undefined && m[2] !== undefined) {
        const sIdx = pickRangeStat(Number(m[1]), Number(m[2]));
        if (sIdx !== undefined) {
          numberSlots.push({ tokenIdx, statIdx: sIdx, handlers: handlers[sIdx] ?? [] });
        }
        tokenIdx += 1;
      } else if (m[3] !== undefined) {
        const val = Number(m[3]);
        const sIdx = pickFixedStat(val);
        if (sIdx !== undefined) {
          numberSlots.push({ tokenIdx, statIdx: sIdx, handlers: handlers[sIdx] ?? [] });
        } else {
          literalNumbers.push({ tokenIdx, value: val });
        }
        tokenIdx += 1;
      }
    }

    const pattern = normalizeLinePattern(line);
    if (pattern) specs.push({ pattern, numberSlots, literalNumbers });
  }

  return specs.length > 0 ? specs : null;
}

function buildVariantsForMod(
  mod: ModDef,
  lang: 'en' | 'es',
  statsIndex: StatIndex,
  entriesByStatId: Map<string, StatIndex[string][]>,
  origin: CandidateVariant['origin'],
): CandidateVariant[] {
  const results: CandidateVariant[] = [];
  const seenKeys = new Set<string>();

  const addVariant = (lines: CandidateLineSpec[]) => {
    if (lines.length === 0) return;
    const multisetKey = buildMultisetKey(lines.map((l) => l.pattern));
    // Allow keeping distinct slot layouts only once per multisetKey per mod
    if (seenKeys.has(multisetKey)) return;
    seenKeys.add(multisetKey);
    results.push({ mod, lines, multisetKey, origin });
  };

  // 1. Primary: derive slot-aware variants from stat_translations (covering ALL reachable variants)
  const statIdxById = new Map<string, number>();
  mod.stats.forEach((st, idx) => statIdxById.set(st.id, idx));

  // O(1) lookup of candidate stat_translations entries via pre-indexed entriesByStatId
  const candidateEntrySet = new Set<StatIndex[string]>();
  for (const st of mod.stats) {
    const hits = entriesByStatId.get(st.id);
    if (hits) {
      for (const h of hits) candidateEntrySet.add(h);
    }
  }

  // Prefer multi-stat entries first, then single-stat entries
  const matchingEntries = [...candidateEntrySet]
    .filter((entry) => entry.ids.length > 0 && entry.ids.every((id) => statIdxById.has(id)))
    .sort((a, b) => b.ids.length - a.ids.length);

  const coveredStatIds = new Set<string>();
  const entryVariantLineGroups: CandidateLineSpec[][][] = [];

  for (const entry of matchingEntries) {
    if (entry.ids.some((id) => coveredStatIds.has(id))) continue;
    const entryStats = entry.ids.map((id) => mod.stats[statIdxById.get(id)!]);

    const reachableSpecs: CandidateLineSpec[][] = [];
    const seenEntryPat = new Set<string>();

    for (const variant of entry.variants) {
      if (!conditionReachable(entryStats, variant.condition)) continue;
      if (variant.index_handlers.some((arr) => hasUnknownHandler(arr))) continue;

      const rawLines = variant.string
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const specs: CandidateLineSpec[] = [];
      for (const rl of rawLines) {
        const sp = parseTemplateLineToSpec(
          rl,
          entry.ids,
          statIdxById,
          variant.format,
          variant.index_handlers,
        );
        if (sp) specs.push(sp);
      }

      if (specs.length > 0) {
        const sig = specs.map((s) => s.pattern).join('\n');
        if (!seenEntryPat.has(sig)) {
          seenEntryPat.add(sig);
          reachableSpecs.push(specs);
        }
      }

      // If a single stat_translation variant contains an embedded newline (e.g. DaggerImplicitCorruptedBlood),
      // also allow the single-line space-joined form in case clipboard unwrapped it.
      if (rawLines.length > 1) {
        const joinedSpec = parseTemplateLineToSpec(
          rawLines.join(' '),
          entry.ids,
          statIdxById,
          variant.format,
          variant.index_handlers,
        );
        if (joinedSpec) {
          const sig = joinedSpec.pattern;
          if (!seenEntryPat.has(sig)) {
            seenEntryPat.add(sig);
            reachableSpecs.push([joinedSpec]);
          }
        }
      }

      if (reachableSpecs.length >= 4) break;
    }

    if (reachableSpecs.length > 0) {
      entry.ids.forEach((id) => coveredStatIds.add(id));
      entryVariantLineGroups.push(reachableSpecs);
    }
  }

  // Generate Cartesian product of reachable entry variants (capped at 16)
  if (entryVariantLineGroups.length > 0) {
    let combos: CandidateLineSpec[][] = [[]];
    for (const group of entryVariantLineGroups) {
      const next: CandidateLineSpec[][] = [];
      for (const prefix of combos) {
        for (const choice of group) {
          next.push([...prefix, ...choice]);
          if (next.length >= 16) break;
        }
        if (next.length >= 16) break;
      }
      combos = next;
    }
    for (const lines of combos) {
      addVariant(lines);
    }
  }

  // 2. Fallback / complement from mod.text[lang] (essential when statsIndex omits a stat or wording differs)
  const fallbackSpecs = buildFallbackLineSpecsFromModText(mod, lang, statsIndex);
  if (fallbackSpecs) {
    addVariant(fallbackSpecs);
    if (fallbackSpecs.length > 1) {
      // Also handle embedded single-stat newline in mod.text
      const joinedRaw = (mod.text[lang] || mod.text.en).replace(/\n+/g, ' ');
      if (mod.stats.length === 1) {
        const single = buildFallbackLineSpecsFromModText(
          { ...mod, text: { ...mod.text, [lang]: joinedRaw } },
          lang,
          statsIndex,
        );
        if (single) addVariant(single);
      }
    }
  }

  return results;
}

const poolIndexCache = new WeakMap<
  Record<string, ModDef>,
  WeakMap<StatIndex, Map<string, PoolIndex>>
>();

const entriesByStatCache = new WeakMap<StatIndex, Map<string, StatIndex[string][]>>();

function getEntriesByStatId(statsIndex: StatIndex): Map<string, StatIndex[string][]> {
  const cached = entriesByStatCache.get(statsIndex);
  if (cached) return cached;
  const map = new Map<string, StatIndex[string][]>();
  for (const entry of Object.values(statsIndex)) {
    for (const id of entry.ids) {
      let arr = map.get(id);
      if (!arr) {
        arr = [];
        map.set(id, arr);
      }
      arr.push(entry);
    }
  }
  entriesByStatCache.set(statsIndex, map);
  return map;
}

const mergedStatsCache = new WeakMap<
  StatIndex,
  Map<string, { refCorr: StatIndex | null; refP2: StatIndex | null; merged: StatIndex }>
>();

function getMergedStatsIndex(
  classData: ClassData,
  corruptedData: CorruptedData | null,
  phase2Data: Phase2Data | null,
  lang: 'en' | 'es',
): StatIndex {
  const clsStats = lang === 'es' ? classData.statsEs : classData.statsEn;
  const corrStats = corruptedData ? (lang === 'es' ? corruptedData.statsEs : corruptedData.statsEn) : null;
  const p2Stats = phase2Data ? (lang === 'es' ? phase2Data.statsEs : phase2Data.statsEn) : null;

  let byKey = mergedStatsCache.get(clsStats);
  if (!byKey) {
    byKey = new Map();
    mergedStatsCache.set(clsStats, byKey);
  }
  const hit = byKey.get(lang);
  if (hit && hit.refCorr === corrStats && hit.refP2 === p2Stats) {
    return hit.merged;
  }

  const merged: StatIndex = {
    ...(p2Stats ?? {}),
    ...(corrStats ?? {}),
    ...clsStats,
  };
  byKey.set(lang, { refCorr: corrStats, refP2: p2Stats, merged });
  return merged;
}

function getOrBuildPoolIndex(
  mods: Record<string, ModDef>,
  lang: 'en' | 'es',
  statsIndex: StatIndex,
  origin: CandidateVariant['origin'],
): PoolIndex {
  let byStats = poolIndexCache.get(mods);
  if (!byStats) {
    byStats = new WeakMap();
    poolIndexCache.set(mods, byStats);
  }
  let byLang = byStats.get(statsIndex);
  if (!byLang) {
    byLang = new Map();
    byStats.set(statsIndex, byLang);
  }
  const cacheKey = `${lang}:${origin}`;
  const cached = byLang.get(cacheKey);
  if (cached) return cached;

  const entriesByStatId = getEntriesByStatId(statsIndex);
  const index: PoolIndex = new Map();
  for (const mod of Object.values(mods)) {
    const variants = buildVariantsForMod(mod, lang, statsIndex, entriesByStatId, origin);
    for (const v of variants) {
      let bucket = index.get(v.multisetKey);
      if (!bucket) {
        bucket = [];
        index.set(v.multisetKey, bucket);
      }
      bucket.push(v);
    }
  }
  byLang.set(cacheKey, index);
  return index;
}

function generatePermutations<T>(arr: T[]): T[][] {
  if (arr.length <= 1) return [arr];
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i++) {
    const rest = [...arr.slice(0, i), ...arr.slice(i + 1)];
    for (const p of generatePermutations(rest)) {
      out.push([arr[i], ...p]);
    }
  }
  return out;
}

interface ScoredCandidate {
  variant: CandidateVariant;
  rawValues: number[];
  allFit: boolean;
  literalMismatch: boolean;
  rangeMatches: number;
  rangeMismatches: number;
  rangeDist: number;
  outOfRangeDist: number;
  nameMatch: boolean;
  originMatch: boolean;
  baseEligible: boolean;
  sideMatch: boolean;
}

function evaluateCandidateBijection(
  variant: CandidateVariant,
  pastedLines: ExtractedLineTokens[],
  assignment: number[],
): {
  rawValues: number[];
  allFit: boolean;
  literalMismatch: boolean;
  rangeMatches: number;
  rangeMismatches: number;
  rangeDist: number;
  outOfRangeDist: number;
} {
  const { mod, lines } = variant;
  const rawValues: number[] = mod.stats.map((st) => Math.round((st.min + st.max) / 2));
  let allFit = true;
  let literalMismatch = false;
  let rangeMatches = 0;
  let rangeMismatches = 0;
  let rangeDist = 0;
  let outOfRangeDist = 0;

  for (let cIdx = 0; cIdx < lines.length; cIdx++) {
    const spec = lines[cIdx];
    const pasted = pastedLines[assignment[cIdx]];

    for (const lit of spec.literalNumbers) {
      const actual = pasted.numbers[lit.tokenIdx];
      if (actual === undefined || Math.abs(actual - lit.value) > 0.01) {
        literalMismatch = true;
      }
    }

    for (const slot of spec.numberSlots) {
      const st = mod.stats[slot.statIdx];
      if (!st) continue;
      const lo = Math.min(st.min, st.max);
      const hi = Math.max(st.min, st.max);
      const tol = getInverseHandlerTolerance(slot.handlers);

      const disp = pasted.numbers[slot.tokenIdx];
      if (disp === undefined) {
        allFit = false;
        outOfRangeDist += 1000;
        continue;
      }

      const inverted = invertStatHandlers(disp, slot.handlers);
      const inRange = inverted >= lo - tol && inverted <= hi + tol;
      if (!inRange) {
        allFit = false;
        outOfRangeDist += Math.min(Math.abs(inverted - lo), Math.abs(inverted - hi));
      }
      rawValues[slot.statIdx] = inRange ? Math.max(lo, Math.min(hi, inverted)) : inverted;

      const ir = pasted.inlineRanges[slot.tokenIdx];
      if (ir) {
        const invA = invertStatHandlers(ir.min, slot.handlers);
        const invB = invertStatHandlers(ir.max, slot.handlers);
        const irLo = Math.min(invA, invB);
        const irHi = Math.max(invA, invB);
        const distLo = Math.abs(irLo - lo);
        const distHi = Math.abs(irHi - hi);
        rangeDist += distLo + distHi;
        if (distLo <= tol && distHi <= tol) {
          rangeMatches += 1;
        } else {
          rangeMismatches += 1;
        }
      }
    }
  }

  return {
    rawValues,
    allFit,
    literalMismatch,
    rangeMatches,
    rangeMismatches,
    rangeDist,
    outOfRangeDist,
  };
}

function scoreVariantAgainstLines(
  variant: CandidateVariant,
  pastedLines: ExtractedLineTokens[],
  opts: {
    base: BaseItem;
    sideHint?: AffixSide;
    modNameHint?: string;
    preferredOrigins?: Set<CandidateVariant['origin']>;
  },
): ScoredCandidate | null {
  if (variant.lines.length !== pastedLines.length) return null;

  // Group candidate indices and pasted indices by canonical pattern to build valid 1-to-1 bijections
  const candByPat = new Map<string, number[]>();
  variant.lines.forEach((l, i) => {
    const arr = candByPat.get(l.pattern) ?? [];
    arr.push(i);
    candByPat.set(l.pattern, arr);
  });

  const pastedByPat = new Map<string, number[]>();
  pastedLines.forEach((l, i) => {
    const arr = pastedByPat.get(l.pattern) ?? [];
    arr.push(i);
    pastedByPat.set(l.pattern, arr);
  });

  // Verify exact multiset cardinality match
  if (candByPat.size !== pastedByPat.size) return null;
  const groups: Array<{ candIdxs: number[]; pastedPerms: number[][] }> = [];
  for (const [pat, cIdxs] of candByPat) {
    const pIdxs = pastedByPat.get(pat);
    if (!pIdxs || pIdxs.length !== cIdxs.length) return null;
    // Cap factorial explosion (in practice max identical-pattern lines in one mod is <= 2)
    groups.push({
      candIdxs: cIdxs,
      pastedPerms: pIdxs.length <= 4 ? generatePermutations(pIdxs) : [pIdxs],
    });
  }

  // Enumerate bijections across pattern groups
  let assignments: number[][] = [Array(variant.lines.length).fill(-1)];
  for (const g of groups) {
    const next: number[][] = [];
    for (const baseAss of assignments) {
      for (const perm of g.pastedPerms) {
        const copy = [...baseAss];
        for (let k = 0; k < g.candIdxs.length; k++) {
          copy[g.candIdxs[k]] = perm[k];
        }
        next.push(copy);
      }
    }
    assignments = next;
  }

  let bestEval: ReturnType<typeof evaluateCandidateBijection> | null = null;
  for (const ass of assignments) {
    const ev = evaluateCandidateBijection(variant, pastedLines, ass);
    if (
      !bestEval ||
      Number(!ev.literalMismatch) > Number(!bestEval.literalMismatch) ||
      (ev.literalMismatch === bestEval.literalMismatch &&
        (ev.rangeMatches - ev.rangeMismatches > bestEval.rangeMatches - bestEval.rangeMismatches ||
          (ev.rangeMatches - ev.rangeMismatches ===
            bestEval.rangeMatches - bestEval.rangeMismatches &&
            (Number(ev.allFit) > Number(bestEval.allFit) ||
              (ev.allFit === bestEval.allFit && ev.outOfRangeDist < bestEval.outOfRangeDist)))))
    ) {
      bestEval = ev;
    }
  }
  if (!bestEval) return null;

  const modNameLower = opts.modNameHint?.toLowerCase().trim();
  const nameMatch = Boolean(
    modNameLower &&
      (variant.mod.name.en.toLowerCase() === modNameLower ||
        variant.mod.name.es.toLowerCase() === modNameLower),
  );
  const originMatch = Boolean(opts.preferredOrigins?.has(variant.origin));
  const baseTagSet = new Set(opts.base.tags);
  let baseEligible = true;
  if (variant.mod.weights.length > 0) {
    const matchedWeight = variant.mod.weights.find(
      (sw) => sw.tag === 'default' || baseTagSet.has(sw.tag),
    );
    baseEligible = Boolean(matchedWeight && matchedWeight.w > 0);
  }
  const sideMatch = !opts.sideHint || variant.mod.side === opts.sideHint;

  return {
    variant,
    ...bestEval,
    nameMatch,
    originMatch,
    baseEligible,
    sideMatch,
  };
}

function compareScoredCandidates(a: ScoredCandidate, b: ScoredCandidate): number {
  // 1. No literal number mismatch
  if (a.literalMismatch !== b.literalMismatch) return a.literalMismatch ? 1 : -1;
  // 2. Exact generation_type (side) match
  if (a.sideMatch !== b.sideMatch) return a.sideMatch ? -1 : 1;
  // 3. Zero inline-range mismatches when inline ranges exist
  if ((a.rangeMismatches === 0) !== (b.rangeMismatches === 0)) {
    return a.rangeMismatches === 0 ? -1 : 1;
  }
  // 4. Highest inline-range exact match count, then smallest range distance
  if (a.rangeMatches !== b.rangeMatches) return b.rangeMatches - a.rangeMatches;
  if (a.rangeDist !== b.rangeDist) return a.rangeDist - b.rangeDist;
  // 5. All rolled values fit inside [lo - tol, hi + tol]
  if (a.allFit !== b.allFit) return a.allFit ? -1 : 1;
  // 6. Exact modName match from Ctrl+Alt+C header ("Warrior's", "of the Remora", etc.)
  if (a.nameMatch !== b.nameMatch) return a.nameMatch ? -1 : 1;
  // 7. Explicit origin match (conqueror / desecrated / essence)
  if (a.originMatch !== b.originMatch) return a.originMatch ? -1 : 1;
  // 8. Eligible on this base's tags
  if (a.baseEligible !== b.baseEligible) return a.baseEligible ? -1 : 1;
  // 9. Smallest distance to valid range
  if (a.outOfRangeDist !== b.outOfRangeDist) return a.outOfRangeDist - b.outOfRangeDist;
  // 10. Prefer standard explicit pool over league pools when no origin tag was given
  const originRank = (o: CandidateVariant['origin']) =>
    o === 'explicit' ? 0 : o === 'implicit' ? 0 : o === 'corrupted' ? 1 : 2;
  if (originRank(a.variant.origin) !== originRank(b.variant.origin)) {
    return originRank(a.variant.origin) - originRank(b.variant.origin);
  }
  // 11. Highest reqLevel, then deterministic mod.id
  if (a.variant.mod.reqLevel !== b.variant.mod.reqLevel) {
    return b.variant.mod.reqLevel - a.variant.mod.reqLevel;
  }
  return a.variant.mod.id.localeCompare(b.variant.mod.id);
}

interface MatchSelection {
  variant: CandidateVariant;
  rawValues: number[];
  allFit: boolean;
}

function pickBestFromPools(
  pastedLines: ExtractedLineTokens[],
  pools: PoolIndex[],
  opts: {
    base: BaseItem;
    sideHint?: AffixSide;
    tierHint?: number;
    modNameHint?: string;
    preferredOrigins?: Set<CandidateVariant['origin']>;
    requireAllFit?: boolean;
  },
): MatchSelection | null {
  const key = buildMultisetKey(pastedLines.map((l) => l.pattern));
  const rawCandidates: CandidateVariant[] = [];
  for (const pool of pools) {
    const bucket = pool.get(key);
    if (bucket) rawCandidates.push(...bucket);
  }
  if (rawCandidates.length === 0) return null;

  const scored: ScoredCandidate[] = [];
  for (const v of rawCandidates) {
    const sc = scoreVariantAgainstLines(v, pastedLines, opts);
    if (sc) scored.push(sc);
  }
  if (scored.length === 0) return null;

  if (opts.requireAllFit) {
    const fits = scored.filter((s) => s.allFit && !s.literalMismatch);
    if (fits.length === 0) return null;
    fits.sort(compareScoredCandidates);
    return {
      variant: fits[0].variant,
      rawValues: fits[0].rawValues,
      allFit: fits[0].allFit,
    };
  }

  scored.sort(compareScoredCandidates);

  // If tierHint is provided and top candidates tie on range/fit/name/origin/baseEligible (e.g. Ctrl+Alt+C without ranges),
  // use tierHint (1 = highest reqLevel) to select deterministically among tied tiers in the same family.
  if (opts.tierHint !== undefined && scored.length > 1) {
    const top = scored[0];
    const tied = scored.filter(
      (s) =>
        s.literalMismatch === top.literalMismatch &&
        s.sideMatch === top.sideMatch &&
        s.rangeMatches === top.rangeMatches &&
        s.rangeMismatches === top.rangeMismatches &&
        s.allFit === top.allFit &&
        s.nameMatch === top.nameMatch &&
        s.originMatch === top.originMatch &&
        s.baseEligible === top.baseEligible &&
        s.variant.mod.family === top.variant.mod.family,
    );
    if (tied.length > 1) {
      const byTier = [...tied].sort((a, b) => b.variant.mod.reqLevel - a.variant.mod.reqLevel);
      const idx = Math.max(0, Math.min(byTier.length - 1, opts.tierHint - 1));
      return {
        variant: byTier[idx].variant,
        rawValues: byTier[idx].rawValues,
        allFit: byTier[idx].allFit,
      };
    }
  }

  return {
    variant: scored[0].variant,
    rawValues: scored[0].rawValues,
    allFit: scored[0].allFit,
  };
}

export function detectPasteLang(rawText: string): 'en' | 'es' {
  if (
    /Clase de objeto:|Rareza:|Nivel de objeto:|Calidad:|Engarces:|Corrupto|Espejado|Requiere:|Modificador de (?:Prefijo|Sufijo|Implícito)/i.test(
      rawText,
    )
  ) {
    return 'es';
  }
  return 'en';
}

const HEADER_STATUS_LINE_RE =
  /^(?:Item Class:|Clase de objeto:|Rarity:|Rareza:|You cannot use this item|Cannot use|No puedes usar este objeto|No puedes usar|Unidentified|Sin identificar|Corrupted|Corrupto|Mirrored|Espejado|Fractured Item|Objeto fracturado|Equipped|Equipado)/i;

const SECTION_PROPERTY_MARKER_RE =
  /^(?:Quality|Calidad|Item Level|Nivel de objeto|Sockets|Engarces|Armour|Armadura|Evasion Rating|Evasion|Evasión|Energy Shield|Escudo de energ|Ward|Resguardo|Runic Ward|Block Chance|Probabilidad de bloqueo|Physical Damage|Daño físico|Daño fisico|Elemental Damage|Daño elemental|Fire Damage|Cold Damage|Lightning Damage|Chaos Damage|Critical Hit Chance|Attacks per Second|Requires|Requisitos|Requiere|Requirements):|\{.*(?:Prefix|Suffix|Implicit|Corrupted|Prefijo|Sufijo|Implícito|Corrupto).*\}/i;

const ITEM_PREFIX_STRIP_RE =
  /^(?:Superior|Runeforged|Exceptional|Corrupted|Mirrored|Fractured|De calidad superior|Forjado con runas|Excepcional)\s+/i;

const ITEM_CLASS_ALIASES: Array<[RegExp, string]> = [
  [/two[\s-]*hand[\s-]*swords?|espadas?\s+(?:a\s+dos\s+manos|de\s+2m)/i, 'two-hand-sword'],
  [/one[\s-]*hand[\s-]*swords?|espadas?\s+(?:a\s+una\s+mano|de\s+1m)/i, 'one-hand-sword'],
  [/two[\s-]*hand[\s-]*axes?|hachas?\s+(?:a\s+dos\s+manos|de\s+2m)/i, 'two-hand-axe'],
  [/one[\s-]*hand[\s-]*axes?|hachas?\s+(?:a\s+una\s+mano|de\s+1m)/i, 'one-hand-axe'],
  [/two[\s-]*hand[\s-]*maces?|mazas?\s+(?:a\s+dos\s+manos|de\s+2m)/i, 'two-hand-mace'],
  [/one[\s-]*hand[\s-]*maces?|mazas?\s+(?:a\s+una\s+mano|de\s+1m)/i, 'one-hand-mace'],
  [/quarterstaves?|quarterstaff|warstaves?|warstaff|bast[oó]n\s+marcial/i, 'warstaff'],
  [/\bstaves?\b|\bstaff\b|bastones?|bast[oó]n/i, 'staff'],
  [/crossbows?|ballestas?/i, 'crossbow'],
  [/\bbows?\b|arcos?/i, 'bow'],
  [/spears?|lanzas?/i, 'spear'],
  [/claws?|garras?/i, 'claw'],
  [/daggers?|dagas?/i, 'dagger'],
  [/flails?|manguales?/i, 'flail'],
  [/wands?|varitas?/i, 'wand'],
  [/sceptres?|cetros?/i, 'sceptre'],
  [/talismans?|talismanes?/i, 'talisman'],
  [/body[\s-]*armours?|armaduras?\s+corporal/i, 'body-armour'],
  [/helmets?|cascos?/i, 'helmet'],
  [/gloves?|guantes?/i, 'gloves'],
  [/boots?|botas?/i, 'boots'],
  [/tower[\s-]*shields?|escudos?\s+torre/i, 'tower-shield'],
  [/crest[\s-]*shields?|escudos?\s+blasonado/i, 'crest-shield'],
  [/targes?|targas?/i, 'targe'],
  [/bucklers?|broqueles?/i, 'buckler'],
  [/foci|focus(?:es)?|focos?/i, 'focus'],
  [/amulets?|amuletos?/i, 'amulet'],
  [/rings?|anillos?/i, 'ring'],
  [/belts?|cinturones?/i, 'belt'],
  [/quivers?|carcajes?/i, 'quiver'],
  [/jewels?|joyas?/i, 'jewel'],
];

function extractItemClassSlugHint(rawText: string): string | null {
  const m = rawText.match(/^(?:Item Class|Clase de objeto):\s*(.+)$/im);
  if (!m) return null;
  const val = m[1].trim();
  for (const [re, slug] of ITEM_CLASS_ALIASES) {
    if (re.test(val)) return slug;
  }
  return null;
}

function normalizeClassToken(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '').replace(/s$/, '');
}

function stripBasePrefixes(line: string): string {
  let cur = line.trim();
  while (ITEM_PREFIX_STRIP_RE.test(cur)) {
    cur = cur.replace(ITEM_PREFIX_STRIP_RE, '').trim();
  }
  return cur;
}

function collectHeaderNameCandidates(sections: string[][]): Array<{ line: string; secIdx: number }> {
  const out: Array<{ line: string; secIdx: number }> = [];
  const maxHeaderSections = Math.min(sections.length, 3);
  for (let secIdx = 0; secIdx < maxHeaderSections; secIdx++) {
    const sec = sections[secIdx];
    if (secIdx > 0 && sec.some((l) => SECTION_PROPERTY_MARKER_RE.test(l))) {
      break;
    }
    for (const ln of sec) {
      if (HEADER_STATUS_LINE_RE.test(ln)) continue;
      if (SECTION_PROPERTY_MARKER_RE.test(ln)) continue;
      out.push({ line: ln, secIdx });
    }
  }
  return out;
}

function findBaseSectionIndex(sections: string[][], base: BaseItem): number {
  const nameEn = base.name.en.toLowerCase();
  const nameEs = base.name.es.toLowerCase();
  const candidates = collectHeaderNameCandidates(sections);
  for (let i = candidates.length - 1; i >= 0; i--) {
    const raw = candidates[i].line.toLowerCase();
    const stripped = stripBasePrefixes(candidates[i].line).toLowerCase();
    if (
      raw === nameEn ||
      raw === nameEs ||
      stripped === nameEn ||
      stripped === nameEs ||
      raw.includes(nameEn) ||
      raw.includes(nameEs)
    ) {
      return candidates[i].secIdx;
    }
  }
  return 0;
}

/**
 * Extracts the Rare item's proper name (e.g. "Dread Cloak" above "Dastard Armour",
 * or "Horror Beak" above "Arming Longsword") from the clipboard header section.
 */
export function extractRareItemName(sections: string[][], base: BaseItem): string | undefined {
  const nameEn = base.name.en.toLowerCase();
  const nameEs = base.name.es.toLowerCase();
  const candidates = collectHeaderNameCandidates(sections);

  let baseIdx = -1;
  for (let i = candidates.length - 1; i >= 0; i--) {
    const raw = candidates[i].line.toLowerCase();
    const stripped = stripBasePrefixes(candidates[i].line).toLowerCase();
    if (
      raw === nameEn ||
      raw === nameEs ||
      stripped === nameEn ||
      stripped === nameEs ||
      raw.includes(nameEn) ||
      raw.includes(nameEs)
    ) {
      baseIdx = i;
      break;
    }
  }

  if (baseIdx <= 0) return undefined;
  const baseSecIdx = candidates[baseIdx].secIdx;
  const prev = candidates[baseIdx - 1];
  if (prev.secIdx !== baseSecIdx) return undefined;

  const trimmed = prev.line.trim();
  if (!trimmed) return undefined;
  const lower = trimmed.toLowerCase();
  if (lower === nameEn || lower === nameEs) return undefined;
  return trimmed;
}

export function findBaseFromPasteText(
  rawText: string,
  bases: BaseItem[],
): { base: BaseItem | null; detectedLang: 'en' | 'es' } {
  const detectedLang = detectPasteLang(rawText);
  const sections = rawText
    .replace(/\r\n/g, '\n')
    .split(/\n-{4,}\n/)
    .map((sec) =>
      sec
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
    );

  const classSlugHint = extractItemClassSlugHint(rawText);
  const rawClassLine = rawText.match(/^(?:Item Class|Clase de objeto):\s*(.+)$/im)?.[1]?.trim();
  const normClassHint = rawClassLine ? normalizeClassToken(rawClassLine) : null;

  // Prioritize bases matching Item Class hint (handles shared names like Energy Blade)
  const prioritizedBases: BaseItem[][] = [];
  if (classSlugHint || normClassHint) {
    const classMatches = bases.filter(
      (b) =>
        (classSlugHint && b.classSlug === classSlugHint) ||
        (normClassHint && normalizeClassToken(b.itemClass) === normClassHint),
    );
    if (classMatches.length > 0) prioritizedBases.push(classMatches);
  }
  prioritizedBases.push(bases);

  const nameCandidates = collectHeaderNameCandidates(sections);

  for (const pool of prioritizedBases) {
    // 1. Exact match (or exact match after stripping Superior/Runeforged prefixes)
    for (let i = nameCandidates.length - 1; i >= 0; i--) {
      const candidate = nameCandidates[i].line.toLowerCase();
      const stripped = stripBasePrefixes(nameCandidates[i].line).toLowerCase();
      const found = pool.find((b) => {
        const en = b.name.en.toLowerCase();
        const es = b.name.es.toLowerCase();
        return en === candidate || es === candidate || en === stripped || es === stripped;
      });
      if (found) return { base: found, detectedLang };
    }
    // 2. Longest substring fallback (e.g. "Runeforged Hardened Bracers", "Superior Glorious Plate")
    for (let i = nameCandidates.length - 1; i >= 0; i--) {
      const candidate = nameCandidates[i].line.toLowerCase();
      const found = pool
        .filter(
          (b) =>
            candidate.includes(b.name.en.toLowerCase()) ||
            candidate.includes(b.name.es.toLowerCase()),
        )
        .sort((a, b) => b.name.en.length - a.name.en.length)[0];
      if (found) return { base: found, detectedLang };
    }
  }

  return { base: null, detectedLang };
}

interface ParsedAdvHeader {
  rawHeader: string;
  kind: 'prefix' | 'suffix' | 'implicit' | 'corrupted';
  modName?: string;
  tierHint?: number;
  conqueror: boolean;
  forgemark: boolean;
  desecrated: boolean;
  fractured: boolean;
  essence: boolean;
}

function parseAdvancedHeader(line: string): ParsedAdvHeader | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return null;
  const inner = trimmed.slice(1, -1).trim();
  const isImplicit = /\b(Implicit|Implícito|Implicito)\b/i.test(inner);
  const isCorrupted = /\b(Corrupted|Corrupto)\b/i.test(inner);
  const isPrefix = /\b(Prefix|Prefijo)\b/i.test(inner);
  const isSuffix = /\b(Suffix|Sufijo)\b/i.test(inner);

  if (!isImplicit && !isCorrupted && !isPrefix && !isSuffix) return null;

  const nameMatch = inner.match(/["«“]([^"»”]+)["»”]/);
  const modName = nameMatch ? nameMatch[1].trim() : undefined;
  const tierMatch = inner.match(/\b(?:Tier|Nivel):\s*(\d+)/i);
  const tierHint = tierMatch ? Number(tierMatch[1]) : undefined;
  const forgemark = /\b(?:Forgemark|Forjamarca)\b/i.test(inner);
  const conqueror =
    forgemark ||
    /\b(?:CoW|Conqueror|Conquistador|Bloodmark|Warlord|Crusader|Hunter|Redeemer)\b/i.test(
      inner,
    );
  const desecrated = /\b(?:Desecrated|Profanado|Abyssal)\b/i.test(inner);
  const fractured = /\b(?:Fractured|Fracturado)\b/i.test(inner);
  const essence = /\b(?:Essence|Esencia)\b/i.test(inner);

  const kind: ParsedAdvHeader['kind'] = isCorrupted
    ? 'corrupted'
    : isImplicit
    ? 'implicit'
    : isSuffix
    ? 'suffix'
    : 'prefix';

  return {
    rawHeader: trimmed,
    kind,
    modName,
    tierHint,
    conqueror,
    forgemark,
    desecrated,
    fractured,
    essence,
  };
}

function isPureReminderLine(line: string): boolean {
  const t = line.trim();
  // PoE 2 Ctrl+Alt+C italicized reminder notes appear on their own line wrapped in (...)
  // Verified across 100% of RePoE: 0 real modifiers start with '(' and end with ')'.
  return /^\([^)]+[A-Za-zÀ-ÿ][^)]*\)$/.test(t);
}

function decomposeSummedRunes(
  options: Array<{ aug: AugmentMeta; val: number }>,
  targetVal: number,
  maxSlots: number,
): string[] | null {
  if (options.length === 0 || maxSlots < 2) return null;

  // Deduplicate by numeric value, preferring higher/standard rune IDs deterministically
  const byVal = new Map<number, AugmentMeta>();
  for (const opt of options) {
    if (!byVal.has(opt.val)) byVal.set(opt.val, opt.aug);
  }
  const unique = [...byVal.entries()]
    .map(([val, aug]) => ({ val, aug }))
    .sort((a, b) => b.val - a.val);

  for (let k = 2; k <= maxSlots; k++) {
    // 1. Prefer k identical runes (e.g. 32% = 2x 16% Iron Rune, 36% = 2x 18% Greater Iron Rune)
    for (const u of unique) {
      if (Math.abs(u.val * k - targetVal) < 0.01) {
        return Array(k).fill(u.aug.id);
      }
    }
    // 2. Otherwise search k-combination with repetition (e.g. 30% = 14% Lesser + 16% Regular Iron Rune)
    const picked: string[] = [];
    const dfs = (startIdx: number, remainCount: number, remainSum: number): boolean => {
      if (remainCount === 0) return Math.abs(remainSum) < 0.01;
      for (let i = startIdx; i < unique.length; i++) {
        const u = unique[i];
        if (u.val > remainSum + 0.01) continue;
        picked.push(u.aug.id);
        if (dfs(i, remainCount - 1, remainSum - u.val)) return true;
        picked.pop();
      }
      return false;
    };
    if (dfs(0, k, targetVal)) return picked;
  }
  return null;
}

function matchRuneLine(
  rawLine: string,
  base: BaseItem,
  augList: AugmentMeta[],
  detectedLang: 'en' | 'es',
  availableSockets: number,
): { augIds: string[]; displayClean: string } {
  const withoutTag = rawLine.replace(/\s*\((?:rune|runa)\)\s*$/i, '').trim();
  const lowerName = withoutTag.toLowerCase();

  // 1. Direct rune name match (e.g. "Greater Desert Rune (rune)")
  const byName = augList.find(
    (a) => a.name.en.toLowerCase() === lowerName || a.name.es.toLowerCase() === lowerName,
  );
  if (byName) return { augIds: [byName.id], displayClean: withoutTag };

  // 2. Effect text + exact numeric value match filtered by base compatibility
  const { clean, pattern: targetPat, numbers } = extractLineTokens(rawLine);

  const compatibleMatches: Array<{ aug: AugmentMeta; exactValue: boolean; singleVal?: number }> = [];
  for (const aug of augList) {
    const eff = matchAugmentEffectForBase(aug, base);
    if (!eff) continue;
    const texts = eff.text[detectedLang]?.length ? eff.text[detectedLang] : eff.text.en;
    for (const tx of texts) {
      if (normalizeLinePattern(tx) !== targetPat) continue;
      const effNums = (tx.match(/-?\d+(?:\.\d+)?/g) ?? []).map((n) => Number(n));
      const exactValue =
        numbers.length > 0 &&
        effNums.length === numbers.length &&
        effNums.every((v, idx) => Math.abs(v - numbers[idx]) < 0.01);
      compatibleMatches.push({
        aug,
        exactValue,
        singleVal: effNums.length === 1 ? effNums[0] : undefined,
      });
      break;
    }
  }

  const exactCompat = compatibleMatches.find((m) => m.exactValue);
  if (exactCompat) return { augIds: [exactCompat.aug.id], displayClean: clean };

  // 3. Decompose summed rune lines across multiple sockets (e.g. "30% increased Physical Damage (rune)" -> 14% + 16%)
  if (numbers.length === 1 && availableSockets >= 2) {
    const singleValOpts = compatibleMatches
      .filter((m): m is { aug: AugmentMeta; exactValue: boolean; singleVal: number } => m.singleVal !== undefined)
      .map((m) => ({ aug: m.aug, val: m.singleVal }));
    const decomposed = decomposeSummedRunes(singleValOpts, numbers[0], availableSockets);
    if (decomposed) return { augIds: decomposed, displayClean: clean };
  }

  // 4. Fallback: exact single-rune match across any effect target
  for (const aug of augList) {
    for (const eff of aug.effects) {
      const texts = eff.text[detectedLang]?.length ? eff.text[detectedLang] : eff.text.en;
      for (const tx of texts) {
        if (normalizeLinePattern(tx) !== targetPat) continue;
        const effNums = (tx.match(/-?\d+(?:\.\d+)?/g) ?? []).map((n) => Number(n));
        if (
          numbers.length > 0 &&
          effNums.length === numbers.length &&
          effNums.every((v, idx) => Math.abs(v - numbers[idx]) < 0.01)
        ) {
          return { augIds: [aug.id], displayClean: clean };
        }
      }
    }
  }

  // Never downgrade to a wrong-tier rune (e.g. +10% for +18%): preserve exact parsed line
  return { augIds: [], displayClean: clean };
}

function isIgnoredMetaLine(line: string, base: BaseItem): boolean {
  if (IGNORE_PREFIXES.some((p) => line.startsWith(p))) return true;
  const lower = line.toLowerCase();
  if (lower === base.name.en.toLowerCase() || lower === base.name.es.toLowerCase()) return true;
  if (/^(?:Fractured Item|Objeto fracturado|Runeforged|Forjado con runas)$/i.test(line)) return true;
  if (/^(?:\d+\s+(?:Str|Dex|Int|Fue|Des)|Level\s+\d+|Nivel\s+\d+)$/i.test(line)) return true;
  return false;
}

/**
 * Parses real in-game item requirements from either single-line (`Requires: Level 45, 78 (unmet) Str, 56 Dex`)
 * or multi-line (`Requirements:\nLevel: 45\nStr: 78\nDex: 56`) EN/ES clipboard blocks.
 */
export function parseItemRequirements(rawText: string): ItemRequirements | null {
  const normalized = rawText.replace(/\r\n/g, '\n');

  // 1. Single-line format: "Requires: Level 45, 78 (unmet) Str, 56 Dex, 20 Int"
  const singleMatch = normalized.match(/^(?:Requires|Requiere):\s*(.+)$/im);
  if (singleMatch) {
    const body = singleMatch[1];
    const lvlM = body.match(/(?:Level|Nivel)\s+(\d+)/i);
    const strM = body.match(/(\d+)(?:\s*\([^)]+\))?\s+(?:Str|Fue|Fuer|Strength|Fuerza)\b/i);
    const dexM = body.match(/(\d+)(?:\s*\([^)]+\))?\s+(?:Dex|Des|Dexterity|Destreza)\b/i);
    const intM = body.match(/(\d+)(?:\s*\([^)]+\))?\s+(?:Int|Intelligence|Inteligencia)\b/i);
    if (lvlM || strM || dexM || intM) {
      return {
        level: lvlM ? Number(lvlM[1]) : 0,
        str: strM ? Number(strM[1]) : 0,
        dex: dexM ? Number(dexM[1]) : 0,
        int: intM ? Number(intM[1]) : 0,
      };
    }
  }

  // 2. Multi-line Requirements / Requisitos section
  const sections = normalized.split(/\n-{4,}\n/);
  for (const sec of sections) {
    if (!/^(?:Requirements|Requisitos):/im.test(sec.trim())) continue;
    const lvlM = sec.match(/^(?:Level|Nivel):\s*(\d+)/im);
    const strM = sec.match(/^(?:Str|Fue|Fuer|Strength|Fuerza):\s*(\d+)/im);
    const dexM = sec.match(/^(?:Dex|Des|Dexterity|Destreza):\s*(\d+)/im);
    const intM = sec.match(/^(?:Int|Intelligence|Inteligencia):\s*(\d+)/im);
    if (lvlM || strM || dexM || intM) {
      return {
        level: lvlM ? Number(lvlM[1]) : 0,
        str: strM ? Number(strM[1]) : 0,
        dex: dexM ? Number(dexM[1]) : 0,
        int: intM ? Number(intM[1]) : 0,
      };
    }
  }

  return null;
}

/**
 * Extracts reported game header stats (Armour, Evasion, ES, Ward, Runic Ward, Block,
 * Quality, Physical Damage, Crit, APS) from clipboard text for post-import verification.
 */
export function extractReportedHeaderStats(rawText: string): ReportedHeaderStats {
  const normalized = rawText.replace(/\r\n/g, '\n');
  const out: ReportedHeaderStats = {};

  const numField = (re: RegExp): number | undefined => {
    const m = normalized.match(re);
    return m ? Number(m[1]) : undefined;
  };

  out.armour = numField(/^(?:Armour|Armadura):\s*(\d+)/im);
  out.evasion = numField(/^(?:Evasion Rating|Evasion|Evasión):\s*(\d+)/im);
  out.energyShield = numField(/^(?:Energy Shield|Escudo de energía|Escudo de energia):\s*(\d+)/im);
  out.ward = numField(/^(?:Ward|Resguardo):\s*(\d+)/im);
  out.runicWard = numField(/^(?:Runic Ward|Resguardo rúnico|Resguardo runico):\s*(\d+)/im);
  out.block = numField(/^(?:Block Chance|Probabilidad de bloqueo):\s*(\d+)%/im);

  const qualM = normalized.match(/(?:Quality|Calidad)(?:\s*\([^)]+\))?:\s*\+?(\d+)\s*%/i);
  if (qualM) out.quality = Number(qualM[1]);

  const dmgField = (re: RegExp): { min: number; max: number } | undefined => {
    const m = normalized.match(re);
    return m ? { min: Number(m[1]), max: Number(m[2]) } : undefined;
  };

  out.physDamage = dmgField(
    /^(?:Physical Damage|Daño físico|Daño fisico):\s*(\d+)\s*[-–—]\s*(\d+)/im,
  );
  out.fireDamage = dmgField(/^(?:Fire Damage|Daño de fuego):\s*(\d+)\s*[-–—]\s*(\d+)/im);
  out.coldDamage = dmgField(
    /^(?:Cold Damage|Daño de frío|Daño de frio):\s*(\d+)\s*[-–—]\s*(\d+)/im,
  );
  out.lightningDamage = dmgField(
    /^(?:Lightning Damage|Daño de rayo):\s*(\d+)\s*[-–—]\s*(\d+)/im,
  );
  out.chaosDamage = dmgField(/^(?:Chaos Damage|Daño de caos):\s*(\d+)\s*[-–—]\s*(\d+)/im);

  out.critChance = numField(
    /^(?:Critical Hit Chance|Probabilidad de impacto crítico|Probabilidad de impacto critico):\s*(\d+(?:\.\d+)?)%/im,
  );
  out.aps = numField(/^(?:Attacks per Second|Ataques por segundo):\s*(\d+(?:\.\d+)?)/im);

  return out;
}

/**
 * Layer 2 — Post-import verification: compares computed stats (`computeDisplayStats`)
 * and imported modifier counts against the game's reported clipboard header values and
 * `{ Prefix / Suffix / Implicit }` block counts. Generates a ready-to-copy diagnostic report.
 */
export function verifyImportedItem(params: {
  rawText: string;
  item: Item;
  base: BaseItem;
  allMods: Record<string, ModDef>;
  phase2Data: Phase2Data | null;
  unresolvedLines: string[];
  usedAdvancedFormat: boolean;
  recommendAdvancedCopy: boolean;
  expectedCounts?: {
    prefix: number;
    suffix: number;
    implicit: number;
    corruptedImplicit: number;
  };
}): ImportVerificationReport {
  const {
    rawText,
    item,
    base,
    allMods,
    phase2Data,
    unresolvedLines,
    usedAdvancedFormat,
    expectedCounts,
  } = params;

  const augMap = phase2Data
    ? new Map(phase2Data.augments.map((a) => [a.id, a]))
    : undefined;
  const computed = computeDisplayStats(item, base, allMods, augMap);
  const reported = extractReportedHeaderStats(rawText);
  const discrepancies: StatDiscrepancy[] = [];

  const checkInt = (field: string, label: string, exp?: number, act?: number) => {
    if (exp === undefined) return;
    if (act === undefined || Math.abs(exp - act) > 1) {
      discrepancies.push({
        field,
        label,
        expected: String(exp),
        actual: act !== undefined ? String(act) : '—',
      });
    }
  };

  checkInt('armour', 'Armour', reported.armour, computed.armour?.value);
  checkInt('evasion', 'Evasion Rating', reported.evasion, computed.evasion?.value);
  checkInt('energyShield', 'Energy Shield', reported.energyShield, computed.energyShield?.value);
  checkInt('ward', 'Ward', reported.ward, computed.ward?.value);
  checkInt('runicWard', 'Runic Ward', reported.runicWard, item.runicWard);
  checkInt('block', 'Block Chance', reported.block, computed.block?.value);
  checkInt('quality', 'Quality', reported.quality, item.quality);

  const checkDamage = (
    field: string,
    label: string,
    exp?: { min: number; max: number },
    act?: { min: number; max: number },
  ) => {
    if (!exp) return;
    if (
      !act ||
      Math.abs(exp.min - act.min) > 1 ||
      Math.abs(exp.max - act.max) > 1
    ) {
      discrepancies.push({
        field,
        label,
        expected: `${exp.min}-${exp.max}`,
        actual: act ? `${act.min}-${act.max}` : '—',
      });
    }
  };

  checkDamage('physDamage', 'Physical Damage', reported.physDamage, computed.physDamage);
  checkDamage('fireDamage', 'Fire Damage', reported.fireDamage, computed.fireDamage);
  checkDamage('coldDamage', 'Cold Damage', reported.coldDamage, computed.coldDamage);
  checkDamage('lightningDamage', 'Lightning Damage', reported.lightningDamage, computed.lightningDamage);
  checkDamage('chaosDamage', 'Chaos Damage', reported.chaosDamage, computed.chaosDamage);

  if (reported.aps !== undefined) {
    if (computed.aps === undefined || Math.abs(reported.aps - computed.aps.value) > 0.02) {
      discrepancies.push({
        field: 'aps',
        label: 'Attacks per Second',
        expected: String(reported.aps),
        actual: computed.aps !== undefined ? String(computed.aps.value) : '—',
      });
    }
  }

  if (reported.critChance !== undefined) {
    if (
      computed.critChance === undefined ||
      Math.abs(reported.critChance - computed.critChance.value) > 0.02
    ) {
      discrepancies.push({
        field: 'critChance',
        label: 'Critical Hit Chance',
        expected: `${reported.critChance}%`,
        actual: computed.critChance !== undefined ? `${computed.critChance.value}%` : '—',
      });
    }
  }

  const actualCounts = {
    prefix: item.prefixes.length,
    suffix: item.suffixes.length,
    implicit: item.implicits.length,
    corruptedImplicit: item.corruptedImplicits.length,
  };

  if (expectedCounts) {
    if (expectedCounts.prefix !== actualCounts.prefix) {
      discrepancies.push({
        field: 'prefixes',
        label: 'Prefixes',
        expected: String(expectedCounts.prefix),
        actual: String(actualCounts.prefix),
      });
    }
    if (expectedCounts.suffix !== actualCounts.suffix) {
      discrepancies.push({
        field: 'suffixes',
        label: 'Suffixes',
        expected: String(expectedCounts.suffix),
        actual: String(actualCounts.suffix),
      });
    }
    if (expectedCounts.implicit !== actualCounts.implicit) {
      discrepancies.push({
        field: 'implicits',
        label: 'Implicits',
        expected: String(expectedCounts.implicit),
        actual: String(actualCounts.implicit),
      });
    }
    if (expectedCounts.corruptedImplicit !== actualCounts.corruptedImplicit) {
      discrepancies.push({
        field: 'corruptedImplicits',
        label: 'Corrupted Implicits',
        expected: String(expectedCounts.corruptedImplicit),
        actual: String(actualCounts.corruptedImplicit),
      });
    }
  }

  const recommendAdvancedCopy =
    params.recommendAdvancedCopy ||
    (!usedAdvancedFormat && (discrepancies.length > 0 || unresolvedLines.length > 0));

  const ok =
    discrepancies.length === 0 && unresolvedLines.length === 0 && !recommendAdvancedCopy;

  const diagLines: string[] = [
    '=== PoE2 Craft Bench Import Diagnostic ===',
    `Base: ${base.name.en} (${base.id})`,
    `Format: ${usedAdvancedFormat ? 'Ctrl+Alt+C (Advanced)' : 'Ctrl+C (Simple)'}`,
    `Imported Counts: P=${actualCounts.prefix} S=${actualCounts.suffix} I=${actualCounts.implicit} CI=${actualCounts.corruptedImplicit}`,
  ];
  if (expectedCounts) {
    diagLines.push(
      `Expected Counts: P=${expectedCounts.prefix} S=${expectedCounts.suffix} I=${expectedCounts.implicit} CI=${expectedCounts.corruptedImplicit}`,
    );
  }
  if (discrepancies.length > 0) {
    diagLines.push('--- Discrepancies ---');
    for (const d of discrepancies) {
      diagLines.push(`- ${d.label}: Game=${d.expected} vs Imported=${d.actual}`);
    }
  }
  if (unresolvedLines.length > 0) {
    diagLines.push('--- Unresolved Blocks/Lines ---');
    for (const u of unresolvedLines) diagLines.push(`- ${u}`);
  }
  diagLines.push('--- Clipboard Input ---', rawText.trim());

  return {
    ok,
    usedAdvancedFormat,
    recommendAdvancedCopy,
    expectedCounts,
    actualCounts,
    discrepancies,
    unresolvedLines,
    diagnosticReport: diagLines.join('\n'),
  };
}

/**
 * Synchronous pure parser given the resolved BaseItem and loaded class/phase2 datasets.
 * Uses an order-independent structural multiset matcher (1..4+ lines), slot-aware number
 * extraction, full RePoE pool indexing (including Essence special mods), zero silent drops,
 * and automatic post-import stat & modifier-count verification.
 */
export function parseItemTextWithData(
  rawText: string,
  base: BaseItem,
  classData: ClassData,
  corruptedData: CorruptedData | null,
  phase2Data: Phase2Data | null,
): ParseItemResult {
  const detectedLang = detectPasteLang(rawText);
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return { ok: false, detectedLang, matchedCount: 0, unresolvedLines: [], error: 'Empty text' };
  }

  const item = createItemFromBase(
    base,
    Math.max(base.dropLevel, 1),
    '1.0.1.2.2',
    classData.classMeta.affixLimits,
    classData.implicitMods,
  );
  item.implicits = [];
  item.prefixes = [];
  item.suffixes = [];
  item.corruptedImplicits = [];
  item.customAugmentLines = undefined;

  // Parse header fields
  const rarityMatch = normalized.match(
    /(?:Rarity|Rareza):\s*(Normal|Magic|Mágico|Magico|Rare|Raro|Unique|Único)/i,
  );
  if (rarityMatch) {
    const r = rarityMatch[1].toLowerCase();
    item.rarity =
      r === 'magic' || r === 'mágico' || r === 'magico'
        ? 'magic'
        : r === 'rare' || r === 'raro'
        ? 'rare'
        : 'normal';
  }

  const ilvlMatch = normalized.match(/(?:Item Level|Nivel de objeto):\s*(\d+)/i);
  if (ilvlMatch) item.ilvl = Math.max(1, Math.min(100, Number(ilvlMatch[1])));

  const qualMatch = normalized.match(
    /(?:Quality|Calidad)(?:\s*\(([^)]+)\))?:\s*\+?(\d+)\s*%(?:\s*\((?:augmented|aumentado)\))?/i,
  );
  if (qualMatch) {
    item.quality = Math.max(0, Math.min(40, Number(qualMatch[2])));
    if (qualMatch[1]) {
      const foundCat = CATALYST_NAME_MAP.find(([re]) => re.test(qualMatch[1]));
      if (foundCat) item.catalystType = foundCat[1];
    }
  }

  const runicWardMatch = normalized.match(
    /(?:Runic Ward|Resguardo rúnico|Resguardo runico):\s*(\d+)(?:\s*\((?:augmented|aumentado)\))?/i,
  );
  if (runicWardMatch) {
    item.runicWard = Number(runicWardMatch[1]);
  }

  // Parse real in-game Requirements (single-line "Requires: Level 45, 78 (unmet) Str, 56 Dex"
  // or multi-line "Requirements:\nLevel: 45\nStr: 78\nDex: 56")
  const parsedReqs = parseItemRequirements(normalized);
  if (parsedReqs) {
    item.reqs = parsedReqs;
  }

  const sockMatch = normalized.match(/(?:Sockets|Engarces):\s*([S\s]+)/i);
  if (sockMatch) {
    const count = (sockMatch[1].match(/S/gi) ?? []).length;
    if (count > 0) {
      item.sockets = Math.min(base.maxSockets || count, count);
      item.socketedAugments = Array(item.sockets).fill(null);
    }
  }

  const statsIndex = getMergedStatsIndex(classData, corruptedData, phase2Data, detectedLang);

  // Pre-indexed multiset pools (cached per mods+statsIndex+lang)
  const explPool = getOrBuildPoolIndex(classData.mods, detectedLang, statsIndex, 'explicit');
  const impPool = getOrBuildPoolIndex(classData.implicitMods, detectedLang, statsIndex, 'implicit');
  const corrPool = corruptedData
    ? getOrBuildPoolIndex(corruptedData.mods, detectedLang, statsIndex, 'corrupted')
    : null;
  const desPool = phase2Data
    ? getOrBuildPoolIndex(phase2Data.desecratedMods, detectedLang, statsIndex, 'desecrated')
    : null;
  const conqPool = phase2Data
    ? getOrBuildPoolIndex(phase2Data.conquerorsMods, detectedLang, statsIndex, 'conqueror')
    : null;
  const essPool = phase2Data?.essenceSpecialMods
    ? getOrBuildPoolIndex(phase2Data.essenceSpecialMods, detectedLang, statsIndex, 'essence')
    : null;

  const augList: AugmentMeta[] = phase2Data?.augments ?? [];
  const allModsForVerify: Record<string, ModDef> = {
    ...classData.implicitMods,
    ...classData.mods,
    ...(corruptedData?.mods ?? {}),
    ...(phase2Data?.desecratedMods ?? {}),
    ...(phase2Data?.conquerorsMods ?? {}),
    ...(phase2Data?.essenceSpecialMods ?? {}),
  };

  let matchedCount = 0;
  let usedAdvancedFormat = false;
  let simpleCtrlCOutOfRange = false;
  const unresolvedLines: string[] = [];
  const expectedCounts = { prefix: 0, suffix: 0, implicit: 0, corruptedImplicit: 0 };

  const sections = normalized.split(/\n-{4,}\n/).map((sec) =>
    sec
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean),
  );

  const pushRune = (rawLine: string) => {
    const filledSockets = item.socketedAugments.filter(Boolean).length;
    const maxCap = Math.max(item.sockets, base.maxSockets || 2);
    const availableSockets = Math.max(1, maxCap - filledSockets);
    const { augIds, displayClean } = matchRuneLine(
      rawLine,
      base,
      augList,
      detectedLang,
      availableSockets,
    );
    if (augIds.length > 0) {
      for (const augId of augIds) {
        const emptyIdx = item.socketedAugments.findIndex((s) => !s);
        if (emptyIdx !== -1) {
          item.socketedAugments[emptyIdx] = augId;
        } else if (item.sockets < maxCap) {
          item.sockets += 1;
          item.socketedAugments.push(augId);
        }
        matchedCount++;
      }
      return;
    }
    if (!item.customAugmentLines) {
      item.customAugmentLines = Array(Math.max(item.sockets, 1)).fill(null);
    }
    const emptyIdx = item.socketedAugments.findIndex(
      (s, idx) => !s && !item.customAugmentLines?.[idx],
    );
    if (emptyIdx !== -1) {
      item.customAugmentLines[emptyIdx] = displayClean;
    } else if (item.sockets < maxCap) {
      item.sockets += 1;
      item.socketedAugments.push(null);
      item.customAugmentLines.push(displayClean);
    } else {
      item.customAugmentLines.push(displayClean);
    }
    matchedCount++;
  };

  type ResolveOutcome = { matched: true; allFit: boolean } | { matched: false; reason: string };

  const resolveModifierBlock = (
    blockLines: string[],
    header: ParsedAdvHeader | null,
    requireAllFit = false,
  ): ResolveOutcome => {
    const extracted = blockLines.map((l) => extractLineTokens(l)).filter((e) => e.pattern.length > 0);
    if (extracted.length === 0) {
      return { matched: false, reason: 'Empty modifier block' };
    }

    const isImplicit =
      header?.kind === 'implicit' || extracted.some((e) => e.tags.implicit);
    const isCorruptedBlock = header?.kind === 'corrupted';
    const isFractured =
      Boolean(header?.fractured) || extracted.some((e) => e.tags.fractured);
    const isDesecrated =
      Boolean(header?.desecrated) || extracted.some((e) => e.tags.desecrated);
    const isConqueror =
      Boolean(header?.conqueror) || extracted.some((e) => e.tags.conqueror);
    const isForgemarkExplicit =
      Boolean(header?.forgemark) || extracted.some((e) => e.tags.forgemark);
    const isEssence =
      Boolean(header?.essence) || extracted.some((e) => e.tags.essence);

    // 1. Implicit / Corrupted Implicit blocks NEVER go to explicit prefixes/suffixes
    if (isImplicit || isCorruptedBlock) {
      const impPools: PoolIndex[] = isCorruptedBlock
        ? [corrPool, impPool].filter((p): p is PoolIndex => p !== null)
        : [impPool, corrPool].filter((p): p is PoolIndex => p !== null);

      const preferredOrigins = new Set<CandidateVariant['origin']>(
        isCorruptedBlock ? ['corrupted'] : ['implicit'],
      );
      const impMatch = pickBestFromPools(extracted, impPools, {
        base,
        modNameHint: header?.modName,
        tierHint: header?.tierHint,
        preferredOrigins,
        requireAllFit,
      });

      if (!impMatch) {
        return { matched: false, reason: 'No matching implicit modifier in pool' };
      }
      const roll: ModRoll = {
        uid: nextUid('imp'),
        modId: impMatch.variant.mod.id,
        values: impMatch.rawValues,
        fractured: false,
        favorite: false,
      };
      if (impMatch.variant.origin === 'corrupted' || isCorruptedBlock) {
        item.corruptedImplicits.push(roll);
      } else {
        item.implicits.push(roll);
      }
      matchedCount++;
      return { matched: true, allFit: impMatch.allFit };
    }

    // 2. Explicit modifier matching across ALL explicit + league + essence pools simultaneously
    const sideHint: AffixSide | undefined =
      header?.kind === 'prefix' ? 'prefix' : header?.kind === 'suffix' ? 'suffix' : undefined;
    const preferredOrigins = new Set<CandidateVariant['origin']>();
    if (isDesecrated) preferredOrigins.add('desecrated');
    if (isConqueror) preferredOrigins.add('conqueror');
    if (isEssence) preferredOrigins.add('essence');

    const explicitPools: PoolIndex[] = [explPool, desPool, conqPool, essPool].filter(
      (p): p is PoolIndex => p !== null,
    );

    const best = pickBestFromPools(extracted, explicitPools, {
      base,
      sideHint,
      tierHint: header?.tierHint,
      modNameHint: header?.modName,
      preferredOrigins: preferredOrigins.size > 0 ? preferredOrigins : undefined,
      requireAllFit,
    });

    if (!best) {
      return { matched: false, reason: 'No matching modifier in pool' };
    }

    const side: AffixSide =
      sideHint ?? (best.variant.mod.side === 'suffix' ? 'suffix' : 'prefix');
    const finalDes = isDesecrated || best.variant.origin === 'desecrated';
    const finalConq = isConqueror || isForgemarkExplicit || best.variant.origin === 'conqueror';
    const finalEss = isEssence || best.variant.origin === 'essence';
    const finalForgemark = isForgemarkExplicit || (finalConq && isFractured);
    // Keep `fractured` strictly for standard Fractured mods (not CoW/Forgemark locked mods)
    const finalFractured = isFractured && !finalForgemark && !finalConq;

    const roll: ModRoll = {
      uid: nextUid('impmod'),
      modId: best.variant.mod.id,
      values: best.rawValues,
      fractured: finalFractured,
      favorite: false,
      desecrated: finalDes || undefined,
      conqueror: finalConq || undefined,
      forgemark: finalForgemark || undefined,
      essence: finalEss || undefined,
    };

    const arr = side === 'prefix' ? item.prefixes : item.suffixes;
    const cap = side === 'prefix' ? item.affixLimits.prefix : item.affixLimits.suffix;
    if (arr.length >= cap) {
      return {
        matched: false,
        reason: `${side === 'prefix' ? 'Prefix' : 'Suffix'} slots full (${arr.length}/${cap})`,
      };
    }

    arr.push(roll);
    matchedCount++;
    return { matched: true, allFit: best.allFit };
  };

  // Process all sections after the header section that contained the base name
  // (e.g. skips section 1 when PoE 2 inserts "You cannot use this item... \n --------" before name+base)
  if (item.rarity === 'rare') {
    const rareName = extractRareItemName(sections, base);
    if (rareName) item.name = rareName;
  }

  const baseSectionIdx = findBaseSectionIndex(sections, base);
  for (let secIdx = baseSectionIdx + 1; secIdx < sections.length; secIdx++) {
    const secLines = sections[secIdx];
    const hasAdvHeaders = secLines.some((l) => parseAdvancedHeader(l) !== null);

    if (hasAdvHeaders) {
      usedAdvancedFormat = true;
      let curHeader: ParsedAdvHeader | null = null;
      let curLines: string[] = [];

      const flushBlock = () => {
        if (!curHeader && curLines.length === 0) return;
        const nonRune: string[] = [];
        for (const ln of curLines) {
          if (/\((?:rune|runa)\)\s*$/i.test(ln)) {
            pushRune(ln);
          } else {
            nonRune.push(ln);
          }
        }

        if (curHeader) {
          if (curHeader.kind === 'prefix') expectedCounts.prefix++;
          else if (curHeader.kind === 'suffix') expectedCounts.suffix++;
          else if (curHeader.kind === 'implicit') expectedCounts.implicit++;
          else if (curHeader.kind === 'corrupted') expectedCounts.corruptedImplicit++;
        }

        if (nonRune.length === 0) {
          if (curHeader) {
            unresolvedLines.push(`${curHeader.rawHeader} — Empty modifier block (no stat lines)`);
          }
          curLines = [];
          return;
        }

        const res = resolveModifierBlock(nonRune, curHeader, false);
        if (!res.matched) {
          const headerTag = curHeader ? `${curHeader.rawHeader} ` : '';
          unresolvedLines.push(`${headerTag}${nonRune.join(' / ')} — ${res.reason}`);
        }
        curLines = [];
      };

      for (const line of secLines) {
        if (/^(Corrupted|Corrupto)$/i.test(line)) {
          flushBlock();
          curHeader = null;
          item.corrupted = true;
          continue;
        }
        if (/^(Mirrored|Espejado)$/i.test(line)) {
          flushBlock();
          curHeader = null;
          item.mirrored = true;
          continue;
        }
        const adv = parseAdvancedHeader(line);
        if (adv) {
          flushBlock();
          curHeader = adv;
          continue;
        }
        // Only ignore section metadata lines BEFORE any { ... } header has started
        if (!curHeader && isIgnoredMetaLine(line, base)) continue;
        // Skip italicized pure parenthetical game reminder lines inside Ctrl+Alt+C blocks
        if (curHeader && isPureReminderLine(line)) continue;
        curLines.push(line);
      }
      flushBlock();
    } else {
      // Standard Ctrl+C section: consume header/meta/runes, then match subsets (4->3->2->1) in ANY order
      const modLines: string[] = [];
      for (const line of secLines) {
        if (/^(Corrupted|Corrupto)$/i.test(line)) {
          item.corrupted = true;
          continue;
        }
        if (/^(Mirrored|Espejado)$/i.test(line)) {
          item.mirrored = true;
          continue;
        }
        if (isIgnoredMetaLine(line, base)) continue;
        if (isPureReminderLine(line)) continue;
        if (/\((?:rune|runa)\)\s*$/i.test(line)) {
          pushRune(line);
          continue;
        }
        modLines.push(line);
      }

      const used = new Array<boolean>(modLines.length).fill(false);

      const sameImplicitFlag = (idxs: number[]): boolean => {
        const flags = idxs.map((idx) => /\((?:implicit|implícito|implicito)\)\s*$/i.test(modLines[idx]));
        return flags.every((f) => f === flags[0]);
      };

      // Pass 1: Contiguous spans of size 4, 3, 2 (strict allFit required so unrelated mods never merge)
      for (const span of [4, 3, 2]) {
        for (let i = 0; i + span <= modLines.length; i++) {
          const idxs: number[] = [];
          for (let k = 0; k < span; k++) {
            if (!used[i + k]) idxs.push(i + k);
          }
          if (idxs.length !== span || !sameImplicitFlag(idxs)) continue;
          const slice = idxs.map((idx) => modLines[idx]);
          const res = resolveModifierBlock(slice, null, true);
          if (res.matched) {
            idxs.forEach((idx) => {
              used[idx] = true;
            });
          }
        }
      }

      // Pass 2: Non-contiguous combinations of size 3 and 2 among remaining lines (handles PoE 2 stat sorting)
      const remainingIdxs = () => modLines.map((_, idx) => idx).filter((idx) => !used[idx]);
      for (const size of [3, 2]) {
        let progressed = true;
        while (progressed) {
          progressed = false;
          const rem = remainingIdxs();
          if (rem.length < size || rem.length > 12) break;
          outer: for (let a = 0; a < rem.length; a++) {
            for (let b = a + 1; b < rem.length; b++) {
              if (size === 2) {
                const pair = [rem[a], rem[b]];
                if (!sameImplicitFlag(pair)) continue;
                const res = resolveModifierBlock(
                  pair.map((idx) => modLines[idx]),
                  null,
                  true,
                );
                if (res.matched) {
                  pair.forEach((idx) => {
                    used[idx] = true;
                  });
                  progressed = true;
                  break outer;
                }
              } else {
                for (let c = b + 1; c < rem.length; c++) {
                  const triple = [rem[a], rem[b], rem[c]];
                  if (!sameImplicitFlag(triple)) continue;
                  const res = resolveModifierBlock(
                    triple.map((idx) => modLines[idx]),
                    null,
                    true,
                  );
                  if (res.matched) {
                    triple.forEach((idx) => {
                      used[idx] = true;
                    });
                    progressed = true;
                    break outer;
                  }
                }
              }
            }
          }
        }
      }

      // Pass 3: Single lines (Layer 1 invariant: zero silent drops!)
      for (let i = 0; i < modLines.length; i++) {
        if (used[i]) continue;
        const single = modLines[i];
        const res = resolveModifierBlock([single], null, false);
        if (res.matched) {
          used[i] = true;
          if (!res.allFit) {
            simpleCtrlCOutOfRange = true;
          }
        } else {
          unresolvedLines.push(`${single} — ${res.reason}`);
        }
      }
    }
  }

  // PoE 2 Ctrl+Alt+C disambiguation:
  // A standard Fracturing Orb allows at most 1 Fractured modifier per item.
  // Conquerors of Wraeclast (CoW) Forgemark-reforged items serialize their locked
  // Forgemark modifiers as `{ Fractured Prefix/Suffix Modifier ... }` in the clipboard.
  // Whenever an item has >= 2 explicit `{ Fractured ... }` modifiers, reclassify them
  // cleanly as CoW / Forgemark locked modifiers (`conqueror: true, forgemark: true, fractured: false`).
  const rawFracturedRolls = [...item.prefixes, ...item.suffixes].filter((r) => r.fractured);
  if (rawFracturedRolls.length >= 2) {
    for (const r of rawFracturedRolls) {
      r.fractured = false;
      r.conqueror = true;
      r.forgemark = true;
    }
  }

  const totalExp = item.prefixes.length + item.suffixes.length;
  if (!rarityMatch) {
    item.rarity = totalExp === 0 ? 'normal' : totalExp <= 2 ? 'magic' : 'rare';
  }

  const verification = verifyImportedItem({
    rawText: normalized,
    item,
    base,
    allMods: allModsForVerify,
    phase2Data,
    unresolvedLines,
    usedAdvancedFormat,
    recommendAdvancedCopy: !usedAdvancedFormat && simpleCtrlCOutOfRange,
    expectedCounts: usedAdvancedFormat ? expectedCounts : undefined,
  });

  return {
    ok: true,
    item,
    base,
    detectedLang,
    matchedCount,
    unresolvedLines,
    verification,
  };
}

export function exportItemToText(
  item: Item,
  base: BaseItem,
  classData: ClassData,
  corruptedData: CorruptedData | null,
  phase2Data: Phase2Data | null,
  lang: 'en' | 'es',
): string {
  const lines: string[] = [];
  const statsIndex: StatIndex = {
    ...(phase2Data ? (lang === 'es' ? phase2Data.statsEs : phase2Data.statsEn) : {}),
    ...(corruptedData ? (lang === 'es' ? corruptedData.statsEs : corruptedData.statsEn) : {}),
    ...(lang === 'es' ? classData.statsEs : classData.statsEn),
  };
  const allMods: Record<string, ModDef> = {
    ...classData.implicitMods,
    ...classData.mods,
    ...(corruptedData?.mods ?? {}),
    ...(phase2Data?.desecratedMods ?? {}),
    ...(phase2Data?.conquerorsMods ?? {}),
    ...(phase2Data?.essenceSpecialMods ?? {}),
  };

  lines.push(
    lang === 'es' ? `Clase de objeto: ${classData.classMeta.label.es}` : `Item Class: ${base.itemClass}`,
  );
  const rarityLabel =
    lang === 'es'
      ? item.rarity === 'rare'
        ? 'Raro'
        : item.rarity === 'magic'
        ? 'Mágico'
        : 'Normal'
      : item.rarity === 'rare'
      ? 'Rare'
      : item.rarity === 'magic'
      ? 'Magic'
      : 'Normal';
  lines.push(lang === 'es' ? `Rareza: ${rarityLabel}` : `Rarity: ${rarityLabel}`);
  if (item.rarity === 'rare' && item.name?.trim()) {
    lines.push(item.name.trim());
  }
  lines.push(base.name[lang]);
  lines.push('--------');

  if (item.quality > 0) {
    const catPart = item.catalystType ? ` (${item.catalystType})` : '';
    lines.push(
      lang === 'es' ? `Calidad${catPart}: +${item.quality}%` : `Quality${catPart}: +${item.quality}%`,
    );
  }
  if (item.runicWard && item.runicWard > 0) {
    lines.push(
      lang === 'es' ? `Resguardo rúnico: ${item.runicWard}` : `Runic Ward: ${item.runicWard}`,
    );
  }
  if (item.sockets > 0) {
    const sStr = Array(item.sockets).fill('S').join(' ');
    lines.push(lang === 'es' ? `Engarces: ${sStr}` : `Sockets: ${sStr}`);
  }
  lines.push(lang === 'es' ? `Nivel de objeto: ${item.ilvl}` : `Item Level: ${item.ilvl}`);

  if (item.corruptedImplicits.length > 0 || item.implicits.length > 0) {
    lines.push('--------');
    for (const imp of [...item.corruptedImplicits, ...item.implicits]) {
      const def = allMods[imp.modId];
      if (!def) continue;
      for (const ln of renderModLines(imp, def, lang, statsIndex)) {
        lines.push(`${ln} (implicit)`);
      }
    }
  }

  const sockAugs = item.socketedAugments.slice(0, item.sockets).filter(Boolean) as string[];
  const customAugs = (item.customAugmentLines ?? []).filter(Boolean) as string[];
  if ((sockAugs.length > 0 && phase2Data) || customAugs.length > 0) {
    lines.push('--------');
    if (phase2Data) {
      for (const augId of sockAugs) {
        const aug = phase2Data.augments.find((a) => a.id === augId);
        if (aug) lines.push(`${aug.name[lang]} (rune)`);
      }
    }
    for (const custom of customAugs) {
      lines.push(`${custom} (rune)`);
    }
  }

  if (item.prefixes.length > 0 || item.suffixes.length > 0) {
    lines.push('--------');
    for (const roll of [...item.prefixes, ...item.suffixes]) {
      const def = allMods[roll.modId];
      if (!def) continue;
      const suffix = roll.forgemark
        ? ' (forgemark)'
        : roll.fractured
        ? ' (fractured)'
        : roll.desecrated
        ? ' (desecrated)'
        : roll.conqueror
        ? ' (conqueror)'
        : '';
      for (const ln of renderModLines(roll, def, lang, statsIndex)) {
        lines.push(`${ln}${suffix}`);
      }
    }
  }

  if (item.corrupted) {
    lines.push('--------');
    lines.push(lang === 'es' ? 'Corrupto' : 'Corrupted');
  }
  if (item.mirrored) {
    lines.push('--------');
    lines.push(lang === 'es' ? 'Espejado' : 'Mirrored');
  }

  return lines.join('\n');
}

export function serializeBenchProject(data: {
  item: Item | null;
  spent: Partial<Record<string, number>>;
  activeOmens: string[];
  checkpoints: unknown[];
}): string {
  return JSON.stringify(
    { format: 'poe2-craft-bench', version: 2, exportedAt: new Date().toISOString(), ...data },
    null,
    2,
  );
}

export function parseBenchProjectJson(
  raw: string,
):
  | { ok: true; item: Item; checkpoints?: unknown[]; spent?: Partial<Record<string, number>> }
  | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed.format !== 'poe2-craft-bench' || !parsed.item || typeof parsed.item !== 'object') {
      return { ok: false, error: 'Invalid project JSON format' };
    }
    return {
      ok: true,
      item: parsed.item as Item,
      checkpoints: Array.isArray(parsed.checkpoints) ? parsed.checkpoints : undefined,
      spent: parsed.spent as Partial<Record<string, number>> | undefined,
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
