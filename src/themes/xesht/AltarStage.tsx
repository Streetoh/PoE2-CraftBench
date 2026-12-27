import { useEffect, useRef } from 'react';
import type { AltarStageProps } from '../contract';
import styles from './styles.module.css';

interface RiftShard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  alpha: number;
  phase: number;
}

function BreachRiftCanvas({ reduced, state }: { reduced: boolean; state: AltarStageProps['state'] }) {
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

    const shards: RiftShard[] = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * 0.34,
      vy: -0.18 - Math.random() * 0.4,
      size: 2.2 + Math.random() * 4,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.02,
      alpha: 0.25 + Math.random() * 0.52,
      phase: i * 0.72,
    }));

    const draw = (t: number) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const danger = state === 'illegal-target' || state === 'corrupted';
      const active = state === 'valid-target' || state === 'applying';

      for (const s of shards) {
        if (!reduced) {
          s.x += s.vx + Math.sin(t * 0.0014 + s.phase) * 0.22;
          s.y += s.vy * (active ? 1.35 : 1);
          s.rot += s.vrot;
          if (s.y < -12) {
            s.y = canvas.height + 10;
            s.x = Math.random() * canvas.width;
          }
          if (s.x < -12) s.x = canvas.width + 12;
          if (s.x > canvas.width + 12) s.x = -12;
        }
        const pulse = reduced ? 1 : 0.72 + 0.28 * Math.sin(t * 0.003 + s.phase);
        ctx.save();
        ctx.globalAlpha = s.alpha * pulse;
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rot);
        ctx.fillStyle = danger ? '#ff6b8b' : active ? '#eab8ff' : '#cc7eff';
        ctx.beginPath();
        ctx.moveTo(0, -s.size);
        ctx.lineTo(s.size * 0.5, 0);
        ctx.lineTo(0, s.size);
        ctx.lineTo(-s.size * 0.5, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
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

  return <canvas ref={ref} className={styles.riftCanvas} aria-hidden="true" />;
}

export function XeshtAltarStage({ state, reduced, children }: AltarStageProps) {
  return (
    <div className={styles.stage} data-state={state} data-reduced={reduced ? 'true' : 'false'}>
      <div className={styles.breachHalo} aria-hidden="true" />
      <BreachRiftCanvas reduced={reduced} state={state} />
      <div className={styles.pedestalWrap}>
        <div className={styles.pedestalContent}>{children}</div>
      </div>
    </div>
  );
}
