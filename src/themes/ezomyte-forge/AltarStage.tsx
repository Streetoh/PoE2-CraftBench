import { useEffect, useRef } from 'react';
import type { AltarStageProps } from '../contract';
import styles from './styles.module.css';

function ForgeEmberCanvas({ reduced, state }: { reduced: boolean; state: AltarStageProps['state'] }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const count = reduced ? 8 : 38;
    let raf = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      canvas.width = parent.clientWidth;
      canvas.height = parent.clientHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const sparks = Array.from({ length: count }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: 0.9 + Math.random() * 1.9,
      vx: (Math.random() - 0.5) * 0.55,
      vy: -0.45 - Math.random() * 0.95,
      alpha: 0.25 + Math.random() * 0.65,
      hot: Math.random() < 0.35,
    }));

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const danger = state === 'illegal-target' || state === 'corrupted';
      const valid = state === 'valid-target';
      for (const s of sparks) {
        if (!reduced) {
          s.x += s.vx;
          s.y += s.vy;
          if (s.y < -6) {
            s.y = canvas.height + 4;
            s.x = canvas.width * (0.2 + Math.random() * 0.6);
          }
          if (s.x < -6) s.x = canvas.width + 6;
          if (s.x > canvas.width + 6) s.x = -6;
        }
        if (danger) {
          ctx.fillStyle = `rgba(255, 86, 60, ${s.alpha})`;
        } else if (valid) {
          ctx.fillStyle = s.hot
            ? `rgba(255, 210, 120, ${s.alpha})`
            : `rgba(93, 194, 147, ${s.alpha * 0.9})`;
        } else {
          ctx.fillStyle = s.hot
            ? `rgba(255, 212, 118, ${s.alpha})`
            : `rgba(240, 122, 42, ${s.alpha})`;
        }
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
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

  return <canvas ref={ref} className={styles.emberCanvas} aria-hidden="true" />;
}

export function EzomyteAltarStage({ state, reduced, children }: AltarStageProps) {
  return (
    <div className={styles.stage} data-state={state} data-reduced={reduced ? 'true' : 'false'}>
      <div className={styles.hearthGlow} aria-hidden="true" />
      <ForgeEmberCanvas reduced={reduced} state={state} />
      <div className={styles.pedestalWrap}>
        <div className={styles.pedestalContent}>{children}</div>
      </div>
    </div>
  );
}
