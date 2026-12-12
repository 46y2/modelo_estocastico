import { useEffect, useRef } from 'react';
import type { ThemeMode } from '../data/advisoryData';

interface HeroGlobeCanvasProps {
  theme: ThemeMode;
}

interface NeuralNode {
  bx: number; // normalized [0..1]
  by: number;
  ampX: number;
  ampY: number;
  speed: number;
  phase: number;
  radius: number;
  axonTips: { angle: number; len: number; curve: number }[];
}

interface NeuralLink {
  a: number;
  b: number;
  bend: number;
  strength: number;
}

interface SynapticPulse {
  linkIdx: number;
  t: number;
  speed: number;
  dir: 1 | -1;
  accent: boolean;
}

function createSeededRng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildNeuralTopology() {
  const rng = createSeededRng(4622026);
  const nodes: NeuralNode[] = [];

  // Curated airy distribution biased gently toward center/right so hero typography stays ultra-legible
  const anchors: [number, number][] = [
    [0.14, 0.22],
    [0.24, 0.72],
    [0.32, 0.36],
    [0.39, 0.16],
    [0.42, 0.58],
    [0.46, 0.84],
    [0.52, 0.30],
    [0.55, 0.48],
    [0.58, 0.70],
    [0.64, 0.18],
    [0.67, 0.39],
    [0.69, 0.57],
    [0.72, 0.82],
    [0.78, 0.25],
    [0.81, 0.46],
    [0.84, 0.68],
    [0.90, 0.16],
    [0.92, 0.37],
    [0.93, 0.58],
    [0.89, 0.84],
    [0.10, 0.48],
    [0.35, 0.86],
  ];

  anchors.forEach(([ax, ay]) => {
    const tipsCount = 2 + Math.floor(rng() * 2);
    const axonTips = Array.from({ length: tipsCount }, () => ({
      angle: rng() * Math.PI * 2,
      len: 18 + rng() * 34,
      curve: (rng() - 0.5) * 20,
    }));

    nodes.push({
      bx: ax + (rng() - 0.5) * 0.03,
      by: ay + (rng() - 0.5) * 0.04,
      ampX: 6 + rng() * 11,
      ampY: 6 + rng() * 11,
      speed: 0.35 + rng() * 0.45,
      phase: rng() * Math.PI * 2,
      radius: 1.9 + rng() * 1.9,
      axonTips,
    });
  });

  const links: NeuralLink[] = [];
  const seen = new Set<string>();

  // Connect each node to 2–3 nearest neighbors within comfortable distance for subtle filaments
  for (let i = 0; i < nodes.length; i++) {
    const dists: { j: number; d: number }[] = [];
    for (let j = 0; j < nodes.length; j++) {
      if (i === j) continue;
      const dx = nodes[i].bx - nodes[j].bx;
      const dy = nodes[i].by - nodes[j].by;
      const d = Math.hypot(dx, dy);
      if (d < 0.27) {
        dists.push({ j, d });
      }
    }
    dists.sort((u, v) => u.d - v.d);
    const maxConnect = i % 3 === 0 ? 3 : 2;
    for (let k = 0; k < Math.min(maxConnect, dists.length); k++) {
      const j = dists[k].j;
      const key = i < j ? `${i}-${j}` : `${j}-${i}`;
      if (!seen.has(key)) {
        seen.add(key);
        links.push({
          a: i,
          b: j,
          bend: (rng() - 0.5) * 58,
          strength: Math.max(0.45, 1 - dists[k].d / 0.28),
        });
      }
    }
  }

  const pulses: SynapticPulse[] = Array.from({ length: 12 }, (_, idx) => ({
    linkIdx: idx % Math.max(1, links.length),
    t: rng(),
    speed: 0.0024 + rng() * 0.0022,
    dir: idx % 2 === 0 ? 1 : -1,
    accent: idx % 5 === 0,
  }));

  return { nodes, links, pulses };
}

const TOPOLOGY = buildNeuralTopology();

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
    let time = 0;
    let animId = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.offsetWidth;
      h = canvas.offsetHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    window.addEventListener('resize', resize);
    resize();

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const { nodes, links, pulses } = TOPOLOGY;

    const drawFrame = () => {
      const isLight = themeRef.current === 'light';
      ctx.clearRect(0, 0, w, h);

      if (!prefersReducedMotion) {
        time += 0.014;
      }

      // Compute current organic positions
      const pts = nodes.map((n) => ({
        x: n.bx * w + Math.sin(time * n.speed + n.phase) * n.ampX,
        y: n.by * h + Math.cos(time * n.speed * 0.85 + n.phase * 1.1) * n.ampY,
        node: n,
      }));

      // Very subtle organic ambient glow behind right-center neural cluster
      const ambientX = w > 980 ? w * 0.62 : w * 0.55;
      const ambientY = h * 0.48;
      const ambientR = Math.max(w, h) * 0.42;
      const ambientGrad = ctx.createRadialGradient(ambientX, ambientY, 10, ambientX, ambientY, ambientR);
      ambientGrad.addColorStop(0, isLight ? 'rgba(47, 94, 118, 0.06)' : 'rgba(98, 175, 212, 0.08)');
      ambientGrad.addColorStop(0.55, isLight ? 'rgba(74, 124, 155, 0.02)' : 'rgba(38, 72, 94, 0.04)');
      ambientGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = ambientGrad;
      ctx.fillRect(0, 0, w, h);

      // Helper for link control point
      const getCurve = (link: NeuralLink) => {
        const p1 = pts[link.a];
        const p2 = pts[link.b];
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const len = Math.max(1, Math.hypot(dx, dy));
        const nx = -dy / len;
        const ny = dx / len;
        const cx = (p1.x + p2.x) * 0.5 + nx * link.bend;
        const cy = (p1.y + p2.y) * 0.5 + ny * link.bend;
        return { p1, p2, cx, cy };
      };

      // 1. Soft outer neural glow filaments (drawn first, airy opacity)
      ctx.lineCap = 'round';
      links.forEach((link) => {
        const { p1, p2, cx, cy } = getCurve(link);
        ctx.strokeStyle = isLight
          ? `rgba(29, 78, 99, ${(0.045 * link.strength).toFixed(3)})`
          : `rgba(120, 198, 232, ${(0.075 * link.strength).toFixed(3)})`;
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.quadraticCurveTo(cx, cy, p2.x, p2.y);
        ctx.stroke();

        // Crisp delicate inner axon line
        ctx.strokeStyle = isLight
          ? `rgba(29, 78, 99, ${(0.14 * link.strength).toFixed(3)})`
          : `rgba(137, 194, 217, ${(0.22 * link.strength).toFixed(3)})`;
        ctx.lineWidth = 0.95;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.quadraticCurveTo(cx, cy, p2.x, p2.y);
        ctx.stroke();
      });

      // 2. Subtle fine dendritic branches tapering off nodes
      pts.forEach((p, idx) => {
        p.node.axonTips.forEach((tip, tIdx) => {
          const sway = Math.sin(time * 0.7 + idx + tIdx) * 0.12;
          const ang = tip.angle + sway;
          const ex = p.x + Math.cos(ang) * tip.len;
          const ey = p.y + Math.sin(ang) * tip.len;
          const mx = (p.x + ex) * 0.5 - Math.sin(ang) * tip.curve * 0.45;
          const my = (p.y + ey) * 0.5 + Math.cos(ang) * tip.curve * 0.45;

          const grad = ctx.createLinearGradient(p.x, p.y, ex, ey);
          grad.addColorStop(
            0,
            isLight ? 'rgba(29, 78, 99, 0.14)' : 'rgba(137, 194, 217, 0.20)'
          );
          grad.addColorStop(1, 'transparent');

          ctx.strokeStyle = grad;
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.quadraticCurveTo(mx, my, ex, ey);
          ctx.stroke();
        });
      });

      // 3. Traveling synaptic pulses along curves with gentle luminous glow
      pulses.forEach((pulse) => {
        if (links.length === 0) return;
        if (!prefersReducedMotion) {
          pulse.t += pulse.speed * pulse.dir;
          if (pulse.t > 1) {
            pulse.t = 0;
            pulse.linkIdx = (pulse.linkIdx + 3) % links.length;
          } else if (pulse.t < 0) {
            pulse.t = 1;
            pulse.linkIdx = (pulse.linkIdx + 5) % links.length;
          }
        }

        const link = links[pulse.linkIdx];
        const { p1, p2, cx, cy } = getCurve(link);
        const t = pulse.t;
        const inv = 1 - t;
        const px = inv * inv * p1.x + 2 * inv * t * cx + t * t * p2.x;
        const py = inv * inv * p1.y + 2 * inv * t * cy + t * t * p2.y;
        const fade = Math.sin(t * Math.PI);

        const glowR = 11;
        const pGrad = ctx.createRadialGradient(px, py, 0.5, px, py, glowR);
        if (pulse.accent) {
          pGrad.addColorStop(0, `rgba(255, 75, 62, ${(0.65 * fade).toFixed(3)})`);
          pGrad.addColorStop(0.45, `rgba(255, 75, 62, ${(0.18 * fade).toFixed(3)})`);
        } else if (isLight) {
          pGrad.addColorStop(0, `rgba(29, 78, 99, ${(0.55 * fade).toFixed(3)})`);
          pGrad.addColorStop(0.45, `rgba(74, 124, 155, ${(0.18 * fade).toFixed(3)})`);
        } else {
          pGrad.addColorStop(0, `rgba(175, 226, 250, ${(0.72 * fade).toFixed(3)})`);
          pGrad.addColorStop(0.45, `rgba(110, 185, 224, ${(0.24 * fade).toFixed(3)})`);
        }
        pGrad.addColorStop(1, 'transparent');

        ctx.fillStyle = pGrad;
        ctx.beginPath();
        ctx.arc(px, py, glowR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = pulse.accent
          ? `rgba(255, 110, 96, ${(0.85 * fade).toFixed(3)})`
          : isLight
            ? `rgba(29, 78, 99, ${(0.75 * fade).toFixed(3)})`
            : `rgba(225, 245, 255, ${(0.85 * fade).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, 1.5, 0, Math.PI * 2);
        ctx.fill();
      });

      // 4. Soma nodes with subtle breathing radial glow
      pts.forEach((p, idx) => {
        const pulseScale = 0.85 + 0.15 * Math.sin(time * 1.4 + idx * 0.9);
        const haloR = (p.node.radius * 5.2) * pulseScale;
        const halo = ctx.createRadialGradient(p.x, p.y, 0.5, p.x, p.y, haloR);
        halo.addColorStop(
          0,
          isLight ? 'rgba(29, 78, 99, 0.22)' : 'rgba(137, 194, 217, 0.34)'
        );
        halo.addColorStop(
          0.45,
          isLight ? 'rgba(74, 124, 155, 0.08)' : 'rgba(92, 165, 204, 0.12)'
        );
        halo.addColorStop(1, 'transparent');

        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(p.x, p.y, haloR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = isLight ? 'rgba(29, 78, 99, 0.58)' : 'rgba(195, 232, 248, 0.72)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.node.radius, 0, Math.PI * 2);
        ctx.fill();
      });

      if (!prefersReducedMotion) {
        animId = requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} id="heroGlobeCanvas" aria-hidden="true" />;
}
