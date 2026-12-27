import { useEffect, useRef } from 'react';
import type { AltarStageProps } from '../contract';
import styles from './styles.module.css';

export function Act4TavakaiAltarStage({ state, reduced, children }: AltarStageProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const count = reduced ? 6 : 36;
    let raf = 0;
    const resize = () => {
      if (!canvas.parentElement) return;
      canvas.width = canvas.parentElement.clientWidth;
      canvas.height = canvas.parentElement.clientHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const embers = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * 0.4,
      vy: -0.22 - Math.random() * 0.4,
      r: 1.4 + Math.random() * 2.1,
      magma: i % 3 === 0,
    }));

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const danger = state === 'illegal-target' || state === 'corrupted';
      for (const e of embers) {
        if (!reduced) {
          e.x += e.vx;
          e.y += e.vy;
          if (e.y < -6) {
            e.y = canvas.height + 6;
            e.x = Math.random() * canvas.width;
          }
        }
        ctx.save();
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = danger || e.magma ? '#ff7a45' : '#5be0a2';
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      if (!reduced) raf = requestAnimationFrame(draw);
    };
    draw();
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
