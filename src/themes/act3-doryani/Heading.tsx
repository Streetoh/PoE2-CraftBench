import type { HeadingProps } from '../contract';
import styles from './styles.module.css';

export function Act3DoryaniHeading({ level, children, className }: HeadingProps) {
  const Tag = `h${level}` as 'h1' | 'h2' | 'h3';
  return (
    <div className={`${styles.headingWrap} ${className ?? ''}`}>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <polygon points="8,1 15,8 8,15 1,8" fill="#2a1419" stroke="#e8b85a" strokeWidth="1.2" />
        <circle cx="8" cy="8" r="2.5" fill="#ff5978" />
      </svg>
      <Tag className={styles.heading}>{children}</Tag>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <polygon points="8,1 15,8 8,15 1,8" fill="#2a1419" stroke="#e8b85a" strokeWidth="1.2" />
        <circle cx="8" cy="8" r="2.5" fill="#ff5978" />
      </svg>
    </div>
  );
}
