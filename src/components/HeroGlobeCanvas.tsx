import { useEffect, useRef } from 'react';
import type { ThemeMode } from '../data/advisoryData';

interface HubPoint {
  name: string;
  lat: number;
  lon: number;
}

interface HeroGlobeCanvasProps {
  theme: ThemeMode;
}

const HUBS: HubPoint[] = [
  { name: 'NEW YORK', lat: 40.7, lon: -74.0 },
  { name: 'SANTIAGO', lat: -33.4, lon: -70.6 },
  { name: 'MADRID', lat: 40.4, lon: -3.7 },
  { name: 'LONDON', lat: 51.5, lon: -0.1 },
  { name: 'SÃO PAULO', lat: -23.5, lon: -46.6 },
  { name: 'TOKYO', lat: 35.6, lon: 139.6 },
];

const ARCS: [number, number][] = [
  [0, 1],
  [0, 3],
  [1, 4],
  [2, 3],
  [0, 5],
  [2, 4],
];

function project3D(
  latDeg: number,
  lonDeg: number,
  rotLon: number,
  tiltX: number,
  cx: number,
  cy: number,
  r: number
) {
  const lat = (latDeg * Math.PI) / 180;
  const lon = (lonDeg * Math.PI) / 180 + rotLon;

  const x0 = r * Math.cos(lat) * Math.sin(lon);
  const y0 = -r * Math.sin(lat);
  const z0 = r * Math.cos(lat) * Math.cos(lon);

  const y1 = y0 * Math.cos(tiltX) - z0 * Math.sin(tiltX);
  const z1 = y0 * Math.sin(tiltX) + z0 * Math.cos(tiltX);

  return { x: cx + x0, y: cy + y1, z: z1 };
}

export function HeroGlobeCanvas({ theme }: HeroGlobeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef<ThemeMode>(theme);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = 0;
    let h = 0;
    let mouseX = 0;
    let mouseY = 0;
    let rot = 0.6;
    let pulse = 0;
    let animId = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.offsetWidth;
      h = canvas.offsetHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const handleMouseMove = (e: MouseEvent) => {
      mouseX = (e.clientX / window.innerWidth - 0.5) * 0.55;
      mouseY = (e.clientY / window.innerHeight - 0.5) * 0.35;
    };

    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', handleMouseMove);
    resize();

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const drawFrame = () => {
      const isLight = themeRef.current === 'light';
      ctx.clearRect(0, 0, w, h);
      if (!prefersReducedMotion) {
        rot += 0.0028;
        pulse += 0.025;
      }

      const cx = w > 980 ? w * 0.58 : w * 0.5;
      const cy = h * 0.53;
      const r = Math.min(w, h) * (w > 980 ? 0.38 : 0.32);
      const tilt = 0.24 + mouseY * 0.4;

      const grad = ctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r * 1.35);
      grad.addColorStop(0, isLight ? 'rgba(36, 65, 78, 0.12)' : 'rgba(62, 108, 128, 0.24)');
      grad.addColorStop(0.55, isLight ? 'rgba(77, 124, 145, 0.06)' : 'rgba(22, 43, 53, 0.12)');
      grad.addColorStop(1, 'transparent');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.35, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = isLight ? 'rgba(24, 54, 66, 0.26)' : 'rgba(118, 168, 188, 0.32)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      [-60, -30, 0, 30, 60].forEach((lat) => {
        ctx.strokeStyle =
          lat === 0
            ? isLight
              ? 'rgba(24, 54, 66, 0.28)'
              : 'rgba(147, 191, 209, 0.35)'
            : isLight
            ? 'rgba(24, 54, 66, 0.14)'
            : 'rgba(118, 168, 188, 0.22)';
        ctx.lineWidth = lat === 0 ? 1.2 : 0.85;
        ctx.beginPath();
        for (let lon = -180; lon <= 180; lon += 10) {
          const pt = project3D(lat, lon, rot + mouseX, tilt, cx, cy, r);
          if (lon === -180) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();
      });

      for (let lon = 0; lon < 360; lon += 30) {
        ctx.strokeStyle = isLight ? 'rgba(24, 54, 66, 0.14)' : 'rgba(118, 168, 188, 0.22)';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        for (let lat = -90; lat <= 90; lat += 8) {
          const pt = project3D(lat, lon, rot + mouseX, tilt, cx, cy, r);
          if (lat === -90) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();
      }

      const projHubs = HUBS.map((hb) => ({
        ...hb,
        ...project3D(hb.lat, hb.lon, rot + mouseX, tilt, cx, cy, r),
      }));

      ARCS.forEach(([i, j], idx) => {
        const a = projHubs[i];
        const b = projHubs[j];
        if (a.z > -r * 0.25 && b.z > -r * 0.25) {
          const midX = (a.x + b.x) / 2;
          const midY = (a.y + b.y) / 2 - r * 0.24;

          ctx.strokeStyle = isLight ? 'rgba(24, 54, 66, 0.34)' : 'rgba(147, 191, 209, 0.48)';
          ctx.lineWidth = 1.35;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.quadraticCurveTo(midX, midY, b.x, b.y);
          ctx.stroke();

          const t = (pulse * 0.35 + idx * 0.23) % 1;
          const inv = 1 - t;
          const px = inv * inv * a.x + 2 * inv * t * midX + t * t * b.x;
          const py = inv * inv * a.y + 2 * inv * t * midY + t * t * b.y;

          ctx.fillStyle = '#FF4B3E';
          ctx.beginPath();
          ctx.arc(px, py, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      ctx.font = '700 10.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      projHubs.forEach((hb) => {
        if (hb.z > 0) {
          const haloR = 6 + Math.sin(pulse * 1.6) * 3;
          ctx.fillStyle = 'rgba(255, 75, 62, 0.28)';
          ctx.beginPath();
          ctx.arc(hb.x, hb.y, haloR, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#FF4B3E';
          ctx.beginPath();
          ctx.arc(hb.x, hb.y, 4, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = isLight ? '#0D181E' : '#FFFFFF';
          ctx.fillText(hb.name, hb.x + 9, hb.y + 3.5);
        }
      });

      animId = requestAnimationFrame(drawFrame);
    };

    animId = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', handleMouseMove);
    };
  }, []);

  return <canvas ref={canvasRef} id="heroGlobeCanvas" aria-hidden="true" />;
}
