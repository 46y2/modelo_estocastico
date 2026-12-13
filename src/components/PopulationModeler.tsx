import { Download, Plus, RotateCcw, Sliders, Trash2, UploadCloud } from 'lucide-react';
import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import {
  type ClientDatasetProfile,
  type ClientSegment,
  computeArancelFromAnnualArpu,
  type Language,
  type SyntheticRecord,
} from '../data/advisoryData';
import { IPLACEX_CAREER_CATALOG } from '../data/educationCatalog';
import { buildFullPackageTemplate } from '../utils/packageImporter';
import { ExpandableCard } from './ExpandableCard';

type MetricAxisKey = 'churn' | 'engagement' | 'belonging' | 'arpu';

interface DraftSegment {
  id: string;
  nameEs: string;
  nameEn: string;
  weight: number;
  baseChurnPct: number;
  engagementScore: number;
  belongingScore: number;
  arpuAnnual: number;
  priceSensitivity: number;
  primaryDriverEs: string;
  primaryDriverEn: string;
  surveyProbeEs: string;
  surveyProbeEn: string;
}

export type TargetErrorMarginPct = 5 | 3 | 2 | 1;
export const TARGET_ERROR_OPTIONS: TargetErrorMarginPct[] = [5, 3, 2, 1];

export function computeSamplingStats(sampleN: number, populationN: number) {
  const N = Math.max(2, Math.round(populationN));
  const n = Math.max(1, Math.min(N, Math.round(sampleN)));
  const fpc = N > 1 ? Math.sqrt(Math.max(0, (N - n) / (N - 1))) : 0;
  const sePct = Math.sqrt(0.25 / n) * fpc * 100;
  const me95Pct = 1.96 * sePct;
  return {
    n,
    N,
    fpc,
    sePct: +sePct.toFixed(2),
    me95Pct: +me95Pct.toFixed(2),
  };
}

export function requiredSampleSizeForError(
  errorPct: TargetErrorMarginPct,
  populationN: number
): number {
  const N = Math.max(2, Math.round(populationN));
  const e = errorPct / 100;
  const n0 = (1.96 * 1.96 * 0.25) / (e * e);
  return Math.min(N, Math.ceil(n0 / (1 + (n0 - 1) / N)));
}

interface PopulationModelerProps {
  lang: Language;
  activeClient: ClientDatasetProfile;
  records: SyntheticRecord[];
  targetErrorPct: TargetErrorMarginPct;
  onChangeTargetErrorPct: (val: TargetErrorMarginPct) => void;
  onSamplingPreviewChange?: (sampleN: number, populationN: number) => void;
  onApplyModeledPackage: (rawJson: unknown, sourceFileName: string) => void;
  onNotify?: (msg: string) => void;
}

const SEGMENT_COLORS = ['#FF4B3E', '#38BDF8', '#4FD1A5', '#F5B942', '#A78BFA', '#FB7185'];

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function seededUniform(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function seededNormal(seed: number): number {
  const u1 = Math.max(1e-6, seededUniform(seed * 2 + 1));
  const u2 = seededUniform(seed * 2 + 2);
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function gaussianPdf(x: number, mean: number, sd: number): number {
  const safeSd = Math.max(0.5, sd);
  const z = (x - mean) / safeSd;
  return Math.exp(-0.5 * z * z) / (safeSd * Math.sqrt(2 * Math.PI));
}

function segmentsToDraft(segments: ClientSegment[] = []): DraftSegment[] {
  return segments.map((s, idx) => ({
    id: s.id || `seg-${idx + 1}`,
    nameEs: s.name?.es || `Segmento ${idx + 1}`,
    nameEn: s.name?.en || s.name?.es || `Segment ${idx + 1}`,
    weight: Math.max(1, Number(s.sharePct) || 20),
    baseChurnPct: Number(s.baseChurnPct) || 25,
    engagementScore: Number(s.engagementScore) || 60,
    belongingScore: Number(s.belongingScore) || 55,
    arpuAnnual: Number(s.arpuAnnual) || 1000,
    priceSensitivity: Number(s.priceSensitivity) || 60,
    primaryDriverEs: s.primaryDriver?.es || '',
    primaryDriverEn: s.primaryDriver?.en || '',
    surveyProbeEs: s.surveyProbe?.es || '',
    surveyProbeEn: s.surveyProbe?.en || '',
  }));
}

function normalizeWeightsTo100(weights: number[]): number[] {
  if (weights.length === 0) return [];
  const total = weights.reduce((a, b) => a + Math.max(0, b), 0);
  if (total <= 0) {
    const eq = Math.floor(100 / weights.length);
    return weights.map((_, i) => (i === 0 ? 100 - eq * (weights.length - 1) : eq));
  }
  const exact = weights.map((w) => (Math.max(0, w) / total) * 100);
  const floors = exact.map((v) => Math.floor(v));
  const remainder = 100 - floors.reduce((a, b) => a + b, 0);
  const order = exact
    .map((v, idx) => ({ idx, frac: v - floors[idx] }))
    .sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < remainder; i++) {
    floors[order[i % order.length].idx] += 1;
  }
  return floors;
}

function generateModeledRecords(
  client: ClientDatasetProfile,
  modeledSegments: ClientSegment[],
  rowCount: number,
  dispersionScale: number
): SyntheticRecord[] {
  if (modeledSegments.length === 0 || rowCount <= 0) return [];

  const exactCounts = modeledSegments.map((s) => (s.sharePct / 100) * rowCount);
  const counts = exactCounts.map((c) => Math.floor(c));
  const rem = rowCount - counts.reduce((a, b) => a + b, 0);
  const order = exactCounts
    .map((c, idx) => ({ idx, frac: c - counts[idx] }))
    .sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < rem; i++) {
    counts[order[i % order.length].idx] += 1;
  }

  // O(n) exact proportional interleaving across segments (scales smoothly up to n=9,600+)
  const interleaved: ClientSegment[] = [];
  const emitted = new Array<number>(modeledSegments.length).fill(0);
  for (let i = 0; i < rowCount; i++) {
    let bestIdx = 0;
    let bestDeficit = -Infinity;
    for (let s = 0; s < modeledSegments.length; s++) {
      if (emitted[s] >= counts[s]) continue;
      const targetSoFar = ((i + 1) * counts[s]) / rowCount;
      const deficit = targetSoFar - emitted[s];
      if (deficit > bestDeficit) {
        bestDeficit = deficit;
        bestIdx = s;
      }
    }
    interleaved.push(modeledSegments[bestIdx]);
    emitted[bestIdx] += 1;
  }

  const isEdu = client.industry === 'education';
  const rows: SyntheticRecord[] = [];

  for (let i = 0; i < interleaved.length; i++) {
    const seg = interleaved[i];
    const seedBase = (i + 1) * 31 + seg.baseChurnPct * 7 + seg.arpuAnnual * 0.13;

    const zChurn = seededNormal(seedBase + 1) * dispersionScale;
    const zEng = seededNormal(seedBase + 2) * dispersionScale;
    const zBel = seededNormal(seedBase + 3) * dispersionScale;
    const zSpend = seededNormal(seedBase + 4) * dispersionScale;

    const tenure = Math.max(1, Math.min(36, Math.round(3 + seededUniform(seedBase + 5) * 28)));
    const engagementIdx = Math.round(clamp(seg.engagementScore + zEng * 9.5, 12, 99));
    const belongingIdx = Math.round(clamp(seg.belongingScore + zBel * 9.0, 12, 99));
    const monthlySpendUsd = Math.max(
      12,
      Math.round((seg.arpuAnnual / 12) * clamp(1 + zSpend * 0.11, 0.55, 1.55))
    );
    const benefitAdoption = Math.round(clamp(seededUniform(seedBase + 6) * 4, 0, 4));
    const churnRiskPct = Math.round(clamp(seg.baseChurnPct + zChurn * 8.5, 3, 92));

    let status: SyntheticRecord['status'] = 'Active';
    if (churnRiskPct >= 58) status = 'Churned';
    else if (churnRiskPct >= 38) status = 'At Risk';
    else if (belongingIdx >= 70 && engagementIdx >= 74 && churnRiskPct < 24) status = 'Promoter';

    const prog = isEdu
      ? IPLACEX_CAREER_CATALOG[
          (i * 7 + Math.floor(i / IPLACEX_CAREER_CATALOG.length)) % IPLACEX_CAREER_CATALOG.length
        ]
      : undefined;

    rows.push({
      recordId: `${client.id.slice(0, 3).toUpperCase()}-${String(1001 + i)}`,
      segment: seg.name.es,
      ...(prog
        ? {
            area: prog.area,
            carreraId: prog.carreraId,
            carrera: prog.carrera,
            nivel:
              prog.nivel === 'Profesional / Ingeniería'
                ? 'Profesional / Ingeniería (4 años)'
                : 'Técnico Nivel Superior (2–2.5 años)',
            modalidad: prog.modalidad,
            duracionBimestres: prog.duracionBimestres,
            duracionAnos: prog.duracionAnos,
            arancelAnualPromedioClp: prog.arancelAnualPromedioClp,
          }
        : {}),
      tenureMonths: tenure,
      monthlySpendUsd,
      engagementIdx,
      belongingIdx,
      benefitAdoption,
      churnRiskPct,
      status,
    });
  }

  return rows;
}

export function PopulationModeler({
  lang,
  activeClient,
  records,
  targetErrorPct,
  onChangeTargetErrorPct,
  onSamplingPreviewChange,
  onApplyModeledPackage,
  onNotify,
}: PopulationModelerProps) {
  const [drafts, setDrafts] = useState<DraftSegment[]>(() => segmentsToDraft(activeClient.segments));
  const [metricAxis, setMetricAxis] = useState<MetricAxisKey>('churn');
  const [activeUsersDraft, setActiveUsersDraft] = useState<number>(activeClient.activeUsers);
  const [volatilityDraft, setVolatilityDraft] = useState<number>(activeClient.volatilityPct);
  const minSampleN = Math.min(25, Math.max(10, activeUsersDraft));
  const req1PctN = useMemo(
    () => requiredSampleSizeForError(1, activeUsersDraft),
    [activeUsersDraft]
  );
  const maxSampleN = Math.max(minSampleN, Math.min(activeUsersDraft, req1PctN));

  const [targetSampleN, setTargetSampleN] = useState<number>(() => {
    const initialMax = Math.max(
      25,
      Math.min(activeClient.activeUsers, requiredSampleSizeForError(1, activeClient.activeUsers))
    );
    return clamp(records.length || 100, Math.min(25, activeClient.activeUsers), initialMax);
  });
  const [scenarioTag, setScenarioTag] = useState<string>(
    lang === 'es' ? 'poblacion_modelada_v1' : 'modeled_population_v1'
  );
  const [hoveredX, setHoveredX] = useState<number | null>(null);
  const [showSubCurves, setShowSubCurves] = useState<boolean>(true);

  useEffect(() => {
    const nextMax = Math.max(
      25,
      Math.min(activeClient.activeUsers, requiredSampleSizeForError(1, activeClient.activeUsers))
    );
    const nextMin = Math.min(25, Math.max(10, activeClient.activeUsers));
    setDrafts(segmentsToDraft(activeClient.segments));
    setActiveUsersDraft(activeClient.activeUsers);
    setVolatilityDraft(activeClient.volatilityPct);
    setTargetSampleN(clamp(records.length || 100, nextMin, nextMax));
  }, [
    activeClient.id,
    activeClient.segments,
    activeClient.activeUsers,
    activeClient.volatilityPct,
    records.length,
  ]);

  // Keep targetSampleN within dynamic [minSampleN, maxSampleN] if user edits population N
  useEffect(() => {
    setTargetSampleN((prev) => clamp(prev, minSampleN, maxSampleN));
  }, [minSampleN, maxSampleN]);

  useEffect(() => {
    onSamplingPreviewChange?.(targetSampleN, activeUsersDraft);
  }, [targetSampleN, activeUsersDraft, onSamplingPreviewChange]);

  const samplingStats = useMemo(
    () => computeSamplingStats(targetSampleN, activeUsersDraft),
    [targetSampleN, activeUsersDraft]
  );

  const errorTableRows = useMemo(
    () =>
      TARGET_ERROR_OPTIONS.map((errPct) => {
        const reqN = requiredSampleSizeForError(errPct, activeUsersDraft);
        const gap = Math.max(0, reqN - targetSampleN);
        return { errPct, reqN, gap, met: gap === 0 };
      }),
    [activeUsersDraft, targetSampleN]
  );

  const baseVol = Math.max(4, activeClient.volatilityPct || 14);
  const dispersionScale = clamp(volatilityDraft / baseVol, 0.45, 2.2);

  const normalizedShares = useMemo(
    () => normalizeWeightsTo100(drafts.map((d) => d.weight)),
    [drafts]
  );

  const arpuBounds = useMemo(() => {
    const vals = [...activeClient.segments.map((s) => s.arpuAnnual), activeClient.annualArpuUsd];
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    const floor = Math.max(50, Math.floor((minV * 0.4) / 25) * 25);
    const ceil = Math.max(floor + 500, Math.ceil((maxV * 1.8) / 50) * 50);
    return { min: floor, max: ceil, step: ceil - floor > 3000 ? 50 : 25 };
  }, [activeClient.segments, activeClient.annualArpuUsd]);

  const axisMeta = useMemo(() => {
    switch (metricAxis) {
      case 'engagement':
        return {
          label: lang === 'es' ? 'Índice de Engagement (0–100)' : 'Engagement Index (0–100)',
          short: 'Engagement',
          min: 0,
          max: 100,
          baseSd: 9.5,
          unit: 'pts',
          threshold: null as number | null,
          pickDraft: (d: DraftSegment) => d.engagementScore,
          pickSeg: (s: ClientSegment) => s.engagementScore,
          fmt: (v: number) => `${Math.round(v)}`,
        };
      case 'belonging':
        return {
          label: lang === 'es' ? 'Índice de Pertenencia (0–100)' : 'Belonging Index (0–100)',
          short: lang === 'es' ? 'Pertenencia' : 'Belonging',
          min: 0,
          max: 100,
          baseSd: 9.0,
          unit: 'pts',
          threshold: null as number | null,
          pickDraft: (d: DraftSegment) => d.belongingScore,
          pickSeg: (s: ClientSegment) => s.belongingScore,
          fmt: (v: number) => `${Math.round(v)}`,
        };
      case 'arpu':
        return {
          label: lang === 'es' ? 'ARPU Anual por Segmento (USD)' : 'Annual ARPU by Segment (USD)',
          short: 'ARPU',
          min: arpuBounds.min,
          max: arpuBounds.max,
          baseSd: Math.max(60, (arpuBounds.max - arpuBounds.min) * 0.085),
          unit: 'USD',
          threshold: null as number | null,
          pickDraft: (d: DraftSegment) => d.arpuAnnual,
          pickSeg: (s: ClientSegment) => s.arpuAnnual,
          fmt: (v: number) => `$${Math.round(v).toLocaleString()}`,
        };
      case 'churn':
      default:
        return {
          label: lang === 'es' ? 'Distribución de Riesgo de Churn (%)' : 'Churn Risk Distribution (%)',
          short: lang === 'es' ? 'Riesgo Churn' : 'Churn Risk',
          min: 0,
          max: 80,
          baseSd: 8.5,
          unit: '%',
          threshold: 38,
          pickDraft: (d: DraftSegment) => d.baseChurnPct,
          pickSeg: (s: ClientSegment) => s.baseChurnPct,
          fmt: (v: number) => `${v.toFixed(1)}%`,
        };
    }
  }, [metricAxis, lang, arpuBounds]);

  const summaryStats = useMemo(() => {
    const baseShares = normalizeWeightsTo100(activeClient.segments.map((s) => s.sharePct));
    const baseChurn = activeClient.segments.reduce(
      (acc, s, i) => acc + s.baseChurnPct * (baseShares[i] / 100),
      0
    );
    const baseArpu = activeClient.segments.reduce(
      (acc, s, i) => acc + s.arpuAnnual * (baseShares[i] / 100),
      0
    );
    const baseEng = activeClient.segments.reduce(
      (acc, s, i) => acc + s.engagementScore * (baseShares[i] / 100),
      0
    );
    const baseBel = activeClient.segments.reduce(
      (acc, s, i) => acc + s.belongingScore * (baseShares[i] / 100),
      0
    );

    const modChurn = drafts.reduce(
      (acc, d, i) => acc + d.baseChurnPct * ((normalizedShares[i] || 0) / 100),
      0
    );
    const modArpu = drafts.reduce(
      (acc, d, i) => acc + d.arpuAnnual * ((normalizedShares[i] || 0) / 100),
      0
    );
    const modEng = drafts.reduce(
      (acc, d, i) => acc + d.engagementScore * ((normalizedShares[i] || 0) / 100),
      0
    );
    const modBel = drafts.reduce(
      (acc, d, i) => acc + d.belongingScore * ((normalizedShares[i] || 0) / 100),
      0
    );

    const calcAtRiskPct = (means: number[], shares: number[], sd: number): number => {
      const steps = 120;
      const dx = 100 / steps;
      let totalArea = 0;
      let riskArea = 0;
      for (let i = 0; i <= steps; i++) {
        const x = i * dx;
        let y = 0;
        for (let k = 0; k < means.length; k++) {
          y += (shares[k] / 100) * gaussianPdf(x, means[k], sd);
        }
        totalArea += y;
        if (x >= 38) riskArea += y;
      }
      return totalArea > 0 ? Math.round((riskArea / totalArea) * 100) : 0;
    };

    const baseAtRiskPct = calcAtRiskPct(
      activeClient.segments.map((s) => s.baseChurnPct),
      baseShares,
      8.5
    );
    const modAtRiskPct = calcAtRiskPct(
      drafts.map((d) => d.baseChurnPct),
      normalizedShares,
      8.5 * dispersionScale
    );

    return {
      baseChurn: +baseChurn.toFixed(1),
      modChurn: +modChurn.toFixed(1),
      baseRet: +(100 - baseChurn).toFixed(1),
      modRet: +(100 - modChurn).toFixed(1),
      baseArpu: Math.round(baseArpu),
      modArpu: Math.round(modArpu),
      baseEng: Math.round(baseEng),
      modEng: Math.round(modEng),
      baseBel: Math.round(baseBel),
      modBel: Math.round(modBel),
      baseAtRiskPct,
      modAtRiskPct,
    };
  }, [activeClient.segments, drafts, normalizedShares, dispersionScale]);

  const chartData = useMemo(() => {
    const N = 96;
    const { min, max, baseSd, pickDraft, pickSeg } = axisMeta;
    const modSd = baseSd * dispersionScale;
    const baseShares = normalizeWeightsTo100(activeClient.segments.map((s) => s.sharePct));

    const xs: number[] = [];
    const baseYs: number[] = [];
    const modYs: number[] = [];
    const segYs: number[][] = drafts.map(() => []);

    let maxY = 1e-6;
    for (let i = 0; i <= N; i++) {
      const x = min + ((max - min) * i) / N;
      xs.push(x);

      let yBase = 0;
      activeClient.segments.forEach((s, idx) => {
        yBase += (baseShares[idx] / 100) * gaussianPdf(x, pickSeg(s), baseSd);
      });
      baseYs.push(yBase);

      let yMod = 0;
      drafts.forEach((d, idx) => {
        const comp = ((normalizedShares[idx] || 0) / 100) * gaussianPdf(x, pickDraft(d), modSd);
        segYs[idx].push(comp);
        yMod += comp;
      });
      modYs.push(yMod);

      if (yBase > maxY) maxY = yBase;
      if (yMod > maxY) maxY = yMod;
    }

    const baseMean = activeClient.segments.reduce(
      (acc, s, idx) => acc + pickSeg(s) * (baseShares[idx] / 100),
      0
    );
    const modMean = drafts.reduce(
      (acc, d, idx) => acc + pickDraft(d) * ((normalizedShares[idx] || 0) / 100),
      0
    );

    return { xs, baseYs, modYs, segYs, maxY: maxY * 1.12, baseMean, modMean };
  }, [axisMeta, dispersionScale, activeClient.segments, drafts, normalizedShares]);

  const hasChanges = useMemo(() => {
    if (drafts.length !== activeClient.segments.length) return true;
    if (activeUsersDraft !== activeClient.activeUsers) return true;
    if (Math.abs(volatilityDraft - activeClient.volatilityPct) > 0.05) return true;
    if (targetSampleN !== clamp(records.length || 100, minSampleN, maxSampleN)) return true;
    return drafts.some((d, idx) => {
      const orig = activeClient.segments[idx];
      if (!orig) return true;
      return (
        d.nameEs !== (orig.name?.es || '') ||
        normalizedShares[idx] !== orig.sharePct ||
        Math.abs(d.baseChurnPct - orig.baseChurnPct) > 0.05 ||
        d.engagementScore !== orig.engagementScore ||
        d.belongingScore !== orig.belongingScore ||
        d.arpuAnnual !== orig.arpuAnnual ||
        d.priceSensitivity !== orig.priceSensitivity
      );
    });
  }, [
    drafts,
    activeClient.segments,
    activeClient.activeUsers,
    activeClient.volatilityPct,
    activeUsersDraft,
    volatilityDraft,
    normalizedShares,
    targetSampleN,
    minSampleN,
    maxSampleN,
    records.length,
  ]);

  const buildModeledPackage = () => {
    const modeledSegments: ClientSegment[] = drafts.map((d, idx) => ({
      id: d.id,
      name: {
        es: d.nameEs.trim() || `Segmento ${idx + 1}`,
        en: d.nameEn.trim() || d.nameEs.trim() || `Segment ${idx + 1}`,
      },
      sharePct: normalizedShares[idx] || 0,
      arpuAnnual: d.arpuAnnual,
      baseChurnPct: +d.baseChurnPct.toFixed(1),
      belongingScore: d.belongingScore,
      priceSensitivity: d.priceSensitivity,
      engagementScore: d.engagementScore,
      primaryDriver: { es: d.primaryDriverEs, en: d.primaryDriverEn },
      surveyProbe: { es: d.surveyProbeEs, en: d.surveyProbeEn },
    }));

    const newRet = clamp(summaryStats.modRet, 35, 97);
    const newArpu = Math.max(20, summaryStats.modArpu);
    const safeUsers = Math.max(100, Math.round(activeUsersDraft || activeClient.activeUsers));
    const cleanTag = (scenarioTag.trim() || 'poblacion_modelada').replace(/\s+/g, '_');

    const modeledClient: ClientDatasetProfile = {
      ...activeClient,
      activeUsers: safeUsers,
      annualArpuUsd: newArpu,
      baseRetentionPct: newRet,
      volatilityPct: volatilityDraft,
      segments: modeledSegments,
      monteCarlo: {
        ...activeClient.monteCarlo,
        matricula: safeUsers,
        retBase: newRet,
        arancelM: computeArancelFromAnnualArpu(
          newArpu,
          activeClient.currency,
          activeClient.monteCarlo.currencyUnit
        ),
      },
      activePackage: {
        name: cleanTag,
        version: `N=${targetSampleN}`,
        sourceType: 'json_package',
        loadedAt: new Date().toISOString(),
        recordCount: targetSampleN,
      },
    };

    const modeledRecords = generateModeledRecords(
      modeledClient,
      modeledSegments,
      targetSampleN,
      dispersionScale
    );

    const pkg = buildFullPackageTemplate(modeledClient, modeledRecords);
    return { pkg, modeledRecords, cleanTag };
  };

  const handleApplyToApp = () => {
    const { pkg, cleanTag } = buildModeledPackage();
    onApplyModeledPackage(pkg, `${cleanTag}.json`);
    onNotify?.(
      lang === 'es'
        ? `✓ Nueva población aplicada (${targetSampleN} registros · ${drafts.length} segmentos) y todos los modelos recalibrados`
        : `✓ Modeled population applied (${targetSampleN} records · ${drafts.length} segments) across all models`
    );
  };

  const handleDownloadModeledJson = () => {
    const { pkg, cleanTag } = buildModeledPackage();
    const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeClient.id}_${cleanTag}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.(
      lang === 'es'
        ? `✓ Paquete JSON modelado descargado (${activeClient.id}_${cleanTag}.json)`
        : `✓ Modeled JSON package downloaded (${activeClient.id}_${cleanTag}.json)`
    );
  };

  const handleReset = () => {
    const baseMax = Math.max(
      25,
      Math.min(activeClient.activeUsers, requiredSampleSizeForError(1, activeClient.activeUsers))
    );
    const baseMin = Math.min(25, Math.max(10, activeClient.activeUsers));
    setDrafts(segmentsToDraft(activeClient.segments));
    setActiveUsersDraft(activeClient.activeUsers);
    setVolatilityDraft(activeClient.volatilityPct);
    setTargetSampleN(clamp(records.length || 100, baseMin, baseMax));
  };

  const handleUpdateDraft = <K extends keyof DraftSegment>(
    idx: number,
    key: K,
    value: DraftSegment[K]
  ) => {
    setDrafts((prev) => prev.map((item, i) => (i === idx ? { ...item, [key]: value } : item)));
  };

  const handleAddSegment = () => {
    if (drafts.length >= 6) return;
    const nextNum = drafts.length + 1;
    setDrafts((prev) => [
      ...prev,
      {
        id: `seg-custom-${Date.now()}`,
        nameEs: `Segmento Hipótesis ${nextNum}`,
        nameEn: `Hypothesis Segment ${nextNum}`,
        weight: 15,
        baseChurnPct: Math.round(summaryStats.baseChurn),
        engagementScore: summaryStats.baseEng,
        belongingScore: summaryStats.baseBel,
        arpuAnnual: summaryStats.baseArpu,
        priceSensitivity: 60,
        primaryDriverEs: 'Segmento incorporado desde levantamiento / hipótesis de campo',
        primaryDriverEn: 'Segment added from field survey / hypothesis modeling',
        surveyProbeEs: 'Validar propuesta de valor y fricción en levantamiento',
        surveyProbeEn: 'Validate value proposition & friction in field study',
      },
    ]);
  };

  const handleRemoveSegment = (idx: number) => {
    if (drafts.length <= 2) return;
    setDrafts((prev) => prev.filter((_, i) => i !== idx));
  };

  // SVG Geometry (taller canvas for live side-by-side modeling)
  const W = 760;
  const H = 300;
  const padL = 44;
  const padR = 22;
  const padT = 26;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xToSvg = (x: number) =>
    padL + ((x - axisMeta.min) / Math.max(1e-6, axisMeta.max - axisMeta.min)) * plotW;
  const yToSvg = (y: number) => padT + plotH - (y / chartData.maxY) * plotH;

  const toLinePath = (ys: number[]) =>
    ys
      .map((y, i) => `${i === 0 ? 'M' : 'L'} ${xToSvg(chartData.xs[i]).toFixed(1)} ${yToSvg(y).toFixed(1)}`)
      .join(' ');

  const toAreaPath = (ys: number[]) => {
    const line = toLinePath(ys);
    const xEnd = xToSvg(chartData.xs[chartData.xs.length - 1]).toFixed(1);
    const xStart = xToSvg(chartData.xs[0]).toFixed(1);
    const yBase = (padT + plotH).toFixed(1);
    return `${line} L ${xEnd} ${yBase} L ${xStart} ${yBase} Z`;
  };

  const handleSvgMouseMove = (e: MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    const clampedSvgX = clamp(relX, padL, W - padR);
    const dataX =
      axisMeta.min + ((clampedSvgX - padL) / plotW) * (axisMeta.max - axisMeta.min);
    setHoveredX(dataX);
  };

  const hoverIdx = useMemo(() => {
    if (hoveredX === null) return null;
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < chartData.xs.length; i++) {
      const d = Math.abs(chartData.xs[i] - hoveredX);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    return best;
  }, [hoveredX, chartData.xs]);

  const xTicks = useMemo(() => {
    const count = 5;
    return Array.from({ length: count + 1 }, (_, i) =>
      axisMeta.min + ((axisMeta.max - axisMeta.min) * i) / count
    );
  }, [axisMeta.min, axisMeta.max]);

  const retDelta = +(summaryStats.modRet - summaryStats.baseRet).toFixed(1);
  const riskDelta = summaryStats.modAtRiskPct - summaryStats.baseAtRiskPct;

  return (
    <ExpandableCard
      lang={lang}
      style={{ marginTop: '1.25rem' }}
      modalTitle={
        lang === 'es'
          ? 'Modelador Unificado de Población, Supuestos y Segmentos'
          : 'Unified Population, Assumptions & Segment Modeler'
      }
      title={
        lang === 'es'
          ? 'MODELADOR DE POBLACIÓN, SUPUESTOS Y SEGMENTOS'
          : 'POPULATION, ASSUMPTIONS & SEGMENT MODELER'
      }
      badge={
        <>
          {drafts.length} {lang === 'es' ? 'SEG.' : 'SEG.'} · N={activeUsersDraft.toLocaleString()} · n={targetSampleN.toLocaleString()}
          {hasChanges ? (lang === 'es' ? ' · MODIFICADO' : ' · MODIFIED') : ''}
        </>
      }
    >
      <div className="pop-split-workspace">
        {/* LEFT COLUMN: Single Unified Slider & Assumptions Panel */}
        <div className="pop-controls-rail">
          {/* Unified Base Assumptions + Sample Controls */}
          <div className="pop-base-box">
            <div className="pop-rail-section-title">
              <span>{lang === 'es' ? 'SUPUESTOS BASE Y MUESTRA' : 'BASE ASSUMPTIONS & SAMPLE'}</span>
              <span>LIVE SYNC</span>
            </div>

            <div className="pop-base-inputs-row">
              <div className="pop-slider-field">
                <div className="pop-slider-top">
                  <label htmlFor="pop-active-users">
                    {lang === 'es' ? 'Población total (N)' : 'Total population (N)'}
                  </label>
                </div>
                <input
                  id="pop-active-users"
                  type="number"
                  min={100}
                  step={100}
                  className="quant-input"
                  style={{ padding: '0.32rem 0.52rem', fontSize: '0.74rem' }}
                  value={activeUsersDraft}
                  onChange={(e) => setActiveUsersDraft(Math.max(100, Number(e.target.value) || 100))}
                />
              </div>

              <div className="pop-slider-field">
                <div className="pop-slider-top">
                  <label htmlFor="pop-scenario-tag">
                    {lang === 'es' ? 'Etiqueta paquete' : 'Package label'}
                  </label>
                </div>
                <input
                  id="pop-scenario-tag"
                  type="text"
                  className="quant-input"
                  style={{ padding: '0.32rem 0.52rem', fontSize: '0.72rem' }}
                  value={scenarioTag}
                  onChange={(e) => setScenarioTag(e.target.value)}
                  placeholder="focus_group_q2_v2"
                />
              </div>
            </div>

            {/* Sample Size n + Live Standard Error alongside ±5%/±3%/±2%/±1% table */}
            <div className="pop-sampling-split">
              <div className="pop-sampling-left">
                <div className="pop-slider-field">
                  <div className="pop-slider-top">
                    <span>{lang === 'es' ? 'Tamaño muestra (n)' : 'Sample size (n)'}</span>
                    <label className="pop-inline-n-wrap">
                      <span>n=</span>
                      <input
                        type="number"
                        className="pop-inline-n-input"
                        min={minSampleN}
                        max={maxSampleN}
                        step={1}
                        value={targetSampleN}
                        aria-label={lang === 'es' ? 'Tamaño muestra n' : 'Sample size n'}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v)) {
                            setTargetSampleN(clamp(Math.round(v), minSampleN, maxSampleN));
                          }
                        }}
                      />
                    </label>
                  </div>
                  <input
                    type="range"
                    min={minSampleN}
                    max={maxSampleN}
                    step={1}
                    value={clamp(targetSampleN, minSampleN, maxSampleN)}
                    onChange={(e) => setTargetSampleN(Number(e.target.value))}
                  />
                  <div className="pop-slider-range-bounds">
                    <span>{minSampleN}</span>
                    <span>
                      {maxSampleN.toLocaleString()} (±1%)
                    </span>
                  </div>
                </div>

                <div className="pop-error-readout">
                  <div className="pop-error-metric">
                    <span className="pop-error-lbl">
                      {lang === 'es' ? 'MARGEN ERROR (95%)' : 'MARGIN OF ERROR (95%)'}
                    </span>
                    <strong
                      className={
                        samplingStats.me95Pct <= targetErrorPct ? 'pop-err-ok' : 'pop-err-warn'
                      }
                    >
                      ±{samplingStats.me95Pct.toFixed(1)}%
                    </strong>
                  </div>
                  <div className="pop-error-sub">
                    <span>
                      SE: <strong>±{samplingStats.sePct.toFixed(2)}%</strong>
                    </span>
                    <span>
                      N = {samplingStats.N.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>

              <div className="pop-error-table-wrap">
                <div className="pop-error-table-caption">
                  {lang === 'es' ? 'META ERROR (IC 95%)' : 'TARGET ERROR (95% CI)'}
                </div>
                <table className="pop-error-mini-table">
                  <thead>
                    <tr>
                      <th>±e</th>
                      <th style={{ textAlign: 'right' }}>n req</th>
                      <th style={{ textAlign: 'right' }}>{lang === 'es' ? 'Brecha' : 'Gap'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {errorTableRows.map((row) => {
                      const isTarget = row.errPct === targetErrorPct;
                      return (
                        <tr
                          key={row.errPct}
                          className={isTarget ? 'active' : ''}
                          onClick={() => onChangeTargetErrorPct(row.errPct)}
                          title={
                            lang === 'es'
                              ? `Definir ±${row.errPct}% como meta; clic en n req para fijar n = ${row.reqN.toLocaleString()}`
                              : `Set ±${row.errPct}% target; click n req to apply n = ${row.reqN.toLocaleString()}`
                          }
                        >
                          <td className="pop-err-opt">±{row.errPct}%</td>
                          <td className="num-cell">
                            <button
                              type="button"
                              className="pop-nreq-btn"
                              onClick={(ev) => {
                                ev.stopPropagation();
                                onChangeTargetErrorPct(row.errPct);
                                setTargetSampleN(clamp(row.reqN, minSampleN, maxSampleN));
                              }}
                              title={
                                lang === 'es'
                                  ? `Fijar muestra en n = ${row.reqN.toLocaleString()} (±${row.errPct}%)`
                                  : `Set sample to n = ${row.reqN.toLocaleString()} (±${row.errPct}%)`
                              }
                            >
                              {row.reqN.toLocaleString()}
                            </button>
                          </td>
                          <td
                            className={`num-cell ${row.met ? 'pop-err-ok' : 'pop-err-gap'}`}
                          >
                            {row.met ? '✓' : `+${row.gap.toLocaleString()}`}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="pop-slider-field">
              <div className="pop-slider-top">
                <span>
                  {lang === 'es'
                    ? 'Volatilidad / Dispersión población (σ)'
                    : 'Volatility / Population spread (σ)'}
                </span>
                <strong>
                  {volatilityDraft.toFixed(1)}% ({dispersionScale.toFixed(2)}x)
                </strong>
              </div>
              <input
                type="range"
                min={4}
                max={35}
                step={0.5}
                value={volatilityDraft}
                onChange={(e) => setVolatilityDraft(Number(e.target.value))}
              />
            </div>
          </div>

          {/* Per-Segment Levers */}
          <div className="pop-segments-header">
            <span className="pop-segments-title">
              <Sliders size={12} aria-hidden="true" />
              {lang === 'es'
                ? 'PALANCAS POR SEGMENTO (100% AUTO)'
                : 'SEGMENT LEVERS (100% AUTO)'}
            </span>
            {drafts.length < 6 && (
              <button
                type="button"
                className="btn-outline"
                style={{ padding: '0.24rem 0.55rem', fontSize: '0.62rem' }}
                onClick={handleAddSegment}
              >
                <Plus size={11} />
                <span>{lang === 'es' ? 'Segmento' : 'Segment'}</span>
              </button>
            )}
          </div>

          <div className="pop-segments-stack">
            {drafts.map((seg, idx) => {
              const color = SEGMENT_COLORS[idx % SEGMENT_COLORS.length];
              const normShare = normalizedShares[idx] || 0;
              const estUsers = Math.round((activeUsersDraft * normShare) / 100);
              return (
                <div key={seg.id} className="pop-segment-row">
                  <div className="pop-segment-head">
                    <span className="pop-segment-swatch" style={{ background: color }} />
                    <input
                      type="text"
                      className="pop-segment-name-input"
                      value={lang === 'es' ? seg.nameEs : seg.nameEn}
                      aria-label={`Segment ${idx + 1} name`}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDrafts((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? {
                                  ...item,
                                  nameEs: lang === 'es' ? val : item.nameEs,
                                  nameEn: lang === 'en' ? val : item.nameEn,
                                }
                              : item
                          )
                        );
                      }}
                    />
                    <span className="pop-segment-share-readout">
                      {normShare}% · {estUsers.toLocaleString()}
                    </span>
                    {drafts.length > 2 && (
                      <button
                        type="button"
                        className="pop-segment-remove-btn"
                        title={lang === 'es' ? 'Eliminar segmento' : 'Remove segment'}
                        aria-label={lang === 'es' ? 'Eliminar segmento' : 'Remove segment'}
                        onClick={() => handleRemoveSegment(idx)}
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>

                  <div className="pop-segment-sliders">
                    <div className="pop-slider-field">
                      <div className="pop-slider-top">
                        <span>{lang === 'es' ? 'Peso / Share' : 'Share'}</span>
                        <strong>{normShare}%</strong>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={80}
                        step={1}
                        value={seg.weight}
                        onChange={(e) => handleUpdateDraft(idx, 'weight', Number(e.target.value))}
                      />
                    </div>

                    <div className="pop-slider-field">
                      <div className="pop-slider-top">
                        <span>{lang === 'es' ? 'Churn Base' : 'Base Churn'}</span>
                        <strong style={{ color: seg.baseChurnPct >= 35 ? 'var(--coral)' : undefined }}>
                          {seg.baseChurnPct.toFixed(0)}%
                        </strong>
                      </div>
                      <input
                        type="range"
                        min={5}
                        max={65}
                        step={1}
                        value={seg.baseChurnPct}
                        onChange={(e) =>
                          handleUpdateDraft(idx, 'baseChurnPct', Number(e.target.value))
                        }
                      />
                    </div>

                    <div className="pop-slider-field">
                      <div className="pop-slider-top">
                        <span>Engagement</span>
                        <strong>{seg.engagementScore}</strong>
                      </div>
                      <input
                        type="range"
                        min={20}
                        max={95}
                        step={1}
                        value={seg.engagementScore}
                        onChange={(e) =>
                          handleUpdateDraft(idx, 'engagementScore', Number(e.target.value))
                        }
                      />
                    </div>

                    <div className="pop-slider-field">
                      <div className="pop-slider-top">
                        <span>{lang === 'es' ? 'Pertenencia' : 'Belonging'}</span>
                        <strong>{seg.belongingScore}</strong>
                      </div>
                      <input
                        type="range"
                        min={20}
                        max={95}
                        step={1}
                        value={seg.belongingScore}
                        onChange={(e) =>
                          handleUpdateDraft(idx, 'belongingScore', Number(e.target.value))
                        }
                      />
                    </div>

                    <div className="pop-slider-field">
                      <div className="pop-slider-top">
                        <span>{lang === 'es' ? 'ARPU Anual' : 'Annual ARPU'}</span>
                        <strong>${seg.arpuAnnual.toLocaleString()}</strong>
                      </div>
                      <input
                        type="range"
                        min={arpuBounds.min}
                        max={arpuBounds.max}
                        step={arpuBounds.step}
                        value={clamp(seg.arpuAnnual, arpuBounds.min, arpuBounds.max)}
                        onChange={(e) => handleUpdateDraft(idx, 'arpuAnnual', Number(e.target.value))}
                      />
                    </div>

                    <div className="pop-slider-field">
                      <div className="pop-slider-top">
                        <span>{lang === 'es' ? 'Sens. Precio' : 'Price Sens.'}</span>
                        <strong>{seg.priceSensitivity}</strong>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={95}
                        step={1}
                        value={seg.priceSensitivity}
                        onChange={(e) =>
                          handleUpdateDraft(idx, 'priceSensitivity', Number(e.target.value))
                        }
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT COLUMN: Sticky Live Population Curve + Delta KPIs + Actions */}
        <div className="pop-chart-stage">
          <div className="pop-modeler-toolbar">
            <div className="pop-metric-tabs" role="tablist" aria-label="Population curve metric">
              {(
                [
                  { key: 'churn', label: lang === 'es' ? 'Riesgo Churn (%)' : 'Churn Risk (%)' },
                  { key: 'engagement', label: 'Engagement' },
                  { key: 'belonging', label: lang === 'es' ? 'Pertenencia' : 'Belonging' },
                  { key: 'arpu', label: 'ARPU (USD)' },
                ] as { key: MetricAxisKey; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={metricAxis === tab.key}
                  className={`profile-btn ${metricAxis === tab.key ? 'active' : ''}`}
                  style={{ padding: '0.32rem 0.65rem', fontSize: '0.64rem' }}
                  onClick={() => setMetricAxis(tab.key)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <label className="pop-toggle-label">
              <input
                type="checkbox"
                checked={showSubCurves}
                onChange={(e) => setShowSubCurves(e.target.checked)}
                style={{ accentColor: 'var(--coral)', cursor: 'pointer' }}
              />
              <span>{lang === 'es' ? 'Curvas por segmento' : 'Segment sub-curves'}</span>
            </label>
          </div>

          <div className="pop-chart-container">
            <div className="pop-chart-header-meta">
              <span>
                {axisMeta.label} · {lang === 'es' ? 'Base' : 'Base'}{' '}
                <strong>{axisMeta.fmt(chartData.baseMean)}</strong> →{' '}
                {lang === 'es' ? 'Modelada' : 'Modeled'}{' '}
                <strong style={{ color: 'var(--text-white)' }}>
                  {axisMeta.fmt(chartData.modMean)}
                </strong>
              </span>
              <span className="pop-chart-legend">
                <span>
                  <i className="pop-legend-line solid" />
                  {lang === 'es' ? 'Modelada' : 'Modeled'}
                </span>
                <span>
                  <i className="pop-legend-line dashed" />
                  {lang === 'es' ? 'Base actual' : 'Baseline'}
                </span>
              </span>
            </div>

            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="pop-curve-svg"
              role="img"
              aria-label={axisMeta.label}
              onMouseMove={handleSvgMouseMove}
              onMouseLeave={() => setHoveredX(null)}
            >
              <defs>
                <linearGradient id="popTotalAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--coral)" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="var(--coral)" stopOpacity="0.02" />
                </linearGradient>
                {axisMeta.threshold !== null && (
                  <linearGradient id="popRiskZoneGrad" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#FF4B3E" stopOpacity="0.11" />
                    <stop offset="100%" stopColor="#FF4B3E" stopOpacity="0.03" />
                  </linearGradient>
                )}
              </defs>

              {[0.25, 0.5, 0.75, 1].map((frac) => {
                const y = padT + plotH * (1 - frac);
                return (
                  <line
                    key={frac}
                    x1={padL}
                    y1={y}
                    x2={W - padR}
                    y2={y}
                    stroke="var(--border-hairline)"
                    strokeWidth="1"
                  />
                );
              })}

              {axisMeta.threshold !== null && (
                <>
                  <rect
                    x={xToSvg(axisMeta.threshold)}
                    y={padT}
                    width={Math.max(0, W - padR - xToSvg(axisMeta.threshold))}
                    height={plotH}
                    fill="url(#popRiskZoneGrad)"
                  />
                  <line
                    x1={xToSvg(axisMeta.threshold)}
                    y1={padT}
                    x2={xToSvg(axisMeta.threshold)}
                    y2={padT + plotH}
                    stroke="#FF4B3E"
                    strokeOpacity="0.65"
                    strokeWidth="1.2"
                    strokeDasharray="4 4"
                  />
                  <text
                    x={xToSvg(axisMeta.threshold) + 6}
                    y={padT + 14}
                    fill="#FF4B3E"
                    fontSize="10"
                    fontFamily="var(--font-mono)"
                    fontWeight="700"
                  >
                    {lang === 'es'
                      ? `ZONA RIESGO ≥38% (${summaryStats.modAtRiskPct}%)`
                      : `AT-RISK ≥38% (${summaryStats.modAtRiskPct}%)`}
                  </text>
                </>
              )}

              {showSubCurves &&
                drafts.map((d, idx) => {
                  const color = SEGMENT_COLORS[idx % SEGMENT_COLORS.length];
                  const peakX = xToSvg(axisMeta.pickDraft(d));
                  const peakDensity =
                    ((normalizedShares[idx] || 0) / 100) *
                    gaussianPdf(
                      axisMeta.pickDraft(d),
                      axisMeta.pickDraft(d),
                      axisMeta.baseSd * dispersionScale
                    );
                  const peakY = yToSvg(peakDensity);
                  return (
                    <g key={d.id}>
                      <path
                        d={toAreaPath(chartData.segYs[idx])}
                        fill={color}
                        fillOpacity="0.10"
                      />
                      <path
                        d={toLinePath(chartData.segYs[idx])}
                        fill="none"
                        stroke={color}
                        strokeWidth="1.6"
                        strokeOpacity="0.88"
                      />
                      <circle cx={peakX} cy={peakY} r="3.2" fill={color} />
                    </g>
                  );
                })}

              <path
                d={toLinePath(chartData.baseYs)}
                fill="none"
                stroke="var(--text-muted)"
                strokeWidth="1.6"
                strokeDasharray="5 4"
                strokeOpacity="0.85"
              />

              <path d={toAreaPath(chartData.modYs)} fill="url(#popTotalAreaGrad)" />
              <path
                d={toLinePath(chartData.modYs)}
                fill="none"
                stroke="var(--text-white)"
                strokeWidth="2.4"
              />

              <line
                x1={xToSvg(chartData.modMean)}
                y1={padT}
                x2={xToSvg(chartData.modMean)}
                y2={padT + plotH}
                stroke="var(--text-white)"
                strokeOpacity="0.4"
                strokeWidth="1"
                strokeDasharray="2 3"
              />

              {hoverIdx !== null && (
                <g>
                  <line
                    x1={xToSvg(chartData.xs[hoverIdx])}
                    y1={padT}
                    x2={xToSvg(chartData.xs[hoverIdx])}
                    y2={padT + plotH}
                    stroke="var(--coral)"
                    strokeWidth="1.2"
                  />
                  <circle
                    cx={xToSvg(chartData.xs[hoverIdx])}
                    cy={yToSvg(chartData.modYs[hoverIdx])}
                    r="4.2"
                    fill="var(--coral)"
                    stroke="var(--bg-card)"
                    strokeWidth="1.5"
                  />
                </g>
              )}

              <line
                x1={padL}
                y1={padT + plotH}
                x2={W - padR}
                y2={padT + plotH}
                stroke="var(--border-strong)"
                strokeWidth="1"
              />

              {xTicks.map((tk) => (
                <text
                  key={tk}
                  x={xToSvg(tk)}
                  y={H - 10}
                  textAnchor="middle"
                  fill="var(--text-muted)"
                  fontSize="10"
                  fontFamily="var(--font-mono)"
                >
                  {axisMeta.fmt(tk)}
                </text>
              ))}

              <text
                x={14}
                y={padT + plotH / 2}
                textAnchor="middle"
                fill="var(--text-muted)"
                fontSize="9.5"
                fontFamily="var(--font-mono)"
                transform={`rotate(-90 14 ${padT + plotH / 2})`}
              >
                {lang === 'es' ? 'DENSIDAD POBLACIÓN' : 'POPULATION DENSITY'}
              </text>
            </svg>

            <div className="pop-hover-readout">
              {hoverIdx !== null ? (
                <>
                  <span>
                    {axisMeta.short}: <strong>{axisMeta.fmt(chartData.xs[hoverIdx])}</strong>
                  </span>
                  {drafts.map((d, idx) => {
                    const totalHere = chartData.modYs[hoverIdx] || 1e-9;
                    const pctHere = Math.round((chartData.segYs[idx][hoverIdx] / totalHere) * 100);
                    if (pctHere < 3) return null;
                    return (
                      <span key={d.id} style={{ color: SEGMENT_COLORS[idx % SEGMENT_COLORS.length] }}>
                        {d.nameEs.split(' ').slice(0, 2).join(' ')}: {pctHere}%
                      </span>
                    );
                  })}
                </>
              ) : (
                <span>
                  {lang === 'es'
                    ? 'Pasa el cursor sobre la curva para inspeccionar la composición por segmento en cada punto.'
                    : 'Hover over the curve to inspect segment composition at any point.'}
                </span>
              )}
            </div>
          </div>

          {/* Live Comparative Impact Strip */}
          <div className="pop-delta-strip">
            <div className="pop-delta-cell">
              <span className="pop-delta-lbl">
                {lang === 'es' ? 'RETENCIÓN MEDIA' : 'MEAN RETENTION'}
              </span>
              <span className="pop-delta-val">
                {summaryStats.baseRet}% → <strong>{summaryStats.modRet}%</strong>
                <em className={retDelta >= 0 ? 'pos' : 'neg'}>
                  {retDelta >= 0 ? ` +${retDelta}pp` : ` ${retDelta}pp`}
                </em>
              </span>
            </div>
            <div className="pop-delta-cell">
              <span className="pop-delta-lbl">
                {lang === 'es' ? 'EN RIESGO (≥38%)' : 'AT-RISK (≥38%)'}
              </span>
              <span className="pop-delta-val">
                {summaryStats.baseAtRiskPct}% → <strong>{summaryStats.modAtRiskPct}%</strong>
                <em className={riskDelta <= 0 ? 'pos' : 'neg'}>
                  {riskDelta > 0 ? ` +${riskDelta}pp` : ` ${riskDelta}pp`}
                </em>
              </span>
            </div>
            <div className="pop-delta-cell">
              <span className="pop-delta-lbl">
                {lang === 'es' ? 'ARPU ANUAL MEDIO' : 'MEAN ANNUAL ARPU'}
              </span>
              <span className="pop-delta-val">
                ${summaryStats.baseArpu.toLocaleString()} →{' '}
                <strong>${summaryStats.modArpu.toLocaleString()}</strong>
              </span>
            </div>
            <div className="pop-delta-cell">
              <span className="pop-delta-lbl">
                {lang === 'es' ? 'ENG. / PERTENENCIA' : 'ENG. / BELONGING'}
              </span>
              <span className="pop-delta-val">
                {summaryStats.modEng} · {summaryStats.modBel}
              </span>
            </div>
          </div>

          {/* Segment Legend Summary */}
          <div className="pop-segment-legend-strip">
            {drafts.map((seg, idx) => (
              <span key={seg.id} className="pop-segment-legend-item">
                <i
                  className="pop-segment-swatch"
                  style={{ background: SEGMENT_COLORS[idx % SEGMENT_COLORS.length] }}
                />
                <span>{lang === 'es' ? seg.nameEs : seg.nameEn}</span>
                <strong>{normalizedShares[idx] || 0}%</strong>
              </span>
            ))}
          </div>

          {/* Actions right below the sticky curve */}
          <div className="pop-actions-bar">
            <span className="pop-actions-hint">
              {lang === 'es'
                ? 'Aplica en vivo a los 10 modelos o descarga el JSON completo con los nuevos supuestos, segmentos y registros.'
                : 'Apply live across all 10 models or download the complete JSON with modeled assumptions, segments & records.'}
            </span>
            <div className="pop-actions-btns">
              <button
                type="button"
                className="btn-outline"
                style={{ padding: '0.44rem 0.72rem', fontSize: '0.66rem' }}
                onClick={handleReset}
              >
                <RotateCcw size={12} />
                <span>{lang === 'es' ? 'Restablecer' : 'Reset'}</span>
              </button>
              <button
                type="button"
                className="btn-outline"
                style={{ padding: '0.44rem 0.78rem', fontSize: '0.66rem' }}
                onClick={handleApplyToApp}
              >
                <UploadCloud size={12} />
                <span>{lang === 'es' ? 'Aplicar a la App' : 'Apply to App'}</span>
              </button>
              <button
                type="button"
                className="btn-primary"
                style={{ padding: '0.44rem 0.85rem', fontSize: '0.66rem' }}
                onClick={handleDownloadModeledJson}
              >
                <Download size={12} />
                <span>{lang === 'es' ? 'Descargar JSON' : 'Download JSON'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </ExpandableCard>
  );
}
