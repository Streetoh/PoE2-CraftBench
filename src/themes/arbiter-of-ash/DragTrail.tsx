import { useEffect, useRef } from 'react';
import type { DragTrailProps } from '../contract';

interface Ember {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  isAsh: boolean;
}

export function ArbiterDragTrail({ getPointer, active, tone, reduced }: DragTrailProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const embers: Ember[] = [];
    const maxCount = reduced ? 8 : 50;
    let raf = 0;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (active && embers.length < maxCount) {
        const p = getPointer();
        embers.push({
          x: p.x + (Math.random() - 0.5) * 16,
          y: p.y + (Math.random() - 0.5) * 16,
          vx: (Math.random() - 0.5) * 1.6,
          vy: -0.9 - Math.random() * 1.5,
          life: 1,
          maxLife: 32,
          size: 2 + Math.random() * 2.5,
          isAsh: Math.random() < 0.35,
        });
      }

      for (let i = embers.length - 1; i >= 0; i--) {
        const e = embers[i];
        e.x += e.vx;
        e.y += e.vy;
        e.life -= 1 / e.maxLife;
        if (e.life <= 0) {
          embers.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, e.life);
        if (tone === 'danger') {
          ctx.fillStyle = e.isAsh ? '#0c0606' : '#ff5a4a';
          ctx.strokeStyle = '#ff7a2e';
          ctx.lineWidth = e.isAsh ? 1 : 0;
        } else if (tone === 'valid') {
          ctx.fillStyle = e.isAsh ? '#9fd8ff' : '#efe2b8';
        } else {
          ctx.fillStyle = e.isAsh ? '#a3a09a' : '#ff7a2e';
        }
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2);
        ctx.fill();
        if (tone === 'danger' && e.isAsh) ctx.stroke();
        ctx.restore();
      }

      if (active || embers.length > 0) {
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
