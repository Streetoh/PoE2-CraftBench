import type { DangerBannerProps } from '../contract';
import styles from './styles.module.css';

export function KalguurDangerBanner({ tone, message, probability }: DangerBannerProps) {
  return (
    <div className={styles.banner} data-tone={tone} role="alert">
      <svg className={styles.bannerGlyph} width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" fill="#112230" stroke="#d4a662" strokeWidth="1.3" />
        <polygon
          points="12,4 14.5,12 12,20 9.5,12"
          fill={tone === 'illegal' ? '#ebb658' : '#ff6b5e'}
        />
        <polygon points="4,12 12,9.5 20,12 12,14.5" fill="#87d8ff" opacity="0.65" />
      </svg>
      <div className={styles.bannerText}>{message}</div>
      {probability && <span className={styles.bannerPct}>{probability}</span>}
    </div>
  );
}
