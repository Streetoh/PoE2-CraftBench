import { useEffect, useRef } from 'react';
import type { AltarStageProps } from '../contract';
import styles from './styles.module.css';

interface BrazierEmber {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  phase: number;
  brass: boolean;
}

function BrazierCanvas({ reduced, state }: { reduced: boolean; state: AltarStageProps['state'] }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const count = reduced ? 6 : 38;
    let raf = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      canvas.width = parent.clientWidth;
      canvas.height = parent.clientHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const embers: BrazierEmber[] = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * 0.35,
      vy: -0.28 - Math.random() * 0.65,
      r: 1.1 + Math.random() * 2.1,
      alpha: 0.28 + Math.random() * 0.56,
      phase: i * 0.6,
      brass: i % 3 === 0,
    }));

    const draw = (t: number) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const hot = state === 'valid-target' || state === 'applying';
      const danger = state === 'illegal-target' || state === 'corrupted';

      for (const e of embers) {
        if (!reduced) {
          e.x += e.vx + Math.sin(t * 0.0018 + e.phase) * 0.22;
          e.y += e.vy * (hot ? 1.45 : 1);
          if (e.y < -8) {
            e.y = canvas.height + 6;
            e.x = canvas.width * 0.15 + Math.random() * canvas.width * 0.7;
          }
        }
        const flicker = reduced ? 1 : 0.72 + 0.28 * Math.sin(t * 0.0045 + e.phase);
        ctx.fillStyle = danger
          ? `rgba(255, 76, 68, ${e.alpha * flicker})`
          : e.brass
          ? `rgba(240, 178, 72, ${e.alpha * flicker})`
          : `rgba(235, 103, 77, ${Math.min(1, e.alpha * (hot ? 1.3 : 1) * flicker)})`;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r * (hot ? 1.18 : 1), 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reduced) {
        raf = requestAnimationFrame(draw);
      }
    };

    draw(0);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [reduced, state]);

  return <canvas ref={ref} className={styles.brazierCanvas} aria-hidden="true" />;
}

export function ConquerorsAltarStage({ state, reduced, children }: AltarStageProps) {
  return (
    <div className={styles.stage} data-state={state} data-reduced={reduced ? 'true' : 'false'}>
      <div className={styles.brazierHalo} aria-hidden="true" />
      <BrazierCanvas reduced={reduced} state={state} />
      <div className={styles.pedestalWrap}>
        <div className={styles.pedestalContent}>{children}</div>
      </div>
    </div>
  );
}
