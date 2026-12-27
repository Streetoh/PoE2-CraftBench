import { useEffect, useRef } from 'react';
import type { AltarStageProps } from '../contract';
import styles from './styles.module.css';

function VaalDustCanvas({ reduced, state }: { reduced: boolean; state: AltarStageProps['state'] }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const count = reduced ? 8 : 34;
    let raf = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      canvas.width = parent.clientWidth;
      canvas.height = parent.clientHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const motes = Array.from({ length: count }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: 0.9 + Math.random() * 2.1,
      vy: -0.18 - Math.random() * 0.42,
      vx: (Math.random() - 0.5) * 0.3,
      crimson: Math.random() < 0.28,
      alpha: 0.18 + Math.random() * 0.55,
    }));

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const danger = state === 'illegal-target' || state === 'corrupted';
      const valid = state === 'valid-target';
      for (const m of motes) {
        if (!reduced) {
          m.x += m.vx;
          m.y += m.vy;
          if (m.y < -4) {
            m.y = canvas.height + 4;
            m.x = Math.random() * canvas.width;
          }
          if (m.x < -4) m.x = canvas.width + 4;
          if (m.x > canvas.width + 4) m.x = -4;
        }
        if (danger) {
          ctx.fillStyle = `rgba(240, 85, 72, ${m.alpha})`;
        } else if (valid && m.crimson) {
          ctx.fillStyle = `rgba(79, 179, 138, ${m.alpha})`;
        } else {
          ctx.fillStyle = m.crimson
            ? `rgba(196, 56, 46, ${m.alpha * 0.9})`
            : `rgba(226, 184, 86, ${m.alpha})`;
        }
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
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

  return <canvas ref={ref} className={styles.dustCanvas} aria-hidden="true" />;
}

export function VaalAltarStage({ state, reduced, children }: AltarStageProps) {
  return (
    <div className={styles.stage} data-state={state} data-reduced={reduced ? 'true' : 'false'}>
      <div className={styles.altarHalo} aria-hidden="true" />
      <VaalDustCanvas reduced={reduced} state={state} />
      <div className={styles.pedestalWrap}>
        <div className={styles.pedestalContent}>{children}</div>
      </div>
    </div>
  );
}
