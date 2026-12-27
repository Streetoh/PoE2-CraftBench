import type { HeadingProps } from '../contract';
import styles from './styles.module.css';

export function DeliriumHeading({ level, children, className }: HeadingProps) {
  const Tag = `h${level}` as 'h1' | 'h2' | 'h3';
  return (
    <div className={`${styles.headingGlass} ${className ?? ''}`}>
      <svg width="14" height="16" viewBox="0 0 14 16" className={styles.prismIcon} aria-hidden="true">
        <polygon points="7,1 13,8 7,15 1,8" fill="#1e222b" stroke="#cfd6e6" strokeWidth="1" />
        <line x1="7" y1="1" x2="7" y2="15" stroke="#c2a8f0" strokeWidth="0.9" opacity="0.85" />
      </svg>
      <Tag className={styles.heading}>{children}</Tag>
      <svg width="14" height="16" viewBox="0 0 14 16" className={styles.prismIcon} aria-hidden="true">
        <polygon points="7,1 13,8 7,15 1,8" fill="#1e222b" stroke="#cfd6e6" strokeWidth="1" />
        <line x1="7" y1="1" x2="7" y2="15" stroke="#c2a8f0" strokeWidth="0.9" opacity="0.85" />
      </svg>
    </div>
  );
}
