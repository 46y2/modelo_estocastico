import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { ExpandableCard } from '../components/ExpandableCard';
import { ReportHeader } from '../components/ReportHeader';
import { ScopeFilterBar } from '../components/ScopeFilterBar';
import { SimulationDiagnosis } from '../components/SimulationDiagnosis';
import { SortableTh, TablePagination, useTablePagination, useTableSort } from '../components/TablePagination';
import {
  type ClientDatasetProfile,
  type Language,
  parseCsvToRecords,
  type SyntheticRecord,
  type ThemeMode,
} from '../data/advisoryData';
import {
  type AnalysisDimensionKey,
  type AnalysisGroupItem,
  buildAnalysisGroups,
  filterRecordsByGroup,
  getScopeDimensionTabs,
  type ScopeDimensionKey,
} from '../utils/cohortDimensions';
import { postCrmMessage } from '../utils/crmSync';

interface BayesianPageProps {
  lang: Language;
  theme: ThemeMode;
  activeClient: ClientDatasetProfile;
  records: SyntheticRecord[];
  onCalibrateFromRecords: (
    rows: SyntheticRecord[],
    sourceInfo?: { name?: string; fileName?: string; sourceType?: 'csv' | 'json_package' }
  ) => void;
  onOpenGeneralReport?: () => void;
}

type MetricKey = 'ret_b6' | 'adopcion' | 'uplift_ret';
type EvidencePresetKey = 'solo_prior' | 'focus_initial' | 'encuesta_parcial' | 'encuesta_plena';

interface SegmentMeta {
  id: string;
  name: string;
  shortLabel: string;
  sharePct: number;
  priorOffset: number;
  obsOffset: number;
}

const EVIDENCE_PRESETS: Record<EvidencePresetKey, { sampleN: number; priorStrength: number }> = {
  solo_prior: { sampleN: 0, priorStrength: 140 },
  focus_initial: { sampleN: 60, priorStrength: 120 },
  encuesta_parcial: { sampleN: 450, priorStrength: 100 },
  encuesta_plena: { sampleN: 1500, priorStrength: 90 },
};

// Standard Normal CDF approximation (Abramowitz & Stegun)
function normalCdf(z: number): number {
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const erf =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-x * x));
  return 0.5 * (1 + sign * erf);
}

function computeAdoptionRatePct(rows: SyntheticRecord[]): number {
  if (rows.length === 0) return 42.0;
  const maxVal = rows.reduce((m, r) => Math.max(m, r.benefitAdoption), 0);
  if (maxVal > 10) {
    return +(rows.reduce((acc, r) => acc + r.benefitAdoption, 0) / rows.length).toFixed(1);
  }
  const adoptedCount = rows.filter((r) => r.benefitAdoption > 0).length;
  return +((adoptedCount / rows.length) * 100).toFixed(1);
}

function resolveEvidencePreset(n: number): EvidencePresetKey {
  if (n <= 0) return 'solo_prior';
  if (n <= 150) return 'focus_initial';
  if (n <= 900) return 'encuesta_parcial';
  return 'encuesta_plena';
}

export function BayesianPage({
  lang,
  theme,
  activeClient,
  records,
  onCalibrateFromRecords,
  onOpenGeneralReport,
}: BayesianPageProps) {
  const isIplacex = activeClient.id === 'iplacex-edu';

  const metricDefaults = useMemo<
    Record<MetricKey, { priorMean: number; obsMean: number; threshold: number; unit: string }>
  >(() => {
    if (isIplacex) {
      return {
        ret_b6: { priorMean: 62.0, obsMean: 66.5, threshold: 65.0, unit: '%' },
        adopcion: { priorMean: 38.0, obsMean: 44.0, threshold: 40.0, unit: '%' },
        uplift_ret: { priorMean: 4.5, obsMean: 6.2, threshold: 5.0, unit: ' pp' },
      };
    }

    const baseRet = Math.round(activeClient.baseRetentionPct * 10) / 10;
    const avgAdopt = computeAdoptionRatePct(records);

    return {
      ret_b6: {
        priorMean: Math.max(25, Math.min(90, baseRet)),
        obsMean: Math.max(25, Math.min(95, +(baseRet + 3.8).toFixed(1))),
        threshold: Math.max(30, Math.min(92, +(baseRet + 2.5).toFixed(1))),
        unit: '%',
      },
      adopcion: {
        priorMean: Math.max(15, Math.min(85, +(avgAdopt - 4.0).toFixed(1))),
        obsMean: Math.max(20, Math.min(92, avgAdopt)),
        threshold: Math.max(20, Math.min(88, +(avgAdopt - 1.5).toFixed(1))),
        unit: '%',
      },
      uplift_ret: {
        priorMean: 4.0,
        obsMean: 5.8,
        threshold: 4.5,
        unit: ' pp',
      },
    };
  }, [isIplacex, activeClient.baseRetentionPct, records]);

  const [poolDim, setPoolDim] = useState<AnalysisDimensionKey>('segment');
  const [focusGroupId, setFocusGroupId] = useState<string>('ALL');
  const [metricKey, setMetricKey] = useState<MetricKey>('ret_b6');
  const [activePreset, setActivePreset] = useState<EvidencePresetKey>('focus_initial');
  const [priorMean, setPriorMean] = useState<number>(62.0);
  const [priorStrength, setPriorStrength] = useState<number>(120);
  const [tauHetero, setTauHetero] = useState<number>(6.5);
  const [obsMean, setObsMean] = useState<number>(66.5);
  const [sampleN, setSampleN] = useState<number>(EVIDENCE_PRESETS.focus_initial.sampleN);
  const [hoverSegIdx, setHoverSegIdx] = useState<number | null>(null);
  const [hoverNIdx, setHoverNIdx] = useState<number | null>(null);
  const [crmStatusMsg, setCrmStatusMsg] = useState<string>('');
  const [crmTimestamp, setCrmTimestamp] = useState<string>('');
  const [toastMsg, setToastMsg] = useState<string>('');

  const dimTabs = useMemo(
    () => getScopeDimensionTabs(activeClient, records, lang),
    [activeClient, records, lang]
  );
  const activeDimLabel =
    dimTabs.find((d) => d.key === poolDim)?.shortLabel ||
    (lang === 'es' ? 'Segmento' : 'Segment');

  const poolGroups = useMemo<AnalysisGroupItem[]>(
    () => buildAnalysisGroups(activeClient, records, poolDim, lang),
    [activeClient, records, poolDim, lang]
  );

  const segmentsMeta = useMemo<SegmentMeta[]>(() => {
    const baseSeg: SegmentMeta = {
      id: 'general',
      name:
        lang === 'es'
          ? `Base Global (${activeClient.clientName.split('·')[0].split('—')[0].trim()})`
          : `Global Base (${activeClient.clientName.split('·')[0].split('—')[0].trim()})`,
      shortLabel: lang === 'es' ? 'Global (100%)' : 'Global (100%)',
      sharePct: 100,
      priorOffset: 0.0,
      obsOffset: 0.0,
    };

    const globalAdopt = computeAdoptionRatePct(records);

    const mapped: SegmentMeta[] = poolGroups.slice(0, 6).map((grp, idx) => {
      const matched = filterRecordsByGroup(records, grp, activeClient);
      const retDiff = grp.baseRetentionPct - activeClient.baseRetentionPct;
      const engDiff = (grp.engagementScore - 68) * 0.25;

      let priorOffset = +(retDiff * 0.65).toFixed(1);
      let obsOffset = +(retDiff * 0.45 + (grp.belongingScore - 58) * 0.08).toFixed(1);

      if (metricKey === 'adopcion') {
        priorOffset = +(engDiff + (grp.priceSensitivity - 55) * 0.14).toFixed(1);
        if (matched.length > 0) {
          const grpAdopt = computeAdoptionRatePct(matched);
          obsOffset = +Math.max(-14, Math.min(14, grpAdopt - globalAdopt)).toFixed(1);
        } else {
          obsOffset = +(priorOffset + 1.4).toFixed(1);
        }
      } else if (metricKey === 'uplift_ret') {
        priorOffset = +((grp.baseChurnPct - (100 - activeClient.baseRetentionPct)) * 0.14).toFixed(1);
        obsOffset = +(priorOffset * 1.15 + 0.5).toFixed(1);
      } else if (matched.length > 0) {
        const globalChurn =
          records.length > 0
            ? records.reduce((s, r) => s + r.churnRiskPct, 0) / records.length
            : 100 - activeClient.baseRetentionPct;
        const grpChurn = matched.reduce((s, r) => s + r.churnRiskPct, 0) / matched.length;
        obsOffset = +Math.max(-15, Math.min(15, (globalChurn - grpChurn) * 0.65)).toFixed(1);
      }

      const words = grp.name.split(/\s+/);
      const shortWord = words[0].slice(0, 11);
      return {
        id: grp.id,
        name: grp.name,
        shortLabel: `${shortWord} (${idx + 1})`,
        sharePct: grp.sharePct,
        priorOffset,
        obsOffset,
      };
    });

    return [baseSeg, ...mapped];
  }, [activeClient, poolGroups, records, metricKey, lang]);

  const handleScopeChange = (nextDim: ScopeDimensionKey, nextGroup: AnalysisGroupItem | null) => {
    if (nextDim !== 'all') {
      setPoolDim(nextDim);
    }
    setFocusGroupId(nextGroup ? nextGroup.id : 'ALL');
  };

  useEffect(() => {
    const imp = activeClient.importedModels?.bayesian;
    setPoolDim('segment');
    setFocusGroupId('ALL');
    setMetricKey(imp?.metric ?? 'ret_b6');
    setPriorStrength(imp?.prior_strength_kappa0 ?? 120);
    setTauHetero(imp?.between_segment_tau_pp ?? 6.5);
    if (isIplacex) {
      const nextN = imp?.field_sample_n ?? EVIDENCE_PRESETS.focus_initial.sampleN;
      setPriorMean(imp?.prior_mean_pct ?? 62.0);
      setObsMean(imp?.field_observed_mean_pct ?? 66.5);
      setSampleN(nextN);
      setActivePreset(resolveEvidencePreset(nextN));
    } else {
      const def = metricDefaults[imp?.metric ?? 'ret_b6'] || metricDefaults.ret_b6;
      const nextN = imp?.field_sample_n ?? Math.min(1800, Math.max(60, records.length * 2));
      setPriorMean(imp?.prior_mean_pct ?? def.priorMean);
      setObsMean(imp?.field_observed_mean_pct ?? def.obsMean);
      setSampleN(nextN);
      setActivePreset(resolveEvidencePreset(nextN));
    }
    setCrmStatusMsg('');
    setCrmTimestamp('');
  }, [activeClient, isIplacex]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2400);
  };

  const handleMetricChange = (nextKey: MetricKey) => {
    setMetricKey(nextKey);
    const d = metricDefaults[nextKey];
    if (d) {
      setPriorMean(d.priorMean);
      setObsMean(d.obsMean);
    }
  };

  const handlePresetClick = (key: EvidencePresetKey) => {
    setActivePreset(key);
    const p = EVIDENCE_PRESETS[key];
    setSampleN(p.sampleN);
    setPriorStrength(p.priorStrength);
  };

  const handleReset = () => {
    setPoolDim('segment');
    setFocusGroupId('ALL');
    setMetricKey('ret_b6');
    setTauHetero(6.5);
    if (isIplacex) {
      const nextN = EVIDENCE_PRESETS.focus_initial.sampleN;
      setPriorMean(62.0);
      setPriorStrength(120);
      setObsMean(66.5);
      setSampleN(nextN);
      setActivePreset(resolveEvidencePreset(nextN));
    } else {
      const d = metricDefaults.ret_b6;
      const nextN = Math.min(1800, Math.max(60, records.length * 2));
      setPriorMean(d.priorMean);
      setPriorStrength(120);
      setObsMean(d.obsMean);
      setSampleN(nextN);
      setActivePreset(resolveEvidencePreset(nextN));
    }
    showToast(
      lang === 'es' ? 'Parámetros Bayesianos restablecidos' : 'Bayesian parameters reset'
    );
  };

  const handleCalibrateSample = () => {
    if (records.length === 0) {
      showToast(lang === 'es' ? 'Sin registros activos' : 'No active dataset records');
      return;
    }
    const activeCount = records.filter((r) => r.status !== 'Churned').length;
    const empRet = Math.round((activeCount / records.length) * 1000) / 10;
    const empAdopt = computeAdoptionRatePct(records);
    const targetObs = metricKey === 'adopcion' ? empAdopt : metricKey === 'ret_b6' ? empRet : 6.0;
    const nextN = Math.min(2000, Math.max(20, Math.round(records.length / 20) * 20));
    setObsMean(Math.max(1, Math.min(95, targetObs)));
    setSampleN(nextN);
    setActivePreset(resolveEvidencePreset(nextN));
    showToast(
      lang === 'es'
        ? `Calibrado desde muestra activa (N=${records.length})`
        : `Calibrated from active sample (N=${records.length})`
    );
  };

  const bayesianStats = useMemo(() => {
    const cfg = metricDefaults[metricKey];
    const sigmaData = metricKey === 'uplift_ret' ? 6.0 : 18.0;
    const sigmaSq = sigmaData * sigmaData;
    const tauEffective = Math.max(0.5, metricKey === 'uplift_ret' ? tauHetero * 0.35 : tauHetero);

    // Conjugate Normal-Normal hierarchical prior & posterior
    const priorVar =
      Math.pow(tauEffective, 2) + sigmaSq / Math.max(10, priorStrength);
    const priorPrec = 1 / Math.max(0.25, priorVar);
    const dataPrec = sampleN > 0 ? sampleN / sigmaSq : 0;
    const postVar = 1 / (priorPrec + dataPrec);
    const postSd = Math.sqrt(postVar);
    const alpha = sampleN > 0 ? dataPrec / (priorPrec + dataPrec) : 0;

    const segRows = segmentsMeta.map((seg) => {
      const segPrior = Math.max(0.5, priorMean + seg.priorOffset);
      const segObs = Math.max(0.5, obsMean + seg.obsOffset);
      const isGlobal = seg.id === 'general';
      const segN = isGlobal ? sampleN : Math.max(0, Math.round(sampleN * (seg.sharePct / 100)));

      // Partial pooling: higher between-segment tau increases segment prior variance -> more weight on local evidence
      const segPriorVar = isGlobal
        ? priorVar
        : Math.pow(tauEffective, 2) + sigmaSq / Math.max(10, priorStrength);
      const segPriorPrec = 1 / Math.max(0.25, segPriorVar);
      const segDataPrec = segN > 0 ? segN / sigmaSq : 0;
      const segAlpha = segN > 0 ? segDataPrec / (segPriorPrec + segDataPrec) : 0;
      const segPost = (1 - segAlpha) * segPrior + segAlpha * segObs;
      const segSd = Math.sqrt(1 / (segPriorPrec + segDataPrec));
      const icLow = segPost - 1.96 * segSd;
      const icHigh = segPost + 1.96 * segSd;
      return {
        ...seg,
        segPrior,
        segObs,
        segN,
        segAlpha,
        segPost,
        segSd,
        icLow,
        icHigh,
      };
    });

    const focusedRow =
      focusGroupId !== 'ALL' ? segRows.find((r) => r.id === focusGroupId) || null : null;

    const globalPostMean = focusedRow ? focusedRow.segPost : (1 - alpha) * priorMean + alpha * obsMean;
    const activeSd = focusedRow ? focusedRow.segSd : postSd;
    const globalLow = focusedRow ? focusedRow.icLow : globalPostMean - 1.96 * postSd;
    const globalHigh = focusedRow ? focusedRow.icHigh : globalPostMean + 1.96 * postSd;
    const icWidth = globalHigh - globalLow;
    const activePrior = focusedRow ? focusedRow.segPrior : priorMean;
    const activeAlpha = focusedRow ? focusedRow.segAlpha : alpha;

    const probExceedThreshold =
      (1 - normalCdf((cfg.threshold - globalPostMean) / Math.max(0.4, activeSd))) * 100;

    const nGrid = [0, 50, 150, 300, 600, 1200];
    const uncertaintyCurve = nGrid.map((nVal) => {
      const v = nVal > 0 ? 1 / (priorPrec + nVal / sigmaSq) : priorVar;
      return {
        n: nVal,
        se: +Math.sqrt(v).toFixed(2),
      };
    });

    return {
      cfg,
      alpha: activeAlpha,
      shrinkage: 1 - activeAlpha,
      postSd: activeSd,
      segRows,
      focusedRow,
      activePrior,
      globalPostMean,
      globalLow,
      globalHigh,
      icWidth,
      probExceedThreshold,
      uncertaintyCurve,
    };
  }, [metricDefaults, metricKey, sampleN, priorStrength, tauHetero, segmentsMeta, priorMean, obsMean, focusGroupId]);

  const segRowsAccessors = useMemo(
    () => ({
      name: (r: (typeof bayesianStats.segRows)[number]) => r.name,
      segPrior: (r: (typeof bayesianStats.segRows)[number]) => r.segPrior,
      segObs: (r: (typeof bayesianStats.segRows)[number]) => r.segObs,
      segN: (r: (typeof bayesianStats.segRows)[number]) => r.segN,
      segPost: (r: (typeof bayesianStats.segRows)[number]) => r.segPost,
      icLow: (r: (typeof bayesianStats.segRows)[number]) => r.icLow,
    }),
    []
  );
  const { sortedItems: sortedSegRows, sort: segRowsSort } = useTableSort(
    bayesianStats.segRows,
    segRowsAccessors,
    `${activeClient.id}-${metricKey}-${poolDim}`
  );
  const segRowsPag = useTablePagination(
    sortedSegRows,
    5,
    `${activeClient.id}-${metricKey}-${poolDim}-${segRowsSort.key}-${segRowsSort.dir}`
  );

  const latestCrmPayload = useMemo(
    () => ({
      module: 'predictive_models',
      model_type: 'hierarchical_bayesian_partial_pooling',
      client: activeClient.clientName.split('·')[0].split('—')[0].trim(),
      initiative: isIplacex ? 'I09_PDEI_2027_2030' : activeClient.id.toUpperCase(),
      inputs: {
        metric: metricKey,
        prior_mean_pct: priorMean,
        prior_strength_kappa0: priorStrength,
        between_segment_tau_pp: tauHetero,
        field_observed_mean_pct: obsMean,
        field_sample_n: sampleN,
      },
      outputs: {
        posterior_mean_pct: +bayesianStats.globalPostMean.toFixed(2),
        posterior_sd: +bayesianStats.postSd.toFixed(3),
        credible_interval_95_low_pct: +bayesianStats.globalLow.toFixed(2),
        credible_interval_95_high_pct: +bayesianStats.globalHigh.toFixed(2),
        evidence_weight_alpha_pct: +(bayesianStats.alpha * 100).toFixed(1),
        prob_exceed_threshold_pct: +bayesianStats.probExceedThreshold.toFixed(1),
        segments: bayesianStats.segRows.map((r) => ({
          id: r.id,
          prior_pct: +r.segPrior.toFixed(2),
          posterior_pct: +r.segPost.toFixed(2),
          ic95_low: +r.icLow.toFixed(2),
          ic95_high: +r.icHigh.toFixed(2),
        })),
      },
    }),
    [
      activeClient.clientName,
      activeClient.id,
      isIplacex,
      metricKey,
      priorMean,
      priorStrength,
      tauHetero,
      obsMean,
      sampleN,
      bayesianStats,
    ]
  );

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(latestCrmPayload, null, 2));
      showToast(lang === 'es' ? 'JSON Bayesiano copiado' : 'Bayesian JSON copied');
    } catch {
      showToast(
        lang === 'es' ? 'Selecciona el JSON del recuadro inferior' : 'Copy JSON from bottom panel'
      );
    }
  };

  const handleSendCrm = () => {
    postCrmMessage('46Y2_PREDICTIVE_MODEL_RESULT', latestCrmPayload);
    window.dispatchEvent(new CustomEvent('bayesianModelResult', { detail: latestCrmPayload }));
    setCrmStatusMsg(lang === 'es' ? 'Payload emitido al bus CRM' : 'Payload emitted to CRM bus');
    setCrmTimestamp(
      `${lang === 'es' ? 'Emitido:' : 'Sent:'} ${new Date().toLocaleTimeString(lang === 'es' ? 'es-CL' : 'en-US')}`
    );
    showToast(
      lang === 'es'
        ? 'Resultado enviado al módulo de modelos predictivos'
        : 'Result emitted to predictive module'
    );
  };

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
            onCalibrateFromRecords(parsed, {
              name: file.name,
              fileName: file.name,
              sourceType: 'json_package',
            });
            showToast(
              lang === 'es'
                ? `✓ ${parsed.length} registros JSON cargados`
                : `✓ ${parsed.length} JSON records loaded`
            );
          } else if (parsed.inputs) {
            if (
              parsed.inputs.metric === 'ret_b6' ||
              parsed.inputs.metric === 'adopcion' ||
              parsed.inputs.metric === 'uplift_ret'
            ) {
              setMetricKey(parsed.inputs.metric);
            }
            if (typeof parsed.inputs.prior_mean_pct === 'number') {
              setPriorMean(parsed.inputs.prior_mean_pct);
            }
            if (typeof parsed.inputs.prior_strength_kappa0 === 'number') {
              setPriorStrength(parsed.inputs.prior_strength_kappa0);
            }
            if (typeof parsed.inputs.between_segment_tau_pp === 'number') {
              setTauHetero(parsed.inputs.between_segment_tau_pp);
            }
            if (typeof parsed.inputs.field_observed_mean_pct === 'number') {
              setObsMean(parsed.inputs.field_observed_mean_pct);
            }
            if (typeof parsed.inputs.field_sample_n === 'number') {
              setSampleN(parsed.inputs.field_sample_n);
            }
            showToast(lang === 'es' ? '✓ Parámetros JSON importados' : '✓ JSON parameters imported');
          }
        } catch {
          showToast(lang === 'es' ? 'Error al leer JSON' : 'JSON parse error');
        }
      } else {
        const rows = parseCsvToRecords(text);
        if (rows.length > 0) {
          onCalibrateFromRecords(rows, {
            name: file.name,
            fileName: file.name,
            sourceType: 'csv',
          });
          const retRate = Math.round((rows.filter((r) => r.status !== 'Churned').length / rows.length) * 1000) / 10;
          setObsMean(Math.max(5, Math.min(95, retRate)));
          setSampleN(Math.min(2000, Math.max(20, Math.round(rows.length / 20) * 20)));
          showToast(
            lang === 'es'
              ? `✓ ${rows.length} filas CSV cargadas y calibradas`
              : `✓ ${rows.length} CSV rows loaded & calibrated`
          );
        } else {
          showToast(lang === 'es' ? 'Formato CSV no reconocido' : 'Unrecognized CSV format');
        }
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Dual-Theme SVG tokens
  const isLight = theme === 'light';
  const svgGrid = isLight ? '#DCE6EC' : 'rgba(255,255,255,0.08)';
  const svgText = isLight ? '#0D161C' : '#F4F6F8';
  const svgMuted = isLight ? '#5E7582' : '#9EB0B6';
  const emeraldColor = isLight ? '#059669' : '#4FD1A5';
  const lineColor = isLight ? '#1D4B61' : '#FFFFFF';
  const tooltipBg = isLight ? '#FFFFFF' : '#182529';
  const tooltipBorder = isLight ? '#CBD8E0' : 'rgba(255,255,255,0.22)';

  const unitSuffix = bayesianStats.cfg.unit;
  const maxBarVal = Math.max(
    metricKey === 'uplift_ret' ? 12 : 80,
    Math.ceil(Math.max(...bayesianStats.segRows.map((r) => Math.max(r.segPrior, r.segPost))) / 10) * 10
  );
  const maxSeVal = Math.max(
    4,
    Math.ceil(Math.max(...bayesianStats.uncertaintyCurve.map((d) => d.se))) + 1
  );

  // Compute polyline coordinates for Uncertainty Reduction Chart (Chart 03)
  const chartW = 390;
  const chartH = 225;
  const padL = 38;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const uncPoints = bayesianStats.uncertaintyCurve.map((pt, idx) => {
    const x = padL + (idx / (bayesianStats.uncertaintyCurve.length - 1)) * plotW;
    const y = padT + plotH - (pt.se / maxSeVal) * plotH;
    return { ...pt, x, y };
  });

  const uncPolyline = uncPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const uncAreaPath = `M ${uncPoints[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} ${uncPoints
    .map((p) => `L ${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ')} L ${uncPoints[uncPoints.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

  // Interpolate active sampleN position along the nGrid ticks for marker
  const sampleRatio = Math.min(1, Math.max(0, sampleN / 1200));
  const activeMarkerX = padL + sampleRatio * plotW;
  const activeMarkerY = padT + plotH - Math.min(1, bayesianStats.postSd / maxSeVal) * plotH;

  const diffMean = bayesianStats.globalPostMean - bayesianStats.activePrior;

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
        eyebrow="MODELO 09 · HIERARCHICAL BAYESIAN PARTIAL POOLING"
        title={`${lang === 'es' ? 'MODELOS BAYESIANOS JERÁRQUICOS' : 'HIERARCHICAL BAYESIAN MODELS'} · ${activeClient.clientName.split('·')[0].split('—')[0].trim()}`}
        description={
          lang === 'es'
            ? `Actualiza priors institucionales hacia posteriors por ${activeDimLabel} usando evidencia de focus groups y encuestas · Encogimiento parcial (partial pooling), IC 95% y reducción de incertidumbre · Muestra N=${records.length}.`
            : `Updates institutional priors into posteriors by ${activeDimLabel} using focus group and survey evidence · Partial pooling, 95% credible intervals & uncertainty reduction · Sample N=${records.length}.`
        }
        actions={
          <>
            <label className="btn-outline" style={{ cursor: 'pointer' }}>
              {lang === 'es' ? 'Cargar CSV / JSON' : 'Load CSV / JSON'}
              <input type="file" accept=".csv,.json" onChange={handleFileUpload} style={{ display: 'none' }} />
            </label>
            <button type="button" className="btn-outline" onClick={handleCalibrateSample}>
              {lang === 'es' ? 'Calibrar con Muestra' : 'Calibrate Sample'}
            </button>
            <button type="button" className="btn-outline" onClick={handleReset}>
              {lang === 'es' ? 'Restablecer Base' : 'Reset Base'}
            </button>
            <button type="button" className="btn-outline" onClick={handleCopyJson}>
              {lang === 'es' ? 'Copiar Payload CRM' : 'Copy CRM Payload'}
            </button>
            <button type="button" className="btn-primary" onClick={handleSendCrm}>
              {lang === 'es' ? 'Enviar a CRM / Control' : 'Send to CRM / Control'}
            </button>
          </>
        }
      />

      {/* HIERARCHICAL POOLING AXIS & GROUP FOCUS FILTER BAR */}
      <ScopeFilterBar
        lang={lang}
        activeClient={activeClient}
        records={records}
        scopeDim={poolDim}
        scopeGroupId={focusGroupId}
        onChangeScope={handleScopeChange}
        allowAll={false}
        allowAllInDimension={true}
        label={lang === 'es' ? 'EJE JERÁRQUICO (POOLING):' : 'HIERARCHICAL POOLING AXIS:'}
      />

      {/* MAIN ASYMMETRIC GRID */}
      <div className="model-asymmetric-grid">
        {/* LEFT PARAMETER PANEL */}
        <aside className="hud-panel">
          <div className="hud-title">
            <span>
              <strong style={{ color: 'var(--coral)', marginRight: '0.45rem' }}>01</strong>
              {lang === 'es' ? 'PRIOR JERÁRQUICO Y CAMPO' : 'HIERARCHICAL PRIOR & FIELD'}
            </span>
            <span>PARTIAL POOLING</span>
          </div>

          <div className="form-field">
            <label htmlFor="bayes-metric-select">
              {lang === 'es' ? 'Métrica / Hipótesis Evaluada' : 'Evaluated Metric / Hypothesis'}
            </label>
            <select
              id="bayes-metric-select"
              value={metricKey}
              onChange={(e) => handleMetricChange(e.target.value as MetricKey)}
            >
              <option value="ret_b6">
                {lang === 'es' ? 'Retención al 6.º Período (%)' : 'Retention at Period 6 (%)'}
              </option>
              <option value="adopcion">
                {lang === 'es' ? 'Adopción Efectiva del Beneficio (%)' : 'Effective Benefit Adoption (%)'}
              </option>
              <option value="uplift_ret">
                {lang === 'es' ? 'Uplift de Retención por Beneficio (pp)' : 'Retention Uplift from Benefit (pp)'}
              </option>
            </select>
          </div>

          <div style={{ marginBottom: '1.1rem' }}>
            <div
              className="font-mono-tech"
              style={{
                fontSize: '0.68rem',
                letterSpacing: '0.09em',
                textTransform: 'uppercase',
                color: 'var(--text-muted)',
                marginBottom: '0.45rem',
              }}
            >
              {lang === 'es' ? 'ESTADO DE EVIDENCIA DE CAMPO' : 'FIELD EVIDENCE STAGE'}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
              {(
                [
                  {
                    key: 'solo_prior',
                    label: lang === 'es' ? 'Solo Prior (Pre-Campo)' : 'Prior Only (Pre-Field)',
                  },
                  {
                    key: 'focus_initial',
                    label: lang === 'es' ? 'Focus Groups Iniciales' : 'Initial Focus Groups',
                  },
                  {
                    key: 'encuesta_parcial',
                    label: lang === 'es' ? 'Encuesta Piloto (n=450)' : 'Pilot Survey (n=450)',
                  },
                  {
                    key: 'encuesta_plena',
                    label: lang === 'es' ? 'Encuesta Completa (1.500)' : 'Full Survey (n=1,500)',
                  },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  className={`benefit-card ${activePreset === preset.key ? 'selected' : ''}`}
                  style={{ padding: '0.55rem 0.65rem', fontSize: '0.7rem', fontWeight: 700 }}
                  onClick={() => handlePresetClick(preset.key)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div style={{ height: '1px', background: 'var(--border-hairline)', margin: '1rem 0' }} />

          <div className="slider-block">
            <div className="slider-header">
              <span className="slider-title" style={{ fontSize: '0.8rem' }}>
                {lang === 'es' ? 'Media Prior Global (μ₀)' : 'Global Prior Mean (μ₀)'}
              </span>
              <span className="slider-badge">
                {priorMean.toFixed(1)}
                {unitSuffix}
              </span>
            </div>
            <input
              type="range"
              min={metricKey === 'uplift_ret' ? 0.5 : 20}
              max={metricKey === 'uplift_ret' ? 20 : 90}
              step={0.5}
              value={priorMean}
              onChange={(e) => setPriorMean(Number(e.target.value))}
            />
          </div>

          <div className="slider-block">
            <div className="slider-header">
              <span className="slider-title" style={{ fontSize: '0.8rem' }}>
                {lang === 'es' ? 'Fuerza del Prior (κ₀, peso equiv.)' : 'Prior Strength (κ₀, equiv. weight)'}
              </span>
              <span className="slider-badge">{priorStrength}</span>
            </div>
            <input
              type="range"
              min={10}
              max={500}
              step={10}
              value={priorStrength}
              onChange={(e) => setPriorStrength(Number(e.target.value))}
            />
          </div>

          <div className="slider-block">
            <div className="slider-header">
              <span className="slider-title" style={{ fontSize: '0.8rem' }}>
                {lang === 'es' ? 'Heterogeneidad Entre Segmentos (τ)' : 'Between-Segment Heterogeneity (τ)'}
              </span>
              <span className="slider-badge">{tauHetero.toFixed(1)} pp</span>
            </div>
            <input
              type="range"
              min={1.0}
              max={18.0}
              step={0.5}
              value={tauHetero}
              onChange={(e) => setTauHetero(Number(e.target.value))}
            />
          </div>

          <div className="slider-block">
            <div className="slider-header">
              <span className="slider-title" style={{ fontSize: '0.8rem' }}>
                {lang === 'es' ? 'Observación Empírica Promedio' : 'Observed Field Mean'}
              </span>
              <span className="slider-badge">
                {obsMean.toFixed(1)}
                {unitSuffix}
              </span>
            </div>
            <input
              type="range"
              min={metricKey === 'uplift_ret' ? 0.5 : 20}
              max={metricKey === 'uplift_ret' ? 25 : 95}
              step={0.5}
              value={obsMean}
              onChange={(e) => setObsMean(Number(e.target.value))}
            />
          </div>

          <div className="slider-block" style={{ marginBottom: '0.75rem' }}>
            <div className="slider-header">
              <span className="slider-title" style={{ fontSize: '0.8rem' }}>
                {lang === 'es' ? 'Tamaño Muestral Efectivo (n campo)' : 'Effective Field Sample Size (n)'}
              </span>
              <span className="slider-badge">{sampleN}</span>
            </div>
            <input
              type="range"
              min={0}
              max={2000}
              step={20}
              value={sampleN}
              onChange={(e) => {
                const v = Number(e.target.value);
                setSampleN(v);
                setActivePreset(resolveEvidencePreset(v));
              }}
            />
          </div>

          <div
            style={{
              background: 'var(--bg-inset)',
              border: '1px solid var(--border-hairline)',
              padding: '0.7rem 0.85rem',
              borderRadius: '8px',
              fontSize: '0.74rem',
              color: 'var(--text-silver)',
              lineHeight: 1.45,
            }}
          >
            <strong style={{ color: 'var(--text-white)' }}>
              {lang === 'es' ? 'Jerarquía (μ₀ → θg → y_ig): ' : 'Hierarchy (μ₀ → θg → y_ig): '}
            </strong>
            {lang === 'es'
              ? 'Cada segmento hereda información del nivel institucional y se actualiza proporcionalmente según la muestra levantada en campo.'
              : 'Each segment borrows strength from the institutional level and updates proportionally with collected field evidence.'}
          </div>
        </aside>

        {/* RIGHT ANALYTICAL WORKSPACE */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* 4 KPI CARDS */}
          <div className="model-kpis-row" style={{ marginBottom: 0 }}>
            <div className="kpi-tile coral-tile">
              <div className="kpi-tile-lbl">
                01 ·{' '}
                {bayesianStats.focusedRow
                  ? lang === 'es'
                    ? `POSTERIOR · ${bayesianStats.focusedRow.name.slice(0, 18).toUpperCase()}`
                    : `POSTERIOR · ${bayesianStats.focusedRow.name.slice(0, 18).toUpperCase()}`
                  : lang === 'es'
                    ? 'MEDIA POSTERIOR GLOBAL'
                    : 'GLOBAL POSTERIOR MEAN'}
              </div>
              <div className="kpi-tile-val">
                {bayesianStats.globalPostMean.toFixed(1)}
                {unitSuffix}
              </div>
              <div className="kpi-tile-sub">
                Prior {bayesianStats.activePrior.toFixed(1)}
                {unitSuffix} ·{' '}
                <strong style={{ color: diffMean >= 0 ? emeraldColor : 'var(--coral)' }}>
                  {diffMean >= 0 ? '+' : ''}
                  {diffMean.toFixed(1)} pp
                </strong>
              </div>
            </div>

            <div className="kpi-tile coral-tile">
              <div className="kpi-tile-lbl">
                02 · {lang === 'es' ? 'INTERVALO CREÍBLE (IC 95%)' : '95% CREDIBLE INTERVAL'}
              </div>
              <div className="kpi-tile-val" style={{ fontSize: '1.25rem', lineHeight: 1.25 }}>
                {bayesianStats.globalLow.toFixed(1)}
                {unitSuffix} – {bayesianStats.globalHigh.toFixed(1)}
                {unitSuffix}
              </div>
              <div className="kpi-tile-sub">
                {lang === 'es' ? 'Amplitud:' : 'Width:'} {bayesianStats.icWidth.toFixed(1)} pp (SD{' '}
                {bayesianStats.postSd.toFixed(2)})
              </div>
            </div>

            <div className="kpi-tile ice-tile">
              <div className="kpi-tile-lbl">
                03 · {lang === 'es' ? 'PESO DE LA EVIDENCIA (α)' : 'EVIDENCE WEIGHT (α)'}
              </div>
              <div className="kpi-tile-val">{(bayesianStats.alpha * 100).toFixed(0)}%</div>
              <div className="kpi-tile-sub">
                {lang === 'es' ? 'Encogimiento a prior:' : 'Shrinkage to prior:'}{' '}
                {(bayesianStats.shrinkage * 100).toFixed(0)}%
              </div>
            </div>

            <div className="kpi-tile">
              <div className="kpi-tile-lbl">
                04 · {lang === 'es' ? 'PROB. SUPERAR UMBRAL' : 'PROB. EXCEED TARGET'}
              </div>
              <div className="kpi-tile-val">{bayesianStats.probExceedThreshold.toFixed(1)}%</div>
              <div className="kpi-tile-sub">
                {lang === 'es' ? 'Meta referencia:' : 'Target threshold:'}{' '}
                {bayesianStats.cfg.threshold.toFixed(1)}
                {unitSuffix}
              </div>
            </div>
          </div>

          {/* CHARTS ROW: PRIOR VS POSTERIOR & UNCERTAINTY REDUCTION */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
              gap: '1.25rem',
            }}
          >
            {/* 02 PRIOR VS POSTERIOR BY SEGMENT / COHORT */}
            <ExpandableCard
              lang={lang}
              className="col-span-12 lg:col-span-7"
              modalTitle={
                lang === 'es'
                  ? `Prior vs. Posterior por ${activeDimLabel}`
                  : `Prior vs. Posterior by ${activeDimLabel}`
              }
              title={
                <>
                  <strong style={{ color: 'var(--coral)', marginRight: '0.4rem' }}>02</strong>
                  {lang === 'es'
                    ? `PRIOR VS. POSTERIOR POR ${activeDimLabel.toUpperCase()}`
                    : `PRIOR VS. POSTERIOR BY ${activeDimLabel.toUpperCase()}`}
                </>
              }
              badge={lang === 'es' ? 'ESTIMACIÓN PUNTUAL' : 'POINT ESTIMATE'}
            >
              <div style={{ position: 'relative' }}>
                <svg viewBox="0 0 560 250" style={{ width: '100%', height: '245px', display: 'block' }}>
                  {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                    const tickVal = Math.round(frac * maxBarVal);
                    const y = 18 + 185 - frac * 185;
                    return (
                      <g key={frac}>
                        <line x1="42" y1={y} x2="544" y2={y} stroke={svgGrid} strokeWidth="1" />
                        <text x="36" y={y + 3} textAnchor="end" fill={svgMuted} fontFamily="JetBrains Mono" fontSize="9">
                          {tickVal}
                          {metricKey === 'uplift_ret' ? '' : '%'}
                        </text>
                      </g>
                    );
                  })}

                  {bayesianStats.segRows.map((row, idx) => {
                    const groupW = 502 / bayesianStats.segRows.length;
                    const cx = 42 + idx * groupW + groupW / 2;
                    const barW = Math.min(26, groupW * 0.28);
                    const hPrior = Math.max(2, (row.segPrior / maxBarVal) * 185);
                    const hPost = Math.max(2, (row.segPost / maxBarVal) * 185);
                    const isHovered = hoverSegIdx === idx;
                    return (
                      <g
                        key={row.id}
                        style={{
                          cursor: 'pointer',
                          opacity: hoverSegIdx !== null && !isHovered ? 0.55 : 1,
                        }}
                        onMouseEnter={() => setHoverSegIdx(idx)}
                        onMouseLeave={() => setHoverSegIdx(null)}
                      >
                        <rect
                          x={cx - barW - 3}
                          y={203 - hPrior}
                          width={barW}
                          height={hPrior}
                          rx="3"
                          fill={isLight ? 'rgba(255,84,62,0.75)' : 'rgba(255,84,62,0.55)'}
                          stroke="#FF543E"
                          strokeWidth="1"
                        />
                        <rect
                          x={cx + 3}
                          y={203 - hPost}
                          width={barW}
                          height={hPost}
                          rx="3"
                          fill={emeraldColor}
                        />
                        <text
                          x={cx - barW / 2 - 3}
                          y={198 - hPrior}
                          textAnchor="middle"
                          fill="#FF543E"
                          fontFamily="JetBrains Mono"
                          fontSize="8.5"
                          fontWeight="700"
                        >
                          {row.segPrior.toFixed(1)}
                        </text>
                        <text
                          x={cx + barW / 2 + 3}
                          y={198 - hPost}
                          textAnchor="middle"
                          fill={emeraldColor}
                          fontFamily="JetBrains Mono"
                          fontSize="8.5"
                          fontWeight="700"
                        >
                          {row.segPost.toFixed(1)}
                        </text>
                        <text
                          x={cx}
                          y="222"
                          textAnchor="middle"
                          fill={svgText}
                          fontFamily="Plus Jakarta Sans"
                          fontSize="9.5"
                          fontWeight="600"
                        >
                          {row.shortLabel.slice(0, 15)}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                {hoverSegIdx !== null && bayesianStats.segRows[hoverSegIdx] && (
                  <div
                    className="font-mono-tech"
                    style={{
                      position: 'absolute',
                      top: '8px',
                      right: '12px',
                      background: tooltipBg,
                      border: `1px solid ${tooltipBorder}`,
                      padding: '0.45rem 0.65rem',
                      borderRadius: '6px',
                      fontSize: '0.68rem',
                      color: svgText,
                      pointerEvents: 'none',
                    }}
                  >
                    <div>
                      <strong>{bayesianStats.segRows[hoverSegIdx].name}</strong>
                    </div>
                    <div>
                      Prior: {bayesianStats.segRows[hoverSegIdx].segPrior.toFixed(1)}
                      {unitSuffix} · Campo: {bayesianStats.segRows[hoverSegIdx].segObs.toFixed(1)}
                      {unitSuffix}
                    </div>
                    <div style={{ color: emeraldColor }}>
                      Posterior: {bayesianStats.segRows[hoverSegIdx].segPost.toFixed(1)}
                      {unitSuffix} (IC95: {bayesianStats.segRows[hoverSegIdx].icLow.toFixed(1)}–
                      {bayesianStats.segRows[hoverSegIdx].icHigh.toFixed(1)})
                    </div>
                  </div>
                )}
              </div>

              <div
                className="font-mono-tech"
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  gap: '1.25rem',
                  fontSize: '0.65rem',
                  color: 'var(--text-silver)',
                }}
              >
                <span style={{ color: '#FF543E' }}>
                  ■ {lang === 'es' ? 'Prior Institucional' : 'Institutional Prior'}
                </span>
                <span style={{ color: emeraldColor }}>
                  ■ {lang === 'es' ? 'Posterior Actualizado' : 'Updated Posterior'}
                </span>
              </div>
            </ExpandableCard>

            {/* 03 UNCERTAINTY REDUCTION VS SAMPLE SIZE */}
            <ExpandableCard
              lang={lang}
              className="col-span-12 lg:col-span-5"
              modalTitle={lang === 'es' ? 'Reducción de Incertidumbre (SE Posterior vs n)' : 'Uncertainty Reduction (Posterior SE vs n)'}
              title={
                <>
                  <strong style={{ color: 'var(--coral)', marginRight: '0.4rem' }}>03</strong>
                  {lang === 'es' ? 'REDUCCIÓN DE INCERTIDUMBRE' : 'UNCERTAINTY REDUCTION'}
                </>
              }
              badge={lang === 'es' ? 'SE POSTERIOR VS n' : 'POSTERIOR SE VS n'}
            >
              <div style={{ position: 'relative' }}>
                <svg viewBox="0 0 390 245" style={{ width: '100%', height: '245px', display: 'block' }}>
                  <defs>
                    <linearGradient id="bayesUncFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={lineColor} stopOpacity="0.22" />
                      <stop offset="100%" stopColor={lineColor} stopOpacity="0.02" />
                    </linearGradient>
                  </defs>

                  {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                    const tickVal = (frac * maxSeVal).toFixed(1);
                    const y = padT + plotH - frac * plotH;
                    return (
                      <g key={frac}>
                        <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke={svgGrid} strokeWidth="1" />
                        <text x={padL - 6} y={y + 3} textAnchor="end" fill={svgMuted} fontFamily="JetBrains Mono" fontSize="8.8">
                          {tickVal}
                        </text>
                      </g>
                    );
                  })}

                  <path d={uncAreaPath} fill="url(#bayesUncFill)" />
                  <polyline
                    points={uncPolyline}
                    fill="none"
                    stroke={lineColor}
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* Active n marker */}
                  <line
                    x1={activeMarkerX}
                    y1={padT}
                    x2={activeMarkerX}
                    y2={padT + plotH}
                    stroke="#FF543E"
                    strokeDasharray="4 3"
                    strokeWidth="1.4"
                  />
                  <circle
                    cx={activeMarkerX}
                    cy={activeMarkerY}
                    r="4.5"
                    fill="#FF543E"
                    stroke={tooltipBg}
                    strokeWidth="1.5"
                  />

                  {uncPoints.map((pt, idx) => (
                    <g
                      key={pt.n}
                      style={{ cursor: 'pointer' }}
                      onMouseEnter={() => setHoverNIdx(idx)}
                      onMouseLeave={() => setHoverNIdx(null)}
                    >
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={hoverNIdx === idx ? 5 : 3.4}
                        fill={lineColor}
                        stroke={tooltipBg}
                        strokeWidth="1.4"
                      />
                      <text
                        x={pt.x}
                        y={padT + plotH + 16}
                        textAnchor="middle"
                        fill={svgMuted}
                        fontFamily="JetBrains Mono"
                        fontSize="8.5"
                      >
                        n={pt.n}
                      </text>
                    </g>
                  ))}
                </svg>

                {hoverNIdx !== null && uncPoints[hoverNIdx] && (
                  <div
                    className="font-mono-tech"
                    style={{
                      position: 'absolute',
                      top: '8px',
                      right: '10px',
                      background: tooltipBg,
                      border: `1px solid ${tooltipBorder}`,
                      padding: '0.4rem 0.6rem',
                      borderRadius: '6px',
                      fontSize: '0.68rem',
                      color: svgText,
                      pointerEvents: 'none',
                    }}
                  >
                    n = {uncPoints[hoverNIdx].n} · SE = {uncPoints[hoverNIdx].se.toFixed(2)} pp
                  </div>
                )}
              </div>

              <div
                className="font-mono-tech"
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  gap: '1rem',
                  fontSize: '0.64rem',
                  color: 'var(--text-silver)',
                }}
              >
                <span style={{ color: svgText }}>
                  ■ {lang === 'es' ? 'Error Estándar Posterior (pp)' : 'Posterior Std Error (pp)'}
                </span>
                <span style={{ color: '#FF543E' }}>
                  ┆ n={sampleN} ({bayesianStats.postSd.toFixed(2)} pp)
                </span>
              </div>
            </ExpandableCard>
          </div>

          {/* 04 HIERARCHICAL SEGMENT TABLE */}
          <ExpandableCard
            lang={lang}
            modalTitle={
              lang === 'es'
                ? `Tabla Jerárquica por Segmento (${activeClient.clientName.split('·')[0].split('—')[0].trim()})`
                : `Hierarchical Segment Table (${activeClient.clientName.split('·')[0].split('—')[0].trim()})`
            }
            title={
              <>
                <strong style={{ color: 'var(--coral)', marginRight: '0.4rem' }}>04</strong>
                {lang === 'es'
                  ? `TABLA JERÁRQUICA POR SEGMENTO (${activeClient.clientName.split('·')[0].split('—')[0].trim()})`
                  : `HIERARCHICAL SEGMENT TABLE (${activeClient.clientName.split('·')[0].split('—')[0].trim()})`}
              </>
            }
            badge="PRIOR · CAMPO · POSTERIOR · IC 95%"
          >
            <div className="tech-table-wrap">
              <table className="tech-table">
                <thead>
                  <tr>
                    <SortableTh sortKey="name" sort={segRowsSort}>
                      {lang === 'es' ? 'Segmento' : 'Segment'}
                    </SortableTh>
                    <SortableTh sortKey="segPrior" sort={segRowsSort} align="right">
                      Prior
                    </SortableTh>
                    <SortableTh sortKey="segObs" sort={segRowsSort} align="right">
                      {lang === 'es' ? 'Obs. Campo' : 'Field Obs.'}
                    </SortableTh>
                    <SortableTh sortKey="segN" sort={segRowsSort} align="right">
                      n Seg.
                    </SortableTh>
                    <SortableTh sortKey="segPost" sort={segRowsSort} align="right">
                      Posterior
                    </SortableTh>
                    <SortableTh sortKey="icLow" sort={segRowsSort} align="right">
                      IC 95%
                    </SortableTh>
                  </tr>
                </thead>
                <tbody>
                  {segRowsPag.pageItems.map((row) => (
                    <tr key={row.id}>
                      <td style={{ fontWeight: 700 }}>{row.name}</td>
                      <td className="num-cell" style={{ color: 'var(--coral)', fontWeight: 700 }}>
                        {row.segPrior.toFixed(1)}
                        {unitSuffix}
                      </td>
                      <td className="num-cell">
                        {row.segObs.toFixed(1)}
                        {unitSuffix}
                      </td>
                      <td className="num-cell">{row.segN}</td>
                      <td className="num-cell" style={{ color: emeraldColor, fontWeight: 800 }}>
                        {row.segPost.toFixed(1)}
                        {unitSuffix}
                      </td>
                      <td className="num-cell">
                        {row.icLow.toFixed(1)}
                        {unitSuffix} – {row.icHigh.toFixed(1)}
                        {unitSuffix}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <TablePagination
              lang={lang}
              page={segRowsPag.page}
              pageSize={segRowsPag.pageSize}
              totalItems={segRowsPag.totalItems}
              totalPages={segRowsPag.totalPages}
              startIndex={segRowsPag.startIndex}
              endIndex={segRowsPag.endIndex}
              onPageChange={segRowsPag.setPage}
              onPageSizeChange={segRowsPag.setPageSize}
              pageSizeOptions={[5, 10, 25]}
              itemLabel={{ es: 'segmentos', en: 'segments' }}
            />

            <p style={{ fontSize: '0.74rem', color: 'var(--text-silver)', marginTop: '0.65rem', lineHeight: 1.45 }}>
              {lang === 'es'
                ? 'Uso práctico: Cuando un segmento tiene pocos casos en focus groups o encuestas piloto, el modelo aplica encogimiento parcial (partial pooling) hacia el promedio institucional en lugar de sobre-reaccionar al ruido muestral.'
                : 'Practical use: When a segment has small sample counts in focus groups or pilot surveys, partial pooling shrinks extreme noise toward the institutional hyperprior.'}
            </p>
          </ExpandableCard>

          {/* 05 CRM INTEGRATION PAYLOAD */}
          <ExpandableCard
            lang={lang}
            modalTitle={lang === 'es' ? 'Integración CRM / Control de Gestión' : 'CRM / Control Module Integration Payload'}
            title={
              <>
                <strong style={{ color: 'var(--coral)', marginRight: '0.4rem' }}>05</strong>
                {lang === 'es'
                  ? 'INTEGRACIÓN CRM / CONTROL DE GESTIÓN (MÓDULO PREDICTIVO)'
                  : 'CRM / CONTROL MODULE INTEGRATION PAYLOAD'}
              </>
            }
            badge="JSON · 46y2/control_de_proyectos"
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
                border: '1px solid rgba(255,75,62,0.4)',
                borderRadius: '8px',
                fontSize: '0.72rem',
                marginBottom: '0.75rem',
              }}
            >
              <span>
                {lang === 'es' ? 'Estado del enlace:' : 'Link status:'}{' '}
                <strong style={{ color: crmStatusMsg ? emeraldColor : 'var(--coral)' }}>
                  {crmStatusMsg ||
                    (lang === 'es'
                      ? 'Listo para exportar / postMessage'
                      : 'Ready for JSON export / postMessage')}
                </strong>
              </span>
              <span style={{ color: 'var(--text-muted)' }}>
                {crmTimestamp || (lang === 'es' ? 'Sin envío aún' : 'Not emitted yet')}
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
              {JSON.stringify(latestCrmPayload, null, 2)}
            </pre>
          </ExpandableCard>
        </div>
      </div>

      <SimulationDiagnosis
        lang={lang}
        modelName={lang === 'es' ? 'Bayesiano Jerárquico (Partial Pooling)' : 'Hierarchical Bayesian (Partial Pooling)'}
        verdictLabel={
          bayesianStats.probExceedThreshold >= 70
            ? lang === 'es'
              ? `CONFIANZA ALTA (${bayesianStats.probExceedThreshold.toFixed(0)}% > META)`
              : `HIGH CONFIDENCE (${bayesianStats.probExceedThreshold.toFixed(0)}% > TARGET)`
            : lang === 'es'
            ? `EVIDENCIA INSUFICIENTE (${bayesianStats.probExceedThreshold.toFixed(0)}% > META)`
            : `EVIDENCE NEEDED (${bayesianStats.probExceedThreshold.toFixed(0)}% > TARGET)`
        }
        verdictTone={bayesianStats.probExceedThreshold >= 65 ? 'emerald' : 'coral'}
        executiveSummary={
          lang === 'es'
            ? `Con muestra efectiva n=${sampleN} y fuerza de prior κ₀=${priorStrength}, la evidencia de campo aporta ${(bayesianStats.alpha * 100).toFixed(0)}% de peso sobre la creencia previa. La media posterior converge a ${bayesianStats.globalPostMean.toFixed(1)}${unitSuffix} (IC 95%: ${bayesianStats.globalLow.toFixed(1)}–${bayesianStats.globalHigh.toFixed(1)}${unitSuffix}), con ${bayesianStats.probExceedThreshold.toFixed(1)}% de probabilidad de superar la meta (${bayesianStats.cfg.threshold}${unitSuffix}).`
            : `With field sample n=${sampleN} and prior strength κ₀=${priorStrength}, empirical evidence receives ${(bayesianStats.alpha * 100).toFixed(0)}% weight. Posterior mean converges to ${bayesianStats.globalPostMean.toFixed(1)}${unitSuffix} (95% CrI: ${bayesianStats.globalLow.toFixed(1)}–${bayesianStats.globalHigh.toFixed(1)}${unitSuffix}) with ${bayesianStats.probExceedThreshold.toFixed(1)}% chance to exceed target.`
        }
        assumptions={[
          {
            label: lang === 'es' ? 'Prior Institucional (μ₀ / κ₀)' : 'Institutional Prior (μ₀ / κ₀)',
            value: `${priorMean.toFixed(1)}${unitSuffix} · κ₀=${priorStrength}`,
          },
          {
            label: lang === 'es' ? 'Observación Campo & Muestra' : 'Field Mean & Sample (n)',
            value: `${obsMean.toFixed(1)}${unitSuffix} · n=${sampleN}`,
          },
          {
            label: lang === 'es' ? 'Heterogeneidad Segmentos (τ)' : 'Segment Heterogeneity (τ)',
            value: `${tauHetero.toFixed(1)} pp`,
          },
          {
            label: lang === 'es' ? 'Umbral Meta Referencia' : 'Target Threshold',
            value: `${bayesianStats.cfg.threshold.toFixed(1)}${unitSuffix}`,
          },
        ]}
        resultsSummary={[
          {
            label: lang === 'es' ? 'Media Posterior Global' : 'Global Posterior Mean',
            value: `${bayesianStats.globalPostMean.toFixed(1)}${unitSuffix}`,
            tone: bayesianStats.globalPostMean >= bayesianStats.cfg.threshold ? 'emerald' : 'coral',
          },
          {
            label: lang === 'es' ? 'Intervalo Creíble (IC 95%)' : '95% Credible Interval',
            value: `${bayesianStats.globalLow.toFixed(1)}–${bayesianStats.globalHigh.toFixed(1)}${unitSuffix}`,
          },
          {
            label: lang === 'es' ? 'Peso Evidencia (α) / SD' : 'Evidence Weight (α) / SD',
            value: `${(bayesianStats.alpha * 100).toFixed(0)}% · ±${bayesianStats.postSd.toFixed(2)}`,
          },
          {
            label: lang === 'es' ? 'Prob. Superar Umbral' : 'Prob. Exceed Target',
            value: `${bayesianStats.probExceedThreshold.toFixed(1)}%`,
            tone: bayesianStats.probExceedThreshold >= 65 ? 'emerald' : 'coral',
          },
        ]}
        risks={[
          {
            title:
              lang === 'es'
                ? 'Sobre-encogimiento en nichos submuestreados'
                : 'Over-shrinkage in under-sampled niches',
            detail:
              lang === 'es'
                ? `Con n=${sampleN}, cada segmento promedia ~${Math.round(sampleN / Math.max(1, bayesianStats.segRows.length))} casos; si la heterogeneidad τ>${tauHetero.toFixed(1)}pp es alta, los nichos más críticos se suavizan hacia la media.`
                : `At n=${sampleN}, each cluster averages ~${Math.round(sampleN / Math.max(1, bayesianStats.segRows.length))} cases, masking extreme tail variance if τ is high.`,
            severity: sampleN < 300 ? 'ALTO' : 'BAJO',
          },
          {
            title:
              lang === 'es'
                ? 'Incertidumbre residual pre-piloto'
                : 'Pre-pilot residual interval width',
            detail:
              lang === 'es'
                ? `La amplitud actual de ${bayesianStats.icWidth.toFixed(1)} pp aún deja margen de error relevante para comprometer presupuesto sin piloto controlado.`
                : `Current 95% CrI width of ${bayesianStats.icWidth.toFixed(1)} pp warrants staged field validation before full capex rollout.`,
            severity: bayesianStats.icWidth > 6 ? 'MEDIO' : 'BAJO',
          },
        ]}
        proposals={[
          {
            action:
              lang === 'es'
                ? 'Escalar muestreo estratificado hacia n ≥ 450 casos'
                : 'Scale stratified survey toward n ≥ 450',
            impact:
              lang === 'es'
                ? 'Reduce el error estándar posterior bajo ±1.3 pp y eleva el peso empírico α sobre 75%.'
                : 'Cuts posterior standard error below ±1.3 pp and raises empirical weight α above 75%.',
            tag: lang === 'es' ? 'EVIDENCIA CAMPO' : 'FIELD POWER',
          },
          {
            action:
              lang === 'es'
                ? 'Recalibrar Monte Carlo y Beneficios con el posterior IC 95%'
                : 'Feed 95% CrI bounds back into Monte Carlo',
            impact:
              lang === 'es'
                ? 'Sustituir los priors supuestos por los posteriors segmentados acota la varianza del VAN P10–P90.'
                : 'Replaces initial expert priors with field posteriors to tighten P10–P90 NPV spread.',
            tag: lang === 'es' ? 'CIERRE CICLO' : 'LOOP CLOSURE',
          },
        ]}
        onOpenGeneralReport={onOpenGeneralReport}
      />
    </div>
  );
}
