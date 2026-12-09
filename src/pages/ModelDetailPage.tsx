import { useEffect, useMemo, useState, type ChangeEvent, type MouseEvent } from 'react';
import {
  type ClientDatasetProfile,
  type Language,
  parseCsvToRecords,
  type SyntheticRecord,
  translations,
} from '../data/advisoryData';

export type AnalyticalModelRoute =
  | 'benefits'
  | 'segmentation'
  | 'ebitda';

interface ModelDetailPageProps {
  model: AnalyticalModelRoute;
  lang: Language;
  activeClient: ClientDatasetProfile;
  records: SyntheticRecord[];
  onCalibrateFromRecords: (rows: SyntheticRecord[]) => void;
  onShowTooltip: (e: MouseEvent<SVGElement>, label: string, value: string) => void;
  onHideTooltip: () => void;
}

export function ModelDetailPage({
  model,
  lang,
  activeClient,
  records,
  onCalibrateFromRecords,
  onShowTooltip,
  onHideTooltip,
}: ModelDetailPageProps) {
  const t = translations[lang];
  const [fileMsg, setFileMsg] = useState<string>('');

  // Model: Benefits Optimizer
  const [activeBenefitIds, setActiveBenefitIds] = useState<string[]>(() =>
    activeClient.benefits.filter((b) => b.defaultActive).map((b) => b.id)
  );
  const [benefitAdoptionRate, setBenefitAdoptionRate] = useState<number>(68);

  // Model: EBITDA Bridge
  const [pricingVal, setPricingVal] = useState<number>(3.2);
  const [retentionVal, setRetentionVal] = useState<number>(4.5);
  const [opexVal, setOpexVal] = useState<number>(3.5);

  useEffect(() => {
    setActiveBenefitIds(
      activeClient.benefits.filter((b) => b.defaultActive).map((b) => b.id)
    );
    setFileMsg('');
  }, [activeClient]);

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      if (file.name.endsWith('.json')) {
        try {
          const parsed = JSON.parse(text);
          if (Array.isArray(parsed) && parsed.length > 0) {
            onCalibrateFromRecords(parsed);
            setFileMsg(
              lang === 'es'
                ? `✓ ${parsed.length} registros JSON cargados y modelo calibrado`
                : `✓ ${parsed.length} JSON records loaded & calibrated`
            );
          }
        } catch {
          setFileMsg(lang === 'es' ? 'Error al leer JSON' : 'JSON parse error');
        }
      } else {
        const rows = parseCsvToRecords(text);
        if (rows.length > 0) {
          onCalibrateFromRecords(rows);
          setFileMsg(
            lang === 'es'
              ? `✓ ${rows.length} filas CSV cargadas y modelo calibrado`
              : `✓ ${rows.length} CSV rows loaded & calibrated`
          );
        } else {
          setFileMsg(
            lang === 'es' ? 'Formato CSV no reconocido' : 'Unrecognized CSV format'
          );
        }
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const baseRevenueM = +(
    (activeClient.activeUsers * activeClient.annualArpuUsd) /
    1_000_000
  ).toFixed(2);
  const baseEbitdaM = +((baseRevenueM * activeClient.baseMarginPct) / 100).toFixed(2);

  // Benefits calculations
  const benefitSummary = useMemo(() => {
    const selected = activeClient.benefits.filter((b) => activeBenefitIds.includes(b.id));
    const scale = benefitAdoptionRate / 100;
    const retLift = +(selected.reduce((s, b) => s + b.retentionLiftPts, 0) * scale).toFixed(1);
    const enrollLift = +(selected.reduce((s, b) => s + b.enrollmentLiftPts, 0) * scale).toFixed(1);
    const churnDrop = +(selected.reduce((s, b) => s + b.churnReductionPts, 0) * scale).toFixed(1);
    const belongingLift = Math.round(selected.reduce((s, b) => s + b.belongingLiftPts, 0) * scale);
    const monthlyCostPerUser = selected.reduce((s, b) => s + b.costPerUserMonthly, 0) * scale;
    const annualCostM = +(
      (monthlyCostPerUser * 12 * activeClient.activeUsers) /
      1_000_000
    ).toFixed(2);

    const newRetention = Math.min(97.5, +(activeClient.baseRetentionPct + retLift).toFixed(1));
    const retainedUsersGain = Math.round(activeClient.activeUsers * (retLift / 100));
    const newUsersGain = Math.round(activeClient.activeUsers * (enrollLift / 100));
    const incrementalGrossRevM = +(
      ((retainedUsersGain + newUsersGain) * activeClient.annualArpuUsd) /
      1_000_000
    ).toFixed(2);
    const incrementalMarginM = +(
      (incrementalGrossRevM * (activeClient.baseMarginPct + 12)) /
      100
    ).toFixed(2);
    const netBenefitM = +(incrementalMarginM - annualCostM).toFixed(2);
    const roi = annualCostM > 0 ? +(incrementalMarginM / annualCostM).toFixed(2) : 0;

    return {
      selectedCount: selected.length,
      retLift,
      enrollLift,
      churnDrop,
      belongingLift,
      annualCostM,
      newRetention,
      retainedUsersGain,
      newUsersGain,
      incrementalMarginM,
      netBenefitM,
      roi,
    };
  }, [activeClient, activeBenefitIds, benefitAdoptionRate]);

  // EBITDA Waterfall
  const pricingImpactM = +(baseRevenueM * (pricingVal / 100) * 0.92).toFixed(2);
  const retentionImpactM = +(baseEbitdaM * (retentionVal / 100) * 2.0).toFixed(2);
  const opexBaseM = Math.max(1, baseRevenueM - baseEbitdaM);
  const opexImpactM = +(opexBaseM * (opexVal / 100) * 0.92).toFixed(2);
  const targetEbitdaM = +(
    baseEbitdaM +
    pricingImpactM +
    retentionImpactM +
    opexImpactM
  ).toFixed(2);
  const deltaEvM = +((targetEbitdaM - baseEbitdaM) * activeClient.exitMultiple).toFixed(2);

  const wfBars = [
    {
      label: lang === 'es' ? 'EBITDA Base' : 'Base EBITDA',
      start: 0,
      end: baseEbitdaM,
      val: baseEbitdaM,
      fill: 'var(--chart-bar-1)',
      isTotal: true,
    },
    {
      label: 'Pricing',
      start: baseEbitdaM,
      end: baseEbitdaM + pricingImpactM,
      val: pricingImpactM,
      fill: 'var(--chart-bar-2)',
      isTotal: false,
    },
    {
      label: lang === 'es' ? 'Retención' : 'Retention',
      start: baseEbitdaM + pricingImpactM,
      end: baseEbitdaM + pricingImpactM + retentionImpactM,
      val: retentionImpactM,
      fill: 'var(--chart-bar-3)',
      isTotal: false,
    },
    {
      label: 'OpEx AI',
      start: baseEbitdaM + pricingImpactM + retentionImpactM,
      end: targetEbitdaM,
      val: opexImpactM,
      fill: 'var(--chart-bar-4)',
      isTotal: false,
    },
    {
      label: lang === 'es' ? 'EBITDA Año 3' : 'Year 3 EBITDA',
      start: 0,
      end: targetEbitdaM,
      val: targetEbitdaM,
      fill: '#FF4B3E',
      isTotal: true,
    },
  ];

  const toggleBenefit = (id: string) => {
    setActiveBenefitIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const modelHeaders: Record<AnalyticalModelRoute, { code: string; title: string }> = {
    benefits: {
      code: 'MODELO 02 // BENEFIT ARCHITECTURE & BELONGING OPTIMIZER',
      title:
        lang === 'es'
          ? 'Optimizador de Beneficios, Matrícula y Pertenencia'
          : 'Benefit Program Optimizer, Enrollment & Belonging',
    },
    segmentation: {
      code: 'MODELO 03 // LATENT CLUSTERING & SURVEY SEGMENTATION',
      title:
        lang === 'es'
          ? 'Segmentación Latente & Guía de Focus Groups'
          : 'Latent Segmentation & Focus Group Guide',
    },
    ebitda: {
      code: 'MODELO 07 // EBITDA BRIDGE & VALUATION WATERFALL',
      title:
        lang === 'es'
          ? 'Simulador de Bridge de EBITDA y Valoración (EV)'
          : 'EBITDA Expansion Bridge & Valuation (EV) Simulator',
    },
  };

  return (
    <div className="site-container">
      {/* Unified Institutional Header Bar */}
      <div
        className="hud-panel"
        style={{
          marginBottom: '1.35rem',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <span
            style={{
              width: '10px',
              height: '10px',
              borderRadius: '50%',
              background: 'var(--coral)',
              flexShrink: 0,
            }}
          />
          <div>
            <div className="font-mono-tech" style={{ fontSize: '0.68rem', color: 'var(--coral)' }}>
              {modelHeaders[model].code}
            </div>
            <div
              className="font-mono-tech"
              style={{
                fontSize: '0.78rem',
                fontWeight: 700,
                letterSpacing: '0.08em',
                color: 'var(--text-white)',
                textTransform: 'uppercase',
              }}
            >
              {activeClient.clientName} · {modelHeaders[model].title}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.55rem' }}>
          <span
            className="font-mono-tech"
            style={{
              fontSize: '0.68rem',
              padding: '0.35rem 0.65rem',
              borderRadius: '6px',
              background: 'var(--bg-inset)',
              border: '1px solid var(--border-strong)',
              color: 'var(--slate-6)',
            }}
          >
            {activeClient.activeUsers.toLocaleString()} {activeClient.monteCarlo.unitLabel.toUpperCase()} · N={records.length}
          </span>
          <label
            className="btn-outline"
            style={{ cursor: 'pointer', padding: '0.45rem 0.85rem', fontSize: '0.68rem' }}
          >
            {lang === 'es' ? 'Cargar CSV / JSON' : 'Load CSV / JSON'}
            <input type="file" accept=".csv,.json" onChange={handleFileUpload} style={{ display: 'none' }} />
          </label>
        </div>
      </div>

      {fileMsg && (
        <div
          className="font-mono-tech"
          style={{
            fontSize: '0.74rem',
            color: 'var(--coral)',
            marginBottom: '1rem',
            padding: '0.6rem 0.9rem',
            borderRadius: '8px',
            border: '1px solid rgba(255,75,62,0.45)',
            background: 'var(--coral-soft)',
          }}
        >
          {fileMsg}
        </div>
      )}

      {/* ====================================================================
          BENEFITS OPTIMIZER PAGE
         ==================================================================== */}
      {model === 'benefits' && (
        <div className="model-asymmetric-grid">
          <aside className="hud-panel">
            <div className="hud-title">
              <span>{lang === 'es' ? 'PALANCAS DE BENEFICIOS' : 'BENEFIT LEVERS'}</span>
              <span>LIVE CALIBRATION</span>
            </div>
            <div className="slider-block">
              <div className="slider-header">
                <span className="slider-title">
                  {lang === 'es' ? 'Tasa de Adopción Esperada' : 'Expected Adoption Rate'}
                </span>
                <span className="slider-badge">{benefitAdoptionRate}%</span>
              </div>
              <input
                type="range"
                min={25}
                max={95}
                step={5}
                value={benefitAdoptionRate}
                onChange={(e) => setBenefitAdoptionRate(Number(e.target.value))}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {activeClient.benefits.map((b) => {
                const isSel = activeBenefitIds.includes(b.id);
                return (
                  <button
                    key={b.id}
                    type="button"
                    className={`benefit-card ${isSel ? 'selected' : ''}`}
                    onClick={() => toggleBenefit(b.id)}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.5rem',
                        marginBottom: '0.25rem',
                      }}
                    >
                      <span
                        className="font-mono-tech"
                        style={{
                          fontSize: '0.64rem',
                          color: isSel ? 'var(--coral)' : 'var(--text-muted)',
                        }}
                      >
                        {isSel ? '● ACTIVO' : '○ INACTIVO'} · {b.category[lang].toUpperCase()}
                      </span>
                      <span className="font-mono-tech" style={{ fontSize: '0.7rem', color: 'var(--text-silver)' }}>
                        ${b.costPerUserMonthly}/mes
                      </span>
                    </div>
                    <div style={{ fontWeight: 600, fontSize: '0.84rem', color: 'var(--text-white)' }}>
                      {b.name[lang]}
                    </div>
                    <div
                      className="font-mono-tech"
                      style={{ fontSize: '0.68rem', color: 'var(--text-silver)', marginTop: '0.3rem' }}
                    >
                      Ret +{b.retentionLiftPts}p · Mat +{b.enrollmentLiftPts}% · Pert +{b.belongingLiftPts}p
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
            <div className="model-kpis-row">
              <div className="kpi-tile coral-tile">
                <div className="kpi-tile-lbl">
                  {lang === 'es' ? 'RETENCIÓN PROYECTADA' : 'PROJECTED RETENTION'}
                </div>
                <div className="kpi-tile-val">{benefitSummary.newRetention}%</div>
                <div className="kpi-tile-sub">
                  +{benefitSummary.retLift} pts {lang === 'es' ? 'vs base' : 'vs baseline'} ({activeClient.baseRetentionPct}%)
                </div>
              </div>
              <div className="kpi-tile ice-tile">
                <div className="kpi-tile-lbl">
                  {lang === 'es' ? 'LIFT MATRÍCULA / CONVERSIÓN' : 'ENROLLMENT / SALES LIFT'}
                </div>
                <div className="kpi-tile-val">+{benefitSummary.enrollLift}%</div>
                <div className="kpi-tile-sub">
                  +{benefitSummary.newUsersGain.toLocaleString()} {lang === 'es' ? 'nuevos/año' : 'new/yr'}
                </div>
              </div>
              <div className="kpi-tile">
                <div className="kpi-tile-lbl">
                  {lang === 'es' ? 'LIFT ÍNDICE PERTENENCIA' : 'BELONGING INDEX LIFT'}
                </div>
                <div className="kpi-tile-val">+{benefitSummary.belongingLift} pts</div>
                <div className="kpi-tile-sub">
                  {lang === 'es' ? 'Reducción churn:' : 'Churn drop:'} -{benefitSummary.churnDrop} pts
                </div>
              </div>
              <div className="kpi-tile coral-tile">
                <div className="kpi-tile-lbl">
                  {lang === 'es' ? 'ROI NETO DEL PROGRAMA' : 'NET PROGRAM ROI'}
                </div>
                <div className="kpi-tile-val">{benefitSummary.roi}x</div>
                <div className="kpi-tile-sub">
                  {lang === 'es' ? 'Margen Neto:' : 'Net:'} +${benefitSummary.netBenefitM}M ({lang === 'es' ? 'Costo' : 'Cost'} ${benefitSummary.annualCostM}M)
                </div>
              </div>
            </div>

            <div className="hud-panel">
              <div className="hud-title">
                <span>
                  {lang === 'es'
                    ? 'IMPACTO MULTIDIMENSIONAL DEL PROGRAMA DE BENEFICIOS'
                    : 'MULTIDIMENSIONAL BENEFIT PROGRAM IMPACT'}
                </span>
                <span>BASE VS PROYECTADO</span>
              </div>
              <svg viewBox="0 0 640 240" style={{ width: '100%', height: '240px' }}>
                {[
                  {
                    lbl: lang === 'es' ? 'Retención (%)' : 'Retention (%)',
                    base: activeClient.baseRetentionPct,
                    proj: benefitSummary.newRetention,
                  },
                  {
                    lbl: lang === 'es' ? 'Pertenencia (Idx)' : 'Belonging (Idx)',
                    base: 54,
                    proj: Math.min(98, 54 + benefitSummary.belongingLift),
                  },
                  {
                    lbl: lang === 'es' ? 'Conversión / Matrícula' : 'Enrollment Idx',
                    base: 62,
                    proj: Math.min(98, 62 + benefitSummary.enrollLift * 1.4),
                  },
                  {
                    lbl: lang === 'es' ? 'Supervivencia Churn' : 'Churn Survival',
                    base: activeClient.baseRetentionPct - 4,
                    proj: Math.min(98, activeClient.baseRetentionPct - 4 + benefitSummary.churnDrop),
                  },
                ].map((row, i) => {
                  const y = 26 + i * 52;
                  const maxBarW = 370;
                  const baseW = (row.base / 100) * maxBarW;
                  const projW = (row.proj / 100) * maxBarW;
                  return (
                    <g key={row.lbl}>
                      <text
                        x="0"
                        y={y + 13}
                        fill="var(--text-white)"
                        fontFamily="JetBrains Mono"
                        fontSize="11"
                      >
                        {row.lbl}
                      </text>
                      <rect x="175" y={y} width={maxBarW} height="18" rx="4" fill="var(--bg-track)" />
                      <rect
                        x="175"
                        y={y}
                        width={projW}
                        height="18"
                        rx="4"
                        fill="#FF4B3E"
                        style={{ cursor: 'pointer' }}
                        onMouseMove={(e) =>
                          onShowTooltip(e, `${row.lbl} (Proy):`, `${row.proj.toFixed(1)}`)
                        }
                        onMouseLeave={onHideTooltip}
                      />
                      <rect
                        x="175"
                        y={y}
                        width={baseW}
                        height="18"
                        rx="4"
                        fill="var(--chart-bar-2)"
                        style={{ cursor: 'pointer' }}
                        onMouseMove={(e) =>
                          onShowTooltip(e, `${row.lbl} (Base):`, `${row.base.toFixed(1)}`)
                        }
                        onMouseLeave={onHideTooltip}
                      />
                      <text
                        x="556"
                        y={y + 13}
                        fill="var(--text-white)"
                        fontFamily="JetBrains Mono"
                        fontSize="11"
                        fontWeight="700"
                      >
                        {row.base.toFixed(0)} → {row.proj.toFixed(1)}
                      </text>
                    </g>
                  );
                })}
              </svg>
              <div
                className="font-mono-tech"
                style={{ display: 'flex', gap: '1.5rem', fontSize: '0.72rem', color: 'var(--text-silver)' }}
              >
                <span>■ {lang === 'es' ? 'Línea Base Actual' : 'Current Baseline'}</span>
                <span style={{ color: 'var(--coral)' }}>
                  ■ {lang === 'es' ? 'Con Programa de Beneficios' : 'With Benefit Program'}
                </span>
              </div>
            </div>

            <div className="hud-panel redline-panel">
              <div className="hud-title">
                <span>
                  {lang === 'es'
                    ? 'DIAGNÓSTICO ECONÓMICO DEL PORTAFOLIO DE BENEFICIOS'
                    : 'ECONOMIC PORTFOLIO DIAGNOSTIC'}
                </span>
                <span style={{ color: 'var(--coral)' }}>ROI {benefitSummary.roi}x</span>
              </div>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-silver)', lineHeight: 1.65 }}>
                {lang === 'es'
                  ? `Con ${benefitSummary.selectedCount} beneficios activos y ${benefitAdoptionRate}% de adopción, se retienen ${benefitSummary.retainedUsersGain.toLocaleString()} ${activeClient.monteCarlo.unitLabel} adicionales y se captan ${benefitSummary.newUsersGain.toLocaleString()} nuevos al año. El margen incremental de $${benefitSummary.incrementalMarginM}M supera el costo del programa ($${benefitSummary.annualCostM}M), generando un beneficio neto de +$${benefitSummary.netBenefitM}M.`
                  : `With ${benefitSummary.selectedCount} active benefits at ${benefitAdoptionRate}% adoption, ${benefitSummary.retainedUsersGain.toLocaleString()} additional members are retained and ${benefitSummary.newUsersGain.toLocaleString()} incremental enrollments are captured annually, yielding +$${benefitSummary.netBenefitM}M net margin.`}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          LATENT SEGMENTATION PAGE
         ==================================================================== */}
      {model === 'segmentation' && (
        <div className="model-asymmetric-grid">
          <aside className="hud-panel">
            <div className="hud-title">
              <span>
                {lang === 'es'
                  ? 'MAPA 2D ENGAGEMENT VS CHURN'
                  : '2D ENGAGEMENT VS CHURN MAP'}
              </span>
              <span>{activeClient.segments.length} CLUSTERS</span>
            </div>
            <svg viewBox="0 0 320 280" style={{ width: '100%', height: '270px' }}>
              <line x1="40" y1="20" x2="40" y2="240" stroke="var(--chart-grid)" />
              <line x1="40" y1="240" x2="300" y2="240" stroke="var(--chart-grid)" />
              <line x1="170" y1="20" x2="170" y2="240" stroke="var(--chart-grid)" strokeDasharray="4 4" />
              <line x1="40" y1="130" x2="300" y2="130" stroke="var(--chart-grid)" strokeDasharray="4 4" />
              <text x="170" y="264" textAnchor="middle" fill="var(--text-silver)" fontFamily="JetBrains Mono" fontSize="9">
                ENGAGEMENT (0-100) →
              </text>
              <text
                x="14"
                y="130"
                textAnchor="middle"
                fill="var(--text-silver)"
                fontFamily="JetBrains Mono"
                fontSize="9"
                transform="rotate(-90 14 130)"
              >
                CHURN RISK (%) →
              </text>
              {activeClient.segments.map((seg) => {
                const cx = 40 + (seg.engagementScore / 100) * 250;
                const cy = 240 - Math.min(50, seg.baseChurnPct) * 4.2;
                const r = Math.max(12, Math.min(24, seg.sharePct * 0.48));
                const isDanger = seg.baseChurnPct >= 28;
                return (
                  <g key={seg.id}>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={r}
                      fill={isDanger ? 'rgba(255, 75, 62, 0.34)' : 'var(--chart-poly-fill)'}
                      stroke={isDanger ? '#FF4B3E' : 'var(--chart-poly-stroke)'}
                      strokeWidth="2"
                      style={{ cursor: 'pointer' }}
                      onMouseMove={(e) =>
                        onShowTooltip(
                          e,
                          seg.name[lang],
                          `${seg.sharePct}% · Churn ${seg.baseChurnPct}% · Belonging ${seg.belongingScore}`
                        )
                      }
                      onMouseLeave={onHideTooltip}
                    />
                    <text
                      x={cx}
                      y={cy + 3}
                      textAnchor="middle"
                      fill="var(--text-white)"
                      fontFamily="JetBrains Mono"
                      fontSize="9"
                      fontWeight="700"
                    >
                      {seg.sharePct}%
                    </text>
                  </g>
                );
              })}
            </svg>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-silver)', marginTop: '0.65rem', lineHeight: 1.5 }}>
              {lang === 'es'
                ? 'Criterio metodológico: 1) Variables de restricción (precio/cuotas), 2) Uso/asistencia (engagement), 3) Propósito/retorno esperado y 4) Pertenencia.'
                : 'Clustering axes: 1) Price/payment constraint, 2) Usage/attendance, 3) Expected career/value ROI, and 4) Community belonging.'}
            </p>
          </aside>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
            <div className="model-kpis-row">
              <div className="kpi-tile">
                <div className="kpi-tile-lbl">{lang === 'es' ? 'CLUSTERS ACTIVOS' : 'ACTIVE CLUSTERS'}</div>
                <div className="kpi-tile-val">{activeClient.segments.length}</div>
                <div className="kpi-tile-sub">{lang === 'es' ? 'Cobertura 100% base' : '100% base coverage'}</div>
              </div>
              <div className="kpi-tile coral-tile">
                <div className="kpi-tile-lbl">{lang === 'es' ? 'MAYOR RIESGO CHURN' : 'HIGHEST RISK'}</div>
                <div className="kpi-tile-val">
                  {Math.max(...activeClient.segments.map((s) => s.baseChurnPct))}%
                </div>
                <div className="kpi-tile-sub">{lang === 'es' ? 'Foco contención' : 'Retention priority'}</div>
              </div>
              <div className="kpi-tile ice-tile">
                <div className="kpi-tile-lbl">{lang === 'es' ? 'MAYOR PERTENENCIA' : 'PEAK BELONGING'}</div>
                <div className="kpi-tile-val">
                  {Math.max(...activeClient.segments.map((s) => s.belongingScore))}/100
                </div>
                <div className="kpi-tile-sub">{lang === 'es' ? 'Ancla comunidad' : 'Community anchor'}</div>
              </div>
              <div className="kpi-tile">
                <div className="kpi-tile-lbl">{lang === 'es' ? 'MUESTRA VALIDADA' : 'LOADED SAMPLE'}</div>
                <div className="kpi-tile-val">{records.length}</div>
                <div className="kpi-tile-sub">{lang === 'es' ? 'Registros CSV/JSON' : 'CSV/JSON rows'}</div>
              </div>
            </div>

            <div className="hud-panel">
              <div className="hud-title">
                <span>
                  {lang === 'es'
                    ? 'PERFILAMIENTO DE SEGMENTOS & GUÍA FOCUS GROUP / ENCUESTA'
                    : 'SEGMENT PROFILES & FOCUS GROUP PROBES'}
                </span>
                <span>K-MEANS LATENT</span>
              </div>
              <div className="tech-table-wrap">
                <table className="tech-table">
                  <thead>
                    <tr>
                      <th>{lang === 'es' ? 'Segmento' : 'Segment'}</th>
                      <th style={{ textAlign: 'right' }}>Share</th>
                      <th style={{ textAlign: 'right' }}>ARPU</th>
                      <th style={{ textAlign: 'right' }}>Churn</th>
                      <th style={{ textAlign: 'right' }}>{lang === 'es' ? 'Pert.' : 'Belong.'}</th>
                      <th>{lang === 'es' ? 'Driver Principal & Pregunta Focus Group' : 'Primary Driver & Survey Probe'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeClient.segments.map((seg) => (
                      <tr key={seg.id}>
                        <td style={{ fontWeight: 700 }}>{seg.name[lang]}</td>
                        <td className="num-cell">{seg.sharePct}%</td>
                        <td className="num-cell">${seg.arpuAnnual}</td>
                        <td
                          className="num-cell"
                          style={{
                            color: seg.baseChurnPct >= 28 ? 'var(--coral)' : 'var(--text-white)',
                            fontWeight: 700,
                          }}
                        >
                          {seg.baseChurnPct}%
                        </td>
                        <td className="num-cell">{seg.belongingScore}/100</td>
                        <td>
                          <div style={{ fontSize: '0.82rem', color: 'var(--text-white)' }}>
                            {seg.primaryDriver[lang]}
                          </div>
                          <div
                            className="font-mono-tech"
                            style={{ fontSize: '0.7rem', color: 'var(--coral)', marginTop: '0.2rem' }}
                          >
                            {seg.surveyProbe[lang]}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          EBITDA BRIDGE & VALUATION PAGE
         ==================================================================== */}
      {model === 'ebitda' && (
        <div className="model-asymmetric-grid">
          <aside className="hud-panel">
            <div className="hud-title">
              <span>{lang === 'es' ? 'PALANCAS DE EXPANSIÓN EV' : 'EV EXPANSION LEVERS'}</span>
              <span>{activeClient.exitMultiple}x MULTIPLE</span>
            </div>

            <div className="slider-block">
              <div className="slider-header">
                <label htmlFor="pricingSlider" className="slider-title">
                  {t.sld1Label}
                </label>
                <span className="slider-badge">+{pricingVal.toFixed(1)}%</span>
              </div>
              <p className="slider-hint">{t.sld1Hint}</p>
              <input
                type="range"
                id="pricingSlider"
                min="0"
                max="8"
                step="0.2"
                value={pricingVal}
                onChange={(e) => setPricingVal(parseFloat(e.target.value))}
              />
            </div>

            <div className="slider-block">
              <div className="slider-header">
                <label htmlFor="retentionSlider" className="slider-title">
                  {t.sld2Label}
                </label>
                <span className="slider-badge">+{retentionVal.toFixed(1)}%</span>
              </div>
              <p className="slider-hint">{t.sld2Hint}</p>
              <input
                type="range"
                id="retentionSlider"
                min="0"
                max="10"
                step="0.5"
                value={retentionVal}
                onChange={(e) => setRetentionVal(parseFloat(e.target.value))}
              />
            </div>

            <div className="slider-block">
              <div className="slider-header">
                <label htmlFor="opexSlider" className="slider-title">
                  {t.sld3Label}
                </label>
                <span className="slider-badge">-{opexVal.toFixed(1)}%</span>
              </div>
              <p className="slider-hint">{t.sld3Hint}</p>
              <input
                type="range"
                id="opexSlider"
                min="0"
                max="9"
                step="0.5"
                value={opexVal}
                onChange={(e) => setOpexVal(parseFloat(e.target.value))}
              />
            </div>

            <button
              type="button"
              className="btn-outline"
              style={{ width: '100%' }}
              onClick={() => {
                setPricingVal(3.2);
                setRetentionVal(4.5);
                setOpexVal(3.5);
              }}
            >
              {t.wfCta}
            </button>
          </aside>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
            <div className="model-kpis-row">
              <div className="kpi-tile">
                <div className="kpi-tile-lbl">{lang === 'es' ? 'EBITDA BASE' : 'BASE EBITDA'}</div>
                <div className="kpi-tile-val">${baseEbitdaM.toFixed(1)}M</div>
                <div className="kpi-tile-sub">Rev: ${baseRevenueM}M</div>
              </div>
              <div className="kpi-tile ice-tile">
                <div className="kpi-tile-lbl">{t.simEbitdaLbl}</div>
                <div className="kpi-tile-val">${targetEbitdaM.toFixed(1)}M</div>
                <div className="kpi-tile-sub">{lang === 'es' ? 'Margen expandido' : 'Expanded margin'}</div>
              </div>
              <div className="kpi-tile coral-tile">
                <div className="kpi-tile-lbl">{t.simEvLbl}</div>
                <div className="kpi-tile-val">+${deltaEvM.toFixed(1)}M</div>
                <div className="kpi-tile-sub">{activeClient.exitMultiple}x EV/EBITDA</div>
              </div>
              <div className="kpi-tile">
                <div className="kpi-tile-lbl">{lang === 'es' ? 'LIFT RETENCIÓN' : 'RETENTION LIFT'}</div>
                <div className="kpi-tile-val">+${retentionImpactM.toFixed(1)}M</div>
                <div className="kpi-tile-sub">{lang === 'es' ? 'Aporte EBITDA' : 'EBITDA driver'}</div>
              </div>
            </div>

            <div className="hud-panel">
              <div className="hud-title">
                <span>{t.wfTitle}</span>
                <span>{activeClient.exitMultiple}x EV/EBITDA</span>
              </div>

              {(() => {
                const w = 640;
                const h = 300;
                const padL = 52;
                const padR = 24;
                const padT = 30;
                const padB = 44;
                const maxVal = Math.max(10, targetEbitdaM * 1.18);
                const getY = (v: number) =>
                  padT + ((maxVal - v) / maxVal) * (h - padT - padB);
                const zeroY = getY(0);
                const slotW = (w - padL - padR) / wfBars.length;
                const barW = Math.min(72, slotW * 0.58);

                return (
                  <svg viewBox="0 0 640 300" style={{ width: '100%', height: '300px' }}>
                    {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                      const g = +(maxVal * frac).toFixed(1);
                      const y = getY(g);
                      return (
                        <g key={frac}>
                          <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="var(--chart-grid)" />
                          <text x="6" y={y + 4} fill="var(--text-silver)" fontFamily="JetBrains Mono" fontSize="10">
                            ${g}M
                          </text>
                        </g>
                      );
                    })}

                    {wfBars.map((b, idx) => {
                      const x = padL + idx * slotW + (slotW - barW) / 2;
                      const yTop = getY(b.end);
                      const yBot = getY(b.start);
                      const barH = Math.max(4, yBot - yTop);
                      const nextX = padL + (idx + 1) * slotW + (slotW - barW) / 2;
                      const labelText = b.isTotal ? `$${b.val.toFixed(1)}M` : `+$${b.val.toFixed(1)}M`;

                      return (
                        <g key={b.label}>
                          {idx < wfBars.length - 1 && (
                            <line
                              x1={x + barW}
                              y1={yTop}
                              x2={nextX}
                              y2={yTop}
                              stroke="var(--text-muted)"
                              strokeDasharray="3 3"
                            />
                          )}
                          <rect
                            x={x}
                            y={yTop}
                            width={barW}
                            height={barH}
                            rx="6"
                            fill={b.fill}
                            style={{ cursor: 'pointer' }}
                            onMouseMove={(e) => onShowTooltip(e, `${b.label}:`, labelText)}
                            onMouseLeave={onHideTooltip}
                          />
                          <text
                            x={x + barW / 2}
                            y={yTop - 8}
                            textAnchor="middle"
                            fill="var(--text-white)"
                            fontFamily="JetBrains Mono"
                            fontSize="11"
                            fontWeight="700"
                          >
                            {labelText}
                          </text>
                          <text
                            x={x + barW / 2}
                            y={zeroY + 20}
                            textAnchor="middle"
                            fill="var(--text-silver)"
                            fontFamily="JetBrains Mono"
                            fontSize="10"
                          >
                            {b.label}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                );
              })()}
              <p className="font-mono-tech" style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>
                {t.wfFootnote}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
