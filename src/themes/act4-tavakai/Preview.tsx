import { getThemeStageUrl } from '../stage-assets';
import styles from './styles.module.css';

export function Act4TavakaiPreview({ reduced }: { reduced: boolean }) {
  const stageUrl = getThemeStageUrl('act4-tavakai');
  return (
    <div className={styles.previewFrame} data-reduced={reduced ? 'true' : 'false'}>
      {stageUrl && (
        <img src={stageUrl} alt="" className={styles.previewImg} width={240} height={135} loading="lazy" decoding="async" />
      )}
      <div className={styles.previewVignette} aria-hidden="true" />
      <span className={styles.previewActBadge}>ACT IV</span>
    </div>
  );
}
