import type { DangerBannerProps } from '../contract';
import styles from './styles.module.css';

export function Act4TavakaiDangerBanner({ tone, message, probability }: DangerBannerProps) {
  return (
    <div className={styles.banner} data-tone={tone} role="alert">
      <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
        <circle cx="11" cy="11" r="9" fill="#3a160c" stroke={tone === 'illegal' ? '#ffad4d' : '#ff7354'} strokeWidth="1.5" />
        <path d="M11 5 C14 9 14 13 11 17 C8 13 8 9 11 5 Z" fill="#ffad4d" />
      </svg>
      <div className={styles.bannerText}>{message}</div>
      {probability && <span className={styles.bannerPct}>{probability}</span>}
    </div>
  );
}
