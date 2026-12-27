import type { DangerBannerProps } from '../contract';
import styles from './styles.module.css';

function MiniHourglass() {
  return (
    <svg width="16" height="24" viewBox="0 0 16 24" aria-hidden="true">
      <rect x="2" y="1" width="12" height="2" fill="#e6c06a" />
      <rect x="2" y="21" width="12" height="2" fill="#e6c06a" />
      <polygon points="3,3 13,3 8,12" fill="rgba(230,192,106,0.45)" stroke="#b8975e" strokeWidth="0.9" />
      <polygon points="8,12 13,21 3,21" fill="rgba(255,107,85,0.55)" stroke="#b8975e" strokeWidth="0.9" />
    </svg>
  );
}

export function SekhemaDangerBanner({ tone, message, probability }: DangerBannerProps) {
  return (
    <div className={styles.banner} data-tone={tone} role="alert">
      <MiniHourglass />
      <div className={styles.bannerText}>{message}</div>
      {probability && <span className={styles.bannerPct}>{probability}</span>}
      <MiniHourglass />
    </div>
  );
}
