import { useEffect, useRef } from 'react';
import type { AltarStageProps } from '../contract';
import styles from './styles.module.css';

function VolcanicAshCanvas({ reduced, state }: { reduced: boolean; state: AltarStageProps['state'] }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const count = reduced ? 10 : 44;
    let raf = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      canvas.width = parent.clientWidth;
      canvas.height = parent.clientHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const flakes = Array.from({ length: count }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: 0.9 + Math.random() * 2.1,
      vy: 0.25 + Math.random() * 0.65,
      vx: -0.25 + Math.random() * 0.5,
      ember: Math.random() < 0.35,
      frost: Math.random() < 0.18,
      alpha: 0.22 + Math.random() * 0.55,
    }));

    const drawFrame = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const valid = state === 'valid-target';
      const danger = state === 'illegal-target' || state === 'corrupted';
      for (const f of flakes) {
        if (!reduced) {
          f.x += f.vx;
          f.y += f.ember ? -f.vy * 0.85 : f.vy;
          if (f.y > canvas.height + 4) {
            f.y = -4;
            f.x = Math.random() * canvas.width;
          } else if (f.y < -4) {
            f.y = canvas.height + 4;
            f.x = Math.random() * canvas.width;
          }
          if (f.x < -4) f.x = canvas.width + 4;
          if (f.x > canvas.width + 4) f.x = -4;
        }
        if (danger) {
          ctx.fillStyle = `rgba(255, 90, 74, ${f.alpha})`;
        } else if (valid && f.frost) {
          ctx.fillStyle = `rgba(159, 216, 255, ${f.alpha})`;
        } else if (f.ember) {
          ctx.fillStyle = `rgba(255, 132, 48, ${f.alpha})`;
        } else {
          ctx.fillStyle = `rgba(222, 218, 208, ${f.alpha * 0.65})`;
        }
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      if (!reduced) {
        raf = requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [reduced, state]);

  return <canvas ref={ref} className={styles.ashCanvas} aria-hidden="true" />;
}

export function ArbiterAltarStage({ state, reduced, children }: AltarStageProps) {
  return (
    <div className={styles.stage} data-state={state} data-reduced={reduced ? 'true' : 'false'}>
      <div className={styles.flameHalo} aria-hidden="true" />
      <VolcanicAshCanvas reduced={reduced} state={state} />
      <div className={styles.pedestalWrap}>
        <div className={styles.pedestalContent}>{children}</div>
      </div>
    </div>
  );
}
