import { useEffect, useRef } from 'react';
import type { ThemeMode } from '../data/advisoryData';

interface HeroGlobeCanvasProps {
  theme: ThemeMode;
}

interface SomaDef {
  bx: number;
  by: number;
  z: number;
  r: number;
  ampX: number;
  ampY: number;
  spd: number;
  ph: number;
  dendrites: number;
}

interface FilamentDef {
  sIdx: number;
  z: number;
  baseAng: number;
  len: number;
  bend1: number;
  bend2: number;
  width: number;
  opacity: number;
  swayPh: number;
  swayAmp: number;
  hasBranch: boolean;
  branchT: number;
  branchAngle: number;
  branchLen: number;
  isCoralTint: boolean;
}

interface BridgeDef {
  a: number;
  b: number;
  bend: number;
  width: number;
  opacity: number;
}

interface PulseDef {
  onBridge: boolean;
  refIdx: number;
  p: number;
  speed: number;
  dir: 1 | -1;
  coral: boolean;
  size: number;
}

interface SparkDef {
  bx: number;
  by: number;
  z: number;
  r: number;
  coral: boolean;
  vx: number;
  vy: number;
  ph: number;
  twinkle: number;
}

function createMulberry32(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let r = Math.imul(s ^ (s >>> 15), 1 | s);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function buildVolumetricTopology() {
  const rng = createMulberry32(4622026);

  // 4 depth-staged volumetric neuron somas (right-biased so left editorial typography stays razor-sharp)
  const somas: SomaDef[] = [
    { bx: 0.78, by: 0.56, z: 1.18, r: 17, ampX: 10, ampY: 12, spd: 0.36, ph: 0.2, dendrites: 22 },
    { bx: 0.85, by: 0.22, z: 0.96, r: 13, ampX: 9, ampY: 10, spd: 0.42, ph: 1.9, dendrites: 18 },
    { bx: 0.62, by: 0.78, z: 0.68, r: 9.5, ampX: 7, ampY: 8, spd: 0.3, ph: 3.4, dendrites: 14 },
    { bx: 0.94, by: 0.74, z: 0.56, r: 8, ampX: 6, ampY: 7, spd: 0.28, ph: 4.8, dendrites: 12 },
  ];

  const filaments: FilamentDef[] = [];
  somas.forEach((soma, sIdx) => {
    for (let i = 0; i < soma.dendrites; i++) {
      const baseAng = (Math.PI * 2 * i) / soma.dendrites + (rng() - 0.5) * 0.26;
      const leftBias = Math.cos(baseAng) < 0 ? 1.28 : 0.92;
      const len = (0.14 + rng() * 0.28) * leftBias * (0.72 + soma.z * 0.36);
      const bend1 = (rng() - 0.5) * 0.68;
      const bend2 = (rng() - 0.5) * 0.82;
      const width = (0.95 + rng() * 1.45) * soma.z;
      const opacity = (0.34 + rng() * 0.48) * Math.min(1, soma.z + 0.15);
      const swayPh = rng() * Math.PI * 2;
      const swayAmp = 8 + rng() * 18;
      const hasBranch = rng() > 0.44;
      const branchT = 0.42 + rng() * 0.26;
      const branchSide = rng() > 0.5 ? 1 : -1;
      const branchAngle = branchSide * (0.32 + rng() * 0.48);
      const branchLen = len * (0.34 + rng() * 0.28);

      filaments.push({
        sIdx,
        z: soma.z,
        baseAng,
        len,
        bend1,
        bend2,
        width,
        opacity,
        swayPh,
        swayAmp,
        hasBranch,
        branchT,
        branchAngle,
        branchLen,
        isCoralTint: rng() > 0.84,
      });
    }
  });

  const bridgePairs: [number, number][] = [
    [0, 1],
    [0, 2],
    [0, 3],
    [1, 3],
    [1, 2],
    [2, 3],
  ];
  const bridges: BridgeDef[] = [];
  bridgePairs.forEach(([a, b]) => {
    const count = a === 0 && b === 1 ? 3 : 2;
    for (let k = 0; k < count; k++) {
      bridges.push({
        a,
        b,
        bend: (k % 2 === 0 ? 1 : -1) * (28 + rng() * 58) + (rng() - 0.5) * 20,
        width: (0.9 + rng() * 1.1) * ((somas[a].z + somas[b].z) * 0.5),
        opacity: 0.38 + rng() * 0.32,
      });
    }
  });

  const pulses: PulseDef[] = Array.from({ length: 44 }, (_, idx) => {
    const onBridge = idx < 14;
    return {
      onBridge,
      refIdx: onBridge ? idx % bridges.length : idx % filaments.length,
      p: rng(),
      speed: 0.0022 + rng() * 0.0046,
      dir: rng() > 0.35 ? 1 : -1,
      coral: rng() > 0.52,
      size: 1.8 + rng() * 2.2,
    };
  });

  const sparks: SparkDef[] = Array.from({ length: 68 }, () => {
    const rawX = 1 - Math.pow(rng(), 1.55);
    const z = 0.35 + rng() * 1.05;
    return {
      bx: rawX,
      by: rng(),
      z,
      r: (1.1 + rng() * 2.6) * (0.65 + z * 0.55),
      coral: rng() > 0.44,
      vx: (rng() - 0.5) * 0.00018,
      vy: -0.00008 - rng() * 0.00022,
      ph: rng() * Math.PI * 2,
      twinkle: 0.8 + rng() * 1.6,
    };
  });

  return { somas, filaments, bridges, pulses, sparks };
}

function cubicPt(
  p0x: number,
  p0y: number,
  c1x: number,
  c1y: number,
  c2x: number,
  c2y: number,
  p3x: number,
  p3y: number,
  u: number
) {
  const inv = 1 - u;
  return {
    x:
      inv * inv * inv * p0x +
      3 * inv * inv * u * c1x +
      3 * inv * u * u * c2x +
      u * u * u * p3x,
    y:
      inv * inv * inv * p0y +
      3 * inv * inv * u * c1y +
      3 * inv * u * u * c2y +
      u * u * u * p3y,
  };
}

function quadPt(
  p0x: number,
  p0y: number,
  cx: number,
  cy: number,
  p2x: number,
  p2y: number,
  u: number
) {
  const inv = 1 - u;
  return {
    x: inv * inv * p0x + 2 * inv * u * cx + u * u * p2x,
    y: inv * inv * p0y + 2 * inv * u * cy + u * u * p2y,
  };
}

const BRIGHT = 0.7; // Calibrated luminance (−30%) for balanced executive presence

export function HeroGlobeCanvas({ theme }: HeroGlobeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef<ThemeMode>(theme);
  const redrawRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    themeRef.current = theme;
    redrawRef.current?.();
  }, [theme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { somas, filaments, bridges, pulses, sparks } = buildVolumetricTopology();
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let w = 0;
    let h = 0;
    let time = 0;
    let animId = 0;
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };

    const onPointerMove = (e: PointerEvent) => {
      if (!w || !h) return;
      mouse.tx = (e.clientX / w - 0.5) * 2;
      mouse.ty = (e.clientY / h - 0.5) * 2;
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('resize', resize);
    resize();

    const drawSingleFrame = () => {
      const isLight = themeRef.current === 'light';
      ctx.clearRect(0, 0, w, h);

      if (!prefersReducedMotion) {
        time += 0.012;
        mouse.x += (mouse.tx - mouse.x) * 0.045;
        mouse.y += (mouse.ty - mouse.y) * 0.045;
      }

      const scrollShift = Math.min(window.scrollY || 0, 2600) * 0.065;
      const scaleRef = Math.max(w, h);

      const sPts = somas.map((s) => ({
        x: s.bx * w + Math.sin(time * s.spd + s.ph) * s.ampX - mouse.x * 22 * s.z,
        y:
          s.by * h +
          Math.cos(time * s.spd * 0.85 + s.ph) * s.ampY -
          mouse.y * 18 * s.z -
          scrollShift * (s.z - 0.45),
        z: s.z,
        r: s.r,
        ph: s.ph,
      }));

      // 1. Atmospheric Neural Nebula behind the right-side cluster
      const nebX = sPts[0].x;
      const nebY = sPts[0].y;
      const nebR = Math.max(w, h) * 0.54;
      const neb = ctx.createRadialGradient(nebX, nebY, 12, nebX, nebY, nebR);
      if (isLight) {
        neb.addColorStop(0, `rgba(29, 75, 97, ${(0.11 * BRIGHT).toFixed(3)})`);
        neb.addColorStop(0.45, `rgba(74, 124, 155, ${(0.05 * BRIGHT).toFixed(3)})`);
        neb.addColorStop(1, 'transparent');
      } else {
        neb.addColorStop(0, `rgba(84, 178, 224, ${(0.19 * BRIGHT).toFixed(3)})`);
        neb.addColorStop(0.38, `rgba(34, 96, 134, ${(0.1 * BRIGHT).toFixed(3)})`);
        neb.addColorStop(0.75, `rgba(13, 30, 44, ${(0.03 * BRIGHT).toFixed(3)})`);
        neb.addColorStop(1, 'transparent');
      }
      ctx.fillStyle = neb;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      if (!isLight) ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';

      // 2. Inter-Soma Axonal Bridges
      const bridgeGeom = bridges.map((br) => {
        const a = sPts[br.a];
        const b = sPts[br.b];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.max(1, Math.hypot(dx, dy));
        const wave = Math.sin(time * 0.55 + br.bend) * 9;
        const cx = (a.x + b.x) * 0.5 - (dy / len) * (br.bend + wave);
        const cy = (a.y + b.y) * 0.5 + (dx / len) * (br.bend + wave);

        ctx.strokeStyle = isLight
          ? `rgba(29, 75, 97, ${(br.opacity * 0.16 * BRIGHT).toFixed(3)})`
          : `rgba(110, 195, 236, ${(br.opacity * 0.2 * BRIGHT).toFixed(3)})`;
        ctx.lineWidth = br.width * 3.1;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(cx, cy, b.x, b.y);
        ctx.stroke();

        ctx.strokeStyle = isLight
          ? `rgba(29, 75, 97, ${(br.opacity * 0.42 * BRIGHT).toFixed(3)})`
          : `rgba(165, 224, 248, ${(br.opacity * 0.52 * BRIGHT).toFixed(3)})`;
        ctx.lineWidth = br.width * 0.85;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(cx, cy, b.x, b.y);
        ctx.stroke();

        return { a, b, cx, cy };
      });

      // 3. Sweeping Organic Dendritic Filaments & Bifurcations
      const filGeom = filaments.map((f) => {
        const s = sPts[f.sIdx];
        const sway = Math.sin(time * 0.52 + f.swayPh) * 0.07;
        const ang = f.baseAng + sway;
        const dist = f.len * scaleRef;
        const ex = s.x + Math.cos(ang) * dist + Math.cos(time * 0.4 + f.swayPh) * f.swayAmp;
        const ey = s.y + Math.sin(ang) * dist + Math.sin(time * 0.45 + f.swayPh) * f.swayAmp;

        const nx = -Math.sin(ang);
        const ny = Math.cos(ang);
        const c1x = s.x + Math.cos(ang) * dist * 0.34 + nx * dist * f.bend1 * 0.36;
        const c1y = s.y + Math.sin(ang) * dist * 0.34 + ny * dist * f.bend1 * 0.36;
        const c2x = s.x + Math.cos(ang) * dist * 0.72 + nx * dist * f.bend2 * 0.36;
        const c2y = s.y + Math.sin(ang) * dist * 0.72 + ny * dist * f.bend2 * 0.36;

        const grad = ctx.createLinearGradient(s.x, s.y, ex, ey);
        if (isLight) {
          grad.addColorStop(0, `rgba(29, 75, 97, ${(f.opacity * 0.52 * BRIGHT).toFixed(3)})`);
          grad.addColorStop(0.55, `rgba(74, 124, 155, ${(f.opacity * 0.24 * BRIGHT).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(74, 124, 155, 0)');
        } else {
          grad.addColorStop(0, `rgba(170, 232, 255, ${(f.opacity * 0.72 * BRIGHT).toFixed(3)})`);
          grad.addColorStop(0.42, `rgba(105, 186, 224, ${(f.opacity * 0.38 * BRIGHT).toFixed(3)})`);
          grad.addColorStop(
            0.82,
            f.isCoralTint
              ? `rgba(255, 110, 82, ${(f.opacity * 0.16 * BRIGHT).toFixed(3)})`
              : `rgba(74, 138, 178, ${(f.opacity * 0.14 * BRIGHT).toFixed(3)})`
          );
          grad.addColorStop(1, 'rgba(74, 138, 178, 0)');
        }

        ctx.strokeStyle = grad;
        ctx.lineWidth = f.width * 2.3;
        ctx.globalAlpha = isLight ? 0.16 : 0.19;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.bezierCurveTo(c1x, c1y, c2x, c2y, ex, ey);
        ctx.stroke();

        ctx.globalAlpha = 1;
        ctx.lineWidth = f.width * 0.82;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.bezierCurveTo(c1x, c1y, c2x, c2y, ex, ey);
        ctx.stroke();

        if (f.hasBranch) {
          const bp = cubicPt(s.x, s.y, c1x, c1y, c2x, c2y, ex, ey, f.branchT);
          const bAng = ang + f.branchAngle + Math.sin(time * 0.45 + f.swayPh) * 0.05;
          const bDist = f.branchLen * scaleRef;
          const bex = bp.x + Math.cos(bAng) * bDist;
          const bey = bp.y + Math.sin(bAng) * bDist;
          const bcx = (bp.x + bex) * 0.5 - Math.sin(bAng) * bDist * 0.22;
          const bcy = (bp.y + bey) * 0.5 + Math.cos(bAng) * bDist * 0.22;

          const bGrad = ctx.createLinearGradient(bp.x, bp.y, bex, bey);
          bGrad.addColorStop(
            0,
            isLight
              ? `rgba(29, 75, 97, ${(f.opacity * 0.3 * BRIGHT).toFixed(3)})`
              : `rgba(137, 194, 217, ${(f.opacity * 0.42 * BRIGHT).toFixed(3)})`
          );
          bGrad.addColorStop(1, 'transparent');
          ctx.strokeStyle = bGrad;
          ctx.lineWidth = Math.max(0.5, f.width * 0.52);
          ctx.beginPath();
          ctx.moveTo(bp.x, bp.y);
          ctx.quadraticCurveTo(bcx, bcy, bex, bey);
          ctx.stroke();
        }

        return { s, c1x, c1y, c2x, c2y, ex, ey };
      });

      // 4. Traveling Synaptic Impulses (Coral-Amber & Electric Ice-Blue)
      pulses.forEach((pl) => {
        if (!prefersReducedMotion) {
          pl.p += pl.speed * pl.dir;
          if (pl.p > 1) {
            pl.p = 0;
            if (!pl.onBridge) pl.refIdx = (pl.refIdx + 5) % filaments.length;
          } else if (pl.p < 0) {
            pl.p = 1;
            if (!pl.onBridge) pl.refIdx = (pl.refIdx + 7) % filaments.length;
          }
        }

        const pt = pl.onBridge
          ? (() => {
              const bg = bridgeGeom[pl.refIdx];
              return quadPt(bg.a.x, bg.a.y, bg.cx, bg.cy, bg.b.x, bg.b.y, pl.p);
            })()
          : (() => {
              const fg = filGeom[pl.refIdx];
              return cubicPt(
                fg.s.x,
                fg.s.y,
                fg.c1x,
                fg.c1y,
                fg.c2x,
                fg.c2y,
                fg.ex,
                fg.ey,
                pl.p
              );
            })();

        const fade = Math.sin(pl.p * Math.PI) * BRIGHT;
        const glowR = pl.size * (pl.coral ? 4.4 : 3.9);
        const g = ctx.createRadialGradient(pt.x, pt.y, 0.4, pt.x, pt.y, glowR);

        if (pl.coral) {
          g.addColorStop(0, `rgba(255, 138, 92, ${(0.9 * fade).toFixed(3)})`);
          g.addColorStop(0.38, `rgba(255, 75, 62, ${(0.5 * fade).toFixed(3)})`);
          g.addColorStop(1, 'transparent');
        } else if (isLight) {
          g.addColorStop(0, `rgba(29, 75, 97, ${(0.76 * fade).toFixed(3)})`);
          g.addColorStop(0.45, `rgba(74, 124, 155, ${(0.3 * fade).toFixed(3)})`);
          g.addColorStop(1, 'transparent');
        } else {
          g.addColorStop(0, `rgba(226, 248, 255, ${(0.92 * fade).toFixed(3)})`);
          g.addColorStop(0.38, `rgba(110, 205, 245, ${(0.5 * fade).toFixed(3)})`);
          g.addColorStop(1, 'transparent');
        }

        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, glowR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = pl.coral
          ? `rgba(255, 196, 154, ${(0.9 * fade).toFixed(3)})`
          : isLight
            ? `rgba(29, 75, 97, ${(0.84 * fade).toFixed(3)})`
            : `rgba(235, 248, 255, ${(0.9 * fade).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pl.size * 0.48, 0, Math.PI * 2);
        ctx.fill();
      });

      // 5. 3D Bokeh Synaptic Embers
      sparks.forEach((sp) => {
        if (!prefersReducedMotion) {
          sp.bx += sp.vx;
          sp.by += sp.vy;
          if (sp.by < -0.05) sp.by = 1.05;
          if (sp.bx < -0.05) sp.bx = 1.05;
          if (sp.bx > 1.05) sp.bx = -0.05;
        }
        const x = sp.bx * w - mouse.x * 26 * sp.z;
        const y = sp.by * h - mouse.y * 20 * sp.z;
        const tw = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(time * sp.twinkle + sp.ph));
        const leftFade = Math.min(1, 0.25 + sp.bx * 0.9);
        const a = tw * leftFade * (isLight ? 0.58 : 0.85) * BRIGHT;
        const bokehR = sp.r * (sp.z < 0.65 ? 3.6 : 2.6);

        const g = ctx.createRadialGradient(x, y, 0.2, x, y, bokehR);
        if (sp.coral) {
          g.addColorStop(0, `rgba(255, 130, 80, ${a.toFixed(3)})`);
          g.addColorStop(0.42, `rgba(255, 75, 62, ${(a * 0.42).toFixed(3)})`);
        } else if (isLight) {
          g.addColorStop(0, `rgba(29, 75, 97, ${(a * 0.72).toFixed(3)})`);
          g.addColorStop(0.45, `rgba(74, 124, 155, ${(a * 0.24).toFixed(3)})`);
        } else {
          g.addColorStop(0, `rgba(170, 232, 255, ${a.toFixed(3)})`);
          g.addColorStop(0.45, `rgba(92, 182, 224, ${(a * 0.36).toFixed(3)})`);
        }
        g.addColorStop(1, 'transparent');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, bokehR, 0, Math.PI * 2);
        ctx.fill();
      });

      // 6. Volumetric Multi-Layer Luminous Neuron Somas
      sPts.forEach((s) => {
        const breath = 0.92 + 0.08 * Math.sin(time * 1.45 + s.ph);

        const outerR = s.r * 6.8 * breath;
        const outer = ctx.createRadialGradient(s.x, s.y, 1, s.x, s.y, outerR);
        if (isLight) {
          outer.addColorStop(0, `rgba(29, 75, 97, ${(0.26 * BRIGHT).toFixed(3)})`);
          outer.addColorStop(0.35, `rgba(74, 124, 155, ${(0.1 * BRIGHT).toFixed(3)})`);
          outer.addColorStop(1, 'transparent');
        } else {
          outer.addColorStop(0, `rgba(137, 212, 248, ${(0.5 * BRIGHT).toFixed(3)})`);
          outer.addColorStop(0.28, `rgba(74, 165, 214, ${(0.21 * BRIGHT).toFixed(3)})`);
          outer.addColorStop(0.62, `rgba(32, 92, 134, ${(0.06 * BRIGHT).toFixed(3)})`);
          outer.addColorStop(1, 'transparent');
        }
        ctx.fillStyle = outer;
        ctx.beginPath();
        ctx.arc(s.x, s.y, outerR, 0, Math.PI * 2);
        ctx.fill();

        const midR = s.r * 2.15 * breath;
        const mid = ctx.createRadialGradient(s.x, s.y, 0.5, s.x, s.y, midR);
        if (isLight) {
          mid.addColorStop(0, `rgba(255, 255, 255, ${(0.9 * BRIGHT).toFixed(3)})`);
          mid.addColorStop(0.35, `rgba(29, 75, 97, ${(0.7 * BRIGHT).toFixed(3)})`);
          mid.addColorStop(1, 'transparent');
        } else {
          mid.addColorStop(0, `rgba(230, 248, 255, ${(0.94 * BRIGHT).toFixed(3)})`);
          mid.addColorStop(0.32, `rgba(160, 224, 250, ${(0.8 * BRIGHT).toFixed(3)})`);
          mid.addColorStop(0.68, `rgba(88, 178, 224, ${(0.3 * BRIGHT).toFixed(3)})`);
          mid.addColorStop(1, 'transparent');
        }
        ctx.fillStyle = mid;
        ctx.beginPath();
        ctx.arc(s.x, s.y, midR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = isLight
          ? `rgba(29, 75, 97, ${(0.8 * BRIGHT).toFixed(3)})`
          : `rgba(228, 246, 255, ${(0.94 * BRIGHT).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * 0.4 * breath, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.restore();

      // 7. Subtle Left Editorial Readability Scrim
      const scrim = ctx.createLinearGradient(0, 0, w * 0.62, 0);
      if (isLight) {
        scrim.addColorStop(0, 'rgba(242, 245, 247, 0.72)');
        scrim.addColorStop(0.65, 'rgba(242, 245, 247, 0.25)');
        scrim.addColorStop(1, 'transparent');
      } else {
        scrim.addColorStop(0, 'rgba(9, 16, 21, 0.78)');
        scrim.addColorStop(0.65, 'rgba(9, 16, 21, 0.28)');
        scrim.addColorStop(1, 'transparent');
      }
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, w * 0.62, h);
    };

    const tick = () => {
      drawSingleFrame();
      if (!prefersReducedMotion) {
        animId = requestAnimationFrame(tick);
      }
    };

    redrawRef.current = drawSingleFrame;
    tick();

    return () => {
      redrawRef.current = null;
      cancelAnimationFrame(animId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} id="heroGlobeCanvas" aria-hidden="true" />;
}
