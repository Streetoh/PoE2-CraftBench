import type { DangerBannerProps } from '../contract';
import styles from './styles.module.css';

export function XeshtDangerBanner({ tone, message, probability }: DangerBannerProps) {
  const stroke = tone === 'illegal' ? '#f0ad58' : '#ff6b8b';
  return (
    <div className={styles.banner} data-tone={tone} role="alert">
      <svg className={styles.bannerGlyph} width="26" height="24" viewBox="0 0 26 24" aria-hidden="true">
        {/* Dimensional vortex with fractured Breach Splinters */}
        <polygon points="13,1 23,12 13,23 3,12" fill="#1e0b30" stroke={stroke} strokeWidth="1.45" />
        <polygon points="13,5 19,12 13,19 7,12" fill="#46186e" stroke="#cc7eff" strokeWidth="1.1" />
        <circle cx="13" cy="12" r="2.6" fill="#f2d6ff" />
      </svg>
      <div className={styles.bannerText}>{message}</div>
      {probability && <span className={styles.bannerPct}>{probability}</span>}
    </div>
  );
}
