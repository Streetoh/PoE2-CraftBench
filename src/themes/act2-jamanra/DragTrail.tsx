import { useEffect, useRef } from 'react';
import type { DragTrailProps } from '../contract';

export function Act2JamanraDragTrail({ getPointer, active, tone, reduced }: DragTrailProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pts: Array<{ x: number; y: number; life: number }> = [];
    const maxPts = reduced ? 6 : 20;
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
        pts.push({ x: p.x, y: p.y, life: 1 });
        if (pts.length > maxPts) pts.shift();
      }
      const stroke = tone === 'danger' ? '#ff6b5c' : tone === 'valid' ? '#8aaeff' : '#e8b366';
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const jitter = reduced ? 0 : (Math.random() - 0.5) * 4;
        ctx.save();
        ctx.globalAlpha = Math.max(0, b.life * 0.72);
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo((a.x + b.x) / 2 + jitter, (a.y + b.y) / 2 + jitter);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.restore();
      }
      for (let i = pts.length - 1; i >= 0; i--) {
        pts[i].life -= reduced ? 0.16 : 0.068;
        if (pts[i].life <= 0) pts.splice(i, 1);
      }
      if (active || pts.length > 0) raf = requestAnimationFrame(tick);
    };
    if (active) raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [active, tone, reduced, getPointer]);

  if (!active) return null;
  return <canvas ref={ref} style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 990 }} aria-hidden="true" />;
}
