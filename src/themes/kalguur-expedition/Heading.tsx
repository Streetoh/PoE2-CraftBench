import type { HeadingProps } from '../contract';
import styles from './styles.module.css';

export function KalguurHeading({ level, children, className }: HeadingProps) {
  const Tag = `h${level}` as 'h1' | 'h2' | 'h3';
  return (
    <div className={`${styles.headingBronze} ${className ?? ''}`}>
      <svg width="20" height="16" viewBox="0 0 20 16" className={styles.runeCompass} aria-hidden="true">
        <polygon points="10,1 18,8 10,15 2,8" fill="#0d2536" stroke="#e0b26b" strokeWidth="1.3" />
        <polygon points="10,4.2 13.8,8 10,11.8 6.2,8" fill="#87d8ff" />
        <line x1="1" y1="8" x2="19" y2="8" stroke="#57d4be" strokeWidth="0.9" opacity="0.8" />
      </svg>
      <Tag className={styles.heading}>{children}</Tag>
      <svg width="20" height="16" viewBox="0 0 20 16" className={styles.runeCompass} aria-hidden="true">
        <polygon points="10,1 18,8 10,15 2,8" fill="#0d2536" stroke="#e0b26b" strokeWidth="1.3" />
        <polygon points="10,4.2 13.8,8 10,11.8 6.2,8" fill="#87d8ff" />
        <line x1="1" y1="8" x2="19" y2="8" stroke="#57d4be" strokeWidth="0.9" opacity="0.8" />
      </svg>
    </div>
  );
}
