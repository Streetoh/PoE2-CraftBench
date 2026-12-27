import { useEffect, useRef } from 'react';
import type { AltarStageProps } from '../contract';
import styles from './styles.module.css';

export function Act3DoryaniAltarStage({ state, reduced, children }: AltarStageProps) {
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

    const runes = Array.from({ length: count }, (_, i) => ({
      angle: (i / count) * Math.PI * 2,
      radius: 140 + (i % 5) * 44,
      speed: (i % 2 === 0 ? 1 : -1) * (0.0005 + (i % 4) * 0.0002),
      size: 1.8 + (i % 3) * 0.9,
      ruby: i % 2 === 0,
    }));

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      const danger = state === 'illegal-target' || state === 'corrupted';
      for (const r of runes) {
        if (!reduced) r.angle += r.speed;
        const x = cx + Math.cos(r.angle) * r.radius;
        const y = cy + Math.sin(r.angle) * (r.radius * 0.72);
        ctx.save();
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = danger || r.ruby ? '#ff5978' : '#e8b85a';
        ctx.translate(x, y);
        ctx.rotate(r.angle);
        ctx.fillRect(-r.size, -r.size, r.size * 2, r.size * 2);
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
