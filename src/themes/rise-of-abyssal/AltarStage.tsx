import { useEffect, useRef } from 'react';
import type { AltarStageProps } from '../contract';
import styles from './styles.module.css';

interface SmokeWisp {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  phase: number;
  isMote: boolean;
}

function AbyssalMistCanvas({ reduced, state }: { reduced: boolean; state: AltarStageProps['state'] }) {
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

    const wisps: SmokeWisp[] = Array.from({ length: count }, (_, i) => {
      const isMote = i % 3 !== 0;
      return {
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r: isMote ? 1.2 + Math.random() * 2.2 : 24 + Math.random() * 38,
        vx: (Math.random() - 0.5) * (isMote ? 0.25 : 0.16),
        vy: isMote ? -0.22 - Math.random() * 0.42 : -0.14 - Math.random() * 0.22,
        alpha: isMote ? 0.28 + Math.random() * 0.48 : 0.05 + Math.random() * 0.06,
        phase: i * 0.75,
        isMote,
      };
    });

    const draw = (t: number) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const danger = state === 'illegal-target' || state === 'corrupted';
      const valid = state === 'valid-target' || state === 'applying';

      for (const w of wisps) {
        if (!reduced) {
          w.x += w.vx + Math.sin(t * 0.001 + w.phase) * 0.2;
          w.y += w.vy * (valid ? 1.35 : 1);
          if (w.y < -w.r - 8) {
            w.y = canvas.height + w.r + 4;
            w.x = Math.random() * canvas.width;
          }
          if (w.x < -w.r) w.x = canvas.width + w.r;
          if (w.x > canvas.width + w.r) w.x = -w.r;
        }
        const pulse = reduced ? 1 : 0.76 + 0.24 * Math.sin(t * 0.0022 + w.phase);
        if (w.isMote) {
          ctx.fillStyle = danger
            ? `rgba(255, 107, 107, ${w.alpha * pulse})`
            : valid
            ? `rgba(155, 255, 138, ${Math.min(1, w.alpha * 1.25 * pulse)})`
            : `rgba(99, 232, 111, ${w.alpha * pulse})`;
          ctx.beginPath();
          ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const grad = ctx.createRadialGradient(w.x, w.y, 2, w.x, w.y, w.r);
          const rgb = danger ? '255, 92, 92' : valid ? '122, 255, 128' : '74, 214, 92';
          grad.addColorStop(0, `rgba(${rgb}, ${w.alpha * (valid ? 1.5 : 1) * pulse})`);
          grad.addColorStop(1, `rgba(${rgb}, 0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
          ctx.fill();
        }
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

  return <canvas ref={ref} className={styles.mistCanvas} aria-hidden="true" />;
}

export function AbyssalAltarStage({ state, reduced, children }: AltarStageProps) {
  return (
    <div className={styles.stage} data-state={state} data-reduced={reduced ? 'true' : 'false'}>
      <div className={styles.abyssHalo} aria-hidden="true" />
      <AbyssalMistCanvas reduced={reduced} state={state} />
      <div className={styles.pedestalWrap}>
        <div className={styles.pedestalContent}>{children}</div>
      </div>
    </div>
  );
}
