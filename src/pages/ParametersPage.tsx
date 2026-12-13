import {
  CheckCircle2,
  Download,
  HelpCircle,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { ExpandableCard } from '../components/ExpandableCard';
import { computeSamplingStats } from '../components/PopulationModeler';
import { ReportHeader } from '../components/ReportHeader';
import { SimulationDiagnosis } from '../components/SimulationDiagnosis';
import { SortableTh, useTableSort } from '../components/TablePagination';
import {
  type BenefitLever,
  type ClientDatasetProfile,
  type ClientSegment,
  clientPresets,
  computeDefaultSampleSize,
  generateSyntheticDataset,
  type Language,
  type ParameterChecklistEntry,
  type ParameterProvenance,
  type SyntheticRecord,
} from '../data/advisoryData';
import {
  buildFoundationPackageFromChecklist,
  buildInitialChecklistState,
  PARAMETER_DOMAINS,
  PARAMETER_FIELDS,
  type ParameterDomainId,
  type ParameterFieldSpec,
  summarizeParameterChecklist,
} from '../data/parameterChecklistSchema';

interface ParametersPageProps {
  lang: Language;
  activeClient: ClientDatasetProfile;
  records: SyntheticRecord[];
  onImportPackage: (rawJson: unknown, sourceFileName?: string) => string[];
  onOpenDataStudio: () => void;
  onOpenGeneralReport: () => void;
}

type ProvenanceFilter = 'all' | ParameterProvenance;

function normalizeSegmentShares(segments: ClientSegment[]): ClientSegment[] {
  if (segments.length === 0) return segments;
  const total = segments.reduce((s, seg) => s + Math.max(0, Number(seg.sharePct) || 0), 0);
  if (total <= 0) {
    const eq = Math.floor(100 / segments.length);
    return segments.map((seg, i) => ({
      ...seg,
      sharePct: i === 0 ? 100 - eq * (segments.length - 1) : eq,
    }));
  }
  const exact = segments.map((seg) => (Math.max(0, Number(seg.sharePct) || 0) / total) * 100);
  const floors = exact.map((v) => Math.floor(v));
  const rem = 100 - floors.reduce((a, b) => a + b, 0);
  const order = exact
    .map((v, idx) => ({ idx, frac: v - floors[idx] }))
    .sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < rem; i++) {
    floors[order[i % order.length].idx] += 1;
  }
  return segments.map((seg, idx) => ({ ...seg, sharePct: floors[idx] }));
}

export function ParametersPage({
  lang,
  activeClient,
  records,
  onImportPackage,
  onOpenDataStudio,
  onOpenGeneralReport,
}: ParametersPageProps) {
  const [values, setValues] = useState<Record<string, number | string>>(
    () => buildInitialChecklistState(activeClient, records.length).values
  );
  const [meta, setMeta] = useState<Record<string, ParameterChecklistEntry>>(
    () => buildInitialChecklistState(activeClient, records.length).meta
  );
  const [segmentsDraft, setSegmentsDraft] = useState<ClientSegment[]>(() =>
    activeClient.segments.map((s) => ({ ...s, name: { ...s.name }, primaryDriver: { ...s.primaryDriver }, surveyProbe: { ...s.surveyProbe } }))
  );
  const [benefitsDraft, setBenefitsDraft] = useState<BenefitLever[]>(() =>
    activeClient.benefits.map((b) => ({ ...b, name: { ...b.name }, category: { ...b.category } }))
  );
  const [benefitAdoptionDraft, setBenefitAdoptionDraft] = useState<number>(
    () => activeClient.importedModels?.benefits?.adoptionRate ?? 68
  );
  const [activeDomain, setActiveDomain] = useState<'all' | ParameterDomainId>('all');
  const [provenanceFilter, setProvenanceFilter] = useState<ProvenanceFilter>('all');
  const [packageLabel, setPackageLabel] = useState<string>('');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [feedbackBanner, setFeedbackBanner] = useState<string>('');

  useEffect(() => {
    const init = buildInitialChecklistState(activeClient, records.length);
    setValues(init.values);
    setMeta(init.meta);
    setSegmentsDraft(
      activeClient.segments.map((s) => ({
        ...s,
        name: { ...s.name },
        primaryDriver: { ...s.primaryDriver },
        surveyProbe: { ...s.surveyProbe },
      }))
    );
    setBenefitsDraft(
      activeClient.benefits.map((b) => ({
        ...b,
        name: { ...b.name },
        category: { ...b.category },
      }))
    );
    setBenefitAdoptionDraft(activeClient.importedModels?.benefits?.adoptionRate ?? 68);
    setHasUnsavedChanges(false);
  }, [activeClient, records.length]);

  const showFeedback = (msg: string) => {
    setFeedbackBanner(msg);
  };

  const summary = useMemo(() => summarizeParameterChecklist(meta), [meta]);
  const draftPopulationN = Math.max(100, Number(values.activeUsers) || activeClient.activeUsers);
  const draftRetentionPct = Math.min(99, Math.max(20, Number(values.baseRetentionPct) || activeClient.baseRetentionPct));
  const draftSampleN = Math.max(30, Math.round(Number(values.sampleN) || records.length));
  const samplingStats = useMemo(
    () => computeSamplingStats(draftSampleN, draftPopulationN),
    [draftSampleN, draftPopulationN]
  );

  const segmentWeightSum = useMemo(
    () => segmentsDraft.reduce((s, seg) => s + (Number(seg.sharePct) || 0), 0),
    [segmentsDraft]
  );

  const handleFieldValueChange = (field: ParameterFieldSpec, raw: string) => {
    const parsed = field.inputType === 'number' ? Number(raw) : raw;
    setValues((prev) => ({ ...prev, [field.key]: Number.isFinite(parsed as number) ? parsed : raw }));
    setMeta((prev) => ({
      ...prev,
      [field.key]: {
        verified: true,
        source: prev[field.key]?.source === 'pending' ? 'client_hard' : (prev[field.key]?.source || 'client_hard'),
      },
    }));
    setHasUnsavedChanges(true);
  };

  const handleToggleVerified = (key: string) => {
    setMeta((prev) => {
      const cur = prev[key] || { verified: false, source: 'pending' as ParameterProvenance };
      return {
        ...prev,
        [key]: { ...cur, verified: !cur.verified },
      };
    });
    setHasUnsavedChanges(true);
  };

  const handleSourceChange = (key: string, nextSource: ParameterProvenance) => {
    setMeta((prev) => ({
      ...prev,
      [key]: {
        verified: nextSource !== 'pending',
        source: nextSource,
      },
    }));
    setHasUnsavedChanges(true);
  };

  const handleProposeField = (field: ParameterFieldSpec) => {
    const proposal = field.proposeValue(activeClient, draftPopulationN, draftRetentionPct);
    setValues((prev) => ({ ...prev, [field.key]: proposal.value }));
    setMeta((prev) => ({
      ...prev,
      [field.key]: {
        verified: true,
        source: 'system_proposed',
      },
    }));
    setHasUnsavedChanges(true);
    showFeedback(
      lang === 'es'
        ? `Propuesta aplicada en "${field.label.es}": ${proposal.value} ${field.unit} (${proposal.rationale.es})`
        : `Proposed value applied to "${field.label.en}": ${proposal.value} ${field.unit} (${proposal.rationale.en})`
    );
  };

  const handleProposeAllMissing = () => {
    let proposedCount = 0;
    const nextValues = { ...values };
    const nextMeta = { ...meta };
    const popN = Math.max(100, Number(nextValues.activeUsers) || activeClient.activeUsers);
    const retPct = Math.min(99, Math.max(20, Number(nextValues.baseRetentionPct) || activeClient.baseRetentionPct));

    PARAMETER_FIELDS.forEach((field) => {
      const entry = nextMeta[field.key];
      if (!entry || !entry.verified || entry.source === 'pending') {
        const proposal = field.proposeValue(activeClient, popN, retPct);
        nextValues[field.key] = proposal.value;
        nextMeta[field.key] = { verified: true, source: 'system_proposed' };
        proposedCount += 1;
      }
    });

    if (!nextMeta['__segments__']?.verified) {
      nextMeta['__segments__'] = { verified: true, source: 'system_proposed' };
      proposedCount += 1;
    }
    if (!nextMeta['__benefits__']?.verified) {
      nextMeta['__benefits__'] = { verified: true, source: 'system_proposed' };
      proposedCount += 1;
    }

    setValues(nextValues);
    setMeta(nextMeta);
    setHasUnsavedChanges(true);
    showFeedback(
      proposedCount > 0
        ? lang === 'es'
          ? `✓ El sistema propuso valores de línea base calibrados para ${proposedCount} variable(s) pendiente(s).`
          : `✓ System proposed calibrated baseline values for ${proposedCount} pending item(s).`
        : lang === 'es'
        ? 'Todas las variables del checklist ya estaban verificadas. Puedes usar "Proponer" en cualquier fila puntual.'
        : 'All checklist variables are already verified. You can still click "Propose" on any individual row.'
    );
  };

  const handleResetToBaseline = () => {
    const init = buildInitialChecklistState(activeClient, computeDefaultSampleSize(activeClient.activeUsers, 3));
    setValues(init.values);
    setMeta(init.meta);
    setSegmentsDraft(activeClient.segments.map((s) => ({ ...s, name: { ...s.name }, primaryDriver: { ...s.primaryDriver }, surveyProbe: { ...s.surveyProbe } })));
    setBenefitsDraft(activeClient.benefits.map((b) => ({ ...b, name: { ...b.name }, category: { ...b.category } })));
    setBenefitAdoptionDraft(activeClient.importedModels?.benefits?.adoptionRate ?? 68);
    setHasUnsavedChanges(false);
    showFeedback(
      lang === 'es'
        ? 'Checklist restablecido a la línea base actual del cliente.'
        : 'Checklist restored to the active client baseline.'
    );
  };

  const buildCurrentPackage = () => {
    const normalizedSegs = normalizeSegmentShares(segmentsDraft);
    const targetPop = Math.max(100, Math.round(Number(values.activeUsers) || activeClient.activeUsers));
    const targetArpu = Math.max(10, Math.round(Number(values.annualArpuUsd) || activeClient.annualArpuUsd));
    const targetRet = +Math.min(99, Math.max(20, Number(values.baseRetentionPct) || activeClient.baseRetentionPct)).toFixed(1);
    const targetVol = +Math.min(35, Math.max(4, Number(values.volatilityPct) || activeClient.volatilityPct)).toFixed(1);
    const targetN = Math.max(30, Math.min(9604, Math.round(Number(values.sampleN) || computeDefaultSampleSize(targetPop, 3))));

    const syntheticProfile: ClientDatasetProfile = {
      ...activeClient,
      activeUsers: targetPop,
      annualArpuUsd: targetArpu,
      baseRetentionPct: targetRet,
      volatilityPct: targetVol,
      segments: normalizedSegs,
      benefits: benefitsDraft,
    };
    const nextRecords = generateSyntheticDataset(syntheticProfile, targetN);

    return {
      normalizedSegs,
      pkg: buildFoundationPackageFromChecklist({
        client: activeClient,
        values,
        meta,
        segments: normalizedSegs,
        benefits: benefitsDraft,
        benefitAdoptionRate: benefitAdoptionDraft,
        records: nextRecords,
        lang,
        packageLabel,
      }),
    };
  };

  const handleInjectIntoModels = () => {
    const { normalizedSegs, pkg } = buildCurrentPackage();
    setSegmentsDraft(normalizedSegs);
    const modules = onImportPackage(pkg, `${activeClient.id}_fundamentos.json`);
    setHasUnsavedChanges(false);
    showFeedback(
      lang === 'es'
        ? `✓ Fundamentos inyectados en vivo (${modules.length} módulos · N=${pkg.client_profile.activeUsers.toLocaleString()} · Muestra n=${pkg.dataset_registros.length.toLocaleString()}). Todos los simuladores ya operan con esta base.`
        : `✓ Foundations injected live (${modules.length} modules · N=${pkg.client_profile.activeUsers.toLocaleString()} · Sample n=${pkg.dataset_registros.length.toLocaleString()}). All simulators now run on this baseline.`
    );
  };

  const handleDownloadJson = () => {
    const { pkg } = buildCurrentPackage();
    const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeTag = (packageLabel || `${activeClient.id}_parametros_fundamentos`)
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_');
    a.download = `${safeTag}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showFeedback(
      lang === 'es'
        ? `✓ JSON descargado (${safeTag}.json) con checklist de orígenes, guía de auditoría AI y fundamentos completos de los 10 modelos.`
        : `✓ JSON downloaded (${safeTag}.json) with provenance checklist, AI audit brief & full 10-model foundations.`
    );
  };

  const handleUploadJson = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        const modules = onImportPackage(parsed, file.name);
        setHasUnsavedChanges(false);
        showFeedback(
          lang === 'es'
            ? `✓ JSON "${file.name}" cargado e inyectado en el checklist y ${modules.length} módulos (${modules.join(', ')}).`
            : `✓ JSON "${file.name}" loaded and injected into checklist and ${modules.length} modules (${modules.join(', ')}).`
        );
      } catch {
        showFeedback(
          lang === 'es'
            ? 'Error: el archivo seleccionado no es un JSON válido.'
            : 'Error: selected file is not valid JSON.'
        );
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Segment editor handlers
  const handleSegmentEdit = <K extends keyof ClientSegment>(
    idx: number,
    key: K,
    val: ClientSegment[K]
  ) => {
    setSegmentsDraft((prev) => prev.map((s, i) => (i === idx ? { ...s, [key]: val } : s)));
    setMeta((prev) => ({
      ...prev,
      __segments__: { verified: true, source: prev.__segments__?.source === 'pending' ? 'client_hard' : (prev.__segments__?.source || 'client_hard') },
    }));
    setHasUnsavedChanges(true);
  };

  const handleAddSegment = () => {
    const n = segmentsDraft.length + 1;
    setSegmentsDraft((prev) => [
      ...prev,
      {
        id: `seg-custom-${Date.now()}`,
        name: { es: `Nuevo Segmento ${n}`, en: `New Segment ${n}` },
        sharePct: 10,
        arpuAnnual: Number(values.annualArpuUsd) || activeClient.annualArpuUsd,
        baseChurnPct: +(100 - draftRetentionPct).toFixed(1),
        belongingScore: 60,
        priceSensitivity: 60,
        engagementScore: 65,
        primaryDriver: { es: 'Definir driver en levantamiento cualitativo', en: 'Define driver in qualitative research' },
        surveyProbe: { es: 'Validar propuesta de valor en focus group', en: 'Validate value proposition in focus group' },
      },
    ]);
    setHasUnsavedChanges(true);
  };

  const handleProposeSegments = () => {
    const preset = clientPresets.find((c) => c.industry === activeClient.industry) || activeClient;
    setSegmentsDraft(
      preset.segments.map((s) => ({
        ...s,
        name: { ...s.name },
        primaryDriver: { ...s.primaryDriver },
        surveyProbe: { ...s.surveyProbe },
      }))
    );
    setMeta((prev) => ({ ...prev, __segments__: { verified: true, source: 'system_proposed' } }));
    setHasUnsavedChanges(true);
    showFeedback(
      lang === 'es'
        ? `✓ Segmentos y pesos propuestos según línea base de industria (${preset.segments.length} segmentos).`
        : `✓ Segments & weights proposed from industry baseline (${preset.segments.length} segments).`
    );
  };

  // Benefit editor handlers
  const handleBenefitEdit = <K extends keyof BenefitLever>(
    idx: number,
    key: K,
    val: BenefitLever[K]
  ) => {
    setBenefitsDraft((prev) => prev.map((b, i) => (i === idx ? { ...b, [key]: val } : b)));
    setMeta((prev) => ({
      ...prev,
      __benefits__: { verified: true, source: prev.__benefits__?.source === 'pending' ? 'client_hard' : (prev.__benefits__?.source || 'client_hard') },
    }));
    setHasUnsavedChanges(true);
  };

  const handleAddBenefit = () => {
    const n = benefitsDraft.length + 1;
    setBenefitsDraft((prev) => [
      ...prev,
      {
        id: `ben-custom-${Date.now()}`,
        name: { es: `Nuevo Beneficio ${n}`, en: `New Benefit ${n}` },
        category: { es: 'Retención', en: 'Retention' },
        costPerUserMonthly: 4,
        retentionLiftPts: 1.5,
        enrollmentLiftPts: 1.0,
        churnReductionPts: 1.5,
        belongingLiftPts: 4,
        defaultActive: true,
      },
    ]);
    setHasUnsavedChanges(true);
  };

  const handleProposeBenefits = () => {
    const preset = clientPresets.find((c) => c.industry === activeClient.industry) || activeClient;
    setBenefitsDraft(preset.benefits.map((b) => ({ ...b, name: { ...b.name }, category: { ...b.category } })));
    setMeta((prev) => ({ ...prev, __benefits__: { verified: true, source: 'system_proposed' } }));
    setHasUnsavedChanges(true);
    showFeedback(
      lang === 'es'
        ? `✓ Catálogo de ${preset.benefits.length} beneficios propuesto según línea base sectorial.`
        : `✓ ${preset.benefits.length}-benefit catalog proposed from industry baseline.`
    );
  };

  const provenanceLabel = (src: ParameterProvenance) => {
    if (lang === 'es') {
      if (src === 'client_hard') return 'Dato Cliente';
      if (src === 'open_source') return 'Fuente Abierta';
      if (src === 'system_proposed') return 'Propuesto Sistema';
      return 'Pendiente';
    }
    if (src === 'client_hard') return 'Client Hard Data';
    if (src === 'open_source') return 'Open Source';
    if (src === 'system_proposed') return 'System Proposed';
    return 'Pending';
  };

  const provenanceColor = (src: ParameterProvenance) => {
    if (src === 'client_hard') return '#10B981';
    if (src === 'open_source') return '#38BDF8';
    if (src === 'system_proposed') return '#F5B942';
    return 'var(--coral)';
  };

  const visibleDomains = PARAMETER_DOMAINS.filter(
    (d) => activeDomain === 'all' || d.id === activeDomain
  );

  // Sortable scalar rows helper for flat/filtered view
  const scalarFieldsAll = useMemo(
    () =>
      PARAMETER_FIELDS.filter((f) => {
        if (provenanceFilter === 'all') return true;
        const src = meta[f.key]?.source ?? f.defaultSourceIfUnset;
        return src === provenanceFilter;
      }),
    [meta, provenanceFilter]
  );

  const scalarSortAccessors = useMemo(
    () => ({
      verified: (f: ParameterFieldSpec) => (meta[f.key]?.verified ? 1 : 0),
      label: (f: ParameterFieldSpec) => f.label[lang],
      source: (f: ParameterFieldSpec) => meta[f.key]?.source ?? f.defaultSourceIfUnset,
      value: (f: ParameterFieldSpec) => values[f.key] ?? 0,
      models: (f: ParameterFieldSpec) => f.feedsModels[lang],
    }),
    [meta, values, lang]
  );

  const { sortedItems: sortedScalarFields, sort: scalarSort } = useTableSort(
    scalarFieldsAll,
    scalarSortAccessors,
    `${activeClient.id}-${activeDomain}-${provenanceFilter}`
  );

  const shortClient = activeClient.clientName.split('·')[0].split('—')[0].trim();

  return (
    <div className="site-container">
      <ReportHeader
        eyebrow={
          lang === 'es'
            ? 'FASE 00 · CHECKLIST MAESTRA DE FUNDAMENTOS & CALIBRACIÓN'
            : 'PHASE 00 · MASTER FOUNDATIONS CHECKLIST & CALIBRATION'
        }
        title={`${lang === 'es' ? 'PARÁMETROS Y VARIABLES' : 'PARAMETERS & VARIABLES'} · ${shortClient}`}
        description={
          lang === 'es'
            ? `Pauta única consolidada (sin duplicados) para verificar, proponer e inyectar los fundamentos de población, segmentos, beneficios, cohortes, colas y caso financiero en los 10 modelos · Universo N=${draftPopulationN.toLocaleString()} · Muestra n=${draftSampleN.toLocaleString()} (±${samplingStats.me95Pct.toFixed(1)}%).`
            : `Single consolidated checklist (zero duplicates) to verify, propose, and inject population, segment, benefit, cohort, queueing, and financial foundations across all 10 models · N=${draftPopulationN.toLocaleString()} · n=${draftSampleN.toLocaleString()} (±${samplingStats.me95Pct.toFixed(1)}%).`
        }
        actions={
          <>
            <label className="btn-outline" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              <Upload size={13} />
              {lang === 'es' ? 'Cargar JSON' : 'Upload JSON'}
              <input type="file" accept=".json" onChange={handleUploadJson} style={{ display: 'none' }} />
            </label>
            <button
              type="button"
              className="btn-outline"
              onClick={handleDownloadJson}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
            >
              <Download size={13} />
              {lang === 'es' ? 'Descargar JSON (Revisión AI)' : 'Download JSON (AI Review)'}
            </button>
            <button
              type="button"
              className="btn-outline"
              onClick={handleProposeAllMissing}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
            >
              <Sparkles size={13} />
              {lang === 'es' ? 'Proponer Faltantes' : 'Propose Missing'}
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={handleInjectIntoModels}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
            >
              <Zap size={13} />
              {lang === 'es' ? 'Inyectar a los Modelos' : 'Inject into Models'}
            </button>
          </>
        }
      />

      {feedbackBanner && (
        <div
          className="font-mono-tech"
          style={{
            fontSize: '0.73rem',
            color: 'var(--text-white)',
            marginBottom: '1rem',
            padding: '0.65rem 0.95rem',
            borderRadius: '8px',
            border: '1px solid rgba(16, 185, 129, 0.45)',
            background: 'rgba(16, 185, 129, 0.1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
          }}
        >
          <span>{feedbackBanner}</span>
          <button
            type="button"
            onClick={() => setFeedbackBanner('')}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              fontSize: '0.72rem',
            }}
          >
            ✕
          </button>
        </div>
      )}

      {/* KPI Readiness Strip */}
      <div className="model-kpis-row">
        <div className="kpi-tile ice-tile">
          <div className="kpi-tile-lbl">
            {lang === 'es' ? 'MADUREZ CHECKLIST' : 'CHECKLIST READINESS'}
          </div>
          <div className="kpi-tile-val">{summary.readinessPct}%</div>
          <div className="kpi-tile-sub">
            {summary.verifiedCount}/{summary.totalCount}{' '}
            {lang === 'es' ? 'fundamentos verificados' : 'foundations verified'}
          </div>
        </div>
        <div className="kpi-tile">
          <div className="kpi-tile-lbl">
            {lang === 'es' ? 'DATO CLIENTE / ABIERTAS' : 'CLIENT / OPEN DATA'}
          </div>
          <div className="kpi-tile-val" style={{ color: '#10B981' }}>
            {summary.clientHardCount + summary.openSourceCount}
          </div>
          <div className="kpi-tile-sub">
            {summary.clientHardCount} {lang === 'es' ? 'cliente' : 'client'} · {summary.openSourceCount}{' '}
            {lang === 'es' ? 'fuente abierta' : 'open source'}
          </div>
        </div>
        <div className="kpi-tile coral-tile">
          <div className="kpi-tile-lbl">
            {lang === 'es' ? 'PROPUESTOS / PENDIENTES' : 'PROPOSED / PENDING'}
          </div>
          <div className="kpi-tile-val">
            {summary.proposedCount} / {summary.pendingCount}
          </div>
          <div className="kpi-tile-sub">
            {lang === 'es'
              ? 'Usa "Proponer" si falta el dato'
              : 'Use "Propose" where data is missing'}
          </div>
        </div>
        <div className="kpi-tile">
          <div className="kpi-tile-lbl">
            {lang === 'es' ? 'POBLACIÓN (N) & MUESTRA (n)' : 'POPULATION (N) & SAMPLE (n)'}
          </div>
          <div className="kpi-tile-val">{draftPopulationN.toLocaleString()}</div>
          <div className="kpi-tile-sub">
            n={draftSampleN.toLocaleString()} · ±{samplingStats.me95Pct.toFixed(1)}% (IC 95%)
          </div>
        </div>
      </div>

      {/* Filter & Governance Toolbar */}
      <div
        className="hud-panel"
        style={{
          marginBottom: '1.15rem',
          padding: '0.8rem 1rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.65rem',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.35rem' }}>
            <span className="font-mono-tech" style={{ fontSize: '0.64rem', color: 'var(--text-muted)', marginRight: '0.2rem' }}>
              {lang === 'es' ? 'BLOQUE:' : 'DOMAIN:'}
            </span>
            <button
              type="button"
              className={`profile-btn ${activeDomain === 'all' ? 'active' : ''}`}
              style={{ padding: '0.32rem 0.65rem', fontSize: '0.67rem' }}
              onClick={() => setActiveDomain('all')}
            >
              {lang === 'es' ? 'Todos (7)' : 'All (7)'}
            </button>
            {PARAMETER_DOMAINS.map((dom) => (
              <button
                key={dom.id}
                type="button"
                className={`profile-btn ${activeDomain === dom.id ? 'active' : ''}`}
                style={{ padding: '0.32rem 0.62rem', fontSize: '0.66rem' }}
                onClick={() => setActiveDomain(dom.id)}
              >
                {dom.code} · {dom.title[lang].split(' ')[0]}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            <input
              type="text"
              className="quant-input"
              value={packageLabel}
              onChange={(e) => setPackageLabel(e.target.value)}
              placeholder={lang === 'es' ? 'Etiqueta versión JSON (ej. v2_post_ai)' : 'JSON version label'}
              style={{ width: '195px', padding: '0.32rem 0.55rem', fontSize: '0.7rem' }}
            />
            <button
              type="button"
              className="btn-outline"
              onClick={handleResetToBaseline}
              style={{ padding: '0.34rem 0.65rem', fontSize: '0.65rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
            >
              <RotateCcw size={12} />
              {lang === 'es' ? 'Línea Base' : 'Reset Baseline'}
            </button>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.5rem',
            paddingTop: '0.45rem',
            borderTop: '1px solid var(--border-hairline)',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.35rem' }}>
            <span className="font-mono-tech" style={{ fontSize: '0.63rem', color: 'var(--text-muted)', marginRight: '0.2rem' }}>
              {lang === 'es' ? 'FILTRAR ORIGEN:' : 'FILTER SOURCE:'}
            </span>
            {(['all', 'client_hard', 'open_source', 'system_proposed', 'pending'] as ProvenanceFilter[]).map((src) => (
              <button
                key={src}
                type="button"
                className={`profile-btn ${provenanceFilter === src ? 'active' : ''}`}
                style={{ padding: '0.26rem 0.56rem', fontSize: '0.64rem' }}
                onClick={() => setProvenanceFilter(src)}
              >
                {src === 'all' ? (lang === 'es' ? 'Todos' : 'All') : provenanceLabel(src)}
              </button>
            ))}
          </div>

          <span className="font-mono-tech" style={{ fontSize: '0.64rem', color: hasUnsavedChanges ? 'var(--coral)' : '#10B981' }}>
            {hasUnsavedChanges
              ? lang === 'es'
                ? '● Cambios pendientes de inyectar a los modelos'
                : '● Uninjected draft edits'
              : lang === 'es'
              ? '✓ Sincronizado con los 10 modelos activos'
              : '✓ Synced with active 10 models'}
          </span>
        </div>
      </div>

      {/* Domain Sections */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
        {visibleDomains.map((domain) => {
          // SPECIAL BLOCK 02: SEGMENTS & RELATIVE WEIGHTS
          if (domain.isTableEditor === 'segments') {
            const segEntry = meta['__segments__'] || { verified: true, source: 'client_hard' as ParameterProvenance };
            if (provenanceFilter !== 'all' && segEntry.source !== provenanceFilter) return null;
            return (
              <ExpandableCard
                key={domain.id}
                lang={lang}
                modalTitle={`${domain.code} · ${domain.title[lang]}`}
                title={
                  <>
                    <strong style={{ color: 'var(--coral)', marginRight: '0.45rem' }}>{domain.code}</strong>
                    {domain.title[lang].toUpperCase()}
                  </>
                }
                badge={
                  <>
                    {segmentsDraft.length} {lang === 'es' ? 'SEGMENTOS' : 'SEGMENTS'} ·{' '}
                    <span style={{ color: segmentWeightSum === 100 ? '#10B981' : 'var(--coral)' }}>
                      Σ {segmentWeightSum}%
                    </span>
                  </>
                }
              >
                <div className="param-block-toolbar">
                  <div className="param-block-meta">
                    <label className="param-check-inline">
                      <input
                        type="checkbox"
                        checked={segEntry.verified}
                        onChange={() => handleToggleVerified('__segments__')}
                        style={{ accentColor: 'var(--coral)' }}
                      />
                      <span>{lang === 'es' ? 'Bloque verificado' : 'Block verified'}</span>
                    </label>
                    <select
                      className="param-source-select"
                      style={{ color: provenanceColor(segEntry.source) }}
                      value={segEntry.source}
                      onChange={(e) => handleSourceChange('__segments__', e.target.value as ParameterProvenance)}
                    >
                      <option value="client_hard">{provenanceLabel('client_hard')}</option>
                      <option value="open_source">{provenanceLabel('open_source')}</option>
                      <option value="system_proposed">{provenanceLabel('system_proposed')}</option>
                      <option value="pending">{provenanceLabel('pending')}</option>
                    </select>
                    <span className="param-block-desc">{domain.subtitle[lang]}</span>
                  </div>
                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                    {segmentWeightSum !== 100 && (
                      <button
                        type="button"
                        className="btn-primary"
                        style={{ padding: '0.28rem 0.6rem', fontSize: '0.64rem' }}
                        onClick={() => {
                          setSegmentsDraft((prev) => normalizeSegmentShares(prev));
                          setHasUnsavedChanges(true);
                        }}
                      >
                        {lang === 'es' ? 'Normalizar a 100%' : 'Normalize to 100%'}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn-outline"
                      style={{ padding: '0.28rem 0.6rem', fontSize: '0.64rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                      onClick={handleProposeSegments}
                    >
                      <Sparkles size={11} />
                      {lang === 'es' ? 'Proponer Base' : 'Propose Base'}
                    </button>
                    <button
                      type="button"
                      className="btn-outline"
                      style={{ padding: '0.28rem 0.6rem', fontSize: '0.64rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                      onClick={handleAddSegment}
                    >
                      <Plus size={11} />
                      {lang === 'es' ? 'Segmento' : 'Segment'}
                    </button>
                  </div>
                </div>

                <div className="tech-table-wrap">
                  <table className="tech-table">
                    <thead>
                      <tr>
                        <th>{lang === 'es' ? 'Segmento Latente' : 'Latent Segment'}</th>
                        <th style={{ textAlign: 'left' }}>{lang === 'es' ? 'Peso (%)' : 'Weight (%)'}</th>
                        <th style={{ textAlign: 'left' }}>ARPU ($)</th>
                        <th style={{ textAlign: 'left' }}>Churn (%)</th>
                        <th style={{ textAlign: 'left' }}>Eng.</th>
                        <th style={{ textAlign: 'left' }}>{lang === 'es' ? 'Pert.' : 'Bel.'}</th>
                        <th style={{ textAlign: 'left' }}>{lang === 'es' ? 'Sens. Precio' : 'Price Sens.'}</th>
                        <th style={{ textAlign: 'center', width: '36px' }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {segmentsDraft.map((seg, idx) => (
                        <tr key={seg.id}>
                          <td>
                            <input
                              type="text"
                              className="param-cell-input param-cell-text"
                              value={seg.name[lang]}
                              onChange={(e) =>
                                handleSegmentEdit(idx, 'name', {
                                  ...seg.name,
                                  [lang]: e.target.value,
                                })
                              }
                            />
                          </td>
                          <td style={{ textAlign: 'left' }}>
                            <input
                              type="number"
                              className="param-cell-input param-cell-num"
                              min={1}
                              max={100}
                              value={seg.sharePct}
                              onChange={(e) => handleSegmentEdit(idx, 'sharePct', Math.max(1, Number(e.target.value) || 0))}
                            />
                          </td>
                          <td style={{ textAlign: 'left' }}>
                            <input
                              type="number"
                              className="param-cell-input param-cell-num"
                              min={10}
                              step={25}
                              value={seg.arpuAnnual}
                              onChange={(e) => handleSegmentEdit(idx, 'arpuAnnual', Math.max(10, Number(e.target.value) || 0))}
                            />
                          </td>
                          <td style={{ textAlign: 'left' }}>
                            <input
                              type="number"
                              className="param-cell-input param-cell-num"
                              min={1}
                              max={90}
                              step={0.5}
                              value={seg.baseChurnPct}
                              onChange={(e) => handleSegmentEdit(idx, 'baseChurnPct', Math.min(90, Math.max(1, Number(e.target.value) || 1)))}
                            />
                          </td>
                          <td style={{ textAlign: 'left' }}>
                            <input
                              type="number"
                              className="param-cell-input param-cell-num"
                              min={5}
                              max={100}
                              value={seg.engagementScore}
                              onChange={(e) => handleSegmentEdit(idx, 'engagementScore', Math.min(100, Math.max(5, Number(e.target.value) || 5)))}
                            />
                          </td>
                          <td style={{ textAlign: 'left' }}>
                            <input
                              type="number"
                              className="param-cell-input param-cell-num"
                              min={5}
                              max={100}
                              value={seg.belongingScore}
                              onChange={(e) => handleSegmentEdit(idx, 'belongingScore', Math.min(100, Math.max(5, Number(e.target.value) || 5)))}
                            />
                          </td>
                          <td style={{ textAlign: 'left' }}>
                            <input
                              type="number"
                              className="param-cell-input param-cell-num"
                              min={5}
                              max={100}
                              value={seg.priceSensitivity}
                              onChange={(e) => handleSegmentEdit(idx, 'priceSensitivity', Math.min(100, Math.max(5, Number(e.target.value) || 5)))}
                            />
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <button
                              type="button"
                              disabled={segmentsDraft.length <= 2}
                              aria-label="Remove segment"
                              onClick={() => {
                                setSegmentsDraft((prev) => prev.filter((_, i) => i !== idx));
                                setHasUnsavedChanges(true);
                              }}
                              style={{
                                background: 'transparent',
                                border: 'none',
                                color: segmentsDraft.length <= 2 ? 'var(--text-muted)' : 'var(--coral)',
                                cursor: segmentsDraft.length <= 2 ? 'not-allowed' : 'pointer',
                                opacity: segmentsDraft.length <= 2 ? 0.35 : 0.85,
                              }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </ExpandableCard>
            );
          }

          // SPECIAL BLOCK 03: BENEFITS / PRODUCTS CATALOG
          if (domain.isTableEditor === 'benefits') {
            const benEntry = meta['__benefits__'] || { verified: true, source: 'system_proposed' as ParameterProvenance };
            if (provenanceFilter !== 'all' && benEntry.source !== provenanceFilter) return null;
            return (
              <ExpandableCard
                key={domain.id}
                lang={lang}
                modalTitle={`${domain.code} · ${domain.title[lang]}`}
                title={
                  <>
                    <strong style={{ color: 'var(--coral)', marginRight: '0.45rem' }}>{domain.code}</strong>
                    {domain.title[lang].toUpperCase()}
                  </>
                }
                badge={`${benefitsDraft.filter((b) => b.defaultActive).length}/${benefitsDraft.length} ${lang === 'es' ? 'ACTIVOS' : 'ACTIVE'} · ADOP. ${benefitAdoptionDraft}%`}
              >
                <div className="param-block-toolbar">
                  <div className="param-block-meta">
                    <label className="param-check-inline">
                      <input
                        type="checkbox"
                        checked={benEntry.verified}
                        onChange={() => handleToggleVerified('__benefits__')}
                        style={{ accentColor: 'var(--coral)' }}
                      />
                      <span>{lang === 'es' ? 'Catálogo verificado' : 'Catalog verified'}</span>
                    </label>
                    <select
                      className="param-source-select"
                      style={{ color: provenanceColor(benEntry.source) }}
                      value={benEntry.source}
                      onChange={(e) => handleSourceChange('__benefits__', e.target.value as ParameterProvenance)}
                    >
                      <option value="client_hard">{provenanceLabel('client_hard')}</option>
                      <option value="open_source">{provenanceLabel('open_source')}</option>
                      <option value="system_proposed">{provenanceLabel('system_proposed')}</option>
                      <option value="pending">{provenanceLabel('pending')}</option>
                    </select>
                    <label className="param-check-inline font-mono-tech">
                      <span>{lang === 'es' ? 'Adopción Obj.:' : 'Target Adoption:'}</span>
                      <input
                        type="number"
                        className="param-cell-input param-cell-num"
                        style={{ width: '58px' }}
                        min={10}
                        max={100}
                        value={benefitAdoptionDraft}
                        onChange={(e) => {
                          setBenefitAdoptionDraft(Math.min(100, Math.max(10, Number(e.target.value) || 10)));
                          setHasUnsavedChanges(true);
                        }}
                      />
                      <span>%</span>
                    </label>
                  </div>
                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn-outline"
                      style={{ padding: '0.28rem 0.6rem', fontSize: '0.64rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                      onClick={handleProposeBenefits}
                    >
                      <Sparkles size={11} />
                      {lang === 'es' ? 'Proponer Catálogo' : 'Propose Catalog'}
                    </button>
                    <button
                      type="button"
                      className="btn-outline"
                      style={{ padding: '0.28rem 0.6rem', fontSize: '0.64rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                      onClick={handleAddBenefit}
                    >
                      <Plus size={11} />
                      {lang === 'es' ? 'Beneficio' : 'Benefit'}
                    </button>
                  </div>
                </div>

                <div className="tech-table-wrap">
                  <table className="tech-table">
                    <thead>
                      <tr>
                        <th style={{ textAlign: 'center', width: '42px' }}>ON</th>
                        <th>{lang === 'es' ? 'Producto / Beneficio' : 'Product / Benefit'}</th>
                        <th style={{ textAlign: 'left' }}>{lang === 'es' ? 'Costo $/m' : 'Cost $/mo'}</th>
                        <th style={{ textAlign: 'left' }}>{lang === 'es' ? 'Ret. (+pp)' : 'Ret. (+pp)'}</th>
                        <th style={{ textAlign: 'left' }}>{lang === 'es' ? 'Matr. (+pp)' : 'Enr. (+pp)'}</th>
                        <th style={{ textAlign: 'left' }}>{lang === 'es' ? 'Churn (-pp)' : 'Churn (-pp)'}</th>
                        <th style={{ textAlign: 'left' }}>{lang === 'es' ? 'Pert. (+pts)' : 'Bel. (+pts)'}</th>
                        <th style={{ textAlign: 'center', width: '36px' }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {benefitsDraft.map((ben, idx) => (
                        <tr key={ben.id}>
                          <td style={{ textAlign: 'center' }}>
                            <input
                              type="checkbox"
                              checked={ben.defaultActive}
                              onChange={() => handleBenefitEdit(idx, 'defaultActive', !ben.defaultActive)}
                              style={{ accentColor: 'var(--coral)', cursor: 'pointer' }}
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              className="param-cell-input param-cell-text"
                              value={ben.name[lang]}
                              onChange={(e) =>
                                handleBenefitEdit(idx, 'name', {
                                  ...ben.name,
                                  [lang]: e.target.value,
                                })
                              }
                            />
                          </td>
                          <td style={{ textAlign: 'left' }}>
                            <input
                              type="number"
                              className="param-cell-input param-cell-num"
                              min={0}
                              step={0.5}
                              value={ben.costPerUserMonthly}
                              onChange={(e) => handleBenefitEdit(idx, 'costPerUserMonthly', Math.max(0, Number(e.target.value) || 0))}
                            />
                          </td>
                          <td style={{ textAlign: 'left' }}>
                            <input
                              type="number"
                              className="param-cell-input param-cell-num"
                              min={0}
                              max={20}
                              step={0.1}
                              value={ben.retentionLiftPts}
                              onChange={(e) => handleBenefitEdit(idx, 'retentionLiftPts', Math.max(0, Number(e.target.value) || 0))}
                            />
                          </td>
                          <td style={{ textAlign: 'left' }}>
                            <input
                              type="number"
                              className="param-cell-input param-cell-num"
                              min={0}
                              max={20}
                              step={0.1}
                              value={ben.enrollmentLiftPts}
                              onChange={(e) => handleBenefitEdit(idx, 'enrollmentLiftPts', Math.max(0, Number(e.target.value) || 0))}
                            />
                          </td>
                          <td style={{ textAlign: 'left' }}>
                            <input
                              type="number"
                              className="param-cell-input param-cell-num"
                              min={0}
                              max={20}
                              step={0.1}
                              value={ben.churnReductionPts}
                              onChange={(e) => handleBenefitEdit(idx, 'churnReductionPts', Math.max(0, Number(e.target.value) || 0))}
                            />
                          </td>
                          <td style={{ textAlign: 'left' }}>
                            <input
                              type="number"
                              className="param-cell-input param-cell-num"
                              min={0}
                              max={30}
                              step={1}
                              value={ben.belongingLiftPts}
                              onChange={(e) => handleBenefitEdit(idx, 'belongingLiftPts', Math.max(0, Number(e.target.value) || 0))}
                            />
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <button
                              type="button"
                              disabled={benefitsDraft.length <= 1}
                              aria-label="Remove benefit"
                              onClick={() => {
                                setBenefitsDraft((prev) => prev.filter((_, i) => i !== idx));
                                setHasUnsavedChanges(true);
                              }}
                              style={{
                                background: 'transparent',
                                border: 'none',
                                color: benefitsDraft.length <= 1 ? 'var(--text-muted)' : 'var(--coral)',
                                cursor: benefitsDraft.length <= 1 ? 'not-allowed' : 'pointer',
                                opacity: benefitsDraft.length <= 1 ? 0.35 : 0.85,
                              }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </ExpandableCard>
            );
          }

          // SCALAR PARAMETER CHECKLIST BLOCKS (01, 04, 05, 06, 07)
          const domainFields = sortedScalarFields.filter((f) => f.domain === domain.id);
          if (domainFields.length === 0) return null;
          const domainVerified = domainFields.filter((f) => meta[f.key]?.verified).length;

          return (
            <ExpandableCard
              key={domain.id}
              lang={lang}
              modalTitle={`${domain.code} · ${domain.title[lang]}`}
              title={
                <>
                  <strong style={{ color: 'var(--coral)', marginRight: '0.45rem' }}>{domain.code}</strong>
                  {domain.title[lang].toUpperCase()}
                </>
              }
              badge={`${domainVerified}/${domainFields.length} OK · ${domain.crmDeliverables[lang].split('·')[0].trim().toUpperCase()}`}
            >
              <div className="param-block-toolbar" style={{ marginBottom: '0.6rem' }}>
                <span className="param-block-desc">{domain.subtitle[lang]}</span>
                <span className="font-mono-tech" style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>
                  CRM: {domain.crmDeliverables[lang]}
                </span>
              </div>

              <div className="tech-table-wrap param-checklist-wrap">
                <table className="tech-table param-checklist-table">
                  <thead>
                    <tr>
                      <SortableTh sortKey="verified" sort={scalarSort} align="center" style={{ width: '40px' }}>
                        OK
                      </SortableTh>
                      <SortableTh sortKey="label" sort={scalarSort}>
                        {lang === 'es' ? 'Variable / Concepto (Tooltip ?)' : 'Variable / Concept (? Tooltip)'}
                      </SortableTh>
                      <SortableTh sortKey="source" sort={scalarSort} style={{ width: '132px' }}>
                        {lang === 'es' ? 'Origen del Dato' : 'Data Source'}
                      </SortableTh>
                      <SortableTh sortKey="value" sort={scalarSort} align="left" style={{ width: '146px' }}>
                        {lang === 'es' ? 'Valor Activo' : 'Active Value'}
                      </SortableTh>
                      <SortableTh sortKey="models" sort={scalarSort}>
                        {lang === 'es' ? 'Modelos & Entregable' : 'Fed Models & Artifact'}
                      </SortableTh>
                      <th style={{ textAlign: 'center', width: '92px' }}>
                        {lang === 'es' ? 'Si falta' : 'Fallback'}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {domainFields.map((field) => {
                      const entry = meta[field.key] || {
                        verified: false,
                        source: field.defaultSourceIfUnset,
                      };
                      const proposal = field.proposeValue(activeClient, draftPopulationN, draftRetentionPct);
                      return (
                        <tr key={field.key}>
                          <td style={{ textAlign: 'center' }}>
                            <input
                              type="checkbox"
                              checked={entry.verified}
                              aria-label={field.label[lang]}
                              onChange={() => handleToggleVerified(field.key)}
                              style={{ accentColor: 'var(--coral)', cursor: 'pointer' }}
                            />
                          </td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.32rem' }}>
                              <span style={{ fontWeight: 600, color: 'var(--text-white)' }}>
                                {field.label[lang]}
                              </span>
                              <span className="tooltip-wrap tooltip-left" tabIndex={0}>
                                <HelpCircle
                                  size={13}
                                  style={{ color: 'var(--text-muted)', cursor: 'help', flexShrink: 0 }}
                                />
                                <span className="tooltip-popup param-rich-tooltip">
                                  <strong>{field.label[lang]}</strong>
                                  <span className="param-tt-row">
                                    <em>{lang === 'es' ? 'Qué es:' : 'What:'}</em> {field.tooltipWhat[lang]}
                                  </span>
                                  <span className="param-tt-row">
                                    <em>{lang === 'es' ? 'Fuente:' : 'Source:'}</em> {field.tooltipWhereToGet[lang]}
                                  </span>
                                  <span className="param-tt-row">
                                    <em>{lang === 'es' ? 'Higiene:' : 'Hygiene:'}</em> {field.tooltipHygiene[lang]}
                                  </span>
                                  <span className="param-tt-row" style={{ color: '#F5B942' }}>
                                    <em>{lang === 'es' ? 'Propuesta sistema:' : 'System proposal:'}</em> {proposal.value} {field.unit} ({proposal.rangeHint})
                                  </span>
                                </span>
                              </span>
                            </div>
                          </td>
                          <td>
                            <select
                              className="param-source-select"
                              style={{ color: provenanceColor(entry.source) }}
                              aria-label={`${field.label[lang]} source`}
                              value={entry.source}
                              onChange={(e) =>
                                handleSourceChange(field.key, e.target.value as ParameterProvenance)
                              }
                            >
                              <option value="client_hard">{provenanceLabel('client_hard')}</option>
                              <option value="open_source">{provenanceLabel('open_source')}</option>
                              <option value="system_proposed">{provenanceLabel('system_proposed')}</option>
                              <option value="pending">{provenanceLabel('pending')}</option>
                            </select>
                          </td>
                          <td style={{ textAlign: 'left' }}>
                            <div className="param-value-cell">
                              <input
                                type="number"
                                className="param-cell-input param-cell-num"
                                min={field.min}
                                max={field.max}
                                step={field.step}
                                value={values[field.key] ?? ''}
                                aria-label={field.label[lang]}
                                onChange={(e) => handleFieldValueChange(field, e.target.value)}
                              />
                              <span className="param-unit-tag">{field.unit}</span>
                            </div>
                          </td>
                          <td>
                            <div className="font-mono-tech" style={{ fontSize: '0.62rem', color: 'var(--text-silver)' }}>
                              {field.feedsModels[lang]}
                            </div>
                            <div style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>
                              {field.crmArtifact[lang]}
                            </div>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <button
                              type="button"
                              className="param-propose-btn"
                              onClick={() => handleProposeField(field)}
                              title={`${lang === 'es' ? 'Proponer' : 'Propose'}: ${proposal.value} ${field.unit} — ${proposal.rationale[lang]}`}
                            >
                              <Sparkles size={11} />
                              <span>{lang === 'es' ? 'Proponer' : 'Propose'}</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </ExpandableCard>
          );
        })}
      </div>

      {/* Bottom Action Bar */}
      <div
        className="hud-panel"
        style={{
          marginTop: '1.25rem',
          padding: '0.9rem 1.1rem',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
          <CheckCircle2 size={16} style={{ color: '#10B981', flexShrink: 0 }} />
          <span style={{ fontSize: '0.78rem', color: 'var(--text-silver)' }}>
            {lang === 'es'
              ? 'Flujo recomendado: 1) Completa o propone valores → 2) Descarga JSON para auditar con otra IA → 3) Recarga JSON (si lo editaste) o Inyecta directo a los 10 modelos.'
              : 'Recommended workflow: 1) Verify or propose values → 2) Download JSON for external AI audit → 3) Re-upload or Inject directly into all 10 models.'}
          </span>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn-outline" onClick={onOpenDataStudio}>
            {lang === 'es' ? 'Ver Curva en Datos Clientes →' : 'View Curve in Data Studio →'}
          </button>
          <button type="button" className="btn-primary" onClick={handleInjectIntoModels}>
            {lang === 'es' ? 'Inyectar Fundamentos a Modelos' : 'Inject Foundations to Models'}
          </button>
        </div>
      </div>

      <SimulationDiagnosis
        lang={lang}
        modelName={lang === 'es' ? 'Checklist de Parámetros y Variables' : 'Parameters & Variables Checklist'}
        verdictLabel={
          summary.readinessPct >= 80
            ? lang === 'es'
              ? `FUNDAMENTOS LISTOS PARA MODELAR (${summary.readinessPct}%)`
              : `FOUNDATIONS READY FOR MODELING (${summary.readinessPct}%)`
            : lang === 'es'
            ? `CHECKLIST EN CALIBRACIÓN (${summary.readinessPct}%)`
            : `CHECKLIST UNDER CALIBRATION (${summary.readinessPct}%)`
        }
        verdictTone={summary.readinessPct >= 80 ? 'emerald' : 'coral'}
        executiveSummary={
          lang === 'es'
            ? `Se consolidaron ${summary.totalCount} fundamentos únicos para ${shortClient} (N=${draftPopulationN.toLocaleString()}, muestra sintética n=${draftSampleN.toLocaleString()} con error ±${samplingStats.me95Pct.toFixed(1)}%). Actualmente ${summary.clientHardCount} provienen de dato duro del cliente, ${summary.openSourceCount} de fuentes abiertas, ${summary.proposedCount} son propuestas calibradas del sistema y ${summary.pendingCount} están pendientes.`
            : `${summary.totalCount} unique foundations consolidated for ${shortClient} (N=${draftPopulationN.toLocaleString()}, synthetic sample n=${draftSampleN.toLocaleString()} at ±${samplingStats.me95Pct.toFixed(1)}% error). Currently ${summary.clientHardCount} come from client hard data, ${summary.openSourceCount} from open benchmarks, ${summary.proposedCount} are system proposals, and ${summary.pendingCount} remain pending.`
        }
        assumptions={[
          {
            label: lang === 'es' ? 'Población (N) / Muestra (n)' : 'Population (N) / Sample (n)',
            value: `N=${draftPopulationN.toLocaleString()} · n=${draftSampleN.toLocaleString()} (±${samplingStats.me95Pct.toFixed(1)}%)`,
          },
          {
            label: lang === 'es' ? 'Segmentos / Suma Pesos' : 'Segments / Weight Sum',
            value: `${segmentsDraft.length} seg. · Σ ${segmentWeightSum}%`,
          },
          {
            label: lang === 'es' ? 'Beneficios Activos' : 'Active Benefits',
            value: `${benefitsDraft.filter((b) => b.defaultActive).length}/${benefitsDraft.length} · Adop. ${benefitAdoptionDraft}%`,
          },
          {
            label: lang === 'es' ? 'Trazabilidad de Datos' : 'Data Provenance',
            value: `${summary.clientHardCount} cliente · ${summary.openSourceCount} abiertas · ${summary.proposedCount} propuestas`,
          },
        ]}
        resultsSummary={[
          {
            label: lang === 'es' ? 'Cobertura Verificada' : 'Verified Coverage',
            value: `${summary.readinessPct}% (${summary.verifiedCount}/${summary.totalCount})`,
            tone: summary.readinessPct >= 80 ? 'emerald' : 'coral',
          },
          {
            label: lang === 'es' ? 'Riesgo de Supuestos No Validados' : 'Unvalidated Assumption Exposure',
            value: `${summary.proposedCount + summary.pendingCount} ${lang === 'es' ? 'variables' : 'variables'}`,
            tone: summary.pendingCount > 0 ? 'coral' : 'neutral',
          },
        ]}
        risks={[
          {
            title:
              summary.pendingCount > 0
                ? lang === 'es'
                  ? `${summary.pendingCount} variable(s) aún pendientes de definir`
                  : `${summary.pendingCount} variable(s) still pending definition`
                : lang === 'es'
                ? 'Dependencia parcial en supuestos propuestos por el sistema'
                : 'Partial reliance on system-proposed benchmarks',
            detail:
              summary.pendingCount > 0
                ? lang === 'es'
                  ? 'Las variables pendientes pueden impedir una calibración fina en los 10 modelos. Usa "Proponer Faltantes" para cerrar brechas con benchmarks de industria.'
                  : 'Pending variables limit model fidelity across the 10 engines. Use "Propose Missing" to close gaps with industry benchmarks.'
                : lang === 'es'
                ? `Actualmente ${summary.proposedCount} variables operan como propuesta del sistema; reemplázalas gradualmente por dato duro del cliente.`
                : `Currently ${summary.proposedCount} variables use system proposals; replace them progressively with client hard data.`,
            severity: summary.pendingCount > 0 ? 'ALTO' : summary.proposedCount > 8 ? 'MEDIO' : 'BAJO',
          },
          {
            title:
              segmentWeightSum !== 100
                ? lang === 'es'
                  ? `Pesos de segmentos suman ${segmentWeightSum}% (debe ser 100%)`
                  : `Segment weights sum to ${segmentWeightSum}% (must equal 100%)`
                : lang === 'es'
                ? 'Consistencia entre encuesta de campo y tamaño muestral sintético'
                : 'Consistency between field survey and synthetic sample size',
            detail:
              segmentWeightSum !== 100
                ? lang === 'es'
                  ? 'Normaliza la suma de pesos a 100% antes de inyectar para garantizar representatividad proporcional al generar registros sintéticos.'
                  : 'Normalize segment weights to 100% before injecting so synthetic records preserve exact proportions.'
                : lang === 'es'
                ? `Con N=${draftPopulationN.toLocaleString()} y n=${draftSampleN.toLocaleString()}, el margen de error al 95% es ±${samplingStats.me95Pct.toFixed(1)}%.`
                : `With N=${draftPopulationN.toLocaleString()} and n=${draftSampleN.toLocaleString()}, 95% margin of error is ±${samplingStats.me95Pct.toFixed(1)}%.`,
            severity: segmentWeightSum !== 100 ? 'ALTO' : 'BAJO',
          },
        ]}
        proposals={[
          {
            action:
              summary.pendingCount > 0
                ? lang === 'es'
                  ? `Proponer automáticamente las ${summary.pendingCount} variables pendientes`
                  : `Auto-propose the ${summary.pendingCount} pending variables`
                : lang === 'es'
                ? 'Reemplazar variables "Propuesto Sistema" con dato duro del cliente'
                : 'Replace "System Proposed" variables with client hard telemetry',
            impact:
              lang === 'es'
                ? 'Asegura cobertura 100% sin bloquear el modelado inicial y mantiene trazabilidad explícita entre dato duro y supuesto.'
                : 'Ensures 100% coverage without blocking initial modeling while preserving hard-data vs. assumption hygiene.',
            tag: lang === 'es' ? 'HIGIENE DATOS' : 'DATA HYGIENE',
          },
          {
            action:
              lang === 'es'
                ? 'Exportar JSON para revisión cruzada con otro modelo AI y re-importar'
                : 'Export JSON for external AI review and re-import back',
            impact:
              lang === 'es'
                ? 'El archivo incluye `ai_review_brief` y procedencia por variable para auditar coherencia financiera y de cohortes antes de inyectar.'
                : 'Includes `ai_review_brief` and per-variable provenance to audit financial and cohort coherence before injection.',
            tag: lang === 'es' ? 'AUDITORÍA AI' : 'AI AUDIT',
          },
          {
            action:
              lang === 'es'
                ? 'Inyectar fundamentos consolidados a los 10 modelos y validar curva poblacional'
                : 'Inject consolidated foundations into all 10 models and validate curve',
            impact:
              lang === 'es'
                ? 'Sincroniza población, segmentos, beneficios, cohorte, Markov, colas, Monte Carlo, Bayes y EBITDA en un solo paso.'
                : 'Synchronizes population, segments, benefits, cohorts, Markov, queueing, Monte Carlo, Bayesian, and EBITDA in one click.',
            tag: lang === 'es' ? 'INYECCIÓN 10 MODELOS' : '10-MODEL SYNC',
          },
        ]}
        onOpenGeneralReport={onOpenGeneralReport}
      />
    </div>
  );
}
