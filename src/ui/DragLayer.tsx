import { useEffect, useRef, type ComponentType } from 'react';
import { assetUrl } from '../lib/data/repository';
import type { DragTrailProps } from '../themes/contract';

export interface ActiveDragVisual {
  icon: string;
  remoteIcon?: string;
  badge?: string;
  badgeColor?: string;
}

interface DragLayerProps {
  activeVisual: ActiveDragVisual | null;
  getPointer: () => { x: number; y: number };
  tone: 'neutral' | 'valid' | 'danger';
  reduced: boolean;
  DragTrail: ComponentType<DragTrailProps>;
}

/**
 * Renders the floating official sprite following the cursor via direct transform
 * (zero React re-renders per pointermove) plus the active theme's DragTrail.
 */
export function DragLayer({ activeVisual, getPointer, tone, reduced, DragTrail }: DragLayerProps) {
  const ghostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!activeVisual) return;
    let raf = 0;
    const loop = () => {
      const el = ghostRef.current;
      if (el) {
        const p = getPointer();
        el.style.transform = `translate3d(${p.x - 24}px, ${p.y - 24}px, 0)`;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [activeVisual, getPointer]);

  if (!activeVisual) return null;

  return (
    <>
      <DragTrail getPointer={getPointer} active tone={tone} reduced={reduced} />
      <div
        ref={ghostRef}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: 48,
          height: 48,
          pointerEvents: 'none',
          zIndex: 1000,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          filter:
            tone === 'danger'
              ? 'drop-shadow(0 0 12px rgba(255,90,74,0.9))'
              : tone === 'valid'
              ? 'drop-shadow(0 0 12px rgba(95,211,192,0.85))'
              : 'drop-shadow(0 4px 10px rgba(0,0,0,0.75))',
        }}
        aria-hidden="true"
      >
        <img
          src={assetUrl(activeVisual.icon)}
          alt=""
          style={{ width: 42, height: 42, objectFit: 'contain' }}
        />
        {activeVisual.badge && (
          <span
            style={{
              position: 'absolute',
              right: 0,
              bottom: 0,
              fontSize: 10,
              fontWeight: 700,
              padding: '0 4px',
              background: activeVisual.badgeColor ?? '#d4a843',
              color: '#0b0a09',
              borderRadius: 2,
            }}
          >
            {activeVisual.badge}
          </span>
        )}
      </div>
    </>
  );
}
