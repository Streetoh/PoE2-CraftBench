import type { DangerBannerProps } from '../contract';
import styles from './styles.module.css';

export function VaalDangerBanner({ tone, message, probability }: DangerBannerProps) {
  return (
    <div className={styles.banner} data-tone={tone} role="alert">
      <svg className={styles.eyeIcon} width="26" height="18" viewBox="0 0 26 18" aria-hidden="true">
        <path
          d="M1 9 L7 2 H19 L25 9 L19 16 H7 Z"
          fill="#1b0d0c"
          stroke="#f05548"
          strokeWidth="1.5"
        />
        <polygon points="13,4 17,9 13,14 9,9" fill={tone === 'illegal' ? '#e0a33a' : '#f05548'} />
        <line x1="13" y1="5.5" x2="13" y2="12.5" stroke="#0c0b0a" strokeWidth="1.4" />
      </svg>
      <div className={styles.bannerText}>{message}</div>
      {probability && <span className={styles.bannerPct}>{probability}</span>}
    </div>
  );
}
