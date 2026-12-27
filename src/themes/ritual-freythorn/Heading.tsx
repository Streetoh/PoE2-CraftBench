import type { HeadingProps } from '../contract';
import styles from './styles.module.css';

export function RitualHeading({ level, children, className }: HeadingProps) {
  const Tag = `h${level}` as 'h1' | 'h2' | 'h3';
  return (
    <div className={`${styles.headingStone} ${className ?? ''}`}>
      <svg width="16" height="16" viewBox="0 0 16 16" className={styles.antlerGlyph} aria-hidden="true">
        <path d="M8 14 C8 10 5 8 3 4 M8 14 C8 10 11 8 13 4 M5.5 8 L2.5 9 M10.5 8 L13.5 9" fill="none" stroke="#dfd8c2" strokeWidth="1.2" strokeLinecap="round" />
        <circle cx="8" cy="6" r="2" fill="#4fe09b" />
      </svg>
      <Tag className={styles.heading}>{children}</Tag>
      <svg width="16" height="16" viewBox="0 0 16 16" className={styles.antlerGlyph} aria-hidden="true">
        <path d="M8 14 C8 10 5 8 3 4 M8 14 C8 10 11 8 13 4 M5.5 8 L2.5 9 M10.5 8 L13.5 9" fill="none" stroke="#dfd8c2" strokeWidth="1.2" strokeLinecap="round" />
        <circle cx="8" cy="6" r="2" fill="#4fe09b" />
      </svg>
    </div>
  );
}
