import { useEffect, useRef } from 'react';
import type { DragTrailProps } from '../contract';

interface SplinterParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  life: number;
}

export function XeshtDragTrail({ getPointer, active, tone, reduced }: DragTrailProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const nodes: Array<{ x: number; y: number; life: number }> = [];
    const splinters: SplinterParticle[] = [];
    const maxNodes = reduced ? 6 : 24;
    const maxSplinters = reduced ? 6 : 40;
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
        const prev = nodes[nodes.length - 1];
        if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 3.5) {
          nodes.push({ x: p.x, y: p.y, life: 1 });
          if (nodes.length > maxNodes) nodes.shift();
        }
        if (splinters.length < maxSplinters) {
          splinters.push({
            x: p.x + (Math.random() - 0.5) * 16,
            y: p.y + (Math.random() - 0.5) * 16,
            vx: (Math.random() - 0.5) * 1.9,
            vy: (Math.random() - 0.5) * 1.9,
            size: 2.5 + Math.random() * 3.2,
            rot: Math.random() * Math.PI,
            life: 1,
          });
        }
      }

      const outerViolet = tone === 'danger' ? '#ff547d' : tone === 'valid' ? '#e39eff' : '#b85eff';
      const coreViolet = tone === 'danger' ? '#ffd1de' : '#f7e6ff';

      // Electric violet dimensional rift trail
      for (let i = 1; i < nodes.length; i++) {
        const a = nodes[i - 1];
        const b = nodes[i];
        const alpha = Math.max(0, Math.min(a.life, b.life));
        const jitter = reduced ? 0 : 6;
        const mx = (a.x + b.x) / 2 + (Math.random() - 0.5) * jitter;
        const my = (a.y + b.y) / 2 + (Math.random() - 0.5) * jitter;

        ctx.save();
        ctx.lineCap = 'round';
        ctx.globalAlpha = alpha * 0.52;
        ctx.strokeStyle = outerViolet;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(mx, my);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        ctx.globalAlpha = alpha * 0.96;
        ctx.strokeStyle = coreViolet;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(mx, my);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.restore();
      }

      for (let i = nodes.length - 1; i >= 0; i--) {
        nodes[i].life -= reduced ? 0.14 : 0.056;
        if (nodes[i].life <= 0) nodes.splice(i, 1);
      }

      // Faceted amethyst Breach Splinters shedding along trail
      for (let i = splinters.length - 1; i >= 0; i--) {
        const s = splinters[i];
        s.x += s.vx;
        s.y += s.vy;
        s.life -= reduced ? 0.12 : 0.042;
        if (s.life <= 0) {
          splinters.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, s.life * 0.92);
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rot);
        ctx.fillStyle = i % 3 === 0 ? coreViolet : outerViolet;
        ctx.beginPath();
        ctx.moveTo(0, -s.size);
        ctx.lineTo(s.size * 0.45, 0);
        ctx.lineTo(0, s.size);
        ctx.lineTo(-s.size * 0.45, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      if (active || nodes.length > 0 || splinters.length > 0) {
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
