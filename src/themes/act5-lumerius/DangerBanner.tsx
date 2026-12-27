import type { DangerBannerProps } from '../contract';
import styles from './styles.module.css';

export function Act5LumeriusDangerBanner({ tone, message, probability }: DangerBannerProps) {
  return (
    <div className={styles.banner} data-tone={tone} role="alert">
      <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
        <path d="M11 2 L19 7 V15 L11 20 L3 15 V7 Z" fill="#3a121c" stroke={tone === 'illegal' ? '#f0b354' : '#ff6b78'} strokeWidth="1.5" />
        <path d="M11 6 V16 M7 11 H15" stroke="#fff0cc" strokeWidth="1.4" />
      </svg>
      <div className={styles.bannerText}>{message}</div>
      {probability && <span className={styles.bannerPct}>{probability}</span>}
    </div>
  );
}
