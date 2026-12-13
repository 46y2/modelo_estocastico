import { useEffect, useMemo, useState } from 'react';
import { ExpandableCard } from '../components/ExpandableCard';
import { ReportHeader } from '../components/ReportHeader';
import { SimulationDiagnosis } from '../components/SimulationDiagnosis';
import {
  SortableTh,
  TablePagination,
  useTablePagination,
  useTableSort,
} from '../components/TablePagination';
import {
  type ClientDatasetProfile,
  type IndustryKey,
  type Language,
  type SyntheticRecord,
  type ThemeMode,
} from '../data/advisoryData';
import {
  buildInitialChecklistState,
  summarizeParameterChecklist,
} from '../data/parameterChecklistSchema';
import {
  buildExecutiveReportMarkdown,
  industryIntakeSpecs,
  type ModelRouteRef,
  pipelineSteps,
  reportSections,
} from '../data/processArchitectureData';
import { postCrmMessage } from '../utils/crmSync';

interface ProcessBlueprintPageProps {
  lang: Language;
  theme: ThemeMode;
  activeClient: ClientDatasetProfile;
  records: SyntheticRecord[];
  checkedIntakeByClient: Record<string, string[]>;
  onToggleIntakeItem: (clientId: string, itemId: string) => void;
  onNavigateModel: (route: ModelRouteRef | 'data' | 'parameters') => void;
  onOpenGeneralReport?: () => void;
}

const INDUSTRY_TABS: { key: IndustryKey; es: string; en: string }[] = [
  { key: 'education', es: 'Educación', en: 'Education' },
  { key: 'metro_finance', es: 'Metro / Financiero', en: 'Metro & Finance' },
  { key: 'airport', es: 'Aeropuerto', en: 'Airport Retail' },
  { key: 'health', es: 'Salud', en: 'Healthcare' },
  { key: 'gym', es: 'Gimnasios', en: 'Gyms' },
  { key: 'sports_club', es: 'Clubes Deportivos', en: 'Sports Clubs' },
];

export function ProcessBlueprintPage({
  lang,
  theme,
  activeClient,
  records,
  checkedIntakeByClient,
  onToggleIntakeItem,
  onNavigateModel,
  onOpenGeneralReport,
}: ProcessBlueprintPageProps) {
  const [selectedStepIdx, setSelectedStepIdx] = useState<number>(0);
  const [previewIndustry, setPreviewIndustry] = useState<IndustryKey>(activeClient.industry);
  const [selectedReportIdx, setSelectedReportIdx] = useState<number>(0);
  const [crmStatusMsg, setCrmStatusMsg] = useState<string>('');
  const [crmTimestamp, setCrmTimestamp] = useState<string>('');
  const [toastMsg, setToastMsg] = useState<string>('');

  useEffect(() => {
    setPreviewIndustry(activeClient.industry);
    setCrmStatusMsg('');
    setCrmTimestamp('');
  }, [activeClient.id, activeClient.industry]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2400);
  };

  const activeStep = pipelineSteps[selectedStepIdx] || pipelineSteps[0];
  const parameterSummary = useMemo(() => {
    const init = buildInitialChecklistState(activeClient, records.length);
    return summarizeParameterChecklist(init.meta);
  }, [activeClient, records.length]);
  const activeSpec = industryIntakeSpecs[previewIndustry];
  const clientSpec = industryIntakeSpecs[activeClient.industry];
  const checkedForClient = checkedIntakeByClient[activeClient.id] || [];
  const intakeSortAccessors = useMemo(
    () => ({
      ok: (req: (typeof activeSpec.requirements)[number]) =>
        previewIndustry === activeClient.industry && checkedForClient.includes(req.id),
      tier: (req: (typeof activeSpec.requirements)[number]) => req.categoryLabel[lang],
      field: (req: (typeof activeSpec.requirements)[number]) => req.fieldName[lang],
      source: (req: (typeof activeSpec.requirements)[number]) => req.sourceSystem[lang],
      models: (req: (typeof activeSpec.requirements)[number]) => req.feedsModels[lang],
      fallback: (req: (typeof activeSpec.requirements)[number]) => req.assumptionFallback[lang],
    }),
    [previewIndustry, activeClient.industry, checkedForClient, lang]
  );
  const { sortedItems: sortedIntake, sort: intakeSort } = useTableSort(
    activeSpec.requirements,
    intakeSortAccessors,
    previewIndustry
  );
  const intakePag = useTablePagination(
    sortedIntake,
    5,
    `${previewIndustry}-${intakeSort.key}-${intakeSort.dir}`
  );
  const checkedCount = clientSpec.requirements.filter((r) =>
    checkedForClient.includes(r.id)
  ).length;
  const readinessPct = Math.round((checkedCount / Math.max(1, clientSpec.requirements.length)) * 100);

  const isLight = theme === 'light';
  const emeraldColor = isLight ? '#059669' : '#4FD1A5';
  const amberColor = isLight ? '#B45309' : '#F5B942';

  const latestCrmPayload = useMemo(
    () => ({
      module: 'process_architecture_blueprint',
      firm: '46_&_2_x_Outside_Co',
      client: activeClient.clientName.split('·')[0].split('—')[0].trim(),
      client_id: activeClient.id,
      industry: activeClient.industry,
      time_unit: clientSpec.timeUnit[lang],
      sample_records_n: records.length,
      intake_readiness_pct: readinessPct,
      verified_inputs: checkedForClient,
      sequence: pipelineSteps.map((s) => ({
        step: s.stepNum,
        name: s.stepName[lang],
        models: s.models.map((m) => m.route),
      })),
      report_structure_sections: reportSections.map((sec) => `${sec.num}. ${sec.title[lang]}`),
    }),
    [activeClient, clientSpec.timeUnit, lang, records.length, readinessPct, checkedForClient]
  );

  const handleDownloadCsvTemplate = () => {
    const csv = `${activeSpec.sampleCsvHeader}\n${activeSpec.sampleCsvRows.join('\n')}\n`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `plantilla_insumos_${activeSpec.industry}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(
      lang === 'es'
        ? `Plantilla CSV (${activeSpec.industry}) descargada`
        : `CSV template (${activeSpec.industry}) downloaded`
    );
  };

  const handleExportReportMd = () => {
    const md = buildExecutiveReportMarkdown(activeClient, records.length, checkedForClient, lang);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `informe_ejecutivo_${activeClient.id}.md`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(
      lang === 'es'
        ? 'Informe Ejecutivo (.md) de 7 secciones exportado'
        : '7-Section Executive Report (.md) exported'
    );
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(latestCrmPayload, null, 2));
      showToast(lang === 'es' ? 'Blueprint JSON copiado' : 'Blueprint JSON copied');
    } catch {
      showToast(
        lang === 'es' ? 'Copia el JSON desde el panel inferior' : 'Copy JSON from bottom panel'
      );
    }
  };

  const handleSendCrm = () => {
    postCrmMessage('46Y2_PROCESS_BLUEPRINT_SYNC', latestCrmPayload);
    window.dispatchEvent(new CustomEvent('processBlueprintSync', { detail: latestCrmPayload }));
    setCrmStatusMsg(lang === 'es' ? 'Blueprint sincronizado con CRM' : 'Blueprint synced to CRM');
    setCrmTimestamp(
      `${lang === 'es' ? 'Emitido:' : 'Sent:'} ${new Date().toLocaleTimeString(lang === 'es' ? 'es-CL' : 'en-US')}`
    );
    showToast(
      lang === 'es'
        ? 'Arquitectura de proceso sincronizada con 46y2/control_de_proyectos'
        : 'Process architecture synced with 46y2/control_de_proyectos'
    );
  };

  return (
    <div className="site-container">
      {toastMsg && (
        <div
          className="font-mono-tech"
          style={{
            position: 'fixed',
            bottom: '22px',
            right: '22px',
            background: 'var(--coral)',
            color: '#FFFFFF',
            fontWeight: 700,
            fontSize: '0.75rem',
            padding: '0.65rem 1rem',
            borderRadius: '8px',
            boxShadow: '0 12px 28px rgba(0,0,0,0.45)',
            zIndex: 300,
          }}
        >
          {toastMsg}
        </div>
      )}

      {/* TOP INSTITUTIONAL HEADER */}
      <ReportHeader
        eyebrow="MÓDULO 00 · 46 & 2 · ARQUITECTURA DE PROCESO E INSUMOS"
        title={`${
          lang === 'es'
            ? 'PIPELINE ESTOCÁSTICO Y REQUERIMIENTOS POR CLIENTE'
            : 'STOCHASTIC PIPELINE & CLIENT DATA INTAKE'
        } · ${activeClient.clientName.split('·')[0].split('—')[0].trim()}`}
        description={
          lang === 'es'
            ? 'Define cómo trabajamos en esta suite (pipeline encadenado de 6 pasos), qué información exacta levantamos por industria (datos duros, proxies y supuestos pre-campo) y cómo se estructura el informe ejecutivo final de 7 secciones.'
            : 'Defines our 6-step chained modeling workflow, exact information required per industry (hard data, behavioral proxies & pre-field priors), and the 7-section executive report contract.'
        }
        actions={
          <>
            <button type="button" className="btn-outline" onClick={handleDownloadCsvTemplate}>
              {lang === 'es' ? 'Plantilla CSV Industria' : 'Industry CSV Template'}
            </button>
            <button type="button" className="btn-outline" onClick={handleExportReportMd}>
              {lang === 'es' ? 'Exportar Informe (.md)' : 'Export Report (.md)'}
            </button>
            <button type="button" className="btn-outline" onClick={handleCopyJson}>
              {lang === 'es' ? 'Copiar JSON' : 'Copy JSON'}
            </button>
            <button type="button" className="btn-primary" onClick={handleSendCrm}>
              {lang === 'es' ? 'Sincronizar CRM' : 'Sync to CRM'}
            </button>
          </>
        }
      />

      {/* 4 KPI SUMMARY TILES */}
      <div className="model-kpis-row" style={{ marginBottom: '1.25rem' }}>
        <div className="kpi-tile coral-tile">
          <div className="kpi-tile-lbl">
            01 · {lang === 'es' ? 'PIPELINE METODOLÓGICO' : 'METHODOLOGICAL PIPELINE'}
          </div>
          <div className="kpi-tile-val">{lang === 'es' ? '6 Pasos' : '6 Steps'}</div>
          <div className="kpi-tile-sub">
            {lang === 'es'
              ? '8 motores estocásticos encadenados'
              : '8 chained stochastic engines'}
          </div>
        </div>

        <div className="kpi-tile">
          <div className="kpi-tile-lbl">
            02 · {lang === 'es' ? 'UNIDAD DE TIEMPO ACTIVA' : 'ACTIVE TIME UNIT'}
          </div>
          <div className="kpi-tile-val" style={{ fontSize: '1.15rem', lineHeight: 1.25 }}>
            {clientSpec.timeUnit[lang]}
          </div>
          <div className="kpi-tile-sub">{activeClient.industryLabel[lang]}</div>
        </div>

        <div className="kpi-tile ice-tile">
          <div className="kpi-tile-lbl">
            03 · {lang === 'es' ? 'MADUREZ DE INSUMOS' : 'INPUT READINESS'}
          </div>
          <div className="kpi-tile-val">{readinessPct}%</div>
          <div className="kpi-tile-sub" style={{ color: readinessPct === 100 ? emeraldColor : amberColor }}>
            {checkedCount}/{clientSpec.requirements.length}{' '}
            {lang === 'es' ? 'bloques confirmados · N=' : 'blocks verified · N='}
            {records.length}
          </div>
        </div>

        <div className="kpi-tile">
          <div className="kpi-tile-lbl">
            04 · {lang === 'es' ? 'CONTRATO DE INFORME' : 'REPORT CONTRACT'}
          </div>
          <div className="kpi-tile-val">{lang === 'es' ? '7 Secciones' : '7 Sections'}</div>
          <div className="kpi-tile-sub">
            {lang === 'es'
              ? 'P10/P50/P90 + Riesgos + Campo'
              : 'P10/P50/P90 + Risks + Field Plan'}
          </div>
        </div>
      </div>

      {/* SECTION 01: 6-STEP CHAINED PROCESS PIPELINE */}
      <div className="hud-panel" style={{ marginBottom: '1.25rem' }}>
        <div className="hud-title">
          <span>
            <strong style={{ color: 'var(--coral)', marginRight: '0.45rem' }}>01</strong>
            {lang === 'es'
              ? 'SECUENCIA LÓGICA DE MODELACIÓN EN LA APP (PASOS 1 A 6)'
              : 'SEQUENTIAL MODELING WORKFLOW IN THE APP (STEPS 1 TO 6)'}
          </span>
          <span>{lang === 'es' ? 'SALIDA DE CADA ETAPA PARAMETRIZA LA SIGUIENTE' : 'CHAINED STAGE OUTPUTS'}</span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
            gap: '0.6rem',
            marginBottom: '1.1rem',
          }}
        >
          {pipelineSteps.map((step, idx) => {
            const isSelected = idx === selectedStepIdx;
            return (
              <button
                key={step.stepNum}
                type="button"
                className={`benefit-card ${isSelected ? 'selected' : ''}`}
                style={{
                  padding: '0.75rem 0.8rem',
                  textAlign: 'left',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.25rem',
                }}
                onClick={() => setSelectedStepIdx(idx)}
              >
                <span className="font-mono-tech" style={{ fontSize: '0.64rem', color: 'var(--coral)' }}>
                  {step.orderLabel[lang]}
                </span>
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-white)', lineHeight: 1.25 }}>
                  {step.stepName[lang]}
                </span>
                <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                  {step.models.map((m) => m.label[lang]).join(' · ')}
                </span>
              </button>
            );
          })}
        </div>

        {/* Active Step Detail Card */}
        <div
          style={{
            background: 'var(--bg-inset)',
            border: '1px solid var(--border-hairline)',
            borderRadius: '10px',
            padding: '1.15rem',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: '1.15rem',
          }}
        >
          <div>
            <div className="font-mono-tech" style={{ fontSize: '0.68rem', color: 'var(--coral)', marginBottom: '0.25rem' }}>
              {activeStep.orderLabel[lang]} · {activeStep.phaseTitle[lang].toUpperCase()}
            </div>
            <h3
              className="font-display"
              style={{ fontSize: '1.35rem', color: 'var(--text-white)', marginBottom: '0.6rem' }}
            >
              {activeStep.stepName[lang]}
            </h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-silver)', lineHeight: 1.5, marginBottom: '0.65rem' }}>
              <strong style={{ color: 'var(--text-white)' }}>
                {lang === 'es' ? 'Qué se hace: ' : 'Action: '}
              </strong>
              {activeStep.whatWeDo[lang]}
            </p>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-silver)', lineHeight: 1.5, marginBottom: '0.65rem' }}>
              <strong style={{ color: emeraldColor }}>
                {lang === 'es' ? 'Qué se obtiene: ' : 'Output: '}
              </strong>
              {activeStep.whatWeGet[lang]}
            </p>
            <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
              <strong style={{ color: 'var(--coral)' }}>
                {lang === 'es' ? 'Regla operativa: ' : 'Operational rule: '}
              </strong>
              {activeStep.hygieneRule[lang]}
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '0.9rem' }}>
            <div>
              <div
                className="font-mono-tech"
                style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginBottom: '0.45rem' }}
              >
                {lang === 'es' ? 'INSUMOS CLAVE DE ESTA ETAPA' : 'KEY STAGE INPUTS'}
              </div>
              <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.8rem', color: 'var(--text-silver)', lineHeight: 1.55 }}>
                {activeStep.requiredInputs.map((inp, i) => (
                  <li key={i}>{inp[lang]}</li>
                ))}
              </ul>
              <div
                style={{
                  marginTop: '0.75rem',
                  padding: '0.55rem 0.75rem',
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-hairline)',
                  borderRadius: '6px',
                  fontSize: '0.76rem',
                  color: 'var(--text-silver)',
                }}
              >
                <strong style={{ color: 'var(--text-white)' }}>
                  {lang === 'es' ? 'Decisión que habilita: ' : 'Decision enabled: '}
                </strong>
                {activeStep.enablesDecision[lang]}
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              {activeStep.models.map((mod) => (
                <button
                  key={mod.route + mod.label.es}
                  type="button"
                  className="btn-primary"
                  style={{ padding: '0.48rem 0.85rem', fontSize: '0.68rem' }}
                  onClick={() => onNavigateModel(mod.route)}
                >
                  {lang === 'es' ? `Abrir ${mod.label.es}` : `Open ${mod.label.en}`} →
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 02: INDUSTRY DATA INTAKE MATRIX & READINESS CHECKLIST */}
      <ExpandableCard
        lang={lang}
        style={{ marginBottom: '1.25rem' }}
        modalTitle={
          lang === 'es'
            ? 'Información Requerida por Cliente e Industria'
            : 'Required Information by Client & Industry'
        }
        title={
          <>
            <strong style={{ color: 'var(--coral)', marginRight: '0.45rem' }}>02</strong>
            {lang === 'es'
              ? 'QUÉ INFORMACIÓN NECESITAMOS POR CLIENTE E INDUSTRIA'
              : 'REQUIRED INFORMATION BY CLIENT & INDUSTRY'}
          </>
        }
        badge={lang === 'es' ? 'DATOS DUROS · PROXIES · SUPUESTOS [MÍN, MODA, MÁX]' : 'HARD DATA · PROXIES · PRIORS'}
      >
        {/* Industry Selector Tabs */}
        <div className="profile-switcher" style={{ marginBottom: '1rem' }} role="tablist">
          {INDUSTRY_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={previewIndustry === tab.key}
              className={`profile-btn ${previewIndustry === tab.key ? 'active' : ''}`}
              onClick={() => setPreviewIndustry(tab.key)}
            >
              {lang === 'es' ? tab.es : tab.en}
              {tab.key === activeClient.industry ? (lang === 'es' ? ' (Activo)' : ' (Active)') : ''}
            </button>
          ))}
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.75rem',
            padding: '0.7rem 0.95rem',
            background: 'var(--bg-inset)',
            border: '1px solid var(--border-hairline)',
            borderRadius: '8px',
            marginBottom: '1rem',
            fontSize: '0.78rem',
          }}
        >
          <div>
            <strong style={{ color: 'var(--text-white)' }}>{activeSpec.title[lang]}</strong>
            <span style={{ color: 'var(--text-muted)', marginLeft: '0.65rem' }}>
              {lang === 'es' ? 'Unidad:' : 'Time unit:'} {activeSpec.timeUnit[lang]} ·{' '}
              {lang === 'es' ? 'Foco:' : 'Focus:'} {activeSpec.criticalMetrics[lang]} ·{' '}
              <strong style={{ color: parameterSummary.readinessPct >= 75 ? emeraldColor : 'var(--coral)' }}>
                {lang === 'es'
                  ? `Checklist Parámetros: ${parameterSummary.verifiedCount}/${parameterSummary.totalCount} (${parameterSummary.readinessPct}%)`
                  : `Parameters Checklist: ${parameterSummary.verifiedCount}/${parameterSummary.totalCount} (${parameterSummary.readinessPct}%)`}
              </strong>
            </span>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-primary"
              style={{ padding: '0.38rem 0.78rem', fontSize: '0.66rem' }}
              onClick={() => onNavigateModel('parameters')}
            >
              {lang === 'es' ? 'Abrir Parámetros y Variables →' : 'Open Parameters & Variables →'}
            </button>
            <button
              type="button"
              className="btn-outline"
              style={{ padding: '0.38rem 0.72rem', fontSize: '0.66rem' }}
              onClick={handleDownloadCsvTemplate}
            >
              {lang === 'es' ? 'Descargar CSV Ejemplo' : 'Download Sample CSV'}
            </button>
            <button
              type="button"
              className="btn-outline"
              style={{ padding: '0.38rem 0.72rem', fontSize: '0.66rem' }}
              onClick={() => onNavigateModel('data')}
            >
              {lang === 'es' ? 'Ir a Carga de Datos' : 'Go to Data Studio'} →
            </button>
          </div>
        </div>

        <div className="tech-table-wrap">
          <table className="tech-table">
            <thead>
              <tr>
                <SortableTh sortKey="ok" sort={intakeSort} align="center" style={{ width: '44px' }}>
                  OK
                </SortableTh>
                <SortableTh sortKey="tier" sort={intakeSort}>
                  {lang === 'es' ? 'Tipo de Insumo' : 'Input Tier'}
                </SortableTh>
                <SortableTh sortKey="field" sort={intakeSort}>
                  {lang === 'es' ? 'Información Requerida' : 'Required Data'}
                </SortableTh>
                <SortableTh sortKey="source" sort={intakeSort}>
                  {lang === 'es' ? 'Sistema / Fuente' : 'Source System'}
                </SortableTh>
                <SortableTh sortKey="models" sort={intakeSort}>
                  {lang === 'es' ? 'Modelos que Alimenta' : 'Feeds Models'}
                </SortableTh>
                <SortableTh sortKey="fallback" sort={intakeSort}>
                  {lang === 'es' ? 'Respaldo Pre-Campo' : 'Pre-Field Fallback'}
                </SortableTh>
              </tr>
            </thead>
            <tbody>
              {intakePag.pageItems.map((req) => {
                const isSameIndustry = previewIndustry === activeClient.industry;
                const isChecked = isSameIndustry && checkedForClient.includes(req.id);
                const tierColor =
                  req.category === 'hard_data'
                    ? emeraldColor
                    : req.category === 'behavioral_proxy'
                    ? amberColor
                    : 'var(--coral)';
                return (
                  <tr key={req.id}>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        disabled={!isSameIndustry}
                        aria-label={req.fieldName[lang]}
                        title={
                          isSameIndustry
                            ? lang === 'es'
                              ? 'Marcar insumo disponible para este cliente'
                              : 'Mark input available for active client'
                            : lang === 'es'
                            ? 'Solo editable en la industria del cliente activo'
                            : 'Editable for active client industry only'
                        }
                        onChange={() => onToggleIntakeItem(activeClient.id, req.id)}
                        style={{ accentColor: 'var(--coral)', cursor: isSameIndustry ? 'pointer' : 'not-allowed' }}
                      />
                    </td>
                    <td className="font-mono-tech" style={{ fontSize: '0.68rem', color: tierColor, fontWeight: 700 }}>
                      {req.categoryLabel[lang]}
                    </td>
                    <td style={{ fontWeight: 600 }}>{req.fieldName[lang]}</td>
                    <td style={{ color: 'var(--text-silver)' }}>{req.sourceSystem[lang]}</td>
                    <td className="font-mono-tech" style={{ fontSize: '0.68rem', color: 'var(--text-silver)' }}>
                      {req.feedsModels[lang]}
                    </td>
                    <td style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                      {req.assumptionFallback[lang]}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <TablePagination
          lang={lang}
          page={intakePag.page}
          pageSize={intakePag.pageSize}
          totalItems={intakePag.totalItems}
          totalPages={intakePag.totalPages}
          startIndex={intakePag.startIndex}
          endIndex={intakePag.endIndex}
          onPageChange={intakePag.setPage}
          onPageSizeChange={intakePag.setPageSize}
          pageSizeOptions={[5, 10]}
          itemLabel={{ es: 'insumos', en: 'inputs' }}
        />
      </ExpandableCard>

      {/* SECTION 03: 7-SECTION EXECUTIVE REPORT STRUCTURE + CRM BRIDGE */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
          gap: '1.25rem',
        }}
      >
        <ExpandableCard
          lang={lang}
          className="col-span-12 lg:col-span-7"
          modalTitle={
            lang === 'es'
              ? 'Estructura del Informe Detallado de Resultados (7 Secciones)'
              : 'Executive Results Report Structure (7 Sections)'
          }
          title={
            <>
              <strong style={{ color: 'var(--coral)', marginRight: '0.45rem' }}>03</strong>
              {lang === 'es'
                ? 'ESTRUCTURA DEL INFORME DETALLADO DE RESULTADOS (7 SECCIONES)'
                : 'EXECUTIVE RESULTS REPORT STRUCTURE (7 SECTIONS)'}
            </>
          }
          badge={
            <button
              type="button"
              className="btn-outline"
              style={{ padding: '0.28rem 0.65rem', fontSize: '0.64rem' }}
              onClick={handleExportReportMd}
            >
              {lang === 'es' ? 'Descargar .MD' : 'Download .MD'}
            </button>
          }
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              gap: '0.45rem',
              marginBottom: '0.9rem',
            }}
          >
            {reportSections.map((sec, idx) => (
              <button
                key={sec.num}
                type="button"
                className={`benefit-card ${selectedReportIdx === idx ? 'selected' : ''}`}
                style={{ padding: '0.55rem 0.65rem', textAlign: 'left' }}
                onClick={() => setSelectedReportIdx(idx)}
              >
                <div className="font-mono-tech" style={{ fontSize: '0.62rem', color: 'var(--coral)' }}>
                  {lang === 'es' ? `SECCIÓN ${sec.num}` : `SECTION ${sec.num}`}
                </div>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-white)', lineHeight: 1.25 }}>
                  {sec.title[lang]}
                </div>
              </button>
            ))}
          </div>

          {reportSections[selectedReportIdx] && (
            <div
              style={{
                background: 'var(--bg-inset)',
                border: '1px solid var(--border-hairline)',
                borderRadius: '8px',
                padding: '0.95rem 1.05rem',
              }}
            >
              <div className="font-mono-tech" style={{ fontSize: '0.66rem', color: 'var(--coral)' }}>
                {lang === 'es'
                  ? `SECCIÓN ${reportSections[selectedReportIdx].num} DEL ENTREGABLE`
                  : `DELIVERABLE SECTION ${reportSections[selectedReportIdx].num}`}
              </div>
              <h4
                className="font-display"
                style={{ fontSize: '1.25rem', color: 'var(--text-white)', margin: '0.25rem 0 0.45rem' }}
              >
                {reportSections[selectedReportIdx].title[lang]}
              </h4>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-silver)', lineHeight: 1.5, marginBottom: '0.6rem' }}>
                {reportSections[selectedReportIdx].purpose[lang]}
              </p>
              <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                {reportSections[selectedReportIdx].bullets.map((b, i) => (
                  <li key={i}>{b[lang]}</li>
                ))}
              </ul>
            </div>
          )}
        </ExpandableCard>

        {/* 04 CRM / CONTROL DE GESTIÓN CONTRACT */}
        <ExpandableCard
          lang={lang}
          className="col-span-12 lg:col-span-5"
          modalTitle={lang === 'es' ? 'Contrato CRM y Gobernanza' : 'CRM & Governance Contract'}
          title={
            <>
              <strong style={{ color: 'var(--coral)', marginRight: '0.45rem' }}>04</strong>
              {lang === 'es' ? 'CONTRATO CRM Y GOBERNANZA' : 'CRM & GOVERNANCE CONTRACT'}
            </>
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
              gap: '0.5rem',
              padding: '0.6rem 0.85rem',
              background: 'var(--bg-inset)',
              border: '1px solid rgba(255,75,62,0.4)',
              borderRadius: '8px',
              fontSize: '0.7rem',
              marginBottom: '0.75rem',
            }}
          >
            <span>
              {lang === 'es' ? 'Estado:' : 'Status:'}{' '}
              <strong style={{ color: crmStatusMsg ? emeraldColor : 'var(--coral)' }}>
                {crmStatusMsg ||
                  (lang === 'es' ? 'Listo para sincronizar' : 'Ready to sync')}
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
              fontSize: '0.68rem',
              color: 'var(--text-silver)',
              maxHeight: '220px',
              overflow: 'auto',
              margin: 0,
            }}
          >
            {JSON.stringify(latestCrmPayload, null, 2)}
          </pre>
        </ExpandableCard>
      </div>

      <SimulationDiagnosis
        lang={lang}
        modelName={lang === 'es' ? 'Arquitectura de Proceso (6 Pasos)' : 'Process Architecture (6 Steps)'}
        verdictLabel={
          readinessPct >= 75
            ? lang === 'es'
              ? `PIPELINE LISTO (${readinessPct}% INSUMOS)`
              : `PIPELINE READY (${readinessPct}% INTAKE)`
            : lang === 'es'
            ? `OPERANDO CON SUPUESTOS PRE-CAMPO (${readinessPct}%)`
            : `PRE-FIELD ASSUMPTION MODE (${readinessPct}%)`
        }
        verdictTone={readinessPct >= 75 ? 'emerald' : 'coral'}
        executiveSummary={
          lang === 'es'
            ? `El encadenamiento metodológico para ${activeClient.clientName.split('·')[0].trim()} cubre 6 pasos secuenciales sobre unidad temporal "${clientSpec.timeUnit.es}" (universo N=${activeClient.activeUsers.toLocaleString()}) con ${readinessPct}% de insumos confirmados (${checkedCount}/${clientSpec.requirements.length}) y muestra n=${records.length.toLocaleString()}.`
            : `The 6-step modeling workflow for ${activeClient.clientName.split('·')[0].trim()} runs on "${clientSpec.timeUnit.en}" granularity (population N=${activeClient.activeUsers.toLocaleString()}) with ${readinessPct}% verified inputs and sample n=${records.length.toLocaleString()}.`
        }
        assumptions={[
          {
            label: lang === 'es' ? 'Industria / Unidad Temporal' : 'Industry / Time Unit',
            value: `${activeClient.industryLabel[lang]} · ${clientSpec.timeUnit[lang]}`,
          },
          {
            label: lang === 'es' ? 'Etapa Activa en Revisión' : 'Active Stage Selected',
            value: `${activeStep.orderLabel[lang]} · ${activeStep.stepName[lang]}`,
          },
          {
            label: lang === 'es' ? 'Contrato Entregable' : 'Report Contract',
            value: `${reportSections.length} ${lang === 'es' ? 'secciones' : 'sections'}`,
          },
          {
            label: lang === 'es' ? 'Población / Muestra' : 'Population / Sample',
            value: `N=${activeClient.activeUsers.toLocaleString()} · n=${records.length.toLocaleString()}`,
          },
        ]}
        resultsSummary={[
          {
            label: lang === 'es' ? 'Madurez de Insumos Cliente' : 'Client Input Readiness',
            value: `${readinessPct}% (${checkedCount}/${clientSpec.requirements.length})`,
            tone: readinessPct >= 75 ? 'emerald' : 'coral',
          },
          {
            label: lang === 'es' ? 'Cobertura de Motores' : 'Model Chain Coverage',
            value: lang === 'es' ? '10 modelos integrados' : '10 chained models',
            tone: 'emerald',
          },
          {
            label: lang === 'es' ? 'Bloques Pendientes' : 'Pending Intake Blocks',
            value: `${clientSpec.requirements.length - checkedCount}`,
            tone: clientSpec.requirements.length - checkedCount > 2 ? 'coral' : 'neutral',
          },
          {
            label: lang === 'es' ? 'Formato Salida CRM' : 'CRM Sync Contract',
            value: '46y2/control_de_proyectos',
          },
        ]}
        risks={[
          {
            title:
              lang === 'es'
                ? 'Ruptura de secuencia entre adopción y capacidad'
                : 'Sequencing gap between demand and capacity',
            detail:
              lang === 'es'
                ? 'Aprobar paquetes en Beneficios o Monte Carlo sin pasar por Elección Discreta (Paso 4) y Colas (Paso 5) introduce sobre-optimismo en adopción.'
                : 'Approving Benefit or Monte Carlo budgets without Logit (Step 4) and Queueing (Step 5) inflates projected ROI.',
            severity: 'ALTO',
          },
          {
            title:
              lang === 'es'
                ? 'Dependencia de priors antes del trabajo de campo'
                : 'Dependence on triangular priors prior to fieldwork',
            detail:
              lang === 'es'
                ? `Los ${clientSpec.requirements.length - checkedCount} bloques aún sin marcar dependen de rangos [Mín, Moda, Máx] hasta cargar los registros reales.`
                : `${clientSpec.requirements.length - checkedCount} unchecked data blocks rely on fallback ranges until field survey upload.`,
            severity: readinessPct < 60 ? 'ALTO' : 'MEDIO',
          },
        ]}
        proposals={[
          {
            action:
              lang === 'es'
                ? 'Ejecutar los 6 pasos y consolidar en Análisis General'
                : 'Run Steps 1–6 and review General Analysis',
            impact:
              lang === 'es'
                ? 'Centraliza automáticamente la coherencia numérica entre supervivencia, adopción, colas, Monte Carlo y EBITDA en un único informe ejecutivo.'
                : 'Consolidates cross-model consistency into a single boardroom deliverable.',
            tag: lang === 'es' ? 'INFORME FINAL' : 'FINAL REPORT',
          },
          {
            action:
              lang === 'es'
                ? 'Exportar plantilla CSV de industria al cliente'
                : 'Send industry CSV template to client',
            impact:
              lang === 'es'
                ? 'Estandariza la extracción desde ERP/CRM para recalibrar toda la suite en un clic.'
                : 'Standardizes ERP/CRM extraction for one-click cross-model calibration.',
            tag: lang === 'es' ? 'ONBOARDING' : 'ONBOARDING',
          },
        ]}
        onOpenGeneralReport={onOpenGeneralReport}
      />
    </div>
  );
}
