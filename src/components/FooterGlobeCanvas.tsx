import { useEffect, useRef } from 'react';
import type { ThemeMode } from '../data/advisoryData';

interface FooterNode {
  lat: number;
  lon: number;
  primary?: boolean;
}

interface FooterGlobeCanvasProps {
  theme: ThemeMode;
}

const NETWORK_NODES: FooterNode[] = [
  { lat: -33.4, lon: -70.6, primary: true }, // Santiago
  { lat: 40.7, lon: -74.0, primary: true }, // New York
  { lat: 40.4, lon: -3.7, primary: true }, // Madrid
  { lat: 51.5, lon: -0.1 }, // London
  { lat: -23.5, lon: -46.6 }, // Sao Paulo
  { lat: 19.4, lon: -99.1 }, // Mexico City
  { lat: 50.1, lon: 8.6 }, // Frankfurt
  { lat: 35.6, lon: 139.6, primary: true }, // Tokyo
  { lat: 1.3, lon: 103.8 }, // Singapore
  { lat: 37.7, lon: -122.4 }, // San Francisco
];

const NETWORK_LINKS: [number, number][] = [
  [0, 1],
  [0, 4],
  [0, 5],
  [1, 2],
  [1, 3],
  [1, 9],
  [2, 3],
  [2, 6],
  [3, 6],
  [4, 2],
  [5, 9],
  [6, 8],
  [7, 8],
  [7, 9],
];

function projectPoint(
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

export function FooterGlobeCanvas({ theme }: FooterGlobeCanvasProps) {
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

    const size = 160;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rot = 0.4;
    let pulse = 0;
    let animId = 0;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const drawFrame = () => {
      const isLight = themeRef.current === 'light';
      ctx.clearRect(0, 0, size, size);

      if (!prefersReducedMotion) {
        rot += 0.0055;
        pulse += 0.032;
      }

      const cx = size / 2;
      const cy = size / 2;
      const r = 60;
      const tilt = 0.28;

      // Ambient sphere glow
      const halo = ctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r * 1.25);
      halo.addColorStop(0, isLight ? 'rgba(29, 78, 99, 0.12)' : 'rgba(137, 194, 217, 0.18)');
      halo.addColorStop(0.65, isLight ? 'rgba(29, 78, 99, 0.04)' : 'rgba(17, 32, 41, 0.16)');
      halo.addColorStop(1, 'transparent');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.25, 0, Math.PI * 2);
      ctx.fill();

      // Sphere outer outline
      ctx.strokeStyle = isLight ? 'rgba(29, 78, 99, 0.34)' : 'rgba(137, 194, 217, 0.36)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      // Latitude parallels
      [-45, 0, 45].forEach((lat) => {
        ctx.strokeStyle =
          lat === 0
            ? isLight
              ? 'rgba(29, 78, 99, 0.28)'
              : 'rgba(137, 194, 217, 0.32)'
            : isLight
            ? 'rgba(29, 78, 99, 0.14)'
            : 'rgba(118, 168, 188, 0.18)';
        ctx.lineWidth = lat === 0 ? 1 : 0.75;
        ctx.beginPath();
        for (let lon = -180; lon <= 180; lon += 12) {
          const pt = projectPoint(lat, lon, rot, tilt, cx, cy, r);
          if (lon === -180) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();
      });

      // Longitude meridians
      for (let lon = 0; lon < 360; lon += 45) {
        ctx.strokeStyle = isLight ? 'rgba(29, 78, 99, 0.14)' : 'rgba(118, 168, 188, 0.18)';
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        for (let lat = -90; lat <= 90; lat += 10) {
          const pt = projectPoint(lat, lon, rot, tilt, cx, cy, r);
          if (lat === -90) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();
      }

      const projected = NETWORK_NODES.map((node) => ({
        ...node,
        ...projectPoint(node.lat, node.lon, rot, tilt, cx, cy, r),
      }));

      // Connections & signal pulses
      NETWORK_LINKS.forEach(([i, j], idx) => {
        const a = projected[i];
        const b = projected[j];
        if (a.z > -r * 0.32 && b.z > -r * 0.32) {
          const frontFactor = Math.min(1, Math.max(0.25, (a.z + b.z + r) / (2 * r)));
          const midX = (a.x + b.x) / 2;
          const midY = (a.y + b.y) / 2 - r * 0.2;

          ctx.strokeStyle = isLight
            ? `rgba(29, 78, 99, ${(0.18 + frontFactor * 0.28).toFixed(2)})`
            : `rgba(137, 194, 217, ${(0.22 + frontFactor * 0.36).toFixed(2)})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.quadraticCurveTo(midX, midY, b.x, b.y);
          ctx.stroke();

          if (a.z > -r * 0.05 && b.z > -r * 0.05) {
            const t = (pulse * 0.38 + idx * 0.19) % 1;
            const inv = 1 - t;
            const px = inv * inv * a.x + 2 * inv * t * midX + t * t * b.x;
            const py = inv * inv * a.y + 2 * inv * t * midY + t * t * b.y;

            ctx.fillStyle = '#FF4B3E';
            ctx.beginPath();
            ctx.arc(px, py, 1.9, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      });

      // Back-hemisphere faint nodes first, then front-hemisphere nodes
      projected.forEach((node) => {
        if (node.z <= 0) {
          ctx.fillStyle = isLight ? 'rgba(29, 78, 99, 0.25)' : 'rgba(137, 194, 217, 0.24)';
          ctx.beginPath();
          ctx.arc(node.x, node.y, 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      projected.forEach((node, idx) => {
        if (node.z > 0) {
          if (node.primary) {
            const haloR = 4.4 + Math.sin(pulse * 1.8 + idx) * 1.6;
            ctx.fillStyle = 'rgba(255, 75, 62, 0.26)';
            ctx.beginPath();
            ctx.arc(node.x, node.y, haloR, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#FF4B3E';
            ctx.beginPath();
            ctx.arc(node.x, node.y, 2.6, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = isLight ? '#1D4E63' : '#89C2D9';
            ctx.beginPath();
            ctx.arc(node.x, node.y, 2.1, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      });

      if (!prefersReducedMotion) {
        animId = requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();

    return () => {
      cancelAnimationFrame(animId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="footer-globe-canvas"
      width={160}
      height={160}
      aria-hidden="true"
    />
  );
}
