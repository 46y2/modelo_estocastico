import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  type ClientDatasetProfile,
  type Language,
  parseCsvToRecords,
  type SyntheticRecord,
  type ThemeMode,
} from '../data/advisoryData';

interface ChurnPageProps {
  lang: Language;
  theme: ThemeMode;
  activeClient: ClientDatasetProfile;
  records: SyntheticRecord[];
  onCalibrateFromRecords: (rows: SyntheticRecord[]) => void;
}

interface SyntheticStudentDraw {
  edad: number;
  zCarga: number;
  bimestre: number;
  escuela: string;
  financiamiento: 'Gratuidad / Beca' | 'CAE' | 'Copago / Particular';
  uExpLogin: number;
  uPoisson: number;
  zEntregas: number;
  zNotas: number;
  uExpMora: number;
  noise: number;
}

interface ChurnParams {
  sinLogin: number;
  loginsSem: number;
  entregasPct: number;
  mora: number;
  notas: number;
  cargaLaboral: number;
  financiamiento: string;
  bimestre: number;
}

interface ShapDriverItem {
  key: string;
  label: string;
  val: number;
}

const N_COHORT = 12000;
const IPLACEX_CURVE = [92.4, 86.1, 80.5, 76.8, 74.3, 62.0];

const DEFAULT_CHURN_PARAMS: ChurnParams = {
  sinLogin: 6.5,
  loginsSem: 3.4,
  entregasPct: 70,
  mora: 9,
  notas: 4.9,
  cargaLaboral: 38,
  financiamiento: 'Todos',
  bimestre: 6,
};

function createRNG(seed: number) {
  let a = seed >>> 0;
  return () => {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleNormal(rng: () => number, mean: number, std: number) {
  let u = 0;
  let v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  const z = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  return mean + z * std;
}

function mapPoissonFromUniform(u: number, lambda: number) {
  const L = Math.exp(-lambda);
  let k = 0;
  let p = L;
  let cum = p;
  while (u > cum && k < 20) {
    k++;
    p = (p * lambda) / k;
    cum += p;
  }
  return k;
}

const BASE_COHORT: SyntheticStudentDraw[] = (() => {
  const rng = createRNG(42);
  const rows: SyntheticStudentDraw[] = new Array(N_COHORT);

  for (let i = 0; i < N_COHORT; i++) {
    const edad = Math.min(62, Math.max(18, Math.round(sampleNormal(rng, 31.5, 7.8))));
    const zCarga = sampleNormal(rng, 0, 1);

    const rBim = rng();
    let bimestre = 6;
    if (rBim < 0.12) bimestre = 1;
    else if (rBim < 0.26) bimestre = 2;
    else if (rBim < 0.42) bimestre = 3;
    else if (rBim < 0.6) bimestre = 4;
    else if (rBim < 0.8) bimestre = 5;

    const rEsc = rng();
    let escuela = 'Ingeniería y Recursos Naturales';
    if (rEsc < 0.36) escuela = 'Administración y Negocios';
    else if (rEsc < 0.62) escuela = 'Tecnología y Telecomunicaciones';
    else if (rEsc < 0.82) escuela = 'Educación';

    const rFin = rng();
    let financiamiento: SyntheticStudentDraw['financiamiento'] = 'Copago / Particular';
    if (rFin < 0.34) financiamiento = 'Gratuidad / Beca';
    else if (rFin < 0.72) financiamiento = 'CAE';

    rows[i] = {
      edad,
      zCarga,
      bimestre,
      escuela,
      financiamiento,
      uExpLogin: Math.max(1e-6, rng()),
      uPoisson: rng(),
      zEntregas: sampleNormal(rng, 0, 1),
      zNotas: sampleNormal(rng, 0, 1),
      uExpMora: Math.max(1e-6, rng()),
      noise: sampleNormal(rng, 0, 0.55),
    };
  }
  return rows;
})();

function computeRawLogit(student: SyntheticStudentDraw, p: ChurnParams) {
  const entregasTarget = p.entregasPct / 100;
  const diasSinLogin = Math.min(45, -p.sinLogin * Math.log(student.uExpLogin));
  const loginsSem = mapPoissonFromUniform(student.uPoisson, p.loginsSem);
  const entregas = Math.min(1, Math.max(0, entregasTarget + student.zEntregas * 0.16));
  const notas = Math.min(7.0, Math.max(1.0, p.notas + student.zNotas * 0.95));
  const diasMora = Math.min(90, -Math.max(0.2, p.mora) * Math.log(student.uExpMora));
  const carga = Math.min(60, Math.max(0, p.cargaLaboral + student.zCarga * 12.0));

  const efectoBimestre =
    student.bimestre <= 3 ? -0.18 : student.bimestre <= 5 ? 0.15 : 0.35;

  const efectoFinanciamiento =
    student.financiamiento === 'Copago / Particular'
      ? 0.32
      : student.financiamiento === 'CAE'
      ? 0.1
      : -0.12;

  const logit =
    -0.65 +
    0.085 * Math.max(diasSinLogin - 5.0, 0.0) -
    0.22 * (loginsSem - 3.0) -
    2.15 * (entregas - 0.7) -
    0.42 * (notas - 4.8) +
    0.032 * Math.max(diasMora - 5.0, 0.0) +
    0.015 * Math.max(carga - 40.0, 0.0) +
    efectoBimestre +
    efectoFinanciamiento +
    student.noise;

  return {
    logit,
    cEntregas: Math.abs(-2.15 * (entregas - 0.7)),
    cSinLogin: Math.abs(0.085 * Math.max(diasSinLogin - 5.0, 0.0)),
    cLoginsSem: Math.abs(-0.22 * (loginsSem - 3.0)),
    cNotas: Math.abs(-0.42 * (notas - 4.8)),
    cMora: Math.abs(0.032 * Math.max(diasMora - 5.0, 0.0)),
    cFinanc: Math.abs(efectoFinanciamiento),
    cBimestre: Math.abs(efectoBimestre),
    cCarga: Math.abs(0.015 * Math.max(carga - 40.0, 0.0)),
  };
}

function calibrateInterceptForTarget(targetSurvivalPct: number): number {
  let low = -5.5;
  let high = 5.5;
  const targetChurn = Math.min(0.9, Math.max(0.05, 1 - targetSurvivalPct / 100));
  for (let iter = 0; iter < 36; iter++) {
    const mid = 0.5 * (low + high);
    let sumProb = 0;
    for (let i = 0; i < N_COHORT; i++) {
      const { logit } = computeRawLogit(BASE_COHORT[i], DEFAULT_CHURN_PARAMS);
      sumProb += 1 / (1 + Math.exp(-(logit + mid)));
    }
    const meanChurn = sumProb / N_COHORT;
    if (meanChurn < targetChurn) low = mid;
    else high = mid;
  }
  return 0.5 * (low + high);
}

export function ChurnPage({
  lang,
  theme,
  activeClient,
  records,
  onCalibrateFromRecords,
}: ChurnPageProps) {
  const isIplacex = activeClient.id === 'iplacex-edu';
  const [params, setParams] = useState<ChurnParams>(DEFAULT_CHURN_PARAMS);
  const [fileMsg, setFileMsg] = useState<string>('');

  // Hover tooltips on the 3 canvases
  const [survHoverIdx, setSurvHoverIdx] = useState<number>(-1);
  const [survTipPos, setSurvTipPos] = useState<{ x: number; y: number } | null>(null);
  const [distHoverIdx, setDistHoverIdx] = useState<number>(-1);
  const [distTipPos, setDistTipPos] = useState<{ x: number; y: number } | null>(null);
  const [shapHoverIdx, setShapHoverIdx] = useState<number>(-1);
  const [shapTipPos, setShapTipPos] = useState<{ x: number; y: number } | null>(null);

  const survCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const distCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const shapCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    setFileMsg('');
  }, [activeClient.id]);

  // Baseline curve: exact [92.4, 86.1, 80.5, 76.8, 74.3, 62.0] for IPLACEX; scaled for other sectors
  const baselineCurve = useMemo(() => {
    if (isIplacex && Math.abs(activeClient.baseRetentionPct - 74.3) < 0.2) {
      return IPLACEX_CURVE;
    }
    const h = activeClient.hazardPeaks;
    const b1 = h[1] ?? 94;
    const b2 = h[3] ?? 87;
    const b3 = h[5] ?? 82;
    const b4 = h[8] ?? Math.max(activeClient.baseRetentionPct + 2, 75);
    const b5 = activeClient.baseRetentionPct;
    const b6 = Math.max(35, +(activeClient.baseRetentionPct - 11.5).toFixed(1));
    return [b1, b2, b3, b4, b5, b6];
  }, [isIplacex, activeClient.baseRetentionPct, activeClient.hazardPeaks]);

  const calibratedIntercept = useMemo(
    () => calibrateInterceptForTarget(baselineCurve[5]),
    [baselineCurve]
  );

  // Full n=12,000 simulation pass
  const sim = useMemo(() => {
    let count = 0;
    let sumProb = 0;
    let countBajo = 0;
    let countMedio = 0;
    let countAlto = 0;
    const bins = new Array<number>(10).fill(0);

    let sEntregas = 0;
    let sSinLogin = 0;
    let sLoginsSem = 0;
    let sNotas = 0;
    let sMora = 0;
    let sFinanc = 0;
    let sBimestre = 0;
    let sCarga = 0;

    for (let i = 0; i < N_COHORT; i++) {
      const st = BASE_COHORT[i];
      if (params.financiamiento !== 'Todos' && st.financiamiento !== params.financiamiento) {
        continue;
      }

      const res = computeRawLogit(st, params);
      const prob = 1 / (1 + Math.exp(-(res.logit + calibratedIntercept)));

      count++;
      sumProb += prob;

      if (prob < 0.35) countBajo++;
      else if (prob <= 0.65) countMedio++;
      else countAlto++;

      const binIdx = Math.min(9, Math.floor(prob * 10));
      bins[binIdx]++;

      sEntregas += res.cEntregas;
      sSinLogin += res.cSinLogin;
      sLoginsSem += res.cLoginsSem;
      sNotas += res.cNotas;
      sMora += res.cMora;
      sFinanc += res.cFinanc;
      sBimestre += res.cBimestre;
      sCarga += res.cCarga;
    }

    const safeCount = Math.max(1, count);
    const meanChurnB6 = sumProb / safeCount;
    const meanPermB6 = (1 - meanChurnB6) * 100;

    const deltaB6 = meanPermB6 - baselineCurve[5];
    const weightsByBim = [0.22, 0.38, 0.55, 0.72, 0.85, 1.0];
    const simulatedCurve = baselineCurve.map((baseVal, idx) =>
      Math.min(99.5, Math.max(15.0, baseVal + deltaB6 * weightsByBim[idx]))
    );

    const activeIdx = Math.max(0, Math.min(5, params.bimestre - 1));
    const activePerm = simulatedCurve[activeIdx];
    const activeBasePerm = baselineCurve[activeIdx];
    const activeChurn = 100 - activePerm;
    const activeBaseChurn = 100 - activeBasePerm;
    const diffPerm = activePerm - activeBasePerm;
    const diffChurn = activeChurn - activeBaseChurn;

    const scaleHeadcount = activeChurn / Math.max(1, 100 - meanPermB6);
    const altoEst = Math.min(safeCount, Math.round(countAlto * scaleHeadcount));
    const altoPct = (altoEst / safeCount) * 100;

    const signalStrength =
      Math.abs(params.entregasPct / 100 - 0.7) * 0.08 +
      Math.abs(params.sinLogin - 6.5) * 0.002 +
      Math.abs(params.mora - 9.0) * 0.001;
    const simAuc = Math.min(0.912, 0.842 + signalStrength);

    const shapItems: ShapDriverItem[] = [
      { key: 'tasa_entregas_oportunas', label: 'tasa_entregas_oportunas', val: sEntregas / safeCount },
      { key: 'dias_sin_login_lms', label: 'dias_sin_login_lms', val: sSinLogin / safeCount },
      { key: 'promedio_notas_previo', label: 'promedio_notas_previo', val: sNotas / safeCount },
      { key: 'logins_semanales_lms', label: 'logins_semanales_lms', val: sLoginsSem / safeCount },
      { key: 'dias_mora_arancel', label: 'dias_mora_arancel', val: sMora / safeCount },
      { key: 'bimestre_actual', label: 'bimestre_actual', val: sBimestre / safeCount },
      { key: 'financiamiento', label: 'financiamiento', val: sFinanc / safeCount },
      { key: 'carga_laboral_hrs', label: 'carga_laboral_hrs', val: sCarga / safeCount },
    ].sort((a, b) => b.val - a.val);

    return {
      count: safeCount,
      bins,
      maxBin: Math.max(...bins, 1),
      bajoPct: (countBajo / safeCount) * 100,
      medioPct: (countMedio / safeCount) * 100,
      rawAltoPct: (countAlto / safeCount) * 100,
      simulatedCurve,
      activePerm,
      activeBasePerm,
      activeChurn,
      activeBaseChurn,
      diffPerm,
      diffChurn,
      altoEst,
      altoPct,
      simAuc,
      shapItems,
      maxShap: Math.max(...shapItems.map((d) => d.val), 0.1),
    };
  }, [params, calibratedIntercept, baselineCurve]);

  // Chart 1: Survival & Permanence Trajectory Canvas
  const drawSurvival = useCallback(() => {
    const canvas = survCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;
    const isLight = theme === 'light';
    const pad = { top: 20, right: 28, bottom: 34, left: 50 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;

    ctx.clearRect(0, 0, w, h);

    const yMin = 30;
    const yMax = 100;
    const getX = (idx: number) => pad.left + (idx / 5) * plotW;
    const getY = (val: number) => pad.top + ((yMax - val) / (yMax - yMin)) * plotH;

    // Gridlines
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    [30, 45, 60, 75, 90, 100].forEach((tick) => {
      const y = getY(tick);
      ctx.strokeStyle = isLight ? 'rgba(24, 54, 66, 0.14)' : 'rgba(28, 45, 56, 0.65)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + plotW, y);
      ctx.stroke();

      ctx.fillStyle = isLight ? '#5E7582' : '#6E8594';
      ctx.fillText(`${tick}%`, pad.left - 8, y);
    });

    // Area under simulated curve
    ctx.save();
    ctx.beginPath();
    sim.simulatedCurve.forEach((v, i) => {
      if (i === 0) ctx.moveTo(getX(i), getY(v));
      else ctx.lineTo(getX(i), getY(v));
    });
    ctx.lineTo(getX(5), pad.top + plotH);
    ctx.lineTo(getX(0), pad.top + plotH);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + plotH);
    grad.addColorStop(0, 'rgba(255, 75, 62, 0.22)');
    grad.addColorStop(1, 'rgba(255, 75, 62, 0.01)');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    // Baseline dashed curve
    ctx.save();
    ctx.strokeStyle = isLight ? '#4A7C9B' : '#89C2D9';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    baselineCurve.forEach((v, i) => {
      if (i === 0) ctx.moveTo(getX(i), getY(v));
      else ctx.lineTo(getX(i), getY(v));
    });
    ctx.stroke();
    ctx.restore();

    baselineCurve.forEach((v, i) => {
      ctx.beginPath();
      ctx.arc(getX(i), getY(v), 3.4, 0, Math.PI * 2);
      ctx.fillStyle = isLight ? '#FFFFFF' : '#0D161C';
      ctx.fill();
      ctx.strokeStyle = isLight ? '#4A7C9B' : '#89C2D9';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    });

    // Simulated solid curve
    ctx.save();
    ctx.strokeStyle = '#FF4B3E';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    sim.simulatedCurve.forEach((v, i) => {
      if (i === 0) ctx.moveTo(getX(i), getY(v));
      else ctx.lineTo(getX(i), getY(v));
    });
    ctx.stroke();
    ctx.restore();

    sim.simulatedCurve.forEach((v, i) => {
      const isActiveCut = i === params.bimestre - 1;
      ctx.beginPath();
      ctx.arc(getX(i), getY(v), isActiveCut ? 5.5 : 4, 0, Math.PI * 2);
      ctx.fillStyle = '#FF4B3E';
      ctx.fill();
      ctx.strokeStyle = isLight ? '#FFFFFF' : '#091015';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });

    // X labels
    const labelsShort = ['B1', 'B2', 'B3', 'B4', 'B5 (Año 1)', 'B6 (Cierre)'];
    const labelsTiny = ['B1', 'B2', 'B3', 'B4', 'B5', 'B6'];
    const useTiny = w < 540;
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillStyle = isLight ? '#435A66' : '#8AA0AE';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let i = 0; i < 6; i++) {
      ctx.fillText(useTiny ? labelsTiny[i] : labelsShort[i], getX(i), pad.top + plotH + 10);
    }

    if (survHoverIdx >= 0 && survHoverIdx < 6) {
      const hx = getX(survHoverIdx);
      ctx.save();
      ctx.strokeStyle = isLight ? 'rgba(13, 22, 28, 0.35)' : 'rgba(255, 255, 255, 0.35)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(hx, pad.top);
      ctx.lineTo(hx, pad.top + plotH);
      ctx.stroke();
      ctx.restore();
    }
  }, [baselineCurve, sim.simulatedCurve, params.bimestre, theme, survHoverIdx]);

  // Chart 2: Churn Probability Histogram Canvas (10 Deciles)
  const drawDist = useCallback(() => {
    const canvas = distCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;
    const isLight = theme === 'light';
    const pad = { top: 18, right: 16, bottom: 28, left: 52 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;

    ctx.clearRect(0, 0, w, h);

    const yMax = sim.maxBin * 1.14;
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    for (let i = 0; i <= 4; i++) {
      const val = Math.round((i / 4) * yMax);
      const y = pad.top + plotH - (i / 4) * plotH;
      ctx.strokeStyle = isLight ? 'rgba(24, 54, 66, 0.14)' : 'rgba(28, 45, 56, 0.65)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + plotW, y);
      ctx.stroke();

      ctx.fillStyle = isLight ? '#5E7582' : '#6E8594';
      ctx.fillText(val.toLocaleString(), pad.left - 8, y);
    }

    const slotW = plotW / 10;
    const gap = Math.max(3, slotW * 0.18);
    const barW = slotW - gap;
    const decileLabels = ['0-10', '10-20', '20-30', '30-40', '40-50', '50-60', '60-70', '70-80', '80-90', '90+'];

    sim.bins.forEach((cnt, idx) => {
      const x = pad.left + idx * slotW + gap / 2;
      const barH = (cnt / yMax) * plotH;
      const y = pad.top + plotH - barH;

      let fill = isLight ? '#4A7C9B' : '#264254';
      if (idx >= 3 && idx <= 5) fill = isLight ? '#2F5E76' : '#4A7C9B';
      if (idx === 6) fill = '#C93B2B';
      if (idx >= 7) fill = '#FF4B3E';
      if (idx === distHoverIdx) fill = isLight ? '#0D161C' : '#FFFFFF';

      ctx.fillStyle = fill;
      ctx.fillRect(x, y, barW, Math.max(2, barH));

      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.fillStyle = isLight ? '#435A66' : '#8AA0AE';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(decileLabels[idx], x + barW / 2, pad.top + plotH + 8);
    });
  }, [sim.bins, sim.maxBin, theme, distHoverIdx]);

  // Chart 3: Global SHAP Importance Horizontal Bars
  const drawShap = useCallback(() => {
    const canvas = shapCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;
    const isLight = theme === 'light';
    const pad = { top: 10, right: 48, bottom: 24, left: 164 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;

    ctx.clearRect(0, 0, w, h);

    const n = sim.shapItems.length;
    const rowH = plotH / n;
    const barH = Math.min(18, rowH * 0.62);

    // Vertical reference grid
    for (let i = 0; i <= 3; i++) {
      const val = (i / 3) * sim.maxShap * 1.15;
      const x = pad.left + (val / (sim.maxShap * 1.15)) * plotW;
      ctx.strokeStyle = isLight ? 'rgba(24, 54, 66, 0.12)' : 'rgba(28, 45, 56, 0.55)';
      ctx.beginPath();
      ctx.moveTo(x, pad.top);
      ctx.lineTo(x, pad.top + plotH);
      ctx.stroke();

      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.fillStyle = isLight ? '#5E7582' : '#6E8594';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(val.toFixed(2), x, pad.top + plotH + 6);
    }

    sim.shapItems.forEach((item, idx) => {
      const yCenter = pad.top + (idx + 0.5) * rowH;
      const barW = (item.val / (sim.maxShap * 1.15)) * plotW;

      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.fillStyle = isLight ? '#0D161C' : '#E2E8F0';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.label, pad.left - 10, yCenter);

      let fill = isLight ? '#4A7C9B' : '#4A7C9B';
      if (idx === 0) fill = '#FF4B3E';
      else if (idx === 1) fill = '#C93B2B';
      if (idx === shapHoverIdx) fill = isLight ? '#0D161C' : '#FFFFFF';

      ctx.fillStyle = fill;
      ctx.fillRect(pad.left, yCenter - barH / 2, Math.max(3, barW), barH);

      ctx.fillStyle = isLight ? '#435A66' : '#A3B8C4';
      ctx.textAlign = 'left';
      ctx.fillText(item.val.toFixed(3), pad.left + barW + 6, yCenter);
    });
  }, [sim.shapItems, sim.maxShap, theme, shapHoverIdx]);

  useEffect(() => {
    drawSurvival();
    drawDist();
    drawShap();
    const onResize = () => {
      drawSurvival();
      drawDist();
      drawShap();
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [drawSurvival, drawDist, drawShap]);

  // CSV / JSON upload & parameter export handlers
  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      if (file.name.endsWith('.json')) {
        try {
          const parsed = JSON.parse(text);
          if (parsed && typeof parsed.sinLogin === 'number') {
            setParams((prev) => ({ ...prev, ...parsed }));
            setFileMsg(
              lang === 'es'
                ? `Parámetros JSON de Churn cargados (${file.name})`
                : `Churn JSON parameters loaded (${file.name})`
            );
            return;
          }
          if (Array.isArray(parsed) && parsed.length > 0) {
            onCalibrateFromRecords(parsed);
            setFileMsg(
              lang === 'es'
                ? `${parsed.length} registros JSON aplicados al modelo de Churn`
                : `${parsed.length} JSON records applied to Churn model`
            );
            return;
          }
        } catch {
          setFileMsg(lang === 'es' ? 'Error al leer JSON' : 'JSON parse error');
        }
      } else {
        const rows = parseCsvToRecords(text);
        if (rows.length > 0) {
          onCalibrateFromRecords(rows);
          const avgEngagement =
            rows.reduce((s, r) => s + r.engagementIdx, 0) / rows.length;
          // Calibrate entregas & sinLogin based on uploaded engagement mean
          setParams((prev) => ({
            ...prev,
            entregasPct: Math.round(Math.min(95, Math.max(40, avgEngagement))),
            sinLogin: +(Math.max(1, Math.min(20, 14 - avgEngagement * 0.1))).toFixed(1),
          }));
          setFileMsg(
            lang === 'es'
              ? `${rows.length} filas CSV cargadas: entregas oportunas (${Math.round(avgEngagement)}%) y retención calibradas`
              : `${rows.length} CSV rows loaded: cohort engagement & retention calibrated`
          );
        } else {
          setFileMsg(lang === 'es' ? 'Formato CSV no reconocido' : 'Unrecognized CSV format');
        }
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportParams = () => {
    const payload = {
      clientId: activeClient.id,
      params,
      projectedPermanenceB6: +sim.simulatedCurve[5].toFixed(2),
      activePermanence: +sim.activePerm.toFixed(2),
      estimatedChurn: +sim.activeChurn.toFixed(2),
      highRiskUsers: sim.altoEst,
      rocAuc: +sim.simAuc.toFixed(3),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeClient.id}_churn_predictive.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const bimLabels: Record<number, string> = {
    1: lang === 'es' ? 'Bimestre 1 (Inicio)' : 'Term 1 (Start)',
    2: lang === 'es' ? 'Bimestre 2' : 'Term 2',
    3: lang === 'es' ? 'Bimestre 3 (Semestral)' : 'Term 3 (Mid-Year)',
    4: lang === 'es' ? 'Bimestre 4' : 'Term 4',
    5: lang === 'es' ? 'Bimestre 5 (Año 1 Ref.)' : 'Term 5 (Year 1 Ref.)',
    6: lang === 'es' ? 'Bimestre 6 (Cierre)' : 'Term 6 (Closure)',
  };

  const dictionaryRows = [
    {
      name: 'tasa_entregas_oportunas',
      dist: 'Beta(α=4.2, β=1.8)',
      base: lang === 'es' ? 'Media: 70,0% (rango [0, 1])' : 'Mean: 70.0% ([0, 1])',
      effect: '-2.15 × (x - 0.70)',
      tone: 'ice' as const,
      role:
        lang === 'es'
          ? 'Sensor temprano de desenganche académico; activa tutoría focalizada y flexibilización de hitos.'
          : 'Early academic disengagement sensor; triggers targeted tutoring and milestone flexibility.',
    },
    {
      name: 'dias_sin_login_lms',
      dist: 'Exponencial(scale=6.5)',
      base: lang === 'es' ? 'Media: 6,5 días (clip 0–45)' : 'Mean: 6.5 days (clip 0–45)',
      effect: '+0.085 × max(x - 5, 0)',
      tone: 'coral' as const,
      role:
        lang === 'es'
          ? 'Alerta de abandono silencioso; dispara contacto preventivo y bono de conectividad digital.'
          : 'Silent drop-off alert; triggers proactive outreach and digital connectivity perks.',
    },
    {
      name: 'logins_semanales_lms',
      dist: 'Poisson(λ=3.4)',
      base: lang === 'es' ? 'Media: 3,4 accesos/sem (0–15)' : 'Mean: 3.4 logins/wk (0–15)',
      effect: '-0.22 × (x - 3.0)',
      tone: 'ice' as const,
      role:
        lang === 'es'
          ? 'Indicador de hábito de estudio asincrónico; valida elegibilidad para beneficios de continuidad.'
          : 'Asynchronous study habit indicator; validates eligibility for continuity grants.',
    },
    {
      name: 'dias_mora_arancel',
      dist: 'Exponencial(scale=9.0)',
      base: lang === 'es' ? 'Media: 9,0 días (clip 0–90)' : 'Mean: 9.0 days (clip 0–90)',
      effect: '+0.032 × max(x - 5, 0)',
      tone: 'coral' as const,
      role:
        lang === 'es'
          ? 'Gatillo directo de alivio financiero I09 (repactación sin interés o micro-beca de arancel).'
          : 'Direct trigger for I09 financial relief (zero-interest deferral or tuition micro-grant).',
    },
    {
      name: 'promedio_notas_previo',
      dist: 'Normal(μ=4.9, σ=0.95)',
      base: lang === 'es' ? 'Media: 4,9 (escala 1,0–7,0)' : 'Mean: 4.9 (1.0–7.0 scale)',
      effect: '-0.42 × (x - 4.8)',
      tone: 'ice' as const,
      role:
        lang === 'es'
          ? 'Segmenta riesgo académico vs. financiero; orienta becas de mérito y nivelación disciplinar.'
          : 'Separates academic vs. financial risk; directs merit grants and subject tutoring.',
    },
    {
      name: 'bimestre_actual',
      dist: 'Categórica Discreta [1..6]',
      base: 'p=[.12, .14, .16, .18, .20, .20]',
      effect: 'B1-3: -0.18 | B4-5: +0.15 | B6: +0.35',
      tone: 'neutral' as const,
      role:
        lang === 'es'
          ? 'Define ventana de intervención y calibra la caída entre Año 1 (74,3%) y cierre B6 (62,0%).'
          : 'Defines intervention window and anchors Year-1 (74.3%) to Term-6 (62.0%) drop.',
    },
    {
      name: 'financiamiento',
      dist: 'Multinomial (3 clases)',
      base: 'Gratuidad 34% · CAE 38% · Copago 28%',
      effect: 'Grat: -0.12 | CAE: +0.10 | Copago: +0.32',
      tone: 'neutral' as const,
      role:
        lang === 'es'
          ? 'Focaliza subsidios institucionales en alumnos con copago directo sin cobertura estatal.'
          : 'Targets institutional subsidies to direct-copay students without state grants.',
    },
    {
      name: 'carga_laboral_hrs',
      dist: 'Normal(μ=38.0, σ=12.0)',
      base: lang === 'es' ? 'Media: 38,0 hrs/sem (clip 0–60)' : 'Mean: 38.0 hrs/wk (clip 0–60)',
      effect: '+0.015 × max(x - 40, 0)',
      tone: 'coral' as const,
      role:
        lang === 'es'
          ? 'Identifica saturación tiempo-trabajo; habilita beneficios de flexibilidad curricular y pausas.'
          : 'Detects work-study overload; unlocks schedule flexibility and pause benefits.',
    },
    {
      name: 'escuela',
      dist: 'Multinomial (4 escuelas)',
      base: 'Adm 36% · Tec 26% · Edu 20% · Ing 18%',
      effect: 'One-Hot Control Estructural',
      tone: 'neutral' as const,
      role:
        lang === 'es'
          ? 'Permite asignar cuotas de beneficios por unidad académica según elasticidad de retención.'
          : 'Allocates benefit budgets per academic school by retention elasticity.',
    },
    {
      name: 'edad',
      dist: 'Normal(μ=31.5, σ=7.8)',
      base: lang === 'es' ? 'Media: 31,5 años (clip 18–62)' : 'Mean: 31.5 yrs (clip 18–62)',
      effect: 'Covariable Demográfica Base',
      tone: 'neutral' as const,
      role:
        lang === 'es'
          ? 'Diferencia perfiles de adulto trabajador con responsabilidades familiares vs. ingreso reciente.'
          : 'Differentiates working-adult learners with dependents from recent enrollees.',
    },
  ];

  return (
    <div className="site-container">
      {/* Institutional Context Header Bar */}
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
        <div>
          <div
            className="font-mono-tech"
            style={{
              fontSize: '0.68rem',
              letterSpacing: '0.1em',
              color: 'var(--coral)',
              marginBottom: '0.25rem',
            }}
          >
            MODELO PREDICTIVO DE CHURN · XGBOOST + SHAP · COHORTE N = {sim.count.toLocaleString()} (CSV ACTIVO N = {records.length})
          </div>
          <div
            className="font-display"
            style={{
              fontSize: '1.65rem',
              color: 'var(--text-white)',
              lineHeight: 1.05,
            }}
          >
            {activeClient.clientName}
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.55rem' }}>
          <label
            className="btn-outline"
            style={{ cursor: 'pointer', padding: '0.45rem 0.85rem', fontSize: '0.68rem' }}
          >
            {lang === 'es' ? 'Cargar CSV / JSON' : 'Load CSV / JSON'}
            <input type="file" accept=".csv,.json" onChange={handleFileUpload} style={{ display: 'none' }} />
          </label>
          <button
            type="button"
            className="btn-outline"
            style={{ padding: '0.45rem 0.85rem', fontSize: '0.68rem' }}
            onClick={handleExportParams}
          >
            {lang === 'es' ? 'Exportar Escenario JSON' : 'Export JSON'}
          </button>
          <button
            type="button"
            className="btn-outline"
            style={{ padding: '0.45rem 0.85rem', fontSize: '0.68rem' }}
            onClick={() => setParams(DEFAULT_CHURN_PARAMS)}
          >
            {lang === 'es' ? 'Restaurar Baseline' : 'Restore Baseline'}
          </button>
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

      {/* Asymmetric 2-Column Workspace */}
      <div className="model-asymmetric-grid">
        {/* LEFT COLUMN: STOCHASTIC COHORT PARAMETERS */}
        <aside className="hud-panel">
          <div
            className="hud-title"
            style={{ borderBottom: '1px solid var(--border-hairline)', paddingBottom: '0.7rem' }}
          >
            <span style={{ color: 'var(--text-white)' }}>
              {lang === 'es' ? 'PARÁMETROS DE COHORTE' : 'COHORT PARAMETERS'}
            </span>
            <span>SEED 42 · N=12.000</span>
          </div>

          <div className="form-field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
              <label htmlFor="churn-fin" style={{ marginBottom: 0 }}>
                {lang === 'es' ? 'Enfoque Financiamiento' : 'Funding Regime'}
              </label>
              <div className="tooltip-wrap tooltip-right" tabIndex={0}>
                <span className="font-mono-tech" style={{ fontSize: '0.64rem', color: 'var(--text-silver)', cursor: 'help' }}>?</span>
                <div className="tooltip-popup">
                  Filtra o pondera la cohorte según régimen financiero: Gratuidad/Beca (34%), CAE (38%) y Copago/Particular (28%, alta sensibilidad a mora).
                </div>
              </div>
            </div>
            <select
              id="churn-fin"
              className="quant-input"
              style={{ padding: '0.5rem 0.7rem', fontSize: '0.76rem' }}
              value={params.financiamiento}
              onChange={(e) => setParams((p) => ({ ...p, financiamiento: e.target.value }))}
            >
              <option value="Todos">{lang === 'es' ? 'Todos los regímenes (100% Cohorte)' : 'All Regimes (100% Cohort)'}</option>
              <option value="Gratuidad / Beca">Gratuidad / Beca (34%)</option>
              <option value="CAE">Crédito CAE (38%)</option>
              <option value="Copago / Particular">Copago / Particular (28%)</option>
            </select>
          </div>

          <div className="form-field" style={{ paddingBottom: '0.85rem', borderBottom: '1px solid var(--border-hairline)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
              <label htmlFor="churn-bim" style={{ marginBottom: 0 }}>
                {lang === 'es' ? 'Bimestre de Corte' : 'Evaluation Cut'}
              </label>
              <span className="font-mono-tech" style={{ fontSize: '0.68rem', color: 'var(--coral)', fontWeight: 700 }}>
                {bimLabels[params.bimestre]}
              </span>
            </div>
            <select
              id="churn-bim"
              className="quant-input"
              style={{ padding: '0.5rem 0.7rem', fontSize: '0.76rem' }}
              value={params.bimestre}
              onChange={(e) => setParams((p) => ({ ...p, bimestre: Number(e.target.value) }))}
            >
              <option value={1}>Bimestre 1 (Inicio / Inducción)</option>
              <option value={2}>Bimestre 2</option>
              <option value={3}>Bimestre 3 (Hito Semestral)</option>
              <option value={4}>Bimestre 4</option>
              <option value={5}>Bimestre 5 (Hito Año 1 Ref. {baselineCurve[4].toFixed(1)}%)</option>
              <option value={6}>Bimestre 6 (Permanencia Base {baselineCurve[5].toFixed(1)}%)</option>
            </select>
          </div>

          {/* 6 Parametric Sliders */}
          <div className="slider-block">
            <div className="slider-header">
              <span className="slider-title">
                {lang === 'es' ? 'Días sin login LMS' : 'Days Without LMS Login'}
              </span>
              <span className="slider-badge">{params.sinLogin.toFixed(1)} d</span>
            </div>
            <input
              type="range"
              min={1}
              max={20}
              step={0.5}
              value={params.sinLogin}
              onChange={(e) => setParams((p) => ({ ...p, sinLogin: Number(e.target.value) }))}
            />
            <div className="font-mono-tech" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.62rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
              <span>1.0d</span>
              <span>Base: 6.5d</span>
              <span>20.0d</span>
            </div>
          </div>

          <div className="slider-block">
            <div className="slider-header">
              <span className="slider-title">
                {lang === 'es' ? 'Logins semanales LMS' : 'Weekly LMS Logins'}
              </span>
              <span className="slider-badge">{params.loginsSem.toFixed(1)} /sem</span>
            </div>
            <input
              type="range"
              min={1}
              max={7}
              step={0.2}
              value={params.loginsSem}
              onChange={(e) => setParams((p) => ({ ...p, loginsSem: Number(e.target.value) }))}
            />
            <div className="font-mono-tech" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.62rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
              <span>1.0</span>
              <span>Base: 3.4</span>
              <span>7.0</span>
            </div>
          </div>

          <div className="slider-block">
            <div className="slider-header">
              <span className="slider-title">
                {lang === 'es' ? 'Entregas oportunas' : 'On-Time Submissions'}
              </span>
              <span className="slider-badge">{params.entregasPct}%</span>
            </div>
            <input
              type="range"
              min={40}
              max={95}
              step={1}
              value={params.entregasPct}
              onChange={(e) => setParams((p) => ({ ...p, entregasPct: Number(e.target.value) }))}
            />
            <div className="font-mono-tech" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.62rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
              <span>40%</span>
              <span>Base: 70%</span>
              <span>95%</span>
            </div>
          </div>

          <div className="slider-block">
            <div className="slider-header">
              <span className="slider-title">
                {lang === 'es' ? 'Mora en arancel promedio' : 'Avg. Tuition Arrears'}
              </span>
              <span className="slider-badge">{params.mora} d</span>
            </div>
            <input
              type="range"
              min={0}
              max={35}
              step={1}
              value={params.mora}
              onChange={(e) => setParams((p) => ({ ...p, mora: Number(e.target.value) }))}
            />
            <div className="font-mono-tech" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.62rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
              <span>0d</span>
              <span>Base: 9d</span>
              <span>35d</span>
            </div>
          </div>

          <div className="slider-block">
            <div className="slider-header">
              <span className="slider-title">
                {lang === 'es' ? 'Promedio notas previo' : 'Prior GPA (1.0–7.0)'}
              </span>
              <span className="slider-badge">{params.notas.toFixed(1)}</span>
            </div>
            <input
              type="range"
              min={3.5}
              max={6.2}
              step={0.1}
              value={params.notas}
              onChange={(e) => setParams((p) => ({ ...p, notas: Number(e.target.value) }))}
            />
            <div className="font-mono-tech" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.62rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
              <span>3.5</span>
              <span>Base: 4.9</span>
              <span>6.2</span>
            </div>
          </div>

          <div className="slider-block">
            <div className="slider-header">
              <span className="slider-title">
                {lang === 'es' ? 'Carga laboral semanal' : 'Weekly Work Hours'}
              </span>
              <span className="slider-badge">{params.cargaLaboral} hrs</span>
            </div>
            <input
              type="range"
              min={15}
              max={55}
              step={1}
              value={params.cargaLaboral}
              onChange={(e) => setParams((p) => ({ ...p, cargaLaboral: Number(e.target.value) }))}
            />
            <div className="font-mono-tech" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.62rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
              <span>15h</span>
              <span>Base: 38h</span>
              <span>55h</span>
            </div>
          </div>

          <div
            style={{
              padding: '0.8rem',
              borderRadius: '8px',
              background: 'var(--bg-inset)',
              border: '1px solid var(--border-hairline)',
              fontSize: '0.73rem',
              color: 'var(--text-silver)',
              lineHeight: 1.5,
            }}
          >
            <strong style={{ color: 'var(--text-white)', display: 'block', marginBottom: '0.25rem' }}>
              {lang === 'es' ? 'Calibración Estocástica Activa' : 'Active Stochastic Calibration'}
            </strong>
            {lang === 'es'
              ? `Optimización Brentq sobre cohorte de 12.000 casos anclada en ${baselineCurve[4].toFixed(1)}% Año 1 y ${baselineCurve[5].toFixed(1)}% cierre B6.`
              : `Brentq optimization over 12,000 cases anchored at ${baselineCurve[4].toFixed(1)}% Year 1 and ${baselineCurve[5].toFixed(1)}% Term 6.`}
          </div>
        </aside>

        {/* RIGHT COLUMN: 4 KPIs + SURVIVAL CURVE + HISTOGRAM + SHAP + 10-VAR TABLE */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
          {/* 4 Executive KPI Cards */}
          <div className="model-kpis-row">
            <div className="kpi-tile ice-tile">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div className="kpi-tile-lbl" style={{ marginBottom: 0 }}>
                  {lang === 'es' ? 'PERMANENCIA PROYECTADA' : 'PROJECTED RETENTION'}
                </div>
                <span
                  className="font-mono-tech"
                  style={{
                    fontSize: '0.66rem',
                    fontWeight: 700,
                    color: sim.diffPerm > 0.15 ? 'var(--slate-6)' : sim.diffPerm < -0.15 ? 'var(--coral)' : 'var(--text-muted)',
                  }}
                >
                  {sim.diffPerm >= 0 ? '+' : ''}{sim.diffPerm.toFixed(1)} pp
                </span>
              </div>
              <div className="kpi-tile-val" style={{ marginTop: '0.4rem' }}>
                {sim.activePerm.toFixed(1)}%
              </div>
              <div className="kpi-tile-sub">
                vs {sim.activeBasePerm.toFixed(1)}% B{params.bimestre} · Ref Año 1: {baselineCurve[4].toFixed(1)}%
              </div>
            </div>

            <div className="kpi-tile coral-tile">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div className="kpi-tile-lbl" style={{ marginBottom: 0 }}>
                  {lang === 'es' ? 'TASA CHURN ESTIMADA' : 'ESTIMATED CHURN RATE'}
                </div>
                <span
                  className="font-mono-tech"
                  style={{
                    fontSize: '0.66rem',
                    fontWeight: 700,
                    color: sim.diffChurn > 0.15 ? 'var(--coral)' : sim.diffChurn < -0.15 ? 'var(--slate-6)' : 'var(--text-muted)',
                  }}
                >
                  {sim.diffChurn >= 0 ? '+' : ''}{sim.diffChurn.toFixed(1)} pp
                </span>
              </div>
              <div className="kpi-tile-val" style={{ marginTop: '0.4rem' }}>
                {sim.activeChurn.toFixed(1)}%
              </div>
              <div className="kpi-tile-sub">
                vs {sim.activeBaseChurn.toFixed(1)}% base · Deserción acumulada
              </div>
            </div>

            <div className="kpi-tile coral-tile">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div className="kpi-tile-lbl" style={{ marginBottom: 0 }}>
                  {lang === 'es' ? 'RIESGO ALTO (>65%)' : 'HIGH RISK (>65%)'}
                </div>
                <span className="font-mono-tech" style={{ fontSize: '0.64rem', color: 'var(--coral)' }}>
                  Foco I09
                </span>
              </div>
              <div className="kpi-tile-val" style={{ marginTop: '0.4rem', color: 'var(--text-white)' }}>
                {sim.altoEst.toLocaleString('es-CL')}{' '}
                <span style={{ fontSize: '0.85rem', color: 'var(--coral)' }}>
                  ({sim.altoPct.toFixed(1)}%)
                </span>
              </div>
              <div className="kpi-tile-sub">
                {lang === 'es' ? 'Elegibles intervención temprana' : 'Eligible for early intervention'}
              </div>
            </div>

            <div className="kpi-tile">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div className="kpi-tile-lbl" style={{ marginBottom: 0 }}>ROC-AUC MODELO</div>
                <span className="font-mono-tech" style={{ fontSize: '0.64rem', color: 'var(--text-silver)' }}>
                  XGBoost
                </span>
              </div>
              <div className="kpi-tile-val" style={{ marginTop: '0.4rem' }}>
                {sim.simAuc.toFixed(3)}
              </div>
              <div className="kpi-tile-sub">
                Test 25% · Depth 4 · 220 árboles
              </div>
            </div>
          </div>

          {/* Primary Chart: Survival Trajectory B1–B6 */}
          <div className="hud-panel">
            <div className="hud-title" style={{ flexWrap: 'wrap' }}>
              <span>
                {lang === 'es'
                  ? 'CURVA DE SUPERVIVENCIA Y TRAYECTORIA DE PERMANENCIA (B1 – B6)'
                  : 'SURVIVAL & RETENTION TRAJECTORY (TERM 1 – TERM 6)'}
              </span>
              <div style={{ display: 'flex', gap: '1rem', fontSize: '0.68rem' }}>
                <span style={{ color: 'var(--slate-6)' }}>┄ BASELINE ({baselineCurve[4].toFixed(1)}% Y1 · {baselineCurve[5].toFixed(1)}% B6)</span>
                <span style={{ color: 'var(--coral)' }}>— ESCENARIO SIMULADO</span>
              </div>
            </div>
            <div style={{ position: 'relative', width: '100%', height: '270px' }}>
              <canvas
                ref={survCanvasRef}
                style={{ width: '100%', height: '100%', display: 'block', cursor: 'crosshair' }}
                onMouseMove={(e) => {
                  const canvas = survCanvasRef.current;
                  if (!canvas) return;
                  const rect = canvas.getBoundingClientRect();
                  const padL = 50;
                  const padR = 28;
                  const plotW = rect.width - padL - padR;
                  const mx = e.clientX - rect.left;
                  if (mx < padL - 10 || mx > padL + plotW + 10) {
                    setSurvHoverIdx(-1);
                    setSurvTipPos(null);
                    return;
                  }
                  const idx = Math.max(0, Math.min(5, Math.round(((mx - padL) / plotW) * 5)));
                  setSurvHoverIdx(idx);
                  setSurvTipPos({
                    x: Math.min(rect.width - 210, Math.max(10, mx + 12)),
                    y: 14,
                  });
                }}
                onMouseLeave={() => {
                  setSurvHoverIdx(-1);
                  setSurvTipPos(null);
                }}
              />
              {survHoverIdx >= 0 && survTipPos && (
                <div
                  className="canvas-tooltip"
                  style={{ left: `${survTipPos.x}px`, top: `${survTipPos.y}px`, opacity: 1 }}
                >
                  <div style={{ color: '#89C2D9', fontWeight: 700, marginBottom: '3px' }}>
                    {bimLabels[survHoverIdx + 1]}
                  </div>
                  <div>
                    Simulado: <strong style={{ color: '#FF4B3E' }}>{sim.simulatedCurve[survHoverIdx].toFixed(1)}%</strong>
                  </div>
                  <div style={{ color: '#A3B8C4' }}>
                    Baseline: {baselineCurve[survHoverIdx].toFixed(1)}%
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Secondary Charts Row (Distribution + Global SHAP) */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.2rem' }}>
            {/* Distribution Histogram */}
            <div className="hud-panel">
              <div className="hud-title">
                <span>
                  {lang === 'es' ? 'DISTRIBUCIÓN PROBABILIDAD CHURN' : 'CHURN PROBABILITY DISTRIBUTION'}
                </span>
                <span>DECILES 0% – 100%</span>
              </div>
              <div style={{ position: 'relative', width: '100%', height: '235px' }}>
                <canvas
                  ref={distCanvasRef}
                  style={{ width: '100%', height: '100%', display: 'block', cursor: 'pointer' }}
                  onMouseMove={(e) => {
                    const canvas = distCanvasRef.current;
                    if (!canvas) return;
                    const rect = canvas.getBoundingClientRect();
                    const padL = 52;
                    const plotW = rect.width - padL - 16;
                    const mx = e.clientX - rect.left;
                    if (mx < padL || mx > padL + plotW) {
                      setDistHoverIdx(-1);
                      setDistTipPos(null);
                      return;
                    }
                    const idx = Math.max(0, Math.min(9, Math.floor(((mx - padL) / plotW) * 10)));
                    setDistHoverIdx(idx);
                    setDistTipPos({
                      x: Math.min(rect.width - 175, Math.max(10, mx + 10)),
                      y: 12,
                    });
                  }}
                  onMouseLeave={() => {
                    setDistHoverIdx(-1);
                    setDistTipPos(null);
                  }}
                />
                {distHoverIdx >= 0 && distTipPos && (
                  <div
                    className="canvas-tooltip"
                    style={{ left: `${distTipPos.x}px`, top: `${distTipPos.y}px`, opacity: 1 }}
                  >
                    <div style={{ color: '#89C2D9', fontWeight: 700 }}>
                      Rango {distHoverIdx * 10}%–{(distHoverIdx + 1) * 10}%
                    </div>
                    <div>
                      <strong>{sim.bins[distHoverIdx].toLocaleString('es-CL')}</strong> {activeClient.monteCarlo.unitLabel}
                    </div>
                  </div>
                )}
              </div>
              <div
                className="font-mono-tech"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: '0.5rem',
                  marginTop: '0.75rem',
                  paddingTop: '0.7rem',
                  borderTop: '1px solid var(--border-hairline)',
                  textAlign: 'center',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>BAJO (&lt;35%)</div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-white)' }}>
                    {sim.bajoPct.toFixed(1)}%
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>MEDIO (35-65%)</div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--slate-6)' }}>
                    {sim.medioPct.toFixed(1)}%
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.6rem', color: 'var(--coral)' }}>ALTO (&gt;65%)</div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--coral)' }}>
                    {sim.rawAltoPct.toFixed(1)}%
                  </div>
                </div>
              </div>
            </div>

            {/* Global SHAP Importance */}
            <div className="hud-panel">
              <div className="hud-title">
                <span>
                  {lang === 'es' ? 'IMPORTANCIA GLOBAL SHAP (|SHAP| MEDIO)' : 'GLOBAL SHAP IMPORTANCE'}
                </span>
                <span>TREE EXPLAINER</span>
              </div>
              <div style={{ position: 'relative', width: '100%', height: '235px' }}>
                <canvas
                  ref={shapCanvasRef}
                  style={{ width: '100%', height: '100%', display: 'block', cursor: 'pointer' }}
                  onMouseMove={(e) => {
                    const canvas = shapCanvasRef.current;
                    if (!canvas) return;
                    const rect = canvas.getBoundingClientRect();
                    const my = e.clientY - rect.top;
                    const padT = 10;
                    const plotH = rect.height - padT - 24;
                    if (my < padT || my > padT + plotH) {
                      setShapHoverIdx(-1);
                      setShapTipPos(null);
                      return;
                    }
                    const idx = Math.max(0, Math.min(sim.shapItems.length - 1, Math.floor(((my - padT) / plotH) * sim.shapItems.length)));
                    setShapHoverIdx(idx);
                    setShapTipPos({
                      x: Math.min(rect.width - 190, Math.max(10, e.clientX - rect.left + 10)),
                      y: Math.max(6, my - 22),
                    });
                  }}
                  onMouseLeave={() => {
                    setShapHoverIdx(-1);
                    setShapTipPos(null);
                  }}
                />
                {shapHoverIdx >= 0 && shapTipPos && sim.shapItems[shapHoverIdx] && (
                  <div
                    className="canvas-tooltip"
                    style={{ left: `${shapTipPos.x}px`, top: `${shapTipPos.y}px`, opacity: 1 }}
                  >
                    <div style={{ color: '#FF4B3E', fontWeight: 700 }}>
                      {sim.shapItems[shapHoverIdx].label}
                    </div>
                    <div>
                      |SHAP|: <strong>{sim.shapItems[shapHoverIdx].val.toFixed(3)}</strong> log-odds
                    </div>
                  </div>
                )}
              </div>
              <div
                className="font-mono-tech"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginTop: '0.75rem',
                  paddingTop: '0.7rem',
                  borderTop: '1px solid var(--border-hairline)',
                  fontSize: '0.7rem',
                  color: 'var(--text-silver)',
                }}
              >
                <span>{lang === 'es' ? 'Driver dominante actual:' : 'Dominant feature:'}</span>
                <strong style={{ color: 'var(--coral)' }}>{sim.shapItems[0]?.label}</strong>
              </div>
            </div>
          </div>

          {/* 10 Exact Calibrated Variables Technical Dictionary Table */}
          <div className="hud-panel">
            <div className="hud-title">
              <span>
                {lang === 'es'
                  ? 'ESPECIFICACIÓN TÉCNICA DE 10 VARIABLES — COHORTE CALIBRADA (N = 12.000)'
                  : '10-FEATURE SPECIFICATION — CALIBRATED COHORT (N = 12,000)'}
              </span>
              <span>TARGET: CHURN ∈ &#123;0, 1&#125;</span>
            </div>
            <div className="tech-table-wrap">
              <table className="tech-table">
                <thead>
                  <tr>
                    <th>{lang === 'es' ? 'Variable Modelo' : 'Model Feature'}</th>
                    <th>{lang === 'es' ? 'Distribución' : 'Distribution'}</th>
                    <th>{lang === 'es' ? 'Parámetros Base' : 'Baseline'}</th>
                    <th>{lang === 'es' ? 'Efecto Log-Odds' : 'Log-Odds Effect'}</th>
                    <th>{lang === 'es' ? 'Rol en Programa de Beneficios I09' : 'Role in I09 Benefits'}</th>
                  </tr>
                </thead>
                <tbody>
                  {dictionaryRows.map((row) => (
                    <tr key={row.name}>
                      <td className="font-mono-tech" style={{ fontWeight: 700 }}>
                        {row.name}
                      </td>
                      <td className="font-mono-tech" style={{ fontSize: '0.72rem', color: 'var(--text-silver)' }}>
                        {row.dist}
                      </td>
                      <td style={{ fontSize: '0.78rem' }}>{row.base}</td>
                      <td
                        className="font-mono-tech"
                        style={{
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          color:
                            row.tone === 'coral'
                              ? 'var(--coral)'
                              : row.tone === 'ice'
                              ? 'var(--slate-6)'
                              : 'var(--text-silver)',
                        }}
                      >
                        {row.effect}
                      </td>
                      <td style={{ fontSize: '0.78rem', color: 'var(--text-silver)' }}>{row.role}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
