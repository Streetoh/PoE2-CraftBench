import { useEffect } from 'react';
import { TUTORIAL_TOTAL_STEPS } from '../features/tutorial/tutorialMachine';
import { useT } from '../i18n/useT';
import { useBench } from '../store/useBench';
import styles from './ui.module.css';

interface TutorialWelcomeModalProps {
  open: boolean;
  onStart: () => void;
  onSkip: () => void;
}

export function TutorialWelcomeModal({ open, onStart, onSkip }: TutorialWelcomeModalProps) {
  const { t, langMode } = useT();
  const setLangMode = useBench((s) => s.setLangMode);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onSkip();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onSkip]);

  if (!open) return null;

  return (
    <div className={styles.tutorialWelcomeBackdrop} role="presentation" data-tutorial-welcome="true">
      <div
        className={styles.tutorialWelcomeCard}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tutorial-welcome-title"
      >
        <div className={styles.tutorialWelcomeTopRow}>
          <span className={styles.tutorialWelcomeBadge}>?</span>
          <div className={styles.tutorialWelcomeLangGroup} role="group" aria-label={t('tutorial.welcome.langLabel')}>
            <button
              type="button"
              data-tutorial-lang="en"
              className={`${styles.tutorialLangBtn} ${langMode === 'en' ? styles.tutorialLangBtnActive : ''}`}
              aria-pressed={langMode === 'en'}
              onClick={() => setLangMode('en')}
            >
              {t('topbar.lang.english')}
            </button>
            <button
              type="button"
              data-tutorial-lang="es"
              className={`${styles.tutorialLangBtn} ${langMode === 'es' ? styles.tutorialLangBtnActive : ''}`}
              aria-pressed={langMode === 'es'}
              onClick={() => setLangMode('es')}
            >
              {t('topbar.lang.spanish')}
            </button>
          </div>
        </div>

        <h2 id="tutorial-welcome-title" className={styles.tutorialWelcomeTitle}>
          {t('tutorial.welcome.title')}
        </h2>
        <p className={styles.tutorialWelcomeSubtitle}>
          {t('tutorial.welcome.subtitle', { total: TUTORIAL_TOTAL_STEPS })}
        </p>
        <p className={styles.tutorialWelcomeNote}>{t('tutorial.welcome.note')}</p>

        <div className={styles.tutorialWelcomeActions}>
          <button
            type="button"
            className={styles.tutorialStartBtn}
            data-tutorial-start="true"
            onClick={onStart}
          >
            {t('tutorial.welcome.start')}
          </button>
          <button
            type="button"
            className={styles.tutorialSkipBtn}
            data-tutorial-skip="true"
            onClick={onSkip}
          >
            {t('tutorial.welcome.skip')}
          </button>
        </div>
      </div>
    </div>
  );
}
