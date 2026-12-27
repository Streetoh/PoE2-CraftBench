import { useEffect, useRef } from 'react';
import type { DragTrailProps } from '../contract';

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
}

export function EzomyteDragTrail({ getPointer, active, tone, reduced }: DragTrailProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sparks: Spark[] = [];
    const maxCount = reduced ? 8 : 48;
    let raf = 0;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (active && sparks.length < maxCount) {
        const p = getPointer();
        const emit = reduced ? 1 : 2;
        for (let k = 0; k < emit; k++) {
          sparks.push({
            x: p.x + (Math.random() - 0.5) * 10,
            y: p.y + (Math.random() - 0.5) * 10,
            vx: (Math.random() - 0.5) * 2.6,
            vy: -1.1 - Math.random() * 1.8,
            life: 1,
            maxLife: 24 + Math.random() * 14,
            size: 1.5 + Math.random() * 1.8,
          });
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        const px = s.x;
        const py = s.y;
        s.x += s.vx;
        s.y += s.vy;
        s.vy += 0.1; // gravity arc like hammer sparks
        s.life -= 1 / s.maxLife;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, s.life);
        ctx.strokeStyle =
          tone === 'danger'
            ? '#ff5238'
            : tone === 'valid'
            ? '#ffd278'
            : s.life > 0.55
            ? '#ffe09c'
            : '#f07b28';
        ctx.lineWidth = s.size;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();
        ctx.restore();
      }

      if (active || sparks.length > 0) {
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
