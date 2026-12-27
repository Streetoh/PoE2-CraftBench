import type { DangerBannerProps } from '../contract';
import styles from './styles.module.css';

export function ArbiterDangerBanner({ tone, message, probability }: DangerBannerProps) {
  return (
    <div className={styles.banner} data-tone={tone} role="alert">
      <svg className={styles.fissure} width="26" height="24" viewBox="0 0 26 24" aria-hidden="true">
        <polyline
          points="13,1 16,7 10,12 15,17 12,23"
          fill="none"
          stroke={tone === 'illegal' ? '#ffae4a' : '#ff5a4a'}
          strokeWidth="2.2"
        />
        <polyline
          points="13,1 16,7 10,12 15,17 12,23"
          fill="none"
          stroke="#fff0cf"
          strokeWidth="0.7"
        />
      </svg>
      <div className={styles.bannerText}>{message}</div>
      {probability && <span className={styles.bannerPct}>{probability}</span>}
    </div>
  );
}
