import { useState, type MouseEvent } from 'react';
import {
  type Language,
  type RadarProfileKey,
  radarProfiles,
  translations,
} from '../data/advisoryData';
import { useCountUp, useInViewOnce, usePrefersReducedMotion } from '../hooks/useLandingMotion';

interface RadarSectionProps {
  lang: Language;
  onShowTooltip: (e: MouseEvent<SVGElement>, label: string, value: string) => void;
  onHideTooltip: () => void;
}

const BAR_SHADES = [
  'var(--chart-bar-4)',
  'var(--chart-bar-3)',
  'var(--chart-bar-2)',
  'var(--chart-bar-1)',
  'var(--slate-4)',
];
const RISK_VALS = [44, 42, 41, 43, 39, 37, 36, 35, 34, 31, 29, 27, 25, 23];

export function RadarSection({ lang, onShowTooltip, onHideTooltip }: RadarSectionProps) {
  const [profileKey, setProfileKey] = useState<RadarProfileKey>('fintech');
  const { ref: sectionRef, inView } = useInViewOnce<HTMLElement>(0.14);
  const reducedMotion = usePrefersReducedMotion();
  const t = translations[lang];
  const data = radarProfiles[profileKey];
  const animatedOverall = useCountUp(data.overall, { durationMs: 850, active: inView, decimals: 0 });
  const animatedRedline = useCountUp(data.redline.score, {
    durationMs: 850,
    active: inView,
    decimals: 0,
  });

  const cx = 235;
  const cy = 205;
  const maxR = 138;
  const n = data.axes.length;

  const getRingPoints = (scale: number) =>
    data.axes
      .map((_, i) => {
        const ang = (Math.PI * 2 * i) / n - Math.PI / 2;
        return `${(cx + Math.cos(ang) * maxR * scale).toFixed(1)},${(
          cy +
          Math.sin(ang) * maxR * scale
        ).toFixed(1)}`;
      })
      .join(' ');

  const vertices = data.axes.map((ax, i) => {
    const ang = (Math.PI * 2 * i) / n - Math.PI / 2;
    const xEnd = cx + Math.cos(ang) * maxR;
    const yEnd = cy + Math.sin(ang) * maxR;
    const rVal = (ax.val / 100) * maxR;
    const vx = cx + Math.cos(ang) * rVal;
    const vy = cy + Math.sin(ang) * rVal;
    const lx = cx + Math.cos(ang) * (maxR + 28);
    const ly = cy + Math.sin(ang) * (maxR + 24);
    const anchor: 'start' | 'end' | 'middle' =
      Math.cos(ang) > 0.2 ? 'start' : Math.cos(ang) < -0.2 ? 'end' : 'middle';
    return { ax, xEnd, yEnd, vx, vy, lx, ly, anchor };
  });

  const dataPolyPoints = vertices
    .map((v) => `${v.vx.toFixed(1)},${v.vy.toFixed(1)}`)
    .join(' ');

  const tw = 1000;
  const th = 150;
  const padL = 36;
  const padR = 24;
  const padT = 22;
  const padB = 28;
  const totalPts = data.timelineHist.length + data.timelineProj.length - 1;
  const stepX = (tw - padL - padR) / (totalPts - 1);
  const getY = (val: number) => padT + ((100 - val) / 100) * (th - padT - padB);

  const riskD = RISK_VALS.map(
    (v, i) => `${i === 0 ? 'M' : 'L'} ${padL + i * stepX} ${getY(v)}`
  ).join(' ');

  const histD = data.timelineHist
    .map((v, i) => `${i === 0 ? 'M' : 'L'} ${padL + i * stepX} ${getY(v)}`)
    .join(' ');

  const splitIdx = data.timelineHist.length - 1;
  const splitX = padL + splitIdx * stepX;

  const projD = data.timelineProj
    .map((v, i) => `${i === 0 ? 'M' : 'L'} ${padL + (splitIdx + i) * stepX} ${getY(v)}`)
    .join(' ');

  const combinedPts = [...data.timelineHist, ...data.timelineProj.slice(1)];

  return (
    <section
      id="radar"
      ref={sectionRef}
      className={`section-block landing-reveal ${inView ? 'is-visible' : ''}`}
    >
      <div className="ambient-halo" style={{ top: '15%', left: '-180px' }} />
      <div className="site-container">
        <div className="section-header-row">
          <div>
            <div className="eyebrow">{t.sec02Eyebrow}</div>
            <h2 className="section-title">
              {t.sec02TitlePre}
              <span className="coral">{t.sec02TitleHighlight}</span>
            </h2>
            <p className="section-subtitle">{t.sec02Sub}</p>
          </div>
        </div>

        <div className="profile-switcher" role="tablist" aria-label="Company Profiles">
          {(
            [
              { key: 'fintech', label: t.profFintech },
              { key: 'retail', label: t.profRetail },
              { key: 'infra', label: t.profInfra },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={profileKey === item.key}
              className={`profile-btn ${profileKey === item.key ? 'active' : ''}`}
              onClick={() => setProfileKey(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="workspace-shell">
          <div className="radar-header-bar">
            <div>
              <div
                className="font-mono-tech"
                style={{ fontSize: '0.7rem', color: 'var(--text-silver)', letterSpacing: '0.14em' }}
              >
                46 &amp; 2 // DIAGNOSTIC ENGINE
              </div>
              <div
                className="font-display"
                style={{ fontSize: '2rem', color: 'var(--text-white)', lineHeight: 1.05 }}
              >
                {data.company[lang]}
              </div>
            </div>
            <div style={{ display: 'flex', gap: '2rem', alignItems: 'center' }}>
              <div>
                <div className="font-mono-tech" style={{ fontSize: '0.65rem', color: 'var(--text-silver)' }}>
                  {t.radarConfLbl}
                </div>
                <div
                  className="font-mono-tech"
                  style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-white)' }}
                >
                  94.8%
                </div>
              </div>
              <div>
                <div className="font-mono-tech" style={{ fontSize: '0.65rem', color: 'var(--text-silver)' }}>
                  {t.radarHorizonLbl}
                </div>
                <div
                  className="font-mono-tech"
                  style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-white)' }}
                >
                  14 QUARTERS
                </div>
              </div>
            </div>
          </div>

          <div className="radar-grid-3col">
            <div className="radar-col">
              <div className="hud-panel">
                <div className="hud-title">
                  <span>{t.radarIndexTitle}</span>
                  <span style={{ color: 'var(--slate-6)' }}>{data.delta}</span>
                </div>
                <div
                  className="font-mono-tech"
                  style={{ fontSize: '2.9rem', fontWeight: 700, lineHeight: 1, color: 'var(--text-white)' }}
                >
                  {animatedOverall}
                  <span style={{ fontSize: '1rem', color: 'var(--text-silver)' }}>/100</span>
                </div>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-silver)', marginTop: '0.6rem' }}>
                  {data.note[lang]}
                </p>
              </div>

              <div className="hud-panel" style={{ flex: 1 }}>
                <div className="hud-title">
                  <span>{t.radarDriversTitle}</span>
                  <span>0 - 100</span>
                </div>
                <div>
                  {data.axes.slice(0, 5).map((ax, idx) => {
                    const fillCol = ax.isRedline
                      ? '#FF4B3E'
                      : BAR_SHADES[idx % BAR_SHADES.length];
                    return (
                      <div className="driver-bar-item" key={ax.label.en}>
                        <div className="driver-bar-top">
                          <span>{ax.label[lang]}</span>
                          <span
                            className="font-mono-tech"
                            style={{
                              color: ax.isRedline ? '#FF4B3E' : 'var(--text-white)',
                              fontWeight: 700,
                            }}
                          >
                            {ax.val}
                          </span>
                        </div>
                        <div className="driver-bar-track">
                          <div
                            className="driver-bar-fill"
                            style={{
                              width: inView ? `${ax.val}%` : '0%',
                              background: fillCol,
                              transitionDelay: `${idx * 65}ms`,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="radar-canvas-box">
              <svg
                id="strategicRadarSvg"
                viewBox="0 0 470 410"
                aria-label="Strategic & Financial Health Radar"
              >
                <defs>
                  <linearGradient id="radarSweepGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="var(--chart-poly-stroke)" stopOpacity="0.24" />
                    <stop offset="100%" stopColor="var(--chart-poly-stroke)" stopOpacity="0" />
                  </linearGradient>
                </defs>

                {[0.25, 0.5, 0.75, 1].map((scale, idx) => (
                  <g key={scale}>
                    <polygon
                      points={getRingPoints(scale)}
                      fill="none"
                      stroke="var(--chart-grid)"
                      strokeWidth={idx === 3 ? '1.3' : '1'}
                    />
                    {idx > 0 && (
                      <text
                        x={cx + 5}
                        y={cy - maxR * scale + 11}
                        fill="var(--text-muted)"
                        fontFamily="JetBrains Mono"
                        fontSize="9"
                      >
                        {scale * 100}
                      </text>
                    )}
                  </g>
                ))}

                {/* Subtle rotating diagnostic sweep arm */}
                {!reducedMotion && inView && (
                  <g
                    className="radar-sweep-arm"
                    style={{ transformOrigin: `${cx}px ${cy}px` }}
                    aria-hidden="true"
                  >
                    <path
                      d={`M ${cx} ${cy} L ${cx} ${cy - maxR} A ${maxR} ${maxR} 0 0 1 ${(cx + maxR * Math.sin(0.62)).toFixed(1)} ${(cy - maxR * Math.cos(0.62)).toFixed(1)} Z`}
                      fill="url(#radarSweepGrad)"
                    />
                    <line
                      x1={cx}
                      y1={cy}
                      x2={cx}
                      y2={cy - maxR}
                      stroke="var(--chart-poly-stroke)"
                      strokeWidth="1.2"
                      opacity="0.55"
                    />
                  </g>
                )}

                <polygon
                  points={getRingPoints(0.4)}
                  fill="none"
                  stroke="rgba(255, 75, 62, 0.65)"
                  strokeWidth="1.4"
                  strokeDasharray="4 4"
                />

                {vertices.map((v) => (
                  <g key={v.ax.label.en}>
                    <line
                      x1={cx}
                      y1={cy}
                      x2={v.xEnd.toFixed(1)}
                      y2={v.yEnd.toFixed(1)}
                      stroke={v.ax.isRedline ? 'rgba(255,75,62,0.65)' : 'var(--chart-grid)'}
                      strokeWidth="1.1"
                    />
                    <text
                      x={v.lx.toFixed(1)}
                      y={v.ly.toFixed(1)}
                      textAnchor={v.anchor}
                      fill={v.ax.isRedline ? '#FF4B3E' : 'var(--text-white)'}
                      fontFamily="JetBrains Mono"
                      fontSize="10"
                      fontWeight="600"
                    >
                      {v.ax.label[lang].toUpperCase()}
                    </text>
                    <text
                      x={v.lx.toFixed(1)}
                      y={(v.ly + 13).toFixed(1)}
                      textAnchor={v.anchor}
                      fill={v.ax.isRedline ? '#FF4B3E' : 'var(--slate-6)'}
                      fontFamily="JetBrains Mono"
                      fontSize="10"
                      fontWeight="700"
                    >
                      {v.ax.val}/100
                    </text>
                  </g>
                ))}

                <polygon
                  points={dataPolyPoints}
                  fill="var(--chart-poly-fill)"
                  stroke="var(--chart-poly-stroke)"
                  strokeWidth="2.5"
                  className="radar-data-poly"
                />

                {vertices.map((v) => (
                  <g key={`${v.ax.label.en}-dot`}>
                    {v.ax.isRedline && (
                      <circle
                        cx={v.vx.toFixed(1)}
                        cy={v.vy.toFixed(1)}
                        r="11"
                        fill="rgba(255, 75, 62, 0.26)"
                        className="radar-redline-pulse"
                        style={{
                          transformOrigin: `${v.vx.toFixed(1)}px ${v.vy.toFixed(1)}px`,
                        }}
                      />
                    )}
                    <circle
                      cx={v.vx.toFixed(1)}
                      cy={v.vy.toFixed(1)}
                      r="5.5"
                      fill={v.ax.isRedline ? '#FF4B3E' : 'var(--chart-node-fill)'}
                      stroke="var(--chart-node-stroke)"
                      strokeWidth="2"
                      style={{ cursor: 'pointer' }}
                      onMouseMove={(e) =>
                        onShowTooltip(e, `${v.ax.label[lang]}:`, `${v.ax.val}/100`)
                      }
                      onMouseLeave={onHideTooltip}
                    />
                  </g>
                ))}
              </svg>
            </div>

            <div className="radar-col">
              <div className="hud-panel redline-panel">
                <div className="hud-title" style={{ color: 'var(--coral)' }}>
                  <span>⚠ REDLINE ALERT</span>
                  <span>{t.radarRiskBadge}</span>
                </div>
                <div
                  className="font-display"
                  style={{
                    fontSize: '1.65rem',
                    color: 'var(--text-white)',
                    lineHeight: 1.05,
                    marginBottom: '0.3rem',
                  }}
                >
                  {data.redline.title[lang]}
                </div>
                <div
                  className="font-mono-tech"
                  style={{
                    fontSize: '1.95rem',
                    fontWeight: 700,
                    color: 'var(--coral)',
                    marginBottom: '0.45rem',
                  }}
                >
                  {animatedRedline}
                  <span style={{ fontSize: '0.9rem', color: 'var(--text-silver)' }}>/100</span>
                </div>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-silver)', lineHeight: 1.48 }}>
                  {data.redline.desc[lang]}
                </p>
              </div>

              <div className="hud-panel" style={{ flex: 1 }}>
                <div className="hud-title">
                  <span>{t.radarRecTitle}</span>
                  <span>AI ENGINE</span>
                </div>
                <div>
                  {data.recs.map((rec, i) => (
                    <div className="rec-row" key={rec.en}>
                      <div className="rec-badge">0{i + 1}</div>
                      <div>{rec[lang]}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="timeline-container">
            <div className="hud-title">
              <span>{t.timelineTitle}</span>
              <span style={{ color: 'var(--text-white)' }}>{t.timelineLegend}</span>
            </div>
            <svg
              id="predictiveTimelineSvg"
              viewBox="0 0 1000 150"
              preserveAspectRatio="none"
              aria-label="14-Quarter Predictive Trajectory"
            >
              {[25, 50, 75, 100].map((v) => {
                const y = getY(v);
                return (
                  <g key={v}>
                    <line x1={padL} y1={y} x2={tw - padR} y2={y} stroke="var(--chart-grid)" />
                    <text x="4" y={y + 3} fill="var(--text-muted)" fontFamily="JetBrains Mono" fontSize="9">
                      {v}
                    </text>
                  </g>
                );
              })}

              <path
                d={riskD}
                fill="none"
                stroke="rgba(255, 75, 62, 0.72)"
                strokeWidth="1.8"
                strokeDasharray="3 3"
              />

              <line
                x1={splitX}
                y1={padT}
                x2={splitX}
                y2={th - padB}
                stroke="#FF4B3E"
                strokeWidth="1.3"
                strokeDasharray="4 4"
              />
              <text
                x={splitX + 8}
                y={padT + 8}
                fill="#FF4B3E"
                fontFamily="JetBrains Mono"
                fontSize="9"
                fontWeight="700"
              >
                ML FORECAST →
              </text>

              <path
                key={`hist-${profileKey}`}
                d={histD}
                fill="none"
                stroke="var(--chart-poly-stroke)"
                strokeWidth="2.6"
                pathLength={100}
                className={inView ? 'timeline-draw-path' : ''}
              />
              <path
                d={projD}
                fill="none"
                stroke="var(--text-white)"
                strokeWidth="2.4"
                strokeDasharray="6 5"
                className="timeline-forecast-drift"
              />

              {combinedPts.map((v, i) => {
                const x = padL + i * stepX;
                const y = getY(v);
                const isFuture = i >= data.timelineHist.length;
                return (
                  <g key={`q-${i + 1}`}>
                    <circle
                      cx={x}
                      cy={y}
                      r="4.2"
                      fill={isFuture ? 'var(--text-white)' : 'var(--chart-poly-stroke)'}
                      stroke="var(--chart-node-stroke)"
                      strokeWidth="1.5"
                      style={{ cursor: 'pointer' }}
                      onMouseMove={(e) =>
                        onShowTooltip(
                          e,
                          `Q${i + 1}:`,
                          `${v}/100 ${isFuture ? '(Projected)' : '(Actual)'}`
                        )
                      }
                      onMouseLeave={onHideTooltip}
                    />
                    <text
                      x={x}
                      y={th - 6}
                      textAnchor="middle"
                      fill="var(--text-silver)"
                      fontFamily="JetBrains Mono"
                      fontSize="9"
                    >
                      Q{i + 1}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </div>
    </section>
  );
}
