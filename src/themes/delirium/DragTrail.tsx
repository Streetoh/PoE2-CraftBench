import { useEffect, useRef } from 'react';
import type { DragTrailProps } from '../contract';

interface GlassSplinter {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  size: number;
  life: number;
}

export function DeliriumDragTrail({ getPointer, active, tone, reduced }: DragTrailProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const splinters: GlassSplinter[] = [];
    const maxCount = reduced ? 6 : 36;
    let raf = 0;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (active && splinters.length < maxCount) {
        const p = getPointer();
        splinters.push({
          x: p.x + (Math.random() - 0.5) * 16,
          y: p.y + (Math.random() - 0.5) * 16,
          vx: (Math.random() - 0.5) * 1.4,
          vy: (Math.random() - 0.5) * 1.2 - 0.3,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.14,
          size: 3 + Math.random() * 4.5,
          life: 1,
        });
      }

      for (let i = splinters.length - 1; i >= 0; i--) {
        const sp = splinters[i];
        sp.x += sp.vx;
        sp.y += sp.vy;
        if (!reduced) sp.rot += sp.vrot;
        sp.life -= reduced ? 0.09 : 0.036;
        if (sp.life <= 0) {
          splinters.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.translate(sp.x, sp.y);
        ctx.rotate(sp.rot);
        ctx.globalAlpha = Math.max(0, sp.life * 0.85);
        ctx.fillStyle =
          tone === 'danger' ? 'rgba(255,94,108,0.6)' : tone === 'valid' ? 'rgba(142,214,232,0.55)' : 'rgba(207,214,230,0.45)';
        ctx.strokeStyle =
          tone === 'danger' ? '#ff5e6c' : tone === 'valid' ? '#8ed6e8' : '#c2a8f0';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, -sp.size);
        ctx.lineTo(sp.size * 0.5, 0);
        ctx.lineTo(-sp.size * 0.25, sp.size);
        ctx.lineTo(-sp.size * 0.65, -sp.size * 0.2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      if (active || splinters.length > 0) {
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
