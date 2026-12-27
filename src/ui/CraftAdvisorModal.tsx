import { useCallback, useEffect, useMemo, useState } from 'react';
import { useT } from '../i18n/useT';
import {
  fetchCommunityPrices,
  formatCommunityPriceAge,
  isSnapshotStale,
  loadCachedCommunityPrices,
  loadSelectedLeague,
  mergeCommunityAndManualPrices,
  resolveActiveLeagueName,
  saveCachedCommunityPrices,
  saveSelectedLeague,
  type CommunityPricesSnapshot,
} from '../lib/community-prices';
import {
  advisorUnitLabel,
  analyzeNextSteps,
  collectRelevantPriceTools,
  DEFAULT_ADVISOR_PRICES,
  formatAdvisorNumber,
  loadAdvisorPrices,
  planCraftFromScratch,
  saveAdvisorPrices,
  type AdvisorPickupAction,
  type AdvisorPriceConfig,
  type AdvisorPriceUnit,
  type AdvisorToolChip,
  type CraftRoute,
  type ItemDiagnosis,
  type StepBailoutCheckpoint,
  type StepCostEstimate,
} from '../lib/craft-advisor';
import { loadAllBaseSummaries, loadClass } from '../lib/data/repository';
import type {
  BaseItem,
  ClassData,
  CorruptedData,
  Item,
  Manifest,
  Phase2Data,
} from '../lib/data/types';
import { exportItemToText, findBaseFromPasteText, parseItemTextWithData } from '../lib/io/item-parser';
import { useBench } from '../store/useBench';
import { useUI } from '../store/useUI';
import { ItemSprite } from './ItemSprite';
import styles from './ui.module.css';

interface CraftAdvisorModalProps {
  manifest: Manifest | null;
  item: Item | null;
  base: BaseItem | null;
  classData: ClassData | null;
  corruptedData: CorruptedData | null;
  phase2: Phase2Data | null;
  onPracticeRoute: (
    route: CraftRoute,
    targetCls: ClassData,
    targetName: string,
    optimalIlvl: number,
    targetItem: Item,
  ) => void;
  onPickupAction: (action: AdvisorPickupAction) => void;
  onLoadFreshBase: (freshItem: Item) => void;
}

interface PastedTargetState {
  item: Item;
  base: BaseItem;
  classData: ClassData;
}

function ToolChipList({ tools, lang }: { tools: AdvisorToolChip[]; lang: 'en' | 'es' }) {
  if (tools.length === 0) return null;
  return (
    <div className={styles.advisorToolRow} data-advisor-tool-row="true">
      {tools.map((tool) => (
        <span key={tool.id} className={styles.advisorToolChip} data-advisor-tool-kind={tool.kind}>
          <span className={styles.advisorToolIconWrap}>
            <ItemSprite
              icon={tool.icon}
              remoteIcon={tool.remoteIcon}
              alt=""
              className={styles.advisorToolIcon}
            />
            {tool.badge && <span className={styles.advisorToolTier}>{tool.badge}</span>}
          </span>
          <span>{tool.name[lang]}</span>
        </span>
      ))}
    </div>
  );
}

function StepBailoutBlock({ bailout }: { bailout: StepBailoutCheckpoint }) {
  const { t } = useT();
  return (
    <div className={styles.advisorBailoutBox} data-advisor-bailout="true">
      <div className={styles.advisorBailoutBadge}>✂ {t('advisor.bailout.badge')}</div>
      <p className={styles.advisorBailoutText}>
        {t(bailout.conditionKey, bailout.conditionParams)}{' '}
        {t(bailout.adviceKey, bailout.adviceParams)}
      </p>
    </div>
  );
}

function StepCostBlock({ estimate, lang }: { estimate: StepCostEstimate; lang: 'en' | 'es' }) {
  const { t } = useT();
  const attemptsStr = formatAdvisorNumber(estimate.avgAttempts);
  const pctStr = formatAdvisorNumber(estimate.hitProbability * 100);
  const costText = estimate.formattedCurrencyCost[lang];
  const unit = advisorUnitLabel(estimate.priceUnit);

  return (
    <div className={styles.advisorCostBox} data-advisor-cost-mode={estimate.mode}>
      <div className={styles.advisorCostTop}>
        <span className={styles.advisorCostLabel}>{t('advisor.cost.label')}</span>
        <span
          className={styles.advisorCostMeta}
          title={t('advisor.cost.attemptsTooltip')}
          data-advisor-attempts-tooltip="true"
        >
          {t('advisor.cost.attempts', { attempts: attemptsStr, pct: pctStr })} ⓘ
        </span>
        {estimate.verdict && (
          <span
            className={`${styles.advisorVerdictBadge} ${
              estimate.verdict === 'volume-craft'
                ? styles.advisorVerdictVolume
                : styles.advisorVerdictContinue
            }`}
            data-advisor-verdict={estimate.verdict}
          >
            {estimate.verdict === 'volume-craft'
              ? t('advisor.cost.verdictVolume')
              : t('advisor.cost.verdictContinue')}
          </span>
        )}
      </div>
      <p className={styles.advisorCostText}>
        {estimate.mode === 'verdict' && estimate.expectedTotalCost !== undefined && estimate.basePrice !== undefined
          ? t('advisor.cost.breakEvenCompare', {
              total: formatAdvisorNumber(estimate.expectedTotalCost),
              base: formatAdvisorNumber(estimate.basePrice),
              unit,
              cost: costText,
            })
          : estimate.mode === 'priced-threshold' && estimate.expectedTotalCost !== undefined
          ? t('advisor.cost.breakEvenPriced', {
              total: formatAdvisorNumber(estimate.expectedTotalCost),
              unit,
              cost: costText,
            })
          : t('advisor.cost.breakEvenCurrency', { cost: costText })}
      </p>
    </div>
  );
}

export function CraftAdvisorModal({
  manifest,
  item,
  base,
  classData,
  corruptedData,
  phase2,
  onPracticeRoute,
  onPickupAction,
  onLoadFreshBase,
}: CraftAdvisorModalProps) {
  const { t, dataLang } = useT();
  const open = useUI((s) => s.craftAdvisorOpen);
  const initialMode = useUI((s) => s.craftAdvisorMode);
  const setCraftAdvisorOpen = useUI((s) => s.setCraftAdvisorOpen);
  const setFeedbackOpen = useUI((s) => s.setFeedbackOpen);
  const mainTutorialPhase = useUI((s) => s.tutorial.phase);
  const dispatchAdvisorTutorial = useUI((s) => s.dispatchAdvisorTutorial);

  const weightMode = useBench((s) => s.settings.weightMode);
  const toggleFavorite = useBench((s) => s.toggleFavorite);

  const [mode, setMode] = useState<'target' | 'next'>(initialMode);
  const [routeId, setRouteId] = useState<'recommended' | 'budget' | 'endgame'>('recommended');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteError, setPasteError] = useState('');
  const [pastedTarget, setPastedTarget] = useState<PastedTargetState | null>(null);
  const [replaceUids, setReplaceUids] = useState<Set<string>>(() => new Set());
  const [pricesOpen, setPricesOpen] = useState(false);
  const [prices, setPrices] = useState<AdvisorPriceConfig>(() => loadAdvisorPrices());
  const [communitySnapshot, setCommunitySnapshot] = useState<CommunityPricesSnapshot | null>(() =>
    loadCachedCommunityPrices(),
  );
  const [selectedLeague, setSelectedLeague] = useState<string | null>(() => loadSelectedLeague());
  const [pricesLoading, setPricesLoading] = useState(false);
  const [pricesError, setPricesError] = useState<string | null>(null);

  const updatePrices = (updater: (prev: AdvisorPriceConfig) => AdvisorPriceConfig) => {
    setPrices((prev) => {
      const next = updater(prev);
      saveAdvisorPrices(next);
      return next;
    });
  };

  const refreshCommunityPrices = useCallback(async () => {
    setPricesLoading(true);
    setPricesError(null);
    const res = await fetchCommunityPrices(import.meta.env.BASE_URL || '/');
    if (res.ok) {
      saveCachedCommunityPrices(res.snapshot);
      setCommunitySnapshot(res.snapshot);
      setSelectedLeague((prev) => {
        const resolved = resolveActiveLeagueName(res.snapshot, prev);
        if (resolved) saveSelectedLeague(resolved);
        return resolved;
      });
    } else {
      setPricesError(res.error);
    }
    setPricesLoading(false);
  }, []);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setRouteId('recommended');
    setPasteError('');
    if (isSnapshotStale(communitySnapshot)) {
      void refreshCommunityPrices();
    }
  }, [open, initialMode, communitySnapshot, refreshCommunityPrices]);

  const activeLeagueName = useMemo(
    () => resolveActiveLeagueName(communitySnapshot, selectedLeague),
    [communitySnapshot, selectedLeague],
  );

  const leagueNames = useMemo(
    () => (communitySnapshot ? Object.keys(communitySnapshot.leagues) : []),
    [communitySnapshot],
  );

  const activeLeagueData = useMemo(
    () => (communitySnapshot && activeLeagueName ? communitySnapshot.leagues[activeLeagueName] ?? null : null),
    [communitySnapshot, activeLeagueName],
  );

  const mergedPrices = useMemo(
    () =>
      mergeCommunityAndManualPrices(
        communitySnapshot,
        activeLeagueName,
        prices.unit,
        prices.currencyPrices,
        prices.basePrice,
      ),
    [communitySnapshot, activeLeagueName, prices],
  );

  const effectivePrices = mergedPrices.config;
  const manualOverrideKeys = mergedPrices.manualOverrideKeys;

  useEffect(() => {
    // Prune stale replaceUids whenever bench item changes
    if (!item) {
      setReplaceUids(new Set());
      return;
    }
    const valid = new Set([...item.prefixes.map((r) => r.uid), ...item.suffixes.map((r) => r.uid)]);
    setReplaceUids((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const uid of prev) {
        if (valid.has(uid)) next.add(uid);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [item]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setCraftAdvisorOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setCraftAdvisorOpen]);

  const activeTarget = useMemo(() => {
    if (pastedTarget) return pastedTarget;
    if (item && base && classData) return { item, base, classData };
    return null;
  }, [pastedTarget, item, base, classData]);

  const targetPlan = useMemo(() => {
    if (!activeTarget) return null;
    return planCraftFromScratch(
      activeTarget.item,
      activeTarget.base,
      {
        manifest,
        classData: activeTarget.classData,
        corruptedData,
        phase2,
        weightMode,
      },
      dataLang,
      effectivePrices,
    );
  }, [activeTarget, manifest, corruptedData, phase2, weightMode, dataLang, effectivePrices]);

  const benchKeepUids = useMemo(() => {
    const set = new Set<string>();
    if (!item) return set;
    for (const r of [...item.prefixes, ...item.suffixes]) {
      if ((r.favorite || r.fractured) && !replaceUids.has(r.uid)) {
        set.add(r.uid);
      }
    }
    return set;
  }, [item, replaceUids]);

  const nextPlan = useMemo(() => {
    if (!item || !base || !classData) return null;
    return analyzeNextSteps(
      item,
      base,
      {
        manifest,
        classData,
        corruptedData,
        phase2,
        weightMode,
      },
      dataLang,
      { keepUids: benchKeepUids, replaceUids, prices: effectivePrices },
    );
  }, [item, base, classData, manifest, corruptedData, phase2, weightMode, dataLang, benchKeepUids, replaceUids, effectivePrices]);

  const relevantPriceTools = useMemo(
    () => collectRelevantPriceTools(targetPlan?.routes ?? [], nextPlan?.steps ?? []),
    [targetPlan, nextPlan],
  );

  const pricedCount = useMemo(() => {
    const relevantIds = new Set(relevantPriceTools.map((t) => t.id));
    let currencyCount = 0;
    for (const id of relevantIds) {
      if ((effectivePrices.currencyPrices[id] ?? 0) > 0) currencyCount++;
    }
    return currencyCount + (effectivePrices.basePrice && effectivePrices.basePrice > 0 ? 1 : 0);
  }, [relevantPriceTools, effectivePrices]);

  const handleOpenGuideFeedback = () => {
    const src = activeTarget ?? (item && base && classData ? { item, base, classData } : null);
    const exportedText = src
      ? exportItemToText(src.item, src.base, src.classData, corruptedData, phase2, dataLang)
      : undefined;
    setCraftAdvisorOpen(false);
    setFeedbackOpen(true, {
      category: 'suggestion',
      itemText: exportedText,
    });
  };

  if (!open) return null;

  const handleAnalyzePaste = async () => {
    setPasteError('');
    const trimmed = pasteText.trim();
    if (!trimmed) {
      setPasteError(t('advisor.paste.errorEmpty'));
      return;
    }
    try {
      const allBases = await loadAllBaseSummaries();
      const { base: matchedBase } = findBaseFromPasteText(
        trimmed,
        allBases.map((x) => x.base),
      );
      if (!matchedBase) {
        setPasteError(t('advisor.paste.errorNoBase'));
        return;
      }
      const cls = await loadClass(matchedBase.classSlug);
      const parsed = parseItemTextWithData(trimmed, matchedBase, cls, corruptedData, phase2);
      if (!parsed.ok || !parsed.item) {
        setPasteError(parsed.error ?? t('advisor.paste.errorParse'));
        return;
      }
      setPastedTarget({ item: parsed.item, base: matchedBase, classData: cls });
      setRouteId('recommended');
      setShowPasteBox(false);
    } catch (err) {
      setPasteError(err instanceof Error ? err.message : t('advisor.paste.errorParse'));
    }
  };

  const selectedRoute: CraftRoute | null =
    targetPlan?.routes.find((r) => r.id === routeId) ?? targetPlan?.routes[0] ?? null;

  const renderDiagnosis = (diag: ItemDiagnosis, targetItem: Item) => {
    const titleText =
      targetItem.rarity === 'rare' && targetItem.name
        ? `${targetItem.name} — ${diag.base.name[dataLang]}`
        : diag.base.name[dataLang];
    const maxP = targetItem.affixLimits.prefix;
    const maxS = targetItem.affixLimits.suffix;

    return (
      <section className={styles.advisorDiagCard} data-advisor-diagnosis="true">
        <div className={styles.advisorDiagTop}>
          <div className={styles.advisorDiagBase}>
            <ItemSprite
              icon={diag.base.icon}
              remoteIcon={diag.base.remoteIcon}
              alt=""
              className={styles.advisorBaseSprite}
            />
            <div>
              <div className={styles.advisorDiagItemTitle}>{titleText}</div>
              <div className={styles.advisorDiagSub}>
                {t('advisor.diag.slotsValue', {
                  p: diag.prefixes.length,
                  maxP,
                  s: diag.suffixes.length,
                  maxS,
                })}{' '}
                ·{' '}
                {t('advisor.diag.qualitySockets', {
                  q: diag.currentQuality,
                  maxQ: diag.maxNormalQuality,
                  s: diag.currentSockets,
                  maxS: diag.maxNormalSockets,
                })}
              </div>
            </div>
          </div>

          <div
            className={`${styles.advisorIlvlBadge} ${
              diag.ilvlOverleveled ? styles.advisorIlvlBadgeOptimal : ''
            }`}
            data-advisor-optimal-ilvl={diag.optimalIlvl}
          >
            <span className={styles.advisorIlvlLabel}>{t('advisor.diag.ilvl')}</span>
            <strong>
              {diag.ilvlOverleveled
                ? t('advisor.diag.ilvlOver', {
                    optimal: diag.optimalIlvl,
                    current: diag.currentIlvl,
                    tiers: diag.eliminatedTiersCount,
                  })
                : t('advisor.diag.ilvlExact', { ilvl: diag.optimalIlvl })}
            </strong>
          </div>
        </div>

        <div className={styles.advisorAnatomyRow}>
          {diag.fracturedMod && (
            <span className={`${styles.advisorAnatomyPill} ${styles.advisorPillFractured}`}>
              {t('advisor.diag.fractured')}: {diag.fracturedMod.text[dataLang]}
            </span>
          )}
          {diag.desecratedMod && (
            <span className={`${styles.advisorAnatomyPill} ${styles.advisorPillDesecrated}`}>
              {t('advisor.diag.desecrated')}: {diag.desecratedMod.text[dataLang]}
            </span>
          )}
          {diag.conquerorMods.length > 0 && (
            <span className={`${styles.advisorAnatomyPill} ${styles.advisorPillCow}`}>
              {t('advisor.diag.cow')}: {diag.conquerorMods[0].text[dataLang]}
            </span>
          )}
          {diag.bestEssenceAnchor && (
            <span className={`${styles.advisorAnatomyPill} ${styles.advisorPillEssence}`}>
              {t('advisor.diag.essence')}: {diag.bestEssenceAnchor.essence.name[dataLang]}
            </span>
          )}
          {diag.requiresVaalFinal && (
            <span className={`${styles.advisorAnatomyPill} ${styles.advisorPillVaal}`}>
              {t('advisor.diag.vaalGoal')}
            </span>
          )}
        </div>
      </section>
    );
  };

  const handleToggleKeep = (uid: string, currentlyKept: boolean, isFractured: boolean) => {
    if (isFractured) return;
    setReplaceUids((prev) => {
      if (!prev.has(uid)) return prev;
      const next = new Set(prev);
      next.delete(uid);
      return next;
    });
    const benchMod = [...(item?.prefixes ?? []), ...(item?.suffixes ?? [])].find((r) => r.uid === uid);
    if (benchMod && Boolean(benchMod.favorite) === currentlyKept) {
      toggleFavorite(uid);
    }
  };

  const handleToggleReplace = (uid: string, isFractured: boolean) => {
    if (isFractured) return;
    setReplaceUids((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) {
        next.delete(uid);
      } else {
        next.add(uid);
        // Unstar favorite if user marks it for replacement
        const benchMod = [...(item?.prefixes ?? []), ...(item?.suffixes ?? [])].find((r) => r.uid === uid);
        if (benchMod?.favorite) toggleFavorite(uid);
      }
      return next;
    });
  };

  return (
    <div
      className={styles.modalBackdrop}
      onClick={() => setCraftAdvisorOpen(false)}
      role="presentation"
      data-craft-advisor-backdrop="true"
    >
      <div
        className={styles.advisorModalBox}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="craft-advisor-title"
        data-craft-advisor-modal="true"
        data-tutorial-target="advisor-modal"
      >
        <div className={styles.feedbackAccentBar} aria-hidden="true" />

        <div className={styles.feedbackHeader}>
          <div className={styles.feedbackHeaderText}>
            <div className={styles.advisorTitleRow}>
              <h2 id="craft-advisor-title" className={styles.feedbackTitle}>
                {t('advisor.title')}
              </h2>
              <span className={styles.advisorBetaBadge} data-advisor-beta-badge="modal">
                {t('advisor.beta.badge')}
              </span>
            </div>
            <p className={styles.feedbackSubtitle}>{t('advisor.subtitle')}</p>
          </div>
          <div className={styles.advisorHeaderActions}>
            <button
              type="button"
              className={styles.helpBtn}
              onClick={() =>
                dispatchAdvisorTutorial({
                  type: 'OPEN_MANUAL',
                  mainTutorialActive: mainTutorialPhase !== 'idle',
                })
              }
              aria-label={t('advisorTutorial.helpBtnTooltip')}
              title={t('advisorTutorial.helpBtnTooltip')}
              data-advisor-help-btn="true"
              data-tutorial-target="advisor-help-btn"
            >
              ?
            </button>
            <button
              type="button"
              className={styles.feedbackCloseBtn}
              onClick={() => setCraftAdvisorOpen(false)}
              aria-label={t('advisor.close')}
              title={`${t('advisor.close')} (Esc)`}
              data-craft-advisor-close="true"
            >
              ×
            </button>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className={styles.modalTabs} role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'target'}
            data-advisor-tab="target"
            className={`${styles.modalTab} ${mode === 'target' ? styles.modalTabActive : ''}`}
            onClick={() => setMode('target')}
          >
            {t('advisor.tab.target')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'next'}
            data-advisor-tab="next"
            data-tutorial-target="advisor-tab-next"
            className={`${styles.modalTab} ${mode === 'next' ? styles.modalTabActive : ''}`}
            onClick={() => setMode('next')}
          >
            {t('advisor.tab.next')}
          </button>
        </div>

        {/* Optional Collapsible League Prices Bar (Div / Ex, persisted in localStorage) */}
        <div className={styles.advisorPricesWrap} data-tutorial-target="advisor-prices-bar">
          <button
            type="button"
            className={styles.advisorPricesToggle}
            aria-expanded={pricesOpen}
            data-advisor-prices-toggle="true"
            onClick={() => setPricesOpen((v) => !v)}
          >
            <span>{pricesOpen ? '▾' : '▸'} {t('advisor.prices.toggle')}</span>
            {pricedCount > 0 && (
              <span className={styles.advisorPricesBadge}>
                {t('advisor.prices.activeCount', { count: pricedCount })} ({advisorUnitLabel(prices.unit)})
              </span>
            )}
          </button>

          {pricesOpen && (
            <div className={styles.advisorPricesPanel} data-advisor-prices-panel="true">
              <div className={styles.advisorPricesCommunityBar}>
                <div className={styles.advisorPricesLeagueGroup}>
                  {leagueNames.length > 0 && (
                    <label className={styles.advisorLeagueField}>
                      <span className={styles.advisorPricesUnitLabel}>{t('advisor.prices.leagueLabel')}:</span>
                      <select
                        className={styles.advisorLeagueSelect}
                        value={activeLeagueName ?? ''}
                        data-advisor-league-select="true"
                        onChange={(e) => {
                          const nextLg = e.target.value;
                          setSelectedLeague(nextLg);
                          saveSelectedLeague(nextLg);
                        }}
                      >
                        {leagueNames.map((lg) => (
                          <option key={lg} value={lg}>
                            {lg}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  <button
                    type="button"
                    className={styles.advisorUpdatePricesBtn}
                    disabled={pricesLoading}
                    data-advisor-update-prices-btn="true"
                    onClick={() => void refreshCommunityPrices()}
                  >
                    {pricesLoading ? `↻ ${t('advisor.prices.updating')}` : `↻ ${t('advisor.prices.updateBtn')}`}
                  </button>
                </div>

                <div className={styles.advisorPricesControls}>
                  <span className={styles.advisorPricesUnitLabel}>{t('advisor.prices.unitLabel')}:</span>
                  <div className={styles.advisorPricesUnitGroup} role="group">
                    {(['div', 'ex'] as AdvisorPriceUnit[]).map((u) => (
                      <button
                        key={u}
                        type="button"
                        data-advisor-price-unit={u}
                        className={`${styles.advisorPricesUnitBtn} ${
                          prices.unit === u ? styles.advisorPricesUnitBtnActive : ''
                        }`}
                        onClick={() => updatePrices((p) => ({ ...p, unit: u }))}
                      >
                        {advisorUnitLabel(u)}
                      </button>
                    ))}
                  </div>
                  {manualOverrideKeys.size > 0 && communitySnapshot && (
                    <button
                      type="button"
                      className={styles.advisorPricesResetCommunityBtn}
                      data-advisor-prices-reset-community="true"
                      onClick={() =>
                        updatePrices((p) => ({
                          ...p,
                          currencyPrices: {},
                        }))
                      }
                    >
                      {t('advisor.prices.resetToCommunity')}
                    </button>
                  )}
                  {(manualOverrideKeys.size > 0 || (prices.basePrice ?? 0) > 0) && (
                    <button
                      type="button"
                      className={styles.advisorPricesClearBtn}
                      data-advisor-prices-clear="true"
                      onClick={() =>
                        updatePrices(() => ({ ...DEFAULT_ADVISOR_PRICES, unit: prices.unit, currencyPrices: {} }))
                      }
                    >
                      {t('advisor.prices.reset')}
                    </button>
                  )}
                </div>
              </div>

              <div className={styles.advisorPricesStatusRow}>
                {communitySnapshot ? (
                  <span className={styles.advisorPricesSourceMeta} data-advisor-prices-source="true">
                    {t('advisor.prices.communityMeta', {
                      age: formatCommunityPriceAge(communitySnapshot.updatedAt, dataLang),
                      source: communitySnapshot.source,
                    })}
                    {activeLeagueData && activeLeagueData.divineToExalt > 0
                      ? ` · 1 Div = ${formatAdvisorNumber(activeLeagueData.divineToExalt)} Ex`
                      : ''}
                  </span>
                ) : (
                  <p className={styles.advisorPricesHint}>{t('advisor.prices.hint')}</p>
                )}
                {pricesError && (
                  <span
                    className={styles.advisorPricesStatusError}
                    role="status"
                    data-advisor-prices-error="true"
                  >
                    ⚠ {t('advisor.prices.errorKeepCache')}
                  </span>
                )}
              </div>

              <div className={styles.advisorPricesGrid}>
                <label className={`${styles.advisorPriceField} ${styles.advisorPriceBaseField}`}>
                  <span className={styles.advisorPriceName}>{t('advisor.prices.baseLabel')}</span>
                  <div className={styles.advisorPriceInputWrap}>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className={styles.advisorPriceInput}
                      value={prices.basePrice ?? ''}
                      placeholder={t('advisor.prices.basePlaceholder')}
                      data-advisor-price-base="true"
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        updatePrices((p) => ({
                          ...p,
                          basePrice: Number.isFinite(val) && val > 0 ? val : undefined,
                        }));
                      }}
                    />
                    <span className={styles.advisorPriceUnitTag}>{advisorUnitLabel(prices.unit)}</span>
                  </div>
                </label>

                {relevantPriceTools.map((tool) => {
                  const isManual = manualOverrideKeys.has(tool.id);
                  const displayVal = effectivePrices.currencyPrices[tool.id];
                  return (
                    <label
                      key={tool.id}
                      className={`${styles.advisorPriceField} ${isManual ? styles.advisorPriceFieldManual : ''}`}
                      data-advisor-price-manual={isManual ? 'true' : 'false'}
                    >
                      <span className={styles.advisorPriceName} title={tool.name[dataLang]}>
                        <ItemSprite
                          icon={tool.icon}
                          remoteIcon={tool.remoteIcon}
                          alt=""
                          className={styles.advisorPriceSprite}
                        />
                        <span className={styles.advisorPriceNameText}>{tool.name[dataLang]}</span>
                        {isManual && (
                          <span
                            className={styles.advisorManualTag}
                            title={t('advisor.prices.manualTooltip')}
                          >
                            {t('advisor.prices.manualTag')}
                          </span>
                        )}
                      </span>
                      <div className={styles.advisorPriceInputWrap}>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          className={styles.advisorPriceInput}
                          value={displayVal ?? ''}
                          placeholder={t('advisor.prices.currencyPlaceholder')}
                          data-advisor-price-tool={tool.id}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            updatePrices((p) => {
                              const nextMap = { ...p.currencyPrices };
                              if (Number.isFinite(val) && val > 0) nextMap[tool.id] = val;
                              else delete nextMap[tool.id];
                              return { ...p, currencyPrices: nextMap };
                            });
                          }}
                        />
                        <span className={styles.advisorPriceUnitTag}>{advisorUnitLabel(prices.unit)}</span>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* ── MODE 1: CRAFT FROM SCRATCH (TARGET ITEM) ── */}
        {mode === 'target' ? (
          <div className={styles.advisorBody}>
            <div className={styles.advisorSourceBar}>
              <span className={styles.advisorSourceTag}>
                {pastedTarget ? t('advisor.source.pasted') : t('advisor.source.current')}
              </span>
              <div className={styles.advisorSourceActions}>
                {pastedTarget && item && (
                  <button
                    type="button"
                    className={styles.advisorSmallBtn}
                    onClick={() => {
                      setPastedTarget(null);
                      setPasteText('');
                      setPasteError('');
                    }}
                  >
                    {t('advisor.source.useCurrent')}
                  </button>
                )}
                <button
                  type="button"
                  className={styles.advisorSmallBtn}
                  data-advisor-toggle-paste="true"
                  onClick={() => setShowPasteBox((v) => !v)}
                >
                  {showPasteBox ? t('advisor.paste.hide') : t('advisor.paste.toggle')}
                </button>
              </div>
            </div>

            {showPasteBox && (
              <div className={styles.advisorPasteBox} data-advisor-paste-box="true">
                <textarea
                  className={styles.feedbackTextarea}
                  rows={5}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder={t('advisor.paste.placeholder')}
                  spellCheck={false}
                  data-advisor-paste-textarea="true"
                />
                {pasteError && (
                  <div className={styles.feedbackErrorBox} role="alert">
                    <span className={styles.feedbackErrorText}>{pasteError}</span>
                  </div>
                )}
                <div className={styles.advisorPasteFooter}>
                  <button
                    type="button"
                    className={styles.feedbackPrimaryBtn}
                    data-advisor-analyze-paste-btn="true"
                    onClick={() => void handleAnalyzePaste()}
                  >
                    {t('advisor.paste.analyzeBtn')}
                  </button>
                </div>
              </div>
            )}

            {targetPlan && activeTarget ? (
              <>
                {renderDiagnosis(targetPlan.diagnosis, activeTarget.item)}

                {/* Route selector */}
                <div
                  className={styles.advisorRouteTabs}
                  role="tablist"
                  data-tutorial-target="advisor-route-tabs"
                >
                  {targetPlan.routes.map((rt) => {
                    const active = selectedRoute?.id === rt.id;
                    return (
                      <button
                        key={rt.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        data-advisor-route-tab={rt.id}
                        className={`${styles.advisorRouteTab} ${active ? styles.advisorRouteTabActive : ''}`}
                        onClick={() => setRouteId(rt.id)}
                      >
                        <span className={styles.advisorRouteBadge}>{t(rt.badgeKey)}</span>
                        <strong>{t(rt.titleKey)}</strong>
                      </button>
                    );
                  })}
                </div>

                {selectedRoute && (
                  <div
                    className={styles.advisorRoutePanel}
                    data-advisor-route-panel={selectedRoute.id}
                    data-tutorial-target="advisor-route-panel"
                  >
                    <div className={styles.advisorRouteHead}>
                      <p className={styles.advisorRouteSummary}>
                        {t(selectedRoute.summaryKey, selectedRoute.summaryParams)}
                      </p>
                      <button
                        type="button"
                        className={styles.feedbackPrimaryBtn}
                        data-advisor-practice-btn="true"
                        data-tutorial-target="advisor-practice-btn"
                        title={t('advisor.practiceHint')}
                        onClick={() => {
                          const targetName =
                            activeTarget.item.rarity === 'rare' && activeTarget.item.name
                              ? `${activeTarget.item.name} — ${activeTarget.base.name[dataLang]}`
                              : activeTarget.base.name[dataLang];
                          onPracticeRoute(
                            selectedRoute,
                            activeTarget.classData,
                            targetName,
                            targetPlan.diagnosis.optimalIlvl,
                            activeTarget.item,
                          );
                        }}
                      >
                        {t('advisor.practiceBtn')}
                      </button>
                    </div>

                    <ol className={styles.advisorStepList}>
                      {selectedRoute.steps.map((st) => (
                        <li
                          key={st.id}
                          className={styles.advisorStepCard}
                          data-advisor-step-id={st.id}
                        >
                          <div className={styles.advisorStepHead}>
                            <span className={styles.advisorStepNum}>{st.stepNumber}</span>
                            <strong className={styles.advisorStepTitle}>
                              {t(st.titleKey, st.titleParams)}
                            </strong>
                          </div>
                          <ToolChipList tools={st.tools} lang={dataLang} />
                          <p className={styles.advisorStepWhy}>
                            <span className={styles.advisorWhyTag}>{t('advisor.whyLabel')}</span>{' '}
                            {t(st.whyKey, st.whyParams)}
                          </p>
                          {st.bailout && <StepBailoutBlock bailout={st.bailout} />}
                          {st.costEstimate && <StepCostBlock estimate={st.costEstimate} lang={dataLang} />}
                          {st.riskKey && (
                            <div
                              className={`${styles.advisorRiskNote} ${
                                st.riskTone === 'danger' ? styles.advisorRiskDanger : ''
                              }`}
                            >
                              ⚠ {t(st.riskKey, st.riskParams)}
                            </div>
                          )}
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </>
            ) : (
              <div className={styles.emptyState}>{t('advisor.noItem')}</div>
            )}
          </div>
        ) : (
          /* ── MODE 2: NEXT STEP (LIVE BENCH ITEM) ── */
          <div className={styles.advisorBody} data-advisor-next-panel="true">
            {nextPlan && item && base ? (
              <>
                {renderDiagnosis(nextPlan.diagnosis, item)}

                {/* Keep / Replace interactive mod list */}
                {!item.corrupted && !item.mirrored && (
                  <section className={styles.advisorModsBox}>
                    <div className={styles.advisorSectionTitle}>{t('advisor.mods.title')}</div>
                    {nextPlan.diagnosis.prefixes.length === 0 &&
                    nextPlan.diagnosis.suffixes.length === 0 ? (
                      <div className={styles.advisorModsEmpty}>{t('advisor.mods.empty')}</div>
                    ) : (
                      <div className={styles.advisorModList}>
                        {[...nextPlan.diagnosis.prefixes, ...nextPlan.diagnosis.suffixes].map((m) => {
                          const isKept = benchKeepUids.has(m.uid);
                          const isReplace = replaceUids.has(m.uid);
                          return (
                            <div
                              key={m.uid}
                              className={`${styles.advisorModRow} ${
                                isKept
                                  ? styles.advisorModRowKeep
                                  : isReplace
                                  ? styles.advisorModRowReplace
                                  : ''
                              }`}
                              data-advisor-mod-uid={m.uid}
                            >
                              <div className={styles.advisorModInfo}>
                                <span className={styles.advisorModSide}>
                                  {m.side === 'prefix' ? 'P' : 'S'}
                                  {m.tier ? `·T${m.tier}` : ''}
                                </span>
                                <span className={styles.advisorModText}>{m.text[dataLang]}</span>
                                <span className={styles.advisorModIlvl}>iLvl {m.reqLevel}</span>
                                {m.fractured && (
                                  <span className={styles.advisorMiniTag}>{t('card.fractured')}</span>
                                )}
                                {m.desecrated && (
                                  <span className={styles.advisorMiniTag}>{t('card.desecrated')}</span>
                                )}
                                {m.conqueror && (
                                  <span className={styles.advisorMiniTag}>{t('card.conqueror')}</span>
                                )}
                              </div>
                              <div className={styles.advisorModToggle}>
                                <button
                                  type="button"
                                  disabled={m.fractured}
                                  data-advisor-keep-btn={m.uid}
                                  className={`${styles.advisorModBtn} ${
                                    isKept ? styles.advisorModBtnKeepActive : ''
                                  }`}
                                  onClick={() => handleToggleKeep(m.uid, isKept, m.fractured)}
                                >
                                  ★ {t('advisor.mods.keep')}
                                </button>
                                <button
                                  type="button"
                                  disabled={m.fractured}
                                  data-advisor-replace-btn={m.uid}
                                  className={`${styles.advisorModBtn} ${
                                    isReplace ? styles.advisorModBtnReplaceActive : ''
                                  }`}
                                  onClick={() => handleToggleReplace(m.uid, m.fractured)}
                                >
                                  × {t('advisor.mods.replace')}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                )}

                {/* Prioritized recommendations */}
                <section className={styles.advisorNextList}>
                  <div className={styles.advisorSectionTitle}>{t('advisor.next.title')}</div>
                  {nextPlan.steps.length === 0 ? (
                    <div className={styles.emptyState}>{t('advisor.next.empty')}</div>
                  ) : (
                    nextPlan.steps.map((st, idx) => (
                      <div
                        key={st.id}
                        className={`${styles.advisorStepCard} ${
                          st.kind === 'locked'
                            ? styles.advisorStepLocked
                            : st.kind === 'volume-craft'
                            ? styles.advisorStepVolumeCraft
                            : ''
                        }`}
                        data-advisor-next-step={st.kind}
                      >
                        <div className={styles.advisorNextCardTop}>
                          <div className={styles.advisorStepHead}>
                            <span className={styles.advisorStepNum}>{idx + 1}</span>
                            <strong className={styles.advisorStepTitle}>
                              {t(st.titleKey, st.titleParams)}
                            </strong>
                          </div>
                          {st.freshBaseAction ? (
                            <button
                              type="button"
                              className={styles.advisorFreshBaseBtn}
                              data-advisor-fresh-base-btn="true"
                              onClick={() => onLoadFreshBase(st.freshBaseAction!.item)}
                            >
                              ↻ {t('advisor.next.volumeCraft.btn')}
                            </button>
                          ) : (
                            st.pickup && (
                              <button
                                type="button"
                                className={styles.advisorPickupBtn}
                                data-advisor-pickup-btn={st.id}
                                onClick={() => onPickupAction(st.pickup!)}
                              >
                                {t('advisor.pickupBtn')} →
                              </button>
                            )
                          )}
                        </div>
                        <ToolChipList tools={st.tools} lang={dataLang} />
                        <p className={styles.advisorStepWhy}>{t(st.whyKey, st.whyParams)}</p>
                        {st.costEstimate && <StepCostBlock estimate={st.costEstimate} lang={dataLang} />}
                        {st.riskKey && (
                          <div
                            className={`${styles.advisorRiskNote} ${
                              st.riskTone === 'danger' ? styles.advisorRiskDanger : ''
                            }`}
                          >
                            ⚠ {t(st.riskKey, st.riskParams)}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </section>
              </>
            ) : (
              <div className={styles.emptyState}>{t('advisor.noItem')}</div>
            )}
          </div>
        )}

        <div className={styles.advisorFooterMeta} data-advisor-beta-notice="true">
          <div className={styles.advisorBetaBannerRow}>
            <span className={styles.advisorBetaBadge}>{t('advisor.beta.badge')}</span>
            <p className={styles.advisorBetaText}>{t('advisor.beta.notice')}</p>
            <button
              type="button"
              className={styles.advisorBetaFeedbackBtn}
              data-advisor-feedback-link="true"
              onClick={handleOpenGuideFeedback}
            >
              {t('advisor.beta.feedbackBtn')}
            </button>
          </div>
          <div className={styles.advisorDisclaimer} data-advisor-transparency-note="true">
            {t('advisor.disclaimer')}
          </div>
        </div>
      </div>
    </div>
  );
}
