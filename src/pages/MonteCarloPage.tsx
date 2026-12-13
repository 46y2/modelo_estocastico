import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { ExpandableCard } from '../components/ExpandableCard';
import { ReportHeader } from '../components/ReportHeader';
import { ScopeFilterBar } from '../components/ScopeFilterBar';
import { SimulationDiagnosis } from '../components/SimulationDiagnosis';
import {
  type ClientDatasetProfile,
  computeArancelFromAnnualArpu,
  formatMonteCarloMoney,
  type Language,
  type MonteCarloConfig,
  parseCsvToRecords,
  type SyntheticRecord,
  type ThemeMode,
} from '../data/advisoryData';
import {
  type AnalysisGroupItem,
  buildAnalysisGroups,
  type ScopeDimensionKey,
} from '../utils/cohortDimensions';

interface MonteCarloPageProps {
  lang: Language;
  theme: ThemeMode;
  activeClient: ClientDatasetProfile;
  records?: SyntheticRecord[];
  onCalibrateFromRecords: (
    rows: SyntheticRecord[],
    sourceInfo?: { name?: string; fileName?: string; sourceType?: 'csv' | 'json_package' }
  ) => void;
  onOpenGeneralReport?: () => void;
}

interface SimBin {
  index: number;
  start: number;
  end: number;
  center: number;
  count: number;
  pct: number;
}

interface SimResult {
  horizon: number;
  runs: number;
  rays: Float64Array[];
  p10Series: Float64Array;
  p50Series: Float64Array;
  p90Series: Float64Array;
  retP10Series: Float64Array;
  retP50Series: Float64Array;
  retP90Series: Float64Array;
  p10Term: number;
  p50Term: number;
  p90Term: number;
  ret2030P50: number;
  p50Students: number;
  probMetaPdei: number;
  probPositiveVan: number;
  bins: SimBin[];
  minVal: number;
  maxVal: number;
  maxBinPct: number;
  latencyMs: number;
}

function randomNormal(mean: number, stdDev: number) {
  let u1 = 0;
  let u2 = 0;
  while (u1 === 0) u1 = Math.random();
  while (u2 === 0) u2 = Math.random();
  const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return mean + z0 * stdDev;
}

export function MonteCarloPage({
  lang,
  theme,
  activeClient,
  records = [],
  onCalibrateFromRecords,
  onOpenGeneralReport,
}: MonteCarloPageProps) {
  const [params, setParams] = useState<MonteCarloConfig>(activeClient.monteCarlo);
  const [iterations, setIterations] = useState<number>(5000);
  const [simSeed, setSimSeed] = useState<number>(1);
  const [fileMsg, setFileMsg] = useState<string>('');
  const [scopeDim, setScopeDim] = useState<ScopeDimensionKey>('all');
  const [scopeGroupId, setScopeGroupId] = useState<string>('ALL');

  const [coneHoverIdx, setConeHoverIdx] = useState<number>(-1);
  const [coneTipPos, setConeTipPos] = useState<{ x: number; y: number } | null>(null);
  const [histHoverBin, setHistHoverBin] = useState<number>(-1);
  const [histTipPos, setHistTipPos] = useState<{ x: number; y: number } | null>(null);

  const coneCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const histCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const scopeGroups = useMemo<AnalysisGroupItem[]>(() => {
    if (scopeDim === 'all') return [];
    return buildAnalysisGroups(activeClient, records, scopeDim, lang);
  }, [scopeDim, activeClient, records, lang]);

  const selectedScopeGroup = useMemo(() => {
    if (scopeDim === 'all' || scopeGroupId === 'ALL') return null;
    return scopeGroups.find((g) => g.id === scopeGroupId) || null;
  }, [scopeDim, scopeGroupId, scopeGroups]);

  const applyScopeGroupToParams = useCallback(
    (group: AnalysisGroupItem | null) => {
      if (!group) {
        setParams(activeClient.monteCarlo);
        return;
      }
      const base = activeClient.monteCarlo;
      const share = Math.max(0.03, group.sharePct / 100);
      const baseAvgChurn = Math.max(8, 100 - base.retBase);
      const liftMult = Math.max(0.75, Math.min(1.45, group.baseChurnPct / baseAvgChurn));
      const arpuRatio = group.arpuAnnual / Math.max(1, activeClient.annualArpuUsd);
      const retGap = base.targetRetPct - base.retBase;

      setParams({
        ...base,
        matricula: Math.max(150, Math.round(base.matricula * share)),
        retBase: +group.baseRetentionPct.toFixed(1),
        arancelM: +Math.max(0.02, base.arancelM * arpuRatio).toFixed(3),
        capexM: +Math.max(1, base.capexM * Math.max(0.25, share)).toFixed(1),
        opexM: +Math.max(0, base.opexM * share).toFixed(1),
        liftMedia: +(base.liftMedia * liftMult).toFixed(1),
        targetRetPct: +Math.min(95, Math.max(45, group.baseRetentionPct + retGap)).toFixed(1),
      });
    },
    [activeClient]
  );

  // Sync params whenever user switches active client
  useEffect(() => {
    setScopeDim('all');
    setScopeGroupId('ALL');
    setParams(activeClient.monteCarlo);
    setFileMsg('');
  }, [activeClient]);

  const isClp = activeClient.currency === 'CLP';
  const formatMoney = useCallback(
    (val: number) => formatMonteCarloMoney(val, params.currencyUnit, isClp, false),
    [params.currencyUnit, isClp]
  );
  const formatAxisMoney = useCallback(
    (val: number) => formatMonteCarloMoney(val, params.currencyUnit, isClp, true),
    [params.currencyUnit, isClp]
  );

  const sim: SimResult = useMemo(() => {
    const t0 = performance.now();
    const horizon = 4;
    const runs = iterations;
    const matBase = Math.max(100, params.matricula);
    const crecMat = params.crecMat / 100;
    const retBase = params.retBase / 100;
    const retVol = Math.max(0, params.retVol) / 100;
    const actMedia = params.actMedia / 100;
    const actVol = Math.max(0, params.actVol) / 100;
    const liftMedia = params.liftMedia / 100;
    const liftVol = Math.max(0, params.liftVol) / 100;
    const arancelM = Math.max(0.02, params.arancelM);
    const capexM = Math.max(0, params.capexM);
    const opexM = Math.max(0, params.opexM);
    const wacc = Math.max(0.005, params.wacc / 100);
    const targetRet = params.targetRetPct;

    const waveRamp = [0, 0.75, 0.95, 1.05, 1.12];
    const vanMatrix = Array.from({ length: horizon + 1 }, () => new Float64Array(runs));
    const retMatrix = Array.from({ length: horizon + 1 }, () => new Float64Array(runs));
    const cumStudentsRetained = new Float64Array(runs);

    const numRays = Math.min(220, runs);
    const rays: Float64Array[] = [];
    let positiveVanCount = 0;
    let metaPdeiCount = 0;

    for (let i = 0; i < runs; i++) {
      const capexI = Math.max(capexM * 0.6, randomNormal(capexM, capexM * 0.05));
      let cumVan = -capexI;
      vanMatrix[0][i] = cumVan;
      retMatrix[0][i] = retBase * 100;

      let ray: Float64Array | null = null;
      if (i < numRays) {
        ray = new Float64Array(horizon + 1);
        ray[0] = cumVan;
      }

      let discountFactor = 1.0;
      let totalRetainedStudentsI = 0;
      let ret2030I = retBase * 100;
      let matT = matBase;

      for (let t = 1; t <= horizon; t++) {
        const gMatT = Math.max(-0.25, randomNormal(crecMat, 0.01));
        matT = Math.max(10, matT * (1 + gMatT));
        const retBaseT = Math.min(0.95, Math.max(0.4, randomNormal(retBase, retVol)));
        const actTargetT = Math.min(0.95, actMedia * waveRamp[t]);
        const actT = Math.min(0.98, Math.max(0.02, randomNormal(actTargetT, actVol)));
        const liftT = Math.max(-0.01, randomNormal(liftMedia, liftVol));
        const rawDeltaRetT = actT * liftT;
        const retTotalT = Math.min(0.98, Math.max(0.05, retBaseT + rawDeltaRetT));
        const effectiveDeltaRetT = retTotalT - retBaseT;

        retMatrix[t][i] = retTotalT * 100;
        if (t === horizon) ret2030I = retTotalT * 100;

        const retainedT = matT * effectiveDeltaRetT;
        totalRetainedStudentsI += retainedT;

        const opexT = Math.max(0, randomNormal(opexM, opexM * 0.06));
        const netCashflowT = retainedT * arancelM - opexT;

        discountFactor *= 1 + wacc;
        cumVan += netCashflowT / discountFactor;

        vanMatrix[t][i] = cumVan;
        if (ray) ray[t] = cumVan;
      }

      cumStudentsRetained[i] = totalRetainedStudentsI;
      if (ray) rays.push(ray);
      if (cumVan > 0) positiveVanCount++;
      if (ret2030I >= targetRet) metaPdeiCount++;
    }

    const p10Series = new Float64Array(horizon + 1);
    const p50Series = new Float64Array(horizon + 1);
    const p90Series = new Float64Array(horizon + 1);
    const retP10Series = new Float64Array(horizon + 1);
    const retP50Series = new Float64Array(horizon + 1);
    const retP90Series = new Float64Array(horizon + 1);

    for (let t = 0; t <= horizon; t++) {
      const sortedVanT = Float64Array.from(vanMatrix[t]).sort();
      p10Series[t] = sortedVanT[Math.floor(runs * 0.1)];
      p50Series[t] = sortedVanT[Math.floor(runs * 0.5)];
      p90Series[t] = sortedVanT[Math.floor(runs * 0.9)];

      const sortedRetT = Float64Array.from(retMatrix[t]).sort();
      retP10Series[t] = sortedRetT[Math.floor(runs * 0.1)];
      retP50Series[t] = sortedRetT[Math.floor(runs * 0.5)];
      retP90Series[t] = sortedRetT[Math.floor(runs * 0.9)];
    }

    const terminalSorted = Float64Array.from(vanMatrix[horizon]).sort();
    const p10Term = terminalSorted[Math.floor(runs * 0.1)];
    const p50Term = terminalSorted[Math.floor(runs * 0.5)];
    const p90Term = terminalSorted[Math.floor(runs * 0.9)];

    const sortedStudents = Float64Array.from(cumStudentsRetained).sort();
    const p50Students = Math.round(sortedStudents[Math.floor(runs * 0.5)]);

    const ret2030P50 = retP50Series[horizon];
    const probMetaPdei = (metaPdeiCount / runs) * 100;
    const probPositiveVan = (positiveVanCount / runs) * 100;

    const numBins = 24;
    const minVal = terminalSorted[0];
    const maxVal = terminalSorted[runs - 1];
    const span = maxVal - minVal || 1;
    const binWidth = span / numBins;

    const bins: SimBin[] = Array.from({ length: numBins }, (_, idx) => ({
      index: idx,
      start: minVal + idx * binWidth,
      end: minVal + (idx + 1) * binWidth,
      center: minVal + (idx + 0.5) * binWidth,
      count: 0,
      pct: 0,
    }));

    for (let i = 0; i < runs; i++) {
      let bIdx = Math.floor((terminalSorted[i] - minVal) / binWidth);
      if (bIdx >= numBins) bIdx = numBins - 1;
      if (bIdx < 0) bIdx = 0;
      bins[bIdx].count++;
    }

    let maxBinPct = 0;
    bins.forEach((b) => {
      b.pct = (b.count / runs) * 100;
      if (b.pct > maxBinPct) maxBinPct = b.pct;
    });

    const t1 = performance.now();

    return {
      horizon,
      runs,
      rays,
      p10Series,
      p50Series,
      p90Series,
      retP10Series,
      retP50Series,
      retP90Series,
      p10Term,
      p50Term,
      p90Term,
      ret2030P50,
      p50Students,
      probMetaPdei,
      probPositiveVan,
      bins,
      minVal,
      maxVal,
      maxBinPct,
      latencyMs: +(t1 - t0).toFixed(1),
    };
  }, [params, iterations, simSeed]);

  // Draw Stochastic Cone Canvas
  const drawCone = useCallback(() => {
    const canvas = coneCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;
    const isLight = theme === 'light';
    const pad = { top: 18, right: 32, bottom: 32, left: 66 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    ctx.clearRect(0, 0, width, height);

    let yMin = 0;
    let yMax = 0;
    sim.rays.forEach((ray) => {
      for (let t = 0; t <= sim.horizon; t++) {
        if (ray[t] < yMin) yMin = ray[t];
        if (ray[t] > yMax) yMax = ray[t];
      }
    });
    for (let t = 0; t <= sim.horizon; t++) {
      if (sim.p10Series[t] < yMin) yMin = sim.p10Series[t];
      if (sim.p90Series[t] > yMax) yMax = sim.p90Series[t];
    }

    const yRange = yMax - yMin || 100;
    yMin -= yRange * 0.08;
    yMax += yRange * 0.08;

    const getX = (t: number) => pad.left + (t / sim.horizon) * plotW;
    const getY = (val: number) => pad.top + plotH - ((val - yMin) / (yMax - yMin)) * plotH;

    // Horizontal grid
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= 5; i++) {
      const val = yMin + (i / 5) * (yMax - yMin);
      const y = getY(val);
      ctx.strokeStyle = isLight ? 'rgba(24, 54, 66, 0.14)' : 'rgba(28, 45, 56, 0.65)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + plotW, y);
      ctx.stroke();

      ctx.fillStyle = isLight ? '#5E7582' : '#6E8594';
      ctx.fillText(formatAxisMoney(val), pad.left - 10, y);
    }

    if (yMin < 0 && yMax > 0) {
      const yZero = getY(0);
      ctx.save();
      ctx.strokeStyle = isLight ? 'rgba(29, 75, 97, 0.35)' : 'rgba(137, 194, 217, 0.28)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(pad.left, yZero);
      ctx.lineTo(pad.left + plotW, yZero);
      ctx.stroke();
      ctx.restore();
    }

    // P10-P90 Shaded Band
    ctx.save();
    ctx.beginPath();
    for (let t = 0; t <= sim.horizon; t++) {
      if (t === 0) ctx.moveTo(getX(t), getY(sim.p90Series[t]));
      else ctx.lineTo(getX(t), getY(sim.p90Series[t]));
    }
    for (let t = sim.horizon; t >= 0; t--) {
      ctx.lineTo(getX(t), getY(sim.p10Series[t]));
    }
    ctx.closePath();
    const grad = ctx.createLinearGradient(pad.left, 0, pad.left + plotW, 0);
    grad.addColorStop(0, isLight ? 'rgba(29, 75, 97, 0.06)' : 'rgba(137, 194, 217, 0.05)');
    grad.addColorStop(1, isLight ? 'rgba(29, 75, 97, 0.18)' : 'rgba(137, 194, 217, 0.17)');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    // 220 Simulation Rays
    ctx.save();
    ctx.strokeStyle = isLight ? 'rgba(24, 54, 66, 0.09)' : 'rgba(255, 255, 255, 0.085)';
    ctx.lineWidth = 0.7;
    sim.rays.forEach((ray) => {
      ctx.beginPath();
      for (let t = 0; t <= sim.horizon; t++) {
        if (t === 0) ctx.moveTo(getX(t), getY(ray[t]));
        else ctx.lineTo(getX(t), getY(ray[t]));
      }
      ctx.stroke();
    });
    ctx.restore();

    // P90 Curve
    ctx.save();
    ctx.strokeStyle = isLight ? '#1D4B61' : '#89C2D9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let t = 0; t <= sim.horizon; t++) {
      if (t === 0) ctx.moveTo(getX(t), getY(sim.p90Series[t]));
      else ctx.lineTo(getX(t), getY(sim.p90Series[t]));
    }
    ctx.stroke();
    ctx.restore();

    // P50 Median Curve
    ctx.save();
    ctx.strokeStyle = isLight ? '#0D161C' : '#FFFFFF';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    for (let t = 0; t <= sim.horizon; t++) {
      if (t === 0) ctx.moveTo(getX(t), getY(sim.p50Series[t]));
      else ctx.lineTo(getX(t), getY(sim.p50Series[t]));
    }
    ctx.stroke();
    ctx.restore();

    for (let t = 0; t <= sim.horizon; t++) {
      ctx.beginPath();
      ctx.arc(getX(t), getY(sim.p50Series[t]), 3.5, 0, Math.PI * 2);
      ctx.fillStyle = isLight ? '#0D161C' : '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = isLight ? '#FFFFFF' : '#091015';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // P10 Downside Curve
    ctx.save();
    ctx.strokeStyle = '#FF4B3E';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let t = 0; t <= sim.horizon; t++) {
      if (t === 0) ctx.moveTo(getX(t), getY(sim.p10Series[t]));
      else ctx.lineTo(getX(t), getY(sim.p10Series[t]));
    }
    ctx.stroke();
    ctx.restore();

    // X-Axis Labels
    const useShort = width < 580;
    const xLabels = useShort ? params.horizonShort : params.horizonLabels;
    ctx.font = useShort ? '9px "JetBrains Mono", monospace' : '10px "JetBrains Mono", monospace';
    ctx.fillStyle = isLight ? '#435A66' : '#8AA0AE';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let t = 0; t <= sim.horizon; t++) {
      ctx.fillText(xLabels[t] || `Y${t}`, getX(t), pad.top + plotH + 11);
    }

    if (coneHoverIdx >= 0 && coneHoverIdx <= sim.horizon) {
      const hx = getX(coneHoverIdx);
      ctx.save();
      ctx.strokeStyle = isLight ? 'rgba(13, 22, 28, 0.35)' : 'rgba(255, 255, 255, 0.32)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(hx, pad.top);
      ctx.lineTo(hx, pad.top + plotH);
      ctx.stroke();
      ctx.restore();

      const drawDot = (val: number, color: string) => {
        ctx.beginPath();
        ctx.arc(hx, getY(val), 4.5, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = isLight ? '#FFFFFF' : '#091015';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      };
      drawDot(sim.p90Series[coneHoverIdx], isLight ? '#1D4B61' : '#89C2D9');
      drawDot(sim.p50Series[coneHoverIdx], isLight ? '#0D161C' : '#FFFFFF');
      drawDot(sim.p10Series[coneHoverIdx], '#FF4B3E');
    }
  }, [sim, theme, params.horizonLabels, params.horizonShort, coneHoverIdx, formatAxisMoney]);

  // Draw 24-Bin Histogram Canvas
  const drawHist = useCallback(() => {
    const canvas = histCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;
    const isLight = theme === 'light';
    const pad = { top: 26, right: 26, bottom: 28, left: 66 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    ctx.clearRect(0, 0, width, height);

    const yMax = (sim.maxBinPct || 10) * 1.15;
    const span = sim.maxVal - sim.minVal || 1;
    const getXFromVal = (val: number) => pad.left + ((val - sim.minVal) / span) * plotW;

    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    for (let i = 0; i <= 4; i++) {
      const pct = (i / 4) * yMax;
      const y = pad.top + plotH - (i / 4) * plotH;
      ctx.strokeStyle = isLight ? 'rgba(24, 54, 66, 0.14)' : 'rgba(28, 45, 56, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + plotW, y);
      ctx.stroke();

      ctx.fillStyle = isLight ? '#5E7582' : '#6E8594';
      ctx.fillText(`${pct.toFixed(1)}%`, pad.left - 10, y);
    }

    const numBins = sim.bins.length;
    const slotW = plotW / numBins;
    const barGap = Math.max(2, slotW * 0.14);
    const barW = slotW - barGap;

    sim.bins.forEach((b, idx) => {
      const x = pad.left + idx * slotW + barGap / 2;
      const barH = (b.pct / yMax) * plotH;
      const y = pad.top + plotH - barH;

      let fillColor = isLight ? '#4A7C9B' : '#4A7C9B';
      if (b.center < sim.p10Term || b.center < 0) {
        fillColor = '#FF4B3E';
      } else if (b.center < sim.p50Term) {
        fillColor = isLight ? '#5688A6' : '#5688A6';
      } else if (b.center <= sim.p90Term) {
        fillColor = isLight ? '#1D4B61' : '#89C2D9';
      } else {
        fillColor = isLight ? '#78ACC4' : '#264254';
      }

      if (idx === histHoverBin) {
        fillColor = isLight ? '#0D161C' : '#FFFFFF';
      }

      ctx.fillStyle = fillColor;
      ctx.fillRect(x, y, barW, barH);
    });

    const drawMarker = (val: number, label: string, color: string) => {
      const x = Math.min(pad.left + plotW, Math.max(pad.left, getXFromVal(val)));
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(x, pad.top - 4);
      ctx.lineTo(x, pad.top + plotH);
      ctx.stroke();
      ctx.restore();

      ctx.font = 'bold 10px "JetBrains Mono", monospace';
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(label, x, pad.top - 7);
    };

    drawMarker(sim.p10Term, 'P10', '#FF4B3E');
    drawMarker(sim.p50Term, 'P50', isLight ? '#0D161C' : '#FFFFFF');
    drawMarker(sim.p90Term, 'P90', isLight ? '#1D4B61' : '#89C2D9');

    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillStyle = isLight ? '#5E7582' : '#6E8594';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let k = 0; k <= 4; k++) {
      const val = sim.minVal + (k / 4) * span;
      const x = pad.left + (k / 4) * plotW;
      ctx.fillText(formatAxisMoney(val), x, pad.top + plotH + 10);
    }
  }, [sim, theme, histHoverBin, formatAxisMoney]);

  useEffect(() => {
    drawCone();
    drawHist();
    const onResize = () => {
      drawCone();
      drawHist();
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [drawCone, drawHist]);

  // File import (supports JSON Monte Carlo config OR CSV student/client records)
  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      if (file.name.endsWith('.json')) {
        try {
          const parsed = JSON.parse(text);
          if (parsed && typeof parsed.matricula === 'number') {
            setParams((prev) => ({ ...prev, ...parsed }));
            setFileMsg(
              lang === 'es'
                ? `✓ Parámetros JSON cargados (${file.name})`
                : `✓ JSON parameters loaded (${file.name})`
            );
            return;
          }
          if (Array.isArray(parsed) && parsed.length > 0) {
            onCalibrateFromRecords(parsed, {
              name: file.name,
              fileName: file.name,
              sourceType: 'json_package',
            });
            setFileMsg(
              lang === 'es'
                ? `✓ ${parsed.length} registros JSON aplicados al modelo`
                : `✓ ${parsed.length} JSON records applied`
            );
            return;
          }
        } catch {
          setFileMsg(lang === 'es' ? 'Error al leer JSON' : 'JSON parse error');
        }
      } else {
        const rows = parseCsvToRecords(text);
        if (rows.length > 0) {
          onCalibrateFromRecords(rows, {
            name: file.name,
            fileName: file.name,
            sourceType: 'csv',
          });
          const avgChurn = rows.reduce((s, r) => s + r.churnRiskPct, 0) / rows.length;
          const avgAnnualSpend =
            (rows.reduce((s, r) => s + r.monthlySpendUsd, 0) / rows.length) * 12;
          setParams((prev) => ({
            ...prev,
            retBase: +Math.max(40, Math.min(95, 100 - avgChurn)).toFixed(1),
            arancelM: computeArancelFromAnnualArpu(
              avgAnnualSpend,
              activeClient.currency,
              prev.currencyUnit
            ),
          }));
          setFileMsg(
            lang === 'es'
              ? `✓ ${rows.length} registros CSV calibrados en Retención Base y Arancel`
              : `✓ ${rows.length} CSV rows calibrated into Retention & ARPU`
          );
        } else {
          setFileMsg(
            lang === 'es'
              ? 'Formato CSV no reconocido'
              : 'Unrecognized CSV format'
          );
        }
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportParams = () => {
    const blob = new Blob([JSON.stringify(params, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeClient.id}_montecarlo_params.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const updateNum = (field: keyof MonteCarloConfig, val: string) => {
    const num = parseFloat(val);
    if (!Number.isNaN(num)) {
      setParams((prev) => ({ ...prev, [field]: num }));
    }
  };

  const deltaPp = sim.ret2030P50 - params.retBase;
  let veredicto = '';
  let verdictTone: 'ice' | 'neutral' | 'coral' = 'neutral';
  if (sim.probMetaPdei >= 60 && sim.probPositiveVan >= 90) {
    veredicto =
      lang === 'es'
        ? 'ALTA VIABILIDAD ESTRATÉGICA Y FINANCIERA'
        : 'HIGH STRATEGIC & FINANCIAL VIABILITY';
    verdictTone = 'ice';
  } else if (sim.probPositiveVan >= 80) {
    veredicto =
      lang === 'es'
        ? 'FINANCIERAMENTE ROBUSTO · CALIBRAR ADOPCIÓN'
        : 'FINANCIALLY ROBUST · TUNE ADOPTION';
    verdictTone = 'neutral';
  } else {
    veredicto =
      lang === 'es'
        ? 'SENSIBLE A ADOPCIÓN Y ELASTICIDAD H3'
        : 'SENSITIVE TO ADOPTION & H3 ELASTICITY';
    verdictTone = 'coral';
  }

  return (
    <div className="site-container">
      {/* Institutional Context Header Bar */}
      <ReportHeader
        eyebrow="MODELO 01 · MONTE CARLO STOCHASTIC ENGINE (10,000 TRIALS)"
        title={`${lang === 'es' ? 'SIMULADOR MONTE CARLO (VAN & PDEI)' : 'MONTE CARLO SIMULATOR (NPV & PDEI)'} · ${activeClient.clientName.split('·')[0].split('—')[0].trim()}`}
        description={`${activeClient.dataSourceTag[lang]} · ${params.programBadge[lang]} · ${
          lang === 'es'
            ? '10,000 iteraciones Box-Muller, abanico estocástico P10/P50/P90 y valoración presente neta.'
            : '10,000 Box-Muller trials, P10/P50/P90 stochastic cone & net present valuation.'
        }`}
        actions={
          <>
            <label className="btn-outline" style={{ cursor: 'pointer' }}>
              {lang === 'es' ? 'Cargar CSV / JSON' : 'Load CSV / JSON'}
              <input type="file" accept=".csv,.json" onChange={handleFileUpload} style={{ display: 'none' }} />
            </label>
            <button type="button" className="btn-outline" onClick={handleExportParams}>
              {lang === 'es' ? 'Exportar JSON' : 'Export JSON'}
            </button>
          </>
        }
      />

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

      {/* Unified Segment / Cohort Scope Filter Bar */}
      <ScopeFilterBar
        lang={lang}
        activeClient={activeClient}
        records={records}
        scopeDim={scopeDim}
        scopeGroupId={scopeGroupId}
        onChangeScope={(nextDim, nextGroup) => {
          setScopeDim(nextDim);
          setScopeGroupId(nextGroup ? nextGroup.id : 'ALL');
          applyScopeGroupToParams(nextGroup);
        }}
        label={lang === 'es' ? 'ALCANCE ESTOCÁSTICO:' : 'SIMULATION SCOPE:'}
      />

      {/* Asymmetric 2-Column Quantitative Terminal */}
      <div className="model-asymmetric-grid">
        {/* LEFT COLUMN: 14 STOCHASTIC PARAMETERS */}
        <aside className="hud-panel">
          <div className="hud-title" style={{ borderBottom: '1px solid var(--border-hairline)', paddingBottom: '0.75rem' }}>
            <span style={{ color: 'var(--text-white)' }}>
              {lang === 'es' ? 'PARÁMETROS ESTOCÁSTICOS' : 'STOCHASTIC PARAMETERS'}
            </span>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--slate-6)' }} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.9rem 0.8rem' }}>
            {/* 1. Matricula */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                <label htmlFor="mc-mat" className="font-mono-tech" style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>
                  {lang === 'es' ? 'MATRÍCULA / BASE' : 'ACTIVE BASE'}
                </label>
                <div className="tooltip-wrap tooltip-left" tabIndex={0}>
                  <span className="font-mono-tech" style={{ fontSize: '0.62rem', color: 'var(--text-silver)', cursor: 'help' }}>?</span>
                  <div className="tooltip-popup">
                    Dotación inicial de {params.unitLabel} activos (ej. 52,137 estudiantes SIES 2025 en IPLACEX).
                  </div>
                </div>
              </div>
              <input
                id="mc-mat"
                type="number"
                className="quant-input"
                style={{ padding: '0.48rem 0.65rem', fontSize: '0.85rem' }}
                value={params.matricula}
                onChange={(e) => updateNum('matricula', e.target.value)}
              />
            </div>

            {/* 2. Crec Matricula */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                <label htmlFor="mc-crec" className="font-mono-tech" style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>
                  {lang === 'es' ? 'CREC. BASE (%)' : 'GROWTH (%)'}
                </label>
                <div className="tooltip-wrap tooltip-right" tabIndex={0}>
                  <span className="font-mono-tech" style={{ fontSize: '0.62rem', color: 'var(--text-silver)', cursor: 'help' }}>?</span>
                  <div className="tooltip-popup">
                    Expansión anual vegetativa esperada de la base activa.
                  </div>
                </div>
              </div>
              <input
                id="mc-crec"
                type="number"
                step="0.1"
                className="quant-input"
                style={{ padding: '0.48rem 0.65rem', fontSize: '0.85rem' }}
                value={params.crecMat}
                onChange={(e) => updateNum('crecMat', e.target.value)}
              />
            </div>

            {/* 3. Retencion Base */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                <label htmlFor="mc-retb" className="font-mono-tech" style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>
                  {lang === 'es' ? 'RETENCIÓN BASE (%)' : 'BASE RETENTION (%)'}
                </label>
                <div className="tooltip-wrap tooltip-left" tabIndex={0}>
                  <span className="font-mono-tech" style={{ fontSize: '0.62rem', color: 'var(--text-silver)', cursor: 'help' }}>?</span>
                  <div className="tooltip-popup">
                    Línea base de permanencia sin intervención (ej. 74.3% SIES 2025).
                  </div>
                </div>
              </div>
              <input
                id="mc-retb"
                type="number"
                step="0.1"
                className="quant-input"
                style={{ padding: '0.48rem 0.65rem', fontSize: '0.85rem' }}
                value={params.retBase}
                onChange={(e) => updateNum('retBase', e.target.value)}
              />
            </div>

            {/* 4. Volatil Retencion */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                <label htmlFor="mc-retv" className="font-mono-tech" style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>
                  VOLATIL. RET. σ (%)
                </label>
                <div className="tooltip-wrap tooltip-right" tabIndex={0}>
                  <span className="font-mono-tech" style={{ fontSize: '0.62rem', color: 'var(--text-silver)', cursor: 'help' }}>?</span>
                  <div className="tooltip-popup">
                    Dispersión histórica (±pp) por choques macroeconómicos o laborales.
                  </div>
                </div>
              </div>
              <input
                id="mc-retv"
                type="number"
                step="0.1"
                className="quant-input"
                style={{ padding: '0.48rem 0.65rem', fontSize: '0.85rem' }}
                value={params.retVol}
                onChange={(e) => updateNum('retVol', e.target.value)}
              />
            </div>

            {/* 5. Activacion SSO */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                <label htmlFor="mc-actm" className="font-mono-tech" style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>
                  {lang === 'es' ? 'ACTIVACIÓN SSO (%)' : 'SSO ADOPTION (%)'}
                </label>
                <div className="tooltip-wrap tooltip-left" tabIndex={0}>
                  <span className="font-mono-tech" style={{ fontSize: '0.62rem', color: 'var(--text-silver)', cursor: 'help' }}>?</span>
                  <div className="tooltip-popup">
                    Porcentaje de usuarios activos que activan beneficios en el ecosistema.
                  </div>
                </div>
              </div>
              <input
                id="mc-actm"
                type="number"
                step="1"
                className="quant-input"
                style={{ padding: '0.48rem 0.65rem', fontSize: '0.85rem' }}
                value={params.actMedia}
                onChange={(e) => updateNum('actMedia', e.target.value)}
              />
            </div>

            {/* 6. Volatil Activacion */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                <label htmlFor="mc-actv" className="font-mono-tech" style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>
                  VOLATIL. ACT. σ (%)
                </label>
                <div className="tooltip-wrap tooltip-right" tabIndex={0}>
                  <span className="font-mono-tech" style={{ fontSize: '0.62rem', color: 'var(--text-silver)', cursor: 'help' }}>?</span>
                  <div className="tooltip-popup">
                    Incertidumbre conductual pre-Focus Group sobre la adopción real.
                  </div>
                </div>
              </div>
              <input
                id="mc-actv"
                type="number"
                step="0.5"
                className="quant-input"
                style={{ padding: '0.48rem 0.65rem', fontSize: '0.85rem' }}
                value={params.actVol}
                onChange={(e) => updateNum('actVol', e.target.value)}
              />
            </div>

            {/* 7. Lift Retencion */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                <label htmlFor="mc-liftm" className="font-mono-tech" style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>
                  LIFT RETENCIÓN (+PP)
                </label>
                <div className="tooltip-wrap tooltip-left" tabIndex={0}>
                  <span className="font-mono-tech" style={{ fontSize: '0.62rem', color: 'var(--text-silver)', cursor: 'help' }}>?</span>
                  <div className="tooltip-popup">
                    Hipótesis H3: incremento en retención entre usuarios activos del programa.
                  </div>
                </div>
              </div>
              <input
                id="mc-liftm"
                type="number"
                step="0.2"
                className="quant-input"
                style={{ padding: '0.48rem 0.65rem', fontSize: '0.85rem' }}
                value={params.liftMedia}
                onChange={(e) => updateNum('liftMedia', e.target.value)}
              />
            </div>

            {/* 8. Volatil Lift */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                <label htmlFor="mc-liftv" className="font-mono-tech" style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>
                  VOLATIL. LIFT σ
                </label>
                <div className="tooltip-wrap tooltip-right" tabIndex={0}>
                  <span className="font-mono-tech" style={{ fontSize: '0.62rem', color: 'var(--text-silver)', cursor: 'help' }}>?</span>
                  <div className="tooltip-popup">
                    Desviación estándar (±pp) sobre el impacto neto en retención.
                  </div>
                </div>
              </div>
              <input
                id="mc-liftv"
                type="number"
                step="0.1"
                className="quant-input"
                style={{ padding: '0.48rem 0.65rem', fontSize: '0.85rem' }}
                value={params.liftVol}
                onChange={(e) => updateNum('liftVol', e.target.value)}
              />
            </div>

            {/* 9. Arancel / ARPU Neto */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                <label htmlFor="mc-aran" className="font-mono-tech" style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>
                  {lang === 'es' ? 'ARANCEL / ARPU ($M)' : 'NET ARPU ($M)'}
                </label>
                <div className="tooltip-wrap tooltip-left" tabIndex={0}>
                  <span className="font-mono-tech" style={{ fontSize: '0.62rem', color: 'var(--text-silver)', cursor: 'help' }}>?</span>
                  <div className="tooltip-popup">
                    Ingreso neto anual retenido por usuario evitado de fuga ({params.currencyUnit}).
                  </div>
                </div>
              </div>
              <input
                id="mc-aran"
                type="number"
                step="0.05"
                className="quant-input"
                style={{ padding: '0.48rem 0.65rem', fontSize: '0.85rem' }}
                value={params.arancelM}
                onChange={(e) => updateNum('arancelM', e.target.value)}
              />
            </div>

            {/* 10. CAPEX */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                <label htmlFor="mc-capex" className="font-mono-tech" style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>
                  INV. CAPEX ($M)
                </label>
                <div className="tooltip-wrap tooltip-right" tabIndex={0}>
                  <span className="font-mono-tech" style={{ fontSize: '0.62rem', color: 'var(--text-silver)', cursor: 'help' }}>?</span>
                  <div className="tooltip-popup">
                    Inversión inicial de plataforma e integración T0.
                  </div>
                </div>
              </div>
              <input
                id="mc-capex"
                type="number"
                step="5"
                className="quant-input"
                style={{ padding: '0.48rem 0.65rem', fontSize: '0.85rem' }}
                value={params.capexM}
                onChange={(e) => updateNum('capexM', e.target.value)}
              />
            </div>

            {/* 11. OPEX */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                <label htmlFor="mc-opex" className="font-mono-tech" style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>
                  OPEX ANUAL ($M)
                </label>
                <div className="tooltip-wrap tooltip-left" tabIndex={0}>
                  <span className="font-mono-tech" style={{ fontSize: '0.62rem', color: 'var(--text-silver)', cursor: 'help' }}>?</span>
                  <div className="tooltip-popup">
                    Costo operativo anual del ecosistema (Escenario B B2B2C costo directo $0).
                  </div>
                </div>
              </div>
              <input
                id="mc-opex"
                type="number"
                step="2"
                className="quant-input"
                style={{ padding: '0.48rem 0.65rem', fontSize: '0.85rem' }}
                value={params.opexM}
                onChange={(e) => updateNum('opexM', e.target.value)}
              />
            </div>

            {/* 12. WACC */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                <label htmlFor="mc-wacc" className="font-mono-tech" style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>
                  TASA WACC (%)
                </label>
                <div className="tooltip-wrap tooltip-right" tabIndex={0}>
                  <span className="font-mono-tech" style={{ fontSize: '0.62rem', color: 'var(--text-silver)', cursor: 'help' }}>?</span>
                  <div className="tooltip-popup">
                    Tasa de descuento institucional para traer a valor presente los flujos Y1–Y4.
                  </div>
                </div>
              </div>
              <input
                id="mc-wacc"
                type="number"
                step="0.5"
                className="quant-input"
                style={{ padding: '0.48rem 0.65rem', fontSize: '0.85rem' }}
                value={params.wacc}
                onChange={(e) => updateNum('wacc', e.target.value)}
              />
            </div>

            {/* 13. Meta Retención */}
            <div>
              <label htmlFor="mc-target" className="font-mono-tech" style={{ display: 'block', fontSize: '0.64rem', color: 'var(--text-muted)', marginBottom: '0.3rem' }}>
                {lang === 'es' ? 'META RET. (%)' : 'TARGET RET. (%)'}
              </label>
              <input
                id="mc-target"
                type="number"
                step="0.5"
                className="quant-input"
                style={{ padding: '0.48rem 0.65rem', fontSize: '0.85rem', color: 'var(--slate-6)' }}
                value={params.targetRetPct}
                onChange={(e) => updateNum('targetRetPct', e.target.value)}
              />
            </div>

            {/* 14. Iteraciones */}
            <div>
              <label htmlFor="mc-iter" className="font-mono-tech" style={{ display: 'block', fontSize: '0.64rem', color: 'var(--text-muted)', marginBottom: '0.3rem' }}>
                ITERACIONES (N)
              </label>
              <select
                id="mc-iter"
                className="quant-input"
                style={{ padding: '0.48rem 0.55rem', fontSize: '0.8rem' }}
                value={iterations}
                onChange={(e) => setIterations(Number(e.target.value))}
              >
                <option value={1000}>1,000 Runs</option>
                <option value={5000}>5,000 Runs</option>
                <option value={10000}>10,000 Runs</option>
                <option value={25000}>25,000 Runs</option>
              </select>
            </div>
          </div>

          {/* Action Buttons */}
          <div style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid var(--border-hairline)', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            <button
              type="button"
              className="btn-primary"
              style={{ width: '100%' }}
              onClick={() => setSimSeed((s) => s + 1)}
            >
              {lang === 'es' ? 'RE-SIMULAR ESCENARIOS' : 'RE-RUN SIMULATION'}
            </button>
            <button
              type="button"
              className="btn-outline"
              style={{ width: '100%' }}
              onClick={() => {
                setScopeDim('all');
                setScopeGroupId('ALL');
                setParams(activeClient.monteCarlo);
                setIterations(5000);
                setSimSeed((s) => s + 1);
              }}
            >
              {lang === 'es' ? 'RESTAURAR BASELINE' : 'RESTORE BASELINE'}
            </button>
            <div className="font-mono-tech" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.65rem', color: 'var(--text-muted)', paddingTop: '0.25rem' }}>
              <span>BOX-MULLER · {params.currencyUnit}</span>
              <span>{sim.latencyMs} ms</span>
            </div>
          </div>
        </aside>

        {/* RIGHT COLUMN: 5 KPI CARDS + STOCHASTIC CONE + 24-BIN HISTOGRAM + DIAGNOSTIC */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
          {/* 5 KPI Cards */}
          <div className="kpi-row-5">
            <div className="kpi-tile coral-tile">
              <div className="kpi-tile-lbl">P10 DOWNSIDE VAN</div>
              <div className="kpi-tile-val">{formatMoney(sim.p10Term)}</div>
              <div className="kpi-tile-sub">{params.currencyUnit} · Cola 10%</div>
            </div>

            <div className="kpi-tile ice-tile">
              <div className="kpi-tile-lbl">P50 MEDIAN VAN</div>
              <div className="kpi-tile-val">{formatMoney(sim.p50Term)}</div>
              <div className="kpi-tile-sub">{params.currencyUnit} · Caso Central</div>
            </div>

            <div className="kpi-tile ice-tile">
              <div className="kpi-tile-lbl">P90 UPSIDE VAN</div>
              <div className="kpi-tile-val" style={{ color: 'var(--slate-6)' }}>
                {formatMoney(sim.p90Term)}
              </div>
              <div className="kpi-tile-sub">{params.currencyUnit} · Percentil 90</div>
            </div>

            <div className="kpi-tile">
              <div className="kpi-tile-lbl">{lang === 'es' ? 'RETENCIÓN 2030 P50' : '2030 RETENTION P50'}</div>
              <div
                className="kpi-tile-val"
                style={{ color: sim.ret2030P50 >= params.targetRetPct ? 'var(--slate-6)' : 'var(--coral)' }}
              >
                {sim.ret2030P50.toFixed(2)}%
              </div>
              <div className="kpi-tile-sub" style={{ color: 'var(--slate-6)' }}>
                +{sim.p50Students.toLocaleString(isClp ? 'es-CL' : 'en-US')} {params.unitLabel}
              </div>
            </div>

            <div className="kpi-tile">
              <div className="kpi-tile-lbl">
                PROB. META ≥{params.targetRetPct}%
              </div>
              <div
                className="kpi-tile-val"
                style={{ color: sim.probMetaPdei >= 60 ? 'var(--text-white)' : 'var(--coral)' }}
              >
                {sim.probMetaPdei.toFixed(1)}%
              </div>
              <div className="kpi-tile-sub">
                Prob. VAN &gt;$0: {sim.probPositiveVan.toFixed(1)}%
              </div>
            </div>
          </div>

          {/* Card 1: Stochastic Valuation Cone */}
          <ExpandableCard
            lang={lang}
            modalTitle={
              lang === 'es'
                ? 'Cono Estocástico de Valoración Acumulada (2027–2030)'
                : 'Cumulative Stochastic Valuation Cone (2027–2030)'
            }
            title={
              lang === 'es'
                ? 'CONO ESTOCÁSTICO DE VALORACIÓN ACUMULADA (2027–2030)'
                : 'CUMULATIVE STOCHASTIC VALUATION CONE (2027–2030)'
            }
            badge={
              <div style={{ display: 'flex', gap: '0.8rem', fontSize: '0.68rem', flexWrap: 'wrap' }}>
                <span style={{ color: 'var(--slate-6)' }}>■ P10–P90</span>
                <span style={{ color: 'var(--text-white)' }}>— P50 MEDIAN</span>
                <span style={{ color: 'var(--coral)' }}>— P10 DOWNSIDE</span>
              </div>
            }
          >
            <div style={{ position: 'relative', width: '100%', height: '270px' }}>
              <canvas
                ref={coneCanvasRef}
                style={{ width: '100%', height: '100%', display: 'block', cursor: 'crosshair' }}
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const mouseX = e.clientX - rect.left;
                  const padL = 66;
                  const plotW = rect.width - padL - 32;
                  if (mouseX < padL - 10 || mouseX > padL + plotW + 10) {
                    setConeHoverIdx(-1);
                    setConeTipPos(null);
                    return;
                  }
                  const ratio = Math.min(1, Math.max(0, (mouseX - padL) / plotW));
                  setConeHoverIdx(Math.round(ratio * sim.horizon));
                  setConeTipPos({
                    x: Math.min(rect.width - 240, Math.max(10, mouseX + 14)),
                    y: 12,
                  });
                }}
                onMouseLeave={() => {
                  setConeHoverIdx(-1);
                  setConeTipPos(null);
                }}
              />
              {coneHoverIdx >= 0 && coneTipPos && (
                <div
                  className="canvas-tooltip"
                  style={{ left: `${coneTipPos.x}px`, top: `${coneTipPos.y}px`, opacity: 1 }}
                >
                  <div style={{ fontWeight: 700, marginBottom: '4px', borderBottom: '1px solid #233B48', paddingBottom: '3px' }}>
                    {params.horizonLabels[coneHoverIdx]}
                  </div>
                  <div style={{ color: '#89C2D9' }}>
                    P90: {formatMoney(sim.p90Series[coneHoverIdx])} (Ret. {sim.retP90Series[coneHoverIdx].toFixed(2)}%)
                  </div>
                  <div style={{ color: '#FFFFFF' }}>
                    P50: {formatMoney(sim.p50Series[coneHoverIdx])} (Ret. {sim.retP50Series[coneHoverIdx].toFixed(2)}%)
                  </div>
                  <div style={{ color: '#FF4B3E' }}>
                    P10: {formatMoney(sim.p10Series[coneHoverIdx])} (Ret. {sim.retP10Series[coneHoverIdx].toFixed(2)}%)
                  </div>
                </div>
              )}
            </div>
          </ExpandableCard>

          {/* Card 2: Terminal VAN Histogram (24 Bins) */}
          <ExpandableCard
            lang={lang}
            modalTitle={
              lang === 'es'
                ? 'Distribución de Probabilidad VAN Terminal 2030 (24 Bins)'
                : '2030 Terminal NPV Probability Distribution (24 Bins)'
            }
            title={
              lang === 'es'
                ? 'DISTRIBUCIÓN DE PROBABILIDAD VAN TERMINAL 2030 (24 BINS)'
                : '2030 TERMINAL NPV PROBABILITY DISTRIBUTION (24 BINS)'
            }
            badge={
              <span style={{ color: 'var(--slate-6)' }}>
                N = {sim.runs.toLocaleString(isClp ? 'es-CL' : 'en-US')} ITERACIONES
              </span>
            }
          >
            <div style={{ position: 'relative', width: '100%', height: '240px' }}>
              <canvas
                ref={histCanvasRef}
                style={{ width: '100%', height: '100%', display: 'block', cursor: 'crosshair' }}
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const mouseX = e.clientX - rect.left;
                  const padL = 66;
                  const plotW = rect.width - padL - 26;
                  if (mouseX < padL || mouseX > padL + plotW) {
                    setHistHoverBin(-1);
                    setHistTipPos(null);
                    return;
                  }
                  const slotW = plotW / sim.bins.length;
                  const binIdx = Math.min(sim.bins.length - 1, Math.max(0, Math.floor((mouseX - padL) / slotW)));
                  setHistHoverBin(binIdx);
                  setHistTipPos({
                    x: Math.min(rect.width - 210, Math.max(10, mouseX + 12)),
                    y: 16,
                  });
                }}
                onMouseLeave={() => {
                  setHistHoverBin(-1);
                  setHistTipPos(null);
                }}
              />
              {histHoverBin >= 0 && histTipPos && sim.bins[histHoverBin] && (
                <div
                  className="canvas-tooltip"
                  style={{ left: `${histTipPos.x}px`, top: `${histTipPos.y}px`, opacity: 1 }}
                >
                  <div style={{ color: '#89C2D9', fontWeight: 700, marginBottom: '3px' }}>
                    VAN TERMINAL 2030 ({params.currencyUnit})
                  </div>
                  <div>
                    {formatMoney(sim.bins[histHoverBin].start)} –{' '}
                    {formatMoney(sim.bins[histHoverBin].end)}
                  </div>
                  <div style={{ color: '#A3B8C4', marginTop: '3px' }}>
                    Prob: <strong style={{ color: '#FFFFFF' }}>{sim.bins[histHoverBin].pct.toFixed(2)}%</strong> ({sim.bins[histHoverBin].count} runs)
                  </div>
                </div>
              )}
            </div>
          </ExpandableCard>
        </div>
      </div>

      {/* Executive Simulation Diagnosis */}
      <SimulationDiagnosis
            lang={lang}
            modelName={lang === 'es' ? 'Monte Carlo (VAN & PDEI)' : 'Monte Carlo (NPV & PDEI)'}
            verdictLabel={veredicto}
            verdictTone={
              verdictTone === 'coral' ? 'coral' : verdictTone === 'ice' ? 'emerald' : 'neutral'
            }
            executiveSummary={
              lang === 'es'
                ? `Alcance activo: ${selectedScopeGroup ? `${selectedScopeGroup.name} (${selectedScopeGroup.sharePct}% de la base)` : 'Base Completa 100%'}. Bajo ${sim.runs.toLocaleString()} trayectorias estocásticas desde una línea base de ${params.retBase.toFixed(1)}%, la retención proyectada en 2030 alcanza una mediana de ${sim.ret2030P50.toFixed(2)}% (${deltaPp >= 0 ? '+' : ''}${deltaPp.toFixed(2)} pp vs. base) con VAN P50 de ${formatMoney(sim.p50Term)} y ${sim.probMetaPdei.toFixed(1)}% de probabilidad de cumplir la meta institucional (${params.targetRetPct}%).`
                : `Active scope: ${selectedScopeGroup ? `${selectedScopeGroup.name} (${selectedScopeGroup.sharePct}% share)` : '100% Full Base'}. Across ${sim.runs.toLocaleString()} stochastic trials from ${params.retBase.toFixed(1)}% baseline, 2030 median retention reaches ${sim.ret2030P50.toFixed(2)}% (${deltaPp >= 0 ? '+' : ''}${deltaPp.toFixed(2)} pp) with P50 NPV of ${formatMoney(sim.p50Term)}.`
            }
            assumptions={[
              {
                label: lang === 'es' ? 'Alcance / Matrícula Inicial' : 'Scope / Starting Base',
                value: `${selectedScopeGroup ? selectedScopeGroup.name : '100% Base'} · ${params.matricula.toLocaleString()} ${params.unitLabel}`,
              },
              {
                label: lang === 'es' ? 'Retención Base ± Volatilidad' : 'Base Retention ± Volatility',
                value: `${params.retBase.toFixed(1)}% ± ${params.retVol.toFixed(1)}%`,
              },
              {
                label: lang === 'es' ? 'Adopción & Lift Beneficios' : 'Adoption & Retention Lift',
                value: `${params.actMedia.toFixed(1)}% · +${params.liftMedia.toFixed(1)} pp`,
              },
              {
                label: lang === 'es' ? 'CAPEX / OPEX / WACC' : 'CAPEX / OPEX / WACC',
                value: `${formatMoney(params.capexM)} / ${formatMoney(params.opexM)} / ${params.wacc}%`,
              },
            ]}
            resultsSummary={[
              {
                label: lang === 'es' ? 'Retención 2030 P50 vs Meta' : '2030 P50 Retention vs Target',
                value: `${sim.ret2030P50.toFixed(2)}% (${sim.probMetaPdei.toFixed(1)}% prob.)`,
                tone: sim.ret2030P50 >= params.targetRetPct ? 'emerald' : 'coral',
              },
              {
                label: lang === 'es' ? 'VAN Terminal P50' : 'Terminal P50 NPV',
                value: formatMoney(sim.p50Term),
                tone: sim.p50Term > 0 ? 'emerald' : 'coral',
              },
              {
                label: lang === 'es' ? 'Banda Riesgo P10 – P90' : 'P10 – P90 Risk Band',
                value: `${formatMoney(sim.p10Term)} – ${formatMoney(sim.p90Term)}`,
              },
              {
                label: lang === 'es' ? 'Retención Acumulada / Prob. VAN>0' : 'Retained Cum. / Prob. NPV>0',
                value: `+${sim.p50Students.toLocaleString()} · ${sim.probPositiveVan.toFixed(1)}%`,
                tone: sim.probPositiveVan >= 80 ? 'emerald' : 'coral',
              },
            ]}
            risks={[
              {
                title:
                  lang === 'es'
                    ? 'Incumplimiento de Meta por Baja Adopción'
                    : 'Target Miss from Low Adoption',
                severity: sim.probMetaPdei < 55 ? 'ALTO' : sim.probMetaPdei < 75 ? 'MEDIO' : 'BAJO',
                detail:
                  lang === 'es'
                    ? `La dispersión de adopción (±${params.actVol.toFixed(1)} pp) deja un ${(100 - sim.probMetaPdei).toFixed(1)}% de escenarios bajo el umbral ${params.targetRetPct}%.`
                    : `Adoption dispersion (±${params.actVol.toFixed(1)} pp) leaves ${(100 - sim.probMetaPdei).toFixed(1)}% of paths below ${params.targetRetPct}%.`,
              },
              {
                title:
                  lang === 'es'
                    ? 'Exposición en Cola Baja (Percentil P10)'
                    : 'Downside Tail Risk (P10)',
                severity: sim.p10Term < 0 ? 'ALTO' : 'MEDIO',
                detail:
                  lang === 'es'
                    ? `En el 10% más adverso el VAN cae a ${formatMoney(sim.p10Term)} si la fricción financiera y el OPEX presionan simultáneamente.`
                    : `In the bottom 10% of runs NPV compresses to ${formatMoney(sim.p10Term)} under simultaneous cost and attrition shocks.`,
              },
            ]}
            proposals={[
              {
                action:
                  lang === 'es'
                    ? 'Asegurar piso de adopción ≥ 40% en Ola 1'
                    : 'Secure ≥ 40% Adoption Floor in Wave 1',
                tag: 'P1 · ADOPCIÓN',
                impact:
                  lang === 'es'
                    ? 'Cada +5 pp de adopción sostenida reduce la varianza del cono P10–P90 y eleva la probabilidad de superar la meta sobre 75%.'
                    : 'Every +5 pp sustained adoption compresses P10–P90 downside and pushes target attainment above 75%.',
              },
              {
                action:
                  lang === 'es'
                    ? 'Recalibrar lift con evidencia de focus groups'
                    : 'Recalibrate Lift Post-Focus Group',
                tag: 'P2 · BAYESIANO',
                impact:
                  lang === 'es'
                    ? `Sustituir el supuesto pre-campo (+${params.liftMedia.toFixed(1)} ± ${params.liftVol.toFixed(1)} pp) antes de comprometer la totalidad del CAPEX ($${params.capexM}M).`
                    : `Replace pre-field prior (+${params.liftMedia.toFixed(1)} ± ${params.liftVol.toFixed(1)} pp) prior to full $${params.capexM}M CAPEX deployment.`,
              },
            ]}
            onOpenGeneralReport={onOpenGeneralReport}
          />
    </div>
  );
}
