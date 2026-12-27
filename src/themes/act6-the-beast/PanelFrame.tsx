import type { PanelFrameProps } from '../contract';
import { OrnamentalFrameOverlay, OrnamentalOuterHalo } from '../shared/OrnamentalFrameOverlay';
import styles from './styles.module.css';

export function Act6TheBeastPanelFrame({ region, children, className }: PanelFrameProps) {
  return (
    <div
      className={`${styles.panel} ${styles[`region_${region}`] ?? ''} ${className ?? ''}`}
      data-region={region}
    >
      <OrnamentalOuterHalo themeId="act6-the-beast" region={region} />
      <div className={styles.panelSurface} aria-hidden="true" />
      <div className={styles.panelContent}>{children}</div>
      <OrnamentalFrameOverlay themeId="act6-the-beast" region={region} />
    </div>
  );
}
