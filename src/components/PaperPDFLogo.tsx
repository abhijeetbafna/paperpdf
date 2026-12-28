import React, { useEffect, useRef, useState } from 'react';

interface PaperPDFLogoProps {
  size?: number;
  showWordmark?: boolean;
  inverted?: boolean;
  className?: string;
}

/**
 * Custom animated geometric brand mark rendered via HTML5 Canvas (JS)
 * for crisp subpixel geometry, layered paper-fold depth, and subtle hover physics.
 * Matches the Sentri-inspired palette: #150f23, #6a5fc1, #c2ef4e, #fa7faa.
 */
export const PaperPDFLogo: React.FC<PaperPDFLogoProps> = ({
  size = 34,
  showWordmark = true,
  inverted = false,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hovered, setHovered] = useState(false);
  const animRef = useRef({ progress: 0, raf: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const anim = animRef.current;

    const draw = () => {
      const target = hovered ? 1 : 0;
      anim.progress += (target - anim.progress) * 0.16;
      const p = anim.progress;

      ctx.clearRect(0, 0, size, size);
      const s = size / 28;
      const cx = 14 * s;
      const cy = 14 * s;

      // 1. Back stacked paper sheet (#6a5fc1 violet) that peeks out on hover
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.08 - p * 0.12);
      ctx.fillStyle = '#6a5fc1';
      roundRect(ctx, -9 * s - p * 1.5 * s, -10.5 * s - p * 0.5 * s, 16 * s, 21 * s, 3 * s);
      ctx.fill();
      ctx.strokeStyle = '#1f1633';
      ctx.lineWidth = 1.0 * s;
      ctx.stroke();
      ctx.restore();

      // 2. Front crisp paper "P" monogram body (#ffffff) on transparent background
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(p * 0.05);

      // White folded sheet silhouette with crisp dark outline for light & dark surfaces
      ctx.beginPath();
      ctx.moveTo(-7.5 * s, -10.5 * s);
      ctx.lineTo(3.5 * s, -10.5 * s);
      ctx.lineTo(9.5 * s, -4.5 * s);
      ctx.lineTo(9.5 * s, 7.5 * s);
      ctx.quadraticCurveTo(9.5 * s, 10.5 * s, 6.5 * s, 10.5 * s);
      ctx.lineTo(-4.5 * s, 10.5 * s);
      ctx.quadraticCurveTo(-7.5 * s, 10.5 * s, -7.5 * s, 7.5 * s);
      ctx.closePath();
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#1f1633';
      ctx.lineWidth = 1.2 * s;
      ctx.lineJoin = 'round';
      ctx.stroke();

      // Origami corner fold (#c2ef4e electric lime)
      ctx.beginPath();
      ctx.moveTo(3.5 * s, -10.5 * s);
      ctx.lineTo(3.5 * s, -4.5 * s);
      ctx.lineTo(9.5 * s, -4.5 * s);
      ctx.closePath();
      ctx.fillStyle = '#c2ef4e';
      ctx.fill();
      ctx.strokeStyle = '#1f1633';
      ctx.lineWidth = 0.9 * s;
      ctx.lineJoin = 'round';
      ctx.stroke();

      // Bold geometric "P" cutout/stroke inside the sheet
      ctx.fillStyle = '#150f23';
      ctx.fillRect(-3.8 * s, -4.5 * s, 2.7 * s, 11 * s);
      ctx.beginPath();
      ctx.roundRect(-3.8 * s, -4.5 * s, 7.8 * s, 6.2 * s, [0, 3.1 * s, 3.1 * s, 0]);
      ctx.fill();

      // Inner counter punch of the "P"
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(-1.1 * s, -2.3 * s, 2.9 * s, 1.9 * s, [0, 1 * s, 1 * s, 0]);
      ctx.fill();

      // Hot pink signature dot (#fa7faa)
      ctx.beginPath();
      ctx.arc(4.8 * s, 5.2 * s, (1.85 + p * 0.3) * s, 0, Math.PI * 2);
      ctx.fillStyle = '#fa7faa';
      ctx.fill();

      ctx.restore();

      if (Math.abs(target - anim.progress) > 0.005) {
        anim.raf = requestAnimationFrame(draw);
      }
    };

    anim.raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(anim.raf);
  }, [size, hovered]);

  return (
    <div
      className={`inline-flex items-center gap-2.5 select-none ${className}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <canvas
        ref={canvasRef}
        style={{ width: size, height: size }}
        className="shrink-0 block bg-transparent"
        aria-hidden="true"
      />
      {showWordmark && (
        <span
          className={`font-display text-[17px] font-bold tracking-[-0.03em] leading-none whitespace-nowrap ${
            inverted ? 'text-white' : 'text-[#1f1633] dark:text-white'
          }`}
        >
          Paper<span className={inverted ? 'text-[#c2ef4e]' : 'text-[#6a5fc1] dark:text-[#c2ef4e]'}>PDF</span>
        </span>
      )}
    </div>
  );
};

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
