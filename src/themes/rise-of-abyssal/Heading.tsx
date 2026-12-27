import type { HeadingProps } from '../contract';
import styles from './styles.module.css';

export function AbyssalHeading({ level, children, className }: HeadingProps) {
  const Tag = `h${level}` as 'h1' | 'h2' | 'h3';
  return (
    <div className={`${styles.headingSlab} ${className ?? ''}`}>
      <svg width="24" height="16" viewBox="0 0 24 16" className={styles.headingSigil} aria-hidden="true">
        <path d="M1 8 L7 3 H16 L23 8 L16 13 H7 Z" fill="#0b1d0d" stroke="#cfc0a5" strokeWidth="1.15" />
        <path d="M5 8 C8 4.5 15 4.5 19 8 C15 11.5 8 11.5 5 8 Z" fill="#163b19" stroke="#63e86f" strokeWidth="1.1" />
        <circle cx="12" cy="8" r="2.3" fill="#63e86f" />
        <ellipse cx="12" cy="8" rx="0.7" ry="2.1" fill="#050d06" />
      </svg>
      <Tag className={styles.heading}>{children}</Tag>
      <svg width="24" height="16" viewBox="0 0 24 16" className={styles.headingSigil} aria-hidden="true">
        <path d="M1 8 L7 3 H16 L23 8 L16 13 H7 Z" fill="#0b1d0d" stroke="#cfc0a5" strokeWidth="1.15" />
        <path d="M5 8 C8 4.5 15 4.5 19 8 C15 11.5 8 11.5 5 8 Z" fill="#163b19" stroke="#63e86f" strokeWidth="1.1" />
        <circle cx="12" cy="8" r="2.3" fill="#63e86f" />
        <ellipse cx="12" cy="8" rx="0.7" ry="2.1" fill="#050d06" />
      </svg>
    </div>
  );
}
