import { useEffect, useRef } from 'react';
import type { AltarStageProps } from '../contract';
import styles from './styles.module.css';

export function Act2JamanraAltarStage({ state, reduced, children }: AltarStageProps) {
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

    const motes = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx: 0.28 + Math.random() * 0.45,
      vy: (Math.random() - 0.5) * 0.25,
      r: 1.2 + Math.random() * 1.9,
      spark: i % 4 === 0,
    }));

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const danger = state === 'illegal-target' || state === 'corrupted';
      for (const m of motes) {
        if (!reduced) {
          m.x += m.vx;
          m.y += m.vy;
          if (m.x > canvas.width + 8) m.x = -6;
          if (m.y < -6) m.y = canvas.height + 6;
          if (m.y > canvas.height + 6) m.y = -6;
        }
        ctx.save();
        ctx.globalAlpha = m.spark ? 0.7 : 0.4;
        ctx.fillStyle = danger ? '#ff6b5c' : m.spark ? '#8aaeff' : '#e8b366';
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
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
