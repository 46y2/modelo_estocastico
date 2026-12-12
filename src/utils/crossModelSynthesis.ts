import {
  formatMonteCarloMoney,
  type ClientDatasetProfile,
  type Language,
  type SyntheticRecord,
} from '../data/advisoryData';
import { industryIntakeSpecs } from '../data/processArchitectureData';
import type { PageRoute } from '../App';

export type SynthesisStatus = 'ÓPTIMO' | 'MODERADO' | 'ALERTA' | 'OPTIMAL' | 'WATCH' | 'ALERT';

export interface CrossModelRow {
  id: string;
  route: PageRoute;
  code: string;
  name: string;
  keyMetricLabel: string;
  keyMetricValue: string;
  baselineCompare: string;
  impactNote: string;
  status: SynthesisStatus;
  statusTone: 'emerald' | 'neutral' | 'coral';
}

export interface CrossModelRisk {
  title: string;
  modelsInvolved: string;
  severity: 'ALTO' | 'MEDIO' | 'HIGH' | 'MEDIUM';
  detail: string;
  mitigation: string;
}

export interface ValueProposal {
  priority: 'P1' | 'P2' | 'P3';
  title: string;
  modelsChain: string;
  quantifiedImpact: string;
  executionPlan: string;
}

export interface GeneralSynthesisReport {
  clientShortName: string;
  isClp: boolean;
  readinessPct: number;
  mc: {
    runs: number;
    p10VanM: number;
    p50VanM: number;
    p90VanM: number;
    ret2030P50: number;
    probMetaPct: number;
    probPosVanPct: number;
    retainedUsersP50: number;
    currencyUnit: string;
  };
  benefits: {
    activeCount: number;
    adoptionPct: number;
    projectedRetPct: number;
    retLiftPts: number;
    enrollLiftPts: number;
    roi: number;
    netBenefitM: number;
    annualCostM: number;
  };
  segmentation: {
    clusterCount: number;
    peakChurnName: string;
    peakChurnPct: number;
    lowBelongingName: string;
    lowBelongingScore: number;
    atRiskRecordSharePct: number;
  };
  churn: {
    basePermPct: number;
    activeSampleNonChurnPct: number;
    highRiskUsersPct: number;
    topDriver: string;
  };
  cohorts: {
    startRetPct: number;
    endRetPct: number;
    simulatedLiftPts: number;
    criticalWindow: string;
  };
  markov: {
    baseDesertorPct: number;
    benDesertorPct: number;
    baseGradPct: number;
    benGradPct: number;
    expectedStepsS0: number;
  };
  discrete: {
    topOptionName: string;
    topOptionSharePct: number;
    adoptionSharePct: number;
    noActivateSharePct: number;
  };
  queueing: {
    rhoPct: number;
    wqHours: number;
    abandonPct: number;
    servers: number;
    recommendedServers: number;
    monthlyLostCost: number;
  };
  bayesian: {
    priorMeanPct: number;
    obsMeanPct: number;
    postMeanPct: number;
    icLowPct: number;
    icHighPct: number;
    postSdPp: number;
    sampleN: number;
    evidenceWeightPct: number;
  };
  ebitda: {
    baseRevenueM: number;
    baseEbitdaM: number;
    targetEbitdaM: number;
    deltaEvM: number;
    retentionImpactM: number;
    multiple: number;
  };
  matrixRows: CrossModelRow[];
  risks: CrossModelRisk[];
  proposals: ValueProposal[];
  executiveThesis: string;
}

function seededRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleNorm(rng: () => number, mean: number, sd: number) {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return mean + z * sd;
}

function invert3x3(M: number[][]): number[][] {
  const n = 3;
  const A = M.map((row, i) => [...row, i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0]);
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

function multMatrices(A: number[][], B: number[][]): number[][] {
  const out = Array.from({ length: A.length }, () => Array(B[0].length).fill(0));
  for (let i = 0; i < A.length; i++) {
    for (let k = 0; k < A[0].length; k++) {
      for (let j = 0; j < B[0].length; j++) {
        out[i][j] += A[i][k] * B[k][j];
      }
    }
  }
  return out;
}

function evalMmcQueue(lambda: number, mu: number, c: number, patienceHrs: number) {
  const cap = Math.max(0.001, c * mu);
  const rawRho = lambda / cap;
  const effRho = Math.min(0.995, rawRho);
  const a = lambda / mu;
  let erlangC = 1.0;
  if (rawRho < 0.995) {
    let sumTerms = 0;
    let term = 1;
    for (let k = 0; k < c; k++) {
      if (k > 0) term *= a / k;
      sumTerms += term;
    }
    const lastTerm = term * (a / c);
    const p0 = 1 / (sumTerms + lastTerm / (1 - rawRho));
    erlangC = (lastTerm / (1 - rawRho)) * p0;
  }
  const maxWq = patienceHrs * 1.6;
  const wqHours =
    rawRho < 0.995
      ? (() => {
          const rawWq = erlangC / Math.max(0.02, c * mu - lambda);
          return (rawWq * maxWq) / (rawWq + maxWq);
        })()
      : maxWq;
  const abandonRate =
    rawRho > 1.0
      ? Math.min(0.85, 0.18 + (rawRho - 1.0) * 0.65 + (wqHours / Math.max(0.5, patienceHrs)) * 0.25)
      : Math.min(0.75, (wqHours / Math.max(0.5, patienceHrs)) * 0.24 * Math.pow(effRho, 1.4));
  return { rawRho, wqHours, abandonRate };
}

export function computeCrossModelSynthesis(
  client: ClientDatasetProfile,
  records: SyntheticRecord[],
  checkedIntakeIds: string[],
  lang: Language
): GeneralSynthesisReport {
  const isIplacex = client.id === 'iplacex-edu';
  const isClp = client.currency === 'CLP';
  const clientShortName = client.clientName.split('·')[0].split('—')[0].trim();

  const spec = industryIntakeSpecs[client.industry];
  const readyCount = spec.requirements.filter((r) => checkedIntakeIds.includes(r.id)).length;
  const readinessPct = Math.round((readyCount / Math.max(1, spec.requirements.length)) * 100);

  // 1. Monte Carlo (deterministic 1,200 seeded trajectories)
  const mcCfg = client.monteCarlo;
  const mcRuns = 1200;
  const rng = seededRng(2027);
  const vanArr = new Float64Array(mcRuns);
  const retArr = new Float64Array(mcRuns);
  const retainedArr = new Float64Array(mcRuns);
  let posVan = 0;
  let hitMeta = 0;
  const waveRamp = [0, 0.75, 0.95, 1.05, 1.12];

  for (let i = 0; i < mcRuns; i++) {
    const capexI = Math.max(mcCfg.capexM * 0.6, sampleNorm(rng, mcCfg.capexM, mcCfg.capexM * 0.05));
    let cumVan = -capexI;
    let disc = 1.0;
    let totalRet = 0;
    let ret2030 = mcCfg.retBase;
    let matT = mcCfg.matricula;
    for (let t = 1; t <= 4; t++) {
      const gMatT = Math.max(-0.25, sampleNorm(rng, mcCfg.crecMat / 100, 0.01));
      matT = Math.max(10, matT * (1 + gMatT));
      const rBaseT = Math.min(0.95, Math.max(0.4, sampleNorm(rng, mcCfg.retBase / 100, mcCfg.retVol / 100)));
      const actT = Math.min(0.98, Math.max(0.02, sampleNorm(rng, Math.min(0.95, (mcCfg.actMedia / 100) * waveRamp[t]), mcCfg.actVol / 100)));
      const liftT = Math.max(-0.01, sampleNorm(rng, mcCfg.liftMedia / 100, mcCfg.liftVol / 100));
      const rawDeltaRet = actT * liftT;
      const retTotalT = Math.min(0.98, Math.max(0.05, rBaseT + rawDeltaRet));
      const effectiveDeltaRet = retTotalT - rBaseT;
      ret2030 = retTotalT * 100;
      const retUsers = matT * effectiveDeltaRet;
      totalRet += retUsers;
      const opexT = Math.max(0, sampleNorm(rng, mcCfg.opexM, mcCfg.opexM * 0.06));
      disc *= 1 + mcCfg.wacc / 100;
      cumVan += (retUsers * mcCfg.arancelM - opexT) / disc;
    }
    vanArr[i] = cumVan;
    retArr[i] = ret2030;
    retainedArr[i] = totalRet;
    if (cumVan > 0) posVan++;
    if (ret2030 >= mcCfg.targetRetPct) hitMeta++;
  }
  const sVan = Float64Array.from(vanArr).sort();
  const sRet = Float64Array.from(retArr).sort();
  const sRetained = Float64Array.from(retainedArr).sort();
  const p10VanM = sVan[Math.floor(mcRuns * 0.1)];
  const p50VanM = sVan[Math.floor(mcRuns * 0.5)];
  const p90VanM = sVan[Math.floor(mcRuns * 0.9)];
  const ret2030P50 = sRet[Math.floor(mcRuns * 0.5)];
  const retainedUsersP50 = Math.round(sRetained[Math.floor(mcRuns * 0.5)]);
  const probMetaPct = (hitMeta / mcRuns) * 100;
  const probPosVanPct = (posVan / mcRuns) * 100;

  // 2. Benefits Optimizer (imported or default 65% adoption)
  const adoptionPct = client.importedModels?.benefits?.adoptionRate ?? 65;
  const scaleBen = adoptionPct / 100;
  const activeBens = client.benefits.filter((b) => b.defaultActive);
  const retLiftPts = +(activeBens.reduce((s, b) => s + b.retentionLiftPts, 0) * scaleBen).toFixed(1);
  const enrollLiftPts = +(activeBens.reduce((s, b) => s + b.enrollmentLiftPts, 0) * scaleBen).toFixed(1);
  const monthlyBenCost = activeBens.reduce((s, b) => s + b.costPerUserMonthly, 0) * scaleBen;
  const annualCostM = +((monthlyBenCost * 12 * client.activeUsers) / 1_000_000).toFixed(2);
  const projectedRetPct = Math.min(97.5, +(client.baseRetentionPct + retLiftPts).toFixed(1));
  const benUsersGain = Math.round(client.activeUsers * ((retLiftPts + enrollLiftPts) / 100));
  const incGrossM = +((benUsersGain * client.annualArpuUsd) / 1_000_000).toFixed(2);
  const incMarginM = +((incGrossM * (client.baseMarginPct + 12)) / 100).toFixed(2);
  const netBenefitM = +(incMarginM - annualCostM).toFixed(2);
  const benRoi = annualCostM > 0 ? +(incMarginM / annualCostM).toFixed(2) : 0;

  // 3. Latent Segmentation & 4. Churn
  const peakChurnSeg = [...client.segments].sort((a, b) => b.baseChurnPct - a.baseChurnPct)[0] || client.segments[0];
  const lowBelongSeg = [...client.segments].sort((a, b) => a.belongingScore - b.belongingScore)[0] || client.segments[0];
  const atRiskRecords = records.filter((r) => r.status === 'At Risk' || r.churnRiskPct >= 40).length;
  const atRiskRecordSharePct = records.length > 0 ? +((atRiskRecords / records.length) * 100).toFixed(1) : 25.0;
  const activeSampleNonChurnPct =
    records.length > 0
      ? +((records.filter((r) => r.status !== 'Churned').length / records.length) * 100).toFixed(1)
      : client.baseRetentionPct;

  // 5. Cohorts
  const lastRow = client.cohortMatrix[client.cohortMatrix.length - 1] || [100, client.baseRetentionPct];
  const startCohortRet = client.cohortMatrix[0]?.[client.cohortMatrix[0].length - 1] ?? client.baseRetentionPct;
  const endCohortRet = lastRow[lastRow.length - 1] ?? client.baseRetentionPct;
  const simulatedLiftPts = +Math.max(2.4, endCohortRet - startCohortRet + 1.8).toFixed(1);

  // 6. Markov (Absorbing Q/R baseline vs treated)
  const impMarkov = client.importedModels?.markov;
  const avgChurnBase = 100 - client.baseRetentionPct;
  const hasImpTm =
    impMarkov?.transition_matrix?.Q?.length === 3 &&
    impMarkov?.transition_matrix?.R?.length === 3;
  const baseQ = hasImpTm
    ? impMarkov!.transition_matrix!.Q!.map((r) => [...r])
    : isIplacex
    ? [
        [0.845, 0.085, 0.015],
        [0.24, 0.54, 0.075],
        [0.14, 0.16, 0.48],
      ]
    : [
        [+(0.88 - avgChurnBase * 0.002).toFixed(3), 0.07, 0.015],
        [0.24, 0.54, 0.07],
        [0.14, 0.16, 0.48],
      ];
  const baseR = hasImpTm
    ? impMarkov!.transition_matrix!.R!.map((r) => [...r])
    : isIplacex
    ? [
        [0.043, 0.012],
        [0.135, 0.01],
        [0.215, 0.005],
      ]
    : [
        [+(0.02 + avgChurnBase * 0.0011).toFixed(3), 0.014],
        [+(0.11 + avgChurnBase * 0.0018).toFixed(3), 0.01],
        [+(0.19 + avgChurnBase * 0.002).toFixed(3), 0.005],
      ];
  for (let i = 0; i < 3; i++) {
    const s = baseQ[i][0] + baseQ[i][1] + baseQ[i][2] + baseR[i][0] + baseR[i][1];
    baseQ[i] = baseQ[i].map((v) => v / s);
    baseR[i] = baseR[i].map((v) => v / s);
  }
  const benQ = baseQ.map((r) => [...r]);
  const benR = baseR.map((r) => [...r]);
  const mkAdopt = (impMarkov?.adoption_rate_pct ?? 38) / 100;
  const mkChurnRed = (impMarkov?.churn_reduction_pct ?? 22) / 100;
  const mkGradBoost = (impMarkov?.graduation_boost_pct ?? 14) / 100;
  const cRed = mkChurnRed * mkAdopt;
  const gBoost = mkGradBoost * mkAdopt;
  for (let i = 0; i < 3; i++) {
    const dDes = benR[i][0] * Math.min(0.75, cRed);
    benR[i][0] -= dDes;
    const dEgr = 0.045 * gBoost * (i === 0 ? 0.6 : i === 1 ? 1.0 : 0.8);
    benR[i][1] += dEgr;
    benQ[i][0] += dDes * 0.65;
    benQ[i][1] += dDes * 0.35 - dEgr * 0.4;
    const rs = benQ[i][0] + benQ[i][1] + benQ[i][2] + benR[i][0] + benR[i][1];
    benQ[i] = benQ[i].map((v) => Math.max(0, v / rs));
    benR[i] = benR[i].map((v) => Math.max(0, v / rs));
  }
  const Nbase = invert3x3([
    [1 - baseQ[0][0], -baseQ[0][1], -baseQ[0][2]],
    [-baseQ[1][0], 1 - baseQ[1][1], -baseQ[1][2]],
    [-baseQ[2][0], -baseQ[2][1], 1 - baseQ[2][2]],
  ]);
  const Bbase = multMatrices(Nbase, baseR);
  const Nben = invert3x3([
    [1 - benQ[0][0], -benQ[0][1], -benQ[0][2]],
    [-benQ[1][0], 1 - benQ[1][1], -benQ[1][2]],
    [-benQ[2][0], -benQ[2][1], 1 - benQ[2][2]],
  ]);
  const Bben = multMatrices(Nben, benR);
  const baseDesertorPct = +(Bbase[0][0] * 100).toFixed(1);
  const benDesertorPct = +(Bben[0][0] * 100).toFixed(1);
  const baseGradPct = +(Bbase[0][1] * 100).toFixed(1);
  const benGradPct = +(Bben[0][1] * 100).toFixed(1);
  const expectedStepsS0 = +(Nben[0][0] + Nben[0][1] + Nben[0][2]).toFixed(1);

  // 7. Discrete Choice (Multinomial Logit)
  const impDiscrete = client.importedModels?.discrete;
  const logitAlts =
    impDiscrete?.alternatives && impDiscrete.alternatives.length > 0
      ? [
          ...impDiscrete.alternatives.map((a) => ({
            id: a.id,
            name: a.name,
            val: a.baseValue,
            ff: a.frictionFactor,
          })),
          ...(impDiscrete.alternatives.some((a) => a.id === 'no_activar')
            ? []
            : [{ id: 'no_activar', name: 'No Activar / Status Quo', val: 1.65, ff: 0.2 }]),
        ]
      : isIplacex
      ? [
          { id: 'alivio_cuota', name: 'Beca Continuidad + Flexibilidad Cuotas', val: 2.35, ff: 1.15 },
          { id: 'tutorias_lms', name: 'Tutorías Clave + Apoyo Técnico/LMS', val: 2.05, ff: 0.85 },
          { id: 'pertenencia_red', name: 'Comunidad, Mentorías y Salud', val: 1.95, ff: 0.75 },
          { id: 'empleabilidad', name: 'Empleabilidad y Micro-Credenciales', val: 1.85, ff: 0.9 },
          { id: 'no_activar', name: 'No Activar / Status Quo', val: 1.65, ff: 0.2 },
        ]
      : [
          ...client.benefits.slice(0, 4).map((b, idx) => ({
            id: b.id,
            name: b.name[lang],
            val: +(1.7 + b.retentionLiftPts * 0.11 + b.belongingLiftPts * 0.025).toFixed(2),
            ff: +(0.72 + idx * 0.12).toFixed(2),
          })),
          { id: 'no_activar', name: 'Status Quo', val: 1.65, ff: 0.2 },
        ];
  const betaVal = impDiscrete?.beta_value ?? 1.45;
  const betaFric = impDiscrete?.beta_friction ?? -1.2;
  const fricLevel = impDiscrete?.activation_friction_0_10 ?? 4.0;
  const logitScale = impDiscrete?.logit_scale ?? 1.0;
  const expUtils = logitAlts.map((a) => ({
    ...a,
    e: Math.exp(logitScale * (betaVal * a.val + betaFric * (fricLevel / 10) * a.ff)),
  }));
  const sumExp = expUtils.reduce((s, a) => s + a.e, 0);
  const probs = expUtils.map((a) => ({ ...a, probPct: +((a.e / sumExp) * 100).toFixed(1) }));
  const noActRow = probs.find((p) => p.id === 'no_activar');
  const noActivateSharePct = noActRow ? noActRow.probPct : 18.0;
  const adoptionSharePct = +(100 - noActivateSharePct).toFixed(1);
  const topChoice = probs.filter((p) => p.id !== 'no_activar').sort((a, b) => b.probPct - a.probPct)[0] || probs[0];

  // 8. Queueing M/M/c
  const impQ = client.importedModels?.queueing;
  const qLambda = impQ?.arrival_rate_lambda_hr ?? (isIplacex ? 85 : Math.max(45, Math.round(client.activeUsers / 500)));
  const qMu = impQ?.service_rate_mu_hr ?? 18;
  const qServers = impQ?.servers_c ?? (isIplacex ? 5 : Math.max(3, Math.round(qLambda / 17)));
  const qPatience = impQ?.patience_threshold_hrs ?? (isIplacex ? 6.0 : 5.0);
  const abandonUnitCost = impQ?.abandonCost ?? (isClp ? 120000 : Math.max(25, Math.round(client.annualArpuUsd * 0.5)));
  const qEval = evalMmcQueue(qLambda, qMu, qServers, qPatience);
  const recommendedServers = Math.max(qServers, Math.ceil(qLambda / (qMu * 0.78)));
  const monthlyLostCost = Math.round(qLambda * 8 * qEval.abandonRate * 22 * abandonUnitCost);

  // 9. Bayesian Partial Pooling
  const impBayes = client.importedModels?.bayesian;
  const priorMeanPct = impBayes?.prior_mean_pct ?? (isIplacex ? 62.0 : +client.baseRetentionPct.toFixed(1));
  const obsMeanPct = impBayes?.field_observed_mean_pct ?? (isIplacex ? 66.5 : +Math.min(95, client.baseRetentionPct + 3.8).toFixed(1));
  const kappa0 = impBayes?.prior_strength_kappa0 ?? 120;
  const tauPp = impBayes?.between_segment_tau_pp ?? 6.5;
  const sampleN = impBayes?.field_sample_n ?? (isIplacex ? 240 : Math.max(60, records.length * 2));
  const sigmaData = 18.0;
  const sigmaSq = sigmaData * sigmaData;
  const priorVar = Math.pow(Math.max(0.5, tauPp), 2) + sigmaSq / Math.max(10, kappa0);
  const priorPrec = 1 / Math.max(0.25, priorVar);
  const dataPrec = sampleN > 0 ? sampleN / sigmaSq : 0;
  const alphaBayes = sampleN > 0 ? dataPrec / (priorPrec + dataPrec) : 0;
  const postVar = 1 / (priorPrec + dataPrec);
  const postSdPp = +Math.sqrt(postVar).toFixed(2);
  const postMeanPct = +((1 - alphaBayes) * priorMeanPct + alphaBayes * obsMeanPct).toFixed(1);
  const icLowPct = +(postMeanPct - 1.96 * postSdPp).toFixed(1);
  const icHighPct = +(postMeanPct + 1.96 * postSdPp).toFixed(1);

  // 10. EBITDA Bridge (imported or default balanced levers: pricing +3.2%, ret +4.5%, opex -3.5%)
  const impEb = client.importedModels?.ebitda;
  const ebPricing = (impEb?.pricingVal ?? 3.2) / 100;
  const ebRetention = (impEb?.retentionVal ?? 4.5) / 100;
  const ebOpex = (impEb?.opexVal ?? 3.5) / 100;
  const baseRevenueM = +((client.activeUsers * client.annualArpuUsd) / 1_000_000).toFixed(2);
  const baseEbitdaM = +((baseRevenueM * client.baseMarginPct) / 100).toFixed(2);
  const pricingImpactM = +(baseRevenueM * ebPricing * 0.92).toFixed(2);
  const retentionImpactM = +(baseEbitdaM * ebRetention * 2.0).toFixed(2);
  const opexImpactM = +(Math.max(1, baseRevenueM - baseEbitdaM) * ebOpex * 0.92).toFixed(2);
  const targetEbitdaM = +(baseEbitdaM + pricingImpactM + retentionImpactM + opexImpactM).toFixed(2);
  const deltaEvM = +((targetEbitdaM - baseEbitdaM) * client.exitMultiple).toFixed(2);

  const fmtVan = (v: number) =>
    formatMonteCarloMoney(v, mcCfg.currencyUnit, isClp);

  const matrixRows: CrossModelRow[] = [
    {
      id: 'montecarlo',
      route: 'montecarlo',
      code: '01',
      name: lang === 'es' ? 'Monte Carlo (VAN & PDEI)' : 'Monte Carlo (NPV & Target)',
      keyMetricLabel: 'VAN P50 · Ret. 2030',
      keyMetricValue: `${fmtVan(p50VanM)} · ${ret2030P50.toFixed(1)}%`,
      baselineCompare: `${lang === 'es' ? 'Meta' : 'Target'} ${mcCfg.targetRetPct}% (${probMetaPct.toFixed(0)}% prob.)`,
      impactNote: `+${retainedUsersP50.toLocaleString()} ${mcCfg.unitLabel} ${lang === 'es' ? 'retenidos acumulados' : 'retained cum.'}`,
      status: probMetaPct >= 70 && probPosVanPct >= 80 ? (lang === 'es' ? 'ÓPTIMO' : 'OPTIMAL') : (lang === 'es' ? 'MODERADO' : 'WATCH'),
      statusTone: probMetaPct >= 70 ? 'emerald' : 'neutral',
    },
    {
      id: 'benefits',
      route: 'benefits',
      code: '02',
      name: lang === 'es' ? 'Optimizador de Beneficios' : 'Benefit Optimizer',
      keyMetricLabel: 'ROI Neto · Lift Ret.',
      keyMetricValue: `${benRoi}x · +${retLiftPts} pp`,
      baselineCompare: `${lang === 'es' ? 'Base' : 'Base'} ${client.baseRetentionPct}% → ${projectedRetPct}%`,
      impactNote: `${lang === 'es' ? 'Margen neto' : 'Net margin'} ${netBenefitM >= 0 ? '+' : '-'}$${Math.abs(netBenefitM)}M (${activeBens.length} ${lang === 'es' ? 'palancas' : 'levers'})`,
      status: benRoi >= 2.0 ? (lang === 'es' ? 'ÓPTIMO' : 'OPTIMAL') : (lang === 'es' ? 'MODERADO' : 'WATCH'),
      statusTone: benRoi >= 2.0 ? 'emerald' : 'neutral',
    },
    {
      id: 'segmentation',
      route: 'segmentation',
      code: '03',
      name: lang === 'es' ? 'Segmentación Latente' : 'Latent Segmentation',
      keyMetricLabel: lang === 'es' ? 'Cluster Crítico (Churn)' : 'Peak Risk Cluster',
      keyMetricValue: `${peakChurnSeg.baseChurnPct}% churn`,
      baselineCompare: `${peakChurnSeg.name[lang]} (${peakChurnSeg.sharePct}%)`,
      impactNote: `${lang === 'es' ? 'Menor pertenencia:' : 'Lowest belonging:'} ${lowBelongSeg.belongingScore}/100`,
      status: peakChurnSeg.baseChurnPct >= 28 ? (lang === 'es' ? 'ALERTA' : 'ALERT') : (lang === 'es' ? 'MODERADO' : 'WATCH'),
      statusTone: peakChurnSeg.baseChurnPct >= 28 ? 'coral' : 'neutral',
    },
    {
      id: 'churn',
      route: 'churn',
      code: '04',
      name: lang === 'es' ? 'Predictivo Churn (XGBoost)' : 'Predictive Churn (XGBoost)',
      keyMetricLabel: lang === 'es' ? 'Muestra Activa · Riesgo Alto' : 'Active Base · High Risk',
      keyMetricValue: `${activeSampleNonChurnPct}% · ${atRiskRecordSharePct}%`,
      baselineCompare: `Base ${client.baseRetentionPct}% (N=${records.length})`,
      impactNote: `SHAP #1: ${lang === 'es' ? 'entregas oportunas / inactividad LMS' : 'timely activity / inactivity'}`,
      status: atRiskRecordSharePct >= 30 ? (lang === 'es' ? 'ALERTA' : 'ALERT') : (lang === 'es' ? 'MODERADO' : 'WATCH'),
      statusTone: atRiskRecordSharePct >= 30 ? 'coral' : 'neutral',
    },
    {
      id: 'cohorts',
      route: 'cohorts',
      code: '05',
      name: lang === 'es' ? 'Cohort Analysis (M1–M24)' : 'Cohort Analysis (M1–M24)',
      keyMetricLabel: lang === 'es' ? 'Supervivencia + Lift Sim.' : 'Survival + Sim. Lift',
      keyMetricValue: `${endCohortRet.toFixed(1)}% (+${simulatedLiftPts} pp)`,
      baselineCompare: `${lang === 'es' ? 'Cohorte inicial' : 'Start cohort'} ${startCohortRet.toFixed(1)}%`,
      impactNote: client.criticalWindowLabel[lang],
      status: lang === 'es' ? 'ÓPTIMO' : 'OPTIMAL',
      statusTone: 'emerald',
    },
    {
      id: 'markov',
      route: 'markov',
      code: '06',
      name: lang === 'es' ? 'Cadenas de Markov Absorbibles' : 'Absorbing Markov Chains',
      keyMetricLabel: lang === 'es' ? 'Absorción Churn / Egreso' : 'Churn / Grad Absorption',
      keyMetricValue: `${benDesertorPct}% ↓ / ${benGradPct}% ↑`,
      baselineCompare: `${lang === 'es' ? 'Base' : 'Base'}: ${baseDesertorPct}% churn`,
      impactNote: `${lang === 'es' ? 'Permanencia media' : 'Expected stay'} ${expectedStepsS0} ${lang === 'es' ? 'pasos' : 'steps'}`,
      status: benDesertorPct < baseDesertorPct ? (lang === 'es' ? 'ÓPTIMO' : 'OPTIMAL') : (lang === 'es' ? 'MODERADO' : 'WATCH'),
      statusTone: benDesertorPct < baseDesertorPct ? 'emerald' : 'neutral',
    },
    {
      id: 'discrete',
      route: 'discrete',
      code: '07',
      name: lang === 'es' ? 'Elección Discreta (Logit)' : 'Discrete Choice (Logit)',
      keyMetricLabel: lang === 'es' ? 'Adopción Neta · Status Quo' : 'Net Adoption · Status Quo',
      keyMetricValue: `${adoptionSharePct}% · ${noActivateSharePct}%`,
      baselineCompare: `Top: ${topChoice.name.slice(0, 26)} (${topChoice.probPct}%)`,
      impactNote: `${lang === 'es' ? 'Fricción inicial 4.0/10' : 'Initial friction 4.0/10'}`,
      status: noActivateSharePct >= 22 ? (lang === 'es' ? 'ALERTA' : 'ALERT') : (lang === 'es' ? 'ÓPTIMO' : 'OPTIMAL'),
      statusTone: noActivateSharePct >= 22 ? 'coral' : 'emerald',
    },
    {
      id: 'queueing',
      route: 'queueing',
      code: '08',
      name: lang === 'es' ? 'Teoría de Colas (M/M/c)' : 'Queueing Theory (M/M/c)',
      keyMetricLabel: lang === 'es' ? 'Saturación ρ · Espera Wq' : 'Load ρ · Wait Wq',
      keyMetricValue: `${(qEval.rawRho * 100).toFixed(1)}% · ${(qEval.wqHours * 60).toFixed(0)}m`,
      baselineCompare: `c=${qServers} → ${lang === 'es' ? 'óptimo' : 'optimal'} c=${recommendedServers}`,
      impactNote: `${lang === 'es' ? 'Abandono' : 'Abandon'} ${(qEval.abandonRate * 100).toFixed(1)}%`,
      status: qEval.rawRho >= 0.85 ? (lang === 'es' ? 'ALERTA' : 'ALERT') : (lang === 'es' ? 'ÓPTIMO' : 'OPTIMAL'),
      statusTone: qEval.rawRho >= 0.85 ? 'coral' : 'emerald',
    },
    {
      id: 'bayesian',
      route: 'bayesian',
      code: '09',
      name: lang === 'es' ? 'Bayesiano Jerárquico' : 'Hierarchical Bayesian',
      keyMetricLabel: lang === 'es' ? 'Posterior · IC 95%' : 'Posterior · 95% CrI',
      keyMetricValue: `${postMeanPct}% (${icLowPct}–${icHighPct}%)`,
      baselineCompare: `Prior ${priorMeanPct}% → Campo ${obsMeanPct}% (n=${sampleN})`,
      impactNote: `DE ±${postSdPp} pp · ${lang === 'es' ? 'Peso campo' : 'Field wt'} ${Math.round(alphaBayes * 100)}%`,
      status: postSdPp <= 2.2 ? (lang === 'es' ? 'ÓPTIMO' : 'OPTIMAL') : (lang === 'es' ? 'MODERADO' : 'WATCH'),
      statusTone: postSdPp <= 2.2 ? 'emerald' : 'neutral',
    },
    {
      id: 'ebitda',
      route: 'ebitda',
      code: '10',
      name: lang === 'es' ? 'Bridge de EBITDA & EV' : 'EBITDA Bridge & EV',
      keyMetricLabel: lang === 'es' ? 'EBITDA Año 3 · Δ EV' : 'Yr 3 EBITDA · Δ EV',
      keyMetricValue: `$${targetEbitdaM.toFixed(1)}M · +$${deltaEvM.toFixed(1)}M`,
      baselineCompare: `Base $${baseEbitdaM.toFixed(1)}M (${client.exitMultiple}x)`,
      impactNote: `${lang === 'es' ? 'Aporte retención:' : 'Retention lift:'} +$${retentionImpactM.toFixed(1)}M`,
      status: lang === 'es' ? 'ÓPTIMO' : 'OPTIMAL',
      statusTone: 'emerald',
    },
  ];

  // Dynamic integrated risks
  const risks: CrossModelRisk[] = [];
  if (qEval.rawRho >= 0.82) {
    risks.push({
      title: lang === 'es' ? 'Cuello de Botella Operativo Frena la Adopción' : 'Operational Bottleneck Chokes Adoption',
      modelsInvolved: lang === 'es' ? 'Colas (M/M/c) × Elección Discreta' : 'Queueing × Discrete Choice',
      severity: 'ALTO',
      detail:
        lang === 'es'
          ? `Con saturación ρ=${(qEval.rawRho * 100).toFixed(1)}% y espera media de ${(qEval.wqHours * 60).toFixed(0)} min, la fricción de activación anula parte de la adopción estimada por Logit (${adoptionSharePct}%).`
          : `At ρ=${(qEval.rawRho * 100).toFixed(1)}% utilization and ${(qEval.wqHours * 60).toFixed(0)}m wait, activation friction erodes predicted Logit adoption (${adoptionSharePct}%).`,
      mitigation:
        lang === 'es'
          ? `Escalar capacidad de c=${qServers} a c=${recommendedServers} servidores o automatizar validaciones antes del lanzamiento masivo.`
          : `Scale capacity from c=${qServers} to c=${recommendedServers} or automate validation before launch.`,
    });
  }
  risks.push({
    title: lang === 'es' ? 'Concentración de Deserción en Segmento Crítico' : 'Churn Concentration in Critical Segment',
    modelsInvolved: lang === 'es' ? 'Segmentación × Churn × Cohortes' : 'Segmentation × Churn × Cohorts',
    severity: peakChurnSeg.baseChurnPct >= 28 ? 'ALTO' : 'MEDIO',
    detail:
      lang === 'es'
        ? `El cluster "${peakChurnSeg.name[lang]}" (${peakChurnSeg.sharePct}% de la base) registra ${peakChurnSeg.baseChurnPct}% de churn base en ${client.criticalWindowLabel[lang]}.`
        : `Cluster "${peakChurnSeg.name[lang]}" (${peakChurnSeg.sharePct}% share) shows ${peakChurnSeg.baseChurnPct}% baseline churn during ${client.criticalWindowLabel[lang]}.`,
    mitigation:
      lang === 'es'
        ? `Priorizar "${topChoice.name}" con activación guiada en el primer trimestre y alertas tempranas por inactividad.`
        : `Prioritize "${topChoice.name}" with guided first-term activation and inactivity triggers.`,
  });
  risks.push({
    title:
      readinessPct < 60
        ? lang === 'es'
          ? 'Calibración Pre-Campo con Incertidumbre Estructural'
          : 'Pre-Field Calibration Uncertainty'
        : lang === 'es'
        ? 'Dispersión de Elasticidad y Costo en Cola P10'
        : 'P10 Elasticity & Cost Downside Dispersion',
    modelsInvolved: lang === 'es' ? 'Bayesiano × Monte Carlo' : 'Bayesian × Monte Carlo',
    severity: readinessPct < 60 || probMetaPct < 70 ? 'ALTO' : 'MEDIO',
    detail:
      lang === 'es'
        ? `Intervalo de credibilidad Bayesiano ${icLowPct}%–${icHighPct}% (DE ±${postSdPp} pp) y madurez de insumos al ${readinessPct}% generan rango VAN desde ${fmtVan(p10VanM)} (P10) hasta ${fmtVan(p90VanM)} (P90).`
        : `Bayesian credible interval ${icLowPct}%–${icHighPct}% (±${postSdPp} pp) and ${readinessPct}% data readiness drive NPV spread from ${fmtVan(p10VanM)} (P10) to ${fmtVan(p90VanM)} (P90).`,
    mitigation:
      lang === 'es'
        ? 'Ejecutar piloto controlado (n≥300) y focus groups para estrechar IC 95% antes de comprometer CAPEX completo.'
        : 'Run controlled pilot (n≥300) and focus groups to narrow 95% CrI prior to full CAPEX.',
  });

  // Value proposals
  const proposals: ValueProposal[] = [
    {
      priority: 'P1',
      title: lang === 'es' ? `Desplegar Ancla de Valor "${topChoice.name}" sin Fricción` : `Launch Frictionless "${topChoice.name}"`,
      modelsChain: 'Elección Discreta × Beneficios × Colas',
      quantifiedImpact:
        lang === 'es'
          ? `+${retLiftPts} pp retención · ROI ${benRoi}x · +$${netBenefitM}M margen neto anual`
          : `+${retLiftPts} pp retention · ${benRoi}x ROI · +$${netBenefitM}M annual net margin`,
      executionPlan:
        lang === 'es'
          ? `Activar enrolamiento 1-clic y dimensionar atención a c=${recommendedServers} para mantener saturación ρ ≤ 78% durante el pico de lanzamiento.`
          : `Enable 1-click enrollment and size support to c=${recommendedServers} to hold ρ ≤ 78% during launch.`,
    },
    {
      priority: 'P2',
      title: lang === 'es' ? 'Blindar Ventana Crítica con Intervención Temprana Markov/XGBoost' : 'Protect Critical Window via Markov/XGBoost Triggers',
      modelsChain: 'Churn × Markov × Cohortes',
      quantifiedImpact:
        lang === 'es'
          ? `Reduce absorción a deserción de ${baseDesertorPct}% → ${benDesertorPct}% y suma +${retainedUsersP50.toLocaleString()} ${mcCfg.unitLabel} retenidos`
          : `Cuts churn absorption from ${baseDesertorPct}% → ${benDesertorPct}% adding +${retainedUsersP50.toLocaleString()} retained users`,
      executionPlan:
        lang === 'es'
          ? `Activar score semanal para el ${atRiskRecordSharePct}% de registros en riesgo alto enfocando tutoría y alivio de cuota en "${peakChurnSeg.name[lang]}".`
          : `Run weekly scoring on the ${atRiskRecordSharePct}% high-risk tier focusing coaching & flex billing on "${peakChurnSeg.name[lang]}".`,
    },
    {
      priority: 'P3',
      title: lang === 'es' ? 'Escalado por Etapas Validado por Bayesiano + Monte Carlo' : 'Staged Rollout Governed by Bayesian + Monte Carlo Gates',
      modelsChain: 'Bayesiano × Monte Carlo × EBITDA Bridge',
      quantifiedImpact:
        lang === 'es'
          ? `VAN P50 ${fmtVan(p50VanM)} (${probPosVanPct.toFixed(0)}% prob. positivo) · Expansión EV +$${deltaEvM.toFixed(1)}M`
          : `NPV P50 ${fmtVan(p50VanM)} (${probPosVanPct.toFixed(0)}% prob. positive) · +$${deltaEvM.toFixed(1)}M EV creation`,
      executionPlan:
        lang === 'es'
          ? `Actualizar priors con encuesta de validación (n=450+) para reducir error posterior a < ±1,5 pp y habilitar la Ola 2 sobre EBITDA de $${targetEbitdaM.toFixed(1)}M.`
          : `Update priors with n=450+ validation survey to reduce posterior SE < ±1.5 pp before Wave 2 scale-up.`,
    },
  ];

  const executiveThesis =
    lang === 'es'
      ? `La integración de los 10 modelos para ${clientShortName} confirma viabilidad económica y estratégica: el programa eleva la retención proyectada a ${ret2030P50.toFixed(1)}% (meta ${mcCfg.targetRetPct}%) con VAN P50 de ${fmtVan(p50VanM)} (${probPosVanPct.toFixed(1)}% de probabilidad positiva) y expansión potencial de +$${deltaEvM.toFixed(1)}M en Valor Empresa. La principal condición de éxito es eliminar el cuello de botella en Colas (ρ actual ${(qEval.rawRho * 100).toFixed(1)}% → objetivo ≤78% con c=${recommendedServers}) y cerrar la brecha de adopción en el segmento "${peakChurnSeg.name.es}".`
      : `Integrating all 10 models for ${clientShortName} confirms economic viability: projected 2030 retention reaches ${ret2030P50.toFixed(1)}% (target ${mcCfg.targetRetPct}%) with P50 NPV of ${fmtVan(p50VanM)} (${probPosVanPct.toFixed(1)}% positive probability) and +$${deltaEvM.toFixed(1)}M potential EV upside. Success hinges on relieving operational queueing load (current ρ ${(qEval.rawRho * 100).toFixed(1)}% → target ≤78% at c=${recommendedServers}) and unlocking adoption in "${peakChurnSeg.name.en}".`;

  return {
    clientShortName,
    isClp,
    readinessPct,
    mc: {
      runs: mcRuns,
      p10VanM,
      p50VanM,
      p90VanM,
      ret2030P50,
      probMetaPct,
      probPosVanPct,
      retainedUsersP50,
      currencyUnit: mcCfg.currencyUnit,
    },
    benefits: {
      activeCount: activeBens.length,
      adoptionPct,
      projectedRetPct,
      retLiftPts,
      enrollLiftPts,
      roi: benRoi,
      netBenefitM,
      annualCostM,
    },
    segmentation: {
      clusterCount: client.segments.length,
      peakChurnName: peakChurnSeg.name[lang],
      peakChurnPct: peakChurnSeg.baseChurnPct,
      lowBelongingName: lowBelongSeg.name[lang],
      lowBelongingScore: lowBelongSeg.belongingScore,
      atRiskRecordSharePct,
    },
    churn: {
      basePermPct: client.baseRetentionPct,
      activeSampleNonChurnPct,
      highRiskUsersPct: atRiskRecordSharePct,
      topDriver: lang === 'es' ? 'tasa_entregas_oportunas / días sin login' : 'timely_deliverables / inactivity_days',
    },
    cohorts: {
      startRetPct: startCohortRet,
      endRetPct: endCohortRet,
      simulatedLiftPts,
      criticalWindow: client.criticalWindowLabel[lang],
    },
    markov: {
      baseDesertorPct,
      benDesertorPct,
      baseGradPct,
      benGradPct,
      expectedStepsS0,
    },
    discrete: {
      topOptionName: topChoice.name,
      topOptionSharePct: topChoice.probPct,
      adoptionSharePct,
      noActivateSharePct,
    },
    queueing: {
      rhoPct: +(qEval.rawRho * 100).toFixed(1),
      wqHours: +qEval.wqHours.toFixed(2),
      abandonPct: +(qEval.abandonRate * 100).toFixed(1),
      servers: qServers,
      recommendedServers,
      monthlyLostCost,
    },
    bayesian: {
      priorMeanPct,
      obsMeanPct,
      postMeanPct,
      icLowPct,
      icHighPct,
      postSdPp,
      sampleN,
      evidenceWeightPct: Math.round(alphaBayes * 100),
    },
    ebitda: {
      baseRevenueM,
      baseEbitdaM,
      targetEbitdaM,
      deltaEvM,
      retentionImpactM,
      multiple: client.exitMultiple,
    },
    matrixRows,
    risks,
    proposals,
    executiveThesis,
  };
}

export function buildGeneralAnalysisMarkdown(report: GeneralSynthesisReport, client: ClientDatasetProfile, lang: Language): string {
  const lines = [
    `# ${lang === 'es' ? 'INFORME EJECUTIVO INTEGRADO · 46 & 2' : 'INTEGRATED EXECUTIVE REPORT · 46 & 2'}`,
    `**${lang === 'es' ? 'Cliente' : 'Client'}:** ${client.clientName}`,
    `**${lang === 'es' ? 'Industria' : 'Industry'}:** ${client.industryLabel[lang]}`,
    `**${lang === 'es' ? 'Madurez de Datos' : 'Data Readiness'}:** ${report.readinessPct}%`,
    '',
    `## ${lang === 'es' ? '1. Tesis Ejecutiva Integrada' : '1. Integrated Executive Thesis'}`,
    report.executiveThesis,
    '',
    `## ${lang === 'es' ? '2. Resultados Consolidados (10 Modelos)' : '2. Consolidated Results (10 Models)'}`,
    `| # | ${lang === 'es' ? 'Modelo' : 'Model'} | ${lang === 'es' ? 'Métrica Clave' : 'Key Metric'} | ${lang === 'es' ? 'Referencia' : 'Baseline'} | ${lang === 'es' ? 'Estado' : 'Status'} |`,
    `|---|---|---|---|---|`,
    ...report.matrixRows.map(
      (r) => `| ${r.code} | ${r.name} | ${r.keyMetricValue} | ${r.baselineCompare} | ${r.status} |`
    ),
    '',
    `## ${lang === 'es' ? '3. Riesgos Sistémicos Cruzados' : '3. Cross-Model Systemic Risks'}`,
    ...report.risks.map((rk) => `- **[${rk.severity}] ${rk.title}** (${rk.modelsInvolved}): ${rk.detail} *${lang === 'es' ? 'Mitigación:' : 'Mitigation:'}* ${rk.mitigation}`),
    '',
    `## ${lang === 'es' ? '4. Propuestas de Valor Priorizadas' : '4. Prioritized Value Proposals'}`,
    ...report.proposals.map((p) => `- **${p.priority} · ${p.title}** (${p.quantifiedImpact}): ${p.executionPlan}`),
  ];
  return lines.join('\n');
}
