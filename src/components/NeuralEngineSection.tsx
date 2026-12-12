import { ArrowUpRight } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { type IndustryKey, type Language, type ThemeMode } from '../data/advisoryData';
import { industryIntakeSpecs, pipelineSteps, type ModelRouteRef } from '../data/processArchitectureData';

type EngineTargetRoute = ModelRouteRef | 'process' | 'data';

interface NeuralEngineSectionProps {
  lang: Language;
  theme: ThemeMode;
  activeIndustry?: IndustryKey;
  onNavigate?: (route: EngineTargetRoute) => void;
}

const ROW_Y = [0.17, 0.5, 0.83];

// Cross-matrix of active flow strands connecting left inputs (0..2) -> center pipeline rows (0..2)
const LEFT_CONNECTIONS: [number, number][] = [
  [0, 0],
  [0, 1],
  [0, 2],
  [1, 0],
  [1, 1],
  [2, 1],
  [2, 2],
];

// Cross-matrix connecting center pipeline rows (0..2) -> right executive outputs (0..2)
const RIGHT_CONNECTIONS: [number, number][] = [
  [0, 0],
  [0, 2],
  [1, 0],
  [1, 1],
  [2, 0],
  [2, 1],
  [2, 2],
];

function cubicPt(
  t: number,
  p0: { x: number; y: number },
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  p3: { x: number; y: number }
) {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
}

const INDUSTRY_PILLS: { key: IndustryKey; es: string; en: string }[] = [
  { key: 'education', es: 'Educación (IPLACEX)', en: 'Higher Ed (IPLACEX)' },
  { key: 'metro_finance', es: 'Metro / Financiero', en: 'Transit & Finance' },
  { key: 'airport', es: 'Aeropuerto & Retail', en: 'Airport Retail' },
  { key: 'health', es: 'Salud Preventiva', en: 'Healthcare' },
  { key: 'gym', es: 'Gimnasios', en: 'Gyms & Fitness' },
  { key: 'sports_club', es: 'Clubes Deportivos', en: 'Sports Clubs' },
];

export function NeuralEngineSection({
  lang,
  theme,
  activeIndustry = 'education',
  onNavigate,
}: NeuralEngineSectionProps) {
  const [selectedIndustry, setSelectedIndustry] = useState<IndustryKey>(activeIndustry);
  const [selectedStepIdx, setSelectedStepIdx] = useState<number>(0);
  const [hoveredLeftIdx, setHoveredLeftIdx] = useState<number>(-1);
  const [hoveredStepIdx, setHoveredStepIdx] = useState<number>(-1);
  const [hoveredRightIdx, setHoveredRightIdx] = useState<number>(-1);

  const leftCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rightCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef<ThemeMode>(theme);
  const hoverStateRef = useRef({ left: -1, step: -1, right: -1 });

  useEffect(() => {
    setSelectedIndustry(activeIndustry);
  }, [activeIndustry]);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    hoverStateRef.current = { left: hoveredLeftIdx, step: hoveredStepIdx, right: hoveredRightIdx };
  }, [hoveredLeftIdx, hoveredStepIdx, hoveredRightIdx]);

  // Dual Animated Bezier Flow Canvases (Left Bridge + Right Bridge)
  useEffect(() => {
    const drawBridge = (
      canvas: HTMLCanvasElement | null,
      connections: [number, number][],
      side: 'left' | 'right'
    ) => {
      if (!canvas) return () => {};
      const ctx = canvas.getContext('2d');
      if (!ctx) return () => {};

      let w = 0;
      let h = 0;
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

      const pulses = connections.flatMap(([a, b], idx) => [
        { a, b, t: (idx * 0.19) % 1, speed: 0.0048 + (idx % 3) * 0.0014 },
        { a, b, t: (idx * 0.19 + 0.52) % 1, speed: 0.0044 + (idx % 2) * 0.0015 },
      ]);

      const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const animate = () => {
        const isLight = themeRef.current === 'light';
        const { left, step, right } = hoverStateRef.current;
        const activeRowFromStep = step >= 0 ? Math.floor(step / 2) : -1;
        ctx.clearRect(0, 0, w, h);

        connections.forEach(([fromIdx, toIdx]) => {
          const y0 = h * ROW_Y[fromIdx];
          const y1 = h * ROW_Y[toIdx];
          const isHot =
            side === 'left'
              ? (left >= 0 && left === fromIdx) || (activeRowFromStep >= 0 && activeRowFromStep === toIdx)
              : (activeRowFromStep >= 0 && activeRowFromStep === fromIdx) || (right >= 0 && right === toIdx);

          const isPrimaryCoral = side === 'right' || fromIdx === 2;

          ctx.strokeStyle = isHot
            ? isPrimaryCoral
              ? 'rgba(255, 84, 62, 0.92)'
              : isLight
              ? 'rgba(24, 54, 66, 0.92)'
              : 'rgba(147, 191, 209, 0.95)'
            : isLight
            ? 'rgba(24, 54, 66, 0.22)'
            : 'rgba(126, 176, 196, 0.28)';

          ctx.lineWidth = isHot ? 2.6 : 1.45;
          ctx.beginPath();
          ctx.moveTo(0, y0);
          ctx.bezierCurveTo(w * 0.48, y0, w * 0.52, y1, w, y1);
          ctx.stroke();
        });

        pulses.forEach((p) => {
          if (!prefersReducedMotion) {
            p.t += p.speed;
            if (p.t > 1) p.t = 0;
          }

          const y0 = h * ROW_Y[p.a];
          const y1 = h * ROW_Y[p.b];
          const pos = cubicPt(
            p.t,
            { x: 0, y: y0 },
            { x: w * 0.48, y: y0 },
            { x: w * 0.52, y: y1 },
            { x: w, y: y1 }
          );

          const isHot =
            side === 'left'
              ? (left >= 0 && left === p.a) || (activeRowFromStep >= 0 && activeRowFromStep === p.b)
              : (activeRowFromStep >= 0 && activeRowFromStep === p.a) || (right >= 0 && right === p.b);

          const useCoral = side === 'right' || p.a === 2;
          ctx.fillStyle = useCoral
            ? '#FF543E'
            : isLight
            ? '#183642'
            : isHot
            ? '#FFFFFF'
            : '#93BFD1';

          ctx.beginPath();
          ctx.arc(pos.x, pos.y, isHot ? 3.6 : 2.3, 0, Math.PI * 2);
          ctx.fill();
        });

        if (!prefersReducedMotion) {
          animId = requestAnimationFrame(animate);
        }
      };

      const onResize = () => {
        resize();
        if (prefersReducedMotion) animate();
      };
      window.removeEventListener('resize', resize);
      window.addEventListener('resize', onResize);

      animate();
      return () => {
        cancelAnimationFrame(animId);
        window.removeEventListener('resize', onResize);
      };
    };

    const cleanupLeft = drawBridge(leftCanvasRef.current, LEFT_CONNECTIONS, 'left');
    const cleanupRight = drawBridge(rightCanvasRef.current, RIGHT_CONNECTIONS, 'right');

    return () => {
      cleanupLeft();
      cleanupRight();
    };
  }, []);

  const spec = industryIntakeSpecs[selectedIndustry];
  const activeStep = pipelineSteps[selectedStepIdx] || pipelineSteps[0];

  const outputCards: {
    route: EngineTargetRoute;
    kicker: string;
    title: string;
    metric: string;
    badge: string;
  }[] = useMemo(
    () => [
      {
        route: 'process',
        kicker: lang === 'es' ? 'ENTREGABLE 01 · INFORME' : 'DELIVERABLE 01 · REPORT',
        title: lang === 'es' ? 'INFORME EJECUTIVO (7 SECC.)' : '7-SECTION EXECUTIVE REPORT',
        metric: 'P10 / P50 / P90',
        badge: lang === 'es' ? 'EXPORT .MD' : 'EXPORT .MD',
      },
      {
        route: 'benefits',
        kicker: lang === 'es' ? 'ENTREGABLE 02 · PROGRAMA' : 'DELIVERABLE 02 · PROGRAM',
        title: lang === 'es' ? 'DISEÑO BENEFICIOS & EBITDA' : 'BENEFIT DESIGN & EBITDA',
        metric: '+7.8 pts / 3.4x',
        badge: lang === 'es' ? 'ROI & PERT.' : 'ROI & BELONG.',
      },
      {
        route: 'process',
        kicker: lang === 'es' ? 'ENTREGABLE 03 · GOBERNANZA' : 'DELIVERABLE 03 · GOVERNANCE',
        title: lang === 'es' ? 'PUENTE CRM · CONTROL PROY.' : 'CRM JSON · CONTROL MODULE',
        metric: '46y2/control',
        badge: 'JSON BRIDGE',
      },
    ],
    [lang]
  );

  const isLight = theme === 'light';
  const emeraldColor = isLight ? '#059669' : '#4FD1A5';
  const lineColor = isLight ? '#1D4B61' : '#93BFD1';

  return (
    <section id="engine" className="section-block">
      <div className="ambient-halo" style={{ top: '10%', right: '-160px' }} />
      <div className="site-container">
        <div className="section-header-row" style={{ marginBottom: '1.6rem' }}>
          <div>
            <div className="eyebrow">
              {lang === 'es'
                ? '04 · MOTOR CENTRAL · METODOLOGÍA ESTOCÁSTICA 46 & 2'
                : '04 · CORE ENGINE · 46 & 2 STOCHASTIC METHODOLOGY'}
            </div>
            <h2 className="section-title">
              {lang === 'es' ? 'ARQUITECTURA DE PROCESO: ' : 'PROCESS ARCHITECTURE: '}
              <span className="coral">
                {lang === 'es' ? 'PIPELINE ESTOCÁSTICO' : 'STOCHASTIC PIPELINE'}
              </span>
              {lang === 'es' ? ' E INSUMOS POR CLIENTE' : ' & CLIENT DATA INTAKE'}
            </h2>
            <p className="section-subtitle">
              {lang === 'es'
                ? 'Flujo secuencial de 6 etapas que conecta la información requerida de cada cliente/industria (datos duros, proxies conductuales y supuestos de campo) con los 8 modelos estocásticos, actualización Bayesiana e informe ejecutivo para CRM.'
                : 'Sequential 6-step flow linking each client and industry data intake (hard data, behavioral proxies & field priors) through our 8 stochastic models, Bayesian update loop, and CRM executive reporting.'}
            </p>
          </div>
        </div>

        <div className="workspace-shell">
          {/* TOP BAR INSIDE DIAGRAM: INDUSTRY PRESET SWITCHER + DIRECT LAUNCHERS */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.75rem',
              paddingBottom: '1rem',
              marginBottom: '1.15rem',
              borderBottom: '1px solid var(--border-hairline)',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center' }}>
              <span
                className="font-mono-tech"
                style={{ fontSize: '0.66rem', color: 'var(--coral)', marginRight: '0.35rem' }}
              >
                {lang === 'es' ? 'INDUSTRIA:' : 'INDUSTRY:'}
              </span>
              {INDUSTRY_PILLS.map((pill) => (
                <button
                  key={pill.key}
                  type="button"
                  className={`profile-btn ${selectedIndustry === pill.key ? 'active' : ''}`}
                  style={{ padding: '0.35rem 0.7rem', fontSize: '0.68rem' }}
                  onClick={() => setSelectedIndustry(pill.key)}
                >
                  {lang === 'es' ? pill.es : pill.en}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-outline"
                style={{ padding: '0.4rem 0.78rem', fontSize: '0.68rem' }}
                onClick={() => onNavigate?.('data')}
              >
                {lang === 'es' ? 'Cargar Datos / CSV' : 'Upload Data / CSV'}
              </button>
              <button
                type="button"
                className="btn-primary"
                style={{ padding: '0.4rem 0.85rem', fontSize: '0.68rem' }}
                onClick={() => onNavigate?.('process')}
              >
                {lang === 'es' ? 'Abrir Blueprint & Checklist' : 'Open Blueprint & Checklist'}
                <ArrowUpRight size={13} />
              </button>
            </div>
          </div>

          {/* 5-ZONE ANIMATED SANKEY / DAG PIPELINE DIAGRAM */}
          <div className="pipeline-flow-grid">
            {/* ZONE 1: LEFT CLIENT INTAKE REQUIREMENTS (DYNAMIC BY INDUSTRY) */}
            <div className="node-stack">
              <div
                className="font-mono-tech"
                style={{ fontSize: '0.65rem', color: 'var(--coral)', letterSpacing: '0.1em' }}
              >
                01 · {lang === 'es' ? 'INSUMOS REQUERIDOS' : 'CLIENT INTAKE'}
              </div>
              {spec.requirements.map((req, idx) => (
                <button
                  key={req.id}
                  type="button"
                  className={`io-node-card ${hoveredLeftIdx === idx ? 'hot' : ''}`}
                  style={{ textAlign: 'left', width: '100%' }}
                  onMouseEnter={() => setHoveredLeftIdx(idx)}
                  onMouseLeave={() => setHoveredLeftIdx(-1)}
                  onClick={() => onNavigate?.('data')}
                >
                  <div className="io-node-lbl">{req.categoryLabel[lang]}</div>
                  <div
                    style={{
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      color: 'var(--text-white)',
                      lineHeight: 1.25,
                      marginBottom: '0.35rem',
                    }}
                  >
                    {req.fieldName[lang]}
                  </div>
                  <div className="io-node-metrics">
                    <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>
                      {req.sourceSystem[lang]}
                    </span>
                    <span style={{ fontSize: '0.65rem' }}>
                      {idx === 0 ? 'HARD' : idx === 1 ? 'PROXY' : 'PRIOR'}
                    </span>
                  </div>
                </button>
              ))}
            </div>

            {/* ZONE 2: ANIMATED FLOW BRIDGE LEFT */}
            <div className="pipeline-bridge-stage">
              <canvas ref={leftCanvasRef} className="pipeline-bridge-canvas" />
            </div>

            {/* ZONE 3: CENTRAL 6-STEP CHAINED STOCHASTIC PIPELINE CORE */}
            <div className="pipeline-core-box">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '0.65rem',
                }}
              >
                <span className="font-mono-tech" style={{ fontSize: '0.66rem', color: 'var(--coral)' }}>
                  02 · {lang === 'es' ? 'MOTOR PIPELINE (6 PASOS ENCADENADOS)' : '6-STEP CHAINED ENGINE'}
                </span>
                <span className="font-mono-tech" style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>
                  {spec.timeUnit[lang]}
                </span>
              </div>

              <div className="pipeline-steps-2x3">
                {pipelineSteps.map((step, idx) => {
                  const isActive = selectedStepIdx === idx;
                  const isHovered = hoveredStepIdx === idx;
                  const primaryRoute = step.models[0]?.route || 'process';
                  return (
                    <button
                      key={step.stepNum}
                      type="button"
                      className={`pipeline-step-node ${isActive ? 'selected' : ''} ${isHovered ? 'hot' : ''}`}
                      onMouseEnter={() => {
                        setHoveredStepIdx(idx);
                        setSelectedStepIdx(idx);
                      }}
                      onMouseLeave={() => setHoveredStepIdx(-1)}
                      onClick={() => onNavigate?.(primaryRoute)}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          width: '100%',
                          marginBottom: '0.2rem',
                        }}
                      >
                        <span className="font-mono-tech" style={{ fontSize: '0.64rem', color: 'var(--coral)', fontWeight: 700 }}>
                          PASO 0{step.stepNum}
                        </span>
                        <ArrowUpRight size={12} style={{ color: 'var(--text-muted)' }} />
                      </div>
                      <div
                        style={{
                          fontSize: '0.8rem',
                          fontWeight: 700,
                          color: 'var(--text-white)',
                          lineHeight: 1.2,
                          marginBottom: '0.25rem',
                        }}
                      >
                        {step.stepName[lang]}
                      </div>
                      <div
                        className="font-mono-tech"
                        style={{ fontSize: '0.63rem', color: lineColor }}
                      >
                        {step.models.map((m) => m.label[lang]).join(' · ')}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ZONE 4: ANIMATED FLOW BRIDGE RIGHT */}
            <div className="pipeline-bridge-stage">
              <canvas ref={rightCanvasRef} className="pipeline-bridge-canvas" />
            </div>

            {/* ZONE 5: RIGHT EXECUTIVE DELIVERABLES */}
            <div className="node-stack">
              <div
                className="font-mono-tech"
                style={{ fontSize: '0.65rem', color: 'var(--coral)', letterSpacing: '0.1em' }}
              >
                03 · {lang === 'es' ? 'ENTREGABLES & CRM' : 'OUTPUTS & CRM'}
              </div>
              {outputCards.map((out, idx) => (
                <button
                  key={out.kicker}
                  type="button"
                  className={`io-node-card output ${hoveredRightIdx === idx ? 'hot' : ''}`}
                  style={{ textAlign: 'left', width: '100%' }}
                  onMouseEnter={() => setHoveredRightIdx(idx)}
                  onMouseLeave={() => setHoveredRightIdx(-1)}
                  onClick={() => onNavigate?.(out.route)}
                >
                  <div className="io-node-lbl">{out.kicker}</div>
                  <div
                    style={{
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      color: 'var(--text-white)',
                      lineHeight: 1.25,
                      marginBottom: '0.3rem',
                    }}
                  >
                    {out.title}
                  </div>
                  <div className="io-node-metrics">
                    <strong style={{ fontSize: '0.92rem' }}>{out.metric}</strong>
                    <span>{out.badge}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* ENABLING FOUNDATION STRIP (4 GOVERNANCE & HYGIENE PILLARS) */}
          <div className="foundation-strip">
            <div className="foundation-item">
              <span className="font-mono-tech" style={{ color: 'var(--coral)', fontSize: '0.63rem' }}>
                01 · {lang === 'es' ? 'HIGIENE PRE-CAMPO' : 'PRE-FIELD HYGIENE'}
              </span>
              <strong>
                {lang === 'es'
                  ? 'Datos duros vs. supuestos [mín, moda, máx]'
                  : 'Hard data vs. [min, mode, max] priors'}
              </strong>
            </div>
            <div className="foundation-item">
              <span className="font-mono-tech" style={{ color: 'var(--coral)', fontSize: '0.63rem' }}>
                02 · {lang === 'es' ? 'TIMING S(t) / h(t)' : 'SURVIVAL TIMING'}
              </span>
              <strong>
                {lang === 'es'
                  ? 'Intervención previa al período de quiebre'
                  : 'Intervene ahead of hazard acceleration'}
              </strong>
            </div>
            <div className="foundation-item">
              <span className="font-mono-tech" style={{ color: 'var(--coral)', fontSize: '0.63rem' }}>
                03 · {lang === 'es' ? 'GUARDRAILS OPERATIVOS' : 'GUARDRAILS'}
              </span>
              <strong>
                {lang === 'es'
                  ? 'Saturación ρ < 0.85 y control de canibalización'
                  : 'Queue load ρ < 0.85 & subsidy control'}
              </strong>
            </div>
            <div className="foundation-item">
              <span className="font-mono-tech" style={{ color: 'var(--coral)', fontSize: '0.63rem' }}>
                04 · {lang === 'es' ? 'ACTUALIZACIÓN BAYESIANA' : 'BAYESIAN UPDATE'}
              </span>
              <strong>
                {lang === 'es'
                  ? 'Focus groups y encuestas estrechan el IC 95%'
                  : 'Focus groups & surveys tighten 95% CrI'}
              </strong>
            </div>
          </div>

          {/* BOTTOM 3 DIAGNOSTIC PANELS (SYNCHRONIZED WITH ACTIVE STEP & INDUSTRY) */}
          <div className="engine-bottom-panels">
            {/* PANEL 1: REQUIRED INPUTS WEIGHT BY TIER */}
            <div className="hud-panel">
              <div className="hud-title">
                <span>
                  {lang === 'es' ? 'MATRIZ DE INSUMOS REQUERIDOS' : 'CLIENT INTAKE ARCHITECTURE'}
                </span>
                <span style={{ color: 'var(--coral)' }}>{spec.timeUnit[lang]}</span>
              </div>
              <div className="driver-bar-item">
                <div className="driver-bar-top">
                  <span>{lang === 'es' ? '1. Datos Históricos / Cohortes (Hard)' : '1. Historical Cohorts (Hard)'}</span>
                  <span className="font-mono-tech">45%</span>
                </div>
                <div className="driver-bar-track">
                  <div className="driver-bar-fill" style={{ width: '90%', background: emeraldColor }} />
                </div>
              </div>
              <div className="driver-bar-item">
                <div className="driver-bar-top">
                  <span>{lang === 'es' ? '2. Proxies Conductuales y Colas (λ, μ)' : '2. Behavioral & Queue Proxies'}</span>
                  <span className="font-mono-tech">35%</span>
                </div>
                <div className="driver-bar-track">
                  <div className="driver-bar-fill" style={{ width: '74%', background: lineColor }} />
                </div>
              </div>
              <div className="driver-bar-item">
                <div className="driver-bar-top">
                  <span>{lang === 'es' ? '3. Focus Groups / Encuestas (Campo)' : '3. Focus Groups / Survey (Field)'}</span>
                  <span className="font-mono-tech">20%</span>
                </div>
                <div className="driver-bar-track">
                  <div className="driver-bar-fill" style={{ width: '56%', background: '#FF543E' }} />
                </div>
              </div>
            </div>

            {/* PANEL 2: UNCERTAINTY CONVERGENCE CURVE AS FIELD EVIDENCE ARRIVES */}
            <div className="hud-panel">
              <div className="hud-title">
                <span>
                  {lang === 'es' ? 'CONVERGENCIA DE CERTEZA (PRE → CAMPO)' : 'UNCERTAINTY REDUCTION (PRE → FIELD)'}
                </span>
                <span style={{ color: emeraldColor, fontWeight: 700 }}>IC 95%</span>
              </div>
              <svg viewBox="0 0 320 120" style={{ width: '100%', height: '120px' }}>
                <defs>
                  <linearGradient id="engineConvGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-poly-stroke)" stopOpacity="0.32" />
                    <stop offset="100%" stopColor="var(--chart-poly-stroke)" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <line x1="0" y1="28" x2="320" y2="28" stroke="var(--chart-grid)" />
                <line x1="0" y1="64" x2="320" y2="64" stroke="var(--chart-grid)" />
                <line x1="0" y1="100" x2="320" y2="100" stroke="var(--chart-grid)" />
                <path
                  d="M0 102 L48 86 L96 74 L144 58 L192 42 L256 26 L320 18 L320 120 L0 120 Z"
                  fill="url(#engineConvGrad)"
                />
                <path
                  d="M0 102 L48 86 L96 74 L144 58 L192 42 L256 26 L320 18"
                  fill="none"
                  stroke="var(--chart-poly-stroke)"
                  strokeWidth="2.5"
                />
                <circle cx="96" cy="74" r="3.5" fill="var(--text-white)" />
                <circle cx="320" cy="18" r="4.5" fill="#FF543E" />
                <text x="6" y="16" fill="var(--text-muted)" fontFamily="JetBrains Mono" fontSize="8.5">
                  {lang === 'es' ? 'Prior [Mín–Máx] → Piloto → Encuesta (n)' : 'Prior [Min–Max] → Pilot → Survey (n)'}
                </text>
              </svg>
            </div>

            {/* PANEL 3: ACTIVE SELECTED STEP INSPECTOR */}
            <div className="hud-panel">
              <div className="hud-title">
                <span>{activeStep.orderLabel[lang]}</span>
                <span style={{ color: 'var(--coral)', fontWeight: 700 }}>
                  {activeStep.phaseTitle[lang].toUpperCase()}
                </span>
              </div>
              <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-white)', marginBottom: '0.35rem' }}>
                {activeStep.stepName[lang]}
              </div>
              <p style={{ fontSize: '0.76rem', color: 'var(--text-silver)', lineHeight: 1.45, marginBottom: '0.6rem' }}>
                {activeStep.whatWeGet[lang]}
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                {activeStep.models.map((mod) => (
                  <button
                    key={mod.route + mod.label.es}
                    type="button"
                    className="btn-outline"
                    style={{ padding: '0.32rem 0.65rem', fontSize: '0.64rem' }}
                    onClick={() => onNavigate?.(mod.route)}
                  >
                    {mod.label[lang]} →
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
