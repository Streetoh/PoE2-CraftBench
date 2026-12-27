import type { HeadingProps } from '../contract';
import styles from './styles.module.css';

export function Act5LumeriusHeading({ level, children, className }: HeadingProps) {
  const Tag = `h${level}` as 'h1' | 'h2' | 'h3';
  return (
    <div className={`${styles.headingWrap} ${className ?? ''}`}>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M8 1 V15 M2 8 H14" stroke="#e8c468" strokeWidth="1.6" />
        <circle cx="8" cy="8" r="2.5" fill="#1a1624" stroke="#b596ff" strokeWidth="1.2" />
      </svg>
      <Tag className={styles.heading}>{children}</Tag>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M8 1 V15 M2 8 H14" stroke="#e8c468" strokeWidth="1.6" />
        <circle cx="8" cy="8" r="2.5" fill="#1a1624" stroke="#b596ff" strokeWidth="1.2" />
      </svg>
    </div>
  );
}
