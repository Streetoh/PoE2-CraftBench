import type { DangerBannerProps } from '../contract';
import styles from './styles.module.css';

export function AbyssalDangerBanner({ tone, message, probability }: DangerBannerProps) {
  const strokeColor = tone === 'illegal' ? '#e8b852' : '#ff6b6b';
  return (
    <div className={styles.banner} data-tone={tone} role="alert">
      <svg className={styles.bannerGlyph} width="28" height="22" viewBox="0 0 28 22" aria-hidden="true">
        <path
          d="M2 11 C7 3 21 3 26 11 C21 19 7 19 2 11 Z"
          fill="#0a190b"
          stroke={strokeColor}
          strokeWidth="1.5"
        />
        <circle cx="14" cy="11" r="4.5" fill="#46d956" stroke="#cfc0a5" strokeWidth="1" />
        <ellipse cx="14" cy="11" rx="1.2" ry="4" fill="#060c06" />
        <path d="M4 5 L8 7 M24 5 L20 7 M4 17 L8 15 M24 17 L20 15" stroke="#cfc0a5" strokeWidth="1.1" />
      </svg>
      <div className={styles.bannerText}>{message}</div>
      {probability && <span className={styles.bannerPct}>{probability}</span>}
    </div>
  );
}
