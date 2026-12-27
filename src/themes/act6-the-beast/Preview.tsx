import { getThemeStageUrl } from '../stage-assets';
import styles from './styles.module.css';

export function Act6TheBeastPreview({ reduced }: { reduced: boolean }) {
  const stageUrl = getThemeStageUrl('act6-the-beast');
  return (
    <div className={styles.previewFrame} data-reduced={reduced ? 'true' : 'false'}>
      {stageUrl && (
        <img src={stageUrl} alt="" className={styles.previewImg} width={240} height={135} loading="lazy" decoding="async" />
      )}
      <div className={styles.previewVignette} aria-hidden="true" />
      <span className={styles.previewActBadge}>ACT VI</span>
    </div>
  );
}
