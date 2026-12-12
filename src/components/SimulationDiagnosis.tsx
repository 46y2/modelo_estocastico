import type { Language } from '../data/advisoryData';

export type DiagnosticTone = 'emerald' | 'coral' | 'neutral';

export interface DiagnosticAssumption {
  label: string;
  value: string;
}

export interface DiagnosticResultItem {
  label: string;
  value: string;
  tone?: DiagnosticTone;
}

export interface DiagnosticRiskItem {
  title: string;
  detail: string;
  severity: 'ALTO' | 'MEDIO' | 'BAJO' | 'HIGH' | 'MEDIUM' | 'LOW';
}

export interface DiagnosticProposalItem {
  action: string;
  impact: string;
  tag?: string;
}

interface SimulationDiagnosisProps {
  lang: Language;
  modelName: string;
  verdictLabel: string;
  verdictTone?: DiagnosticTone;
  executiveSummary: string;
  assumptions: DiagnosticAssumption[];
  resultsSummary: DiagnosticResultItem[];
  risks: DiagnosticRiskItem[];
  proposals: DiagnosticProposalItem[];
  onOpenGeneralReport?: () => void;
}

export function SimulationDiagnosis({
  lang,
  modelName,
  verdictLabel,
  verdictTone = 'neutral',
  executiveSummary,
  assumptions,
  resultsSummary,
  risks,
  proposals,
  onOpenGeneralReport,
}: SimulationDiagnosisProps) {
  const toneColor = (tone?: DiagnosticTone) => {
    if (tone === 'coral') return 'var(--coral)';
    if (tone === 'emerald') return '#10B981';
    return 'var(--text-white)';
  };

  const severityColor = (sev: DiagnosticRiskItem['severity']) => {
    if (sev === 'ALTO' || sev === 'HIGH') return 'var(--coral)';
    if (sev === 'MEDIO' || sev === 'MEDIUM') return '#F5B942';
    return 'var(--slate-6)';
  };

  return (
    <section
      className="hud-panel exec-diag-panel"
      aria-label={
        lang === 'es'
          ? `Diagnóstico ejecutivo · ${modelName}`
          : `Executive diagnosis · ${modelName}`
      }
    >
      <div
        className="hud-title"
        style={{
          borderBottom: '1px solid var(--border-hairline)',
          paddingBottom: '0.7rem',
          flexWrap: 'wrap',
        }}
      >
        <span style={{ color: 'var(--text-white)' }}>
          {lang === 'es'
            ? `Diagnóstico Ejecutivo de la Simulación · ${modelName}`
            : `Executive Simulation Diagnosis · ${modelName}`}
        </span>
        <span
          className="font-mono-tech"
          style={{
            fontSize: '0.68rem',
            fontWeight: 700,
            color: toneColor(verdictTone),
            letterSpacing: '0.07em',
          }}
        >
          {verdictLabel}
        </span>
      </div>

      <p
        style={{
          fontSize: '0.84rem',
          color: 'var(--text-silver)',
          lineHeight: 1.58,
          margin: '0 0 1rem 0',
        }}
      >
        {executiveSummary}
      </p>

      <div className="exec-diag-grid-2">
        {/* 01 Supuestos Clave */}
        <div className="exec-diag-block">
          <div className="exec-diag-block-title">
            {lang === 'es' ? '01 · Supuestos Clave Activos' : '01 · Active Key Assumptions'}
          </div>
          <div className="exec-diag-kv-list">
            {assumptions.map((item) => (
              <div key={item.label} className="exec-diag-kv-row">
                <span className="exec-diag-kv-lbl">{item.label}</span>
                <span className="exec-diag-kv-val">{item.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* 02 Resumen de Resultados */}
        <div className="exec-diag-block">
          <div className="exec-diag-block-title">
            {lang === 'es' ? '02 · Resumen de Resultados' : '02 · Results Summary'}
          </div>
          <div className="exec-diag-kv-list">
            {resultsSummary.map((item) => (
              <div key={item.label} className="exec-diag-kv-row">
                <span className="exec-diag-kv-lbl">{item.label}</span>
                <span
                  className="exec-diag-kv-val"
                  style={{ color: toneColor(item.tone) }}
                >
                  {item.value}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* 03 Riesgos */}
        <div className="exec-diag-block">
          <div className="exec-diag-block-title">
            {lang === 'es' ? '03 · Riesgos Identificados' : '03 · Identified Risks'}
          </div>
          <div className="exec-diag-item-list">
            {risks.map((risk) => (
              <div key={risk.title} className="exec-diag-item">
                <div className="exec-diag-item-head">
                  <span>{risk.title}</span>
                  <span
                    className="exec-diag-item-meta"
                    style={{ color: severityColor(risk.severity) }}
                  >
                    {risk.severity}
                  </span>
                </div>
                <div className="exec-diag-item-body">{risk.detail}</div>
              </div>
            ))}
          </div>
        </div>

        {/* 04 Propuestas */}
        <div className="exec-diag-block">
          <div className="exec-diag-block-title">
            {lang === 'es' ? '04 · Propuestas y Acciones' : '04 · Strategic Proposals'}
          </div>
          <div className="exec-diag-item-list">
            {proposals.map((prop) => (
              <div key={prop.action} className="exec-diag-item">
                <div className="exec-diag-item-head">
                  <span>{prop.action}</span>
                  {prop.tag && (
                    <span
                      className="exec-diag-item-meta"
                      style={{ color: 'var(--slate-6)' }}
                    >
                      {prop.tag}
                    </span>
                  )}
                </div>
                <div className="exec-diag-item-body">{prop.impact}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {onOpenGeneralReport && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            marginTop: '0.95rem',
          }}
        >
          <button
            type="button"
            className="btn-outline"
            style={{ padding: '0.45rem 0.85rem', fontSize: '0.68rem' }}
            onClick={onOpenGeneralReport}
          >
            {lang === 'es'
              ? 'Ver Informe Ejecutivo en Análisis General →'
              : 'View Executive Report in General Analysis →'}
          </button>
        </div>
      )}
    </section>
  );
}
