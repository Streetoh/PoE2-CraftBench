import { useEffect, useRef } from 'react';
import type { AltarStageProps } from '../contract';
import styles from './styles.module.css';

function EmeraldWispCanvas({ reduced, state }: { reduced: boolean; state: AltarStageProps['state'] }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const count = reduced ? 6 : 30;
    let raf = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      canvas.width = parent.clientWidth;
      canvas.height = parent.clientHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const wisps = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: 1.5 + Math.random() * 2.8,
      vy: -0.22 - Math.random() * 0.38,
      sway: 0.4 + Math.random() * 0.7,
      phase: i * 0.9,
      alpha: 0.24 + Math.random() * 0.48,
    }));

    const draw = (t: number) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const danger = state === 'illegal-target' || state === 'corrupted';
      const valid = state === 'valid-target';
      for (const w of wisps) {
        if (!reduced) {
          w.y += w.vy;
          w.x += Math.sin(t * 0.0014 + w.phase) * w.sway * 0.35;
          if (w.y < -10) {
            w.y = canvas.height + 10;
            w.x = Math.random() * canvas.width;
          }
        }
        const grad = ctx.createRadialGradient(w.x, w.y, 0, w.x, w.y, w.r * 3.2);
        if (danger) {
          grad.addColorStop(0, `rgba(255, 118, 98, ${w.alpha})`);
          grad.addColorStop(1, 'rgba(255, 102, 89, 0)');
        } else if (valid) {
          grad.addColorStop(0, `rgba(170, 255, 212, ${w.alpha})`);
          grad.addColorStop(1, 'rgba(79, 224, 155, 0)');
        } else {
          grad.addColorStop(0, `rgba(128, 240, 184, ${w.alpha})`);
          grad.addColorStop(1, 'rgba(40, 130, 86, 0)');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(w.x, w.y, w.r * 3.2, 0, Math.PI * 2);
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

export function RitualAltarStage({ state, reduced, children }: AltarStageProps) {
  return (
    <div className={styles.stage} data-state={state} data-reduced={reduced ? 'true' : 'false'}>
      <div className={styles.freythornHalo} aria-hidden="true" />
      <EmeraldWispCanvas reduced={reduced} state={state} />
      <div className={styles.pedestalWrap}>
        <div className={styles.pedestalContent}>{children}</div>
      </div>
    </div>
  );
}
