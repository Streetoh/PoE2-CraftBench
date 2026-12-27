import type { PanelFrameProps } from '../contract';
import styles from './styles.module.css';

export function PanelFrame({ region, children, className }: PanelFrameProps) {
  return (
    <div className={`${styles.panel} ${styles[`region_${region}`] || ''} ${className || ''}`}>
      {children}
    </div>
  );
}
