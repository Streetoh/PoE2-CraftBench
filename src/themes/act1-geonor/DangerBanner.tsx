import type { DangerBannerProps } from '../contract';
import styles from './styles.module.css';

export function Act1GeonorDangerBanner({ tone, message, probability }: DangerBannerProps) {
  return (
    <div className={styles.banner} data-tone={tone} role="alert">
      <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
        <circle cx="11" cy="11" r="9" fill="#4f101a" stroke={tone === 'illegal' ? '#f2ad58' : '#ff6472'} strokeWidth="1.5" />
        <path d="M7 13 L11 6 L15 13 Z" fill="none" stroke="#ffe5e8" strokeWidth="1.4" />
      </svg>
      <div className={styles.bannerText}>{message}</div>
      {probability && <span className={styles.bannerPct}>{probability}</span>}
    </div>
  );
}
