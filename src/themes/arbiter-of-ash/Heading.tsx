import type { HeadingProps } from '../contract';
import styles from './styles.module.css';

export function ArbiterHeading({ level, children, className }: HeadingProps) {
  const Tag = `h${level}` as 'h1' | 'h2' | 'h3';
  return (
    <div className={`${styles.headingPlate} ${className ?? ''}`}>
      <span className={styles.chevronLeft} aria-hidden="true" />
      <Tag className={styles.heading}>{children}</Tag>
      <span className={styles.chevronRight} aria-hidden="true" />
    </div>
  );
}
