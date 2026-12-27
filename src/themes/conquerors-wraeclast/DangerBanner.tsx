import type { DangerBannerProps } from '../contract';
import styles from './styles.module.css';

export function ConquerorsDangerBanner({ tone, message, probability }: DangerBannerProps) {
  const rim = tone === 'illegal' ? '#f0b248' : '#ff665e';
  return (
    <div className={styles.banner} data-tone={tone} role="alert">
      <svg className={styles.bannerGlyph} width="26" height="24" viewBox="0 0 26 24" aria-hidden="true">
        {/* Cracked crimson wax seal */}
        <circle cx="13" cy="12" r="9.5" fill="#9c1a1a" stroke={rim} strokeWidth="1.5" />
        <circle cx="13" cy="12" r="6.2" fill="#701111" stroke="#d6a45c" strokeWidth="1" />
        <path d="M9 5 L13.5 11.5 L11.5 14 L16 19.5" fill="none" stroke="#ffded6" strokeWidth="1.3" />
      </svg>
      <div className={styles.bannerText}>{message}</div>
      {probability && <span className={styles.bannerPct}>{probability}</span>}
    </div>
  );
}
