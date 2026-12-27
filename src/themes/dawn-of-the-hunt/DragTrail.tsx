import { useEffect, useRef } from 'react';
import type { DragTrailProps } from '../contract';

interface WispMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  color: string;
}

const WISP_COLORS = ['#f0b94d', '#5cc2ff', '#c67eff'] as const;

export function HuntDragTrail({ getPointer, active, tone, reduced }: DragTrailProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pts: Array<{ x: number; y: number; life: number; t: number }> = [];
    const motes: WispMote[] = [];
    const maxPts = reduced ? 6 : 24;
    const maxMotes = reduced ? 6 : 42;
    let raf = 0;
    let step = 0;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      step += 0.22;

      if (active) {
        const p = getPointer();
        pts.push({ x: p.x, y: p.y, life: 1, t: step });
        if (pts.length > maxPts) pts.shift();

        if (motes.length < maxMotes) {
          const color =
            tone === 'danger'
              ? '#ff6e6e'
              : WISP_COLORS[Math.floor(Math.random() * WISP_COLORS.length)];
          motes.push({
            x: p.x + (Math.random() - 0.5) * 18,
            y: p.y + (Math.random() - 0.5) * 18,
            vx: (Math.random() - 0.5) * 1.2,
            vy: (Math.random() - 0.5) * 1.2 - 0.35,
            r: 1.5 + Math.random() * 2.5,
            life: 1,
            color,
          });
        }
      }

      // Three braided tricolor Azmerian Wisp ribbons (amber, cerulean, violet)
      const strandCount = reduced ? 1 : 3;
      for (let s = 0; s < strandCount; s++) {
        const strokeColor = tone === 'danger' ? '#ff6e6e' : WISP_COLORS[s];
        const phaseOffset = (s * Math.PI * 2) / 3;
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1];
          const b = pts[i];
          const alpha = Math.max(0, Math.min(a.life, b.life));
          const spread = reduced ? 0 : (1 - i / pts.length) * 8 + 2.5;
          const ax = a.x + Math.sin(a.t + phaseOffset) * spread;
          const ay = a.y + Math.cos(a.t + phaseOffset) * spread;
          const bx = b.x + Math.sin(b.t + phaseOffset) * spread;
          const by = b.y + Math.cos(b.t + phaseOffset) * spread;

          ctx.save();
          ctx.lineCap = 'round';
          ctx.globalAlpha = alpha * 0.85;
          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = s === 0 ? 2.4 : 1.9;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();
          ctx.restore();
        }
      }

      for (let i = pts.length - 1; i >= 0; i--) {
        pts[i].life -= reduced ? 0.14 : 0.052;
        if (pts[i].life <= 0) pts.splice(i, 1);
      }

      for (let i = motes.length - 1; i >= 0; i--) {
        const m = motes[i];
        m.x += m.vx;
        m.y += m.vy;
        m.life -= reduced ? 0.12 : 0.038;
        if (m.life <= 0) {
          motes.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, m.life * 0.92);
        ctx.fillStyle = m.color;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (active || pts.length > 0 || motes.length > 0) {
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
