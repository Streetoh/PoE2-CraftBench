import { getThemeStageUrl } from '../stage-assets';
import styles from './styles.module.css';

export function SekhemaPreview({ reduced }: { reduced: boolean }) {
  const stageUrl = getThemeStageUrl('trial-sekhemas');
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
      <svg className={styles.previewArchOverlay} viewBox="0 0 240 135" aria-hidden="true">
        <path d="M4 18 Q60 12 120 3 Q180 12 236 18" fill="none" stroke="#e6c06a" strokeWidth="1.2" opacity="0.7" />
        <polygon points="120,4 124,8 120,12 116,8" fill="#3fd4cf" />
      </svg>
    </div>
  );
}
