import { getThemeStageUrl } from '../stage-assets';
import styles from './styles.module.css';

export function KalguurPreview({ reduced }: { reduced: boolean }) {
  const stageUrl = getThemeStageUrl('kalguur-expedition');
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
      <div className={styles.previewBronzeFrame} aria-hidden="true">
        <span className={styles.previewIcePip} />
        <span className={styles.previewIcePip} />
      </div>
    </div>
  );
}
