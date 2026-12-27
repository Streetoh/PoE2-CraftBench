import { useEffect, useRef } from 'react';
import type { AltarStageProps } from '../contract';
import styles from './styles.module.css';

function BioSporeCanvas({ reduced, state }: { reduced: boolean; state: AltarStageProps['state'] }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const count = reduced ? 6 : 32;
    let raf = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      canvas.width = parent.clientWidth;
      canvas.height = parent.clientHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const spores = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: 1 + Math.random() * 2.2,
      vx: (Math.random() - 0.5) * 0.28,
      vy: -0.16 - Math.random() * 0.34,
      phase: i * 0.7,
      violet: i % 3 === 0,
      alpha: 0.22 + Math.random() * 0.5,
    }));

    const draw = (t: number) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const danger = state === 'illegal-target' || state === 'corrupted';
      const valid = state === 'valid-target';
      for (const s of spores) {
        if (!reduced) {
          s.x += s.vx + Math.sin(t * 0.0012 + s.phase) * 0.16;
          s.y += s.vy;
          if (s.y < -6) {
            s.y = canvas.height + 6;
            s.x = Math.random() * canvas.width;
          }
          if (s.x < -6) s.x = canvas.width + 6;
          if (s.x > canvas.width + 6) s.x = -6;
        }
        const pulse = reduced ? 1 : 0.75 + 0.25 * Math.sin(t * 0.0025 + s.phase);
        const color = danger
          ? `rgba(255, 99, 112, ${s.alpha * pulse})`
          : valid
          ? `rgba(181, 131, 245, ${s.alpha * pulse})`
          : s.violet
          ? `rgba(181, 131, 245, ${s.alpha * 0.85 * pulse})`
          : `rgba(224, 85, 104, ${s.alpha * pulse})`;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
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

  return <canvas ref={ref} className={styles.sporeCanvas} aria-hidden="true" />;
}

export function BioAltarStage({ state, reduced, children }: AltarStageProps) {
  return (
    <div className={styles.stage} data-state={state} data-reduced={reduced ? 'true' : 'false'}>
      <div className={styles.bioHalo} aria-hidden="true" />
      <BioSporeCanvas reduced={reduced} state={state} />
      <div className={styles.pedestalWrap}>
        <div className={styles.pedestalContent}>{children}</div>
      </div>
    </div>
  );
}
