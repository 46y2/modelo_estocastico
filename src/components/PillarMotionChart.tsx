import type { Language, ThemeMode } from '../data/advisoryData';
import { usePrefersReducedMotion } from '../hooks/useLandingMotion';

interface PillarMotionChartProps {
  pillarNum: string;
  lang: Language;
  theme: ThemeMode;
}

export function PillarMotionChart({ pillarNum, lang, theme }: PillarMotionChartProps) {
  const reducedMotion = usePrefersReducedMotion();
  const isLight = theme === 'light';

  const colIce = isLight ? '#1D4B61' : '#89C2D9';
  const colIceSoft = isLight ? 'rgba(29, 75, 97, 0.16)' : 'rgba(137, 194, 217, 0.18)';
  const colEmerald = isLight ? '#059669' : '#4FD1A5';
  const colEmeraldSoft = isLight ? 'rgba(5, 150, 105, 0.16)' : 'rgba(79, 209, 165, 0.18)';
  const colCoral = isLight ? '#E63E31' : '#FF4B3E';
  const colCoralSoft = isLight ? 'rgba(230, 62, 49, 0.16)' : 'rgba(255, 75, 62, 0.18)';
  const colGrid = isLight ? 'rgba(24, 54, 66, 0.13)' : 'rgba(137, 194, 217, 0.14)';
  const colMuted = isLight ? '#5E7582' : '#7E96A5';
  const colText = isLight ? '#0D161C' : '#F4F7FA';

  const headerMap: Record<string, { kicker: { es: string; en: string }; badge: string }> = {
    '01': {
      kicker: { es: 'SIMULACIÓN WATERFALL · EBITDA & EV', en: 'WATERFALL SIMULATION · EBITDA & EV' },
      badge: '+24.6% EV',
    },
    '02': {
      kicker: { es: 'CONO ESTOCÁSTICO · 10,000 TRAYECTORIAS', en: 'STOCHASTIC CONE · 10,000 PATHS' },
      badge: 'P10 / P50 / P90',
    },
    '03': {
      kicker: { es: 'CURVA SUPERVIVENCIA S(t) · HAZARD h(t)', en: 'SURVIVAL CURVE S(t) · HAZARD h(t)' },
      badge: 'XGBOOST + SHAP',
    },
    '04': {
      kicker: { es: 'MATRIZ RETENCIÓN COHORTES · M1–M24', en: 'COHORT RETENTION MATRIX · M1–M24' },
      badge: 'HEATMAP LIVE',
    },
    '05': {
      kicker: { es: 'CUOTA DE ELECCIÓN · LOGIT MULTINOMIAL', en: 'CHOICE SHARE · MULTINOMIAL LOGIT' },
      badge: '3.4x ROI NETO',
    },
    '06': {
      kicker: { es: 'ABSORCIÓN MARKOV & CONVERGENCIA BAYESIANA', en: 'MARKOV ABSORPTION & BAYESIAN UPDATE' },
      badge: 'B = NR · IC 95%',
    },
  };

  const meta = headerMap[pillarNum] || headerMap['02'];

  return (
    <div key={pillarNum} className="pillar-motion-card">
      <div className="pillar-motion-head">
        <span className="pillar-motion-kicker font-mono-tech">
          <span className="live-pulse-dot" aria-hidden="true" />
          {meta.kicker[lang]}
        </span>
        <span className="pillar-motion-badge font-mono-tech">{meta.badge}</span>
      </div>

      {/* 01: EBITDA WATERFALL BRIDGE */}
      {pillarNum === '01' && (
        <svg viewBox="0 0 460 190" className="pillar-motion-svg" role="img" aria-label="EBITDA Bridge Waterfall">
          {[40, 82, 124, 160].map((y) => (
            <line key={y} x1="20" y1={y} x2="444" y2={y} stroke={colGrid} strokeWidth="1" />
          ))}
          {[
            { lbl: 'Base', x: 34, y: 98, h: 62, val: '$18.2M', fill: colIce, delay: '0.05s' },
            { lbl: 'Pricing', x: 118, y: 76, h: 22, val: '+$2.4M', fill: colEmerald, delay: '0.18s' },
            { lbl: lang === 'es' ? 'Retenc.' : 'Retent.', x: 202, y: 52, h: 24, val: '+$2.9M', fill: colCoral, delay: '0.31s' },
            { lbl: 'OpEx AI', x: 286, y: 36, h: 16, val: '+$1.7M', fill: colEmerald, delay: '0.44s' },
            { lbl: 'Target', x: 370, y: 36, h: 124, val: '$25.2M', fill: colIce, delay: '0.57s' },
          ].map((b, i) => (
            <g key={b.lbl}>
              <rect
                x={b.x}
                y={b.y}
                width="56"
                height={b.h}
                rx="6"
                fill={b.fill}
                opacity={i === 0 || i === 4 ? 0.92 : 0.88}
                className="pm-bar-rise"
                style={{
                  transformOrigin: `${b.x + 28}px 160px`,
                  animationDelay: b.delay,
                }}
              />
              <text
                x={b.x + 28}
                y={b.y - 7}
                textAnchor="middle"
                fill={i === 2 ? colCoral : colText}
                fontFamily="JetBrains Mono, monospace"
                fontSize="10"
                fontWeight="700"
                className="pm-fade-in"
                style={{ animationDelay: b.delay }}
              >
                {b.val}
              </text>
              <text
                x={b.x + 28}
                y="177"
                textAnchor="middle"
                fill={colMuted}
                fontFamily="JetBrains Mono, monospace"
                fontSize="9.5"
              >
                {b.lbl}
              </text>
            </g>
          ))}
          {/* Connector lines */}
          {[
            { x1: 90, x2: 118, y: 98 },
            { x1: 174, x2: 202, y: 76 },
            { x1: 258, x2: 286, y: 52 },
            { x1: 342, x2: 370, y: 36 },
          ].map((c, idx) => (
            <line
              key={idx}
              x1={c.x1}
              y1={c.y}
              x2={c.x2}
              y2={c.y}
              stroke={colMuted}
              strokeDasharray="3 3"
              strokeWidth="1.2"
              opacity="0.7"
            />
          ))}
        </svg>
      )}

      {/* 02: MONTE CARLO STOCHASTIC CONE */}
      {pillarNum === '02' && (
        <svg viewBox="0 0 460 190" className="pillar-motion-svg" role="img" aria-label="Monte Carlo Stochastic Cone">
          <defs>
            <linearGradient id="pmMcRibbon" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={colIce} stopOpacity="0.06" />
              <stop offset="100%" stopColor={colIce} stopOpacity="0.28" />
            </linearGradient>
          </defs>
          {[32, 74, 116, 158].map((y) => (
            <line key={y} x1="36" y1={y} x2="436" y2={y} stroke={colGrid} strokeWidth="1" />
          ))}
          {/* P10-P90 Shaded Cone */}
          <path
            d="M 42 146 L 138 112 L 234 78 L 330 48 L 424 24 L 424 120 L 330 128 L 234 136 L 138 142 L 42 146 Z"
            fill="url(#pmMcRibbon)"
            className="pm-fade-in"
            style={{ animationDelay: '0.15s' }}
          />
          {/* Sample stochastic rays */}
          {[
            'M 42 146 Q 140 122, 234 94 T 424 44',
            'M 42 146 Q 140 132, 234 114 T 424 72',
            'M 42 146 Q 140 116, 234 86 T 424 36',
            'M 42 146 Q 140 136, 234 126 T 424 102',
            'M 42 146 Q 140 128, 234 100 T 424 58',
          ].map((d, idx) => (
            <path
              key={idx}
              d={d}
              fill="none"
              stroke={colIce}
              strokeWidth="1"
              opacity="0.32"
              pathLength={100}
              className="pm-line-draw"
              style={{ animationDelay: `${0.08 + idx * 0.06}s` }}
            />
          ))}
          {/* P90, P50, P10 principal curves */}
          <path
            d="M 42 146 L 138 112 L 234 78 L 330 48 L 424 24"
            fill="none"
            stroke={colIce}
            strokeWidth="2.2"
            pathLength={100}
            className="pm-line-draw"
            style={{ animationDelay: '0.18s' }}
          />
          <path
            id="pmMcP50Path"
            d="M 42 146 L 138 124 L 234 102 L 330 82 L 424 62"
            fill="none"
            stroke={colText}
            strokeWidth="2.6"
            pathLength={100}
            className="pm-line-draw"
            style={{ animationDelay: '0.28s' }}
          />
          <path
            d="M 42 146 L 138 142 L 234 136 L 330 128 L 424 120"
            fill="none"
            stroke={colCoral}
            strokeWidth="2.2"
            strokeDasharray="5 4"
            pathLength={100}
            className="pm-line-draw"
            style={{ animationDelay: '0.38s' }}
          />
          {/* Traveling pulse along P50 */}
          {!reducedMotion && (
            <circle r="4" fill={colEmerald}>
              <animateMotion
                dur="3.4s"
                repeatCount="indefinite"
                path="M 42 146 L 138 124 L 234 102 L 330 82 L 424 62"
              />
            </circle>
          )}
          {/* Terminal Labels & Beacons */}
          {[
            { y: 24, lbl: 'P90', col: colIce },
            { y: 62, lbl: 'P50', col: colText },
            { y: 120, lbl: 'P10', col: colCoral },
          ].map((pt) => (
            <g key={pt.lbl}>
              <circle cx="424" cy={pt.y} r="6.5" fill={pt.col} opacity="0.22" className="spark-beacon" style={{ transformOrigin: `424px ${pt.y}px` }} />
              <circle cx="424" cy={pt.y} r="3.5" fill={pt.col} />
              <text x="434" y={pt.y + 3} fill={pt.col} fontFamily="JetBrains Mono, monospace" fontSize="9.5" fontWeight="700">
                {pt.lbl}
              </text>
            </g>
          ))}
          {['T0', 'Y1', 'Y2', 'Y3', 'Y4'].map((yr, idx) => (
            <text
              key={yr}
              x={42 + idx * 95.5}
              y="177"
              textAnchor="middle"
              fill={colMuted}
              fontFamily="JetBrains Mono, monospace"
              fontSize="9.5"
            >
              {yr}
            </text>
          ))}
        </svg>
      )}

      {/* 03: CHURN & SURVIVAL S(t) + HAZARD WINDOW */}
      {pillarNum === '03' && (
        <svg viewBox="0 0 460 190" className="pillar-motion-svg" role="img" aria-label="Survival Curve and Churn Hazard">
          {[32, 74, 116, 158].map((y) => (
            <line key={y} x1="36" y1={y} x2="438" y2={y} stroke={colGrid} strokeWidth="1" />
          ))}
          {/* Critical Hazard Window Highlight M2-M4 */}
          <rect
            x="104"
            y="24"
            width="106"
            height="134"
            rx="6"
            fill={colCoralSoft}
            className="pm-pulse-band"
          />
          <text x="157" y="38" textAnchor="middle" fill={colCoral} fontFamily="JetBrains Mono, monospace" fontSize="8.8" fontWeight="700">
            {lang === 'es' ? 'VENTANA CRÍTICA h(t)' : 'CRITICAL HAZARD h(t)'}
          </text>
          {/* Baseline S(t) */}
          <path
            d="M 40 34 C 95 44, 130 82, 185 112 C 250 136, 330 144, 434 150"
            fill="none"
            stroke={colCoral}
            strokeWidth="2.2"
            strokeDasharray="5 4"
            pathLength={100}
            className="pm-line-draw"
            style={{ animationDelay: '0.12s' }}
          />
          {/* Intervened S(t) */}
          <path
            d="M 40 34 C 100 39, 145 54, 210 66 C 285 78, 355 84, 434 88"
            fill="none"
            stroke={colEmerald}
            strokeWidth="2.8"
            pathLength={100}
            className="pm-line-draw"
            style={{ animationDelay: '0.26s' }}
          />
          {!reducedMotion && (
            <circle r="4" fill={colEmerald}>
              <animateMotion
                dur="3.6s"
                repeatCount="indefinite"
                path="M 40 34 C 100 39, 145 54, 210 66 C 285 78, 355 84, 434 88"
              />
            </circle>
          )}
          {/* Uplift Callout */}
          <line x1="422" y1="88" x2="422" y2="150" stroke={colEmerald} strokeWidth="1.5" strokeDasharray="3 3" />
          <rect x="330" y="106" width="84" height="22" rx="6" fill="var(--bg-card)" stroke={colEmerald} strokeWidth="1" />
          <text x="372" y="121" textAnchor="middle" fill={colEmerald} fontFamily="JetBrains Mono, monospace" fontSize="9.5" fontWeight="700">
            +14.2 pp S(t)
          </text>
          {['M1', 'M3', 'M6', 'M9', 'M12'].map((m, i) => (
            <text key={m} x={40 + i * 98.5} y="177" textAnchor="middle" fill={colMuted} fontFamily="JetBrains Mono, monospace" fontSize="9.5">
              {m}
            </text>
          ))}
        </svg>
      )}

      {/* 04: COHORT RETENTION HEATMAP M1-M24 */}
      {pillarNum === '04' && (
        <svg viewBox="0 0 460 190" className="pillar-motion-svg" role="img" aria-label="Cohort Retention Heatmap">
          {['M1', 'M3', 'M6', 'M12', 'M18', 'M24'].map((m, ci) => (
            <text
              key={m}
              x={86 + ci * 60}
              y="22"
              textAnchor="middle"
              fill={colMuted}
              fontFamily="JetBrains Mono, monospace"
              fontSize="9.5"
              fontWeight="700"
            >
              {m}
            </text>
          ))}
          {[
            { lbl: 'C-01', vals: [100, 88, 79, 71, 66, 63] },
            { lbl: 'C-02', vals: [100, 90, 82, 75, 70, 68] },
            { lbl: 'C-03', vals: [100, 91, 84, 78, 74, 72] },
            { lbl: 'C-04', vals: [100, 93, 87, 82, 79, 77] },
            { lbl: 'C-05', vals: [100, 95, 90, 86, 84, 82] },
          ].map((row, ri) => (
            <g key={row.lbl}>
              <text
                x="32"
                y={47 + ri * 28}
                textAnchor="middle"
                fill={colMuted}
                fontFamily="JetBrains Mono, monospace"
                fontSize="9.5"
                fontWeight="700"
              >
                {row.lbl}
              </text>
              {row.vals.map((v, ci) => {
                const bg =
                  v >= 88
                    ? colEmerald
                    : v >= 78
                      ? colIce
                      : v >= 70
                        ? colIceSoft
                        : colCoralSoft;
                const txtCol = v >= 78 ? (isLight ? '#FFFFFF' : '#060A0D') : v >= 70 ? colText : colCoral;
                return (
                  <g
                    key={ci}
                    className="pm-cell-pop"
                    style={{
                      transformOrigin: `${86 + ci * 60}px ${43 + ri * 28}px`,
                      animationDelay: `${(ri + ci) * 48}ms`,
                    }}
                  >
                    <rect
                      x={59 + ci * 60}
                      y={31 + ri * 28}
                      width="54"
                      height="23"
                      rx="5"
                      fill={bg}
                      opacity={v >= 78 ? 0.88 : 1}
                    />
                    <text
                      x={86 + ci * 60}
                      y={46 + ri * 28}
                      textAnchor="middle"
                      fill={txtCol}
                      fontFamily="JetBrains Mono, monospace"
                      fontSize="9.5"
                      fontWeight="700"
                    >
                      {v}%
                    </text>
                  </g>
                );
              })}
            </g>
          ))}
        </svg>
      )}

      {/* 05: BENEFIT & DISCRETE CHOICE (MULTINOMIAL LOGIT) */}
      {pillarNum === '05' && (
        <svg viewBox="0 0 460 190" className="pillar-motion-svg" role="img" aria-label="Discrete Choice Benefit Share">
          {[
            { lbl: lang === 'es' ? 'Alivio Cuota' : 'Fee Relief', pct: 34.2, w: 230, col: colCoral, delay: '0.06s' },
            { lbl: lang === 'es' ? 'Tutoría & Apoyo' : 'Coaching', pct: 24.8, w: 168, col: colEmerald, delay: '0.16s' },
            { lbl: lang === 'es' ? 'Comunidad' : 'Community', pct: 18.6, w: 126, col: colIce, delay: '0.26s' },
            { lbl: lang === 'es' ? 'Credenciales' : 'Credentials', pct: 13.4, w: 92, col: colIce, delay: '0.36s' },
            { lbl: 'Status Quo', pct: 9.0, w: 62, col: colMuted, delay: '0.46s' },
          ].map((item, idx) => {
            const y = 24 + idx * 32;
            return (
              <g key={item.lbl}>
                <text
                  x="118"
                  y={y + 14}
                  textAnchor="end"
                  fill={colText}
                  fontFamily="Plus Jakarta Sans, sans-serif"
                  fontSize="10.5"
                  fontWeight="600"
                >
                  {item.lbl}
                </text>
                <rect x="128" y={y + 2} width="268" height="18" rx="5" fill={colGrid} />
                <rect
                  x="128"
                  y={y + 2}
                  width={item.w}
                  height="18"
                  rx="5"
                  fill={item.col}
                  className="pm-bar-grow-x"
                  style={{
                    transformOrigin: '128px center',
                    animationDelay: item.delay,
                  }}
                />
                <text
                  x={136 + item.w}
                  y={y + 15}
                  fill={item.col}
                  fontFamily="JetBrains Mono, monospace"
                  fontSize="10"
                  fontWeight="700"
                  className="pm-fade-in"
                  style={{ animationDelay: item.delay }}
                >
                  {item.pct.toFixed(1)}%
                </text>
              </g>
            );
          })}
        </svg>
      )}

      {/* 06: MARKOV STATE FLOW + BAYESIAN CONVERGENCE */}
      {pillarNum === '06' && (
        <svg viewBox="0 0 460 190" className="pillar-motion-svg" role="img" aria-label="Markov Flow and Bayesian Convergence">
          {/* Left half: Compact Absorbing Markov State Flow */}
          <text x="115" y="18" textAnchor="middle" fill={colMuted} fontFamily="JetBrains Mono, monospace" fontSize="9" fontWeight="700">
            MARKOV P(Q, R)
          </text>
          <path d="M 88 58 L 148 58" fill="none" stroke={colIce} strokeWidth="1.8" strokeDasharray="4 4" className="arch-flow-stream" />
          <path d="M 60 80 L 60 128" fill="none" stroke={colCoral} strokeWidth="1.8" strokeDasharray="4 4" className="arch-flow-stream" />
          <path d="M 176 80 L 176 128" fill="none" stroke={colEmerald} strokeWidth="1.8" strokeDasharray="4 4" className="arch-flow-stream" />
          <path d="M 88 148 L 148 148" fill="none" stroke={colEmerald} strokeWidth="1.6" strokeDasharray="4 4" className="arch-flow-stream" />
          {!reducedMotion && (
            <>
              <circle r="3.4" fill={colIce}>
                <animateMotion dur="2.2s" repeatCount="indefinite" path="M 88 58 L 148 58" />
              </circle>
              <circle r="3.4" fill={colEmerald}>
                <animateMotion dur="2.4s" repeatCount="indefinite" path="M 176 80 L 176 128" />
              </circle>
            </>
          )}
          {[
            { x: 24, y: 38, lbl: 'S0', sub: lang === 'es' ? 'Activo' : 'Active', col: colIce },
            { x: 148, y: 38, lbl: 'S1', sub: lang === 'es' ? 'Riesgo' : 'Risk', col: colCoral },
            { x: 24, y: 128, lbl: 'A1', sub: lang === 'es' ? 'Fuga' : 'Churn', col: colCoral },
            { x: 148, y: 128, lbl: 'A2', sub: lang === 'es' ? 'Reten.' : 'Retain', col: colEmerald },
          ].map((n, idx) => (
            <g key={n.lbl} className="pm-cell-pop" style={{ transformOrigin: `${n.x + 34}px ${n.y + 20}px`, animationDelay: `${idx * 80}ms` }}>
              <rect x={n.x} y={n.y} width="68" height="40" rx="8" fill="var(--bg-card)" stroke={n.col} strokeWidth="1.4" />
              <text x={n.x + 34} y={n.y + 17} textAnchor="middle" fill={n.col} fontFamily="JetBrains Mono, monospace" fontSize="10" fontWeight="700">
                {n.lbl}
              </text>
              <text x={n.x + 34} y={n.y + 31} textAnchor="middle" fill={colText} fontFamily="Plus Jakarta Sans, sans-serif" fontSize="9.5" fontWeight="600">
                {n.sub}
              </text>
            </g>
          ))}

          {/* Divider */}
          <line x1="238" y1="22" x2="238" y2="174" stroke={colGrid} strokeDasharray="3 3" />

          {/* Right half: Bayesian Prior -> Posterior Bell Narrowing */}
          <text x="348" y="18" textAnchor="middle" fill={colMuted} fontFamily="JetBrains Mono, monospace" fontSize="9" fontWeight="700">
            PRIOR → POSTERIOR (IC 95%)
          </text>
          <line x1="254" y1="154" x2="444" y2="154" stroke={colGrid} strokeWidth="1.2" />
          {/* Wide Prior curve */}
          <path
            d="M 258 154 C 282 152, 294 96, 330 96 C 366 96, 382 152, 412 154 Z"
            fill={colCoralSoft}
            className="pm-fade-in"
            style={{ animationDelay: '0.12s' }}
          />
          <path
            d="M 258 154 C 282 152, 294 96, 330 96 C 366 96, 382 152, 412 154"
            fill="none"
            stroke={colCoral}
            strokeWidth="1.8"
            strokeDasharray="4 3"
            pathLength={100}
            className="pm-line-draw"
            style={{ animationDelay: '0.15s' }}
          />
          {/* Narrow Sharp Posterior curve */}
          <path
            d="M 322 154 C 344 152, 356 44, 372 44 C 388 44, 400 152, 424 154 Z"
            fill={colEmeraldSoft}
            className="pm-fade-in"
            style={{ animationDelay: '0.35s' }}
          />
          <path
            d="M 322 154 C 344 152, 356 44, 372 44 C 388 44, 400 152, 424 154"
            fill="none"
            stroke={colEmerald}
            strokeWidth="2.4"
            pathLength={100}
            className="pm-line-draw"
            style={{ animationDelay: '0.32s' }}
          />
          <circle cx="372" cy="44" r="4" fill={colEmerald} />
          <text x="308" y="88" textAnchor="middle" fill={colCoral} fontFamily="JetBrains Mono, monospace" fontSize="9" fontWeight="700">
            Prior
          </text>
          <text x="374" y="36" textAnchor="middle" fill={colEmerald} fontFamily="JetBrains Mono, monospace" fontSize="9.5" fontWeight="700">
            Posterior
          </text>
          <text x="348" y="174" textAnchor="middle" fill={colEmerald} fontFamily="JetBrains Mono, monospace" fontSize="9">
            {lang === 'es' ? '−58% incertidumbre' : '−58% uncertainty'}
          </text>
        </svg>
      )}
    </div>
  );
}
