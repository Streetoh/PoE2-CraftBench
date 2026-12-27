import { getThemeStageUrl } from '../stage-assets';
import styles from './styles.module.css';

export function ArbiterPreview({ reduced }: { reduced: boolean }) {
  const stageUrl = getThemeStageUrl('arbiter-of-ash');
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
      <div className={styles.previewLineOverlay} aria-hidden="true" />
    </div>
  );
}
