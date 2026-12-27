import { useEffect, useRef } from 'react';
import type { DragTrailProps } from '../contract';

interface Wisp {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
}

export function RitualDragTrail({ getPointer, active, tone, reduced }: DragTrailProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const wisps: Wisp[] = [];
    const maxCount = reduced ? 6 : 38;
    let raf = 0;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (active && wisps.length < maxCount) {
        const p = getPointer();
        wisps.push({
          x: p.x + (Math.random() - 0.5) * 14,
          y: p.y + (Math.random() - 0.5) * 14,
          vx: (Math.random() - 0.5) * 0.9,
          vy: -0.6 - Math.random() * 0.9,
          r: 2.5 + Math.random() * 2.5,
          life: 1,
        });
      }

      for (let i = wisps.length - 1; i >= 0; i--) {
        const w = wisps[i];
        w.x += w.vx;
        w.y += w.vy;
        w.life -= reduced ? 0.1 : 0.035;
        if (w.life <= 0) {
          wisps.splice(i, 1);
          continue;
        }
        const grad = ctx.createRadialGradient(w.x, w.y, 0, w.x, w.y, w.r * 3);
        if (tone === 'danger') {
          grad.addColorStop(0, `rgba(255, 130, 112, ${w.life})`);
          grad.addColorStop(1, 'rgba(255, 80, 70, 0)');
        } else {
          grad.addColorStop(0, `rgba(176, 255, 214, ${w.life})`);
          grad.addColorStop(1, 'rgba(79, 224, 155, 0)');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(w.x, w.y, w.r * 3, 0, Math.PI * 2);
        ctx.fill();
      }

      if (active || wisps.length > 0) {
        raf = requestAnimationFrame(tick);
      }
    };

    if (active) {
      raf = requestAnimationFrame(tick);
    }

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [active, tone, reduced, getPointer]);

  if (!active) return null;
  return (
    <canvas
      ref={canvasRef}
      style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 990 }}
      aria-hidden="true"
    />
  );
}
