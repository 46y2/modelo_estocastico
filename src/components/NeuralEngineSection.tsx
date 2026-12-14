import { useEffect, useState } from 'react';
import type { IndustryKey, Language, ThemeMode } from '../data/advisoryData';
import type { ModelRouteRef } from '../data/processArchitectureData';
import { useInViewOnce, usePrefersReducedMotion } from '../hooks/useLandingMotion';

type EngineTargetRoute = ModelRouteRef | 'process' | 'data';

interface NeuralEngineSectionProps {
  lang: Language;
  theme: ThemeMode;
  activeIndustry?: IndustryKey;
  onNavigate?: (route: EngineTargetRoute) => void;
}

interface DiagramNode {
  id: string;
  tag: { es: string; en: string };
  title: { es: string; en: string };
  formula: { es: string; en: string };
  x: number;
  y: number;
  w: number;
  h: number;
  phase: 0 | 1 | 2 | 3;
  accent?: 'coral' | 'emerald' | 'ice';
}

const INPUT_NODES: DiagramNode[] = [
  {
    id: 'i1',
    tag: { es: 'HARD DATA', en: 'HARD DATA' },
    title: { es: 'Histórico & Cohortes', en: 'Historical & Cohorts' },
    formula: { es: 'Retención · Churn · ARPU', en: 'Retention · Churn · ARPU' },
    x: 24,
    y: 66,
    w: 220,
    h: 100,
    phase: 0,
    accent: 'ice',
  },
  {
    id: 'i2',
    tag: { es: 'SEÑALES OPERATIVAS', en: 'OPERATIONAL SIGNALS' },
    title: { es: 'Conducta & Capacidad', en: 'Behavior & Capacity' },
    formula: { es: 'Uso · Fricción · Colas (λ, μ)', en: 'Usage · Friction · Queues (λ, μ)' },
    x: 24,
    y: 192,
    w: 220,
    h: 100,
    phase: 0,
    accent: 'ice',
  },
  {
    id: 'i3',
    tag: { es: 'EVIDENCIA DE CAMPO', en: 'FIELD EVIDENCE' },
    title: { es: 'Priors & Encuestas', en: 'Priors & Field Surveys' },
    formula: { es: '[Mín, Moda, Máx] · Muestra n', en: '[Min, Mode, Max] · Sample n' },
    x: 24,
    y: 318,
    w: 220,
    h: 100,
    phase: 0,
    accent: 'coral',
  },
];

const CORE_DIAGNOSTIC_NODES: DiagramNode[] = [
  {
    id: 'm1',
    tag: { es: 'ETAPA 01 · BASE', en: 'STAGE 01 · BASELINE' },
    title: { es: 'Cohortes & Segmentación', en: 'Cohorts & Segmentation' },
    formula: { es: 'Línea base · Clusters latentes', en: 'Baseline · Latent clusters' },
    x: 308,
    y: 66,
    w: 256,
    h: 100,
    phase: 1,
    accent: 'ice',
  },
  {
    id: 'm2',
    tag: { es: 'ETAPA 02 · TIMING', en: 'STAGE 02 · TIMING' },
    title: { es: 'Supervivencia & Churn', en: 'Survival & Churn ML' },
    formula: { es: 'S(t) · h(t) · XGBoost + SHAP', en: 'S(t) · h(t) · XGBoost + SHAP' },
    x: 308,
    y: 192,
    w: 256,
    h: 100,
    phase: 1,
    accent: 'ice',
  },
  {
    id: 'm3',
    tag: { es: 'ETAPA 03 · ESTADOS', en: 'STAGE 03 · STATES' },
    title: { es: 'Cadenas de Markov', en: 'Absorbing Markov' },
    formula: { es: 'P(Q, R) · N=(I−Q)⁻¹ · B=NR', en: 'P(Q, R) · N=(I−Q)⁻¹ · B=NR' },
    x: 308,
    y: 318,
    w: 256,
    h: 100,
    phase: 1,
    accent: 'ice',
  },
];

const CORE_VALUATION_NODES: DiagramNode[] = [
  {
    id: 'm4',
    tag: { es: 'ETAPA 04 · OPERACIÓN', en: 'STAGE 04 · OPERATIONS' },
    title: { es: 'Elección Discreta & Colas', en: 'Discrete Choice & Queues' },
    formula: { es: 'Logit Multinomial · M/M/c ρ<0.85', en: 'Multinomial Logit · M/M/c ρ<0.85' },
    x: 626,
    y: 66,
    w: 256,
    h: 100,
    phase: 2,
    accent: 'ice',
  },
  {
    id: 'm5',
    tag: { es: 'ETAPA 05 · VALORACIÓN', en: 'STAGE 05 · VALUATION' },
    title: { es: 'Monte Carlo & EBITDA', en: 'Monte Carlo & EBITDA' },
    formula: { es: '10,000 iter. · P10 / P50 / P90', en: '10,000 runs · P10 / P50 / P90' },
    x: 626,
    y: 192,
    w: 256,
    h: 100,
    phase: 2,
    accent: 'emerald',
  },
  {
    id: 'm6',
    tag: { es: 'ETAPA 06 · CALIBRACIÓN', en: 'STAGE 06 · CALIBRATION' },
    title: { es: 'Inferencia Bayesiana', en: 'Hierarchical Bayesian' },
    formula: { es: 'Partial pooling · IC 95% continuo', en: 'Partial pooling · Live 95% CrI' },
    x: 626,
    y: 318,
    w: 256,
    h: 100,
    phase: 2,
    accent: 'coral',
  },
];

const OUTPUT_NODES: DiagramNode[] = [
  {
    id: 'o1',
    tag: { es: 'DECISIÓN 01', en: 'DECISION 01' },
    title: { es: 'Caso de Negocio VAN', en: 'Probabilistic NPV Case' },
    formula: { es: 'P10 / P50 / P90 · Payback · EV', en: 'P10 / P50 / P90 · Payback · EV' },
    x: 948,
    y: 66,
    w: 228,
    h: 100,
    phase: 3,
    accent: 'emerald',
  },
  {
    id: 'o2',
    tag: { es: 'DECISIÓN 02', en: 'DECISION 02' },
    title: { es: 'Portafolio & Oferta', en: 'Optimal Offer Design' },
    formula: { es: 'Adopción focalizada · ROI neto', en: 'Targeted adoption · Net ROI' },
    x: 948,
    y: 192,
    w: 228,
    h: 100,
    phase: 3,
    accent: 'coral',
  },
  {
    id: 'o3',
    tag: { es: 'DECISIÓN 03', en: 'DECISION 03' },
    title: { es: 'Gobierno Ejecutivo', en: 'Executive Governance' },
    formula: { es: 'Informe 7 Secc. · Trazabilidad', en: '7-Sec. Report · Audit Trail' },
    x: 948,
    y: 318,
    w: 228,
    h: 100,
    phase: 3,
    accent: 'ice',
  },
];

interface FlowEdge {
  id: string;
  d: string;
  tone: 'ice' | 'coral' | 'emerald';
  dur: string;
  begin: string;
}

const FLOW_EDGES: FlowEdge[] = [
  // Inputs (x=244) -> Core Diagnostic (x=308)
  { id: 'e-i1-m1', d: 'M 244 116 C 276 116, 276 116, 308 116', tone: 'ice', dur: '3.0s', begin: '0s' },
  { id: 'e-i1-m2', d: 'M 244 128 C 280 128, 272 228, 308 228', tone: 'ice', dur: '3.6s', begin: '0.6s' },
  { id: 'e-i2-m2', d: 'M 244 242 C 276 242, 276 242, 308 242', tone: 'ice', dur: '3.1s', begin: '0.3s' },
  { id: 'e-i2-m3', d: 'M 244 256 C 280 256, 272 356, 308 356', tone: 'ice', dur: '3.8s', begin: '1.1s' },
  { id: 'e-i3-m3', d: 'M 244 368 C 276 368, 276 368, 308 368', tone: 'coral', dur: '3.2s', begin: '0.9s' },

  // Core Diagnostic (x=564) -> Core Valuation (x=626)
  { id: 'e-m1-m4', d: 'M 564 116 C 595 116, 595 116, 626 116', tone: 'ice', dur: '2.9s', begin: '0.2s' },
  { id: 'e-m2-m4', d: 'M 564 230 C 598 230, 592 130, 626 130', tone: 'ice', dur: '3.5s', begin: '1.0s' },
  { id: 'e-m2-m5', d: 'M 564 242 C 595 242, 595 242, 626 242', tone: 'emerald', dur: '3.0s', begin: '0.5s' },
  { id: 'e-m3-m5', d: 'M 564 356 C 598 356, 592 256, 626 256', tone: 'emerald', dur: '3.4s', begin: '1.4s' },
  { id: 'e-m3-m6', d: 'M 564 368 C 595 368, 595 368, 626 368', tone: 'coral', dur: '3.1s', begin: '0.8s' },

  // Core Valuation (x=882) -> Outputs (x=948)
  { id: 'e-m4-o2', d: 'M 882 116 C 918 116, 912 228, 948 228', tone: 'coral', dur: '3.4s', begin: '0.4s' },
  { id: 'e-m5-o1', d: 'M 882 230 C 918 230, 912 116, 948 116', tone: 'emerald', dur: '3.2s', begin: '0.1s' },
  { id: 'e-m5-o2', d: 'M 882 246 C 915 246, 915 246, 948 246', tone: 'coral', dur: '2.8s', begin: '1.2s' },
  { id: 'e-m6-o3', d: 'M 882 368 C 915 368, 915 368, 948 368', tone: 'ice', dur: '3.0s', begin: '0.7s' },
];

const BAYESIAN_FEEDBACK_PATH =
  'M 754 418 L 754 484 Q 754 508 730 508 L 158 508 Q 134 508 134 484 L 134 422';

const BAYESIAN_BRANCH_PATH = 'M 436 508 L 436 422';

const PRESENTATION_PHASES = [
  { id: 0, es: '01 · Ingesta', en: '01 · Intake' },
  { id: 1, es: '02 · Diagnóstico', en: '02 · Diagnostics' },
  { id: 2, es: '03 · Valoración', en: '03 · Valuation' },
  { id: 3, es: '04 · Decisiones', en: '04 · Decisions' },
  { id: 4, es: '05 · Ciclo Bayesiano', en: '05 · Bayesian Loop' },
] as const;

export function NeuralEngineSection({ lang, theme }: NeuralEngineSectionProps) {
  const { ref: sectionRef, inView } = useInViewOnce<HTMLElement>(0.12);
  const reducedMotion = usePrefersReducedMotion();
  const [spotlightPhase, setSpotlightPhase] = useState<number>(0);
  const [autoPausedUntil, setAutoPausedUntil] = useState<number>(0);
  const [hasManualPick, setHasManualPick] = useState<boolean>(false);

  // Calm, automatic presentation spotlight cycling through the 5 architectural stages;
  // clicking any stage holds focus for 10s so the user can inspect/present it, then resumes automatically.
  useEffect(() => {
    if (!inView || reducedMotion) return;
    const timer = window.setInterval(() => {
      if (Date.now() < autoPausedUntil) return;
      setSpotlightPhase((prev) => (prev + 1) % PRESENTATION_PHASES.length);
    }, 3400);
    return () => window.clearInterval(timer);
  }, [inView, reducedMotion, autoPausedUntil]);

  const handleSelectPhase = (phaseId: number) => {
    setSpotlightPhase(phaseId);
    setHasManualPick(true);
    setAutoPausedUntil(Date.now() + 10000);
  };

  const isLight = theme === 'light';
  const strokeIce = isLight ? '#235972' : '#89C2D9';
  const strokeEmerald = isLight ? '#059669' : '#4FD1A5';
  const strokeCoral = '#FF4B3E';

  const getToneColor = (tone?: 'ice' | 'coral' | 'emerald') => {
    if (tone === 'coral') return strokeCoral;
    if (tone === 'emerald') return strokeEmerald;
    return strokeIce;
  };

  const allNodes = [
    ...INPUT_NODES,
    ...CORE_DIAGNOSTIC_NODES,
    ...CORE_VALUATION_NODES,
    ...OUTPUT_NODES,
  ];

  const highlightEnabled = !reducedMotion || hasManualPick;
  const isPhaseActive = (phase: number) => highlightEnabled && spotlightPhase === phase;
  const isBayesianLoopActive = highlightEnabled && spotlightPhase === 4;

  const mobileGroups = [
    {
      phase: 0,
      header: lang === 'es' ? '01 · INGESTA DE DATOS' : '01 · DATA INTAKE',
      nodes: INPUT_NODES,
    },
    {
      phase: 1,
      header: lang === 'es' ? '02 · DIAGNÓSTICO & DINÁMICA' : '02 · DIAGNOSTICS & DYNAMICS',
      nodes: CORE_DIAGNOSTIC_NODES,
    },
    {
      phase: 2,
      header: lang === 'es' ? '03 · OPERACIÓN & VALORACIÓN' : '03 · OPERATIONS & VALUATION',
      nodes: CORE_VALUATION_NODES,
    },
    {
      phase: 3,
      header: lang === 'es' ? '04 · DECISIONES 46 & 2' : '04 · 46 & 2 DECISIONS',
      nodes: OUTPUT_NODES,
    },
  ];

  return (
    <section
      id="engine"
      ref={sectionRef}
      className={`section-block landing-editorial-band landing-reveal ${inView ? 'is-visible' : ''}`}
    >
      <div className="ambient-halo" style={{ top: '10%', right: '-160px' }} />
      <div className="site-container">
        <div className="section-header-row" style={{ marginBottom: '1.6rem' }}>
          <div>
            <div className="eyebrow">
              {lang === 'es'
                ? '03 · ARQUITECTURA INSTITUCIONAL · 46 & 2'
                : '03 · INSTITUTIONAL ARCHITECTURE · 46 & 2'}
            </div>
            <h2 className="section-title">
              {lang === 'es' ? 'MODELO ESTOCÁSTICO ' : '46 & 2 '}
              <span className="coral">
                {lang === 'es' ? 'INTEGRAL 46 & 2' : 'STOCHASTIC ARCHITECTURE'}
              </span>
            </h2>
            <p className="section-subtitle">
              {lang === 'es'
                ? 'Cómo encadenamos datos históricos, comportamiento operativo y evidencia de campo a través de seis capas cuantitativas para transformar incertidumbre en decisiones de negocio trazables.'
                : 'How we chain historical data, operational signals, and field evidence across six quantitative layers to turn uncertainty into auditable executive decisions.'}
            </p>
          </div>
        </div>

        <div className="model-arch-shell">
          {/* PRESENTATION STATUS STRIP WITH CLICKABLE PHASE SPOTLIGHT BUTTONS */}
          <div className="model-arch-topbar">
            <div className="model-arch-brand-tag">
              <span className="live-pulse-dot" aria-hidden="true" />
              <span className="font-mono-tech">
                {lang === 'es'
                  ? '46 & 2 // SISTEMA ESTOCÁSTICO ENCADENADO · 6 MODELOS + RETROALIMENTACIÓN BAYESIANA'
                  : '46 & 2 // CHAINED STOCHASTIC SYSTEM · 6 MODELS + BAYESIAN FEEDBACK LOOP'}
              </span>
            </div>

            <div
              className="model-arch-phase-strip"
              role="group"
              aria-label={lang === 'es' ? 'Fases del modelo' : 'Model stages'}
            >
              {PRESENTATION_PHASES.map((p) => {
                const isSelected = highlightEnabled && spotlightPhase === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={isSelected}
                    className={`model-arch-phase-pill ${isSelected ? 'active' : ''}`}
                    onClick={() => handleSelectPhase(p.id)}
                  >
                    {lang === 'es' ? p.es : p.en}
                  </button>
                );
              })}
            </div>
          </div>

          {/* DESKTOP / TABLET PRESENTATION DIAGRAM (PURE VECTOR SVG) */}
          <div className="model-arch-svg-wrap" role="img" aria-label={
            lang === 'es'
              ? 'Diagrama institucional del modelo estocástico 46 & 2: ingesta de datos, núcleo de 6 modelos encadenados, decisiones ejecutivas y ciclo cerrado de actualización Bayesiana'
              : 'Institutional diagram of the 46 & 2 stochastic model: data intake, 6-stage chained engine, executive decisions, and closed Bayesian feedback loop'
          }>
            <svg
              viewBox="0 0 1200 548"
              className={`model-arch-svg ${inView ? 'is-visible' : ''}`}
              preserveAspectRatio="xMidYMid meet"
            >
              <defs>
                <pattern id="archDotGrid" width="24" height="24" patternUnits="userSpaceOnUse">
                  <circle
                    cx="2"
                    cy="2"
                    r="1"
                    fill={isLight ? 'rgba(24, 54, 66, 0.14)' : 'rgba(137, 194, 217, 0.16)'}
                  />
                </pattern>

                <linearGradient id="archCoreBg" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop
                    offset="0%"
                    stopColor={isLight ? 'rgba(35, 89, 114, 0.06)' : 'rgba(137, 194, 217, 0.08)'}
                  />
                  <stop
                    offset="100%"
                    stopColor={isLight ? 'rgba(255, 75, 62, 0.04)' : 'rgba(255, 75, 62, 0.06)'}
                  />
                </linearGradient>

                <linearGradient id="archFeedbackGrad" x1="100%" y1="0%" x2="0%" y2="0%">
                  <stop offset="0%" stopColor={strokeCoral} />
                  <stop offset="55%" stopColor={strokeIce} />
                  <stop offset="100%" stopColor={strokeEmerald} />
                </linearGradient>

                <filter id="archGlow" x="-30%" y="-30%" width="160%" height="160%">
                  <feGaussianBlur stdDeviation="3.2" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>

                <marker
                  id="arrowIce"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 1 2 L 8 5 L 1 8 z" fill={strokeIce} opacity="0.85" />
                </marker>
                <marker
                  id="arrowCoral"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 1 2 L 8 5 L 1 8 z" fill={strokeCoral} />
                </marker>
                <marker
                  id="arrowEmerald"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 1 2 L 8 5 L 1 8 z" fill={strokeEmerald} />
                </marker>
              </defs>

              {/* Subtle technical dot grid backdrop */}
              <rect x="0" y="0" width="1200" height="548" rx="14" fill="url(#archDotGrid)" />

              {/* Central Stochastic Engine Enclosure */}
              <rect
                x="286"
                y="18"
                width="618"
                height="422"
                rx="18"
                fill="url(#archCoreBg)"
                stroke={
                  isPhaseActive(1) || isPhaseActive(2)
                    ? strokeCoral
                    : isLight
                      ? 'rgba(35, 89, 114, 0.28)'
                      : 'rgba(137, 194, 217, 0.25)'
                }
                strokeWidth={isPhaseActive(1) || isPhaseActive(2) ? '1.6' : '1.1'}
                strokeDasharray="6 5"
                className="arch-core-enclosure"
              />
              <text
                x="595"
                y="37"
                textAnchor="middle"
                fill={strokeCoral}
                fontFamily="JetBrains Mono, monospace"
                fontSize="10.5"
                fontWeight="700"
                letterSpacing="1.8"
              >
                {lang === 'es'
                  ? 'NÚCLEO ESTOCÁSTICO 46 & 2 · 6 ETAPAS ENCADENADAS'
                  : '46 & 2 STOCHASTIC CORE · 6 CHAINED STAGES'}
              </text>

              {/* Column Layer Titles */}
              <text
                x="134"
                y="46"
                textAnchor="middle"
                fill={isPhaseActive(0) ? strokeCoral : 'var(--text-silver)'}
                fontFamily="JetBrains Mono, monospace"
                fontSize="10.5"
                fontWeight="700"
                letterSpacing="1.4"
              >
                {lang === 'es' ? '01 · INGESTA DE DATOS' : '01 · DATA INTAKE'}
              </text>
              <text
                x="436"
                y="56"
                textAnchor="middle"
                fill={isPhaseActive(1) ? strokeCoral : 'var(--text-muted)'}
                fontFamily="JetBrains Mono, monospace"
                fontSize="9.8"
                fontWeight="700"
                letterSpacing="1.2"
              >
                {lang === 'es' ? 'DIAGNÓSTICO & DINÁMICA' : 'DIAGNOSTICS & DYNAMICS'}
              </text>
              <text
                x="754"
                y="56"
                textAnchor="middle"
                fill={isPhaseActive(2) ? strokeCoral : 'var(--text-muted)'}
                fontFamily="JetBrains Mono, monospace"
                fontSize="9.8"
                fontWeight="700"
                letterSpacing="1.2"
              >
                {lang === 'es' ? 'OPERACIÓN & VALORACIÓN' : 'OPERATIONS & VALUATION'}
              </text>
              <text
                x="1062"
                y="46"
                textAnchor="middle"
                fill={isPhaseActive(3) ? strokeEmerald : 'var(--text-silver)'}
                fontFamily="JetBrains Mono, monospace"
                fontSize="10.5"
                fontWeight="700"
                letterSpacing="1.4"
              >
                {lang === 'es' ? '04 · DECISIONES 46 & 2' : '04 · 46 & 2 DECISIONS'}
              </text>

              {/* Intra-column Sequential Vertical Connectors inside Core */}
              {[
                { x: 436, y1: 166, y2: 188, color: strokeIce, marker: 'url(#arrowIce)' },
                { x: 436, y1: 292, y2: 314, color: strokeIce, marker: 'url(#arrowIce)' },
                { x: 754, y1: 166, y2: 188, color: strokeEmerald, marker: 'url(#arrowEmerald)' },
                { x: 754, y1: 292, y2: 314, color: strokeCoral, marker: 'url(#arrowCoral)' },
              ].map((v, idx) => (
                <line
                  key={idx}
                  x1={v.x}
                  y1={v.y1}
                  x2={v.x}
                  y2={v.y2}
                  stroke={v.color}
                  strokeWidth="1.6"
                  strokeDasharray="3 3"
                  opacity="0.7"
                  markerEnd={v.marker}
                />
              ))}

              {/* Directional Flow Edges + Animated Light Pulses */}
              {FLOW_EDGES.map((edge) => {
                const edgeColor = getToneColor(edge.tone);
                const markerId =
                  edge.tone === 'coral'
                    ? 'url(#arrowCoral)'
                    : edge.tone === 'emerald'
                      ? 'url(#arrowEmerald)'
                      : 'url(#arrowIce)';
                return (
                  <g key={edge.id}>
                    {/* Base subtle track */}
                    <path
                      d={edge.d}
                      fill="none"
                      stroke={edgeColor}
                      strokeWidth="1.4"
                      opacity={isLight ? '0.26' : '0.24'}
                      markerEnd={markerId}
                    />
                    {/* Animated flowing dash overlay */}
                    <path
                      d={edge.d}
                      fill="none"
                      stroke={edgeColor}
                      strokeWidth="1.9"
                      strokeDasharray="5 11"
                      opacity={isLight ? '0.68' : '0.72'}
                      className="arch-flow-stream"
                    />
                    {/* Traveling glowing pulse packet */}
                    {!reducedMotion && inView && (
                      <circle r="3.4" fill={edgeColor} filter="url(#archGlow)">
                        <animateMotion
                          dur={edge.dur}
                          begin={edge.begin}
                          repeatCount="indefinite"
                          path={edge.d}
                        />
                      </circle>
                    )}
                  </g>
                );
              })}

              {/* CLOSED BAYESIAN FEEDBACK LOOP (Bottom Return Arc) */}
              <g className={`arch-feedback-group ${isBayesianLoopActive ? 'is-spotlight' : ''}`}>
                <path
                  d={BAYESIAN_FEEDBACK_PATH}
                  fill="none"
                  stroke="url(#archFeedbackGrad)"
                  strokeWidth={isBayesianLoopActive ? '2.6' : '1.9'}
                  opacity={isBayesianLoopActive ? '0.95' : '0.42'}
                  markerEnd="url(#arrowEmerald)"
                />
                <path
                  d={BAYESIAN_FEEDBACK_PATH}
                  fill="none"
                  stroke="url(#archFeedbackGrad)"
                  strokeWidth="2.2"
                  strokeDasharray="7 12"
                  opacity="0.88"
                  className="arch-flow-stream-slow"
                />
                {/* Branch into Diagnostic/Markov recalibration */}
                <path
                  d={BAYESIAN_BRANCH_PATH}
                  fill="none"
                  stroke={strokeIce}
                  strokeWidth="1.5"
                  strokeDasharray="4 5"
                  opacity={isBayesianLoopActive ? '0.9' : '0.45'}
                  markerEnd="url(#arrowIce)"
                />
                {!reducedMotion && inView && (
                  <>
                    <circle r="4.2" fill={strokeCoral} filter="url(#archGlow)">
                      <animateMotion
                        dur="5.2s"
                        begin="0s"
                        repeatCount="indefinite"
                        path={BAYESIAN_FEEDBACK_PATH}
                      />
                    </circle>
                    <circle r="3.6" fill={strokeEmerald} filter="url(#archGlow)">
                      <animateMotion
                        dur="5.2s"
                        begin="2.6s"
                        repeatCount="indefinite"
                        path={BAYESIAN_FEEDBACK_PATH}
                      />
                    </circle>
                  </>
                )}

                {/* Centered Bayesian Feedback Pill Label */}
                <rect
                  x="220"
                  y="493"
                  width="460"
                  height="28"
                  rx="14"
                  fill="var(--bg-card)"
                  stroke={isBayesianLoopActive ? strokeCoral : 'var(--border-strong)'}
                  strokeWidth={isBayesianLoopActive ? '1.5' : '1'}
                />
                <text
                  x="450"
                  y="511"
                  textAnchor="middle"
                  fill={isBayesianLoopActive ? strokeCoral : 'var(--text-silver)'}
                  fontFamily="JetBrains Mono, monospace"
                  fontSize="10"
                  fontWeight="700"
                  letterSpacing="0.8"
                >
                  {lang === 'es'
                    ? '↻ CICLO BAYESIANO · EVIDENCIA DE CAMPO RECALIBRA PRIORS (IC 95%)'
                    : '↻ BAYESIAN LOOP · FIELD EVIDENCE RECALIBRATES PRIORS (95% CrI)'}
                </text>
              </g>

              {/* ALL ARCHITECTURAL NODES */}
              {allNodes.map((node) => {
                const active =
                  isPhaseActive(node.phase) ||
                  (isBayesianLoopActive && (node.id === 'm6' || node.id === 'i3'));
                const dimmed = highlightEnabled && !active;
                const accentColor = getToneColor(node.accent);
                return (
                  <g
                    key={node.id}
                    className={`arch-node ${active ? 'is-spotlight' : ''} ${dimmed ? 'is-dimmed' : ''}`}
                  >
                    {/* Active luminous halo */}
                    {active && (
                      <rect
                        x={node.x - 3.5}
                        y={node.y - 3.5}
                        width={node.w + 7}
                        height={node.h + 7}
                        rx="14"
                        fill="none"
                        stroke={accentColor}
                        strokeWidth="2.2"
                        opacity="0.75"
                        filter="url(#archGlow)"
                      />
                    )}
                    {/* Card surface */}
                    <rect
                      x={node.x}
                      y={node.y}
                      width={node.w}
                      height={node.h}
                      rx="12"
                      fill={active ? 'var(--bg-card-elevated)' : 'var(--bg-card)'}
                      stroke={active ? accentColor : 'var(--border-strong)'}
                      strokeWidth={active ? '2' : '1'}
                    />
                    {/* Top accent bar */}
                    <rect
                      x={node.x + 14}
                      y={node.y}
                      width={active ? node.w - 28 : 42}
                      height={active ? '3' : '2.2'}
                      rx="1.5"
                      fill={accentColor}
                      opacity={active ? '1' : '0.62'}
                    />
                    {/* Kicker tag */}
                    <text
                      x={node.x + 16}
                      y={node.y + 24}
                      fill={accentColor}
                      fontFamily="JetBrains Mono, monospace"
                      fontSize="9.5"
                      fontWeight="700"
                      letterSpacing="0.9"
                    >
                      {node.tag[lang]}
                    </text>
                    {/* Active beacon dot */}
                    <circle
                      cx={node.x + node.w - 16}
                      cy={node.y + 20}
                      r={active ? '4' : '2.8'}
                      fill={accentColor}
                      opacity={active ? '1' : '0.45'}
                    />
                    {/* Main Node Title */}
                    <text
                      x={node.x + 16}
                      y={node.y + 52}
                      fill="var(--text-white)"
                      fontFamily="Plus Jakarta Sans, sans-serif"
                      fontSize="14.2"
                      fontWeight="700"
                    >
                      {node.title[lang]}
                    </text>
                    {/* Formula / Sub-spec */}
                    <text
                      x={node.x + 16}
                      y={node.y + 78}
                      fill="var(--text-silver)"
                      fontFamily="JetBrains Mono, monospace"
                      fontSize="10.2"
                    >
                      {node.formula[lang]}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* MOBILE COMPACT PRESENTATION SCHEMATIC (< 760px) */}
          <div className="model-arch-mobile">
            {mobileGroups.map((grp, gIdx) => (
              <div key={grp.header} className="model-arch-mobile-group">
                <div
                  className={`model-arch-mobile-title font-mono-tech ${
                    isPhaseActive(grp.phase) ? 'active' : ''
                  }`}
                >
                  {grp.header}
                </div>
                <div className="model-arch-mobile-cards">
                  {grp.nodes.map((node) => {
                    const accentColor = getToneColor(node.accent);
                    const active =
                      isPhaseActive(grp.phase) ||
                      (isBayesianLoopActive && (node.id === 'm6' || node.id === 'i3'));
                    const dimmed = highlightEnabled && !active;
                    return (
                      <div
                        key={node.id}
                        className="model-arch-mobile-card"
                        style={{
                          borderTopColor: accentColor,
                          borderColor: active ? accentColor : undefined,
                          opacity: dimmed ? 0.48 : 1,
                          transition: 'opacity 0.3s ease, border-color 0.3s ease',
                        }}
                      >
                        <div className="font-mono-tech" style={{ fontSize: '0.62rem', color: accentColor, fontWeight: 700 }}>
                          {node.tag[lang]}
                        </div>
                        <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-white)', margin: '0.2rem 0' }}>
                          {node.title[lang]}
                        </div>
                        <div className="font-mono-tech" style={{ fontSize: '0.68rem', color: 'var(--text-silver)' }}>
                          {node.formula[lang]}
                        </div>
                      </div>
                    );
                  })}
                </div>
                {gIdx < mobileGroups.length - 1 && (
                  <div className="model-arch-mobile-arrow" aria-hidden="true">
                    ↓
                  </div>
                )}
              </div>
            ))}
            <div className="model-arch-mobile-loop font-mono-tech">
              {lang === 'es'
                ? '↻ CICLO BAYESIANO · EVIDENCIA DE CAMPO RECALIBRA PRIORS (IC 95%)'
                : '↻ BAYESIAN LOOP · FIELD EVIDENCE RECALIBRATES PRIORS (95% CrI)'}
            </div>
          </div>

          {/* 4 INSTITUTIONAL METHODOLOGY GUARANTEES */}
          <div className="foundation-strip">
            <div className="foundation-item">
              <span className="font-mono-tech" style={{ color: 'var(--coral)', fontSize: '0.63rem' }}>
                01 · {lang === 'es' ? 'RIGOR DE INSUMOS' : 'INPUT DISCIPLINE'}
              </span>
              <strong>
                {lang === 'es'
                  ? 'Separación estricta entre datos duros y priors [mín, moda, máx]'
                  : 'Strict separation between hard data and [min, mode, max] priors'}
              </strong>
            </div>
            <div className="foundation-item">
              <span className="font-mono-tech" style={{ color: 'var(--coral)', fontSize: '0.63rem' }}>
                02 · {lang === 'es' ? 'TIMING S(t) / h(t)' : 'SURVIVAL TIMING'}
              </span>
              <strong>
                {lang === 'es'
                  ? 'Intervención cuantificada antes de la ventana de quiebre'
                  : 'Quantified intervention ahead of hazard acceleration'}
              </strong>
            </div>
            <div className="foundation-item">
              <span className="font-mono-tech" style={{ color: 'var(--coral)', fontSize: '0.63rem' }}>
                03 · {lang === 'es' ? 'VIABILIDAD OPERATIVA' : 'OPERATIONAL GUARDRAILS'}
              </span>
              <strong>
                {lang === 'es'
                  ? 'Control de saturación ρ < 0.85 y disciplina de margen'
                  : 'Queue utilization ρ < 0.85 & margin discipline'}
              </strong>
            </div>
            <div className="foundation-item">
              <span className="font-mono-tech" style={{ color: 'var(--coral)', fontSize: '0.63rem' }}>
                04 · {lang === 'es' ? 'CONVERGENCIA BAYESIANA' : 'BAYESIAN CONVERGENCE'}
              </span>
              <strong>
                {lang === 'es'
                  ? 'Cada ola de evidencia en campo estrecha el IC 95%'
                  : 'Every field wave tightens the 95% credible interval'}
              </strong>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
