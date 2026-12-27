import type { HeadingProps } from '../contract';
import styles from './styles.module.css';

export function Act6TheBeastHeading({ level, children, className }: HeadingProps) {
  const Tag = `h${level}` as 'h1' | 'h2' | 'h3';
  return (
    <div className={`${styles.headingWrap} ${className ?? ''}`}>
      <svg width="18" height="14" viewBox="0 0 18 14" aria-hidden="true">
        <path d="M1 7 Q9 1 17 7 Q9 13 1 7 Z" fill="#2a111d" stroke="#f0708b" strokeWidth="1.2" />
        <ellipse cx="9" cy="7" rx="1.6" ry="3.2" fill="#c494ff" />
      </svg>
      <Tag className={styles.heading}>{children}</Tag>
      <svg width="18" height="14" viewBox="0 0 18 14" aria-hidden="true">
        <path d="M1 7 Q9 1 17 7 Q9 13 1 7 Z" fill="#2a111d" stroke="#f0708b" strokeWidth="1.2" />
        <ellipse cx="9" cy="7" rx="1.6" ry="3.2" fill="#c494ff" />
      </svg>
    </div>
  );
}
