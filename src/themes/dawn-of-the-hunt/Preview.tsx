import { getThemeStageUrl } from '../stage-assets';
import styles from './styles.module.css';

export function HuntPreview({ reduced }: { reduced: boolean }) {
  const stageUrl = getThemeStageUrl('dawn-of-the-hunt');
  return (
    <div className={styles.previewFrame} data-reduced={reduced ? 'true' : 'false'}>
      {stageUrl && (
        <img
          src={stageUrl}
          alt=""
          className={styles.previewImg}
          width={240}
          height={135}
         loading="lazy" decoding="async" />
      )}
      <div className={styles.previewVignette} aria-hidden="true" />
      <div className={styles.previewStitchFrame} aria-hidden="true">
        <span className={styles.previewWispGold} />
        <span className={styles.previewWispBlue} />
        <span className={styles.previewWispViolet} />
      </div>
    </div>
  );
}
