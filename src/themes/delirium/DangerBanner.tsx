import type { DangerBannerProps } from '../contract';
import styles from './styles.module.css';

export function DeliriumDangerBanner({ tone, message, probability }: DangerBannerProps) {
  return (
    <div className={styles.banner} data-tone={tone} role="alert">
      {/* Red glass crack fracture overlay */}
      <svg className={styles.crackOverlay} viewBox="0 0 220 44" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 10 L26 16 L40 6 L64 20" fill="none" stroke="#ff5e6c" strokeWidth="1" opacity="0.55" />
        <path d="M220 34 L190 24 L172 38 L152 18" fill="none" stroke="#ff5e6c" strokeWidth="1" opacity="0.55" />
      </svg>
      <svg className={styles.bannerGlyph} width="24" height="22" viewBox="0 0 24 22" aria-hidden="true">
        <polygon
          points="12,1 22,8 17,21 6,19 2,9"
          fill="#1b141a"
          stroke={tone === 'illegal' ? '#e6b96a' : '#ff5e6c'}
          strokeWidth="1.4"
        />
        <path d="M12 1 L10 10 L17 21 M10 10 L2 9" fill="none" stroke="#ff5e6c" strokeWidth="1.1" />
      </svg>
      <div className={styles.bannerText}>{message}</div>
      {probability && <span className={styles.bannerPct}>{probability}</span>}
    </div>
  );
}
