import type { DangerBannerProps } from '../contract';
import styles from './styles.module.css';

export function EzomyteDangerBanner({ tone, message, probability }: DangerBannerProps) {
  return (
    <div className={styles.banner} data-tone={tone} role="alert">
      <svg className={styles.bannerGlyph} width="24" height="22" viewBox="0 0 24 22" aria-hidden="true">
        <path
          d="M12 2 C15 7 20 9 19 15 C18 18.5 15 20 12 20 C9 20 6 18.5 5 15 C4 9 9 7 12 2 Z"
          fill="#26140c"
          stroke={tone === 'illegal' ? '#f5b642' : '#ff604a'}
          strokeWidth="1.4"
        />
        <path d="M12 8 C14 11 15 13 14.5 16 C14 17.5 13 18 12 18 C11 18 10 17.5 9.5 16 C9 13 10 11 12 8 Z" fill="#f08b36" />
      </svg>
      <div className={styles.bannerText}>{message}</div>
      {probability && <span className={styles.bannerPct}>{probability}</span>}
    </div>
  );
}
