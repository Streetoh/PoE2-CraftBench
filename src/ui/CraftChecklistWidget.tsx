import { useT } from '../i18n/useT';
import type { Item } from '../lib/data/types';
import { nextUid } from '../lib/engine/currency';
import { useBench } from '../store/useBench';
import { useUI } from '../store/useUI';
import styles from './ui.module.css';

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

export function CraftChecklistWidget() {
  const { t } = useT();
  const plan = useUI((s) => s.practicePlan);
  const toggleStep = useUI((s) => s.togglePracticeStep);
  const resetPracticeAttempt = useUI((s) => s.resetPracticeAttempt);
  const setCollapsed = useUI((s) => s.setPracticeCollapsed);
  const clearPlan = useUI((s) => s.clearPracticePlan);
  const setCraftAdvisorOpen = useUI((s) => s.setCraftAdvisorOpen);
  const clearModHighlights = useUI((s) => s.clearModHighlights);
  const setHeldTool = useUI((s) => s.setHeldTool);
  const importParsedItem = useBench((s) => s.importParsedItem);

  if (!plan) return null;

  const doneCount = plan.steps.filter((s) => plan.checkedIds[s.id]).length;
  const totalCount = plan.steps.length;

  const handleFailedBase = () => {
    const freshClone = clonePracticeBase(plan.practiceItemTemplate);
    importParsedItem(freshClone, `${plan.targetName} #${plan.attemptCount + 1}`);
    clearModHighlights();
    setHeldTool(null);
    resetPracticeAttempt();
  };

  if (plan.collapsed) {
    return (
      <div className={styles.checklistPillWrap} data-craft-checklist="collapsed">
        <button
          type="button"
          className={styles.checklistPillBtn}
          onClick={() => setCollapsed(false)}
          title={t('advisor.checklist.expand')}
          data-checklist-expand="true"
        >
          <span>✓ {t('advisor.checklist.title')}</span>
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
    >
      <div className={styles.checklistHeader}>
        <div className={styles.checklistTitleCol}>
          <strong className={styles.checklistTitle}>{t('advisor.checklist.title')}</strong>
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

      <div className={styles.checklistRouteMeta}>{t(plan.routeTitleKey)}</div>

      <ol className={styles.checklistSteps}>
        {plan.steps.map((step) => {
          const checked = Boolean(plan.checkedIds[step.id]);
          return (
            <li
              key={step.id}
              className={`${styles.checklistStepRow} ${checked ? styles.checklistStepDone : ''}`}
            >
              <label className={styles.checklistStepLabel} title={t(step.whyKey, step.whyParams)}>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleStep(step.id)}
                  className={styles.checklistCheckbox}
                  data-checklist-step={step.id}
                />
                <span className={styles.checklistStepNum}>{step.stepNumber}.</span>
                <span className={styles.checklistStepText}>{t(step.titleKey, step.titleParams)}</span>
              </label>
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
