import type { HeadingProps } from '../contract';
import styles from './styles.module.css';

export function ConquerorsHeading({ level, children, className }: HeadingProps) {
  const Tag = `h${level}` as 'h1' | 'h2' | 'h3';
  return (
    <div className={`${styles.headingPlate} ${className ?? ''}`}>
      <svg width="20" height="18" viewBox="0 0 20 18" className={styles.headingShield} aria-hidden="true">
        <path d="M2 2 H18 V9 C18 13.5 14 16 10 17 C6 16 2 13.5 2 9 Z" fill="#8f1b1b" stroke="#d6a45c" strokeWidth="1.3" />
        <path d="M10 4.5 V13.5 M6 8.5 H14" stroke="#f5dfd0" strokeWidth="1.2" />
      </svg>
      <Tag className={styles.heading}>{children}</Tag>
      <svg width="20" height="18" viewBox="0 0 20 18" className={styles.headingShield} aria-hidden="true">
        <path d="M2 2 H18 V9 C18 13.5 14 16 10 17 C6 16 2 13.5 2 9 Z" fill="#8f1b1b" stroke="#d6a45c" strokeWidth="1.3" />
        <path d="M10 4.5 V13.5 M6 8.5 H14" stroke="#f5dfd0" strokeWidth="1.2" />
      </svg>
    </div>
  );
}
