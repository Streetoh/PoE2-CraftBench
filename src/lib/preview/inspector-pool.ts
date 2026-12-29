import type {
  AffixSide,
  BenchTool,
  CurrencyKey,
  EssenceMeta,
  Item,
  LeagueItemMeta,
  LocalizedText,
  ModDef,
  ModRoll,
  OmenKey,
  StatIndex,
} from '../data/types';
import type { CraftContext } from '../engine/currency';
import {
  canApplyBone,
  canApplyConquerorItem,
  computeWellOfSoulsPool,
  getEligibleConquerorTargets,
  type WellOfSoulsPoolResult,
} from '../engine/leagues';
import { computeModPool, type CorruptedPoolResult, type EligiblePoolResult } from '../engine/pool';
import { buildTierLookup, getItemTagSet, modRawSpawnWeight } from '../engine/tiers';
import { renderModLines, renderModRangeText } from '../i18n-data/render';
import { resolveEssencePreviewForItem, type EssencePreviewForItem } from './essence-preview';
import { previewTool, type Preview } from './risk';

export interface HoveredModTargetInfo {
  uid: string;
  side: AffixSide;
  slotLabel: string;
  modText: LocalizedText;
}

export interface BloodvialCandidate {
  mod: ModDef;
  side: 'suffix';
  eligible: boolean;
  probability: number;
  excludedBy?: 'ilvl';
}

export interface BloodvialPoolResult {
  all: BloodvialCandidate[];
  eligible: BloodvialCandidate[];
  eligibleCount: number;
}

export type TierUpgradeRowStatus =
  | 'upgradeable'
  | 'max_tier'
  | 'ilvl_locked'
  | 'fractured'
  | 'non_tiered';

export interface TierUpgradePreviewRow {
  roll: ModRoll;
  side: AffixSide;
  slotLabel: string;
  currentMod: ModDef | null;
  currentTier: number | null;
  totalTiers: number | null;
  currentText: LocalizedText;
  status: TierUpgradeRowStatus;
  nextMod: ModDef | null;
  nextTier: number | null;
  nextRangeText: LocalizedText | null;
  requiredIlvl?: number;
  isHovered: boolean;
}

export type InspectorPoolMode =
  | 'standard'
  | 'forgemark'
  | 'bloodvial'
  | 'desecrate'
  | 'upgrade_tier'
  | 'essence'
  | 'vaal';

export interface InspectorPoolState {
  mode: InspectorPoolMode;
  /** Standard or Forgemark / Essence / Chaos / Vaal eligible pool */
  standardPool: EligiblePoolResult | null;
  /** Well of Souls combined pool (Abyssal + standard filtered by minModLevel & Omens) */
  wellPool: WellOfSoulsPoolResult | null;
  /** Conqueror Bloodvial suffix pool */
  bloodvialPool: BloodvialPoolResult | null;
  /** Sanguar Thread / Resin / Oil per-mod tier upgrade breakdown */
  upgradeRows: TierUpgradePreviewRow[];
  /** Guaranteed Essence preview */
  essencePreview: EssencePreviewForItem | null;
  /** Vaal corrupted enchantments pool */
  corruptedPool: CorruptedPoolResult | null;
  /** Active tool metadata for header banner */
  currencyKey?: CurrencyKey;
  leagueItem?: LeagueItemMeta;
  essence?: EssenceMeta;
  minModLevel?: number;
  willRemoveFirst?: boolean;
  activeOmens?: OmenKey[];
  /** Live hovered mod target on ItemCard (for Forgemark / Bloodvial / Upgrade Tier) */
  hoveredTarget: HoveredModTargetInfo | null;
  /** UID of the mod whose family/group is freed by current preview (hovered target or guaranteed Whittling) */
  ignoredRollUid?: string;
}

function findRollSlotInfo(
  item: Item,
  uid: string,
  allMods: Record<string, ModDef>,
  statsEn?: StatIndex,
  statsEs?: StatIndex,
): HoveredModTargetInfo | null {
  for (let i = 0; i < item.prefixes.length; i++) {
    const r = item.prefixes[i];
    if (r.uid === uid) {
      const def = allMods[r.modId];
      const en = def
        ? statsEn
          ? renderModLines(r, def, 'en', statsEn).join(' / ')
          : renderModRangeText(def, 'en')
        : r.modId;
      const es = def
        ? statsEs
          ? renderModLines(r, def, 'es', statsEs).join(' / ')
          : renderModRangeText(def, 'es')
        : r.modId;
      return { uid, side: 'prefix', slotLabel: `P${i + 1}`, modText: { en, es } };
    }
  }
  for (let i = 0; i < item.suffixes.length; i++) {
    const r = item.suffixes[i];
    if (r.uid === uid) {
      const def = allMods[r.modId];
      const en = def
        ? statsEn
          ? renderModLines(r, def, 'en', statsEn).join(' / ')
          : renderModRangeText(def, 'en')
        : r.modId;
      const es = def
        ? statsEs
          ? renderModLines(r, def, 'es', statsEs).join(' / ')
          : renderModRangeText(def, 'es')
        : r.modId;
      return { uid, side: 'suffix', slotLabel: `S${i + 1}`, modText: { en, es } };
    }
  }
  return null;
}

/**
 * Computes the exact Conqueror (`CoW`) Bloodvial suffix pool for the current base and itemLevel.
 * Matches `applyConquerorItem` (`action === 'bloodvial'`) 1:1 — ignores `Side full` because
 * Bloodvials replace an existing non-fractured suffix.
 */
export function computeBloodvialPool(
  item: Item,
  ctx: CraftContext,
): BloodvialPoolResult {
  const baseTags = getItemTagSet(ctx.base);
  const conqMods = Object.values(ctx.phase2?.conquerorsMods ?? {});

  const all: BloodvialCandidate[] = [];
  for (const mod of conqMods) {
    if (mod.side !== 'suffix') continue;
    const rawW = modRawSpawnWeight(mod, baseTags);
    if (rawW <= 0) continue;
    if (mod.reqLevel > item.ilvl) {
      all.push({ mod, side: 'suffix', eligible: false, probability: 0, excludedBy: 'ilvl' });
    } else {
      all.push({ mod, side: 'suffix', eligible: true, probability: 0 });
    }
  }

  const eligible = all.filter((c) => c.eligible);
  if (eligible.length > 0) {
    const p = 1 / eligible.length;
    for (const c of eligible) c.probability = p;
  }

  all.sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    if (b.mod.reqLevel !== a.mod.reqLevel) return b.mod.reqLevel - a.mod.reqLevel;
    return a.mod.id.localeCompare(b.mod.id);
  });

  return {
    all,
    eligible,
    eligibleCount: eligible.length,
  };
}

/**
 * Computes the exact per-modifier tier upgrade breakdown for `Sanguar Thread` / `Resin` / `Oil`,
 * mirroring `getEligibleConquerorTargets` (`action === 'upgrade_tier'`) 1:1 while also explaining
 * why each remaining modifier is already T1, iLvl-locked, fractured, or non-tiered.
 */
export function computeTierUpgradePreview(
  item: Item,
  leagueItem: LeagueItemMeta,
  ctx: CraftContext,
  opts?: {
    hoveredModUid?: string | null;
    statsEn?: StatIndex;
    statsEs?: StatIndex;
  },
): TierUpgradePreviewRow[] {
  const tierLookup = buildTierLookup(ctx.mods);
  const allMods = { ...(ctx.allMods ?? ctx.mods), ...ctx.mods };
  const eligibleTargets = getEligibleConquerorTargets(item, leagueItem, ctx);
  const targetByUid = new Map(eligibleTargets.map((t) => [t.roll.uid, t]));

  const rows: TierUpgradePreviewRow[] = [];

  const pushSide = (rolls: ModRoll[], side: AffixSide) => {
    rolls.forEach((roll, idx) => {
      const slotLabel = `${side === 'prefix' ? 'P' : 'S'}${idx + 1}`;
      const def = allMods[roll.modId] ?? null;
      const stdDef = ctx.mods[roll.modId] ?? null;
      const ti = stdDef ? tierLookup.get(roll.modId) ?? null : null;

      const textEn = def
        ? opts?.statsEn
          ? renderModLines(roll, def, 'en', opts.statsEn).join(' / ')
          : renderModRangeText(def, 'en')
        : roll.modId;
      const textEs = def
        ? opts?.statsEs
          ? renderModLines(roll, def, 'es', opts.statsEs).join(' / ')
          : renderModRangeText(def, 'es')
        : roll.modId;

      const target = targetByUid.get(roll.uid);
      let status: TierUpgradeRowStatus;
      let nextMod: ModDef | null = null;
      let nextTier: number | null = null;
      let nextRangeText: LocalizedText | null = null;
      let requiredIlvl: number | undefined;

      if (target && target.nextMod) {
        status = 'upgradeable';
        nextMod = target.nextMod;
        nextTier = target.nextTier ?? (ti ? Math.max(1, ti.tier - 1) : 1);
        nextRangeText = {
          en: renderModRangeText(target.nextMod, 'en'),
          es: renderModRangeText(target.nextMod, 'es'),
        };
      } else if (roll.fractured) {
        status = 'fractured';
      } else if (!stdDef || !ti) {
        status = 'non_tiered';
      } else if (ti.tier <= 1) {
        status = 'max_tier';
      } else {
        // Check if a higher tier exists above current item.ilvl
        const higherTier = Object.values(ctx.mods)
          .filter((m) => m.side === stdDef.side && m.family === stdDef.family && m.reqLevel > stdDef.reqLevel)
          .sort((a, b) => a.reqLevel - b.reqLevel)[0];
        if (higherTier && higherTier.reqLevel > item.ilvl) {
          status = 'ilvl_locked';
          requiredIlvl = higherTier.reqLevel;
          nextMod = higherTier;
          nextTier = tierLookup.get(higherTier.id)?.tier ?? Math.max(1, ti.tier - 1);
          nextRangeText = {
            en: renderModRangeText(higherTier, 'en'),
            es: renderModRangeText(higherTier, 'es'),
          };
        } else {
          status = 'max_tier';
        }
      }

      rows.push({
        roll,
        side,
        slotLabel,
        currentMod: def,
        currentTier: ti?.tier ?? null,
        totalTiers: ti?.totalTiers ?? null,
        currentText: { en: textEn, es: textEs },
        status,
        nextMod,
        nextTier,
        nextRangeText,
        requiredIlvl,
        isHovered: Boolean(opts?.hoveredModUid && opts.hoveredModUid === roll.uid),
      });
    });
  };

  pushSide(item.prefixes, 'prefix');
  pushSide(item.suffixes, 'suffix');
  return rows;
}

/**
 * Single source of truth for `ModPoolInspector`:
 * Resolves the exact modifier pool corresponding to the currently active crafting tool
 * (`Forgemark`, `Bloodvial`, `Well of Souls`, `Sanguar Thread`, `Essences`, `Chaos`/`Whittling`, `Vaal`)
 * using the exact same eligibility rules and pools executed by the crafting engine.
 */
export function resolveInspectorPool(
  item: Item | null,
  tool: BenchTool | null,
  ctx: CraftContext | null,
  opts?: {
    hoveredModUid?: string | null;
    preview?: Preview | null;
    statsEn?: StatIndex;
    statsEs?: StatIndex;
  },
): InspectorPoolState {
  const empty: InspectorPoolState = {
    mode: 'standard',
    standardPool: null,
    wellPool: null,
    bloodvialPool: null,
    upgradeRows: [],
    essencePreview: null,
    corruptedPool: null,
    hoveredTarget: null,
  };

  if (!item || !ctx) return empty;

  const allMods = {
    ...(ctx.allMods ?? ctx.mods),
    ...ctx.mods,
    ...(ctx.phase2?.desecratedMods ?? {}),
    ...(ctx.phase2?.conquerorsMods ?? {}),
    ...(ctx.phase2?.essenceSpecialMods ?? {}),
  };

  const preview = opts?.preview ?? (tool ? previewTool(item, tool, ctx) : null);
  const hoveredUid = opts?.hoveredModUid ?? null;

  // 1. League tools (Forgemark Hides/Iron/Gold, Bloodvials, Well of Souls Bones, Sanguar Thread/Resin/Oil)
  if (tool && tool.kind === 'league' && ctx.phase2) {
    const li = ctx.phase2.leagueItems.find((x) => x.key === tool.key);
    if (li) {
      if (li.action === 'forgemark') {
        const check = canApplyConquerorItem(item, li, ctx);
        if (check.ok) {
          const eligibleUids = new Set(check.targets.map((t) => t.roll.uid));
          const activeHoveredUid = hoveredUid && eligibleUids.has(hoveredUid) ? hoveredUid : null;
          const hoveredTarget = activeHoveredUid
            ? findRollSlotInfo(item, activeHoveredUid, allMods, opts?.statsEn, opts?.statsEs)
            : null;

          let pool: EligiblePoolResult;
          if (activeHoveredUid) {
            // 1:1 mirror of applyConquerorItem splicing out target and calling computeModPool
            pool = computeModPool(item, ctx.base, ctx.mods, {
              minModLevel: li.minModLevel,
              weightMode: ctx.weightMode,
              ignoreRollUid: activeHoveredUid,
              capMode: 'rare',
            });
          } else {
            const removableSides = {
              prefix: check.targets.some((t) => t.side === 'prefix'),
              suffix: check.targets.some((t) => t.side === 'suffix'),
            };
            pool = computeModPool(item, ctx.base, ctx.mods, {
              minModLevel: li.minModLevel,
              weightMode: ctx.weightMode,
              allowFullSideIfRemovable: true,
              removableSides,
              capMode: 'rare',
            });
          }

          return {
            ...empty,
            mode: 'forgemark',
            standardPool: pool,
            leagueItem: li,
            minModLevel: li.minModLevel > 0 ? li.minModLevel : undefined,
            hoveredTarget,
            ignoredRollUid: activeHoveredUid ?? undefined,
          };
        }
      }

      if (li.action === 'bloodvial') {
        const check = canApplyConquerorItem(item, li, ctx);
        if (check.ok) {
          const eligibleUids = new Set(check.targets.map((t) => t.roll.uid));
          const activeHoveredUid = hoveredUid && eligibleUids.has(hoveredUid) ? hoveredUid : null;
          const hoveredTarget = activeHoveredUid
            ? findRollSlotInfo(item, activeHoveredUid, allMods, opts?.statsEn, opts?.statsEs)
            : null;

          return {
            ...empty,
            mode: 'bloodvial',
            bloodvialPool: computeBloodvialPool(item, ctx),
            leagueItem: li,
            hoveredTarget,
            ignoredRollUid: activeHoveredUid ?? undefined,
          };
        }
      }

      if (li.action === 'desecrate') {
        const check = canApplyBone(item, li, ctx);
        if (check.ok) {
          const wellPool = computeWellOfSoulsPool(item, li, ctx, check.activeOmens, {
            willRemoveFirst: check.willRemoveFirst,
          });
          return {
            ...empty,
            mode: 'desecrate',
            wellPool,
            leagueItem: li,
            minModLevel: li.minModLevel > 0 ? li.minModLevel : undefined,
            willRemoveFirst: check.willRemoveFirst,
            activeOmens: check.activeOmens,
          };
        }
      }

      if (li.action === 'upgrade_tier') {
        const check = canApplyConquerorItem(item, li, ctx);
        if (check.ok || li.action === 'upgrade_tier') {
          const upgradeRows = computeTierUpgradePreview(item, li, ctx, {
            hoveredModUid: hoveredUid,
            statsEn: opts?.statsEn,
            statsEs: opts?.statsEs,
          });
          const hoveredTarget = hoveredUid
            ? findRollSlotInfo(item, hoveredUid, allMods, opts?.statsEn, opts?.statsEs)
            : null;
          // Show upgrade_tier view whenever the item class matches the tool
          const classMatches =
            check.ok || check.reason === 'reason.noUpgradeableMod';
          if (classMatches) {
            return {
              ...empty,
              mode: 'upgrade_tier',
              upgradeRows,
              leagueItem: li,
              hoveredTarget,
            };
          }
        }
      }
    }
  }

  // 2. Essences (Lesser / Regular / Greater / Perfect / Corrupted)
  if (tool && tool.kind === 'essence' && ctx.phase2) {
    const ess = ctx.phase2.essences.find((x) => x.key === tool.key);
    if (ess) {
      const essPrev = resolveEssencePreviewForItem(ess, item, ctx.base, ctx.mods, ctx.phase2, {
        allMods,
        statsEn: opts?.statsEn,
        statsEs: opts?.statsEs,
      });
      if (essPrev.applicable) {
        // For Magic -> Rare upgrade, also show standard pool (Rare caps) alongside the guaranteed Essence mod
        // For Rare -> -1/+1 (Perfect/Corrupted), only the guaranteed Essence mod is added (no random extra roll)
        const secondaryPool =
          ess.mode === 'upgrade_magic'
            ? computeModPool(item, ctx.base, ctx.mods, {
                weightMode: ctx.weightMode,
                capMode: 'rare',
              })
            : null;
        return {
          ...empty,
          mode: 'essence',
          standardPool: secondaryPool,
          essencePreview: essPrev,
          essence: ess,
        };
      }
    }
  }

  // 3. Vaal Orb (Corrupted Enchantments + Reroll Standard Pool)
  if (preview?.legal && preview.currencyKey === 'vaal' && preview.corruptedPool) {
    return {
      ...empty,
      mode: 'vaal',
      standardPool: preview.pool ?? null,
      corruptedPool: preview.corruptedPool,
      currencyKey: 'vaal',
    };
  }

  // 4. Standard Orbs (including Chaos / Omen of Whittling + Chaos on full 6-mod items)
  if (preview?.legal && preview.pool) {
    const guaranteedRemovedUid =
      preview.currencyKey?.startsWith('chaos')
        ? Object.entries(preview.lines).find(
            ([, lp]) => lp.kind === 'remove' && lp.guaranteed,
          )?.[0]
        : undefined;
    return {
      ...empty,
      mode: 'standard',
      standardPool: preview.pool,
      currencyKey: preview.currencyKey,
      minModLevel: preview.minModLevel,
      ignoredRollUid: guaranteedRemovedUid,
    };
  }

  // Fallback: default standard craftable pool for current item
  return {
    ...empty,
    mode: 'standard',
    standardPool: computeModPool(item, ctx.base, ctx.mods, {
      weightMode: ctx.weightMode,
      capMode: item.rarity === 'magic' ? 'magic' : 'rare',
    }),
  };
}
