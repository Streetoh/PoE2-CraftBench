import type { DangerBannerProps } from '../contract';
import styles from './styles.module.css';

export function Act2JamanraDangerBanner({ tone, message, probability }: DangerBannerProps) {
  return (
    <div className={styles.banner} data-tone={tone} role="alert">
      <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
        <polygon points="11,2 20,11 11,20 2,11" fill="#3a140f" stroke={tone === 'illegal' ? '#f0b84f' : '#ff6b5c'} strokeWidth="1.5" />
        <polygon points="12,5 8,12 11,12 10,17 14,10 11,10" fill="#ffe4cc" />
      </svg>
      <div className={styles.bannerText}>{message}</div>
      {probability && <span className={styles.bannerPct}>{probability}</span>}
    </div>
  );
}
