import type { DangerBannerProps } from '../contract';
import styles from './styles.module.css';

export function BioDangerBanner({ tone, message, probability }: DangerBannerProps) {
  return (
    <div className={styles.banner} data-tone={tone} role="alert">
      <svg className={styles.bannerGlyph} width="26" height="20" viewBox="0 0 26 20" aria-hidden="true">
        <path
          d="M2 10 C6 2 20 2 24 10 C20 18 6 18 2 10 Z"
          fill="#220a11"
          stroke={tone === 'illegal' ? '#e89c52' : '#ff6370'}
          strokeWidth="1.4"
        />
        <path d="M5 10 H9 L11 6 L13 14 L15 8 L17 10 H21" fill="none" stroke="#b583f5" strokeWidth="1.2" />
        <circle cx="13" cy="10" r="2.2" fill={tone === 'illegal' ? '#e89c52' : '#ff6370'} />
      </svg>
      <div className={styles.bannerText}>{message}</div>
      {probability && <span className={styles.bannerPct}>{probability}</span>}
    </div>
  );
}
