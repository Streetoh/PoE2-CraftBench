import type { ComponentType } from 'react';
import { useMemo, useState } from 'react';
import { useT } from '../i18n/useT';
import type {
  AffixSide,
  BaseItem,
  BenchTool,
  ClassData,
  CorruptedData,
  Item,
  Manifest,
  ModDef,
  Phase2Data,
} from '../lib/data/types';
import type { CraftContext } from '../lib/engine/currency';
import type { WellPoolEntry } from '../lib/engine/leagues';
import type { ModCandidate } from '../lib/engine/pool';
import { buildFamiliesForBase } from '../lib/engine/tiers';
import { renderModRangeText } from '../lib/i18n-data/render';
import { resolveInspectorPool } from '../lib/preview/inspector-pool';
import type { Preview } from '../lib/preview/risk';
import { useBench } from '../store/useBench';
import { useUI } from '../store/useUI';
import type { HeadingProps, PanelFrameProps } from '../themes/contract';
import { MonteCarloSimulator } from './MonteCarloSimulator';
import styles from './ui.module.css';

interface ModPoolInspectorProps {
  manifest: Manifest | null;
  phase2?: Phase2Data | null;
  item: Item | null;
  base: BaseItem | null;
  classData: ClassData | null;
  corruptedData: CorruptedData | null;
  ctx?: CraftContext | null;
  activeTool?: BenchTool | null;
  preview: Preview | null;
  PanelFrame: ComponentType<PanelFrameProps>;
  Heading: ComponentType<HeadingProps>;
}

const FEATURED_TAGS = [
  'life',
  'mana',
  'defences',
  'armour',
  'evasion',
  'energy_shield',
  'speed',
  'attack',
  'caster',
  'physical',
  'fire',
  'cold',
  'lightning',
  'chaos',
  'critical',
  'resistance',
  'attribute',
];

function fmtProb(p: number): string {
  if (p <= 0) return '0%';
  const pct = p * 100;
  if (pct < 0.01) return '<0.01%';
  if (pct < 1) return `${pct.toFixed(2)}%`;
  return `${pct.toFixed(1)}%`;
}

export function ModPoolInspector({
  manifest,
  phase2 = null,
  item,
  base,
  classData,
  corruptedData,
  ctx = null,
  activeTool,
  preview,
  PanelFrame,
  Heading,
}: ModPoolInspectorProps) {
  const { t, dataLang } = useT();
  const weightMode = useBench((s) => s.settings.weightMode);
  const setWeightMode = useBench((s) => s.setWeightMode);
  const activeOmens = useBench((s) => s.activeOmens);
  const hoveredModUid = useUI((s) => s.hoveredModUid);
  const hoveredVaalOutcome = useUI((s) => s.hoveredVaalOutcome);
  const storeActiveTool = useUI((s) => s.draggingTool ?? s.heldTool ?? s.hoveredTool);
  const [query, setQuery] = useState('');
  const [activeTag, setActiveTag] = useState<string>('all');
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [oddsInfoOpen, setOddsInfoOpen] = useState(false);

  const effectiveTool = activeTool !== undefined ? activeTool : storeActiveTool;

  const effectiveCtx: CraftContext | null = useMemo(() => {
    if (ctx) return ctx;
    if (!base || !classData) return null;
    return {
      base,
      mods: classData.mods,
      implicitMods: classData.implicitMods,
      corruptedMods: corruptedData?.mods,
      phase2: phase2 ?? undefined,
      allMods: {
        ...classData.mods,
        ...(phase2?.desecratedMods ?? {}),
        ...(phase2?.conquerorsMods ?? {}),
        ...(phase2?.essenceSpecialMods ?? {}),
      },
      activeOmens,
      weightMode,
    };
  }, [ctx, base, classData, corruptedData, phase2, activeOmens, weightMode]);

  const poolState = useMemo(
    () =>
      resolveInspectorPool(item, effectiveTool, effectiveCtx, {
        hoveredModUid,
        preview,
        statsEn: classData?.statsEn,
        statsEs: classData?.statsEs,
      }),
    [item, effectiveTool, effectiveCtx, hoveredModUid, preview, classData],
  );

  const activePool = poolState.standardPool;
  const effectiveMinModLevel = poolState.minModLevel ?? preview?.minModLevel;

  const families = useMemo(() => {
    if (!base || !classData) return [];
    return buildFamiliesForBase(classData.mods, base);
  }, [base, classData]);

  const candidateById = useMemo(() => {
    const map = new Map<string, ModCandidate>();
    for (const c of activePool?.all ?? []) map.set(c.mod.id, c);
    return map;
  }, [activePool]);

  const availableTags = useMemo(() => {
    const set = new Set<string>();
    if (poolState.mode === 'desecrate' && poolState.wellPool) {
      for (const e of poolState.wellPool.entries) {
        for (const tg of e.mod.modTags ?? []) set.add(tg);
      }
    } else if (poolState.mode === 'bloodvial' && poolState.bloodvialPool) {
      for (const c of poolState.bloodvialPool.all) {
        for (const tg of c.mod.modTags ?? []) set.add(tg);
      }
    } else if (poolState.mode === 'upgrade_tier') {
      for (const r of poolState.upgradeRows) {
        for (const tg of r.currentMod?.modTags ?? []) set.add(tg);
      }
    } else {
      for (const f of families) for (const tg of f.tags) set.add(tg);
    }
    return FEATURED_TAGS.filter((tg) => set.has(tg));
  }, [poolState, families]);

  // Keep user's selected tag across pool switches when valid; cleanly default to 'all' if absent in active pool
  const effectiveActiveTag =
    activeTag === 'all' || availableTags.includes(activeTag) ? activeTag : 'all';

  const toggleFamily = (key: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const blockingByGroup = useMemo(() => {
    const map = new Map<string, { slot: string; label: string }>();
    if (!item || !classData) return map;
    const allMods = effectiveCtx?.allMods ?? classData.mods;
    const ignoredUid = poolState.ignoredRollUid;
    item.prefixes.forEach((roll, idx) => {
      if (ignoredUid && roll.uid === ignoredUid) return;
      const def = allMods[roll.modId];
      if (!def) return;
      const label = renderModRangeText(def, dataLang);
      for (const g of def.groups) map.set(g, { slot: `P${idx + 1}`, label });
    });
    item.suffixes.forEach((roll, idx) => {
      if (ignoredUid && roll.uid === ignoredUid) return;
      const def = allMods[roll.modId];
      if (!def) return;
      const label = renderModRangeText(def, dataLang);
      for (const g of def.groups) map.set(g, { slot: `S${idx + 1}`, label });
    });
    return map;
  }, [item, classData, effectiveCtx, poolState.ignoredRollUid, dataLang]);

  const filterFamily = (side: AffixSide) => {
    const q = query.trim().toLowerCase();
    return families
      .filter((f) => f.side === side)
      .filter((f) => (effectiveActiveTag === 'all' ? true : f.tags.includes(effectiveActiveTag)))
      .filter((f) => {
        if (!q) return true;
        return (
          f.family.toLowerCase().includes(q) ||
          f.tags.some((tg) => tg.toLowerCase().includes(q)) ||
          f.tiers.some((tr) => renderModRangeText(tr.mod, dataLang).toLowerCase().includes(q))
        );
      })
      .map((f) => {
        const tierStates = f.tiers.map((tr) => ({
          ...tr,
          cand: candidateById.get(tr.mod.id),
        }));
        const familyProb = tierStates.reduce((sum, ts) => sum + (ts.cand?.probability ?? 0), 0);
        const eligibleCount = tierStates.filter((ts) => ts.cand?.eligible).length;
        const groupBlockedBy = tierStates.find((ts) => ts.cand?.excludedBy === 'group')?.cand?.blockedByGroup;
        const blockingInfo = groupBlockedBy ? blockingByGroup.get(groupBlockedBy) : undefined;
        const sideFull = eligibleCount === 0 && tierStates.some((ts) => ts.cand?.excludedBy === 'sideFull');
        const homogBlocked = eligibleCount === 0 && tierStates.some((ts) => ts.cand?.excludedBy === 'homogenising');
        const minLvlBlocked =
          eligibleCount === 0 &&
          !groupBlockedBy &&
          !sideFull &&
          !homogBlocked &&
          tierStates.some((ts) => ts.cand?.excludedBy === 'minModLevel');
        return {
          family: f,
          tierStates,
          familyProb,
          eligibleCount,
          groupBlockedBy,
          blockingInfo,
          sideFull,
          homogBlocked,
          minLvlBlocked,
          sampleMod: f.tiers[0].mod as ModDef,
        };
      })
      .sort((a, b) => b.familyProb - a.familyProb || a.family.family.localeCompare(b.family.family));
  };

  const prefixes = useMemo(
    () => filterFamily('prefix'),
    [families, query, effectiveActiveTag, candidateById, blockingByGroup, dataLang],
  );
  const suffixes = useMemo(
    () => filterFamily('suffix'),
    [families, query, effectiveActiveTag, candidateById, blockingByGroup, dataLang],
  );

  // Filtered Vaal Corrupted Enchantments
  const isVaalPreview = poolState.mode === 'vaal' && Boolean(poolState.corruptedPool);
  const filteredCorrupted = useMemo(() => {
    if (!isVaalPreview || !poolState.corruptedPool) return [];
    const q = query.trim().toLowerCase();
    return poolState.corruptedPool.all.filter((c) => {
      if (effectiveActiveTag !== 'all' && !(c.mod.modTags ?? []).includes(effectiveActiveTag)) {
        return false;
      }
      if (!q) return true;
      return (
        renderModRangeText(c.mod, dataLang).toLowerCase().includes(q) ||
        c.mod.family.toLowerCase().includes(q) ||
        (c.mod.modTags ?? []).some((tg) => tg.toLowerCase().includes(q))
      );
    });
  }, [isVaalPreview, poolState.corruptedPool, query, effectiveActiveTag, dataLang]);

  // Filtered Bloodvial Conqueror Suffixes
  const filteredBloodvial = useMemo(() => {
    if (poolState.mode !== 'bloodvial' || !poolState.bloodvialPool) return [];
    const q = query.trim().toLowerCase();
    return poolState.bloodvialPool.all.filter((c) => {
      if (effectiveActiveTag !== 'all' && !(c.mod.modTags ?? []).includes(effectiveActiveTag)) {
        return false;
      }
      if (!q) return true;
      return (
        renderModRangeText(c.mod, dataLang).toLowerCase().includes(q) ||
        c.mod.family.toLowerCase().includes(q) ||
        (c.mod.modTags ?? []).some((tg) => tg.toLowerCase().includes(q))
      );
    });
  }, [poolState, query, effectiveActiveTag, dataLang]);

  // Filtered Well of Souls (Desecrated) entries grouped by side
  const filterWellSide = (side: AffixSide): WellPoolEntry[] => {
    if (poolState.mode !== 'desecrate' || !poolState.wellPool) return [];
    const q = query.trim().toLowerCase();
    return poolState.wellPool.entries.filter((e) => {
      if (e.side !== side) return false;
      if (effectiveActiveTag !== 'all' && !(e.mod.modTags ?? []).includes(effectiveActiveTag)) {
        return false;
      }
      if (!q) return true;
      return (
        renderModRangeText(e.mod, dataLang).toLowerCase().includes(q) ||
        e.mod.family.toLowerCase().includes(q) ||
        e.source.includes(q) ||
        (e.mod.modTags ?? []).some((tg) => tg.toLowerCase().includes(q))
      );
    });
  };
  const wellPrefixes = useMemo(
    () => filterWellSide('prefix'),
    [poolState, query, effectiveActiveTag, dataLang],
  );
  const wellSuffixes = useMemo(
    () => filterWellSide('suffix'),
    [poolState, query, effectiveActiveTag, dataLang],
  );

  // Filtered Tier Upgrade rows (Sanguar Thread / Resin / Oil)
  const filteredUpgradeRows = useMemo(() => {
    if (poolState.mode !== 'upgrade_tier') return [];
    const q = query.trim().toLowerCase();
    return poolState.upgradeRows.filter((r) => {
      if (
        effectiveActiveTag !== 'all' &&
        !(r.currentMod?.modTags ?? []).includes(effectiveActiveTag)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        r.currentText[dataLang].toLowerCase().includes(q) ||
        (r.nextRangeText?.[dataLang].toLowerCase().includes(q) ?? false) ||
        r.slotLabel.toLowerCase().includes(q) ||
        (r.currentMod?.modTags ?? []).some((tg) => tg.toLowerCase().includes(q))
      );
    });
  }, [poolState, query, effectiveActiveTag, dataLang]);

  const orbName =
    poolState.currencyKey && manifest
      ? manifest.currencies.find((c) => c.key === poolState.currencyKey)?.name[dataLang]
      : undefined;

  const isHighlightedStandardPool =
    poolState.mode === 'forgemark' ||
    (poolState.mode === 'standard' && Boolean(preview?.legal && preview.pool));

  const renderSection = (title: string, rows: ReturnType<typeof filterFamily>) => {
    const eligFam = rows.filter((r) => r.eligibleCount > 0).length;
    return (
      <div className={styles.poolSection}>
        <div className={styles.poolSectionHeader}>
          <span>{title}</span>
          <span className={styles.poolCount} data-pool-eligible-count={eligFam}>
            {t('pool.eligibleCount', { eligible: eligFam, total: rows.length })}
          </span>
        </div>
        {rows.length === 0 ? (
          <div className={styles.poolEmpty}>{t('pool.empty')}</div>
        ) : (
          rows.map((row) => {
            const isOpen = expanded.has(row.family.key);
            const muted = row.eligibleCount === 0;
            return (
              <div
                key={row.family.key}
                className={`${styles.familyCard} ${muted ? styles.familyCardMuted : ''} ${
                  isHighlightedStandardPool && row.eligibleCount > 0 ? styles.familyCardHighlight : ''
                }`}
              >
                <button
                  type="button"
                  className={styles.familyHeader}
                  onClick={() => toggleFamily(row.family.key)}
                  aria-expanded={isOpen}
                >
                  <span className={styles.expandGlyph}>{isOpen ? '▾' : '▸'}</span>
                  <div className={styles.familyTitleCol}>
                    <div className={styles.familyTitleText}>
                      {renderModRangeText(row.sampleMod, dataLang)}
                    </div>
                    <div className={styles.familyMetaRow}>
                      <span className={styles.familyTagMini}>{row.family.tiers.length}T</span>
                      {row.groupBlockedBy && (
                        <span
                          className={styles.blockedTag}
                          title={row.blockingInfo?.label ?? t('pool.blockedBy')}
                        >
                          {row.blockingInfo
                            ? t('pool.blockedBySlot', { slot: row.blockingInfo.slot })
                            : t('pool.blockedBy')}
                        </span>
                      )}
                      {row.sideFull && (
                        <span className={styles.blockedTag}>{t('pool.sideFull')}</span>
                      )}
                      {row.homogBlocked && (
                        <span className={styles.blockedTag}>{t('pool.homogenisingBlocked')}</span>
                      )}
                      {row.minLvlBlocked && effectiveMinModLevel && (
                        <span className={styles.blockedTag}>
                          {t('pool.minModFiltered', { min: effectiveMinModLevel })}
                        </span>
                      )}
                    </div>
                  </div>
                  <span className={styles.familyProb}>
                    {row.familyProb > 0 ? fmtProb(row.familyProb) : '—'}
                  </span>
                </button>

                {isOpen && (
                  <div className={styles.tierTable}>
                    <div className={styles.tierHead}>
                      <span>{t('pool.tierCol')}</span>
                      <span>{t('pool.ilvlCol')}</span>
                      <span>{t('pool.rangeCol')}</span>
                      <span style={{ textAlign: 'right' }}>{t('pool.chanceCol')}</span>
                    </div>
                    {row.tierStates.map((ts) => {
                      const lockedIlvl = ts.cand?.excludedBy === 'ilvl';
                      const belowMin = ts.cand?.excludedBy === 'minModLevel';
                      const isElig = Boolean(ts.cand?.eligible);
                      return (
                        <div
                          key={ts.mod.id}
                          className={`${styles.tierRow} ${!isElig ? styles.tierRowLocked : ''}`}
                        >
                          <span className={styles.tierBadgeCell}>
                            {t('card.mod.tier', { tier: ts.tier })}
                          </span>
                          <span className={styles.tierIlvlCell}>
                            {lockedIlvl ? `🔒 ${ts.mod.reqLevel}` : ts.mod.reqLevel}
                          </span>
                          <span className={styles.tierRangeCell}>
                            {renderModRangeText(ts.mod, dataLang)}
                            {belowMin && effectiveMinModLevel && (
                              <span className={styles.tierHint}>
                                {t('pool.minModFiltered', { min: effectiveMinModLevel })}
                              </span>
                            )}
                          </span>
                          <span className={styles.tierProbCell}>
                            {isElig ? fmtProb(ts.cand?.probability ?? 0) : '—'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    );
  };

  const renderWellSection = (title: string, entries: WellPoolEntry[]) => {
    const eligCount = entries.filter((e) => e.eligible).length;
    return (
      <div className={styles.poolSection} data-desecrate-pool="true">
        <div className={styles.poolSectionHeader}>
          <span>{title}</span>
          <span className={styles.poolCount} data-pool-eligible-count={eligCount}>
            {t('pool.eligibleCount', { eligible: eligCount, total: entries.length })}
          </span>
        </div>
        {entries.length === 0 ? (
          <div className={styles.poolEmpty}>{t('pool.empty')}</div>
        ) : (
          <div className={styles.specialPoolList}>
            {entries.slice(0, 120).map((e) => (
              <div
                key={`${e.source}-${e.mod.id}`}
                data-well-entry-id={e.mod.id}
                data-well-eligible={e.eligible ? 'true' : 'false'}
                className={`${styles.specialPoolRow} ${
                  e.source === 'abyssal' ? styles.specialPoolRowAbyssal : ''
                } ${!e.eligible ? styles.tierRowLocked : ''}`}
              >
                <div className={styles.specialPoolRowTop}>
                  <span
                    className={
                      e.source === 'abyssal' ? styles.abyssalOriginPill : styles.familyTagMini
                    }
                  >
                    {e.source === 'abyssal'
                      ? t('pool.active.abyssalTag')
                      : e.tier
                      ? t('card.mod.tier', { tier: e.tier })
                      : 'STD'}
                  </span>
                  <span className={styles.specialPoolText}>
                    {renderModRangeText(e.mod, dataLang)}
                  </span>
                  <span className={styles.specialPoolProb}>
                    {e.eligible ? fmtProb(e.probability) : '—'}
                  </span>
                </div>
                <div className={styles.specialPoolMeta}>
                  <span>
                    {e.blockReason === 'ilvl'
                      ? `🔒 ${t('card.mod.ilvl', { ilvl: e.mod.reqLevel })}`
                      : t('card.mod.ilvl', { ilvl: e.mod.reqLevel })}
                  </span>
                  {e.blockReason === 'minModLevel' && effectiveMinModLevel && (
                    <span className={styles.blockedTag}>
                      {t('pool.minModFiltered', { min: effectiveMinModLevel })}
                    </span>
                  )}
                  {e.blockReason === 'group' && (
                    <span className={styles.blockedTag}>{t('pool.blockedBy')}</span>
                  )}
                  {e.blockReason === 'sideFull' && (
                    <span className={styles.blockedTag}>{t('pool.sideFull')}</span>
                  )}
                  {(e.blockReason === 'omenSide' || e.blockReason === 'omenLich') && (
                    <span className={styles.blockedTag}>{t('pool.active.omenFiltered')}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderActivePoolBanner = () => {
    if (poolState.mode === 'forgemark' && poolState.leagueItem) {
      const name = poolState.leagueItem.name[dataLang];
      const title = poolState.minModLevel
        ? t('pool.active.forgemarkMin', { tool: name, min: poolState.minModLevel })
        : t('pool.active.forgemark', { tool: name });
      return (
        <div
          className={`${styles.poolPreviewBanner} ${styles.poolPreviewBannerSpecial}`}
          data-active-pool-banner="true"
          data-active-pool-mode="forgemark"
        >
          <strong>{title}</strong>
          {poolState.hoveredTarget ? (
            <div
              className={styles.poolBannerHovered}
              data-hovered-mod-slot={poolState.hoveredTarget.slotLabel}
            >
              {t('pool.active.replacingMod', {
                slot: poolState.hoveredTarget.slotLabel,
                mod: poolState.hoveredTarget.modText[dataLang],
              })}
            </div>
          ) : (
            <div>{t('pool.active.hoverHint')}</div>
          )}
        </div>
      );
    }

    if (poolState.mode === 'bloodvial' && poolState.leagueItem) {
      return (
        <div
          className={`${styles.poolPreviewBanner} ${styles.poolPreviewBannerCow}`}
          data-active-pool-banner="true"
          data-active-pool-mode="bloodvial"
        >
          <strong>{t('pool.active.bloodvial', { tool: poolState.leagueItem.name[dataLang] })}</strong>
          {poolState.hoveredTarget ? (
            <div
              className={styles.poolBannerHovered}
              data-hovered-mod-slot={poolState.hoveredTarget.slotLabel}
            >
              {t('pool.active.replacingMod', {
                slot: poolState.hoveredTarget.slotLabel,
                mod: poolState.hoveredTarget.modText[dataLang],
              })}
            </div>
          ) : (
            <div>{t('pool.active.bloodvialHint')}</div>
          )}
        </div>
      );
    }

    if (poolState.mode === 'desecrate' && poolState.leagueItem) {
      const name = poolState.leagueItem.name[dataLang];
      const title = poolState.minModLevel
        ? t('pool.active.desecrateMin', { tool: name, min: poolState.minModLevel })
        : t('pool.active.desecrate', { tool: name });
      return (
        <div
          className={`${styles.poolPreviewBanner} ${styles.poolPreviewBannerAbyssal}`}
          data-active-pool-banner="true"
          data-active-pool-mode="desecrate"
        >
          <strong>{title}</strong>
          <div>
            {poolState.willRemoveFirst
              ? t('pool.active.desecrateFullHint')
              : t('pool.active.desecrateHint')}
          </div>
        </div>
      );
    }

    if (poolState.mode === 'upgrade_tier' && poolState.leagueItem) {
      const upgradeableCount = poolState.upgradeRows.filter(
        (r) => r.status === 'upgradeable',
      ).length;
      return (
        <div
          className={`${styles.poolPreviewBanner} ${styles.poolPreviewBannerSpecial}`}
          data-active-pool-banner="true"
          data-active-pool-mode="upgrade_tier"
        >
          <strong>
            {t('pool.active.upgradeTier', { tool: poolState.leagueItem.name[dataLang] })}
          </strong>
          <div>
            {t('pool.active.upgradeTierCount', {
              count: upgradeableCount,
              total: poolState.upgradeRows.length,
            })}
          </div>
        </div>
      );
    }

    if (poolState.mode === 'essence' && poolState.essence) {
      return (
        <div
          className={`${styles.poolPreviewBanner} ${styles.poolPreviewBannerSpecial}`}
          data-active-pool-banner="true"
          data-active-pool-mode="essence"
        >
          <strong>
            {t('pool.active.essence', { tool: poolState.essence.name[dataLang] })}
          </strong>
          <div>
            {poolState.essence.mode === 'reroll_rare'
              ? t('pool.active.essenceRerollHint')
              : t('pool.active.essenceUpgradeHint')}
          </div>
        </div>
      );
    }

    if (orbName && preview?.legal && (preview.pool || isVaalPreview)) {
      return (
        <div
          className={`${styles.poolPreviewBanner} ${isVaalPreview ? styles.poolPreviewBannerVaal : ''}`}
          data-active-pool-banner="true"
          data-active-pool-mode={poolState.mode}
        >
          <strong>{t('pool.filteredFor', { orb: orbName })}</strong>
          {preview.chaosFullAffixNote && <div>{t('pool.chaosNote')}</div>}
          {isVaalPreview && (
            <div>
              {preview.vaalFullAffixNote ? t('pool.vaalFullNote') : t('pool.vaalRerollNote')}
            </div>
          )}
        </div>
      );
    }

    return null;
  };

  return (
    <aside className={styles.rightCol}>
      <PanelFrame region="right">
        <div className={styles.panelPad}>
          <Heading level={2}>{t('pool.title')}</Heading>

          {/* Odds Mode Toggle + Transparency Info Popover */}
          <div className={styles.weightToggleBox} data-odds-model-box="true">
            <div className={styles.weightLabelRow}>
              <span className={styles.microLabel}>{t('pool.weightMode.label')}</span>
              <button
                type="button"
                className={styles.poolInfoBtn}
                title={t('pool.weightMode.tooltip')}
                aria-label={t('pool.weightMode.infoAria')}
                aria-expanded={oddsInfoOpen}
                data-odds-info-btn="true"
                onClick={() => setOddsInfoOpen((v) => !v)}
              >
                i
              </button>
            </div>
            {oddsInfoOpen && (
              <div className={styles.poolInfoPopover} role="note" data-odds-info-popover="true">
                {t('pool.weightMode.tooltip')}
              </div>
            )}
            <div className={styles.weightBtns}>
              <button
                type="button"
                data-weight-mode-btn="estimated"
                className={`${styles.weightBtn} ${weightMode === 'estimated' ? styles.weightBtnActive : ''}`}
                onClick={() => setWeightMode('estimated')}
              >
                {t('pool.weightMode.estimated')}
              </button>
              <button
                type="button"
                data-weight-mode-btn="uniform"
                className={`${styles.weightBtn} ${weightMode === 'uniform' ? styles.weightBtnActive : ''}`}
                onClick={() => setWeightMode('uniform')}
              >
                {t('pool.weightMode.uniform')}
              </button>
            </div>
          </div>

          {/* Active Pool Context Banner */}
          {renderActivePoolBanner()}

          <div className={styles.poolInteractiveZone} data-tutorial-target="pool-inspector">
            {/* Search */}
            <input
              type="text"
              className={styles.poolSearch}
              placeholder={t('pool.search')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />

            {/* Tag Filter Chips */}
            <div className={styles.tagChipRow}>
              <button
                type="button"
                className={`${styles.filterChipSmall} ${effectiveActiveTag === 'all' ? styles.filterChipActive : ''}`}
                onClick={() => setActiveTag('all')}
              >
                {t('pool.allTags')}
              </button>
              {availableTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  data-pool-tag-chip={tag}
                  className={`${styles.filterChipSmall} ${effectiveActiveTag === tag ? styles.filterChipActive : ''}`}
                  onClick={() => setActiveTag(tag)}
                >
                  {tag.replace(/_/g, ' ')}
                </button>
              ))}
            </div>

            <div
              className={styles.poolScroll}
              data-vaal-inspector-focus={
                isVaalPreview && hoveredVaalOutcome ? hoveredVaalOutcome : undefined
              }
            >
              {!item ? (
                <div className={styles.emptyState}>{t('altar.empty.title')}</div>
              ) : poolState.mode === 'bloodvial' && poolState.bloodvialPool ? (
                <div className={styles.poolSection} data-bloodvial-pool="true">
                  <div className={styles.poolSectionHeader}>
                    <span>{t('pool.active.cowSuffixesTitle')}</span>
                    <span
                      className={styles.poolCount}
                      data-pool-eligible-count={filteredBloodvial.filter((c) => c.eligible).length}
                    >
                      {t('pool.eligibleCount', {
                        eligible: filteredBloodvial.filter((c) => c.eligible).length,
                        total: filteredBloodvial.length,
                      })}
                    </span>
                  </div>
                  {filteredBloodvial.length === 0 ? (
                    <div className={styles.poolEmpty}>{t('pool.empty')}</div>
                  ) : (
                    <div className={styles.specialPoolList}>
                      {filteredBloodvial.map((c) => (
                        <div
                          key={c.mod.id}
                          data-bloodvial-mod-id={c.mod.id}
                          className={`${styles.specialPoolRow} ${styles.specialPoolRowCow} ${
                            !c.eligible ? styles.tierRowLocked : ''
                          }`}
                        >
                          <div className={styles.specialPoolRowTop}>
                            <span className={styles.cowOriginPill}>CoW</span>
                            <span className={styles.specialPoolText}>
                              {renderModRangeText(c.mod, dataLang)}
                            </span>
                            <span className={styles.specialPoolProb}>
                              {c.eligible ? fmtProb(c.probability) : '—'}
                            </span>
                          </div>
                          <div className={styles.specialPoolMeta}>
                            <span>
                              {c.excludedBy === 'ilvl'
                                ? `🔒 ${t('card.mod.ilvl', { ilvl: c.mod.reqLevel })}`
                                : t('card.mod.ilvl', { ilvl: c.mod.reqLevel })}
                            </span>
                            {(c.mod.modTags ?? []).slice(0, 3).map((tg) => (
                              <span key={tg} className={styles.familyTagMini}>
                                {tg}
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : poolState.mode === 'desecrate' && poolState.wellPool ? (
                <>
                  {renderWellSection(t('pool.prefixes'), wellPrefixes)}
                  {renderWellSection(t('pool.suffixes'), wellSuffixes)}
                </>
              ) : poolState.mode === 'upgrade_tier' ? (
                <div className={styles.poolSection} data-upgrade-tier-pool="true">
                  <div className={styles.poolSectionHeader}>
                    <span>{t('pool.active.upgradeListTitle')}</span>
                    <span
                      className={styles.poolCount}
                      data-pool-eligible-count={
                        filteredUpgradeRows.filter((r) => r.status === 'upgradeable').length
                      }
                    >
                      {t('pool.eligibleCount', {
                        eligible: filteredUpgradeRows.filter((r) => r.status === 'upgradeable')
                          .length,
                        total: filteredUpgradeRows.length,
                      })}
                    </span>
                  </div>
                  {filteredUpgradeRows.length === 0 ? (
                    <div className={styles.poolEmpty}>{t('pool.empty')}</div>
                  ) : (
                    <div className={styles.specialPoolList}>
                      {filteredUpgradeRows.map((row) => (
                        <div
                          key={row.roll.uid}
                          data-upgrade-row-uid={row.roll.uid}
                          data-upgrade-status={row.status}
                          data-upgrade-hovered={row.isHovered ? 'true' : undefined}
                          className={`${styles.upgradeTierCard} ${
                            row.status === 'upgradeable'
                              ? styles.upgradeTierCardEligible
                              : styles.upgradeTierCardLocked
                          } ${row.isHovered ? styles.upgradeTierCardHovered : ''}`}
                        >
                          <div className={styles.upgradeTierTop}>
                            <span
                              className={`${styles.essenceSidePill} ${
                                row.side === 'prefix'
                                  ? styles.essenceSidePrefix
                                  : styles.essenceSideSuffix
                              }`}
                            >
                              {row.slotLabel}
                            </span>
                            {row.currentTier && (
                              <span className={styles.familyTagMini}>
                                {t('card.mod.tier', { tier: row.currentTier })}
                              </span>
                            )}
                            <span className={styles.upgradeCurrentText}>
                              {row.currentText[dataLang]}
                            </span>
                          </div>
                          {row.status === 'upgradeable' && row.nextRangeText && (
                            <div className={styles.upgradeNextBox}>
                              <span className={styles.upgradeArrowBadge}>
                                → {t('card.mod.tier', { tier: row.nextTier ?? 1 })}
                              </span>
                              <span className={styles.upgradeNextRange}>
                                {row.nextRangeText[dataLang]}
                              </span>
                            </div>
                          )}
                          {row.status === 'max_tier' && (
                            <div className={styles.upgradeStatusNote}>
                              {t('pool.active.upgradeMaxTier')}
                            </div>
                          )}
                          {row.status === 'ilvl_locked' && (
                            <div className={styles.upgradeStatusNote}>
                              🔒{' '}
                              {t('pool.active.upgradeNeedsIlvl', {
                                ilvl: row.requiredIlvl ?? 0,
                                tier: row.nextTier ?? 1,
                              })}
                              {row.nextRangeText ? ` · ${row.nextRangeText[dataLang]}` : ''}
                            </div>
                          )}
                          {row.status === 'fractured' && (
                            <div className={styles.upgradeStatusNote}>
                              {t('pool.active.upgradeFractured')}
                            </div>
                          )}
                          {row.status === 'non_tiered' && (
                            <div className={styles.upgradeStatusNote}>
                              {t('pool.active.upgradeNonTiered')}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : poolState.mode === 'essence' && poolState.essencePreview ? (
                <>
                  <div className={styles.poolSection} data-essence-pool-card="true">
                    <div className={styles.poolSectionHeader}>
                      <span>{t('tray.essences.ghostLabel')}</span>
                      <span className={styles.poolCount}>100%</span>
                    </div>
                    <div className={styles.essencePoolSpotlight}>
                      <div className={styles.trayTipSideRow}>
                        <span
                          className={`${styles.essenceSidePill} ${
                            poolState.essencePreview.side === 'prefix'
                              ? styles.essenceSidePrefix
                              : styles.essenceSideSuffix
                          }`}
                        >
                          {poolState.essencePreview.side === 'prefix'
                            ? t('tray.essences.sidePrefix')
                            : t('tray.essences.sideSuffix')}
                        </span>
                        {poolState.essencePreview.tier && (
                          <span className={styles.familyTagMini}>
                            {t('card.mod.tier', { tier: poolState.essencePreview.tier })}
                          </span>
                        )}
                      </div>
                      <div className={styles.essencePoolModText}>
                        {poolState.essencePreview.modText[dataLang]}
                      </div>
                      {poolState.essencePreview.tags.length > 0 && (
                        <div className={styles.trayTipTagRow}>
                          {poolState.essencePreview.tags.map((tg) => (
                            <span key={tg} className={styles.trayTipTagChip}>
                              {tg}
                            </span>
                          ))}
                        </div>
                      )}
                      {poolState.essencePreview.hasGroupConflict && (
                        <div className={styles.trayTipConflict}>
                          ⚠{' '}
                          {poolState.essencePreview.conflictBehavior === 'blocked_duplicate'
                            ? t('tray.essences.conflictBlocked', {
                                mod: poolState.essencePreview.conflictingModText?.[dataLang] ?? '',
                              })
                            : t('tray.essences.conflictReroll', {
                                mod: poolState.essencePreview.conflictingModText?.[dataLang] ?? '',
                              })}
                        </div>
                      )}
                    </div>
                  </div>
                  {poolState.standardPool && (
                    <>
                      {renderSection(t('pool.prefixes'), prefixes)}
                      {renderSection(t('pool.suffixes'), suffixes)}
                    </>
                  )}
                </>
              ) : (
                <>
                  {isVaalPreview && poolState.corruptedPool && (
                    <div
                      className={`${styles.vaalCorruptedSection} ${
                        hoveredVaalOutcome === 'implicit' ? styles.vaalInspectorSectionFocus : ''
                      }`}
                      data-vaal-corrupted-pool="true"
                      data-vaal-section-focused={hoveredVaalOutcome === 'implicit' ? 'true' : undefined}
                    >
                      <div className={styles.vaalCorruptedHeader}>
                        <span>{t('pool.vaalCorruptedTitle')}</span>
                        <span className={styles.vaalCorruptedBadge}>
                          {t('pool.vaalCorruptedCount', {
                            count: poolState.corruptedPool.candidates.length,
                          })}
                        </span>
                      </div>
                      {filteredCorrupted.length === 0 ? (
                        <div className={styles.poolEmpty}>{t('pool.empty')}</div>
                      ) : (
                        <div className={styles.vaalCorruptedList}>
                          {filteredCorrupted.map((c) => (
                            <div
                              key={c.mod.id}
                              data-vaal-enchant-id={c.mod.id}
                              className={`${styles.vaalCorruptedRow} ${
                                !c.eligible ? styles.tierRowLocked : ''
                              }`}
                            >
                              <div className={styles.vaalCorruptedText}>
                                {renderModRangeText(c.mod, dataLang)}
                              </div>
                              <div className={styles.vaalCorruptedMeta}>
                                <span className={styles.vaalCorruptedIlvl}>
                                  {c.excludedBy === 'ilvl'
                                    ? `🔒 ${t('card.mod.ilvl', { ilvl: c.mod.reqLevel })}`
                                    : t('card.mod.ilvl', { ilvl: c.mod.reqLevel })}
                                </span>
                                <span className={styles.vaalCorruptedProb}>
                                  {c.eligible ? fmtProb(c.probability) : '—'}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  <div
                    className={
                      isVaalPreview && hoveredVaalOutcome === 'reroll'
                        ? styles.vaalInspectorRerollFocus
                        : undefined
                    }
                    data-vaal-reroll-focus={
                      isVaalPreview && hoveredVaalOutcome === 'reroll' ? 'true' : undefined
                    }
                  >
                    {renderSection(t('pool.prefixes'), prefixes)}
                    {renderSection(t('pool.suffixes'), suffixes)}
                  </div>
                </>
              )}
            </div>
          </div>

          <MonteCarloSimulator
            manifest={manifest}
            item={item}
            base={base}
            classData={classData}
            corruptedData={corruptedData}
          />
        </div>
      </PanelFrame>
    </aside>
  );
}
