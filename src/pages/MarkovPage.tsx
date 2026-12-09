import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import {
  type ClientDatasetProfile,
  type Language,
  parseCsvToRecords,
  type SyntheticRecord,
  type ThemeMode,
} from '../data/advisoryData';

interface MarkovPageProps {
  lang: Language;
  theme: ThemeMode;
  activeClient: ClientDatasetProfile;
  records: SyntheticRecord[];
  onCalibrateFromRecords: (rows: SyntheticRecord[]) => void;
}

interface MarkovSegmentConfig {
  key: string;
  name: string;
  baseQ: number[][];
  baseR: number[][];
  adoptionDefault: number;
  churnRedDefault: number;
  gradBoostDefault: number;
  costDefault: number;
}

type BenefitPresetKey = 'baseline' | 'retencion' | 'pertenencia' | 'integral';

const IPLACEX_MARKOV_SEGMENTS: Record<string, MarkovSegmentConfig> = {
  general: {
    key: 'general',
    name: 'Cohorte General IPLACEX (Calibrado Base)',
    baseQ: [
      [0.845, 0.085, 0.015],
      [0.24, 0.54, 0.075],
      [0.14, 0.16, 0.48],
    ],
    baseR: [
      [0.043, 0.012],
      [0.135, 0.01],
      [0.215, 0.005],
    ],
    adoptionDefault: 38,
    churnRedDefault: 22,
    gradBoostDefault: 14,
    costDefault: 14500,
  },
  trabajador: {
    key: 'trabajador',
    name: 'Trabajador Jornada Variable / Vespertino',
    baseQ: [
      [0.82, 0.105, 0.02],
      [0.22, 0.52, 0.09],
      [0.12, 0.15, 0.47],
    ],
    baseR: [
      [0.045, 0.01],
      [0.16, 0.01],
      [0.255, 0.005],
    ],
    adoptionDefault: 42,
    churnRedDefault: 25,
    gradBoostDefault: 16,
    costDefault: 15000,
  },
  financiero: {
    key: 'financiero',
    name: 'Alta Presión Financiera / Sin Beca Estatal',
    baseQ: [
      [0.8, 0.115, 0.025],
      [0.2, 0.5, 0.105],
      [0.11, 0.14, 0.45],
    ],
    baseR: [
      [0.05, 0.01],
      [0.185, 0.01],
      [0.295, 0.005],
    ],
    adoptionDefault: 48,
    churnRedDefault: 28,
    gradBoostDefault: 12,
    costDefault: 21000,
  },
  temprano: {
    key: 'temprano',
    name: 'Ingreso Temprano / Brecha 1.er Año',
    baseQ: [
      [0.81, 0.11, 0.02],
      [0.23, 0.51, 0.085],
      [0.13, 0.145, 0.455],
    ],
    baseR: [
      [0.048, 0.012],
      [0.165, 0.01],
      [0.265, 0.005],
    ],
    adoptionDefault: 40,
    churnRedDefault: 24,
    gradBoostDefault: 15,
    costDefault: 16500,
  },
  continuidad: {
    key: 'continuidad',
    name: 'Avance Intermedio / Foco Empleabilidad',
    baseQ: [
      [0.87, 0.065, 0.01],
      [0.26, 0.54, 0.06],
      [0.16, 0.15, 0.46],
    ],
    baseR: [
      [0.03, 0.025],
      [0.12, 0.02],
      [0.22, 0.01],
    ],
    adoptionDefault: 34,
    churnRedDefault: 18,
    gradBoostDefault: 22,
    costDefault: 12000,
  },
};

function invert3x3(M: number[][]): number[][] {
  const n = 3;
  const A = M.map((row, i) => [
    ...row,
    i === 0 ? 1 : 0,
    i === 1 ? 1 : 0,
    i === 2 ? 1 : 0,
  ]);

  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(A[r][col]) > Math.abs(A[pivot][col])) pivot = r;
    }
    [A[col], A[pivot]] = [A[pivot], A[col]];
    const div = A[col][col] || 1e-9;
    for (let c = 0; c < 2 * n; c++) A[col][c] /= div;
    for (let r = 0; r < n; r++) {
      if (r !== col) {
        const factor = A[r][col];
        for (let c = 0; c < 2 * n; c++) A[r][c] -= factor * A[col][c];
      }
    }
  }
  return A.map((row) => row.slice(n));
}

function multiplyMatrices(A: number[][], B: number[][]): number[][] {
  const rA = A.length;
  const cA = A[0].length;
  const cB = B[0].length;
  const out = Array.from({ length: rA }, () => Array(cB).fill(0));
  for (let i = 0; i < rA; i++) {
    for (let k = 0; k < cA; k++) {
      for (let j = 0; j < cB; j++) {
        out[i][j] += A[i][k] * B[k][j];
      }
    }
  }
  return out;
}

function buildFullMatrix(Q: number[][], R: number[][]): number[][] {
  return [
    [Q[0][0], Q[0][1], Q[0][2], R[0][0], R[0][1]],
    [Q[1][0], Q[1][1], Q[1][2], R[1][0], R[1][1]],
    [Q[2][0], Q[2][1], Q[2][2], R[2][0], R[2][1]],
    [0, 0, 0, 1, 0],
    [0, 0, 0, 0, 1],
  ];
}

function applyBenefits(
  seg: MarkovSegmentConfig,
  adoptionPct: number,
  churnRedPct: number,
  gradBoostPct: number
) {
  const eff = adoptionPct / 100;
  const cRed = (churnRedPct / 100) * eff;
  const gBoost = (gradBoostPct / 100) * eff;

  const Q = seg.baseQ.map((r) => [...r]);
  const R = seg.baseR.map((r) => [...r]);

  for (let i = 0; i < 3; i++) {
    const deltaDesertor = R[i][0] * Math.min(0.75, cRed);
    R[i][0] -= deltaDesertor;

    const deltaEgreso = 0.045 * gBoost * (i === 0 ? 0.6 : i === 1 ? 1.0 : 0.8);
    R[i][1] += deltaEgreso;

    Q[i][0] += deltaDesertor * 0.65;
    Q[i][1] += deltaDesertor * 0.35 - deltaEgreso * 0.4;

    const rowSum = Q[i][0] + Q[i][1] + Q[i][2] + R[i][0] + R[i][1];
    Q[i] = Q[i].map((v) => Math.max(0, v / rowSum));
    R[i] = R[i].map((v) => Math.max(0, v / rowSum));
    const finalSum = Q[i][0] + Q[i][1] + Q[i][2] + R[i][0] + R[i][1];
    Q[i][0] += 1 - finalSum;
  }

  return { Q, R, P: buildFullMatrix(Q, R) };
}

function simulateTrajectory(P: number[][], steps: number) {
  let state = [1, 0, 0, 0, 0];
  const history: { step: number; dist: number[] }[] = [{ step: 0, dist: [...state] }];

  for (let t = 1; t <= steps; t++) {
    const next = [0, 0, 0, 0, 0];
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 5; j++) {
        next[j] += state[i] * P[i][j];
      }
    }
    state = next;
    history.push({ step: t, dist: [...state] });
  }
  return history;
}

function computeMarkovAnalytics(Q: number[][], R: number[][]) {
  const IminusQ = [
    [1 - Q[0][0], -Q[0][1], -Q[0][2]],
    [-Q[1][0], 1 - Q[1][1], -Q[1][2]],
    [-Q[2][0], -Q[2][1], 1 - Q[2][2]],
  ];
  const N = invert3x3(IminusQ);
  const B = multiplyMatrices(N, R);
  const expectedStepsFromS0 = N[0][0] + N[0][1] + N[0][2];
  return { N, B, expectedStepsFromS0 };
}

export function MarkovPage({
  lang,
  theme,
  activeClient,
  records,
  onCalibrateFromRecords,
}: MarkovPageProps) {
  const isIplacex = activeClient.id === 'iplacex-edu';
  const isClp = activeClient.currency === 'CLP';

  const segmentsMap = useMemo<Record<string, MarkovSegmentConfig>>(() => {
    if (isIplacex) return IPLACEX_MARKOV_SEGMENTS;

    const map: Record<string, MarkovSegmentConfig> = {};
    const avgChurn = 100 - activeClient.baseRetentionPct;
    const baseUnitCost = isClp ? 14500 : Math.max(4, Math.round(activeClient.annualArpuUsd * 0.04));

    map['general'] = {
      key: 'general',
      name:
        lang === 'es'
          ? `Cohorte General (${activeClient.clientName.split('·')[0].split('—')[0].trim()})`
          : `General Cohort (${activeClient.clientName.split('·')[0].split('—')[0].trim()})`,
      baseQ: [
        [+(0.88 - avgChurn * 0.002).toFixed(3), 0.07, 0.015],
        [0.24, 0.54, 0.07],
        [0.14, 0.16, 0.48],
      ],
      baseR: [
        [+(0.02 + avgChurn * 0.0011).toFixed(3), 0.014],
        [+(0.11 + avgChurn * 0.0018).toFixed(3), 0.01],
        [+(0.19 + avgChurn * 0.002).toFixed(3), 0.005],
      ],
      adoptionDefault: 38,
      churnRedDefault: 22,
      gradBoostDefault: 14,
      costDefault: baseUnitCost,
    };

    // Normalize general baseQ/R rows
    for (let i = 0; i < 3; i++) {
      const s =
        map['general'].baseQ[i][0] +
        map['general'].baseQ[i][1] +
        map['general'].baseQ[i][2] +
        map['general'].baseR[i][0] +
        map['general'].baseR[i][1];
      map['general'].baseQ[i] = map['general'].baseQ[i].map((v) => v / s);
      map['general'].baseR[i] = map['general'].baseR[i].map((v) => v / s);
    }

    activeClient.segments.forEach((seg) => {
      const c = seg.baseChurnPct;
      const bq = [
        [Math.max(0.7, +(0.89 - c * 0.0028).toFixed(3)), 0.075, 0.018],
        [0.22, 0.52, 0.08],
        [0.12, 0.15, 0.46],
      ];
      const br = [
        [Math.max(0.015, +(0.015 + c * 0.0012).toFixed(3)), 0.014],
        [Math.max(0.08, +(0.09 + c * 0.0025).toFixed(3)), 0.01],
        [Math.max(0.14, +(0.17 + c * 0.0028).toFixed(3)), 0.005],
      ];
      for (let i = 0; i < 3; i++) {
        const s = bq[i][0] + bq[i][1] + bq[i][2] + br[i][0] + br[i][1];
        bq[i] = bq[i].map((v) => v / s);
        br[i] = br[i].map((v) => v / s);
      }
      map[seg.id] = {
        key: seg.id,
        name: seg.name[lang],
        baseQ: bq,
        baseR: br,
        adoptionDefault: 40,
        churnRedDefault: 24,
        gradBoostDefault: 15,
        costDefault: baseUnitCost,
      };
    });
    return map;
  }, [activeClient, isIplacex, isClp, lang]);

  const [segmentKey, setSegmentKey] = useState<string>('general');
  const [activePreset, setActivePreset] = useState<BenefitPresetKey>('baseline');
  const [cohortSize, setCohortSize] = useState<number>(10000);
  const [adoptionRate, setAdoptionRate] = useState<number>(38);
  const [churnReduction, setChurnReduction] = useState<number>(22);
  const [gradBoost, setGradBoost] = useState<number>(14);
  const [costPerStudent, setCostPerStudent] = useState<number>(14500);
  const [marginPerStudent, setMarginPerStudent] = useState<number>(95000);
  const [horizonSteps, setHorizonSteps] = useState<number>(24);
  const [hoverStep, setHoverStep] = useState<number | null>(null);
  const [crmStatusMsg, setCrmStatusMsg] = useState<string>('');
  const [crmTimestamp, setCrmTimestamp] = useState<string>('');
  const [toastMsg, setToastMsg] = useState<string>('');

  // Re-initialize defaults smoothly when switching client profiles
  useEffect(() => {
    setSegmentKey('general');
    setActivePreset('baseline');
    if (isIplacex) {
      setCohortSize(10000);
      setAdoptionRate(38);
      setChurnReduction(22);
      setGradBoost(14);
      setCostPerStudent(14500);
      setMarginPerStudent(95000);
      setHorizonSteps(24);
    } else {
      const scaledCohort = Math.max(1000, Math.min(50000, Math.round(activeClient.activeUsers / 5) * 5));
      const bCost = isClp ? 14500 : Math.max(4, Math.round(activeClient.annualArpuUsd * 0.04));
      const bMargin = isClp
        ? 95000
        : Math.max(15, Math.round((activeClient.annualArpuUsd / 6) * (activeClient.baseMarginPct / 100) * 1.4));
      setCohortSize(scaledCohort);
      setAdoptionRate(38);
      setChurnReduction(22);
      setGradBoost(14);
      setCostPerStudent(bCost);
      setMarginPerStudent(bMargin);
      setHorizonSteps(24);
    }
    setCrmStatusMsg('');
    setCrmTimestamp('');
  }, [activeClient.id, isIplacex, isClp, activeClient.activeUsers, activeClient.annualArpuUsd, activeClient.baseMarginPct]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2400);
  };

  const activeSegment = segmentsMap[segmentKey] || segmentsMap['general'];

  const presets: { key: BenefitPresetKey; label: string; adoption: number; churnRed: number; gradBoost: number; cost: number }[] = [
    {
      key: 'baseline',
      label: lang === 'es' ? 'Sin Beneficio (Base)' : 'No Benefit (Baseline)',
      adoption: 5,
      churnRed: 0,
      gradBoost: 0,
      cost: 0,
    },
    {
      key: 'retencion',
      label: lang === 'es' ? 'Beca Condicionada + Cuotas' : 'Conditional Grant + Flex Pay',
      adoption: 44,
      churnRed: 28,
      gradBoost: 12,
      cost: isClp ? 18500 : Math.max(5, Math.round(costPerStudent * 1.25)),
    },
    {
      key: 'pertenencia',
      label: lang === 'es' ? 'Comunidad + Tutorías + Salud' : 'Community + Coaching + Perks',
      adoption: 46,
      churnRed: 18,
      gradBoost: 20,
      cost: isClp ? 11500 : Math.max(4, Math.round(costPerStudent * 0.8)),
    },
    {
      key: 'integral',
      label: lang === 'es' ? 'Integral (Retención + Pertenencia)' : 'Integral (Retention + Belonging)',
      adoption: 52,
      churnRed: 32,
      gradBoost: 24,
      cost: isClp ? 24000 : Math.max(8, Math.round(costPerStudent * 1.65)),
    },
  ];

  const handleSelectPreset = (p: (typeof presets)[number]) => {
    setActivePreset(p.key);
    setAdoptionRate(p.adoption);
    setChurnReduction(p.churnRed);
    setGradBoost(p.gradBoost);
    if (p.cost > 0) setCostPerStudent(p.cost);
  };

  const handleReset = () => {
    setSegmentKey('general');
    setActivePreset('baseline');
    setCohortSize(isIplacex ? 10000 : Math.max(1000, Math.min(50000, Math.round(activeClient.activeUsers / 5) * 5)));
    setAdoptionRate(38);
    setChurnReduction(22);
    setGradBoost(14);
    setCostPerStudent(isClp ? 14500 : Math.max(4, Math.round(activeClient.annualArpuUsd * 0.04)));
    setMarginPerStudent(
      isClp
        ? 95000
        : Math.max(15, Math.round((activeClient.annualArpuUsd / 6) * (activeClient.baseMarginPct / 100) * 1.4))
    );
    setHorizonSteps(24);
    showToast(lang === 'es' ? 'Parámetros restablecidos' : 'Parameters reset');
  };

  const sim = useMemo(() => {
    const baseP = buildFullMatrix(activeSegment.baseQ, activeSegment.baseR);
    const ben = applyBenefits(activeSegment, adoptionRate, churnReduction, gradBoost);

    const baseHist = simulateTrajectory(baseP, horizonSteps);
    const benHist = simulateTrajectory(ben.P, horizonSteps);

    const baseAna = computeMarkovAnalytics(activeSegment.baseQ, activeSegment.baseR);
    const benAna = computeMarkovAnalytics(ben.Q, ben.R);

    const b6Idx = Math.min(6, horizonSteps);
    const baseB6Ret = 1 - baseHist[b6Idx].dist[3];
    const benB6Ret = 1 - benHist[b6Idx].dist[3];
    const b6DiffPp = (benB6Ret - baseB6Ret) * 100;

    const baseAbsChurn = baseAna.B[0][0];
    const benAbsChurn = benAna.B[0][0];
    const churnDropPp = (benAbsChurn - baseAbsChurn) * 100;

    const sumActive = (hist: { step: number; dist: number[] }[]) =>
      hist.slice(1).reduce((acc, row) => acc + row.dist[0] + row.dist[1] + row.dist[2], 0);

    const baseActiveBim = sumActive(baseHist) * cohortSize;
    const benActiveBim = sumActive(benHist) * cohortSize;
    const incrementalBim = Math.max(0, benActiveBim - baseActiveBim);

    const benefitUsersBim = benHist
      .slice(1)
      .reduce((acc, row) => acc + (row.dist[0] + row.dist[1]) * cohortSize * (adoptionRate / 100), 0);

    const incrementalGrossMargin = incrementalBim * marginPerStudent;
    const totalBenefitCost = benefitUsersBim * costPerStudent;
    const netIncrementalMargin = incrementalGrossMargin - totalBenefitCost;
    const roiPct = totalBenefitCost > 0 ? (netIncrementalMargin / totalBenefitCost) * 100 : 0;

    return {
      baseP,
      ben,
      baseHist,
      benHist,
      baseAna,
      benAna,
      b6Idx,
      baseB6Ret,
      benB6Ret,
      b6DiffPp,
      baseAbsChurn,
      benAbsChurn,
      churnDropPp,
      incrementalBim,
      totalBenefitCost,
      netIncrementalMargin,
      roiPct,
    };
  }, [activeSegment, adoptionRate, churnReduction, gradBoost, horizonSteps, cohortSize, marginPerStudent, costPerStudent]);

  const latestCrmPayload = useMemo(
    () => ({
      module: 'predictive_models',
      model_type: 'absorbing_markov_chain',
      client: activeClient.clientName.split('·')[0].split('—')[0].trim(),
      initiative: isIplacex ? 'I09_PDEI_2027_2030' : activeClient.id.toUpperCase(),
      inputs: {
        segment: segmentKey,
        cohort_size: cohortSize,
        adoption_rate_pct: adoptionRate,
        churn_reduction_pct: churnReduction,
        graduation_boost_pct: gradBoost,
        cost_per_student: costPerStudent,
        margin_per_student: marginPerStudent,
        horizon_bimesters: horizonSteps,
      },
      outputs: {
        retention_b6_pct: +(sim.benB6Ret * 100).toFixed(2),
        retention_b6_delta_pp: +sim.b6DiffPp.toFixed(2),
        absorption_desertion_pct: +(sim.benAbsChurn * 100).toFixed(2),
        absorption_graduation_pct: +(sim.benAna.B[0][1] * 100).toFixed(2),
        expected_bimesters_in_transient: +sim.benAna.expectedStepsFromS0.toFixed(2),
        incremental_bimesters_units: Math.round(sim.incrementalBim),
        program_cost: Math.round(sim.totalBenefitCost),
        net_incremental_margin: Math.round(sim.netIncrementalMargin),
        roi_pct: +sim.roiPct.toFixed(1),
      },
    }),
    [
      activeClient.clientName,
      activeClient.id,
      isIplacex,
      segmentKey,
      cohortSize,
      adoptionRate,
      churnReduction,
      gradBoost,
      costPerStudent,
      marginPerStudent,
      horizonSteps,
      sim,
    ]
  );

  const fmtCurrency = (val: number) =>
    isClp ? `$${Math.round(val).toLocaleString('es-CL')}` : `$${Math.round(val).toLocaleString('en-US')}`;

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(latestCrmPayload, null, 2));
      showToast(lang === 'es' ? 'JSON del modelo copiado al portapapeles' : 'Model JSON copied to clipboard');
    } catch {
      showToast(lang === 'es' ? 'Copia el JSON desde el panel inferior' : 'Copy JSON from bottom panel');
    }
  };

  const handleSendCrm = () => {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: '46Y2_PREDICTIVE_MODEL_RESULT', payload: latestCrmPayload }, '*');
    }
    window.dispatchEvent(new CustomEvent('markovModelResult', { detail: latestCrmPayload }));
    setCrmStatusMsg(lang === 'es' ? 'Payload emitido al bus CRM' : 'Payload emitted to CRM bus');
    setCrmTimestamp(
      `${lang === 'es' ? 'Emitido:' : 'Sent:'} ${new Date().toLocaleTimeString(lang === 'es' ? 'es-CL' : 'en-US')}`
    );
    showToast(lang === 'es' ? 'Resultado enviado al módulo de modelos predictivos' : 'Payload sent to predictive module');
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
            onCalibrateFromRecords(parsed);
            showToast(
              lang === 'es'
                ? `✓ ${parsed.length} registros JSON cargados`
                : `✓ ${parsed.length} JSON records loaded`
            );
          } else if (parsed.inputs) {
            if (typeof parsed.inputs.cohort_size === 'number') setCohortSize(parsed.inputs.cohort_size);
            if (typeof parsed.inputs.adoption_rate_pct === 'number') setAdoptionRate(parsed.inputs.adoption_rate_pct);
            if (typeof parsed.inputs.churn_reduction_pct === 'number') setChurnReduction(parsed.inputs.churn_reduction_pct);
            if (typeof parsed.inputs.graduation_boost_pct === 'number') setGradBoost(parsed.inputs.graduation_boost_pct);
            if (typeof parsed.inputs.horizon_bimesters === 'number') setHorizonSteps(parsed.inputs.horizon_bimesters);
            showToast(lang === 'es' ? '✓ Parámetros JSON importados' : '✓ JSON parameters imported');
          }
        } catch {
          showToast(lang === 'es' ? 'Error al leer JSON' : 'JSON parse error');
        }
      } else {
        const rows = parseCsvToRecords(text);
        if (rows.length > 0) {
          onCalibrateFromRecords(rows);
          showToast(
            lang === 'es' ? `✓ ${rows.length} filas CSV cargadas` : `✓ ${rows.length} CSV rows loaded`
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
  const s0Color = isLight ? '#0D161C' : '#FFFFFF';
  const s0BaseColor = isLight ? '#5E7582' : '#9EB0B6';
  const emeraldColor = isLight ? '#059669' : '#4FD1A5';
  const tooltipBg = isLight ? 'rgba(13,22,28,0.95)' : 'rgba(9,16,21,0.96)';

  // Trajectory Chart geometry
  const tW = 640;
  const tH = 290;
  const tPadL = 44;
  const tPadR = 18;
  const tPadT = 20;
  const tPadB = 34;
  const tPlotW = tW - tPadL - tPadR;
  const tPlotH = tH - tPadT - tPadB;
  const getTX = (stepIdx: number) => tPadL + (stepIdx / Math.max(1, horizonSteps)) * tPlotW;
  const getTY = (pct: number) => tPadT + tPlotH - (pct / 100) * tPlotH;

  const buildPath = (hist: { step: number; dist: number[] }[], distIdx: number) =>
    hist.map((h, i) => `${i === 0 ? 'M' : 'L'} ${getTX(i).toFixed(1)} ${getTY(h.dist[distIdx] * 100).toFixed(1)}`).join(' ');

  // Terminal Absorption Comparison Data
  const lastBase = sim.baseHist[horizonSteps].dist;
  const lastBen = sim.benHist[horizonSteps].dist;
  const absCategories = [
    {
      label: lang === 'es' ? 'Desertor (A1)' : 'Churned (A1)',
      baseVal: +(lastBase[3] * 100).toFixed(1),
      benVal: +(lastBen[3] * 100).toFixed(1),
      benColor: '#FF4B3E',
    },
    {
      label: lang === 'es' ? 'Egresado (A2)' : 'Graduated / Loyal (A2)',
      baseVal: +(lastBase[4] * 100).toFixed(1),
      benVal: +(lastBen[4] * 100).toFixed(1),
      benColor: emeraldColor,
    },
    {
      label: lang === 'es' ? 'En Curso (S0-S2)' : 'Active / In-Course',
      baseVal: +((lastBase[0] + lastBase[1] + lastBase[2]) * 100).toFixed(1),
      benVal: +((lastBen[0] + lastBen[1] + lastBen[2]) * 100).toFixed(1),
      benColor: s0Color,
    },
  ];

  const stateLabels =
    lang === 'es'
      ? ['S0 · Activo', 'S1 · Riesgo', 'S2 · Congelado', 'A1 · Desertor', 'A2 · Egresado']
      : ['S0 · Active', 'S1 · At Risk', 'S2 · Frozen', 'A1 · Churned', 'A2 · Graduated'];

  const yearsText = (horizonSteps / 6).toFixed(1).replace('.0', '');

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
      <div
        className="hud-panel"
        style={{
          marginBottom: '1.25rem',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
        }}
      >
        <div>
          <div className="font-mono-tech" style={{ fontSize: '0.68rem', color: 'var(--coral)' }}>
            MODELO 06 // ABSORBING MARKOV CHAINS · N=(I-Q)⁻¹ &amp; B=NR
          </div>
          <h1
            className="font-display"
            style={{
              fontSize: 'clamp(1.65rem, 2.7vw, 2.25rem)',
              lineHeight: 1.02,
              color: 'var(--text-white)',
              marginTop: '0.2rem',
            }}
          >
            {lang === 'es' ? 'CADENAS DE MARKOV ABSORBIBLES · ' : 'ABSORBING MARKOV CHAINS · '}
            {activeClient.clientName.split('·')[0].split('—')[0].trim()}
          </h1>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-silver)', marginTop: '0.3rem', maxWidth: '780px' }}>
            {lang === 'es'
              ? `Simulación de transiciones bimestrales (2027–2030) con matriz fundamental N=(I−Q)⁻¹ y probabilidades de absorción B=NR · Muestra activa N=${records.length}.`
              : `Bimonthly state transition simulation (2027–2030) with fundamental matrix N=(I−Q)⁻¹ and absorption probabilities B=NR · Active sample N=${records.length}.`}
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.55rem' }}>
          <label
            className="btn-outline"
            style={{ cursor: 'pointer', padding: '0.48rem 0.85rem', fontSize: '0.68rem' }}
          >
            {lang === 'es' ? 'Cargar CSV / JSON' : 'Load CSV / JSON'}
            <input type="file" accept=".csv,.json" onChange={handleFileUpload} style={{ display: 'none' }} />
          </label>
          <button
            type="button"
            className="btn-outline"
            style={{ padding: '0.48rem 0.85rem', fontSize: '0.68rem' }}
            onClick={handleReset}
          >
            {lang === 'es' ? 'Restablecer Base' : 'Reset Base'}
          </button>
          <button
            type="button"
            className="btn-outline"
            style={{ padding: '0.48rem 0.85rem', fontSize: '0.68rem' }}
            onClick={handleCopyJson}
          >
            {lang === 'es' ? 'Copiar Payload CRM' : 'Copy CRM Payload'}
          </button>
          <button
            type="button"
            className="btn-primary"
            style={{ padding: '0.48rem 0.9rem', fontSize: '0.68rem' }}
            onClick={handleSendCrm}
          >
            {lang === 'es' ? 'Enviar a CRM / Control' : 'Send to CRM / Control'}
          </button>
        </div>
      </div>

      {/* MAIN ASYMMETRIC GRID */}
      <div className="model-asymmetric-grid">
        {/* LEFT PARAMETER PANEL */}
        <aside className="hud-panel">
          <div className="hud-title">
            <span>
              <strong style={{ color: 'var(--coral)', marginRight: '0.45rem' }}>01</strong>
              {lang === 'es' ? 'PARÁMETROS Y ESCENARIO' : 'PARAMETERS & SCENARIO'}
            </span>
            <span>2027–2030</span>
          </div>

          <div className="form-field">
            <label htmlFor="markov-segment-select">
              {lang === 'es' ? 'Segmento de Cohorte' : 'Cohort Segment'}
            </label>
            <select
              id="markov-segment-select"
              value={segmentKey}
              onChange={(e) => setSegmentKey(e.target.value)}
            >
              {Object.values(segmentsMap).map((seg) => (
                <option key={seg.key} value={seg.key}>
                  {seg.name}
                </option>
              ))}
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
              {lang === 'es' ? 'PAQUETE DE BENEFICIOS (I09)' : 'BENEFIT PACKAGE (I09)'}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
              {presets.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  className={`benefit-card ${activePreset === p.key ? 'selected' : ''}`}
                  style={{ padding: '0.55rem 0.65rem', fontSize: '0.7rem', fontWeight: 700 }}
                  onClick={() => handleSelectPreset(p)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div style={{ height: '1px', background: 'var(--border-hairline)', margin: '1rem 0' }} />

          <div className="slider-block">
            <div className="slider-header">
              <span className="slider-title" style={{ fontSize: '0.8rem' }}>
                {lang === 'es' ? 'Cohorte Inicial' : 'Initial Cohort'} ({activeClient.monteCarlo.unitLabel})
              </span>
              <span className="slider-badge">{cohortSize.toLocaleString()}</span>
            </div>
            <input
              type="range"
              min={1000}
              max={50000}
              step={500}
              value={cohortSize}
              onChange={(e) => setCohortSize(Number(e.target.value))}
            />
          </div>

          <div className="slider-block">
            <div className="slider-header">
              <span className="slider-title" style={{ fontSize: '0.8rem' }}>
                {lang === 'es' ? 'Adopción Efectiva del Beneficio' : 'Benefit Adoption Rate'}
              </span>
              <span className="slider-badge">{adoptionRate}%</span>
            </div>
            <input
              type="range"
              min={5}
              max={85}
              step={1}
              value={adoptionRate}
              onChange={(e) => setAdoptionRate(Number(e.target.value))}
            />
          </div>

          <div className="slider-block">
            <div className="slider-header">
              <span className="slider-title" style={{ fontSize: '0.8rem' }}>
                {lang === 'es' ? 'Reducción Riesgo / Churn (Uplift)' : 'Churn Risk Reduction (Uplift)'}
              </span>
              <span className="slider-badge">{churnReduction}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={60}
              step={1}
              value={churnReduction}
              onChange={(e) => setChurnReduction(Number(e.target.value))}
            />
          </div>

          <div className="slider-block">
            <div className="slider-header">
              <span className="slider-title" style={{ fontSize: '0.8rem' }}>
                {lang === 'es' ? 'Impulso a Titulación / Egreso' : 'Graduation / Loyalty Boost'}
              </span>
              <span className="slider-badge">+{gradBoost}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={45}
              step={1}
              value={gradBoost}
              onChange={(e) => setGradBoost(Number(e.target.value))}
            />
          </div>

          <div className="slider-block">
            <div className="slider-header">
              <span className="slider-title" style={{ fontSize: '0.8rem' }}>
                {lang === 'es' ? 'Costo Bimestral / Activo ($)' : 'Bimonthly Cost / Active ($)'}
              </span>
              <span className="slider-badge">{fmtCurrency(costPerStudent)}</span>
            </div>
            <input
              type="range"
              min={isClp ? 2000 : 1}
              max={isClp ? 60000 : 80}
              step={isClp ? 500 : 1}
              value={costPerStudent}
              onChange={(e) => setCostPerStudent(Number(e.target.value))}
            />
          </div>

          <div className="slider-block">
            <div className="slider-header">
              <span className="slider-title" style={{ fontSize: '0.8rem' }}>
                {lang === 'es' ? 'Margen Neto Bimestral / Activo ($)' : 'Bimonthly Net Margin / Active ($)'}
              </span>
              <span className="slider-badge">{fmtCurrency(marginPerStudent)}</span>
            </div>
            <input
              type="range"
              min={isClp ? 30000 : 10}
              max={isClp ? 220000 : 400}
              step={isClp ? 2500 : 5}
              value={marginPerStudent}
              onChange={(e) => setMarginPerStudent(Number(e.target.value))}
            />
          </div>

          <div className="slider-block" style={{ marginBottom: '0.75rem' }}>
            <div className="slider-header">
              <span className="slider-title" style={{ fontSize: '0.8rem' }}>
                {lang === 'es' ? 'Horizonte Simulación (Bimestres)' : 'Simulation Horizon (Bimesters)'}
              </span>
              <span className="slider-badge">
                {horizonSteps} {lang === 'es' ? 'bim.' : 'bim.'} ({yearsText} {lang === 'es' ? 'años' : 'yrs'})
              </span>
            </div>
            <input
              type="range"
              min={6}
              max={30}
              step={1}
              value={horizonSteps}
              onChange={(e) => setHorizonSteps(Number(e.target.value))}
            />
          </div>

          <div
            style={{
              background: 'var(--bg-inset)',
              borderLeft: '3px solid var(--coral)',
              padding: '0.7rem 0.85rem',
              borderRadius: '0 8px 8px 0',
              fontSize: '0.74rem',
              color: 'var(--text-silver)',
              lineHeight: 1.45,
            }}
          >
            <strong style={{ color: 'var(--text-white)' }}>
              {lang === 'es' ? 'Supuesto Pre-Encuesta: ' : 'Pre-Survey Assumption: '}
            </strong>
            {lang === 'es'
              ? 'Rangos de sensibilidad calibrados inicialmente para focus groups y encuestas cuantitativas.'
              : 'Initial sensitivity ranges calibrated for upcoming focus groups and survey validation.'}
          </div>
        </aside>

        {/* RIGHT ANALYTICAL WORKSPACE */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* 4 KPI CARDS */}
          <div className="model-kpis-row" style={{ marginBottom: 0 }}>
            <div className="kpi-tile coral-tile">
              <div className="kpi-tile-lbl">
                01 // {lang === 'es' ? 'RETENCIÓN 6.º BIMESTRE' : '6TH-BIMESTER RETENTION'}
              </div>
              <div className="kpi-tile-val">{(sim.benB6Ret * 100).toFixed(1)}%</div>
              <div className="kpi-tile-sub">
                Base {(sim.baseB6Ret * 100).toFixed(1)}% ·{' '}
                <strong style={{ color: sim.b6DiffPp >= 0 ? '#10B981' : 'var(--coral)' }}>
                  {sim.b6DiffPp >= 0 ? '+' : ''}
                  {sim.b6DiffPp.toFixed(1)} pp
                </strong>{' '}
                (Bim. {sim.b6Idx})
              </div>
            </div>

            <div className="kpi-tile coral-tile">
              <div className="kpi-tile-lbl">
                02 // {lang === 'es' ? 'PROB. ABSORCIÓN DESERCIÓN' : 'CHURN ABSORPTION PROB.'}
              </div>
              <div className="kpi-tile-val">{(sim.benAbsChurn * 100).toFixed(1)}%</div>
              <div className="kpi-tile-sub">
                Base {(sim.baseAbsChurn * 100).toFixed(1)}% ·{' '}
                <strong style={{ color: sim.churnDropPp <= 0 ? '#10B981' : 'var(--coral)' }}>
                  {sim.churnDropPp.toFixed(1)} pp
                </strong>
              </div>
            </div>

            <div className="kpi-tile ice-tile">
              <div className="kpi-tile-lbl">
                03 // {lang === 'es' ? 'BIMESTRES ESPERADOS ACTIVO' : 'EXPECTED ACTIVE BIMESTERS'}
              </div>
              <div className="kpi-tile-val">
                {sim.benAna.expectedStepsFromS0.toFixed(1)} bim.
              </div>
              <div className="kpi-tile-sub">
                Base {sim.baseAna.expectedStepsFromS0.toFixed(1)} bim. ·{' '}
                <strong
                  style={{
                    color:
                      sim.benAna.expectedStepsFromS0 - sim.baseAna.expectedStepsFromS0 >= 0
                        ? '#10B981'
                        : 'var(--coral)',
                  }}
                >
                  {sim.benAna.expectedStepsFromS0 - sim.baseAna.expectedStepsFromS0 >= 0 ? '+' : ''}
                  {(sim.benAna.expectedStepsFromS0 - sim.baseAna.expectedStepsFromS0).toFixed(1)}
                </strong>
              </div>
            </div>

            <div className="kpi-tile">
              <div className="kpi-tile-lbl">
                04 // {lang === 'es' ? 'MARGEN NETO INCREMENTAL' : 'NET INCREMENTAL MARGIN'}
              </div>
              <div className="kpi-tile-val" style={{ fontSize: '1.3rem' }}>
                {fmtCurrency(sim.netIncrementalMargin)}
              </div>
              <div className="kpi-tile-sub">
                {lang === 'es' ? 'Costo:' : 'Cost:'} {fmtCurrency(sim.totalBenefitCost)} ·{' '}
                <strong style={{ color: sim.roiPct >= 0 ? '#10B981' : 'var(--coral)' }}>
                  ROI {sim.roiPct.toFixed(0)}%
                </strong>
              </div>
            </div>
          </div>

          {/* CHARTS ROW: TRAJECTORY + ABSORPTION */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
              gap: '1.25rem',
            }}
          >
            {/* 02 TRAJECTORY CHART */}
            <div className="hud-panel col-span-12 lg:col-span-7">
              <div className="hud-title">
                <span>
                  <strong style={{ color: 'var(--coral)', marginRight: '0.4rem' }}>02</strong>
                  {lang === 'es' ? 'TRAYECTORIA DE ESTADOS POR BIMESTRE' : 'BIMONTHLY STATE TRAJECTORY'}
                </span>
                <span>B0 – B{horizonSteps}</span>
              </div>

              <div style={{ position: 'relative' }}>
                <svg
                  viewBox={`0 0 ${tW} ${tH}`}
                  style={{ width: '100%', height: '275px', display: 'block' }}
                  onMouseLeave={() => setHoverStep(null)}
                >
                  {[0, 20, 40, 60, 80, 100].map((tick) => {
                    const y = getTY(tick);
                    return (
                      <g key={tick}>
                        <line x1={tPadL} y1={y} x2={tW - tPadR} y2={y} stroke={svgGrid} strokeWidth="1" />
                        <text
                          x={tPadL - 6}
                          y={y + 3}
                          textAnchor="end"
                          fill={svgMuted}
                          fontFamily="JetBrains Mono"
                          fontSize="9.5"
                        >
                          {tick}%
                        </text>
                      </g>
                    );
                  })}

                  {sim.benHist.map((h, idx) => {
                    const stepTick = horizonSteps > 16 ? 3 : 2;
                    if (idx % stepTick !== 0 && idx !== horizonSteps) return null;
                    return (
                      <text
                        key={idx}
                        x={getTX(idx)}
                        y={tH - 10}
                        textAnchor="middle"
                        fill={svgMuted}
                        fontFamily="JetBrains Mono"
                        fontSize="9.5"
                      >
                        B{h.step}
                      </text>
                    );
                  })}

                  {/* S0 Base Dashed */}
                  <path
                    d={buildPath(sim.baseHist, 0)}
                    fill="none"
                    stroke={s0BaseColor}
                    strokeWidth="1.7"
                    strokeDasharray="5 4"
                  />
                  {/* A1 Desertor Base Dashed */}
                  <path
                    d={buildPath(sim.baseHist, 3)}
                    fill="none"
                    stroke="rgba(255,75,62,0.45)"
                    strokeWidth="1.6"
                    strokeDasharray="4 4"
                  />
                  {/* S0 Active Benefit */}
                  <path d={buildPath(sim.benHist, 0)} fill="none" stroke={s0Color} strokeWidth="2.5" />
                  {/* A1 Desertor Benefit */}
                  <path d={buildPath(sim.benHist, 3)} fill="none" stroke="#FF4B3E" strokeWidth="2.5" />
                  {/* A2 Egresado Benefit */}
                  <path d={buildPath(sim.benHist, 4)} fill="none" stroke={emeraldColor} strokeWidth="2.3" />

                  {/* Crosshair & Hover Zones */}
                  {hoverStep !== null && sim.benHist[hoverStep] && (
                    <g>
                      <line
                        x1={getTX(hoverStep)}
                        y1={tPadT}
                        x2={getTX(hoverStep)}
                        y2={tPadT + tPlotH}
                        stroke="var(--coral)"
                        strokeWidth="1"
                        strokeDasharray="3 3"
                      />
                      <circle
                        cx={getTX(hoverStep)}
                        cy={getTY(sim.benHist[hoverStep].dist[0] * 100)}
                        r="4"
                        fill={s0Color}
                      />
                      <circle
                        cx={getTX(hoverStep)}
                        cy={getTY(sim.benHist[hoverStep].dist[3] * 100)}
                        r="4"
                        fill="#FF4B3E"
                      />
                      <circle
                        cx={getTX(hoverStep)}
                        cy={getTY(sim.benHist[hoverStep].dist[4] * 100)}
                        r="4"
                        fill={emeraldColor}
                      />
                    </g>
                  )}

                  {sim.benHist.map((_, idx) => {
                    const colW = tPlotW / Math.max(1, horizonSteps);
                    return (
                      <rect
                        key={idx}
                        x={getTX(idx) - colW / 2}
                        y={tPadT}
                        width={colW}
                        height={tPlotH}
                        fill="transparent"
                        style={{ cursor: 'crosshair' }}
                        onMouseEnter={() => setHoverStep(idx)}
                      />
                    );
                  })}
                </svg>

                {hoverStep !== null && sim.benHist[hoverStep] && (
                  <div
                    className="font-mono-tech"
                    style={{
                      position: 'absolute',
                      top: '8px',
                      right: '14px',
                      background: tooltipBg,
                      border: '1px solid var(--border-strong)',
                      borderRadius: '8px',
                      padding: '0.5rem 0.7rem',
                      fontSize: '0.68rem',
                      color: '#F4F6F8',
                      pointerEvents: 'none',
                    }}
                  >
                    <div style={{ color: '#FF4B3E', fontWeight: 700, marginBottom: '0.2rem' }}>
                      Bimestre B{hoverStep}
                    </div>
                    <div>
                      S0 Activo: <strong>{(sim.benHist[hoverStep].dist[0] * 100).toFixed(1)}%</strong> (Base:{' '}
                      {(sim.baseHist[hoverStep].dist[0] * 100).toFixed(1)}%)
                    </div>
                    <div>
                      A1 Desertor: <strong style={{ color: '#FF7066' }}>{(sim.benHist[hoverStep].dist[3] * 100).toFixed(1)}%</strong>
                    </div>
                    <div>
                      A2 Egresado: <strong style={{ color: '#4ADE80' }}>{(sim.benHist[hoverStep].dist[4] * 100).toFixed(1)}%</strong>
                    </div>
                  </div>
                )}
              </div>

              <div
                className="font-mono-tech"
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '1rem',
                  fontSize: '0.66rem',
                  color: 'var(--text-silver)',
                  marginTop: '0.4rem',
                }}
              >
                <span style={{ color: s0Color }}>━ S0 Activo (Benef.)</span>
                <span style={{ color: s0BaseColor }}>┄ S0 Activo (Base)</span>
                <span style={{ color: '#FF4B3E' }}>━ A1 Desertor (Benef.)</span>
                <span style={{ color: emeraldColor }}>━ A2 Egresado (Benef.)</span>
              </div>
            </div>

            {/* 03 FINAL ABSORPTION BAR CHART */}
            <div className="hud-panel col-span-12 lg:col-span-5">
              <div className="hud-title">
                <span>
                  <strong style={{ color: 'var(--coral)', marginRight: '0.4rem' }}>03</strong>
                  {lang === 'es' ? 'ABSORCIÓN FINAL: BASE VS BENEF.' : 'FINAL ABSORPTION: BASE VS PERKS'}
                </span>
                <span>B{horizonSteps}</span>
              </div>

              <svg viewBox="0 0 380 270" style={{ width: '100%', height: '275px', display: 'block' }}>
                {[0, 25, 50, 75, 100].map((tick) => {
                  const y = 24 + 200 - (tick / 100) * 200;
                  return (
                    <g key={tick}>
                      <line x1="38" y1={y} x2="364" y2={y} stroke={svgGrid} strokeWidth="1" />
                      <text x="32" y={y + 3} textAnchor="end" fill={svgMuted} fontFamily="JetBrains Mono" fontSize="9">
                        {tick}%
                      </text>
                    </g>
                  );
                })}

                {absCategories.map((cat, idx) => {
                  const groupW = 326 / 3;
                  const center = 38 + idx * groupW + groupW / 2;
                  const barW = 28;
                  const baseH = (cat.baseVal / 100) * 200;
                  const benH = (cat.benVal / 100) * 200;
                  return (
                    <g key={cat.label}>
                      {/* Base Bar */}
                      <rect
                        x={center - barW - 4}
                        y={224 - baseH}
                        width={barW}
                        height={baseH}
                        rx="3"
                        fill={isLight ? 'rgba(94,117,130,0.28)' : 'rgba(158,176,182,0.3)'}
                        stroke={s0BaseColor}
                        strokeWidth="1"
                      />
                      <text
                        x={center - barW / 2 - 4}
                        y={218 - baseH}
                        textAnchor="middle"
                        fill={svgMuted}
                        fontFamily="JetBrains Mono"
                        fontSize="9"
                        fontWeight="700"
                      >
                        {cat.baseVal}%
                      </text>

                      {/* Benefit Bar */}
                      <rect
                        x={center + 4}
                        y={224 - benH}
                        width={barW}
                        height={benH}
                        rx="3"
                        fill={cat.benColor}
                      />
                      <text
                        x={center + barW / 2 + 4}
                        y={218 - benH}
                        textAnchor="middle"
                        fill={svgText}
                        fontFamily="JetBrains Mono"
                        fontSize="9.5"
                        fontWeight="700"
                      >
                        {cat.benVal}%
                      </text>

                      <text
                        x={center}
                        y={246}
                        textAnchor="middle"
                        fill={svgMuted}
                        fontFamily="Plus Jakarta Sans"
                        fontSize="10"
                        fontWeight="600"
                      >
                        {cat.label}
                      </text>
                    </g>
                  );
                })}
              </svg>

              <div
                className="font-mono-tech"
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  gap: '1.25rem',
                  fontSize: '0.66rem',
                  color: 'var(--text-silver)',
                }}
              >
                <span>■ {lang === 'es' ? 'Escenario Base' : 'Baseline Scenario'}</span>
                <span style={{ color: 'var(--coral)' }}>
                  ■ {lang === 'es' ? 'Con Programa Beneficios' : 'With Benefit Program'}
                </span>
              </div>
            </div>
          </div>

          {/* MATRICES GRID: P (5x5) & N/B (3x5) */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
              gap: '1.25rem',
            }}
          >
            {/* 04 TRANSITION MATRIX P */}
            <div className="hud-panel col-span-12 lg:col-span-7">
              <div className="hud-title">
                <span>
                  <strong style={{ color: 'var(--coral)', marginRight: '0.4rem' }}>04</strong>
                  {lang === 'es' ? 'MATRIZ DE TRANSICIÓN BIMESTRAL P' : 'BIMONTHLY TRANSITION MATRIX P'}
                </span>
                <span>{lang === 'es' ? '3 TRANSITORIOS + 2 ABSORBENTES' : '3 TRANSIENT + 2 ABSORBING'}</span>
              </div>

              <div className="tech-table-wrap">
                <table className="tech-table">
                  <thead>
                    <tr>
                      <th>{lang === 'es' ? 'Desde \\ Hacia' : 'From \\ To'}</th>
                      {stateLabels.map((lbl) => (
                        <th key={lbl} style={{ textAlign: 'right' }}>
                          {lbl}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sim.ben.P.map((row, i) => (
                      <tr key={i}>
                        <td style={{ fontWeight: 700 }}>{stateLabels[i]}</td>
                        {row.map((val, j) => (
                          <td
                            key={j}
                            className="num-cell"
                            style={{
                              color:
                                j === 3
                                  ? 'var(--coral)'
                                  : j === 4
                                  ? emeraldColor
                                  : 'var(--text-white)',
                              fontWeight: j === 3 || j === 4 || i === j ? 700 : 400,
                            }}
                          >
                            {(val * 100).toFixed(1)}%
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p style={{ fontSize: '0.74rem', color: 'var(--text-silver)', marginTop: '0.65rem', lineHeight: 1.45 }}>
                {lang === 'es'
                  ? 'Estados: S0 Activo al día · S1 En riesgo · S2 Congelado/Moroso · A1 Desertor (absorbible) · A2 Egresado/Titulado (absorbible).'
                  : 'States: S0 Active · S1 At Risk · S2 Frozen · A1 Churned (absorbing) · A2 Graduated/Retained (absorbing).'}
              </p>
            </div>

            {/* 05 FUNDAMENTAL N=(I-Q)^-1 & ABSORPTION B=NR */}
            <div className="hud-panel col-span-12 lg:col-span-5">
              <div className="hud-title">
                <span>
                  <strong style={{ color: 'var(--coral)', marginRight: '0.4rem' }}>05</strong>
                  N=(I−Q)⁻¹ &amp; {lang === 'es' ? 'ABSORCIÓN B=NR' : 'ABSORPTION B=NR'}
                </span>
                <span>{lang === 'es' ? 'ESPERANZA Y DESTINO' : 'EXPECTED STEPS'}</span>
              </div>

              <div className="tech-table-wrap">
                <table className="tech-table">
                  <thead>
                    <tr>
                      <th>{lang === 'es' ? 'Estado Inicial' : 'Initial State'}</th>
                      <th style={{ textAlign: 'right' }}>N→S0</th>
                      <th style={{ textAlign: 'right' }}>N→S1</th>
                      <th style={{ textAlign: 'right' }}>N→S2</th>
                      <th style={{ textAlign: 'right' }}>B·{lang === 'es' ? 'Des.' : 'Ch.'}</th>
                      <th style={{ textAlign: 'right' }}>B·{lang === 'es' ? 'Egr.' : 'Gr.'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[0, 1, 2].map((i) => (
                      <tr key={i}>
                        <td style={{ fontWeight: 700 }}>{stateLabels[i]}</td>
                        <td className="num-cell">{sim.benAna.N[i][0].toFixed(2)}</td>
                        <td className="num-cell">{sim.benAna.N[i][1].toFixed(2)}</td>
                        <td className="num-cell">{sim.benAna.N[i][2].toFixed(2)}</td>
                        <td className="num-cell" style={{ color: 'var(--coral)', fontWeight: 700 }}>
                          {(sim.benAna.B[i][0] * 100).toFixed(1)}%
                        </td>
                        <td className="num-cell" style={{ color: emeraldColor, fontWeight: 700 }}>
                          {(sim.benAna.B[i][1] * 100).toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p style={{ fontSize: '0.74rem', color: 'var(--text-silver)', marginTop: '0.65rem', lineHeight: 1.45 }}>
                {lang === 'es'
                  ? 'Lectura ejecutiva: Cada fila de B indica la probabilidad límite de terminar en Desertor (A1) o Egresado (A2) partiendo desde cada estado transitorio.'
                  : 'Executive read: Each row of B reports the long-run probability of absorption into Churned (A1) or Graduated (A2) starting from each transient state.'}
              </p>
            </div>
          </div>

          {/* 06 CRM / CONTROL DE GESTIÓN INTEGRATION PAYLOAD */}
          <div className="hud-panel">
            <div className="hud-title">
              <span>
                <strong style={{ color: 'var(--coral)', marginRight: '0.4rem' }}>06</strong>
                {lang === 'es'
                  ? 'INTEGRACIÓN CRM / CONTROL DE GESTIÓN (MÓDULO PREDICTIVO)'
                  : 'CRM / CONTROL MODULE INTEGRATION PAYLOAD'}
              </span>
              <span>JSON · 46y2/control_de_proyectos</span>
            </div>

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
                {lang === 'es' ? 'Contrato:' : 'Contract:'}{' '}
                <strong style={{ color: crmStatusMsg ? '#10B981' : 'var(--coral)' }}>
                  {crmStatusMsg ||
                    (lang === 'es'
                      ? 'Listo para exportar / postMessage'
                      : 'Ready for JSON export / postMessage')}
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
              {JSON.stringify(latestCrmPayload, null, 2)}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
