import { useEffect, useRef } from 'react';
import type { DragTrailProps } from '../contract';

interface AcidDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
}

export function AbyssalDragTrail({ getPointer, active, tone, reduced }: DragTrailProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const ribbon: Array<{ x: number; y: number; life: number }> = [];
    const drops: AcidDrop[] = [];
    const maxRibbon = reduced ? 6 : 24;
    const maxDrops = reduced ? 6 : 38;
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
        const prev = ribbon[ribbon.length - 1];
        if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 3) {
          ribbon.push({ x: p.x, y: p.y, life: 1 });
          if (ribbon.length > maxRibbon) ribbon.shift();
        }
        if (drops.length < maxDrops) {
          drops.push({
            x: p.x + (Math.random() - 0.5) * 14,
            y: p.y + (Math.random() - 0.5) * 14,
            vx: (Math.random() - 0.5) * 1.1,
            vy: -0.4 - Math.random() * 1.1,
            r: 1.4 + Math.random() * 2.4,
            life: 1,
          });
        }
      }

      const outerColor = tone === 'danger' ? '#ff5c5c' : tone === 'valid' ? '#8cff75' : '#4ce05c';
      const coreColor = tone === 'danger' ? '#ffd0cc' : '#e2ffd4';

      // Acid-green fissure ribbon
      for (let i = 1; i < ribbon.length; i++) {
        const a = ribbon[i - 1];
        const b = ribbon[i];
        const alpha = Math.max(0, Math.min(a.life, b.life));
        const jx = reduced ? 0 : Math.sin(i * 2.3) * 3.5;
        const jy = reduced ? 0 : Math.cos(i * 1.9) * 3.5;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.globalAlpha = alpha * 0.45;
        ctx.strokeStyle = outerColor;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo((a.x + b.x) / 2 + jx, (a.y + b.y) / 2 + jy);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        ctx.globalAlpha = alpha * 0.95;
        ctx.strokeStyle = coreColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo((a.x + b.x) / 2 + jx, (a.y + b.y) / 2 + jy);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.restore();
      }

      for (let i = ribbon.length - 1; i >= 0; i--) {
        ribbon[i].life -= reduced ? 0.14 : 0.055;
        if (ribbon[i].life <= 0) ribbon.splice(i, 1);
      }

      // Rising toxic droplets
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        d.x += d.vx;
        d.y += d.vy;
        d.life -= reduced ? 0.12 : 0.04;
        if (d.life <= 0) {
          drops.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, d.life * 0.9);
        ctx.fillStyle = i % 3 === 0 ? coreColor : outerColor;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (active || ribbon.length > 0 || drops.length > 0) {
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
