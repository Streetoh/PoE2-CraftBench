import type { DangerBannerProps } from '../contract';
import styles from './styles.module.css';

export function RitualDangerBanner({ tone, message, probability }: DangerBannerProps) {
  return (
    <div className={styles.banner} data-tone={tone} role="alert">
      <svg className={styles.bannerGlyph} width="26" height="22" viewBox="0 0 26 22" aria-hidden="true">
        <path
          d="M13 19 C9 19 8 15 8 11 C8 8 10 6 13 6 C16 6 18 8 18 11 C18 15 17 19 13 19 Z"
          fill="#26241d"
          stroke="#dfd8c2"
          strokeWidth="1.2"
        />
        <path
          d="M8 9 C5 7 3 4 2 2 M18 9 C21 7 23 4 24 2"
          fill="none"
          stroke="#dfd8c2"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <circle cx="11" cy="11.5" r="1.4" fill={tone === 'illegal' ? '#e8b954' : '#ff6659'} />
        <circle cx="15" cy="11.5" r="1.4" fill={tone === 'illegal' ? '#e8b954' : '#ff6659'} />
      </svg>
      <div className={styles.bannerText}>{message}</div>
      {probability && <span className={styles.bannerPct}>{probability}</span>}
    </div>
  );
}
