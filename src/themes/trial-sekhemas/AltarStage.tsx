import { useEffect, useRef } from 'react';
import type { AltarStageProps } from '../contract';
import styles from './styles.module.css';

function SacredMistCanvas({ reduced, state }: { reduced: boolean; state: AltarStageProps['state'] }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const count = reduced ? 8 : 36;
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
      s: 1.5 + Math.random() * 2.2,
      vy: -0.25 - Math.random() * 0.45,
      vx: (Math.random() - 0.5) * 0.35,
      isWater: Math.random() < 0.6,
      alpha: 0.2 + Math.random() * 0.55,
    }));

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const danger = state === 'illegal-target' || state === 'corrupted';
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
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = danger
          ? `rgba(255, 107, 85, ${m.alpha})`
          : m.isWater
          ? `rgba(63, 212, 207, ${m.alpha})`
          : `rgba(230, 192, 106, ${m.alpha * 0.85})`;
        ctx.fillRect(-m.s / 2, -m.s / 2, m.s, m.s);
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

  return <canvas ref={ref} className={styles.mistCanvas} aria-hidden="true" />;
}

export function SekhemaAltarStage({ state, reduced, children }: AltarStageProps) {
  return (
    <div className={styles.stage} data-state={state} data-reduced={reduced ? 'true' : 'false'}>
      <div className={styles.waterHalo} aria-hidden="true" />
      <SacredMistCanvas reduced={reduced} state={state} />
      <div className={styles.altarWrap}>
        <div className={styles.altarContent}>{children}</div>
      </div>
    </div>
  );
}
