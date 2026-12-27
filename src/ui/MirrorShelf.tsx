import { useT } from '../i18n/useT';
import { useBench } from '../store/useBench';
import { useUI } from '../store/useUI';
import styles from './ui.module.css';

export function MirrorShelf() {
  const { t, dataLang } = useT();
  const mirrors = useBench((s) => s.mirrors);
  const loadMirror = useBench((s) => s.loadMirror);
  const deleteMirror = useBench((s) => s.deleteMirror);
  const clearModHighlights = useUI((s) => s.clearModHighlights);

  if (mirrors.length === 0) return null;

  return (
    <div className={styles.mirrorShelf}>
      <div className={styles.mirrorHeader}>{t('mirrors.title')} ({mirrors.length})</div>
      <div className={styles.mirrorList}>
        {mirrors.map((m) => {
          const readableName =
            m.baseName?.[dataLang] ??
            m.classSlug
              .split('-')
              .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
              .join(' ');
          return (
            <div key={m.uid} className={styles.mirrorChip}>
              <span className={styles.mirrorName}>
                {readableName} · {t('card.mod.ilvl', { ilvl: m.ilvl })} · {m.prefixes.length}P/{m.suffixes.length}S
              </span>
              <button
                type="button"
                className={styles.mirrorAction}
                onClick={() => {
                  loadMirror(m.uid);
                  clearModHighlights();
                }}
              >
                {t('mirrors.load')}
              </button>
              <button
                type="button"
                className={styles.mirrorDelete}
                onClick={() => deleteMirror(m.uid)}
                aria-label={t('mirrors.delete')}
              >
                ×
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
