import type { HeadingProps } from '../contract';
import styles from './styles.module.css';

export function Act4TavakaiHeading({ level, children, className }: HeadingProps) {
  const Tag = `h${level}` as 'h1' | 'h2' | 'h3';
  return (
    <div className={`${styles.headingWrap} ${className ?? ''}`}>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M8 1 L14 6 L12 15 L4 15 L2 6 Z" fill="#132920" stroke="#5be0a2" strokeWidth="1.2" />
        <circle cx="8" cy="8.5" r="2.2" fill="#ff7a45" />
      </svg>
      <Tag className={styles.heading}>{children}</Tag>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M8 1 L14 6 L12 15 L4 15 L2 6 Z" fill="#132920" stroke="#5be0a2" strokeWidth="1.2" />
        <circle cx="8" cy="8.5" r="2.2" fill="#ff7a45" />
      </svg>
    </div>
  );
}
