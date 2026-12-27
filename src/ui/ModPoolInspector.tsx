import type { ComponentType } from 'react';
import { useMemo, useState } from 'react';
import { useT } from '../i18n/useT';
import type { AffixSide, BaseItem, ClassData, CorruptedData, Item, ModDef, Manifest } from '../lib/data/types';
import { computeModPool, type ModCandidate } from '../lib/engine/pool';
import { buildFamiliesForBase } from '../lib/engine/tiers';
import { renderModRangeText } from '../lib/i18n-data/render';
import type { Preview } from '../lib/preview/risk';
import { useBench } from '../store/useBench';
import type { HeadingProps, PanelFrameProps } from '../themes/contract';
import { MonteCarloSimulator } from './MonteCarloSimulator';
import styles from './ui.module.css';

interface ModPoolInspectorProps {
  manifest: Manifest | null;
  item: Item | null;
  base: BaseItem | null;
  classData: ClassData | null;
  corruptedData: CorruptedData | null;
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
  item,
  base,
  classData,
  corruptedData,
  preview,
  PanelFrame,
  Heading,
}: ModPoolInspectorProps) {
  const { t, dataLang } = useT();
  const weightMode = useBench((s) => s.settings.weightMode);
  const setWeightMode = useBench((s) => s.setWeightMode);
  const [query, setQuery] = useState('');
  const [activeTag, setActiveTag] = useState<string>('all');
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [oddsInfoOpen, setOddsInfoOpen] = useState(false);

  const activePool = useMemo(() => {
    if (!item || !base || !classData) return null;
    if (preview?.legal && preview.pool) return preview.pool;
    return computeModPool(item, base, classData.mods, {
      weightMode,
      capMode: item.rarity === 'magic' ? 'magic' : 'rare',
    });
  }, [item, base, classData, preview, weightMode]);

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
    for (const f of families) for (const tg of f.tags) set.add(tg);
    return FEATURED_TAGS.filter((tg) => set.has(tg));
  }, [families]);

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
    item.prefixes.forEach((roll, idx) => {
      const def = classData.mods[roll.modId];
      if (!def) return;
      const label = renderModRangeText(def, dataLang);
      for (const g of def.groups) map.set(g, { slot: `P${idx + 1}`, label });
    });
    item.suffixes.forEach((roll, idx) => {
      const def = classData.mods[roll.modId];
      if (!def) return;
      const label = renderModRangeText(def, dataLang);
      for (const g of def.groups) map.set(g, { slot: `S${idx + 1}`, label });
    });
    return map;
  }, [item, classData, dataLang]);

  const filterFamily = (side: AffixSide) => {
    const q = query.trim().toLowerCase();
    return families
      .filter((f) => f.side === side)
      .filter((f) => (activeTag === 'all' ? true : f.tags.includes(activeTag)))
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
        return {
          family: f,
          tierStates,
          familyProb,
          eligibleCount,
          groupBlockedBy,
          blockingInfo,
          sideFull,
          homogBlocked,
          sampleMod: f.tiers[0].mod as ModDef,
        };
      })
      .sort((a, b) => b.familyProb - a.familyProb || a.family.family.localeCompare(b.family.family));
  };

  const prefixes = useMemo(() => filterFamily('prefix'), [families, query, activeTag, candidateById, blockingByGroup, dataLang]);
  const suffixes = useMemo(() => filterFamily('suffix'), [families, query, activeTag, candidateById, blockingByGroup, dataLang]);

  const isVaalPreview = Boolean(preview?.legal && preview.currencyKey === 'vaal' && preview.corruptedPool);
  const filteredCorrupted = useMemo(() => {
    if (!isVaalPreview || !preview?.corruptedPool) return [];
    const q = query.trim().toLowerCase();
    return preview.corruptedPool.all.filter((c) => {
      if (!q) return true;
      return (
        renderModRangeText(c.mod, dataLang).toLowerCase().includes(q) ||
        c.mod.family.toLowerCase().includes(q) ||
        (c.mod.modTags ?? []).some((tg) => tg.toLowerCase().includes(q))
      );
    });
  }, [isVaalPreview, preview, query, dataLang]);

  const orbName =
    preview && manifest
      ? manifest.currencies.find((c) => c.key === preview.currencyKey)?.name[dataLang]
      : undefined;

  const renderSection = (title: string, rows: ReturnType<typeof filterFamily>) => {
    const eligFam = rows.filter((r) => r.eligibleCount > 0).length;
    return (
      <div className={styles.poolSection}>
        <div className={styles.poolSectionHeader}>
          <span>{title}</span>
          <span className={styles.poolCount}>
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
                  preview?.legal && preview.pool && row.eligibleCount > 0 ? styles.familyCardHighlight : ''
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
                        <span className={styles.blockedTag} title={row.blockingInfo?.label ?? t('pool.blockedBy')}>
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
                            {belowMin && preview?.minModLevel && (
                              <span className={styles.tierHint}>
                                {t('pool.minModFiltered', { min: preview.minModLevel })}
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

          {/* Active preview context badges */}
          {orbName && preview?.legal && (preview.pool || isVaalPreview) && (
            <div className={`${styles.poolPreviewBanner} ${isVaalPreview ? styles.poolPreviewBannerVaal : ''}`}>
              <strong>{t('pool.filteredFor', { orb: orbName })}</strong>
              {preview.chaosFullAffixNote && <div>{t('pool.chaosNote')}</div>}
              {isVaalPreview && (
                <div>
                  {preview.vaalFullAffixNote ? t('pool.vaalFullNote') : t('pool.vaalRerollNote')}
                </div>
              )}
            </div>
          )}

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
                className={`${styles.filterChipSmall} ${activeTag === 'all' ? styles.filterChipActive : ''}`}
                onClick={() => setActiveTag('all')}
              >
                {t('pool.allTags')}
              </button>
              {availableTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  data-pool-tag-chip={tag}
                  className={`${styles.filterChipSmall} ${activeTag === tag ? styles.filterChipActive : ''}`}
                  onClick={() => setActiveTag(tag)}
                >
                  {tag.replace(/_/g, ' ')}
                </button>
              ))}
            </div>

            <div className={styles.poolScroll}>
            {!item ? (
              <div className={styles.emptyState}>{t('altar.empty.title')}</div>
            ) : (
              <>
                {isVaalPreview && preview?.corruptedPool && (
                  <div className={styles.vaalCorruptedSection} data-vaal-corrupted-pool="true">
                    <div className={styles.vaalCorruptedHeader}>
                      <span>{t('pool.vaalCorruptedTitle')}</span>
                      <span className={styles.vaalCorruptedBadge}>
                        {t('pool.vaalCorruptedCount', {
                          count: preview.corruptedPool.candidates.length,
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
                {renderSection(t('pool.prefixes'), prefixes)}
                {renderSection(t('pool.suffixes'), suffixes)}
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
