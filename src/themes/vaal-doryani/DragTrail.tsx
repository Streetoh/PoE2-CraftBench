import { useEffect, useRef } from 'react';
import type { DragTrailProps } from '../contract';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  kind: 'gold' | 'blood';
}

export function VaalDragTrail({ getPointer, active, tone, reduced }: DragTrailProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const particles: Particle[] = [];
    const maxCount = reduced ? 8 : 44;
    let raf = 0;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (active && particles.length < maxCount) {
        const p = getPointer();
        const isBlood = tone === 'danger' || Math.random() < 0.3;
        particles.push({
          x: p.x + (Math.random() - 0.5) * 14,
          y: p.y + (Math.random() - 0.5) * 14,
          vx: (Math.random() - 0.5) * (isBlood ? 0.6 : 1.4),
          vy: isBlood ? 1.4 + Math.random() * 1.8 : -0.4 + Math.random() * 1.2,
          life: 1,
          maxLife: isBlood ? 36 : 26,
          size: isBlood ? 3.2 : 2.6,
          kind: isBlood ? 'blood' : 'gold',
        });
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.life -= 1 / pt.maxLife;
        if (pt.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, pt.life);
        if (pt.kind === 'blood') {
          ctx.fillStyle = tone === 'danger' ? '#f05548' : '#b32820';
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = tone === 'valid' ? '#4fb38a' : '#d4a843';
          ctx.translate(pt.x, pt.y);
          ctx.rotate(Math.PI / 4);
          ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size);
        }
        ctx.restore();
      }

      if (active || particles.length > 0) {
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
