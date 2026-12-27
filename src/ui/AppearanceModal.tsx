import { useEffect, useState } from 'react';
import { useT } from '../i18n/useT';
import { useBench } from '../store/useBench';
import type { ThemeCategory, ThemeDefinition } from '../themes/contract';
import styles from './ui.module.css';

interface AppearanceModalProps {
  open: boolean;
  themes: ThemeDefinition[];
  onClose: () => void;
}

const TABS: Array<{ id: ThemeCategory; labelKey: `appearance.tab.${ThemeCategory}` }> = [
  { id: 'base', labelKey: 'appearance.tab.base' },
  { id: 'factions', labelKey: 'appearance.tab.factions' },
  { id: 'leagues', labelKey: 'appearance.tab.leagues' },
  { id: 'bosses', labelKey: 'appearance.tab.bosses' },
];

export function AppearanceModal({ open, themes, onClose }: AppearanceModalProps) {
  const { t } = useT();
  const [tab, setTab] = useState<ThemeCategory>('base');
  const activeThemeId = useBench((s) => s.settings.themeId);
  const perfMode = useBench((s) => s.settings.performanceMode);
  const setThemeId = useBench((s) => s.setThemeId);
  const setPerformanceMode = useBench((s) => s.setPerformanceMode);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const visibleThemes = themes.filter((th) => th.category === tab);

  return (
    <div className={styles.modalBackdrop} onClick={onClose} role="presentation">
      <div
        className={styles.appearanceModal}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t('appearance.title')}
      >
        <div className={styles.modalHeader}>
          <h2>{t('appearance.title')}</h2>
          <button type="button" className={styles.iconBtn} onClick={onClose}>
            {t('appearance.close')} (Esc)
          </button>
        </div>

        {/* Performance Mode Toggle */}
        <label className={styles.perfToggleRow}>
          <div>
            <strong>{t('appearance.performance')}</strong>
            <div className={styles.perfHint}>{t('appearance.performanceHint')}</div>
          </div>
          <input
            type="checkbox"
            checked={perfMode}
            onChange={(e) => setPerformanceMode(e.target.checked)}
            className={styles.perfCheckbox}
          />
        </label>

        {/* 3 Category Tabs */}
        <div className={styles.appearanceTabs} role="tablist">
          {TABS.map((tb) => (
            <button
              key={tb.id}
              type="button"
              role="tab"
              aria-selected={tab === tb.id}
              className={`${styles.appearanceTab} ${tab === tb.id ? styles.appearanceTabActive : ''}`}
              onClick={() => setTab(tb.id)}
            >
              {t(tb.labelKey)}
            </button>
          ))}
        </div>

        {/* Theme Preview Cards */}
        <div className={styles.themeGrid}>
          {visibleThemes.length === 0 ? (
            <div className={styles.emptyState}>{t('appearance.emptyTab')}</div>
          ) : (
            visibleThemes.map((th) => {
              const isActive = th.id === activeThemeId;
              const isReady = th.status === 'ready';
              const Preview = th.Preview;
              return (
                <button
                  key={th.id}
                  type="button"
                  disabled={!isReady}
                  className={`${styles.themeCard} ${isActive ? styles.themeCardActive : ''}`}
                  onClick={() => isReady && setThemeId(th.id)}
                >
                  <div className={styles.themePreviewBox}>
                    <Preview reduced={perfMode} />
                  </div>
                  <div className={styles.themeCardInfo}>
                    <div className={styles.themeCardTitleRow}>
                      <strong>{t(th.nameKey)}</strong>
                      {isActive && <span className={styles.activeBadge}>{t('appearance.active')}</span>}
                      {!isReady && <span className={styles.soonBadge}>{t('appearance.soon')}</span>}
                    </div>
                    <p className={styles.themeCardTagline}>{t(th.taglineKey)}</p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
