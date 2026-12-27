import { useEffect, useRef } from 'react';
import type { DragTrailProps } from '../contract';

interface RuneSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  diamond: boolean;
}

export function KalguurDragTrail({ getPointer, active, tone, reduced }: DragTrailProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sparks: RuneSpark[] = [];
    const trail: Array<{ x: number; y: number; life: number }> = [];
    const maxSparks = reduced ? 6 : 36;
    let raf = 0;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (active) {
        const p = getPointer();
        trail.push({ x: p.x, y: p.y, life: 1 });
        if (trail.length > (reduced ? 6 : 18)) trail.shift();

        if (sparks.length < maxSparks) {
          sparks.push({
            x: p.x + (Math.random() - 0.5) * 12,
            y: p.y + (Math.random() - 0.5) * 12,
            vx: (Math.random() - 0.5) * 1.1,
            vy: (Math.random() - 0.5) * 1.1,
            size: 2.2 + Math.random() * 2.2,
            life: 1,
            diamond: Math.random() < 0.65,
          });
        }
      }

      const lineColor =
        tone === 'danger' ? '#ff6b5e' : tone === 'valid' ? '#57d4be' : '#87d8ff';

      // Icy runic ribbon line
      for (let i = 1; i < trail.length; i++) {
        const a = trail[i - 1];
        const b = trail[i];
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(a.life, b.life) * 0.72);
        ctx.strokeStyle = lineColor;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.restore();
      }
      for (let i = trail.length - 1; i >= 0; i--) {
        trail[i].life -= 0.06;
        if (trail[i].life <= 0) trail.splice(i, 1);
      }

      // Runic ice diamonds and bronze flecks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.life -= reduced ? 0.1 : 0.04;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, s.life);
        ctx.fillStyle = s.diamond ? lineColor : '#d4a662';
        ctx.translate(s.x, s.y);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-s.size / 2, -s.size / 2, s.size, s.size);
        ctx.restore();
      }

      if (active || sparks.length > 0 || trail.length > 0) {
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
