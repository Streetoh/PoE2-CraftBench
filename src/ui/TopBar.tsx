import type { ComponentType } from 'react';
import { useT } from '../i18n/useT';
import { useBench } from '../store/useBench';
import { useUI } from '../store/useUI';
import type { BaseItem, Manifest, Phase2Data } from '../lib/data/types';
import type { PanelFrameProps } from '../themes/contract';
import { ItemSprite } from './ItemSprite';
import styles from './ui.module.css';

interface TopBarProps {
  manifest: Manifest | null;
  phase2: Phase2Data | null;
  activeBase: BaseItem | null;
  PanelFrame: ComponentType<PanelFrameProps>;
}

function resolveSpentVisual(
  key: string,
  manifest: Manifest | null,
  phase2: Phase2Data | null,
  dataLang: 'en' | 'es',
): { icon?: string; remoteIcon?: string; name: string; badge?: string } {
  if (key.startsWith('omen:')) {
    const om = phase2?.omens.find((o) => o.key === key.slice(5));
    return { icon: om?.icon, remoteIcon: om?.remoteIcon, name: om?.name[dataLang] ?? key };
  }
  if (key.startsWith('essence:')) {
    const ess = phase2?.essences.find((e) => e.key === key.slice(8));
    return { icon: ess?.icon, remoteIcon: ess?.remoteIcon, name: ess?.name[dataLang] ?? key };
  }
  if (key.startsWith('quality:')) {
    const q = phase2?.qualityCurrencies.find((x) => x.key === key.slice(8));
    return { icon: q?.icon, remoteIcon: q?.remoteIcon, name: q?.name[dataLang] ?? key };
  }
  if (key.startsWith('aug:')) {
    const a = phase2?.augments.find((x) => x.id === key.slice(4));
    return { icon: a?.icon, remoteIcon: a?.remoteIcon, name: a?.name[dataLang] ?? key };
  }
  if (key.startsWith('league:')) {
    const l = phase2?.leagueItems.find((x) => x.key === key.slice(7));
    return { icon: l?.icon, remoteIcon: l?.remoteIcon, name: l?.name[dataLang] ?? key };
  }
  const c = manifest?.currencies.find((x) => x.key === key);
  return {
    icon: c?.icon,
    remoteIcon: c?.remoteIcon,
    name: c?.name[dataLang] ?? key,
    badge: c?.tier === 'greater' ? 'G' : c?.tier === 'perfect' ? 'P' : undefined,
  };
}

export function TopBar({ manifest, phase2, activeBase, PanelFrame }: TopBarProps) {
  const { t, dataLang, langMode } = useT();
  const item = useBench((s) => s.item);
  const cursor = useBench((s) => s.cursor);
  const historyLen = useBench((s) => s.history.length);
  const checkpointsCount = useBench((s) => s.checkpoints.length);
  const spent = useBench((s) => s.spent);
  const setIlvl = useBench((s) => s.setIlvl);
  const undo = useBench((s) => s.undo);
  const redo = useBench((s) => s.redo);
  const resetSession = useBench((s) => s.resetSession);
  const setLangMode = useBench((s) => s.setLangMode);
  const setBasePickerOpen = useUI((s) => s.setBasePickerOpen);
  const setAppearanceOpen = useUI((s) => s.setAppearanceOpen);
  const setImportExportOpen = useUI((s) => s.setImportExportOpen);
  const setFeedbackOpen = useUI((s) => s.setFeedbackOpen);
  const historyOpen = useUI((s) => s.historyOpen);
  const setHistoryOpen = useUI((s) => s.setHistoryOpen);
  const clearModHighlights = useUI((s) => s.clearModHighlights);
  const setPracticeDeviation = useUI((s) => s.setPracticeDeviation);
  const dispatchTutorial = useUI((s) => s.dispatchTutorial);

  const canUndo = cursor > 0;
  const canRedo = cursor < historyLen - 1;
  const historyStepsCount = Math.max(0, historyLen - 1);

  const spentEntries = Object.entries(spent).filter(([, v]) => (v ?? 0) > 0);

  return (
    <header className={styles.topbarWrap}>
      <PanelFrame region="top" className={styles.topbarFrame}>
        <div className={styles.topbarInner}>
          {/* Brand + Patch */}
          <div className={styles.brand}>
            <span className={styles.brandTitle}>{t('app.title')}</span>
            {manifest && (
              <span className={styles.patchBadge} title={`RePoE ${manifest.source}`}>
                {manifest.patch}
              </span>
            )}
          </div>

          {/* Base Selector + Item Level Control */}
          <div className={styles.baseIlvlGroup} data-tutorial-target="base-ilvl">
            <button
              type="button"
              className={styles.baseTrigger}
              data-tutorial-target="base-selector"
              onClick={() => setBasePickerOpen(true)}
              aria-keyshortcuts="Control+K"
              title={`${t('topbar.selectBase')} (Ctrl+K)`}
            >
              {activeBase && (
                <ItemSprite
                  icon={activeBase.icon}
                  remoteIcon={activeBase.remoteIcon}
                  alt=""
                  className={styles.baseTriggerIcon}
                />
              )}
              <span className={styles.baseTriggerText}>
                <span className={styles.microLabel}>{t('topbar.base')}</span>
                <strong>{activeBase ? activeBase.name[dataLang] : t('topbar.selectBase')}</strong>
              </span>
            </button>

            <div className={styles.ilvlControl}>
              <label htmlFor="ilvl-input" className={styles.microLabel}>
                {t('topbar.ilvlShort')}
              </label>
              <input
                type="range"
                min={1}
                max={100}
                value={item?.ilvl ?? 82}
                disabled={!item}
                onChange={(e) => {
                  setIlvl(Number(e.target.value));
                  dispatchTutorial({ type: 'ILVL_CHANGED' });
                }}
                style={{
                  ['--range-pct' as string]: `${Math.max(0, Math.min(100, (((item?.ilvl ?? 82) - 1) / 99) * 100))}%`,
                }}
                className={`${styles.themedRangeSlider} ${styles.ilvlSlider}`}
                data-ilvl-slider="true"
                aria-label={t('topbar.ilvl')}
              />
              <input
                id="ilvl-input"
                type="number"
                min={1}
                max={100}
                value={item?.ilvl ?? 82}
                disabled={!item}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (!Number.isNaN(n)) {
                    setIlvl(n);
                    dispatchTutorial({ type: 'ILVL_CHANGED' });
                  }
                }}
                className={styles.ilvlInput}
              />
            </div>
          </div>

          {/* Undo / Redo / History & Checkpoints / Import-Export */}
          <div className={styles.btnGroup}>
            <button
              type="button"
              className={styles.iconBtn}
              disabled={!canUndo}
              onClick={() => {
                undo();
                clearModHighlights();
                setPracticeDeviation(null);
              }}
              title={`${t('topbar.undo')} (Ctrl+Z)`}
              aria-keyshortcuts="Control+Z"
            >
              ↶
            </button>
            <button
              type="button"
              className={styles.iconBtn}
              disabled={!canRedo}
              onClick={() => {
                redo();
                clearModHighlights();
              }}
              title={`${t('topbar.redo')} (Ctrl+Y)`}
              aria-keyshortcuts="Control+Y"
            >
              ↷
            </button>
            <button
              type="button"
              className={`${styles.iconBtn} ${historyOpen ? styles.iconBtnActive : ''}`}
              onClick={() => setHistoryOpen(!historyOpen, 'history')}
              title={`${t('topbar.history')} (H)`}
              aria-keyshortcuts="H"
              aria-pressed={historyOpen}
            >
              ⏱ {historyStepsCount}
            </button>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={() => setHistoryOpen(true, 'checkpoints')}
              title={t('history.tab.checkpoints')}
            >
              ★ {checkpointsCount}
            </button>
            <button
              type="button"
              className={styles.iconBtn}
              data-tutorial-target="topbar-import"
              onClick={() => setImportExportOpen(true)}
              title={`${t('topbar.import')} / ${t('topbar.export')} (Ctrl+V)`}
            >
              ⇄ {t('topbar.import')}
            </button>
          </div>

          {/* Session Spent Counter */}
          <div className={styles.spentBox} title={t('topbar.spent')}>
            {spentEntries.length === 0 ? (
              <span className={styles.spentEmpty}>{t('topbar.spentEmpty')}</span>
            ) : (
              <div className={styles.spentList}>
                {spentEntries.slice(0, 5).map(([k, count]) => {
                  const vis = resolveSpentVisual(k, manifest, phase2, dataLang);
                  return (
                    <span key={k} className={styles.spentChip} title={vis.name}>
                      {vis.icon && (
                        <ItemSprite
                          icon={vis.icon}
                          remoteIcon={vis.remoteIcon}
                          alt=""
                          className={styles.spentIcon}
                        />
                      )}
                      {vis.badge && <span className={styles.miniTier}>{vis.badge}</span>}
                      <span>{count}</span>
                    </span>
                  );
                })}
                {spentEntries.length > 5 && (
                  <span className={styles.spentMore}>+{spentEntries.length - 5}</span>
                )}
                <button
                  type="button"
                  className={styles.resetSpentBtn}
                  onClick={() => {
                    resetSession();
                    clearModHighlights();
                  }}
                  title={t('topbar.resetSession')}
                  aria-label={t('topbar.resetSession')}
                >
                  ×
                </button>
              </div>
            )}
          </div>

          {/* Independent Language Toggle (EN / ES) */}
          <div className={styles.langToggleGroup} role="group" aria-label={t('topbar.lang.aria')}>
            <button
              type="button"
              data-lang-btn="en"
              className={`${styles.langToggleBtn} ${langMode === 'en' ? styles.langToggleBtnActive : ''}`}
              aria-pressed={langMode === 'en'}
              onClick={() => setLangMode('en')}
            >
              {t('topbar.lang.en')}
            </button>
            <button
              type="button"
              data-lang-btn="es"
              className={`${styles.langToggleBtn} ${langMode === 'es' ? styles.langToggleBtnActive : ''}`}
              aria-pressed={langMode === 'es'}
              onClick={() => setLangMode('es')}
            >
              {t('topbar.lang.es')}
            </button>
          </div>

          {/* Golden Interactive Tutorial Trigger (?) */}
          <button
            type="button"
            className={styles.helpBtn}
            data-tutorial-target="topbar-help"
            onClick={() => dispatchTutorial({ type: 'OPEN_WELCOME' })}
            title={t('topbar.help')}
            aria-label={t('topbar.help')}
          >
            ?
          </button>

          {/* Integrated Feedback Trigger */}
          <button
            type="button"
            className={styles.feedbackTriggerBtn}
            data-feedback-trigger="topbar"
            data-tutorial-target="topbar-feedback"
            onClick={() => setFeedbackOpen(true)}
            title={t('topbar.feedbackTooltip')}
            aria-label={t('topbar.feedbackTooltip')}
          >
            <svg
              className={styles.feedbackTriggerIcon}
              viewBox="0 0 20 20"
              width="14"
              height="14"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 4.5h14a1.5 1.5 0 0 1 1.5 1.5v7.5A1.5 1.5 0 0 1 17 15H8.5L4.5 18v-3H3A1.5 1.5 0 0 1 1.5 13.5V6A1.5 1.5 0 0 1 3 4.5Z" />
              <line x1="6" y1="8.5" x2="14" y2="8.5" />
              <line x1="6" y1="11.5" x2="11" y2="11.5" />
            </svg>
            <span>{t('topbar.feedback')}</span>
          </button>

          {/* Appearance / Options Button */}
          <button
            type="button"
            className={styles.optionsBtn}
            data-tutorial-target="topbar-appearance"
            onClick={() => setAppearanceOpen(true)}
            title={t('topbar.appearance')}
          >
            ⚙ {t('topbar.appearance')}
          </button>
        </div>
      </PanelFrame>
    </header>
  );
}
