import type { DangerBannerProps } from '../contract';
import styles from './styles.module.css';

export function Act6TheBeastDangerBanner({ tone, message, probability }: DangerBannerProps) {
  return (
    <div className={styles.banner} data-tone={tone} role="alert">
      <svg width="24" height="20" viewBox="0 0 24 20" aria-hidden="true">
        <path d="M2 10 Q12 1 22 10 Q12 19 2 10 Z" fill="#3a0e1b" stroke={tone === 'illegal' ? '#f2a85c' : '#ff6673'} strokeWidth="1.5" />
        <ellipse cx="12" cy="10" rx="2.2" ry="4.5" fill="#ffd4dc" />
      </svg>
      <div className={styles.bannerText}>{message}</div>
      {probability && <span className={styles.bannerPct}>{probability}</span>}
    </div>
  );
}
