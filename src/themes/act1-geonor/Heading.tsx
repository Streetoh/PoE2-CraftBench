import type { HeadingProps } from '../contract';
import styles from './styles.module.css';

export function Act1GeonorHeading({ level, children, className }: HeadingProps) {
  const Tag = `h${level}` as 'h1' | 'h2' | 'h3';
  return (
    <div className={`${styles.headingWrap} ${className ?? ''}`}>
      <svg width="18" height="16" viewBox="0 0 18 16" aria-hidden="true">
        <polygon points="9,1 16,5 13,15 5,15 2,5" fill="#101826" stroke="#96ccf0" strokeWidth="1.2" />
        <circle cx="9" cy="8" r="2.2" fill="#f25566" />
      </svg>
      <Tag className={styles.heading}>{children}</Tag>
      <svg width="18" height="16" viewBox="0 0 18 16" aria-hidden="true">
        <polygon points="9,1 16,5 13,15 5,15 2,5" fill="#101826" stroke="#96ccf0" strokeWidth="1.2" />
        <circle cx="9" cy="8" r="2.2" fill="#f25566" />
      </svg>
    </div>
  );
}
