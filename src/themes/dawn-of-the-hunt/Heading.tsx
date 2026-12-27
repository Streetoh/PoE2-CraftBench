import type { HeadingProps } from '../contract';
import styles from './styles.module.css';

export function HuntHeading({ level, children, className }: HeadingProps) {
  const Tag = `h${level}` as 'h1' | 'h2' | 'h3';
  return (
    <div className={`${styles.headingStrap} ${className ?? ''}`}>
      <svg width="24" height="14" viewBox="0 0 24 14" className={styles.spearFinial} aria-hidden="true">
        <polygon points="1,7 11,2 15,7 11,12" fill="#22334d" stroke="#d8e5f2" strokeWidth="1.2" />
        <line x1="15" y1="7" x2="23" y2="7" stroke="#f0b94d" strokeWidth="1.2" />
        <circle cx="10.5" cy="7" r="1.6" fill="#5cc2ff" />
      </svg>
      <Tag className={styles.heading}>{children}</Tag>
      <svg width="24" height="14" viewBox="0 0 24 14" className={styles.spearFinial} aria-hidden="true">
        <polygon points="23,7 13,2 9,7 13,12" fill="#22334d" stroke="#d8e5f2" strokeWidth="1.2" />
        <line x1="9" y1="7" x2="1" y2="7" stroke="#c67eff" strokeWidth="1.2" />
        <circle cx="13.5" cy="7" r="1.6" fill="#f0b94d" />
      </svg>
    </div>
  );
}
