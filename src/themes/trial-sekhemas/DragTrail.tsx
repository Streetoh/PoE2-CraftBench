import { useEffect, useRef } from 'react';
import type { DragTrailProps } from '../contract';

interface Grain {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  isWater: boolean;
}

export function SekhemaDragTrail({ getPointer, active, tone, reduced }: DragTrailProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grains: Grain[] = [];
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

      if (active && grains.length < maxCount) {
        const p = getPointer();
        grains.push({
          x: p.x + (Math.random() - 0.5) * 18,
          y: p.y + (Math.random() - 0.5) * 10,
          vx: (Math.random() - 0.5) * 2.1,
          vy: 0.9 + Math.random() * 1.4,
          life: 1,
          maxLife: 30,
          size: 2.2 + Math.random() * 1.5,
          isWater: tone === 'valid' ? Math.random() < 0.65 : Math.random() < 0.25,
        });
      }

      for (let i = grains.length - 1; i >= 0; i--) {
        const g = grains[i];
        g.x += g.vx;
        g.y += g.vy;
        g.life -= 1 / g.maxLife;
        if (g.life <= 0) {
          grains.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, g.life);
        if (tone === 'danger') {
          ctx.fillStyle = g.isWater ? '#ff6b55' : '#e6a04e';
        } else {
          ctx.fillStyle = g.isWater ? '#3fd4cf' : '#e6c06a';
        }
        ctx.translate(g.x, g.y);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-g.size / 2, -g.size / 2, g.size, g.size);
        ctx.restore();
      }

      if (active || grains.length > 0) {
        raf = requestAnimationFrame(tick);
      }
    };

    if (active) raf = requestAnimationFrame(tick);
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
