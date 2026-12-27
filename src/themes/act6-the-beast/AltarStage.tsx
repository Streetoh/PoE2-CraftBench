import { useEffect, useRef } from 'react';
import type { AltarStageProps } from '../contract';
import styles from './styles.module.css';

export function Act6TheBeastAltarStage({ state, reduced, children }: AltarStageProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const count = reduced ? 6 : 38;
    let raf = 0;
    const resize = () => {
      if (!canvas.parentElement) return;
      canvas.width = canvas.parentElement.clientWidth;
      canvas.height = canvas.parentElement.clientHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const spores = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * 0.35,
      vy: -0.15 - Math.random() * 0.32,
      r: 1.4 + Math.random() * 2.2,
      amethyst: i % 3 === 0,
      phase: i * 0.8,
    }));

    const draw = (t: number) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const danger = state === 'illegal-target' || state === 'corrupted';
      for (const s of spores) {
        if (!reduced) {
          s.x += s.vx + Math.sin(t * 0.0015 + s.phase) * 0.25;
          s.y += s.vy;
          if (s.y < -8) {
            s.y = canvas.height + 6;
            s.x = Math.random() * canvas.width;
          }
        }
        const pulse = reduced ? 1 : 0.65 + 0.35 * Math.sin(t * 0.003 + s.phase);
        ctx.save();
        ctx.globalAlpha = 0.55 * pulse;
        ctx.fillStyle = danger ? '#ff6673' : s.amethyst ? '#c494ff' : '#f0708b';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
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
