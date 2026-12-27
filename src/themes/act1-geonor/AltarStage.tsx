import { useEffect, useRef } from 'react';
import type { AltarStageProps } from '../contract';
import styles from './styles.module.css';

export function Act1GeonorAltarStage({ state, reduced, children }: AltarStageProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const count = reduced ? 6 : 34;
    let raf = 0;
    const resize = () => {
      if (!canvas.parentElement) return;
      canvas.width = canvas.parentElement.clientWidth;
      canvas.height = canvas.parentElement.clientHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const flakes = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * 0.35,
      vy: 0.18 + Math.random() * 0.34,
      r: 1.3 + Math.random() * 2,
      crimson: i % 3 === 0,
      phase: i * 0.65,
    }));

    const draw = (t: number) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const danger = state === 'illegal-target' || state === 'corrupted';
      for (const f of flakes) {
        if (!reduced) {
          f.x += f.vx + Math.sin(t * 0.0012 + f.phase) * 0.22;
          f.y += f.crimson ? -f.vy : f.vy;
          if (f.y > canvas.height + 6) f.y = -6;
          if (f.y < -6) f.y = canvas.height + 6;
        }
        ctx.save();
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = danger || f.crimson ? '#f25566' : '#96ccf0';
        ctx.translate(f.x, f.y);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-f.r / 2, -f.r / 2, f.r, f.r);
        ctx.restore();
      }
      if (!reduced) raf = requestAnimationFrame(draw);
    };
    draw(0);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [reduced, state]);

  return (
    <div className={styles.stage} data-state={state} data-reduced={reduced ? 'true' : 'false'}>
      <div className={styles.halo} aria-hidden="true" />
      <canvas ref={ref} className={styles.canvas} aria-hidden="true" />
      <div className={styles.pedestal}>{children}</div>
    </div>
  );
}
