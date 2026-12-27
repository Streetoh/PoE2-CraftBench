import type { DangerBannerProps } from '../contract';
import styles from './styles.module.css';

export function Act3DoryaniDangerBanner({ tone, message, probability }: DangerBannerProps) {
  return (
    <div className={styles.banner} data-tone={tone} role="alert">
      <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
        <polygon points="11,2 20,18 2,18" fill="#3a121a" stroke={tone === 'illegal' ? '#f0aa4d' : '#ff6675'} strokeWidth="1.5" />
        <circle cx="11" cy="13" r="2.2" fill="#e8b85a" />
      </svg>
      <div className={styles.bannerText}>{message}</div>
      {probability && <span className={styles.bannerPct}>{probability}</span>}
    </div>
  );
}
