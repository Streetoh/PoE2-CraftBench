import { useEffect, useRef } from 'react';
import type { DragTrailProps } from '../contract';

interface ForgeSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  gold: boolean;
}

export function ConquerorsDragTrail({ getPointer, active, tone, reduced }: DragTrailProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const trail: Array<{ x: number; y: number; life: number }> = [];
    const sparks: ForgeSpark[] = [];
    const maxTrail = reduced ? 6 : 22;
    const maxSparks = reduced ? 6 : 40;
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
        if (trail.length > maxTrail) trail.shift();

        if (sparks.length < maxSparks) {
          sparks.push({
            x: p.x + (Math.random() - 0.5) * 14,
            y: p.y + (Math.random() - 0.5) * 14,
            vx: (Math.random() - 0.5) * 1.7,
            vy: -0.6 - Math.random() * 1.4,
            size: 1.8 + Math.random() * 2.4,
            life: 1,
            gold: Math.random() < 0.4,
          });
        }
      }

      const glowStroke = tone === 'danger' ? '#ff4038' : tone === 'valid' ? '#ff8b52' : '#eb674d';
      const coreStroke = tone === 'danger' ? '#ffcdc2' : '#ffe3b3';

      for (let i = 1; i < trail.length; i++) {
        const a = trail[i - 1];
        const b = trail[i];
        const alpha = Math.max(0, Math.min(a.life, b.life));
        ctx.save();
        ctx.lineCap = 'round';
        ctx.globalAlpha = alpha * 0.5;
        ctx.strokeStyle = glowStroke;
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        ctx.globalAlpha = alpha * 0.92;
        ctx.strokeStyle = coreStroke;
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.restore();
      }
      for (let i = trail.length - 1; i >= 0; i--) {
        trail[i].life -= reduced ? 0.14 : 0.06;
        if (trail[i].life <= 0) trail.splice(i, 1);
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vy += 0.025;
        s.life -= reduced ? 0.12 : 0.042;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, s.life);
        ctx.fillStyle = s.gold ? '#f0b248' : glowStroke;
        ctx.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size);
        ctx.restore();
      }

      if (active || trail.length > 0 || sparks.length > 0) {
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
