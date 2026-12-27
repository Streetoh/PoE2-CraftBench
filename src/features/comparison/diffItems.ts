import type {
  AffixSide,
  AugmentMeta,
  BaseItem,
  Item,
  ModDef,
  ModRoll,
} from '../../lib/data/types';
import { computeDisplayStats, type DisplayStats } from '../../lib/engine/stats';
import { buildTierLookup } from '../../lib/engine/tiers';
import type { TranslationKey } from '../../i18n/locales/en';

export type ModDiffStatus = 'added' | 'removed' | 'rerolled' | 'unchanged';

export interface ModDiffEntry {
  uid: string;
  modId: string;
  side: AffixSide;
  status: ModDiffStatus;
  tier?: number;
  beforeRoll?: ModRoll;
  afterRoll?: ModRoll;
  fractured: boolean;
  desecrated: boolean;
  conqueror: boolean;
}

export interface StatDeltaEntry {
  key: string;
  labelKey: TranslationKey;
  before: number;
  after: number;
  delta: number;
  unit?: string;
  pctChange: number | null;
}

export type PowerVerdict = 'gain' | 'loss' | 'neutral';

export interface ItemComparisonDiff {
  beforeStats: DisplayStats;
  afterStats: DisplayStats;
  statDeltas: StatDeltaEntry[];
  prefixes: ModDiffEntry[];
  suffixes: ModDiffEntry[];
  addedCount: number;
  removedCount: number;
  rerolledCount: number;
  verdict: PowerVerdict;
  primaryDeltaLabel: string | null;
}

export type AlignedRowKind = 'unchanged' | 'rerolled' | 'replaced' | 'removed' | 'added';

export interface AlignedCurtainRow {
  key: string;
  side: AffixSide;
  kind: AlignedRowKind;
  before: ModDiffEntry | null;
  after: ModDiffEntry | null;
}

/**
 * Aligns Before and After modifier lists for a single affix side (prefix or suffix)
 * into a unified slot-aligned array so Curtain Slider layers always share the exact
 * same row count and vertical slot positions:
 * - Unchanged / rerolled mods stay on the exact same row in both layers.
 * - Removed and added mods on the same side are paired 1-to-1 as 'replaced' in the
 *   removed mod's slot so sliding reveals the new mod directly over the replaced one.
 * - Unpaired removals leave a ghost empty slot on After; unpaired additions leave a
 *   ghost empty slot on Before.
 */
export function buildAlignedCurtainRows(
  entries: ModDiffEntry[],
  side: AffixSide,
): AlignedCurtainRow[] {
  const addedQueue = entries.filter((e) => e.status === 'added');
  let addedCursor = 0;
  const rows: AlignedCurtainRow[] = [];

  for (const e of entries) {
    if (e.status === 'unchanged' || e.status === 'rerolled') {
      rows.push({
        key: `${side}-same-${e.uid}`,
        side,
        kind: e.status,
        before: e,
        after: e,
      });
    } else if (e.status === 'removed') {
      const pairedAdded = addedCursor < addedQueue.length ? addedQueue[addedCursor++] : null;
      if (pairedAdded) {
        rows.push({
          key: `${side}-rep-${e.uid}-${pairedAdded.uid}`,
          side,
          kind: 'replaced',
          before: e,
          after: pairedAdded,
        });
      } else {
        rows.push({
          key: `${side}-rem-${e.uid}`,
          side,
          kind: 'removed',
          before: e,
          after: null,
        });
      }
    }
  }

  while (addedCursor < addedQueue.length) {
    const added = addedQueue[addedCursor++];
    rows.push({
      key: `${side}-add-${added.uid}`,
      side,
      kind: 'added',
      before: null,
      after: added,
    });
  }

  return rows;
}

function valuesEqual(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function diffSide(
  beforeList: ModRoll[],
  afterList: ModRoll[],
  side: AffixSide,
  tierLookup: Map<string, { tier: number }>,
): ModDiffEntry[] {
  const afterByUid = new Map<string, ModRoll>();
  for (const r of afterList) afterByUid.set(r.uid, r);

  const beforeByUid = new Map<string, ModRoll>();
  for (const r of beforeList) beforeByUid.set(r.uid, r);

  const entries: ModDiffEntry[] = [];
  const consumedAfter = new Set<string>();

  for (const b of beforeList) {
    const matched = afterByUid.get(b.uid);
    if (matched) {
      consumedAfter.add(matched.uid);
      const changed = !valuesEqual(b.values, matched.values);
      entries.push({
        uid: b.uid,
        modId: b.modId,
        side,
        status: changed ? 'rerolled' : 'unchanged',
        tier: tierLookup.get(b.modId)?.tier,
        beforeRoll: b,
        afterRoll: matched,
        fractured: Boolean(matched.fractured),
        desecrated: Boolean(matched.desecrated),
        conqueror: Boolean(matched.conqueror),
      });
    } else {
      entries.push({
        uid: b.uid,
        modId: b.modId,
        side,
        status: 'removed',
        tier: tierLookup.get(b.modId)?.tier,
        beforeRoll: b,
        fractured: Boolean(b.fractured),
        desecrated: Boolean(b.desecrated),
        conqueror: Boolean(b.conqueror),
      });
    }
  }

  for (const a of afterList) {
    if (consumedAfter.has(a.uid)) continue;
    entries.push({
      uid: a.uid,
      modId: a.modId,
      side,
      status: 'added',
      tier: tierLookup.get(a.modId)?.tier,
      afterRoll: a,
      fractured: Boolean(a.fractured),
      desecrated: Boolean(a.desecrated),
      conqueror: Boolean(a.conqueror),
    });
  }

  return entries;
}

function totalResist(s: DisplayStats): number {
  return s.resistances.fire + s.resistances.cold + s.resistances.lightning + s.resistances.chaos;
}

function pushDelta(
  out: StatDeltaEntry[],
  key: string,
  labelKey: TranslationKey,
  before: number | undefined,
  after: number | undefined,
  unit?: string,
) {
  const b = before ?? 0;
  const a = after ?? 0;
  const delta = Number((a - b).toFixed(2));
  if (delta === 0) return;
  const pctChange = b > 0 ? Number((((a - b) / b) * 100).toFixed(1)) : null;
  out.push({ key, labelKey, before: b, after: a, delta, unit, pctChange });
}

/**
 * Pure comparator for Before vs. After crafting states.
 * Computes modifier additions/removals/rerolls, numeric stat & DPS deltas,
 * and an immediate power gain/loss verdict without mutating `src/lib/**`.
 */
export function computeItemDiff(
  before: Item,
  after: Item,
  base: BaseItem,
  classMods: Record<string, ModDef>,
  allMods: Record<string, ModDef>,
  augmentsById?: Map<string, AugmentMeta>,
): ItemComparisonDiff {
  const beforeStats = computeDisplayStats(before, base, allMods, augmentsById);
  const afterStats = computeDisplayStats(after, base, allMods, augmentsById);
  const tierLookup = buildTierLookup(classMods);

  const prefixes = diffSide(before.prefixes, after.prefixes, 'prefix', tierLookup);
  const suffixes = diffSide(before.suffixes, after.suffixes, 'suffix', tierLookup);
  const allModEntries = [...prefixes, ...suffixes];

  const addedCount = allModEntries.filter((e) => e.status === 'added').length;
  const removedCount = allModEntries.filter((e) => e.status === 'removed').length;
  const rerolledCount = allModEntries.filter((e) => e.status === 'rerolled').length;

  const statDeltas: StatDeltaEntry[] = [];
  pushDelta(statDeltas, 'totalDps', 'card.dps', beforeStats.totalDps, afterStats.totalDps);
  pushDelta(statDeltas, 'pdps', 'card.pdps', beforeStats.pdps, afterStats.pdps);
  pushDelta(statDeltas, 'edps', 'card.edps', beforeStats.edps, afterStats.edps);
  pushDelta(statDeltas, 'armour', 'card.armour', beforeStats.armour?.value, afterStats.armour?.value);
  pushDelta(statDeltas, 'evasion', 'card.evasion', beforeStats.evasion?.value, afterStats.evasion?.value);
  pushDelta(statDeltas, 'energyShield', 'card.energyShield', beforeStats.energyShield?.value, afterStats.energyShield?.value);
  pushDelta(statDeltas, 'ward', 'card.ward', beforeStats.ward?.value, afterStats.ward?.value);
  pushDelta(statDeltas, 'block', 'card.block', beforeStats.block?.value, afterStats.block?.value, '%');
  pushDelta(statDeltas, 'crit', 'card.critChance', beforeStats.critChance?.value, afterStats.critChance?.value, '%');
  pushDelta(statDeltas, 'aps', 'card.aps', beforeStats.aps?.value, afterStats.aps?.value);
  pushDelta(statDeltas, 'resists', 'compare.totalResists', totalResist(beforeStats), totalResist(afterStats), '%');

  // Compute net power score: prioritize DPS / Defences / Resists / net mod count & reroll sum
  let score = 0;
  const dpsDelta = statDeltas.find((d) => d.key === 'totalDps');
  if (dpsDelta) score += dpsDelta.delta > 0 ? 3 : -3;

  for (const defKey of ['armour', 'evasion', 'energyShield', 'ward', 'block']) {
    const d = statDeltas.find((x) => x.key === defKey);
    if (d) score += d.delta > 0 ? 2 : -2;
  }

  const resDelta = statDeltas.find((d) => d.key === 'resists');
  if (resDelta) score += resDelta.delta > 0 ? 2 : -2;

  if (score === 0) {
    // Fall back to explicit mod count + rerolled roll magnitude
    const modNet = addedCount - removedCount;
    if (modNet !== 0) {
      score += modNet > 0 ? 1 : -1;
    } else if (rerolledCount > 0) {
      let rollNet = 0;
      for (const m of allModEntries) {
        if (m.status === 'rerolled' && m.beforeRoll && m.afterRoll) {
          for (let i = 0; i < m.afterRoll.values.length; i++) {
            rollNet += (m.afterRoll.values[i] ?? 0) - (m.beforeRoll.values[i] ?? 0);
          }
        }
      }
      if (rollNet > 0) score += 1;
      else if (rollNet < 0) score -= 1;
    }
  }

  const verdict: PowerVerdict = score > 0 ? 'gain' : score < 0 ? 'loss' : 'neutral';

  const primary =
    dpsDelta ??
    statDeltas.find((d) => d.key === 'armour' || d.key === 'evasion' || d.key === 'energyShield') ??
    resDelta ??
    statDeltas[0];

  const primaryDeltaLabel = primary
    ? `${primary.delta > 0 ? '+' : ''}${primary.delta}${primary.unit ?? ''}${
        primary.pctChange !== null ? ` (${primary.pctChange > 0 ? '+' : ''}${primary.pctChange}%)` : ''
      }`
    : null;

  return {
    beforeStats,
    afterStats,
    statDeltas,
    prefixes,
    suffixes,
    addedCount,
    removedCount,
    rerolledCount,
    verdict,
    primaryDeltaLabel,
  };
}
