import { useState, type MouseEvent } from 'react';
import {
  type Language,
  type RadarProfileKey,
  radarProfiles,
  translations,
} from '../data/advisoryData';
import { useCountUp, useInViewOnce } from '../hooks/useLandingMotion';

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

export function RadarSection({ lang, onShowTooltip, onHideTooltip }: RadarSectionProps) {
  const [profileKey, setProfileKey] = useState<RadarProfileKey>('fintech');
  const { ref: sectionRef, inView } = useInViewOnce<HTMLElement>(0.16);
  const t = translations[lang];
  const data = radarProfiles[profileKey];
  const animatedOverall = useCountUp(data.overall, { durationMs: 850, active: inView, decimals: 0 });
  const animatedRedline = useCountUp(data.redline.score, {
    durationMs: 850,
    active: inView,
    decimals: 0,
  });

  const cx = 235;
  const cy = 188;
  const maxR = 128;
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
    const lx = cx + Math.cos(ang) * (maxR + 26);
    const ly = cy + Math.sin(ang) * (maxR + 22);
    const anchor: 'start' | 'end' | 'middle' =
      Math.cos(ang) > 0.2 ? 'start' : Math.cos(ang) < -0.2 ? 'end' : 'middle';
    return { ax, xEnd, yEnd, vx, vy, lx, ly, anchor };
  });

  const dataPolyPoints = vertices
    .map((v) => `${v.vx.toFixed(1)},${v.vy.toFixed(1)}`)
    .join(' ');

  return (
    <section
      id="radar"
      ref={sectionRef}
      className={`section-block radar-section-compact landing-editorial-band landing-reveal ${inView ? 'is-visible' : ''}`}
    >
      <div className="ambient-halo" style={{ top: '12%', left: '-180px' }} />
      <div className="site-container">
        <div className="radar-top-row">
          <div>
            <div className="eyebrow">{t.sec02Eyebrow}</div>
            <h2 className="section-title radar-title-compact">
              {t.sec02TitlePre}
              <span className="coral">{t.sec02TitleHighlight}</span>
            </h2>
            <p className="section-subtitle radar-sub-compact">{t.sec02Sub}</p>
          </div>

          <div className="profile-switcher radar-switcher-compact" role="tablist" aria-label="Company Profiles">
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
        </div>

        <div className="workspace-shell radar-shell radar-shell-compact">
          <div className="radar-header-bar radar-header-compact">
            <div>
              <div
                className="font-mono-tech"
                style={{ fontSize: '0.66rem', color: 'var(--text-silver)', letterSpacing: '0.14em' }}
              >
                46 &amp; 2 // DIAGNOSTIC ENGINE
              </div>
              <div
                className="font-display"
                style={{ fontSize: '1.65rem', color: 'var(--text-white)', lineHeight: 1.02 }}
              >
                {data.company[lang]}
              </div>
            </div>
            <div style={{ display: 'flex', gap: '1.5rem', alignItems: 'center' }}>
              <div>
                <div className="font-mono-tech" style={{ fontSize: '0.62rem', color: 'var(--text-silver)' }}>
                  {t.radarConfLbl}
                </div>
                <div
                  className="font-mono-tech"
                  style={{ fontSize: '1.02rem', fontWeight: 700, color: 'var(--text-white)' }}
                >
                  94.8%
                </div>
              </div>
            </div>
          </div>

          <div className="radar-grid-3col radar-grid-compact">
            <div className="radar-col radar-col-compact">
              <div className="hud-panel radar-card-compact">
                <div className="hud-title">
                  <span>{t.radarIndexTitle}</span>
                  <span style={{ color: 'var(--slate-6)' }}>{data.delta}</span>
                </div>
                <div
                  className="font-mono-tech"
                  style={{ fontSize: '2.35rem', fontWeight: 700, lineHeight: 1, color: 'var(--text-white)' }}
                >
                  {animatedOverall}
                  <span style={{ fontSize: '0.9rem', color: 'var(--text-silver)' }}>/100</span>
                </div>
                <p style={{ fontSize: '0.76rem', color: 'var(--text-silver)', marginTop: '0.45rem', lineHeight: 1.42 }}>
                  {data.note[lang]}
                </p>
              </div>

              <div className="hud-panel radar-card-compact" style={{ flex: 1 }}>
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
                      <div className="driver-bar-item radar-driver-compact" key={ax.label.en}>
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

            <div className="radar-canvas-box radar-canvas-compact">
              <svg
                id="strategicRadarSvg"
                viewBox="0 0 470 376"
                aria-label="Strategic & Financial Health Radar"
              >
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
                      fontSize="9.8"
                      fontWeight="600"
                    >
                      {v.ax.label[lang].toUpperCase()}
                    </text>
                    <text
                      x={v.lx.toFixed(1)}
                      y={(v.ly + 12).toFixed(1)}
                      textAnchor={v.anchor}
                      fill={v.ax.isRedline ? '#FF4B3E' : 'var(--slate-6)'}
                      fontFamily="JetBrains Mono"
                      fontSize="9.8"
                      fontWeight="700"
                    >
                      {v.ax.val}/100
                    </text>
                  </g>
                ))}

                {/* Radar area & vertices bloom smoothly from center when scrolled into view */}
                <g
                  key={profileKey}
                  className={`radar-area-grow ${inView ? 'is-visible' : ''}`}
                  style={{ transformOrigin: `${cx}px ${cy}px` }}
                >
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
                        r="5.2"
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
                </g>
              </svg>
            </div>

            <div className="radar-col radar-col-compact">
              <div className="hud-panel redline-panel radar-card-compact">
                <div className="hud-title" style={{ color: 'var(--coral)' }}>
                  <span>⚠ REDLINE ALERT</span>
                  <span>{t.radarRiskBadge}</span>
                </div>
                <div
                  className="font-display"
                  style={{
                    fontSize: '1.45rem',
                    color: 'var(--text-white)',
                    lineHeight: 1.02,
                    marginBottom: '0.22rem',
                  }}
                >
                  {data.redline.title[lang]}
                </div>
                <div
                  className="font-mono-tech"
                  style={{
                    fontSize: '1.7rem',
                    fontWeight: 700,
                    color: 'var(--coral)',
                    marginBottom: '0.35rem',
                  }}
                >
                  {animatedRedline}
                  <span style={{ fontSize: '0.85rem', color: 'var(--text-silver)' }}>/100</span>
                </div>
                <p style={{ fontSize: '0.76rem', color: 'var(--text-silver)', lineHeight: 1.42 }}>
                  {data.redline.desc[lang]}
                </p>
              </div>

              <div className="hud-panel radar-card-compact" style={{ flex: 1 }}>
                <div className="hud-title">
                  <span>{t.radarRecTitle}</span>
                  <span>AI ENGINE</span>
                </div>
                <div>
                  {data.recs.map((rec, i) => (
                    <div className="rec-row radar-rec-compact" key={rec.en}>
                      <div className="rec-badge">0{i + 1}</div>
                      <div>{rec[lang]}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
