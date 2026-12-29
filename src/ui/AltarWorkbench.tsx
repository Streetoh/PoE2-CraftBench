import type { ComponentType } from 'react';
import { useMemo, useRef } from 'react';
import { useT } from '../i18n/useT';
import {
  doesToolMatchHighlightTarget,
  resolveStepHighlightTargets,
} from '../lib/craft-advisor';
import type {
  BaseItem,
  ClassData,
  CorruptedData,
  HistoryEntry,
  Item,
  Manifest,
  Phase2Data,
} from '../lib/data/types';
import type { CraftContext } from '../lib/engine/currency';
import { renderModLinesWithRanges, renderModRangeText } from '../lib/i18n-data/render';
import { resolveEssencePreviewForItem } from '../lib/preview/essence-preview';
import { getActionRiskSummary, type Preview } from '../lib/preview/risk';
import { buildVaalSplitModel, type VaalSplitModel } from '../lib/preview/vaal-preview';
import { useBench } from '../store/useBench';
import { useUI } from '../store/useUI';
import type { AltarStageProps, DangerBannerProps } from '../themes/contract';
import { CraftChecklistWidget } from './CraftChecklistWidget';
import { ItemCard } from './ItemCard';
import { ItemSprite } from './ItemSprite';
import { MirrorShelf } from './MirrorShelf';
import { VaalSplitPanel } from './VaalSplitPanel';
import styles from './ui.module.css';

interface AltarWorkbenchProps {
  manifest: Manifest | null;
  phase2: Phase2Data | null;
  item: Item | null;
  base: BaseItem | null;
  classData: ClassData | null;
  corruptedData: CorruptedData | null;
  ctx: CraftContext | null;
  preview: Preview | null;
  reduced: boolean;
  AltarStage: ComponentType<AltarStageProps>;
  DangerBanner: ComponentType<DangerBannerProps>;
  onApplyToItem: (shiftKey: boolean) => void;
  onModRowClick?: (uid: string) => void;
  onSocketClick?: (socketIndex: number) => void;
  onUnsocket?: (socketIndex: number) => void;
}

function fmtPct(p: number | 'unknown', unknownText: string): string {
  if (p === 'unknown') return unknownText;
  const val = p * 100;
  return val >= 10 ? `${Math.round(val)}%` : `${val.toFixed(1)}%`;
}

export function AltarWorkbench({
  manifest,
  phase2,
  item,
  base,
  classData,
  corruptedData,
  ctx,
  preview,
  reduced,
  AltarStage,
  DangerBanner,
  onApplyToItem,
  onModRowClick,
  onSocketClick,
  onUnsocket,
}: AltarWorkbenchProps) {
  const { t, dataLang } = useT();
  const isOverAltar = useUI((s) => s.isOverAltar);
  const setIsOverAltar = useUI((s) => s.setIsOverAltar);
  const setBasePickerOpen = useUI((s) => s.setBasePickerOpen);
  const setWellOfSoulsOpen = useUI((s) => s.setWellOfSoulsOpen);
  const setComparisonOpen = useUI((s) => s.setComparisonOpen);
  const setCraftAdvisorOpen = useUI((s) => s.setCraftAdvisorOpen);
  const setHeldTool = useUI((s) => s.setHeldTool);
  const clearModHighlights = useUI((s) => s.clearModHighlights);
  const flashNonce = useUI((s) => s.applyFlashNonce);
  const historyLen = useBench((s) => s.history.length);
  const historyEntries = useBench((s) => s.historyEntries);
  const cursor = useBench((s) => s.cursor);
  const activeOmens = useBench((s) => s.activeOmens);
  const pinnedOmens = useBench((s) => s.pinnedOmens);
  const toggleOmen = useBench((s) => s.toggleOmen);
  const clearItem = useBench((s) => s.clearItem);
  const itemCardViewMode = useBench((s) => s.settings.itemCardViewMode);
  const setItemCardViewMode = useBench((s) => s.setItemCardViewMode);
  const altHeld = useUI((s) => s.altHeld);
  const dispatchTutorial = useUI((s) => s.dispatchTutorial);
  const practicePlan = useUI((s) => s.practicePlan);
  const heldTool = useUI((s) => s.heldTool);
  const draggingTool = useUI((s) => s.draggingTool);
  const hoveredVaalOutcome = useUI((s) => s.hoveredVaalOutcome);
  const setHoveredVaalOutcome = useUI((s) => s.setHoveredVaalOutcome);
  const vaalResultPulse = useUI((s) => s.vaalResultPulse);
  const lastVaalModelRef = useRef<VaalSplitModel | null>(null);

  const advisorHoldingTarget = useMemo(() => {
    const activeTool = draggingTool ?? heldTool;
    if (!activeTool || !practicePlan || practicePlan.deviation) return false;
    const activeStep = practicePlan.steps.find((s) => !practicePlan.checkedIds[s.id]);
    if (!activeStep) return false;
    const targets = resolveStepHighlightTargets(
      activeStep,
      item,
      base,
      { manifest, phase2 },
      activeOmens,
    );
    return doesToolMatchHighlightTarget(activeTool, targets);
  }, [draggingTool, heldTool, practicePlan, item, base, manifest, phase2, activeOmens]);

  let stageState: AltarStageProps['state'] = 'idle';
  if (item?.corrupted || (preview?.legal && preview.terminal)) {
    stageState = 'corrupted';
  } else if (preview && isOverAltar) {
    stageState = preview.legal ? 'valid-target' : 'illegal-target';
  }

  const allMods = useMemo(
    () => ({
      ...(classData?.implicitMods ?? {}),
      ...(classData?.mods ?? {}),
      ...(corruptedData?.mods ?? {}),
      ...(phase2?.desecratedMods ?? {}),
      ...(phase2?.conquerorsMods ?? {}),
      ...(phase2?.essenceSpecialMods ?? {}),
    }),
    [classData, corruptedData, phase2],
  );

  const favBanner = (() => {
    if (!preview || !preview.legal || preview.favorites.length === 0 || !classData) return null;
    if (preview.favorites.length === 1) {
      const f = preview.favorites[0];
      const def = allMods[f.modId];
      const label = def ? renderModRangeText(def, dataLang) : f.modId;
      const pct = fmtPct(f.pLoseOrAlter, t('risk.favoriteUnknown'));
      return {
        message: t('risk.favoriteBanner', { mod: label, pct }),
        pct,
      };
    }
    const maxP = preview.favorites.reduce<number | 'unknown'>((acc, cur) => {
      if (acc === 'unknown' || cur.pLoseOrAlter === 'unknown') return 'unknown';
      return Math.max(acc, cur.pLoseOrAlter);
    }, 0);
    const pct = fmtPct(maxP, t('risk.favoriteUnknown'));
    return {
      message: t('risk.favoriteBannerMulti', { count: preview.favorites.length, pct }),
      pct,
    };
  })();

  const liveStatusText = useMemo(() => {
    const entry: HistoryEntry | undefined = historyEntries[cursor];
    if (!entry || entry.kind === 'base' || !classData) return '';
    const statsIndex = {
      ...(phase2 ? (dataLang === 'es' ? phase2.statsEs : phase2.statsEn) : {}),
      ...(corruptedData ? (dataLang === 'es' ? corruptedData.statsEs : corruptedData.statsEn) : {}),
      ...(dataLang === 'es' ? classData.statsEs : classData.statsEn),
    };
    const fmtMod = (modId: string, values: number[]) => {
      const def = allMods[modId];
      if (!def) return modId;
      return renderModLinesWithRanges({ values }, def, dataLang, statsIndex).join(' / ');
    };

    if (entry.kind === 'currency' && entry.currencyKey) {
      const orbName =
        manifest?.currencies.find((c) => c.key === entry.currencyKey)?.name[dataLang] ?? entry.currencyKey;
      if (entry.currencyKey === 'alchemy') {
        return t('log.applied', { orb: orbName, detail: t('log.alchemy', { count: entry.added.length }) });
      }
      if (entry.currencyKey === 'divine') {
        const detail =
          entry.rerolled.length > 0
            ? t('log.rerolled', { count: entry.rerolled.length })
            : t('history.divineNoChange');
        return t('log.applied', { orb: orbName, detail });
      }
      if (entry.currencyKey === 'fracturing' && entry.fractured) {
        return t('log.applied', {
          orb: orbName,
          detail: t('log.fractured', { mod: fmtMod(entry.fractured.modId, entry.fractured.values) }),
        });
      }
      if (entry.currencyKey === 'vaal') {
        if (entry.corruptedOutcome === 'implicit' && entry.added[0]) {
          return t('log.applied', {
            orb: orbName,
            detail: t('log.corrupted.implicit', { mod: fmtMod(entry.added[0].modId, entry.added[0].values) }),
          });
        }
        if (entry.corruptedOutcome === 'reroll') {
          return t('log.applied', {
            orb: orbName,
            detail: t('log.corrupted.reroll', { count: entry.removed.length }),
          });
        }
        if (entry.corruptedOutcome === 'exceed-socket') {
          return t('log.applied', {
            orb: orbName,
            detail: t('log.corrupted.exceedSocket'),
          });
        }
        if (entry.corruptedOutcome === 'exceed-quality') {
          return t('log.applied', {
            orb: orbName,
            detail: t('log.corrupted.exceedQuality', { quality: entry.qualityValue ?? 0 }),
          });
        }
        return t('log.applied', { orb: orbName, detail: t('log.corrupted.nothing') });
      }
      if (entry.currencyKey === 'mirror') {
        return t('log.applied', { orb: orbName, detail: t('log.mirrored') });
      }
      if (entry.removed.length > 0 && entry.added.length > 0) {
        return t('log.applied', {
          orb: orbName,
          detail: t('log.replaced', {
            removed: fmtMod(entry.removed[0].modId, entry.removed[0].values),
            added: fmtMod(entry.added[0].modId, entry.added[0].values),
          }),
        });
      }
      if (entry.removed.length > 0) {
        return t('log.applied', {
          orb: orbName,
          detail: t('log.removed', { mod: fmtMod(entry.removed[0].modId, entry.removed[0].values) }),
        });
      }
      if (entry.added.length > 0) {
        return t('log.applied', {
          orb: orbName,
          detail: t('log.added', { mod: fmtMod(entry.added[0].modId, entry.added[0].values) }),
        });
      }
    }
    if (entry.kind === 'essence' && entry.toolName && entry.added[0]) {
      return `${entry.toolName[dataLang]}: +${fmtMod(entry.added[0].modId, entry.added[0].values)}`;
    }
    if (entry.kind === 'quality-orb') {
      return t('history.step.qualityOrb', { quality: entry.qualityValue ?? 0 });
    }
    if (entry.kind === 'artificer') return t('history.step.artificer');
    if (entry.kind === 'socket-augment') {
      return t('history.step.socketAugment', {
        name: entry.augmentName?.[dataLang] ?? '',
        slot: (entry.socketIndex ?? 0) + 1,
      });
    }
    if (entry.kind === 'unsocket-augment') {
      return t('history.step.unsocketAugment', {
        name: entry.augmentName?.[dataLang] ?? '',
        slot: (entry.socketIndex ?? 0) + 1,
      });
    }
    if (entry.kind === 'desecrate-reveal' && entry.added[0]) {
      return `${t('history.step.desecrateReveal')}: +${fmtMod(entry.added[0].modId, entry.added[0].values)}`;
    }
    if ((entry.kind === 'forgemark' || entry.kind === 'upgrade-tier' || entry.kind === 'bloodvial') && entry.added[0]) {
      return `${entry.toolName?.[dataLang] ?? entry.kind}: +${fmtMod(entry.added[0].modId, entry.added[0].values)}`;
    }
    if (entry.kind === 'import') {
      return t('history.step.import', { base: entry.baseName?.[dataLang] ?? '' });
    }
    if (entry.kind === 'checkpoint-restore') {
      return t('history.step.checkpointRestore', { name: entry.checkpointName ?? '' });
    }
    if (entry.kind === 'architect-inject' && entry.added[0]) {
      return `${t('history.step.architectInject')}: ${fmtMod(entry.added[0].modId, entry.added[0].values)}`;
    }
    if (entry.kind === 'architect-remove' && entry.removed[0]) {
      return `${t('history.step.architectRemove')}: ${fmtMod(entry.removed[0].modId, entry.removed[0].values)}`;
    }
    if (entry.kind === 'architect-fracture' && entry.fractured) {
      return entry.fractured.locked
        ? t('history.fracturedLocked', { mod: fmtMod(entry.fractured.modId, entry.fractured.values) })
        : t('history.fracturedUnlocked', { mod: fmtMod(entry.fractured.modId, entry.fractured.values) });
    }
    if (entry.kind === 'quality' && entry.qualityValue !== undefined) {
      return t('history.step.quality', { quality: entry.qualityValue });
    }
    if (entry.kind === 'ilvl' && entry.ilvlValue !== undefined) {
      return t('history.step.ilvl', { ilvl: entry.ilvlValue });
    }
    if (entry.kind === 'mirror-load') {
      return t('history.step.mirrorLoad');
    }
    return '';
  }, [historyEntries, cursor, classData, corruptedData, phase2, allMods, manifest, dataLang, t]);

  const actionRisk = useMemo(() => {
    if (!item || !ctx || !preview || !preview.legal) return null;
    const summary = getActionRiskSummary(item, preview.tool, ctx, preview);
    return summary.hasRisk ? summary : null;
  }, [item, ctx, preview]);

  const activeEssencePreview = useMemo(() => {
    const activeTool = draggingTool ?? heldTool;
    if (!activeTool || activeTool.kind !== 'essence' || !phase2 || !base || !classData) return null;
    const ess = phase2.essences.find((e) => e.key === activeTool.key);
    if (!ess) return null;
    return resolveEssencePreviewForItem(ess, item, base, classData.mods, phase2, {
      allMods,
      statsEn: classData.statsEn,
      statsEs: classData.statsEs,
    });
  }, [draggingTool, heldTool, phase2, base, classData, item, allMods]);

  const isHoldingVaal = Boolean(
    item &&
      base &&
      preview?.legal &&
      preview.terminal &&
      ((heldTool?.kind === 'orb' && heldTool.key === 'vaal') ||
        (draggingTool?.kind === 'orb' && draggingTool.key === 'vaal')),
  );

  const vaalSplitModel = useMemo(() => {
    if (isHoldingVaal && item && base && preview?.legal && preview.terminal) {
      const m = buildVaalSplitModel(item, base, preview);
      lastVaalModelRef.current = m;
      return m;
    }
    if (vaalResultPulse && lastVaalModelRef.current) {
      return lastVaalModelRef.current;
    }
    return null;
  }, [item, base, isHoldingVaal, preview, vaalResultPulse]);

  const isVaalSplitActive = Boolean(isHoldingVaal || (vaalResultPulse && vaalSplitModel));

  const hasBanners = Boolean(
    item &&
      (activeOmens.length > 0 ||
        item.pendingDesecration ||
        (preview && !preview.legal && preview.reason) ||
        (favBanner && !preview?.terminal) ||
        (actionRisk && !preview?.terminal && !preview?.alchemyFromMagic) ||
        (activeEssencePreview && activeEssencePreview.applicable) ||
        (preview?.legal && preview.alchemyFromMagic)),
  );

  return (
    <main className={styles.centerCol}>
      <CraftChecklistWidget
        manifest={manifest}
        phase2={phase2}
        item={item}
        base={base}
        classData={classData}
        corruptedData={corruptedData}
        forceCollapsed={isVaalSplitActive}
      />
      <AltarStage state={stageState} reduced={reduced}>
        <div
          className={`${styles.altarStack} ${
            isVaalSplitActive ? styles.altarStackSplit : ''
          }`}
          data-vaal-split-active={isVaalSplitActive ? 'true' : 'false'}
        >
          <div
            className={`${styles.altarSplitStage} ${
              isVaalSplitActive ? styles.altarSplitStageActive : ''
            } ${reduced ? styles.altarSplitReduced : ''}`}
          >
            <div className={styles.altarItemColumn}>
              {hasBanners && (
                <div
                  className={styles.bannerOverlay}
                  data-altar-banners="true"
                  data-tutorial-target="altar-banners"
                >
                  {activeOmens.length > 0 && (
                    <div className={styles.activeOmensStrip}>
                      {activeOmens.map((ok) => {
                        const om = phase2?.omens.find((o) => o.key === ok);
                        const pinned = pinnedOmens.includes(ok);
                        return (
                          <button
                            key={ok}
                            type="button"
                            className={`${styles.activeOmenBadge} ${pinned ? styles.activeOmenPinned : ''}`}
                            title={`${om?.name[dataLang] ?? ok}\n${om?.description[dataLang] ?? ''}`}
                            onClick={() => toggleOmen(ok)}
                          >
                            {om?.icon && (
                              <ItemSprite icon={om.icon} remoteIcon={om.remoteIcon} alt="" className={styles.miniOmenIcon} />
                            )}
                            <span>{om?.name[dataLang].replace(/^Omen of (the )?/i, '') ?? ok}</span>
                            {pinned && <span aria-hidden="true">📌</span>}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {item?.pendingDesecration && (
                    <div className={styles.wellPendingBanner}>
                      <span>{t('well.pendingBanner')}</span>
                      <button type="button" className={styles.primaryBtn} onClick={() => setWellOfSoulsOpen(true)}>
                        {t('well.openBtn')}
                      </button>
                    </div>
                  )}

                  {preview && !preview.legal && preview.reason && (
                    <div className={styles.bannerSlot}>
                      <DangerBanner tone="illegal" message={t(preview.reason)} />
                    </div>
                  )}

                  {favBanner && !preview?.terminal && (
                    <div className={styles.bannerSlot}>
                      <DangerBanner
                        tone="favorite-risk"
                        message={favBanner.message}
                        probability={favBanner.pct}
                      />
                    </div>
                  )}

                  {!favBanner && actionRisk && actionRisk.summaryKey && !preview?.terminal && !preview?.alchemyFromMagic && (
                    <div
                      className={`${styles.bannerSlot} ${styles.riskBannerElevated}`}
                      data-action-risk-banner="true"
                    >
                      <DangerBanner
                        tone="favorite-risk"
                        message={t(actionRisk.summaryKey, actionRisk.summaryParams)}
                        probability={
                          actionRisk.maxProbability === 'unknown'
                            ? t('risk.vaal.unpublished')
                            : typeof actionRisk.maxProbability === 'number' && actionRisk.maxProbability > 0
                            ? fmtPct(actionRisk.maxProbability, '')
                            : undefined
                        }
                      />
                    </div>
                  )}

                  {activeEssencePreview && activeEssencePreview.applicable && (
                    <div
                      className={styles.essenceOutcomeBanner}
                      role="status"
                      data-essence-outcome-banner="true"
                    >
                      <div className={styles.essenceOutcomeMain}>
                        <span className={styles.essenceOutcomeArrow}>→</span>
                        <span className={styles.essenceOutcomeVerb}>
                          {t('tray.essences.bannerAdds', {
                            side:
                              activeEssencePreview.side === 'prefix'
                                ? t('tray.essences.sidePrefix')
                                : t('tray.essences.sideSuffix'),
                          })}
                        </span>
                        <strong className={styles.essenceOutcomeMod}>
                          {activeEssencePreview.compactModText[dataLang]}
                        </strong>
                      </div>
                      {activeEssencePreview.hasGroupConflict && (
                        <div
                          className={styles.essenceOutcomeConflict}
                          data-essence-conflict-banner="true"
                        >
                          ⚠{' '}
                          {activeEssencePreview.conflictBehavior === 'blocked_duplicate'
                            ? t('tray.essences.conflictBlocked', {
                                mod: activeEssencePreview.conflictingModText?.[dataLang] ?? '',
                              })
                            : t('tray.essences.conflictReroll', {
                                mod: activeEssencePreview.conflictingModText?.[dataLang] ?? '',
                              })}
                        </div>
                      )}
                    </div>
                  )}

                  {preview?.legal && preview.alchemyFromMagic && (
                    <div className={styles.bannerSlot}>
                      <DangerBanner tone="favorite-risk" message={t('risk.alchemy.magicWarn')} probability="100%" />
                    </div>
                  )}
                </div>
              )}

              {item?.mirrored && (
                <div className={styles.readOnlyNote}>{t('mirrors.readOnly')}</div>
              )}

              {item && base && classData ? (
                <>
                  <ItemCard
                    item={item}
                    base={base}
                    classData={classData}
                    corruptedData={corruptedData}
                    phase2Data={phase2}
                    preview={preview}
                    isOverAltar={isOverAltar}
                    advisorHoldingTarget={advisorHoldingTarget}
                    vaalHoverFocus={isVaalSplitActive ? hoveredVaalOutcome : null}
                    vaalExceedMode={vaalSplitModel?.exceedMode}
                    reduced={reduced}
                    onCardClick={onApplyToItem}
                    onModRowClick={onModRowClick}
                    onSocketClick={onSocketClick}
                    onUnsocket={onUnsocket}
                    onPointerEnterAltar={() => setIsOverAltar(true)}
                    onPointerLeaveAltar={() => setIsOverAltar(false)}
                    flashNonce={flashNonce}
                  />

                  <div className={styles.craftLogRow}>
                    {liveStatusText && (
                      <div className={styles.craftLog} aria-live="polite">
                        {liveStatusText}
                      </div>
                    )}
                    <div className={styles.cardControlsGroup} data-tutorial-target="card-controls">
                      <div
                        className={styles.cardViewToggle}
                        role="group"
                        aria-label={t('card.view.tooltip')}
                        title={t('card.view.tooltip')}
                        data-view-mode-toggle="true"
                        data-tutorial-target="view-mode-toggle"
                      >
                        <button
                          type="button"
                          className={`${styles.cardViewToggleBtn} ${
                            itemCardViewMode === 'simple' && !altHeld ? styles.cardViewToggleBtnActive : ''
                          }`}
                          aria-pressed={itemCardViewMode === 'simple'}
                          data-view-mode-btn="simple"
                          onClick={() => {
                            setItemCardViewMode('simple');
                            dispatchTutorial({ type: 'VIEW_MODE_TOGGLED' });
                          }}
                        >
                          {t('card.view.simple')}
                        </button>
                        <button
                          type="button"
                          className={`${styles.cardViewToggleBtn} ${
                            itemCardViewMode === 'advanced' || altHeld ? styles.cardViewToggleBtnActive : ''
                          } ${itemCardViewMode === 'simple' && altHeld ? styles.cardViewToggleAltPeek : ''}`}
                          aria-pressed={itemCardViewMode === 'advanced'}
                          data-view-mode-btn="advanced"
                          onClick={() => {
                            setItemCardViewMode('advanced');
                            dispatchTutorial({ type: 'VIEW_MODE_TOGGLED' });
                          }}
                        >
                          {t('card.view.advanced')}
                        </button>
                      </div>
                      {historyLen >= 2 && (
                        <button
                          type="button"
                          className={styles.compareTriggerBtn}
                          onClick={() => setComparisonOpen(true)}
                          data-compare-trigger="true"
                          data-tutorial-target="compare-trigger"
                        >
                          ⇄ {t('compare.openBtn')}
                        </button>
                      )}
                      <button
                        type="button"
                        className={styles.advisorTriggerBtn}
                        onClick={() => setCraftAdvisorOpen(true, 'target')}
                        title={t('advisor.triggerTooltip')}
                        data-craft-advisor-trigger="true"
                        data-tutorial-target="craft-advisor-trigger"
                      >
                        <svg
                          width="13"
                          height="13"
                          viewBox="0 0 20 20"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <circle cx="10" cy="10" r="7.5" />
                          <polygon points="10,4.5 12,10 10,15.5 8,10" fill="currentColor" stroke="none" />
                        </svg>
                        <span>{t('advisor.triggerBtn')}</span>
                        <span className={styles.advisorBetaBadge} data-advisor-beta-badge="trigger">
                          {t('advisor.beta.badge')}
                        </span>
                      </button>
                    </div>
                    <button
                      type="button"
                      className={styles.clearItemBtn}
                      onClick={() => {
                        clearItem();
                        clearModHighlights();
                        setHeldTool(null);
                      }}
                      title={t('altar.clearItem')}
                      data-clear-item-btn="true"
                    >
                      × {t('altar.clearItem')}
                    </button>
                  </div>

                  <MirrorShelf />
                </>
              ) : (
                <button
                  type="button"
                  className={styles.emptyAddBtn}
                  onClick={() => setBasePickerOpen(true)}
                  data-empty-add-btn="true"
                >
                  {t('altar.empty.addBtn')}
                </button>
              )}
            </div>

            {isVaalSplitActive && vaalSplitModel && (
              <div className={styles.vaalSplitSlot}>
                <VaalSplitPanel
                  model={vaalSplitModel}
                  hoveredOutcome={hoveredVaalOutcome}
                  resultPulseOutcome={vaalResultPulse?.outcome ?? null}
                  reduced={reduced}
                  onHoverOutcome={setHoveredVaalOutcome}
                />
              </div>
            )}
          </div>
        </div>
      </AltarStage>
    </main>
  );
}
