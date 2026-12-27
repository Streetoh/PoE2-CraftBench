import type { PanelFrameProps } from '../contract';
import { OrnamentalFrameOverlay, OrnamentalOuterHalo } from '../shared/OrnamentalFrameOverlay';
import styles from './styles.module.css';

export function KalguurPanelFrame({ region, children, className }: PanelFrameProps) {
  return (
    <div
      className={`${styles.panel} ${styles[`region_${region}`] ?? ''} ${className ?? ''}`}
      data-region={region}
    >
      <OrnamentalOuterHalo themeId="kalguur-expedition" region={region} />
      <div className={styles.panelSurface} aria-hidden="true" />
      <div className={styles.panelContent}>{children}</div>
      <OrnamentalFrameOverlay themeId="kalguur-expedition" region={region} />
    </div>
  );
}
