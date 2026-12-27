import { getThemeStageUrl } from '../stage-assets';
import styles from './styles.module.css';

export function ConquerorsPreview({ reduced }: { reduced: boolean }) {
  const stageUrl = getThemeStageUrl('conquerors-wraeclast');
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
      <div className={styles.previewSealFrame} aria-hidden="true">
        <span className={styles.previewWaxSeal} />
        <span className={styles.previewWaxSeal} />
      </div>
    </div>
  );
}
