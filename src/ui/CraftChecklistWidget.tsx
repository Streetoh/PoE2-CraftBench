import { useMemo } from 'react';
import { useT } from '../i18n/useT';
import {
  loadCachedCommunityPrices,
  loadSelectedLeague,
  mergeCommunityAndManualPrices,
} from '../lib/community-prices';
import {
  adaptRouteFromCurrentItem,
  loadAdvisorPrices,
  resolveStepHighlightTargets,
  type CraftRouteStep,
} from '../lib/craft-advisor';
import type {
  BaseItem,
  ClassData,
  CorruptedData,
  Item,
  Manifest,
  Phase2Data,
} from '../lib/data/types';
import { nextUid } from '../lib/engine/currency';
import { useBench } from '../store/useBench';
import { useUI } from '../store/useUI';
import styles from './ui.module.css';

interface CraftChecklistWidgetProps {
  manifest: Manifest | null;
  phase2: Phase2Data | null;
  item: Item | null;
  base: BaseItem | null;
  classData: ClassData | null;
  corruptedData: CorruptedData | null;
  forceCollapsed?: boolean;
}

function clonePracticeBase(template: Item): Item {
  return {
    ...template,
    uid: nextUid('prac'),
    implicits: template.implicits.map((r) => ({ ...r, uid: nextUid('imp'), values: [...r.values] })),
    corruptedImplicits: template.corruptedImplicits.map((r) => ({
      ...r,
      uid: nextUid('cimp'),
      values: [...r.values],
    })),
    prefixes: template.prefixes.map((r) => ({ ...r, uid: nextUid('pref'), values: [...r.values] })),
    suffixes: template.suffixes.map((r) => ({ ...r, uid: nextUid('suff'), values: [...r.values] })),
    socketedAugments: [...template.socketedAugments],
  };
}

export function CraftChecklistWidget({
  manifest,
  phase2,
  item,
  base,
  classData,
  corruptedData,
  forceCollapsed = false,
}: CraftChecklistWidgetProps) {
  const { t, dataLang } = useT();
  const plan = useUI((s) => s.practicePlan);
  const toggleStep = useUI((s) => s.togglePracticeStep);
  const resetPracticeAttempt = useUI((s) => s.resetPracticeAttempt);
  const setCollapsed = useUI((s) => s.setPracticeCollapsed);
  const setPracticeDeviation = useUI((s) => s.setPracticeDeviation);
  const applyAdaptedPracticeRoute = useUI((s) => s.applyAdaptedPracticeRoute);
  const clearPlan = useUI((s) => s.clearPracticePlan);
  const requestTrayJump = useUI((s) => s.requestTrayJump);
  const setCraftAdvisorOpen = useUI((s) => s.setCraftAdvisorOpen);
  const clearModHighlights = useUI((s) => s.clearModHighlights);
  const setHeldTool = useUI((s) => s.setHeldTool);

  const importParsedItem = useBench((s) => s.importParsedItem);
  const undo = useBench((s) => s.undo);
  const activeOmens = useBench((s) => s.activeOmens);
  const weightMode = useBench((s) => s.settings.weightMode);

  const activeStep: CraftRouteStep | null = useMemo(() => {
    if (!plan) return null;
    return plan.steps.find((s) => !plan.checkedIds[s.id]) ?? null;
  }, [plan]);

  const activeStepTargets = useMemo(() => {
    if (!activeStep) return [];
    return resolveStepHighlightTargets(
      activeStep,
      item,
      base,
      { manifest, phase2 },
      activeOmens,
    );
  }, [activeStep, item, base, manifest, phase2, activeOmens]);

  if (!plan) return null;

  const doneCount = plan.steps.filter((s) => plan.checkedIds[s.id]).length;
  const totalCount = plan.steps.length;
  const deviation = plan.deviation;

  const handleFailedBase = () => {
    const freshClone = clonePracticeBase(plan.practiceItemTemplate);
    importParsedItem(freshClone, `${plan.targetName} #${plan.attemptCount + 1}`);
    clearModHighlights();
    setHeldTool(null);
    resetPracticeAttempt();
  };

  const handleJumpToActive = () => {
    if (!activeStep || activeStepTargets.length === 0) return;
    const primary = activeStepTargets[0];
    requestTrayJump({
      tab: primary.tab,
      subTier: primary.subTier,
      targetId: primary.id,
    });
  };

  const handleUndoDeviation = () => {
    undo();
    clearModHighlights();
    setHeldTool(null);
    setPracticeDeviation(null);
  };

  const handleAdaptRoute = () => {
    if (!item || !base || !classData) {
      setPracticeDeviation(null);
      return;
    }
    const saved = loadAdvisorPrices();
    const effective = mergeCommunityAndManualPrices(
      loadCachedCommunityPrices(),
      loadSelectedLeague(),
      saved.unit,
      saved.currencyPrices,
      saved.basePrice,
    ).config;
    const adapted = adaptRouteFromCurrentItem(item, plan.targetItem, plan.originalRoute, {
      base,
      ctx: {
        manifest,
        classData,
        corruptedData,
        phase2,
        weightMode,
      },
      lang: dataLang,
      prices: effective,
    });
    applyAdaptedPracticeRoute(adapted.route.steps, adapted.checkedIds);
    // Jump cleanly to the first actionable target of the newly adapted active step
    const nextActive = adapted.route.steps.find((st) => !adapted.checkedIds[st.id]);
    if (nextActive) {
      const nextTargets = resolveStepHighlightTargets(
        nextActive,
        item,
        base,
        { manifest, phase2 },
        activeOmens,
      );
      if (nextTargets[0]) {
        requestTrayJump({
          tab: nextTargets[0].tab,
          subTier: nextTargets[0].subTier,
          targetId: nextTargets[0].id,
        });
      }
    }
  };

  if (plan.collapsed || forceCollapsed) {
    return (
      <div
        className={`${styles.checklistPillWrap} ${
          deviation
            ? deviation.status === 'corrupted_terminal'
              ? styles.checklistPillCrimson
              : styles.checklistPillAmber
            : ''
        }`}
        data-craft-checklist="collapsed"
      >
        <button
          type="button"
          className={styles.checklistPillBtn}
          onClick={() => setCollapsed(false)}
          title={t('advisor.checklist.expand')}
          data-checklist-expand="true"
        >
          <span>{deviation ? '⚠' : '✓'} {t('advisor.checklist.title')}</span>
          <span className={styles.advisorBetaBadge} data-advisor-beta-badge="checklist">
            {t('advisor.beta.badge')}
          </span>
          <span
            className={styles.checklistAttemptBadge}
            data-checklist-attempt-count={plan.attemptCount}
          >
            {t('advisor.checklist.attemptBadge', { n: plan.attemptCount })}
          </span>
          <span className={styles.checklistProgressBadge}>
            {t('advisor.checklist.progress', { done: doneCount, total: totalCount })}
          </span>
        </button>
        <button
          type="button"
          className={styles.checklistPillRetry}
          onClick={handleFailedBase}
          title={t('advisor.checklist.retryBaseHint')}
          aria-label={t('advisor.checklist.retryBaseBtn')}
          data-checklist-retry-base="true"
        >
          ↻
        </button>
        <button
          type="button"
          className={styles.checklistPillClose}
          onClick={clearPlan}
          title={t('advisor.checklist.close')}
          aria-label={t('advisor.checklist.close')}
        >
          ×
        </button>
      </div>
    );
  }

  return (
    <aside
      className={styles.checklistCard}
      aria-label={t('advisor.checklist.title')}
      data-craft-checklist="expanded"
      data-checklist-adapted={plan.adapted ? 'true' : 'false'}
    >
      <div className={styles.checklistHeader}>
        <div className={styles.checklistTitleCol}>
          <div className={styles.checklistTitleRow}>
            <strong className={styles.checklistTitle}>{t('advisor.checklist.title')}</strong>
            <span className={styles.advisorBetaBadge} data-advisor-beta-badge="checklist">
              {t('advisor.beta.badge')}
            </span>
          </div>
          <span className={styles.checklistTarget} title={plan.targetName}>
            {plan.targetName} · iLvl {plan.optimalIlvl}
          </span>
        </div>
        <div className={styles.checklistHeadActions}>
          <span
            className={styles.checklistAttemptBadge}
            data-checklist-attempt-count={plan.attemptCount}
          >
            {t('advisor.checklist.attemptBadge', { n: plan.attemptCount })}
          </span>
          <span className={styles.checklistProgressBadge}>
            {t('advisor.checklist.progress', { done: doneCount, total: totalCount })}
          </span>
          <button
            type="button"
            className={styles.checklistIconBtn}
            onClick={() => setCollapsed(true)}
            title={t('advisor.checklist.collapse')}
            aria-label={t('advisor.checklist.collapse')}
            data-checklist-collapse="true"
          >
            –
          </button>
        </div>
      </div>

      <div className={styles.checklistRouteMetaRow}>
        <span className={styles.checklistRouteMetaText}>{t(plan.routeTitleKey)}</span>
        {plan.adapted && (
          <span className={styles.checklistAdaptedBadge} data-checklist-adapted-badge="true">
            {t('advisor.checklist.adaptedBadge')}
          </span>
        )}
      </div>

      {/* Non-blocking inline deviation banner (Amber for deviated, Crimson for corrupted_terminal) */}
      {deviation && (deviation.status === 'deviated' || deviation.status === 'corrupted_terminal') && (
        <div
          className={`${styles.checklistDeviationBanner} ${
            deviation.status === 'corrupted_terminal'
              ? styles.checklistDeviationCrimson
              : styles.checklistDeviationAmber
          }`}
          role="status"
          data-checklist-deviation={deviation.status}
        >
          <div className={styles.checklistDeviationHead}>
            <strong>
              ⚠{' '}
              {deviation.status === 'corrupted_terminal'
                ? t('advisor.deviation.corruptedTitle')
                : t('advisor.deviation.title')}
            </strong>
          </div>
          {deviation.reasonKey && (
            <p className={styles.checklistDeviationBody}>
              {t(deviation.reasonKey, deviation.reasonParams)}
            </p>
          )}
          <div className={styles.checklistDeviationActions}>
            {deviation.status === 'deviated' ? (
              <>
                <button
                  type="button"
                  className={styles.checklistDevBtnPrimary}
                  data-deviation-adapt="true"
                  onClick={handleAdaptRoute}
                >
                  {t('advisor.deviation.adaptBtn')}
                </button>
                <button
                  type="button"
                  className={styles.checklistDevBtnSecondary}
                  data-deviation-undo="true"
                  onClick={handleUndoDeviation}
                >
                  ↶ {t('advisor.deviation.undoBtn')}
                </button>
                <button
                  type="button"
                  className={styles.checklistDevBtnGhost}
                  data-deviation-free="true"
                  onClick={clearPlan}
                >
                  {t('advisor.deviation.freeBtn')}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className={styles.checklistDevBtnPrimary}
                  data-deviation-undo-corrupt="true"
                  onClick={handleUndoDeviation}
                >
                  ↶ {t('advisor.deviation.undoCorruptBtn')}
                </button>
                <button
                  type="button"
                  className={styles.checklistDevBtnSecondary}
                  data-deviation-new-base="true"
                  onClick={handleFailedBase}
                >
                  ↻ {t('advisor.checklist.retryBaseBtn')}
                </button>
                <button
                  type="button"
                  className={styles.checklistDevBtnGhost}
                  data-deviation-free="true"
                  onClick={clearPlan}
                >
                  {t('advisor.deviation.freeBtn')}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      <ol className={styles.checklistSteps}>
        {plan.steps.map((step) => {
          const checked = Boolean(plan.checkedIds[step.id]);
          const isActive = !checked && activeStep?.id === step.id;
          const canJump = isActive && !deviation && activeStepTargets.length > 0;
          return (
            <li
              key={step.id}
              data-checklist-row={step.id}
              data-checklist-active={isActive ? 'true' : 'false'}
              className={`${styles.checklistStepRow} ${checked ? styles.checklistStepDone : ''} ${
                isActive ? styles.checklistStepActive : ''
              }`}
            >
              <div className={styles.checklistStepRowInner}>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleStep(step.id)}
                  className={styles.checklistCheckbox}
                  data-checklist-step={step.id}
                  aria-label={t(step.titleKey, step.titleParams)}
                />
                <div
                  className={`${styles.checklistStepBody} ${canJump ? styles.checklistStepClickable : ''}`}
                  title={
                    canJump
                      ? `${t('advisor.checklist.jumpHint')}\n${t(step.whyKey, step.whyParams)}`
                      : t(step.whyKey, step.whyParams)
                  }
                  onClick={() => {
                    if (canJump) handleJumpToActive();
                    else toggleStep(step.id);
                  }}
                >
                  <div className={styles.checklistStepTopLine}>
                    <span className={styles.checklistStepNum}>{step.stepNumber}.</span>
                    <span className={styles.checklistStepText}>
                      {t(step.titleKey, step.titleParams)}
                    </span>
                  </div>
                  {isActive && (
                    <div className={styles.checklistActiveMetaRow}>
                      <span
                        className={styles.checklistActiveBadge}
                        data-checklist-active-badge="true"
                      >
                        {t('advisor.checklist.activeBadge')}
                      </span>
                      {canJump && (
                        <button
                          type="button"
                          className={styles.checklistJumpBtn}
                          data-checklist-jump-btn="true"
                          title={t('advisor.checklist.jumpHint')}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleJumpToActive();
                          }}
                        >
                          {t('advisor.checklist.jumpBtn')} →
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      <button
        type="button"
        className={styles.checklistRetryBtn}
        onClick={handleFailedBase}
        title={t('advisor.checklist.retryBaseHint')}
        data-checklist-retry-base="true"
      >
        ↻ {t('advisor.checklist.retryBaseBtn')}
      </button>

      <div className={styles.checklistFooter}>
        <button
          type="button"
          className={styles.checklistDetailsBtn}
          onClick={() => setCraftAdvisorOpen(true, 'target')}
          data-checklist-details="true"
        >
          {t('advisor.checklist.details')}
        </button>
        <button
          type="button"
          className={styles.checklistCloseBtn}
          onClick={clearPlan}
          data-checklist-close="true"
        >
          {t('advisor.checklist.close')}
        </button>
      </div>
    </aside>
  );
}
