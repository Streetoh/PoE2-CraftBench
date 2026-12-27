import type { HeadingProps } from '../contract';
import styles from './styles.module.css';

export function VaalHeading({ level, children, className }: HeadingProps) {
  const Tag = `h${level}` as 'h1' | 'h2' | 'h3';
  return (
    <div className={`${styles.headingCartouche} ${className ?? ''}`}>
      <span className={styles.headingJadePip} aria-hidden="true" />
      <Tag className={styles.heading}>{children}</Tag>
      <span className={styles.headingJadePip} aria-hidden="true" />
    </div>
  );
}
