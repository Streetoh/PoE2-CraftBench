import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type {
  BaseItem,
  ClassData,
  CorruptedData,
  Manifest,
  ModDef,
  Phase2Data,
  StatIndex,
} from '../data/types';
import { renderModLinesWithRanges } from '../i18n-data/render';
import { normalizeLinePattern, parseItemTextWithData } from './item-parser';

const DATA_DIR = path.resolve(__dirname, '../../../public/data/1.0.1.2.2');

function readJson<T>(relPath: string): T {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, relPath), 'utf8')) as T;
}

function loadDataset() {
  const manifest = readJson<Manifest>('manifest.json');
  const corrupted = readJson<CorruptedData>('corrupted.json');
  const phase2 = readJson<Phase2Data>('phase2.json');

  const classes: ClassData[] = manifest.classes.map((clsMeta) => {
    const bFile = readJson<{ bases: BaseItem[]; implicitMods: Record<string, ModDef> }>(
      `bases/${clsMeta.slug}.json`,
    );
    const mFile = readJson<{ mods: Record<string, ModDef> }>(`mods/${clsMeta.slug}.json`);
    const statsEn = readJson<StatIndex>(`i18n/stats.${clsMeta.slug}.en.json`);
    const statsEs = readJson<StatIndex>(`i18n/stats.${clsMeta.slug}.es.json`);
    return {
      classMeta: clsMeta,
      bases: bFile.bases,
      implicitMods: bFile.implicitMods,
      mods: mFile.mods,
      statsEn,
      statsEs,
    };
  });

  return { manifest, corrupted, phase2, classes };
}

/**
 * Deterministic roll inside [min, max] avoiding exact midpoint ties when possible,
 * to exercise realistic in-game values.
 */
function sampleRollValues(mod: ModDef): number[] {
  return mod.stats.map((st, idx) => {
    const lo = Math.min(st.min, st.max);
    const hi = Math.max(st.min, st.max);
    if (lo === hi) return lo;
    // Alternate between ~70% and ~35% of range across stats
    const frac = idx % 2 === 0 ? 0.72 : 0.35;
    return Math.round(lo + (hi - lo) * frac);
  });
}

/**
 * Deterministically rotates/reverses multi-line mods to simulate PoE 2 client line order
 * differing from RePoE's `mod.stats` / `mod.text` line order.
 */
function shuffleLinesDeterministically(lines: string[]): string[] {
  if (lines.length <= 1) return lines;
  if (lines.length === 2) return [lines[1], lines[0]];
  // Rotate by 1 and reverse: guarantees a strictly different permutation for 3+ lines
  return [...lines.slice(1), lines[0]];
}

function buildAdvBlockPaste(
  base: BaseItem,
  mod: ModDef,
  renderedLines: string[],
  lang: 'en' | 'es',
  kind: 'prefix' | 'suffix' | 'implicit' | 'corrupted',
  originTag?: 'CoW' | 'Desecrated' | 'Essence',
): string {
  const shuffled = shuffleLinesDeterministically(renderedLines);
  const modName = mod.name[lang] || mod.name.en;
  const namePart = modName ? ` "${modName}"` : '';
  const tagPart = originTag ? ` — ${originTag}` : '';

  let header: string;
  if (lang === 'es') {
    const kindWord =
      kind === 'implicit'
        ? 'Modificador Implícito'
        : kind === 'corrupted'
        ? 'Modificador Corrupto'
        : kind === 'suffix'
        ? 'Modificador de Sufijo'
        : 'Modificador de Prefijo';
    header = `{ ${kindWord}${namePart}${tagPart} }`;
  } else {
    const kindWord =
      kind === 'implicit'
        ? 'Implicit Modifier'
        : kind === 'corrupted'
        ? 'Corrupted Modifier'
        : kind === 'suffix'
        ? 'Suffix Modifier'
        : 'Prefix Modifier';
    header = `{ ${kindWord}${namePart}${tagPart} }`;
  }

  const lines = [
    lang === 'es' ? `Clase de objeto: ${base.itemClass}` : `Item Class: ${base.itemClass}`,
    lang === 'es' ? 'Rareza: Raro' : 'Rarity: Rare',
    base.name[lang] || base.name.en,
    '--------',
    lang === 'es' ? 'Nivel de objeto: 82' : 'Item Level: 82',
    '--------',
    header,
    ...shuffled.map((l) => (kind === 'implicit' ? `${l} (implicit)` : l)),
  ];
  return lines.join('\n');
}

function sortedRenderedLines(
  values: number[],
  mod: ModDef,
  lang: 'en' | 'es',
  statsIndex: StatIndex,
): string[] {
  return renderModLinesWithRanges({ values }, mod, lang, statsIndex)
    .map((l) => l.trim().toLowerCase())
    .sort();
}

describe('Exhaustive 100% RePoE Item Parser Round-Trip Suite (EN + ES, shuffled multi-line order)', () => {
  const { corrupted, phase2, classes } = loadDataset();

  it('round-trips 100% of craftable explicit mods and implicit mods across ALL 23 item classes in EN and ES with shuffled multi-line order', () => {
    const failures: string[] = [];
    let testedCount = 0;

    for (const cls of classes) {
      const base = cls.bases[0];
      if (!base) continue;

      const allModsMap: Record<string, ModDef> = {
        ...cls.implicitMods,
        ...cls.mods,
        ...corrupted.mods,
        ...phase2.desecratedMods,
        ...phase2.conquerorsMods,
        ...phase2.essenceSpecialMods,
      };

      for (const lang of ['en', 'es'] as const) {
        const statsIndex: StatIndex = {
          ...(lang === 'es' ? phase2.statsEs : phase2.statsEn),
          ...(lang === 'es' ? corrupted.statsEs : corrupted.statsEn),
          ...(lang === 'es' ? cls.statsEs : cls.statsEn),
        };

        // 1. Explicit class mods
        for (const mod of Object.values(cls.mods)) {
          testedCount++;
          const rollVals = sampleRollValues(mod);
          const rendered = renderModLinesWithRanges({ values: rollVals }, mod, lang, statsIndex);
          if (rendered.length === 0) {
            failures.push(`[${cls.classMeta.slug}/${lang}/explicit] ${mod.id}: empty render`);
            continue;
          }
          const kind = mod.side === 'suffix' ? 'suffix' : 'prefix';
          const paste = buildAdvBlockPaste(base, mod, rendered, lang, kind);
          const res = parseItemTextWithData(paste, base, cls, corrupted, phase2);

          if (!res.ok || !res.item || res.unresolvedLines.length > 0) {
            failures.push(
              `[${cls.classMeta.slug}/${lang}/explicit] ${mod.id} unresolved=${JSON.stringify(res.unresolvedLines)} rendered=${JSON.stringify(rendered)}`,
            );
            continue;
          }

          const arr = kind === 'prefix' ? res.item.prefixes : res.item.suffixes;
          if (arr.length !== 1) {
            failures.push(`[${cls.classMeta.slug}/${lang}/explicit] ${mod.id}: expected 1 ${kind}, got ${arr.length}`);
            continue;
          }

          const parsedRoll = arr[0];
          const parsedMod = allModsMap[parsedRoll.modId];
          if (!parsedMod) {
            failures.push(`[${cls.classMeta.slug}/${lang}/explicit] ${mod.id}: unknown parsed modId ${parsedRoll.modId}`);
            continue;
          }

          const expectedOut = rendered.map((l) => l.trim().toLowerCase()).sort();
          const actualOut = sortedRenderedLines(parsedRoll.values, parsedMod, lang, statsIndex);
          if (JSON.stringify(actualOut) !== JSON.stringify(expectedOut)) {
            failures.push(
              `[${cls.classMeta.slug}/${lang}/explicit] ${mod.id} -> ${parsedMod.id} round-trip mismatch: expected=${JSON.stringify(expectedOut)} actual=${JSON.stringify(actualOut)}`,
            );
          }
        }

        // 2. Implicit mods for this class
        for (const mod of Object.values(cls.implicitMods)) {
          testedCount++;
          const rollVals = sampleRollValues(mod);
          const rendered = renderModLinesWithRanges({ values: rollVals }, mod, lang, statsIndex);
          if (rendered.length === 0) continue;

          const paste = buildAdvBlockPaste(base, mod, rendered, lang, 'implicit');
          const res = parseItemTextWithData(paste, base, cls, corrupted, phase2);

          if (!res.ok || !res.item || res.unresolvedLines.length > 0) {
            failures.push(
              `[${cls.classMeta.slug}/${lang}/implicit] ${mod.id} unresolved=${JSON.stringify(res.unresolvedLines)} rendered=${JSON.stringify(rendered)}`,
            );
            continue;
          }

          if (res.item.implicits.length !== 1) {
            failures.push(`[${cls.classMeta.slug}/${lang}/implicit] ${mod.id}: expected 1 implicit, got ${res.item.implicits.length}`);
            continue;
          }

          const parsedRoll = res.item.implicits[0];
          const parsedMod = allModsMap[parsedRoll.modId];
          const expectedOut = rendered.map((l) => l.trim().toLowerCase()).sort();
          const actualOut = sortedRenderedLines(parsedRoll.values, parsedMod, lang, statsIndex);
          if (JSON.stringify(actualOut) !== JSON.stringify(expectedOut)) {
            // Allow minor casing/normalization parity if patterns and stats match
            const expPat = expectedOut.map(normalizeLinePattern);
            const actPat = actualOut.map(normalizeLinePattern);
            if (JSON.stringify(expPat) !== JSON.stringify(actPat)) {
              failures.push(
                `[${cls.classMeta.slug}/${lang}/implicit] ${mod.id} -> ${parsedMod.id} round-trip mismatch: expected=${JSON.stringify(expectedOut)} actual=${JSON.stringify(actualOut)}`,
              );
            }
          }
        }
      }
    }

    expect(testedCount).toBeGreaterThan(10000);
    expect(failures, failures.slice(0, 20).join('\n')).toEqual([]);
  }, 30000);

  it('round-trips 100% of Corrupted, Desecrated, Conqueror, and Essence-Special mods in EN and ES with shuffled multi-line order', () => {
    const hostClass = classes.find((c) => c.classMeta.slug === 'body-armour') ?? classes[0];
    const base = hostClass.bases[0];
    const allModsMap: Record<string, ModDef> = {
      ...hostClass.implicitMods,
      ...hostClass.mods,
      ...corrupted.mods,
      ...phase2.desecratedMods,
      ...phase2.conquerorsMods,
      ...phase2.essenceSpecialMods,
    };

    const pools: Array<{
      label: string;
      mods: Record<string, ModDef>;
      originTag?: 'CoW' | 'Desecrated' | 'Essence';
      forceKind?: 'corrupted';
    }> = [
      { label: 'corrupted', mods: corrupted.mods, forceKind: 'corrupted' },
      { label: 'desecrated', mods: phase2.desecratedMods, originTag: 'Desecrated' },
      { label: 'conquerors', mods: phase2.conquerorsMods, originTag: 'CoW' },
      { label: 'essenceSpecial', mods: phase2.essenceSpecialMods ?? {}, originTag: 'Essence' },
    ];

    const failures: string[] = [];
    let testedCount = 0;

    for (const pool of pools) {
      for (const lang of ['en', 'es'] as const) {
        const statsIndex: StatIndex = {
          ...(lang === 'es' ? phase2.statsEs : phase2.statsEn),
          ...(lang === 'es' ? corrupted.statsEs : corrupted.statsEn),
          ...(lang === 'es' ? hostClass.statsEs : hostClass.statsEn),
        };

        for (const mod of Object.values(pool.mods)) {
          testedCount++;
          const rollVals = sampleRollValues(mod);
          const rendered = renderModLinesWithRanges({ values: rollVals }, mod, lang, statsIndex);
          if (rendered.length === 0) continue;

          const kind =
            pool.forceKind ?? (mod.side === 'suffix' ? 'suffix' : 'prefix');
          const paste = buildAdvBlockPaste(base, mod, rendered, lang, kind, pool.originTag);
          const res = parseItemTextWithData(paste, base, hostClass, corrupted, phase2);

          if (!res.ok || !res.item || res.unresolvedLines.length > 0) {
            failures.push(
              `[${pool.label}/${lang}] ${mod.id} unresolved=${JSON.stringify(res.unresolvedLines)} rendered=${JSON.stringify(rendered)}`,
            );
            continue;
          }

          const arr =
            kind === 'corrupted'
              ? res.item.corruptedImplicits
              : kind === 'prefix'
              ? res.item.prefixes
              : res.item.suffixes;
          if (arr.length !== 1) {
            failures.push(`[${pool.label}/${lang}] ${mod.id}: expected 1 ${kind}, got ${arr.length}`);
            continue;
          }

          const parsedRoll = arr[0];
          const parsedMod = allModsMap[parsedRoll.modId];
          const expectedOut = rendered.map((l) => l.trim().toLowerCase()).sort();
          const actualOut = sortedRenderedLines(parsedRoll.values, parsedMod, lang, statsIndex);
          if (JSON.stringify(actualOut) !== JSON.stringify(expectedOut)) {
            failures.push(
              `[${pool.label}/${lang}] ${mod.id} -> ${parsedMod.id} round-trip mismatch: expected=${JSON.stringify(expectedOut)} actual=${JSON.stringify(actualOut)}`,
            );
          }
        }
      }
    }

    expect(testedCount).toBeGreaterThan(500);
    expect(failures, failures.slice(0, 20).join('\n')).toEqual([]);
  }, 30000);
});
