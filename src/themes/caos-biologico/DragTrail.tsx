import { useEffect, useRef } from 'react';
import type { DragTrailProps } from '../contract';

interface NerveNode {
  x: number;
  y: number;
  life: number;
  branchAngle: number;
  branchLen: number;
}

export function BioDragTrail({ getPointer, active, tone, reduced }: DragTrailProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const nodes: NerveNode[] = [];
    const maxNodes = reduced ? 6 : 26;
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
        if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 4) {
          nodes.push({
            x: p.x,
            y: p.y,
            life: 1,
            branchAngle: (Math.random() - 0.5) * Math.PI * 1.4,
            branchLen: 10 + Math.random() * 18,
          });
          if (nodes.length > maxNodes) nodes.shift();
        }
      }

      const mainStroke =
        tone === 'danger' ? '#ff4a5f' : tone === 'valid' ? '#b583f5' : '#e05568';
      const branchStroke =
        tone === 'danger' ? '#e0243d' : tone === 'valid' ? '#e2c2ff' : '#b583f5';

      // Draw nerve filaments connecting consecutive trail nodes
      for (let i = 1; i < nodes.length; i++) {
        const a = nodes[i - 1];
        const b = nodes[i];
        const alpha = Math.max(0, Math.min(a.life, b.life));
        ctx.save();
        ctx.globalAlpha = alpha * 0.9;
        ctx.strokeStyle = mainStroke;
        ctx.lineWidth = tone === 'danger' ? 2.4 : 1.7;
        ctx.beginPath();
        const mx = (a.x + b.x) / 2 + Math.sin(i * 1.9) * (reduced ? 1 : tone === 'danger' ? 7 : 4);
        const my = (a.y + b.y) / 2 + Math.cos(i * 2.1) * (reduced ? 1 : tone === 'danger' ? 7 : 4);
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(mx, my, b.x, b.y);
        ctx.stroke();

        // Secondary branching dendrites (hidden in reduced mode to keep trail light)
        if (!reduced && (i % 2 === 0 || tone === 'danger')) {
          ctx.globalAlpha = alpha * 0.58;
          ctx.strokeStyle = branchStroke;
          ctx.lineWidth = 1;
          const bx = b.x + Math.cos(b.branchAngle) * b.branchLen;
          const by = b.y + Math.sin(b.branchAngle) * b.branchLen;
          ctx.beginPath();
          ctx.moveTo(b.x, b.y);
          ctx.quadraticCurveTo(
            (b.x + bx) / 2 + Math.sin(b.branchAngle) * 5,
            (b.y + by) / 2 - Math.cos(b.branchAngle) * 5,
            bx,
            by,
          );
          ctx.stroke();

          ctx.fillStyle = branchStroke;
          ctx.beginPath();
          ctx.arc(bx, by, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      for (let i = nodes.length - 1; i >= 0; i--) {
        nodes[i].life -= reduced ? 0.14 : 0.045;
        if (nodes[i].life <= 0) nodes.splice(i, 1);
      }

      if (active || nodes.length > 0) {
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
