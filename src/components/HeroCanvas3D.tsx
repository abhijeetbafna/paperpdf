import React, { useEffect, useRef } from 'react';

interface HeroCanvas3DProps {
  className?: string;
}

interface StarParticle {
  x: number;
  y: number;
  z: number;
  color: string;
  size: number;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/**
 * Pure JavaScript 3D perspective engine rendered on HTML5 Canvas.
 * Projects a rotating 3D layered PDF document stack + orbital starfield nodes
 * with mouse-reactive yaw/pitch and zero heavy WebGL dependencies.
 */
export const HeroCanvas3D: React.FC<HeroCanvas3DProps> = ({ className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      width = parent.clientWidth;
      height = parent.clientHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    // Palette tokens from sentry.design.md
    const palette = ['#ffffff', '#c2ef4e', '#fa7faa', '#6a5fc1', '#bdb8c0'];

    // 3D Starfield nodes
    const stars: StarParticle[] = Array.from({ length: 72 }, (_, i) => ({
      x: (Math.random() - 0.5) * 900,
      y: (Math.random() - 0.5) * 520,
      z: Math.random() * 600 + 80,
      color: i % 9 === 0 ? '#c2ef4e' : i % 11 === 0 ? '#fa7faa' : palette[i % palette.length],
      size: Math.random() * 1.8 + 0.8,
    }));

    // 3D Document Sheet vertices (centered at origin)
    const createSheet = (w: number, h: number, z: number): Vec3[] => [
      { x: -w, y: -h, z },
      { x: w, y: -h, z },
      { x: w, y: h, z },
      { x: -w, y: h, z },
    ];

    const sheets = [
      { verts: createSheet(92, 120, -48), stroke: 'rgba(121, 98, 140, 0.75)', fill: 'rgba(66, 32, 130, 0.28)' },
      { verts: createSheet(92, 120, -16), stroke: 'rgba(250, 127, 170, 0.75)', fill: 'rgba(106, 95, 193, 0.18)' },
      { verts: createSheet(92, 120, 16), stroke: 'rgba(194, 239, 78, 0.95)', fill: 'rgba(21, 15, 35, 0.65)' },
    ];

    // Orbital wireframe vertices (octahedron ring)
    const orbitNodes: Vec3[] = Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * Math.PI * 2;
      return {
        x: Math.cos(a) * 165,
        y: Math.sin(a * 2) * 32,
        z: Math.sin(a) * 130,
      };
    });

    let targetRotX = 0.24;
    let targetRotY = -0.35;
    let rotX = targetRotX;
    let rotY = targetRotY;
    let t = 0;

    const handlePointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
      const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
      targetRotY = nx * 0.85 - 0.2;
      targetRotX = -ny * 0.5 + 0.22;
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    const rotateAndProject = (v: Vec3, ax: number, ay: number, cx: number, cy: number, fov = 520) => {
      // Rotate Y
      const cosY = Math.cos(ay);
      const sinY = Math.sin(ay);
      const x1 = v.x * cosY + v.z * sinY;
      const z1 = -v.x * sinY + v.z * cosY;
      // Rotate X
      const cosX = Math.cos(ax);
      const sinX = Math.sin(ax);
      const y2 = v.y * cosX - z1 * sinX;
      const z2 = v.y * sinX + z1 * cosX;

      const scale = fov / Math.max(120, fov + z2 + 120);
      return {
        x: cx + x1 * scale,
        y: cy + y2 * scale,
        z: z2,
        scale,
      };
    };

    const draw = () => {
      t += 0.014;
      rotX += (targetRotX - rotX) * 0.05;
      rotY += (targetRotY - rotY) * 0.05;

      const liveAx = rotX + Math.sin(t * 0.7) * 0.06;
      const liveAy = rotY + Math.cos(t * 0.45) * 0.14;

      ctx.clearRect(0, 0, width, height);

      // 1. Starfield 3D depth drift
      const cxBg = width * 0.5;
      const cyBg = height * 0.5;
      const projectedStars: { x: number; y: number; color: string; r: number }[] = [];

      for (const s of stars) {
        s.z -= 0.45;
        if (s.z < 60) s.z = 680;
        const scale = 360 / s.z;
        const px = cxBg + s.x * scale;
        const py = cyBg + s.y * scale;
        if (px < -10 || px > width + 10 || py < -10 || py > height + 10) continue;
        const r = Math.max(0.6, s.size * scale * 0.85);
        projectedStars.push({ x: px, y: py, color: s.color, r });

        ctx.globalAlpha = Math.min(0.85, scale * 0.45);
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Subtle constellation links on nearby stars
      ctx.globalAlpha = 0.1;
      ctx.strokeStyle = '#6a5fc1';
      ctx.lineWidth = 1;
      for (let i = 0; i < projectedStars.length; i += 2) {
        for (let j = i + 1; j < projectedStars.length; j += 3) {
          const dx = projectedStars[i].x - projectedStars[j].x;
          const dy = projectedStars[i].y - projectedStars[j].y;
          const dist = Math.hypot(dx, dy);
          if (dist < 105) {
            ctx.beginPath();
            ctx.moveTo(projectedStars[i].x, projectedStars[i].y);
            ctx.lineTo(projectedStars[j].x, projectedStars[j].y);
            ctx.stroke();
          }
        }
      }

      ctx.globalAlpha = 1;

      // Center of 3D Document Stack (right side on wide screens, subtle center on narrow)
      const isWide = width >= 900;
      const cx = isWide ? width * 0.77 : width * 0.5;
      const cy = isWide ? height * 0.5 : height * 0.52;
      const stackScale = isWide ? 1 : 0.65;

      // 2. Orbiting graph ring
      const projOrbit = orbitNodes.map((n, idx) =>
        rotateAndProject(
          { x: n.x * stackScale, y: n.y * stackScale + Math.sin(t + idx) * 6, z: n.z * stackScale },
          liveAx * 0.8,
          liveAy + t * 0.35,
          cx,
          cy
        )
      );

      ctx.strokeStyle = 'rgba(106, 95, 193, 0.38)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      projOrbit.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.stroke();

      // 3. Layered 3D PDF Sheets
      const floatY = Math.sin(t * 1.1) * 8;
      sheets.forEach((sheet, sIdx) => {
        const pts = sheet.verts.map((v) =>
          rotateAndProject(
            {
              x: v.x * stackScale,
              y: v.y * stackScale + floatY,
              z: (v.z + Math.sin(t * 0.9 + sIdx * 0.8) * 6) * stackScale,
            },
            liveAx,
            liveAy,
            cx,
            cy
          )
        );

        ctx.beginPath();
        pts.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.closePath();
        ctx.fillStyle = sheet.fill;
        ctx.fill();
        ctx.lineWidth = sIdx === 2 ? 2 : 1.4;
        ctx.strokeStyle = sheet.stroke;
        ctx.stroke();

        // Draw crisp wireframe text lines on the front PDF sheet
        if (sIdx === 2) {
          const lineSpecs = [
            { y: -78, x1: -64, x2: 20, color: '#c2ef4e', w: 3 },
            { y: -56, x1: -64, x2: 64, color: 'rgba(255,255,255,0.45)', w: 2 },
            { y: -38, x1: -64, x2: 46, color: 'rgba(255,255,255,0.32)', w: 2 },
            { y: -6, x1: -64, x2: 64, color: 'rgba(250,127,170,0.85)', w: 2.5 },
            { y: 14, x1: -64, x2: 52, color: 'rgba(189,184,192,0.45)', w: 2 },
            { y: 34, x1: -64, x2: 38, color: 'rgba(189,184,192,0.35)', w: 2 },
            { y: 66, x1: -64, x2: 64, color: 'rgba(106,95,193,0.65)', w: 2 },
            { y: 84, x1: -64, x2: 18, color: 'rgba(194,239,78,0.8)', w: 2.5 },
          ];
          lineSpecs.forEach((ls) => {
            const p1 = rotateAndProject({ x: ls.x1 * stackScale, y: ls.y * stackScale + floatY, z: 18 * stackScale }, liveAx, liveAy, cx, cy);
            const p2 = rotateAndProject({ x: ls.x2 * stackScale, y: ls.y * stackScale + floatY, z: 18 * stackScale }, liveAx, liveAy, cx, cy);
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.strokeStyle = ls.color;
            ctx.lineWidth = ls.w;
            ctx.lineCap = 'round';
            ctx.stroke();
          });

          // Corner fold accent dot
          const corner = rotateAndProject({ x: 64 * stackScale, y: -88 * stackScale + floatY, z: 20 * stackScale }, liveAx, liveAy, cx, cy);
          ctx.beginPath();
          ctx.arc(corner.x, corner.y, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = '#fa7faa';
          ctx.fill();
        }
      });

      // 4. Orbiting nodes on top
      projOrbit.forEach((p, idx) => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, idx % 3 === 0 ? 3.5 : 2, 0, Math.PI * 2);
        ctx.fillStyle = idx % 3 === 0 ? '#c2ef4e' : idx % 2 === 0 ? '#fa7faa' : '#ffffff';
        ctx.fill();
      });

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className={`pointer-events-none select-none ${className}`}
      aria-hidden="true"
    />
  );
};
