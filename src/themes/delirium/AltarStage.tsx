import { useEffect, useRef } from 'react';
import type { AltarStageProps } from '../contract';
import styles from './styles.module.css';

function MirrorShardCanvas({ reduced, state }: { reduced: boolean; state: AltarStageProps['state'] }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const count = reduced ? 6 : 28;
    let raf = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      canvas.width = parent.clientWidth;
      canvas.height = parent.clientHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const shards = Array.from({ length: count }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      size: 2.5 + Math.random() * 5,
      vx: (Math.random() - 0.5) * 0.24,
      vy: -0.14 - Math.random() * 0.28,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.012,
      alpha: 0.14 + Math.random() * 0.36,
    }));

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const danger = state === 'illegal-target' || state === 'corrupted';
      const valid = state === 'valid-target';
      for (const s of shards) {
        if (!reduced) {
          s.x += s.vx;
          s.y += s.vy;
          s.angle += s.spin;
          if (s.y < -10) {
            s.y = canvas.height + 10;
            s.x = Math.random() * canvas.width;
          }
          if (s.x < -10) s.x = canvas.width + 10;
          if (s.x > canvas.width + 10) s.x = -10;
        }
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.angle);
        ctx.globalAlpha = s.alpha;
        ctx.fillStyle = danger ? '#ff5e6c' : valid ? '#8ed6e8' : '#cfd6e6';
        ctx.strokeStyle = danger ? '#ffc2c8' : '#c2a8f0';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(0, -s.size);
        ctx.lineTo(s.size * 0.6, 0);
        ctx.lineTo(-s.size * 0.2, s.size);
        ctx.lineTo(-s.size * 0.55, s.size * 0.15);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      if (!reduced) {
        raf = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [reduced, state]);

  return <canvas ref={ref} className={styles.shardCanvas} aria-hidden="true" />;
}

export function DeliriumAltarStage({ state, reduced, children }: AltarStageProps) {
  return (
    <div className={styles.stage} data-state={state} data-reduced={reduced ? 'true' : 'false'}>
      <div className={styles.mistHalo} aria-hidden="true" />
      <MirrorShardCanvas reduced={reduced} state={state} />
      <div className={styles.pedestalWrap}>
        <div className={styles.pedestalContent}>{children}</div>
      </div>
    </div>
  );
}
