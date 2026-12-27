import type { HeadingProps } from '../contract';
import styles from './styles.module.css';

export function Act2JamanraHeading({ level, children, className }: HeadingProps) {
  const Tag = `h${level}` as 'h1' | 'h2' | 'h3';
  return (
    <div className={`${styles.headingWrap} ${className ?? ''}`}>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <polygon points="9,1 3,9 8,9 7,15 13,7 8,7" fill="#8aaeff" stroke="#e8b366" strokeWidth="0.8" />
      </svg>
      <Tag className={styles.heading}>{children}</Tag>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <polygon points="9,1 3,9 8,9 7,15 13,7 8,7" fill="#8aaeff" stroke="#e8b366" strokeWidth="0.8" />
      </svg>
    </div>
  );
}
