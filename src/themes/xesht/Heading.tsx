import type { HeadingProps } from '../contract';
import styles from './styles.module.css';

export function XeshtHeading({ level, children, className }: HeadingProps) {
  const Tag = `h${level}` as 'h1' | 'h2' | 'h3';
  return (
    <div className={`${styles.headingPrism} ${className ?? ''}`}>
      <svg width="24" height="16" viewBox="0 0 24 16" className={styles.splinterGlyph} aria-hidden="true">
        <polygon points="1,8 10,2 22,8 10,14" fill="#2a1145" stroke="#eab8ff" strokeWidth="1.2" />
        <polygon points="6,8 11,4.5 17,8 11,11.5" fill="#cc7eff" opacity="0.85" />
        <line x1="10" y1="2" x2="10" y2="14" stroke="#f5e0ff" strokeWidth="0.9" opacity="0.7" />
      </svg>
      <Tag className={styles.heading}>{children}</Tag>
      <svg width="24" height="16" viewBox="0 0 24 16" className={styles.splinterGlyph} aria-hidden="true">
        <polygon points="23,8 14,2 2,8 14,14" fill="#2a1145" stroke="#eab8ff" strokeWidth="1.2" />
        <polygon points="18,8 13,4.5 7,8 13,11.5" fill="#cc7eff" opacity="0.85" />
        <line x1="14" y1="2" x2="14" y2="14" stroke="#f5e0ff" strokeWidth="0.9" opacity="0.7" />
      </svg>
    </div>
  );
}
