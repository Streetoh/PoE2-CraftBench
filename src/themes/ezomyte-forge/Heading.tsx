import type { HeadingProps } from '../contract';
import styles from './styles.module.css';

export function EzomyteHeading({ level, children, className }: HeadingProps) {
  const Tag = `h${level}` as 'h1' | 'h2' | 'h3';
  return (
    <div className={`${styles.headingPlaque} ${className ?? ''}`}>
      <svg width="14" height="14" viewBox="0 0 14 14" className={styles.knotIcon} aria-hidden="true">
        <rect x="2" y="2" width="10" height="10" transform="rotate(45 7 7)" fill="#2d2620" stroke="#f08b36" strokeWidth="1" />
        <circle cx="7" cy="7" r="2" fill="#b4bcc2" />
      </svg>
      <Tag className={styles.heading}>{children}</Tag>
      <svg width="14" height="14" viewBox="0 0 14 14" className={styles.knotIcon} aria-hidden="true">
        <rect x="2" y="2" width="10" height="10" transform="rotate(45 7 7)" fill="#2d2620" stroke="#f08b36" strokeWidth="1" />
        <circle cx="7" cy="7" r="2" fill="#b4bcc2" />
      </svg>
    </div>
  );
}
