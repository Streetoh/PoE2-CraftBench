import { useEffect, useRef } from 'react';
import type { AltarStageProps } from '../contract';
import styles from './styles.module.css';

interface AzmeriWisp {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  phase: number;
  hueIdx: 0 | 1 | 2;
  alpha: number;
}

const WISP_RGB = ['240, 185, 77', '92, 194, 255', '198, 126, 255'] as const;

function AzmerianWispCanvas({ reduced, state }: { reduced: boolean; state: AltarStageProps['state'] }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const count = reduced ? 6 : 36;
    let raf = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      canvas.width = parent.clientWidth;
      canvas.height = parent.clientHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const wisps: AzmeriWisp[] = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * 0.45,
      vy: -0.18 - Math.random() * 0.36,
      r: i < 6 ? 3.2 + Math.random() * 2.2 : 1.3 + Math.random() * 1.8,
      phase: i * 0.85,
      hueIdx: (i % 3) as 0 | 1 | 2,
      alpha: i < 6 ? 0.62 : 0.3 + Math.random() * 0.45,
    }));

    const draw = (t: number) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const danger = state === 'illegal-target' || state === 'corrupted';
      const valid = state === 'valid-target' || state === 'applying';

      for (const w of wisps) {
        if (!reduced) {
          w.x += w.vx + Math.sin(t * 0.0014 + w.phase) * 0.38;
          w.y += w.vy + Math.cos(t * 0.0011 + w.phase) * 0.14;
          if (w.y < -12) {
            w.y = canvas.height + 10;
            w.x = Math.random() * canvas.width;
          }
          if (w.x < -12) w.x = canvas.width + 12;
          if (w.x > canvas.width + 12) w.x = -12;
        }
        const rgb = danger ? '255, 110, 110' : WISP_RGB[w.hueIdx];
        const pulse = reduced ? 1 : 0.72 + 0.28 * Math.sin(t * 0.003 + w.phase);
        const radius = w.r * (valid ? 1.25 : 1);

        // Soft luminous wisp aura
        const grad = ctx.createRadialGradient(w.x, w.y, 0.5, w.x, w.y, radius * 4.2);
        grad.addColorStop(0, `rgba(255, 255, 255, ${w.alpha * pulse})`);
        grad.addColorStop(0.35, `rgba(${rgb}, ${w.alpha * 0.85 * pulse})`);
        grad.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(w.x, w.y, radius * 4.2, 0, Math.PI * 2);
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

  return <canvas ref={ref} className={styles.wispCanvas} aria-hidden="true" />;
}

export function HuntAltarStage({ state, reduced, children }: AltarStageProps) {
  return (
    <div className={styles.stage} data-state={state} data-reduced={reduced ? 'true' : 'false'}>
      <div className={styles.huntHalo} aria-hidden="true" />
      <AzmerianWispCanvas reduced={reduced} state={state} />
      <div className={styles.pedestalWrap}>
        <div className={styles.pedestalContent}>{children}</div>
      </div>
    </div>
  );
}
