import type { HeadingProps } from '../contract';
import styles from './styles.module.css';

export function Heading({ level, children, className }: HeadingProps) {
  const Tag = (`h${level}` as 'h1' | 'h2' | 'h3');
  return <Tag className={`${styles.heading} ${className || ''}`}>{children}</Tag>;
}
