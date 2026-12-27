import type { CSSProperties } from 'react';
import type { PanelFrameProps } from '../contract';
import { getThemeFrameUrl } from '../frame-assets';
import styles from './ornamentalFrame.module.css';

interface OrnamentalFrameOverlayProps {
  themeId: string;
  region: PanelFrameProps['region'];
}

const CORNERS = ['tl', 'tr', 'bl', 'br'] as const;

/**
 * Layer 0 (z-index: 0): Renders the diffused outer ambient halo strictly BEHIND
 * the panel's dark surface (`isolation: isolate`). Because `filter: blur(20px)` is
 * applied on the unclipped wrapper (`overflow: visible`) OUTSIDE the perimeter mask,
 * the glow decays organically to 0% over `stage.jpeg` with zero hard rectangular cuts,
 * while the opaque panel surface completely blocks any inward bleed over text.
 */
export function OrnamentalOuterHalo({ themeId, region }: OrnamentalFrameOverlayProps) {
  const isTop = region === 'top';
  const themeFxClass = styles[`fx_${themeId.replace(/-/g, '_')}`] ?? '';

  return (
    <div
      className={`${styles.outerHaloBlurWrap} ${isTop ? styles.outerHaloTop : styles.outerHaloSide} ${themeFxClass}`}
      data-outer-halo={themeId}
      data-frame-region={region}
      aria-hidden="true"
    >
      <div className={styles.outerHaloMask}>
        <div className={styles.outerSweep} />
      </div>
    </div>
  );
}

/**
 * Layer 3 (z-index: 6/7): Renders the 9-slice HD PNG ornamental border (`frame.png`)
 * plus a GPU-composited perimeter rail sheen and 4 independently animated corner
 * crystal/emblem nodes (`pointer-events: none`, zero interior overlap).
 * Pauses automatically when Performance Mode (`html[data-reduced="true"]`) or
 * `prefers-reduced-motion: reduce` is active.
 */
export function OrnamentalFrameOverlay({ themeId, region }: OrnamentalFrameOverlayProps) {
  const frameUrl = getThemeFrameUrl(themeId);
  const isTop = region === 'top';
  const themeFxClass = styles[`fx_${themeId.replace(/-/g, '_')}`] ?? '';

  const nineSliceStyle: CSSProperties | undefined = frameUrl
    ? {
        borderImageSource: `url("${frameUrl}")`,
      }
    : undefined;

  return (
    <>
      {frameUrl && (
        <div
          className={`${styles.frameNineSlice} ${isTop ? styles.frameTop : styles.frameSide}`}
          style={nineSliceStyle}
          data-frame-overlay={themeId}
          data-frame-region={region}
          aria-hidden="true"
        />
      )}

      <div
        className={`${styles.fxHost} ${isTop ? styles.fxTop : styles.fxSide} ${themeFxClass}`}
        data-border-fx={themeId}
        aria-hidden="true"
      >
        {/* Crisp rail sheen along the frame perimeter */}
        <div className={styles.edgeRing}>
          <div className={styles.edgeSweep} />
          <div className={styles.edgePulse} />
        </div>

        {/* 4 independently timed/animated corner crystal & emblem nodes */}
        {CORNERS.map((pos) => (
          <span key={pos} className={`${styles.cornerNode} ${styles[`c_${pos}`]}`} />
        ))}
      </div>
    </>
  );
}
