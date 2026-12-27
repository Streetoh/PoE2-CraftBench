import type { DangerBannerProps } from '../contract';
import styles from './styles.module.css';

export function HuntDangerBanner({ tone, message, probability }: DangerBannerProps) {
  const accent = tone === 'illegal' ? '#f0b94d' : '#ff6e6e';
  return (
    <div className={styles.banner} data-tone={tone} role="alert">
      <svg className={styles.bannerGlyph} width="26" height="24" viewBox="0 0 26 24" aria-hidden="true">
        {/* Crossed Azmeri spearheads */}
        <line x1="4" y1="20" x2="21" y2="3" stroke="#c4d3e3" strokeWidth="1.5" />
        <line x1="22" y1="20" x2="5" y2="3" stroke="#c4d3e3" strokeWidth="1.5" />
        <polygon points="22,2 16,4 20,8" fill={accent} />
        <polygon points="4,2 10,4 6,8" fill={accent} />
        <circle cx="13" cy="11.5" r="2.8" fill="#111827" stroke="#5cc2ff" strokeWidth="1.1" />
      </svg>
      <div className={styles.bannerText}>{message}</div>
      {probability && <span className={styles.bannerPct}>{probability}</span>}
    </div>
  );
}
