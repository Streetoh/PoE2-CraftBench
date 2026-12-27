import { getThemeStageUrl } from '../stage-assets';
import styles from './styles.module.css';

export function Act5LumeriusPreview({ reduced }: { reduced: boolean }) {
  const stageUrl = getThemeStageUrl('act5-lumerius');
  return (
    <div className={styles.previewFrame} data-reduced={reduced ? 'true' : 'false'}>
      {stageUrl && (
        <img src={stageUrl} alt="" className={styles.previewImg} width={240} height={135} loading="lazy" decoding="async" />
      )}
      <div className={styles.previewVignette} aria-hidden="true" />
      <span className={styles.previewActBadge}>ACT V</span>
    </div>
  );
}
