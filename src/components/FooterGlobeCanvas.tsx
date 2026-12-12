import { useEffect, useRef } from 'react';
import type { ThemeMode } from '../data/advisoryData';

interface FooterGlobeCanvasProps {
  theme: ThemeMode;
}

type LatLon = [number, number];

// Simplified world continent polygons [lat, lon] for translucent holographic globe rendering (no networks)
const CONTINENT_POLYGONS: LatLon[][] = [
  // North & Central America
  [
    [70, -162],
    [71, -156],
    [69, -135],
    [68, -115],
    [70, -95],
    [63, -90],
    [58, -93],
    [53, -80],
    [60, -70],
    [54, -56],
    [47, -53],
    [44, -66],
    [41, -70],
    [35, -75],
    [25, -80],
    [30, -85],
    [29, -95],
    [21, -97],
    [21, -87],
    [15, -84],
    [9, -79],
    [8, -77],
    [14, -92],
    [19, -104],
    [24, -110],
    [32, -117],
    [38, -123],
    [48, -125],
    [58, -137],
    [61, -150],
    [60, -164],
    [65, -168],
  ],
  // Greenland
  [
    [82, -35],
    [81, -18],
    [76, -19],
    [70, -22],
    [61, -43],
    [60, -46],
    [68, -53],
    [76, -68],
    [80, -55],
  ],
  // South America
  [
    [11, -74],
    [10, -62],
    [5, -52],
    [0, -49],
    [-6, -35],
    [-13, -38],
    [-22, -41],
    [-26, -48],
    [-34, -53],
    [-38, -58],
    [-44, -65],
    [-52, -68],
    [-55, -67],
    [-52, -75],
    [-42, -74],
    [-33, -71],
    [-18, -70],
    [-12, -77],
    [-5, -81],
    [2, -79],
    [8, -77],
  ],
  // Europe
  [
    [36, -9],
    [37, -6],
    [43, -9],
    [44, -1],
    [48, -4],
    [51, 2],
    [54, 8],
    [57, 9],
    [55, 12],
    [59, 10],
    [62, 5],
    [69, 18],
    [71, 27],
    [69, 33],
    [65, 40],
    [66, 58],
    [58, 58],
    [50, 48],
    [46, 38],
    [45, 30],
    [41, 29],
    [38, 24],
    [40, 18],
    [44, 12],
    [43, 5],
    [39, 0],
    [36, -5],
  ],
  // Great Britain & Ireland
  [
    [50, -5],
    [54, -3],
    [58, -5],
    [57, -2],
    [52, 1],
  ],
  // Africa
  [
    [35, -6],
    [37, 10],
    [32, 15],
    [31, 32],
    [22, 37],
    [12, 44],
    [11, 51],
    [2, 45],
    [-4, 40],
    [-11, 40],
    [-18, 36],
    [-26, 33],
    [-34, 25],
    [-34, 18],
    [-22, 14],
    [-12, 13],
    [-4, 11],
    [4, 9],
    [5, 1],
    [5, -8],
    [14, -17],
    [21, -17],
    [28, -13],
  ],
  // Madagascar
  [
    [-12, 49],
    [-18, 49],
    [-25, 47],
    [-24, 44],
    [-16, 44],
  ],
  // Asia
  [
    [41, 29],
    [42, 41],
    [37, 36],
    [30, 32],
    [28, 35],
    [13, 45],
    [16, 53],
    [23, 59],
    [25, 56],
    [29, 49],
    [26, 57],
    [25, 66],
    [21, 72],
    [8, 77],
    [15, 80],
    [22, 88],
    [16, 97],
    [8, 98],
    [2, 103],
    [10, 106],
    [21, 107],
    [23, 116],
    [31, 121],
    [38, 121],
    [40, 124],
    [35, 129],
    [42, 131],
    [52, 141],
    [60, 150],
    [61, 164],
    [66, 178],
    [71, 175],
    [73, 140],
    [76, 105],
    [74, 80],
    [69, 62],
    [66, 58],
    [55, 58],
    [46, 48],
    [41, 41],
  ],
  // Japan
  [
    [31, 130],
    [35, 137],
    [39, 141],
    [44, 144],
    [43, 140],
    [37, 137],
    [34, 132],
  ],
  // SE Maritime (Sumatra / Java / Borneo)
  [
    [5, 96],
    [-5, 105],
    [-8, 114],
    [-6, 106],
    [1, 102],
  ],
  [
    [6, 116],
    [1, 118],
    [-3, 115],
    [-2, 110],
    [3, 111],
  ],
  // Australia
  [
    [-12, 130],
    [-12, 136],
    [-15, 136],
    [-12, 142],
    [-19, 147],
    [-28, 153],
    [-37, 150],
    [-38, 141],
    [-34, 135],
    [-32, 128],
    [-34, 115],
    [-22, 114],
    [-16, 123],
  ],
];

function pointInPolygon(lat: number, lon: number, poly: LatLon[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const yi = poly[i][0];
    const xi = poly[i][1];
    const yj = poly[j][0];
    const xj = poly[j][1];
    const intersect =
      yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function buildWorldDots(): LatLon[] {
  const dots: LatLon[] = [];
  const latStep = 3.6;
  for (let lat = -56; lat <= 82; lat += latStep) {
    const cosLat = Math.max(0.28, Math.cos((lat * Math.PI) / 180));
    const lonStep = latStep / cosLat;
    for (let lon = -178; lon < 180; lon += lonStep) {
      if (CONTINENT_POLYGONS.some((poly) => pointInPolygon(lat, lon, poly))) {
        dots.push([lat, lon]);
      }
    }
  }
  return dots;
}

const WORLD_LAND_DOTS = buildWorldDots();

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

    const size = 210;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rot = -0.35;
    let animId = 0;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const drawFrame = () => {
      const isLight = themeRef.current === 'light';
      ctx.clearRect(0, 0, size, size);

      if (!prefersReducedMotion) {
        rot += 0.0042;
      }

      const cx = size / 2;
      const cy = size / 2;
      const r = 84;
      const tilt = 0.24;

      // Translucent ambient sphere halo
      const halo = ctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r * 1.22);
      halo.addColorStop(0, isLight ? 'rgba(29, 78, 99, 0.07)' : 'rgba(137, 194, 217, 0.10)');
      halo.addColorStop(0.65, isLight ? 'rgba(29, 78, 99, 0.025)' : 'rgba(38, 72, 94, 0.06)');
      halo.addColorStop(1, 'transparent');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.22, 0, Math.PI * 2);
      ctx.fill();

      // Subtle outer sphere rim
      ctx.strokeStyle = isLight ? 'rgba(29, 78, 99, 0.20)' : 'rgba(137, 194, 217, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      // Translucent latitude parallels
      [-60, -30, 0, 30, 60].forEach((lat) => {
        ctx.strokeStyle =
          lat === 0
            ? isLight
              ? 'rgba(29, 78, 99, 0.16)'
              : 'rgba(137, 194, 217, 0.18)'
            : isLight
              ? 'rgba(29, 78, 99, 0.08)'
              : 'rgba(137, 194, 217, 0.09)';
        ctx.lineWidth = lat === 0 ? 0.85 : 0.65;
        ctx.beginPath();
        for (let lon = -180; lon <= 180; lon += 10) {
          const pt = projectPoint(lat, lon, rot, tilt, cx, cy, r);
          if (lon === -180) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();
      });

      // Translucent longitude meridians
      for (let lon = 0; lon < 360; lon += 30) {
        ctx.strokeStyle = isLight ? 'rgba(29, 78, 99, 0.08)' : 'rgba(137, 194, 217, 0.09)';
        ctx.lineWidth = 0.65;
        ctx.beginPath();
        for (let lat = -90; lat <= 90; lat += 10) {
          const pt = projectPoint(lat, lon, rot, tilt, cx, cy, r);
          if (lat === -90) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();
      }

      // Faint coastline outlines on front hemisphere
      ctx.lineWidth = 0.75;
      CONTINENT_POLYGONS.forEach((poly) => {
        let drawing = false;
        ctx.beginPath();
        for (let i = 0; i <= poly.length; i++) {
          const [lat, lon] = poly[i % poly.length];
          const pt = projectPoint(lat, lon, rot, tilt, cx, cy, r);
          if (pt.z > -r * 0.04) {
            if (!drawing) {
              ctx.moveTo(pt.x, pt.y);
              drawing = true;
            } else {
              ctx.lineTo(pt.x, pt.y);
            }
          } else {
            drawing = false;
          }
        }
        ctx.strokeStyle = isLight ? 'rgba(29, 78, 99, 0.16)' : 'rgba(137, 194, 217, 0.20)';
        ctx.stroke();
      });

      // Back-hemisphere continent dots (very transparent for holographic depth)
      WORLD_LAND_DOTS.forEach(([lat, lon]) => {
        const pt = projectPoint(lat, lon, rot, tilt, cx, cy, r);
        if (pt.z <= 0) {
          ctx.fillStyle = isLight ? 'rgba(29, 78, 99, 0.05)' : 'rgba(137, 194, 217, 0.06)';
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 0.9, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      // Front-hemisphere continent dots (translucent depth-shaded map)
      WORLD_LAND_DOTS.forEach(([lat, lon]) => {
        const pt = projectPoint(lat, lon, rot, tilt, cx, cy, r);
        if (pt.z > 0) {
          const depth = Math.min(1, pt.z / r);
          const alpha = isLight ? 0.14 + depth * 0.24 : 0.14 + depth * 0.30;
          ctx.fillStyle = isLight
            ? `rgba(29, 78, 99, ${alpha.toFixed(3)})`
            : `rgba(148, 208, 232, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 0.95 + depth * 0.45, 0, Math.PI * 2);
          ctx.fill();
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
      width={210}
      height={210}
      aria-hidden="true"
    />
  );
}
