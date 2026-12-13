import { useEffect, useMemo, useState } from 'react';
import { ExpandableCard } from '../components/ExpandableCard';
import { ReportHeader } from '../components/ReportHeader';
import { ScopeFilterBar } from '../components/ScopeFilterBar';
import {
  SortableTh,
  TablePagination,
  useTablePagination,
  useTableSort,
} from '../components/TablePagination';
import {
  formatMonteCarloMoney,
  type ClientDatasetProfile,
  type Language,
  type SyntheticRecord,
  type ThemeMode,
} from '../data/advisoryData';
import type { PageRoute } from '../App';
import {
  type AnalysisGroupItem,
  buildAnalysisGroups,
  buildScopedClientProfile,
  filterRecordsByGroup,
  type ScopeDimensionKey,
} from '../utils/cohortDimensions';
import {
  buildGeneralAnalysisMarkdown,
  computeCrossModelSynthesis,
} from '../utils/crossModelSynthesis';
import { postCrmMessage } from '../utils/crmSync';

interface GeneralAnalysisPageProps {
  lang: Language;
  theme: ThemeMode;
  activeClient: ClientDatasetProfile;
  records: SyntheticRecord[];
  checkedIntakeByClient: Record<string, string[]>;
  onNavigateModel: (route: PageRoute) => void;
}

export function GeneralAnalysisPage({
  lang,
  theme,
  activeClient,
  records,
  checkedIntakeByClient,
  onNavigateModel,
}: GeneralAnalysisPageProps) {
  const [crmStatusMsg, setCrmStatusMsg] = useState<string>('');
  const [crmTimestamp, setCrmTimestamp] = useState<string>('');
  const [toastMsg, setToastMsg] = useState<string>('');
  const [scopeDim, setScopeDim] = useState<ScopeDimensionKey>('all');
  const [scopeGroupId, setScopeGroupId] = useState<string>('ALL');

  useEffect(() => {
    setScopeDim('all');
    setScopeGroupId('ALL');
  }, [activeClient.id]);

  const scopeGroups = useMemo<AnalysisGroupItem[]>(() => {
    if (scopeDim === 'all') return [];
    return buildAnalysisGroups(activeClient, records, scopeDim, lang);
  }, [scopeDim, activeClient, records, lang]);

  const selectedScopeGroup = useMemo(() => {
    if (scopeDim === 'all' || scopeGroupId === 'ALL') return null;
    return scopeGroups.find((g) => g.id === scopeGroupId) || null;
  }, [scopeDim, scopeGroupId, scopeGroups]);

  const scopedClient = useMemo(
    () => buildScopedClientProfile(activeClient, selectedScopeGroup),
    [activeClient, selectedScopeGroup]
  );

  const scopedRecords = useMemo(
    () => filterRecordsByGroup(records, selectedScopeGroup, activeClient),
    [records, selectedScopeGroup, activeClient]
  );

  const checkedIds = checkedIntakeByClient[activeClient.id] || [];
  const report = useMemo(
    () => computeCrossModelSynthesis(scopedClient, scopedRecords, checkedIds, lang),
    [scopedClient, scopedRecords, checkedIds, lang]
  );
  const matrixSortAccessors = useMemo(
    () => ({
      code: (r: (typeof report.matrixRows)[number]) => r.code,
      name: (r: (typeof report.matrixRows)[number]) => r.name,
      metric: (r: (typeof report.matrixRows)[number]) => r.keyMetricLabel,
      output: (r: (typeof report.matrixRows)[number]) => r.keyMetricValue,
      baseline: (r: (typeof report.matrixRows)[number]) => r.baselineCompare,
      note: (r: (typeof report.matrixRows)[number]) => r.impactNote,
      status: (r: (typeof report.matrixRows)[number]) => r.status,
    }),
    []
  );
  const { sortedItems: sortedMatrix, sort: matrixSort } = useTableSort(
    report.matrixRows,
    matrixSortAccessors,
    `${activeClient.id}-${scopeDim}-${scopeGroupId}`
  );
  const matrixPag = useTablePagination(
    sortedMatrix,
    10,
    `${activeClient.id}-${scopeDim}-${scopeGroupId}-${matrixSort.key}-${matrixSort.dir}`
  );

  const isLight = theme === 'light';
  const emeraldColor = isLight ? '#059669' : '#4FD1A5';
  const amberColor = isLight ? '#D97706' : '#F5B942';

  const fmtVan = (v: number) =>
    formatMonteCarloMoney(v, report.mc.currencyUnit, report.isClp);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2600);
  };

  const crmPayload = useMemo(
    () => ({
      module: 'executive_general_synthesis',
      client: report.clientShortName,
      industry: activeClient.industry,
      scope: selectedScopeGroup
        ? `${selectedScopeGroup.name} (${selectedScopeGroup.sharePct}%)`
        : 'Base Completa (100%)',
      sample_records_n: scopedRecords.length,
      data_readiness_pct: report.readinessPct,
      consolidated_outputs: {
        monte_carlo: {
          currency_unit: report.mc.currencyUnit,
          ret_2030_p50_pct: +report.mc.ret2030P50.toFixed(2),
          van_p50_m: +report.mc.p50VanM.toFixed(2),
          van_p10_m: +report.mc.p10VanM.toFixed(2),
          van_p90_m: +report.mc.p90VanM.toFixed(2),
          prob_target_pct: +report.mc.probMetaPct.toFixed(1),
          prob_van_pos_pct: +report.mc.probPosVanPct.toFixed(1),
        },
        benefits_roi: report.benefits.roi,
        markov_desertor_pct: report.markov.benDesertorPct,
        markov_egresado_pct: report.markov.benGradPct,
        discrete_choice_adoption_pct: report.discrete.adoptionSharePct,
        queueing_rho_pct: report.queueing.rhoPct,
        bayesian_posterior_pct: report.bayesian.postMeanPct,
        ebitda_target_m: report.ebitda.targetEbitdaM,
        delta_ev_m: report.ebitda.deltaEvM,
      },
      risks_count: report.risks.length,
      proposals_p1_p3: report.proposals.map((p) => `${p.priority}: ${p.title}`),
    }),
    [report, activeClient.industry, scopedRecords.length, selectedScopeGroup]
  );

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(crmPayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeClient.id}_analisis_general_integrado.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(lang === 'es' ? '✓ Informe JSON exportado' : '✓ JSON report exported');
  };

  const handleExportMarkdown = () => {
    const md = buildGeneralAnalysisMarkdown(report, scopedClient, lang);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeClient.id}_informe_ejecutivo_46y2.md`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(lang === 'es' ? '✓ Síntesis Markdown descargada' : '✓ Markdown synthesis downloaded');
  };

  const handleEmitCrm = () => {
    postCrmMessage('46Y2_GENERAL_EXECUTIVE_REPORT', crmPayload);
    try {
      window.dispatchEvent(new CustomEvent('46Y2_GENERAL_EXECUTIVE_REPORT', { detail: crmPayload }));
    } catch {
      // ignore event dispatch errors
    }
    setCrmStatusMsg(
      lang === 'es'
        ? 'Emitido · 46y2/control_de_proyectos'
        : 'Emitted · 46y2/control_de_proyectos'
    );
    setCrmTimestamp(
      `${lang === 'es' ? 'Último envío:' : 'Last sent:'} ${new Date().toLocaleTimeString(lang === 'es' ? 'es-CL' : 'en-US')}`
    );
    showToast(lang === 'es' ? 'Síntesis enviada al CRM / Control' : 'Synthesis emitted to CRM');
  };

  const queueAlert = report.queueing.rhoPct >= 85;
  const targetMet = report.mc.ret2030P50 >= scopedClient.monteCarlo.targetRetPct;

  return (
    <div className="site-container">
      <ReportHeader
        eyebrow={
          lang === 'es'
            ? 'INFORME EJECUTIVO FINAL · SÍNTESIS INTEGRADA DE 10 MODELOS'
            : 'FINAL EXECUTIVE REPORT · 10-MODEL INTEGRATED SYNTHESIS'
        }
        title={`${lang === 'es' ? 'ANÁLISIS GENERAL Y PROPUESTA DE VALOR' : 'GENERAL ANALYSIS & VALUE PROPOSAL'} · ${report.clientShortName}`}
        description={
          lang === 'es'
            ? `Consolidación cuantitativa transversal de los 10 modelos · ${selectedScopeGroup ? `Filtro: ${selectedScopeGroup.name} (${selectedScopeGroup.sharePct}%) · ` : ''}Universo N=${activeClient.activeUsers.toLocaleString()} · Muestra n=${scopedRecords.length.toLocaleString()}/${records.length.toLocaleString()} · Madurez datos ${report.readinessPct}%.`
            : `Cross-model quantitative consolidation across all 10 models · ${selectedScopeGroup ? `Scope: ${selectedScopeGroup.name} (${selectedScopeGroup.sharePct}%) · ` : ''}Population N=${activeClient.activeUsers.toLocaleString()} · Sample n=${scopedRecords.length.toLocaleString()}/${records.length.toLocaleString()} · Data readiness ${report.readinessPct}%.`
        }
        actions={
          <>
            <button type="button" className="btn-outline" onClick={handleExportJson}>
              {lang === 'es' ? 'Exportar Informe JSON' : 'Export JSON Report'}
            </button>
            <button type="button" className="btn-outline" onClick={handleExportMarkdown}>
              {lang === 'es' ? 'Descargar Síntesis .MD' : 'Download .MD Synthesis'}
            </button>
            <button type="button" className="btn-outline" onClick={() => onNavigateModel('data')}>
              {lang === 'es' ? 'Ir a Datos & Clientes' : 'Go to Data Studio'}
            </button>
            <button type="button" className="btn-primary" onClick={handleEmitCrm}>
              {lang === 'es' ? 'Enviar a CRM / Control' : 'Send to CRM / Control'}
            </button>
          </>
        }
      />

      <ScopeFilterBar
        lang={lang}
        activeClient={activeClient}
        records={records}
        scopeDim={scopeDim}
        scopeGroupId={scopeGroupId}
        onChangeScope={(nextDim, nextGroup) => {
          setScopeDim(nextDim);
          setScopeGroupId(nextGroup ? nextGroup.id : 'ALL');
        }}
        label={lang === 'es' ? 'ALCANCE SÍNTESIS 10 MODELOS:' : '10-MODEL SYNTHESIS SCOPE:'}
      />

      {toastMsg && (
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
          {toastMsg}
        </div>
      )}

      {/* Top Consolidated KPIs */}
      <div className="model-kpis-row">
        <div className="kpi-tile coral-tile">
          <div className="kpi-tile-lbl">
            {lang === 'es' ? 'RETENCIÓN 2030 P50 (MC)' : '2030 P50 RETENTION (MC)'}
          </div>
          <div className="kpi-tile-val">{report.mc.ret2030P50.toFixed(1)}%</div>
          <div className="kpi-tile-sub">
            {lang === 'es' ? 'Meta' : 'Target'} {activeClient.monteCarlo.targetRetPct}% ·{' '}
            {report.mc.probMetaPct.toFixed(0)}% prob.
          </div>
        </div>

        <div className="kpi-tile ice-tile">
          <div className="kpi-tile-lbl">
            {lang === 'es' ? 'VAN TERMINAL P50 (MC)' : 'TERMINAL NPV P50 (MC)'}
          </div>
          <div className="kpi-tile-val">{fmtVan(report.mc.p50VanM)}</div>
          <div className="kpi-tile-sub">
            P10 {fmtVan(report.mc.p10VanM)} – P90 {fmtVan(report.mc.p90VanM)} ({report.mc.probPosVanPct.toFixed(0)}% &gt; 0)
          </div>
        </div>

        <div className="kpi-tile">
          <div className="kpi-tile-lbl">
            {lang === 'es' ? 'CREACIÓN DE VALOR EV (EBITDA)' : 'EV VALUE CREATION (EBITDA)'}
          </div>
          <div className="kpi-tile-val">+${report.ebitda.deltaEvM.toFixed(1)}M</div>
          <div className="kpi-tile-sub">
            EBITDA ${report.ebitda.baseEbitdaM.toFixed(1)}M → ${report.ebitda.targetEbitdaM.toFixed(1)}M ({report.ebitda.multiple}x)
          </div>
        </div>

        <div className="kpi-tile">
          <div className="kpi-tile-lbl">
            {lang === 'es' ? 'SATURACIÓN COLAS / IC BAYES' : 'QUEUE LOAD / BAYESIAN CrI'}
          </div>
          <div
            className="kpi-tile-val"
            style={{ color: queueAlert ? 'var(--coral)' : emeraldColor }}
          >
            ρ {report.queueing.rhoPct}% · ±{report.bayesian.postSdPp}pp
          </div>
          <div className="kpi-tile-sub">
            {lang === 'es'
              ? `Capacidad recomendada c=${report.queueing.recommendedServers} · IC ${report.bayesian.icLowPct}–${report.bayesian.icHighPct}%`
              : `Recommended servers c=${report.queueing.recommendedServers} · CrI ${report.bayesian.icLowPct}–${report.bayesian.icHighPct}%`}
          </div>
        </div>
      </div>

      {/* Executive Integrated Thesis */}
      <div className="hud-panel" style={{ marginBottom: '1.25rem' }}>
        <div className="hud-title">
          <span style={{ color: 'var(--text-white)' }}>
            <strong style={{ color: 'var(--coral)', marginRight: '0.45rem' }}>01</strong>
            {lang === 'es' ? 'TESIS EJECUTIVA INTEGRADA' : 'INTEGRATED EXECUTIVE THESIS'}
          </span>
          <span style={{ color: targetMet && !queueAlert ? emeraldColor : amberColor }}>
            {targetMet
              ? queueAlert
                ? lang === 'es'
                  ? 'VIABLE CON RESTRICCIÓN OPERATIVA (ρ ≥ 85%)'
                  : 'VIABLE WITH OPERATIONAL BOTTLENECK'
                : lang === 'es'
                ? 'PORTAFOLIO CONSISTENTE Y VIABLE'
                : 'CONSISTENT & VIABLE PORTFOLIO'
              : lang === 'es'
              ? 'REQUIERE AJUSTE DE PALANCAS PARA META'
              : 'REQUIRES LEVER ADJUSTMENT FOR TARGET'}
          </span>
        </div>
        <p style={{ fontSize: '0.88rem', color: 'var(--text-silver)', lineHeight: 1.65, margin: 0 }}>
          {report.executiveThesis}
        </p>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '0.75rem',
            marginTop: '1rem',
            paddingTop: '0.9rem',
            borderTop: '1px solid var(--border-hairline)',
          }}
        >
          <div className="exec-diag-block" style={{ padding: '0.65rem 0.85rem', gap: '0.2rem' }}>
            <span className="font-mono-tech" style={{ fontSize: '0.64rem', color: 'var(--text-muted)', letterSpacing: '0.07em', textTransform: 'uppercase' }}>
              {lang === 'es' ? 'Base Activa & Arancel' : 'Active Base & ARPU'}
            </span>
            <span className="font-mono-tech" style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-white)' }}>
              {activeClient.activeUsers.toLocaleString()} · ${activeClient.annualArpuUsd} eq.
            </span>
          </div>

          <div className="exec-diag-block" style={{ padding: '0.65rem 0.85rem', gap: '0.2rem' }}>
            <span className="font-mono-tech" style={{ fontSize: '0.64rem', color: 'var(--text-muted)', letterSpacing: '0.07em', textTransform: 'uppercase' }}>
              {lang === 'es' ? 'Retención Base / Meta PDEI' : 'Base Retention / Target'}
            </span>
            <span className="font-mono-tech" style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-white)' }}>
              {activeClient.baseRetentionPct.toFixed(1)}% / {activeClient.monteCarlo.targetRetPct}%
            </span>
          </div>

          <div className="exec-diag-block" style={{ padding: '0.65rem 0.85rem', gap: '0.2rem' }}>
            <span className="font-mono-tech" style={{ fontSize: '0.64rem', color: 'var(--text-muted)', letterSpacing: '0.07em', textTransform: 'uppercase' }}>
              {lang === 'es' ? 'Muestra Activa & Madurez' : 'Sample & Readiness'}
            </span>
            <span className="font-mono-tech" style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-white)' }}>
              n={records.length.toLocaleString()} · {report.readinessPct}%
            </span>
          </div>

          <div className="exec-diag-block" style={{ padding: '0.65rem 0.85rem', gap: '0.2rem' }}>
            <span className="font-mono-tech" style={{ fontSize: '0.64rem', color: 'var(--text-muted)', letterSpacing: '0.07em', textTransform: 'uppercase' }}>
              {lang === 'es' ? 'Beneficios Activos & Múltiplo' : 'Active Levers & Multiple'}
            </span>
            <span className="font-mono-tech" style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-white)' }}>
              {report.benefits.activeCount} · {activeClient.exitMultiple}x EV
            </span>
          </div>
        </div>
      </div>

      {/* 10-Model Consolidated Consistency Table */}
      <ExpandableCard
        lang={lang}
        style={{ marginBottom: '1.25rem' }}
        modalTitle={
          lang === 'es'
            ? 'Tablero Integrado de Resultados (10 Modelos Estocásticos)'
            : 'Consolidated Model Results Matrix (10 Models)'
        }
        title={
          <span style={{ color: 'var(--text-white)' }}>
            <strong style={{ color: 'var(--coral)', marginRight: '0.45rem' }}>02</strong>
            {lang === 'es'
              ? 'TABLERO INTEGRADO DE RESULTADOS (10 MODELOS ESTOCÁSTICOS)'
              : 'CONSOLIDATED MODEL RESULTS MATRIX (10 MODELS)'}
          </span>
        }
        badge={`${activeClient.currency} · LIVE ENGINE`}
      >
        <div className="tech-table-wrap">
          <table className="tech-table">
            <thead>
              <tr>
                <SortableTh sortKey="code" sort={matrixSort}>#</SortableTh>
                <SortableTh sortKey="name" sort={matrixSort}>
                  {lang === 'es' ? 'Modelo' : 'Model'}
                </SortableTh>
                <SortableTh sortKey="metric" sort={matrixSort}>
                  {lang === 'es' ? 'Indicador Clave' : 'Key Metric'}
                </SortableTh>
                <SortableTh sortKey="output" sort={matrixSort} align="right">
                  {lang === 'es' ? 'Resultado' : 'Output'}
                </SortableTh>
                <SortableTh sortKey="baseline" sort={matrixSort}>
                  {lang === 'es' ? 'Línea Base / Ref.' : 'Baseline / Ref.'}
                </SortableTh>
                <SortableTh sortKey="note" sort={matrixSort}>
                  {lang === 'es' ? 'Hallazgo Cruzado' : 'Cross-Model Note'}
                </SortableTh>
                <SortableTh sortKey="status" sort={matrixSort}>
                  {lang === 'es' ? 'Estado' : 'Status'}
                </SortableTh>
                <th style={{ textAlign: 'right' }}>{lang === 'es' ? 'Ir' : 'Open'}</th>
              </tr>
            </thead>
            <tbody>
              {matrixPag.pageItems.map((row) => (
                <tr key={row.id}>
                  <td className="font-mono-tech" style={{ color: 'var(--coral)', fontWeight: 700 }}>
                    {row.code}
                  </td>
                  <td style={{ fontWeight: 700 }}>{row.name}</td>
                  <td style={{ color: 'var(--text-silver)', fontSize: '0.76rem' }}>{row.keyMetricLabel}</td>
                  <td className="num-cell" style={{ fontWeight: 700 }}>
                    {row.keyMetricValue}
                  </td>
                  <td style={{ fontSize: '0.76rem', color: 'var(--text-silver)' }}>{row.baselineCompare}</td>
                  <td style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{row.impactNote}</td>
                  <td
                    className="font-mono-tech"
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      color:
                        row.statusTone === 'coral'
                          ? 'var(--coral)'
                          : row.statusTone === 'emerald'
                          ? emeraldColor
                          : amberColor,
                    }}
                  >
                    {row.status}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <button
                      type="button"
                      className="btn-outline"
                      style={{ padding: '0.26rem 0.58rem', fontSize: '0.64rem' }}
                      onClick={() => onNavigateModel(row.route)}
                    >
                      {lang === 'es' ? 'Abrir →' : 'Open →'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <TablePagination
          lang={lang}
          page={matrixPag.page}
          pageSize={matrixPag.pageSize}
          totalItems={matrixPag.totalItems}
          totalPages={matrixPag.totalPages}
          startIndex={matrixPag.startIndex}
          endIndex={matrixPag.endIndex}
          onPageChange={matrixPag.setPage}
          onPageSizeChange={matrixPag.setPageSize}
          pageSizeOptions={[5, 10]}
          itemLabel={{ es: 'modelos', en: 'models' }}
        />
      </ExpandableCard>

      {/* Cross-Model Coupling: Adoption x Operations AND Trajectory x Uncertainty */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
          gap: '1.25rem',
          marginBottom: '1.25rem',
        }}
      >
        <div className="hud-panel col-span-12 lg:col-span-6">
          <div className="hud-title">
            <span style={{ color: 'var(--text-white)' }}>
              <strong style={{ color: 'var(--coral)', marginRight: '0.45rem' }}>03</strong>
              {lang === 'es'
                ? 'ACOPLAMIENTO DEMANDA × CAPACIDAD OPERATIVA'
                : 'DEMAND × OPERATIONAL CAPACITY COUPLING'}
            </span>
            <span>LOGIT × M/M/c × ROI</span>
          </div>

          <div className="exec-diag-kv-list">
            <div className="exec-diag-kv-row">
              <span className="exec-diag-kv-lbl">
                {lang === 'es' ? 'Beneficio ancla (Elección Discreta)' : 'Anchor benefit (Discrete Choice)'}
              </span>
              <span className="exec-diag-kv-val">{report.discrete.topOptionName}</span>
            </div>
            <div className="exec-diag-kv-row">
              <span className="exec-diag-kv-lbl">
                {lang === 'es' ? 'Adopción neta vs. No Activar (Logit)' : 'Net adoption vs. Status Quo'}
              </span>
              <span className="exec-diag-kv-val">
                {report.discrete.adoptionSharePct}% / {report.discrete.noActivateSharePct}%
              </span>
            </div>
            <div className="exec-diag-kv-row">
              <span className="exec-diag-kv-lbl">
                {lang === 'es' ? 'ROI neto portafolio de beneficios' : 'Benefit portfolio net ROI'}
              </span>
              <span className="exec-diag-kv-val" style={{ color: emeraldColor }}>
                {report.benefits.roi}x (+${report.benefits.netBenefitM}M)
              </span>
            </div>
            <div className="exec-diag-kv-row">
              <span className="exec-diag-kv-lbl">
                {lang === 'es' ? 'Saturación actual Colas (M/M/c)' : 'Current Queueing load ρ'}
              </span>
              <span
                className="exec-diag-kv-val"
                style={{ color: queueAlert ? 'var(--coral)' : emeraldColor }}
              >
                {report.queueing.rhoPct}% (Wq {(report.queueing.wqHours * 60).toFixed(0)}m)
              </span>
            </div>
            <div className="exec-diag-kv-row">
              <span className="exec-diag-kv-lbl">
                {lang === 'es' ? 'Abandono operativo estimado' : 'Estimated queue reneging'}
              </span>
              <span className="exec-diag-kv-val">
                {report.queueing.abandonPct}% (c={report.queueing.servers} → c={report.queueing.recommendedServers})
              </span>
            </div>
          </div>
        </div>

        <div className="hud-panel col-span-12 lg:col-span-6">
          <div className="hud-title">
            <span style={{ color: 'var(--text-white)' }}>
              <strong style={{ color: 'var(--coral)', marginRight: '0.45rem' }}>04</strong>
              {lang === 'es'
                ? 'TRAYECTORIA LONGITUDINAL E INCERTIDUMBRE'
                : 'LONGITUDINAL TRAJECTORY & UNCERTAINTY'}
            </span>
            <span>MARKOV × CHURN × BAYES</span>
          </div>

          <div className="exec-diag-kv-list">
            <div className="exec-diag-kv-row">
              <span className="exec-diag-kv-lbl">
                {lang === 'es' ? 'Reducción absorción Desertor (Markov)' : 'Churn absorption shift (Markov)'}
              </span>
              <span className="exec-diag-kv-val" style={{ color: emeraldColor }}>
                {report.markov.baseDesertorPct}% → {report.markov.benDesertorPct}%
              </span>
            </div>
            <div className="exec-diag-kv-row">
              <span className="exec-diag-kv-lbl">
                {lang === 'es' ? 'Absorción a Egreso / Retención Final' : 'Graduation / Final retention'}
              </span>
              <span className="exec-diag-kv-val">
                {report.markov.baseGradPct}% → {report.markov.benGradPct}%
              </span>
            </div>
            <div className="exec-diag-kv-row">
              <span className="exec-diag-kv-lbl">
                {lang === 'es' ? 'Segmento más vulnerable (Churn base)' : 'Most vulnerable cluster'}
              </span>
              <span className="exec-diag-kv-val" style={{ color: 'var(--coral)' }}>
                {report.segmentation.peakChurnName} ({report.segmentation.peakChurnPct}%)
              </span>
            </div>
            <div className="exec-diag-kv-row">
              <span className="exec-diag-kv-lbl">
                {lang === 'es' ? 'Posterior Bayesiano & IC 95%' : 'Bayesian posterior & 95% CrI'}
              </span>
              <span className="exec-diag-kv-val">
                {report.bayesian.postMeanPct}% ({report.bayesian.icLowPct}–{report.bayesian.icHighPct}%)
              </span>
            </div>
            <div className="exec-diag-kv-row">
              <span className="exec-diag-kv-lbl">
                {lang === 'es' ? 'Peso evidencia campo vs. prior' : 'Field weight vs. institutional prior'}
              </span>
              <span className="exec-diag-kv-val">
                {report.bayesian.evidenceWeightPct}% / {100 - report.bayesian.evidenceWeightPct}% (n={report.bayesian.sampleN})
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Risks and Value Proposals */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
          gap: '1.25rem',
          marginBottom: '1.25rem',
        }}
      >
        <ExpandableCard
          lang={lang}
          className="col-span-12 lg:col-span-6"
          modalTitle={lang === 'es' ? 'Riesgos Sistémicos Integrados' : 'Integrated Systemic Risks'}
          title={
            <span style={{ color: 'var(--text-white)' }}>
              <strong style={{ color: 'var(--coral)', marginRight: '0.45rem' }}>05</strong>
              {lang === 'es' ? 'RIESGOS SISTÉMICOS INTEGRADOS' : 'INTEGRATED SYSTEMIC RISKS'}
            </span>
          }
          badge="CROSS-MODEL GUARDRAILS"
        >
          <div className="exec-diag-item-list">
            {report.risks.map((rk) => (
              <div key={rk.title} className="exec-diag-item">
                <div className="exec-diag-item-head">
                  <span>{rk.title}</span>
                  <span
                    className="exec-diag-item-meta"
                    style={{
                      color: rk.severity === 'ALTO' || rk.severity === 'HIGH' ? 'var(--coral)' : amberColor,
                    }}
                  >
                    {rk.severity} · {rk.modelsInvolved}
                  </span>
                </div>
                <div className="exec-diag-item-body">{rk.detail}</div>
                <div
                  className="font-mono-tech"
                  style={{ fontSize: '0.72rem', color: 'var(--text-white)', marginTop: '0.2rem' }}
                >
                  {lang === 'es' ? 'Mitigación:' : 'Mitigation:'} {rk.mitigation}
                </div>
              </div>
            ))}
          </div>
        </ExpandableCard>

        <ExpandableCard
          lang={lang}
          className="col-span-12 lg:col-span-6"
          modalTitle={lang === 'es' ? 'Propuestas de Valor Priorizadas' : 'Prioritized Value Proposals'}
          title={
            <span style={{ color: 'var(--text-white)' }}>
              <strong style={{ color: 'var(--coral)', marginRight: '0.45rem' }}>06</strong>
              {lang === 'es' ? 'PROPUESTAS DE VALOR PRIORIZADAS' : 'PRIORITIZED VALUE PROPOSALS'}
            </span>
          }
          badge="ROADMAP P1 → P3"
        >
          <div className="exec-diag-item-list">
            {report.proposals.map((prop) => (
              <div key={prop.priority} className="exec-diag-item">
                <div className="exec-diag-item-head">
                  <span>
                    <strong style={{ color: 'var(--coral)', marginRight: '0.4rem' }}>{prop.priority}</strong>
                    {prop.title}
                  </span>
                  <span className="exec-diag-item-meta" style={{ color: 'var(--slate-6)' }}>
                    {prop.modelsChain}
                  </span>
                </div>
                <div
                  className="font-mono-tech"
                  style={{ fontSize: '0.74rem', color: emeraldColor, fontWeight: 700, margin: '0.15rem 0' }}
                >
                  {prop.quantifiedImpact}
                </div>
                <div className="exec-diag-item-body">{prop.executionPlan}</div>
              </div>
            ))}
          </div>
        </ExpandableCard>
      </div>

      {/* CRM Payload Block */}
      <ExpandableCard
        lang={lang}
        modalTitle={lang === 'es' ? 'Contrato Consolidado CRM / Control' : 'Consolidated CRM / Control Contract'}
        title={
          <span style={{ color: 'var(--text-white)' }}>
            <strong style={{ color: 'var(--coral)', marginRight: '0.45rem' }}>07</strong>
            {lang === 'es' ? 'CONTRATO CONSOLIDADO CRM / CONTROL' : 'CONSOLIDATED CRM / CONTROL CONTRACT'}
          </span>
        }
        badge="46y2/control_de_proyectos"
      >
        <div
          className="font-mono-tech"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.75rem',
            padding: '0.65rem 0.9rem',
            background: 'var(--bg-inset)',
            border: '1px solid var(--border-hairline)',
            borderRadius: '8px',
            fontSize: '0.72rem',
            marginBottom: '0.75rem',
          }}
        >
          <span>
            {lang === 'es' ? 'Estado:' : 'Status:'}{' '}
            <strong style={{ color: crmStatusMsg ? emeraldColor : 'var(--coral)' }}>
              {crmStatusMsg ||
                (lang === 'es' ? 'Listo para emitir síntesis consolidada' : 'Ready to emit synthesis')}
            </strong>
          </span>
          <span style={{ color: 'var(--text-muted)' }}>
            {crmTimestamp || (lang === 'es' ? 'Sin emisión aún' : 'Not emitted yet')}
          </span>
        </div>

        <pre
          className="font-mono-tech"
          style={{
            background: 'var(--bg-inset)',
            border: '1px solid var(--border-hairline)',
            borderRadius: '8px',
            padding: '0.85rem 1rem',
            fontSize: '0.7rem',
            color: 'var(--text-silver)',
            maxHeight: '190px',
            overflow: 'auto',
            margin: 0,
          }}
        >
          {JSON.stringify(crmPayload, null, 2)}
        </pre>
      </ExpandableCard>
    </div>
  );
}
