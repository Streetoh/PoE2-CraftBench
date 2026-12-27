import type { HeadingProps } from '../contract';
import styles from './styles.module.css';

export function SekhemaHeading({ level, children, className }: HeadingProps) {
  const Tag = `h${level}` as 'h1' | 'h2' | 'h3';
  return (
    <div className={`${styles.headingArch} ${className ?? ''}`}>
      <div className={styles.friezeRow} aria-hidden="true">
        <span className={styles.friezeLine} />
        <span className={styles.friezePip} />
        <span className={styles.friezePipWater} />
        <span className={styles.friezePip} />
        <span className={styles.friezeLine} />
      </div>
      <Tag className={styles.heading}>{children}</Tag>
    </div>
  );
}
