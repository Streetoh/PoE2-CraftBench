import type { HeadingProps } from '../contract';
import styles from './styles.module.css';

export function BioHeading({ level, children, className }: HeadingProps) {
  const Tag = `h${level}` as 'h1' | 'h2' | 'h3';
  return (
    <div className={`${styles.headingRidge} ${className ?? ''}`}>
      <svg width="22" height="16" viewBox="0 0 22 16" className={styles.headingPipSvg} aria-hidden="true">
        <path d="M1 8 C5 2 11 2 20 8 C11 14 5 14 1 8 Z" fill="#2d1019" stroke="#e84c63" strokeWidth="1.3" />
        <path d="M3 8 C7 4.5 11 4.5 17 8" fill="none" stroke="#dec6bc" strokeWidth="0.9" opacity="0.7" />
        <circle cx="9.5" cy="8" r="2.4" fill="#b583f5" stroke="#ff7a8a" strokeWidth="0.8" />
      </svg>
      <Tag className={styles.heading}>{children}</Tag>
      <svg width="22" height="16" viewBox="0 0 22 16" className={styles.headingPipSvg} aria-hidden="true">
        <path d="M21 8 C17 2 11 2 2 8 C11 14 17 14 21 8 Z" fill="#2d1019" stroke="#e84c63" strokeWidth="1.3" />
        <path d="M19 8 C15 4.5 11 4.5 5 8" fill="none" stroke="#dec6bc" strokeWidth="0.9" opacity="0.7" />
        <circle cx="12.5" cy="8" r="2.4" fill="#b583f5" stroke="#ff7a8a" strokeWidth="0.8" />
      </svg>
    </div>
  );
}
