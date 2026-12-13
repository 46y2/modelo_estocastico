import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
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
  type AnalysisGroupItem,
  buildAnalysisGroups,
  type ScopeDimensionKey,
} from '../utils/cohortDimensions';
import { postCrmMessage } from '../utils/crmSync';

interface QueueingPageProps {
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

interface ProcessConfig {
  key: string;
  name: string;
  lambda: number;
  mu: number;
  c: number;
  patience: number;
  abandonCost: number;
  serverCost: number;
}

type QueuePresetKey = 'cuello_botella' | 'autoservicio' | 'refuerzo_c' | 'hibrido_i09';

const QUEUE_PRESETS: Record<
  QueuePresetKey,
  { multLambda: number; multMu: number; addC: number }
> = {
  cuello_botella: { multLambda: 1.15, multMu: 0.95, addC: 0 },
  autoservicio: { multLambda: 0.68, multMu: 1.25, addC: 0 },
  refuerzo_c: { multLambda: 1.0, multMu: 1.0, addC: 3 },
  hibrido_i09: { multLambda: 0.78, multMu: 1.2, addC: 2 },
};

function evaluateQueue(lambda: number, mu: number, c: number, patienceHrs: number) {
  const cap = Math.max(0.001, c * mu);
  const rawRho = lambda / cap;
  const effectiveRho = Math.min(0.995, rawRho);

  const a = lambda / mu;
  let erlangC = 0;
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
  } else {
    erlangC = 1.0;
  }

  // Smoothly bounded M/M/c + reneging wait time (continuous across rho -> 1)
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
      : Math.min(0.75, (wqHours / Math.max(0.5, patienceHrs)) * 0.24 * Math.pow(effectiveRho, 1.4));

  const lq = lambda * (1 - abandonRate) * wqHours;

  return {
    capacity: cap,
    rawRho,
    effectiveRho,
    wqHours,
    abandonRate,
    lq,
  };
}

export function QueueingPage({
  lang,
  theme,
  activeClient,
  records,
  onCalibrateFromRecords,
  onOpenGeneralReport,
}: QueueingPageProps) {
  const isIplacex = activeClient.id === 'iplacex-edu';
  const isClp = activeClient.currency === 'CLP';

  const processCatalog = useMemo<Record<string, ProcessConfig>>(() => {
    if (isIplacex) {
      const iplacexCatalog: Record<string, ProcessConfig> = {
        beneficios: {
          key: 'beneficios',
          name:
            lang === 'es'
              ? 'Activación y Consulta de Beneficios (I09)'
              : 'Benefit Activation & Support (I09)',
          lambda: 85,
          mu: 18,
          c: 5,
          patience: 6.0,
          abandonCost: 120000,
          serverCost: 850000,
        },
        matricula: {
          key: 'matricula',
          name:
            lang === 'es'
              ? 'Admisión, Matrícula y Convalidación'
              : 'Admissions, Enrollment & Credit Transfer',
          lambda: 120,
          mu: 15,
          c: 9,
          patience: 4.0,
          abandonCost: 220000,
          serverCost: 950000,
        },
        finanzas: {
          key: 'finanzas',
          name:
            lang === 'es'
              ? 'Cobranza, Cuotas y Repactación'
              : 'Billing, Installments & Restructuring',
          lambda: 70,
          mu: 12,
          c: 6,
          patience: 8.0,
          abandonCost: 165000,
          serverCost: 900000,
        },
        soporte_lms: {
          key: 'soporte_lms',
          name:
            lang === 'es'
              ? 'Mesa de Ayuda LMS / Tutoría Académica'
              : 'LMS Helpdesk / Academic Tutoring',
          lambda: 140,
          mu: 22,
          c: 7,
          patience: 3.5,
          abandonCost: 95000,
          serverCost: 750000,
        },
      };
      return iplacexCatalog;
    }

    const baseCost = isClp ? 120000 : Math.max(25, Math.round(activeClient.annualArpuUsd * 0.5));
    const srvCost = isClp ? 850000 : 1200;
    const scaleL = Math.max(35, Math.min(220, Math.round(activeClient.activeUsers / 500)));

    const clientCatalog: Record<string, ProcessConfig> = {
      beneficios: {
        key: 'beneficios',
        name:
          lang === 'es'
            ? `Activación Programa Beneficios (${activeClient.industryLabel.es})`
            : `Benefit Program Activation (${activeClient.industryLabel.en})`,
        lambda: Math.max(45, scaleL),
        mu: 18,
        c: Math.max(3, Math.round(scaleL / 17)),
        patience: 5.0,
        abandonCost: baseCost,
        serverCost: srvCost,
      },
      alta: {
        key: 'alta',
        name:
          lang === 'es'
            ? 'Onboarding / Validación de Acceso'
            : 'Onboarding & Access Validation',
        lambda: Math.max(60, Math.round(scaleL * 1.25)),
        mu: 15,
        c: Math.max(4, Math.round((scaleL * 1.25) / 14)),
        patience: 3.5,
        abandonCost: Math.round(baseCost * 1.4),
        serverCost: Math.round(srvCost * 1.1),
      },
      soporte: {
        key: 'soporte',
        name:
          lang === 'es'
            ? 'Atención Post-Venta / Renovación'
            : 'Post-Sale Care & Renewal Queue',
        lambda: Math.max(40, Math.round(scaleL * 0.85)),
        mu: 14,
        c: Math.max(3, Math.round((scaleL * 0.85) / 13)),
        patience: 6.5,
        abandonCost: baseCost,
        serverCost: srvCost,
      },
    };
    return clientCatalog;
  }, [isIplacex, isClp, activeClient, lang]);

  const [processKey, setProcessKey] = useState<string>('beneficios');
  const [scopeDim, setScopeDim] = useState<ScopeDimensionKey>('all');
  const [scopeGroupId, setScopeGroupId] = useState<string>('ALL');
  const [activePreset, setActivePreset] = useState<QueuePresetKey>('cuello_botella');
  const [lambda, setLambda] = useState<number>(85);
  const [mu, setMu] = useState<number>(18);
  const [servers, setServers] = useState<number>(5);
  const [patience, setPatience] = useState<number>(6.0);
  const [abandonCost, setAbandonCost] = useState<number>(120000);
  const [serverCost, setServerCost] = useState<number>(850000);
  const [hoverLoadIdx, setHoverLoadIdx] = useState<number | null>(null);
  const [crmStatusMsg, setCrmStatusMsg] = useState<string>('');
  const [crmTimestamp, setCrmTimestamp] = useState<string>('');
  const [toastMsg, setToastMsg] = useState<string>('');

  const scopeGroups = useMemo<AnalysisGroupItem[]>(() => {
    if (scopeDim === 'all') return [];
    return buildAnalysisGroups(activeClient, records, scopeDim, lang);
  }, [scopeDim, activeClient, records, lang]);

  const selectedScopeGroup = useMemo(() => {
    if (scopeDim === 'all' || scopeGroupId === 'ALL') return null;
    return scopeGroups.find((g) => g.id === scopeGroupId) || null;
  }, [scopeDim, scopeGroupId, scopeGroups]);

  const applyProcessAndScope = (proc: ProcessConfig, group: AnalysisGroupItem | null) => {
    if (!group) {
      setLambda(proc.lambda);
      setMu(proc.mu);
      setServers(proc.c);
      setPatience(proc.patience);
      setAbandonCost(proc.abandonCost);
      setServerCost(proc.serverCost);
      return;
    }
    const share = Math.max(0.08, group.sharePct / 100);
    const baseChurn = Math.max(10, 100 - activeClient.baseRetentionPct);
    const riskMult = Math.max(0.7, Math.min(1.45, group.baseChurnPct / baseChurn));
    const arpuRatio = group.arpuAnnual / Math.max(1, activeClient.annualArpuUsd);
    const patienceMult = 0.72 + (group.engagementScore / 100) * 0.45;

    setLambda(Math.max(15, Math.min(260, Math.round(proc.lambda * share * riskMult))));
    setMu(proc.mu);
    setServers(Math.max(1, Math.min(25, Math.round(proc.c * Math.max(0.22, share)))));
    setPatience(Math.max(1.0, Math.min(48, +(proc.patience * patienceMult).toFixed(1))));
    setAbandonCost(Math.max(isClp ? 20000 : 10, Math.round(proc.abandonCost * arpuRatio)));
    setServerCost(proc.serverCost);
  };

  const lastInitializedClientRef = useRef<ClientDatasetProfile | null>(null);

  useEffect(() => {
    if (lastInitializedClientRef.current === activeClient) return;
    lastInitializedClientRef.current = activeClient;
    const first = processCatalog['beneficios'] || Object.values(processCatalog)[0];
    const imp = activeClient.importedModels?.queueing;
    setScopeDim('all');
    setScopeGroupId('ALL');
    setProcessKey(first.key);
    setActivePreset('cuello_botella');
    setLambda(imp?.arrival_rate_lambda_hr ?? first.lambda);
    setMu(imp?.service_rate_mu_hr ?? first.mu);
    setServers(imp?.servers_c ?? first.c);
    setPatience(imp?.patience_threshold_hrs ?? first.patience);
    setAbandonCost(imp?.abandonCost ?? first.abandonCost);
    setServerCost(imp?.serverCostMonthly ?? first.serverCost);
    setCrmStatusMsg('');
    setCrmTimestamp('');
  }, [activeClient, processCatalog]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2400);
  };

  const fmtCurrency = (val: number) =>
    isClp ? `$${Math.round(val).toLocaleString('es-CL')}` : `$${Math.round(val).toLocaleString('en-US')}`;

  const handleSelectProcess = (key: string) => {
    setProcessKey(key);
    const p = processCatalog[key];
    if (!p) return;
    applyProcessAndScope(p, selectedScopeGroup);
  };

  const handleScopeChange = (nextDim: ScopeDimensionKey, nextGroup: AnalysisGroupItem | null) => {
    setScopeDim(nextDim);
    setScopeGroupId(nextGroup ? nextGroup.id : 'ALL');
    const p = processCatalog[processKey] || Object.values(processCatalog)[0];
    if (p) applyProcessAndScope(p, nextGroup);
  };

  const handleSelectPreset = (key: QueuePresetKey) => {
    setActivePreset(key);
    const preset = QUEUE_PRESETS[key];
    const baseProc = processCatalog[processKey] || Object.values(processCatalog)[0];
    const share = selectedScopeGroup ? Math.max(0.08, selectedScopeGroup.sharePct / 100) : 1;
    const baseChurn = Math.max(10, 100 - activeClient.baseRetentionPct);
    const riskMult = selectedScopeGroup
      ? Math.max(0.7, Math.min(1.45, selectedScopeGroup.baseChurnPct / baseChurn))
      : 1;
    const baseLambda = baseProc.lambda * share * riskMult;
    const baseC = selectedScopeGroup ? Math.max(1, Math.round(baseProc.c * Math.max(0.22, share))) : baseProc.c;

    setLambda(Math.max(15, Math.min(260, Math.round(baseLambda * preset.multLambda))));
    setMu(Math.max(5, Math.min(80, Math.round(baseProc.mu * preset.multMu))));
    setServers(Math.max(1, Math.min(25, baseC + preset.addC)));
  };

  const handleReset = () => {
    const p = processCatalog['beneficios'] || Object.values(processCatalog)[0];
    setScopeDim('all');
    setScopeGroupId('ALL');
    setProcessKey(p.key);
    setActivePreset('cuello_botella');
    setLambda(p.lambda);
    setMu(p.mu);
    setServers(p.c);
    setPatience(p.patience);
    setAbandonCost(p.abandonCost);
    setServerCost(p.serverCost);
    showToast(
      lang === 'es' ? 'Parámetros de Teoría de Colas restablecidos' : 'Queueing parameters reset'
    );
  };

  const qMetrics = useMemo(() => {
    const cur = evaluateQueue(lambda, mu, servers, patience);
    const dailyArrivals = lambda * 8;
    const dailyLost = dailyArrivals * cur.abandonRate;
    const monthlyLostCost = dailyLost * 22 * abandonCost;
    const monthlyServerCost = servers * serverCost;

    const stressed = evaluateQueue(lambda * 1.15, mu, Math.max(1, servers - 1), patience);
    const stressedLostCost =
      lambda * 1.15 * 8 * stressed.abandonRate * 22 * abandonCost +
      Math.max(1, servers - 1) * serverCost;
    const netMonthlyVsStress = stressedLostCost - (monthlyLostCost + monthlyServerCost);

    const loadSteps = [0.5, 0.65, 0.75, 0.85, 0.92, 0.98, 1.05, 1.15];
    const waitCurve = loadSteps.map((m) => ({
      capPct: Math.round(m * 100),
      wq: +evaluateQueue(cur.capacity * m, mu, servers, patience).wqHours.toFixed(2),
    }));

    const cRange: number[] = [];
    for (let offset = -2; offset <= 3; offset++) {
      const val = Math.max(1, servers + offset);
      if (!cRange.includes(val)) cRange.push(val);
    }
    const serverSensitivity = cRange.map((cVal) => {
      const ev = evaluateQueue(lambda, mu, cVal, patience);
      return {
        cVal,
        wq: +ev.wqHours.toFixed(2),
        abandonPct: +(ev.abandonRate * 100).toFixed(1),
      };
    });

    const tableCandidates = Array.from(
      new Set([
        Math.max(1, servers - 2),
        Math.max(1, servers - 1),
        servers,
        servers + 2,
        servers + 4,
      ])
    ).sort((a, b) => a - b);

    const capacityRows = tableCandidates.map((cVal) => {
      const res = evaluateQueue(lambda, mu, cVal, patience);
      const dLost = lambda * 8 * res.abandonRate;
      const mLostCost = dLost * 22 * abandonCost;
      const mOpCost = cVal * serverCost;
      return {
        cVal,
        isCurrent: cVal === servers,
        rhoPct: res.rawRho * 100,
        wqHours: res.wqHours,
        abandonPct: res.abandonRate * 100,
        totalMonthly: mLostCost + mOpCost,
      };
    });

    return {
      cur,
      dailyLost,
      monthlyLostCost,
      monthlyServerCost,
      netMonthlyVsStress,
      waitCurve,
      serverSensitivity,
      capacityRows,
    };
  }, [lambda, mu, servers, patience, abandonCost, serverCost]);

  const capAccessors = useMemo(
    () => ({
      cVal: (r: (typeof qMetrics.capacityRows)[number]) => r.cVal,
      rhoPct: (r: (typeof qMetrics.capacityRows)[number]) => r.rhoPct,
      wqHours: (r: (typeof qMetrics.capacityRows)[number]) => r.wqHours,
      abandonPct: (r: (typeof qMetrics.capacityRows)[number]) => r.abandonPct,
      totalMonthly: (r: (typeof qMetrics.capacityRows)[number]) => r.totalMonthly,
    }),
    []
  );
  const { sortedItems: sortedCapRows, sort: capSort } = useTableSort(
    qMetrics.capacityRows,
    capAccessors,
    `${activeClient.id}-${processKey}`
  );
  const capPag = useTablePagination(
    sortedCapRows,
    5,
    `${activeClient.id}-${processKey}-${capSort.key}-${capSort.dir}`
  );

  const latestCrmPayload = useMemo(
    () => ({
      module: 'predictive_models',
      model_type: 'queueing_theory_mmc_reneging',
      client: activeClient.clientName.split('·')[0].split('—')[0].trim(),
      initiative: isIplacex ? 'I09_PDEI_2027_2030' : activeClient.id.toUpperCase(),
      inputs: {
        process: processKey,
        scope_dimension: scopeDim,
        scope_group: selectedScopeGroup?.name || 'Base Completa (100%)',
        arrival_rate_lambda_hr: lambda,
        service_rate_mu_hr: mu,
        servers_c: servers,
        patience_threshold_hrs: patience,
        abandon_cost: abandonCost,
        monthly_server_cost: serverCost,
      },
      outputs: {
        utilization_rho_pct: +(qMetrics.cur.rawRho * 100).toFixed(2),
        capacity_cases_hr: +qMetrics.cur.capacity.toFixed(2),
        mean_wait_wq_hrs: +qMetrics.cur.wqHours.toFixed(2),
        mean_queue_length_lq: +qMetrics.cur.lq.toFixed(2),
        abandon_rate_pct: +(qMetrics.cur.abandonRate * 100).toFixed(2),
        estimated_daily_abandoned_cases: +qMetrics.dailyLost.toFixed(1),
        monthly_server_cost: Math.round(qMetrics.monthlyServerCost),
        monthly_abandon_cost: Math.round(qMetrics.monthlyLostCost),
        net_monthly_impact_vs_stress: Math.round(qMetrics.netMonthlyVsStress),
      },
    }),
    [
      activeClient.clientName,
      activeClient.id,
      isIplacex,
      processKey,
      scopeDim,
      selectedScopeGroup,
      lambda,
      mu,
      servers,
      patience,
      abandonCost,
      serverCost,
      qMetrics,
    ]
  );

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(latestCrmPayload, null, 2));
      showToast(lang === 'es' ? 'JSON de Teoría de Colas copiado' : 'Queueing JSON copied');
    } catch {
      showToast(lang === 'es' ? 'Copia el JSON desde el panel inferior' : 'Copy JSON from bottom panel');
    }
  };

  const handleSendCrm = () => {
    postCrmMessage('46Y2_PREDICTIVE_MODEL_RESULT', latestCrmPayload);
    window.dispatchEvent(new CustomEvent('queueingModelResult', { detail: latestCrmPayload }));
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
            if (typeof parsed.inputs.arrival_rate_lambda_hr === 'number') {
              setLambda(parsed.inputs.arrival_rate_lambda_hr);
            }
            if (typeof parsed.inputs.service_rate_mu_hr === 'number') {
              setMu(parsed.inputs.service_rate_mu_hr);
            }
            if (typeof parsed.inputs.servers_c === 'number') setServers(parsed.inputs.servers_c);
            if (typeof parsed.inputs.patience_threshold_hrs === 'number') {
              setPatience(parsed.inputs.patience_threshold_hrs);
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
  const emeraldColor = isLight ? '#059669' : '#4FD1A5';
  const amberColor = isLight ? '#D97706' : '#F5B942';
  const neutralBarColor = isLight ? '#1D4B61' : 'rgba(255, 255, 255, 0.85)';

  // Chart 1 (Wait curve SVG geometry)
  const wW = 540;
  const wH = 250;
  const wPadL = 46;
  const wPadR = 18;
  const wPadT = 18;
  const wPadB = 30;
  const wPlotW = wW - wPadL - wPadR;
  const wPlotH = wH - wPadT - wPadB;
  const maxWqAxis = Math.max(4, Math.ceil(Math.max(...qMetrics.waitCurve.map((p) => p.wq)) * 1.15));
  const getWX = (idx: number) =>
    wPadL + (idx / Math.max(1, qMetrics.waitCurve.length - 1)) * wPlotW;
  const getWY = (val: number) => wPadT + wPlotH - (val / maxWqAxis) * wPlotH;

  const waitPathD = qMetrics.waitCurve
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${getWX(i).toFixed(1)} ${getWY(p.wq).toFixed(1)}`)
    .join(' ');
  const waitAreaD = `${waitPathD} L ${getWX(qMetrics.waitCurve.length - 1).toFixed(1)} ${
    wPadT + wPlotH
  } L ${getWX(0).toFixed(1)} ${wPadT + wPlotH} Z`;

  // Chart 2 (Server Sensitivity SVG geometry)
  const maxSensWq = Math.max(
    4,
    Math.ceil(Math.max(...qMetrics.serverSensitivity.map((s) => s.wq)) * 1.15)
  );
  const maxSensAb = Math.max(
    25,
    Math.ceil(Math.max(...qMetrics.serverSensitivity.map((s) => s.abandonPct)) * 1.15)
  );

  const presetButtons: { key: QueuePresetKey; label: string }[] = [
    {
      key: 'cuello_botella',
      label: lang === 'es' ? 'Cuello de Botella (Peak)' : 'Peak Bottleneck',
    },
    {
      key: 'autoservicio',
      label: lang === 'es' ? 'Autoservicio + Bots' : 'Self-Service + Bots',
    },
    {
      key: 'refuerzo_c',
      label: lang === 'es' ? 'Refuerzo Agentes (c)' : 'Agent Boost (+c)',
    },
    {
      key: 'hibrido_i09',
      label: isIplacex
        ? lang === 'es'
          ? 'Modelo Híbrido I09'
          : 'Hybrid Model I09'
        : lang === 'es'
        ? 'Modelo Híbrido Óptimo'
        : 'Optimal Hybrid',
    },
  ];

  const rhoPct = qMetrics.cur.rawRho * 100;
  const rhoColor =
    qMetrics.cur.rawRho > 0.95 ? 'var(--coral)' : qMetrics.cur.rawRho > 0.82 ? amberColor : emeraldColor;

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
        eyebrow="MODELO 08 · QUEUEING THEORY · ERLANG-C M/M/c + RENEGING"
        title={`${lang === 'es' ? 'TEORÍA DE COLAS Y PROCESOS' : 'QUEUEING THEORY & OPERATIONS'} · ${activeClient.clientName.split('·')[0].split('—')[0].trim()}`}
        description={
          lang === 'es'
            ? `Simulación M/M/c y dinámica de espera para activación de beneficios, matrícula, cobranzas y soporte · Mide saturación ρ, espera Wq y abandono por impaciencia · Muestra N=${records.length}.`
            : `M/M/c queueing & reneging simulator for benefit activation, onboarding, billing & support · Measures utilization ρ, wait Wq, and abandonment · Sample N=${records.length}.`
        }
        actions={
          <>
            <label className="btn-outline" style={{ cursor: 'pointer' }}>
              {lang === 'es' ? 'Cargar CSV / JSON' : 'Load CSV / JSON'}
              <input type="file" accept=".csv,.json" onChange={handleFileUpload} style={{ display: 'none' }} />
            </label>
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

      {/* MAIN ASYMMETRIC GRID */}
      <ScopeFilterBar
        lang={lang}
        activeClient={activeClient}
        records={records}
        scopeDim={scopeDim}
        scopeGroupId={scopeGroupId}
        onChangeScope={handleScopeChange}
      />

      <div className="model-asymmetric-grid">
        {/* LEFT PARAMETER PANEL */}
        <aside className="hud-panel">
          <div className="hud-title">
            <span>
              <strong style={{ color: 'var(--coral)', marginRight: '0.45rem' }}>01</strong>
              {lang === 'es' ? 'FLUJO, CAPACIDAD Y COLAS' : 'FLOW, CAPACITY & QUEUES'}
            </span>
            <span>M/M/c + RENEGING</span>
          </div>

          <div className="form-field">
            <label htmlFor="q-process-select">
              {lang === 'es' ? 'Proceso Crítico de Atención' : 'Critical Service Process'}
            </label>
            <select
              id="q-process-select"
              value={processKey}
              onChange={(e) => handleSelectProcess(e.target.value)}
            >
              {Object.values(processCatalog).map((proc) => (
                <option key={proc.key} value={proc.key}>
                  {proc.name}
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
              {lang === 'es' ? 'CONFIGURACIÓN OPERATIVA' : 'OPERATIONAL CONFIG'}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
              {presetButtons.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  className={`benefit-card ${activePreset === p.key ? 'selected' : ''}`}
                  style={{ padding: '0.55rem 0.65rem', fontSize: '0.7rem', fontWeight: 700 }}
                  onClick={() => handleSelectPreset(p.key)}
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
                {lang === 'es' ? 'Tasa de Llegadas λ (casos/h)' : 'Arrival Rate λ (cases/hr)'}
              </span>
              <span className="slider-badge">{lambda} /h</span>
            </div>
            <input
              type="range"
              min={15}
              max={260}
              step={5}
              value={lambda}
              onChange={(e) => setLambda(Number(e.target.value))}
            />
          </div>

          <div className="slider-block">
            <div className="slider-header">
              <span className="slider-title" style={{ fontSize: '0.8rem' }}>
                {lang === 'es' ? 'Tasa Servicio / Agente μ (casos/h)' : 'Service Rate / Server μ (cases/hr)'}
              </span>
              <span className="slider-badge">{mu} /h</span>
            </div>
            <input
              type="range"
              min={5}
              max={80}
              step={1}
              value={mu}
              onChange={(e) => setMu(Number(e.target.value))}
            />
          </div>

          <div className="slider-block">
            <div className="slider-header">
              <span className="slider-title" style={{ fontSize: '0.8rem' }}>
                {lang === 'es' ? 'Servidores / Canales Activos (c)' : 'Active Servers / Channels (c)'}
              </span>
              <span className="slider-badge">{servers}</span>
            </div>
            <input
              type="range"
              min={1}
              max={25}
              step={1}
              value={servers}
              onChange={(e) => setServers(Number(e.target.value))}
            />
          </div>

          <div className="slider-block">
            <div className="slider-header">
              <span className="slider-title" style={{ fontSize: '0.8rem' }}>
                {lang === 'es' ? 'Tolerancia Máxima Espera (horas)' : 'Max Wait Tolerance (hours)'}
              </span>
              <span className="slider-badge">{patience.toFixed(1)} h</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={48}
              step={0.5}
              value={patience}
              onChange={(e) => setPatience(Number(e.target.value))}
            />
          </div>

          <div className="slider-block">
            <div className="slider-header">
              <span className="slider-title" style={{ fontSize: '0.8rem' }}>
                {lang === 'es' ? 'Costo por Caso Abandonado ($)' : 'Abandoned Case Cost ($)'}
              </span>
              <span className="slider-badge">{fmtCurrency(abandonCost)}</span>
            </div>
            <input
              type="range"
              min={isClp ? 20000 : 10}
              max={isClp ? 350000 : 400}
              step={isClp ? 5000 : 5}
              value={abandonCost}
              onChange={(e) => setAbandonCost(Number(e.target.value))}
            />
          </div>

          <div className="slider-block" style={{ marginBottom: '0.75rem' }}>
            <div className="slider-header">
              <span className="slider-title" style={{ fontSize: '0.8rem' }}>
                {lang === 'es' ? 'Costo Mensual por Servidor ($)' : 'Monthly Cost / Server ($)'}
              </span>
              <span className="slider-badge">{fmtCurrency(serverCost)}</span>
            </div>
            <input
              type="range"
              min={isClp ? 150000 : 200}
              max={isClp ? 3000000 : 8000}
              step={isClp ? 50000 : 100}
              value={serverCost}
              onChange={(e) => setServerCost(Number(e.target.value))}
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
            <strong style={{ color: 'var(--text-white)' }}>ρ = λ / (c·μ): </strong>
            {lang === 'es'
              ? 'Cuando ρ → 1 o supera 100%, la cola crece exponencialmente y dispara el abandono por impaciencia.'
              : 'As ρ approaches or exceeds 100%, queue wait explodes and accelerates reneging abandonment.'}
          </div>
        </aside>

        {/* RIGHT ANALYTICAL WORKSPACE */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* 4 KPI CARDS */}
          <div className="model-kpis-row" style={{ marginBottom: 0 }}>
            <div className="kpi-tile coral-tile">
              <div className="kpi-tile-lbl">
                01 // {lang === 'es' ? 'UTILIZACIÓN SISTEMA (ρ)' : 'SYSTEM UTILIZATION (ρ)'}
              </div>
              <div className="kpi-tile-val" style={{ color: rhoColor }}>
                {rhoPct.toFixed(1)}%
              </div>
              <div className="kpi-tile-sub">
                {lang === 'es' ? 'Capacidad:' : 'Capacity:'} {qMetrics.cur.capacity.toFixed(0)}/h vs {lambda}/h
              </div>
            </div>

            <div className="kpi-tile coral-tile">
              <div className="kpi-tile-lbl">
                02 // {lang === 'es' ? 'ESPERA MEDIA EN COLA (Wq)' : 'MEAN QUEUE WAIT (Wq)'}
              </div>
              <div className="kpi-tile-val">{qMetrics.cur.wqHours.toFixed(2)} h</div>
              <div className="kpi-tile-sub">
                Lq: {qMetrics.cur.lq.toFixed(1)} {lang === 'es' ? 'casos' : 'cases'} ({lang === 'es' ? 'tol.' : 'tol.'}{' '}
                {patience.toFixed(1)}h)
              </div>
            </div>

            <div className="kpi-tile">
              <div className="kpi-tile-lbl">
                03 // {lang === 'es' ? 'TASA ABANDONO POR ESPERA' : 'WAIT ABANDONMENT RATE'}
              </div>
              <div className="kpi-tile-val">{(qMetrics.cur.abandonRate * 100).toFixed(1)}%</div>
              <div className="kpi-tile-sub">
                {lang === 'es' ? 'Pérdida:' : 'Loss:'}{' '}
                <strong style={{ color: 'var(--coral)' }}>
                  {qMetrics.dailyLost.toFixed(1)} {lang === 'es' ? 'casos/día' : 'cases/day'}
                </strong>
              </div>
            </div>

            <div className="kpi-tile ice-tile">
              <div className="kpi-tile-lbl">
                04 // {lang === 'es' ? 'IMPACTO NETO MENSUAL' : 'NET MONTHLY IMPACT'}
              </div>
              <div className="kpi-tile-val" style={{ fontSize: '1.28rem' }}>
                {fmtCurrency(qMetrics.netMonthlyVsStress)}
              </div>
              <div className="kpi-tile-sub">
                Op: {fmtCurrency(qMetrics.monthlyServerCost)} ·{' '}
                <strong style={{ color: qMetrics.netMonthlyVsStress >= 0 ? emeraldColor : 'var(--coral)' }}>
                  {qMetrics.netMonthlyVsStress >= 0
                    ? lang === 'es'
                      ? 'Ahorro neto'
                      : 'Net savings'
                    : lang === 'es'
                    ? 'Sobrecosto'
                    : 'Overcost'}
                </strong>
              </div>
            </div>
          </div>

          {/* CHARTS ROW */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
              gap: '1.25rem',
            }}
          >
            {/* 02 WAIT CURVE VS LOAD */}
            <ExpandableCard
              lang={lang}
              className="col-span-12 lg:col-span-7"
              modalTitle={lang === 'es' ? 'Espera Media Wq según Carga (ρ)' : 'Mean Wait Wq vs Load (ρ)'}
              title={
                <>
                  <strong style={{ color: 'var(--coral)', marginRight: '0.4rem' }}>02</strong>
                  {lang === 'es' ? 'ESPERA MEDIA Wq SEGÚN CARGA (ρ)' : 'MEAN WAIT Wq VS LOAD (ρ)'}
                </>
              }
              badge={lang === 'es' ? 'NO LINEALIDAD' : 'CONGESTION CURVE'}
            >
              <div style={{ position: 'relative' }}>
                <svg
                  viewBox={`0 0 ${wW} ${wH}`}
                  style={{ width: '100%', height: '250px', display: 'block' }}
                  onMouseLeave={() => setHoverLoadIdx(null)}
                >
                  {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                    const tickVal = +(frac * maxWqAxis).toFixed(1);
                    const y = getWY(tickVal);
                    return (
                      <g key={frac}>
                        <line x1={wPadL} y1={y} x2={wW - wPadR} y2={y} stroke={svgGrid} strokeWidth="1" />
                        <text x={wPadL - 6} y={y + 3} textAnchor="end" fill={svgMuted} fontFamily="JetBrains Mono" fontSize="9">
                          {tickVal}h
                        </text>
                      </g>
                    );
                  })}

                  {qMetrics.waitCurve.map((pt, i) => (
                    <text
                      key={pt.capPct}
                      x={getWX(i)}
                      y={wH - 9}
                      textAnchor="middle"
                      fill={svgMuted}
                      fontFamily="JetBrains Mono"
                      fontSize="9"
                    >
                      {pt.capPct}%
                    </text>
                  ))}

                  <path d={waitAreaD} fill="rgba(255, 75, 62, 0.14)" />
                  <path d={waitPathD} fill="none" stroke="#FF4B3E" strokeWidth="2.5" strokeLinecap="round" />

                  {qMetrics.waitCurve.map((pt, i) => (
                    <g key={pt.capPct}>
                      <circle
                        cx={getWX(i)}
                        cy={getWY(pt.wq)}
                        r={hoverLoadIdx === i ? 5 : 3.5}
                        fill={hoverLoadIdx === i ? '#FFFFFF' : '#FF4B3E'}
                        stroke="#FF4B3E"
                        strokeWidth="1.5"
                        style={{ cursor: 'pointer' }}
                        onMouseEnter={() => setHoverLoadIdx(i)}
                      />
                    </g>
                  ))}
                </svg>

                {hoverLoadIdx !== null && qMetrics.waitCurve[hoverLoadIdx] && (
                  <div
                    className="font-mono-tech"
                    style={{
                      position: 'absolute',
                      top: '10px',
                      left: '58px',
                      background: 'var(--bg-tooltip)',
                      border: '1px solid var(--border-strong)',
                      borderRadius: '6px',
                      padding: '0.35rem 0.6rem',
                      fontSize: '0.68rem',
                      color: '#F4F6F8',
                      pointerEvents: 'none',
                    }}
                  >
                    {lang === 'es' ? 'Carga' : 'Load'}{' '}
                    <strong style={{ color: '#FF4B3E' }}>{qMetrics.waitCurve[hoverLoadIdx].capPct}%</strong> · Wq ={' '}
                    <strong>{qMetrics.waitCurve[hoverLoadIdx].wq} h</strong>
                  </div>
                )}
              </div>
            </ExpandableCard>

            {/* 03 SERVER SENSITIVITY CHART */}
            <ExpandableCard
              lang={lang}
              className="col-span-12 lg:col-span-5"
              modalTitle={lang === 'es' ? 'Sensibilidad de Servidores (c)' : 'Server Sensitivity (c)'}
              title={
                <>
                  <strong style={{ color: 'var(--coral)', marginRight: '0.4rem' }}>03</strong>
                  {lang === 'es' ? 'SENSIBILIDAD DE SERVIDORES (c)' : 'SERVER SENSITIVITY (c)'}
                </>
              }
              badge="Wq (h) vs ABANDONO (%)"
            >
              <svg viewBox="0 0 380 238" style={{ width: '100%', height: '228px', display: 'block' }}>
                {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                  const y = 20 + 178 - frac * 178;
                  const lblLeft = (frac * maxSensWq).toFixed(1) + 'h';
                  const lblRight = Math.round(frac * maxSensAb) + '%';
                  return (
                    <g key={frac}>
                      <line x1="38" y1={y} x2="342" y2={y} stroke={svgGrid} strokeWidth="1" />
                      <text x="32" y={y + 3} textAnchor="end" fill={svgMuted} fontFamily="JetBrains Mono" fontSize="8">
                        {lblLeft}
                      </text>
                      <text x="348" y={y + 3} textAnchor="start" fill="var(--coral)" fontFamily="JetBrains Mono" fontSize="8">
                        {lblRight}
                      </text>
                    </g>
                  );
                })}

                {qMetrics.serverSensitivity.map((item, idx) => {
                  const groupW = 304 / qMetrics.serverSensitivity.length;
                  const center = 38 + idx * groupW + groupW / 2;
                  const barW = 14;
                  const wqH = Math.min(178, (item.wq / maxSensWq) * 178);
                  const abH = Math.min(178, (item.abandonPct / maxSensAb) * 178);
                  const isCurrent = item.cVal === servers;
                  return (
                    <g key={item.cVal}>
                      <rect
                        x={center - barW - 2}
                        y={198 - wqH}
                        width={barW}
                        height={wqH}
                        rx="2.5"
                        fill={neutralBarColor}
                      />
                      <rect
                        x={center + 2}
                        y={198 - abH}
                        width={barW}
                        height={abH}
                        rx="2.5"
                        fill="#FF4B3E"
                      />
                      <text
                        x={center}
                        y={216}
                        textAnchor="middle"
                        fill={isCurrent ? '#FF4B3E' : svgMuted}
                        fontFamily="JetBrains Mono"
                        fontSize="9"
                        fontWeight={isCurrent ? '700' : '500'}
                      >
                        c={item.cVal}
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
                  gap: '1.1rem',
                  fontSize: '0.64rem',
                  color: 'var(--text-silver)',
                }}
              >
                <span style={{ color: svgText }}>
                  ■ {lang === 'es' ? 'Espera Wq (horas)' : 'Wait Wq (hrs)'}
                </span>
                <span style={{ color: '#FF4B3E' }}>
                  ■ {lang === 'es' ? 'Abandono por Espera (%)' : 'Abandonment (%)'}
                </span>
              </div>
            </ExpandableCard>
          </div>

          {/* BOTTOM GRID: CAPACITY TABLE + DIAGNOSTICS */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
              gap: '1.25rem',
            }}
          >
            {/* 04 CAPACITY SCENARIOS TABLE */}
            <ExpandableCard
              lang={lang}
              className="col-span-12 lg:col-span-7"
              modalTitle={lang === 'es' ? 'Escenarios de Capacidad (c)' : 'Capacity Scenarios (c)'}
              title={
                <>
                  <strong style={{ color: 'var(--coral)', marginRight: '0.4rem' }}>04</strong>
                  {lang === 'es' ? 'ESCENARIOS DE CAPACIDAD (c)' : 'CAPACITY SCENARIOS (c)'}
                </>
              }
              badge={lang === 'es' ? 'COMPARATIVA OPERATIVA' : 'OPERATIONAL MATRIX'}
            >
              <div className="tech-table-wrap">
                <table className="tech-table">
                  <thead>
                    <tr>
                      <SortableTh sortKey="cVal" sort={capSort}>
                        {lang === 'es' ? 'Servidores (c)' : 'Servers (c)'}
                      </SortableTh>
                      <SortableTh sortKey="rhoPct" sort={capSort} align="right">
                        {lang === 'es' ? 'Utilización ρ' : 'Utilization ρ'}
                      </SortableTh>
                      <SortableTh sortKey="wqHours" sort={capSort} align="right">
                        Wq
                      </SortableTh>
                      <SortableTh sortKey="abandonPct" sort={capSort} align="right">
                        {lang === 'es' ? 'Abandono' : 'Abandon'}
                      </SortableTh>
                      <SortableTh sortKey="totalMonthly" sort={capSort} align="right">
                        {lang === 'es' ? 'Costo Mensual Total' : 'Total Monthly Cost'}
                      </SortableTh>
                    </tr>
                  </thead>
                  <tbody>
                    {capPag.pageItems.map((row) => {
                      const rhoClr =
                        row.rhoPct > 95 ? 'var(--coral)' : row.rhoPct > 82 ? amberColor : emeraldColor;
                      return (
                        <tr
                          key={row.cVal}
                          style={{ background: row.isCurrent ? 'var(--coral-soft)' : 'transparent' }}
                        >
                          <td style={{ fontWeight: 700 }}>
                            {row.cVal}{' '}
                            {row.isCurrent && (
                              <span style={{ color: 'var(--coral)', fontSize: '0.68rem' }}>
                                ({lang === 'es' ? 'Actual' : 'Current'})
                              </span>
                            )}
                          </td>
                          <td className="num-cell" style={{ color: rhoClr, fontWeight: 700 }}>
                            {row.rhoPct.toFixed(1)}%
                          </td>
                          <td className="num-cell">{row.wqHours.toFixed(2)} h</td>
                          <td
                            className="num-cell"
                            style={{
                              color: row.abandonPct > 12 ? 'var(--coral)' : emeraldColor,
                              fontWeight: 700,
                            }}
                          >
                            {row.abandonPct.toFixed(1)}%
                          </td>
                          <td className="num-cell">{fmtCurrency(row.totalMonthly)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <TablePagination
                lang={lang}
                page={capPag.page}
                pageSize={capPag.pageSize}
                totalItems={capPag.totalItems}
                totalPages={capPag.totalPages}
                startIndex={capPag.startIndex}
                endIndex={capPag.endIndex}
                onPageChange={capPag.setPage}
                onPageSizeChange={capPag.setPageSize}
                pageSizeOptions={[5, 10]}
                itemLabel={{ es: 'escenarios', en: 'scenarios' }}
              />
            </ExpandableCard>

            {/* 05 DIAGNOSTICS */}
            <div className="hud-panel col-span-12 lg:col-span-5" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div className="hud-title" style={{ marginBottom: 0 }}>
                <span>
                  <strong style={{ color: 'var(--coral)', marginRight: '0.4rem' }}>05</strong>
                  {lang === 'es' ? 'DIAGNÓSTICO OPERATIVO' : 'OPERATIONAL DIAGNOSTIC'}
                </span>
                <span>BOTTLENECK CHECK</span>
              </div>

              <div
                style={{
                  background: 'var(--bg-inset)',
                  borderLeft: '3px solid var(--coral)',
                  padding: '0.7rem 0.85rem',
                  borderRadius: '0 8px 8px 0',
                  fontSize: '0.76rem',
                  color: 'var(--text-silver)',
                  lineHeight: 1.5,
                }}
              >
                <strong style={{ color: 'var(--text-white)' }}>
                  {lang === 'es' ? 'Estado del proceso: ' : 'Process state: '}
                </strong>
                <strong style={{ color: rhoColor }}>
                  {qMetrics.cur.rawRho >= 1.0
                    ? lang === 'es'
                      ? 'Saturación Crítica (ρ ≥ 100%)'
                      : 'Critical Saturation (ρ ≥ 100%)'
                    : qMetrics.cur.rawRho >= 0.85
                    ? lang === 'es'
                      ? 'Alta Carga / Riesgo de Cola (ρ ≥ 85%)'
                      : 'High Load / Queue Risk (ρ ≥ 85%)'
                    : lang === 'es'
                    ? 'Operación Estable'
                    : 'Stable Operation'}
                </strong>
                . {lang === 'es' ? 'Capacidad nominal:' : 'Nominal capacity:'}{' '}
                <strong style={{ color: 'var(--text-white)' }}>{qMetrics.cur.capacity.toFixed(0)}/h</strong> vs{' '}
                <strong style={{ color: 'var(--text-white)' }}>{lambda}/h</strong>.
              </div>

              <div
                style={{
                  background: 'var(--bg-inset)',
                  borderLeft: '3px solid var(--slate-5)',
                  padding: '0.7rem 0.85rem',
                  borderRadius: '0 8px 8px 0',
                  fontSize: '0.76rem',
                  color: 'var(--text-silver)',
                  lineHeight: 1.5,
                }}
              >
                <strong style={{ color: 'var(--text-white)' }}>
                  {lang === 'es' ? 'Palancas de descompresión: ' : 'Decompression levers: '}
                </strong>
                {lang === 'es'
                  ? '(1) Reducir λ vía autoservicio y bots FAQ; (2) elevar μ con flujos digitales simples; (3) reforzar c en peaks.'
                  : '(1) Reduce λ via self-service; (2) boost μ with automated validation; (3) flex servers c on peak windows.'}
              </div>

              <div
                style={{
                  background: 'var(--bg-inset)',
                  borderLeft: '3px solid var(--slate-5)',
                  padding: '0.7rem 0.85rem',
                  borderRadius: '0 8px 8px 0',
                  fontSize: '0.76rem',
                  color: 'var(--text-silver)',
                  lineHeight: 1.5,
                }}
              >
                <strong style={{ color: 'var(--text-white)' }}>
                  {lang === 'es' ? 'Vínculo con Retención: ' : 'Retention impact: '}
                </strong>
                {lang === 'es'
                  ? 'Demoras en validación de beneficios, repactación o soporte aceleran la deserción temprana antes de activar el valor.'
                  : 'Waiting friction on benefit activation, billing or support triggers early attrition before value realization.'}
              </div>
            </div>
          </div>

          {/* 06 CRM INTEGRATION PAYLOAD */}
          <ExpandableCard
            lang={lang}
            modalTitle={lang === 'es' ? 'Integración CRM / Control de Gestión' : 'CRM / Control Module Integration Payload'}
            title={
              <>
                <strong style={{ color: 'var(--coral)', marginRight: '0.4rem' }}>06</strong>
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
                {lang === 'es' ? 'Contrato:' : 'Contract:'}{' '}
                <strong style={{ color: crmStatusMsg ? emeraldColor : 'var(--coral)' }}>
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
          </ExpandableCard>
        </div>
      </div>

      <SimulationDiagnosis
        lang={lang}
        modelName={lang === 'es' ? 'Teoría de Colas (M/M/c + Reneging)' : 'Queueing Theory (M/M/c + Reneging)'}
        verdictLabel={
          qMetrics.cur.rawRho >= 0.95
            ? lang === 'es'
              ? 'SATURACIÓN CRÍTICA (ρ ≥ 95%)'
              : 'CRITICAL SATURATION (ρ ≥ 95%)'
            : qMetrics.cur.rawRho >= 0.82
            ? lang === 'es'
              ? 'CARGA ELEVADA / RIESGO COLA'
              : 'HIGH LOAD / QUEUE RISK'
            : lang === 'es'
            ? 'OPERACIÓN ESTABLE SLA'
            : 'STABLE SLA OPERATION'
        }
        verdictTone={qMetrics.cur.rawRho >= 0.85 ? 'coral' : 'emerald'}
        executiveSummary={
          lang === 'es'
            ? `El proceso "${processCatalog[processKey]?.name || processKey}"${selectedScopeGroup ? ` filtrado a "${selectedScopeGroup.name}" (${selectedScopeGroup.sharePct}%)` : ''} opera al ${(qMetrics.cur.rawRho * 100).toFixed(1)}% de capacidad nominal (${qMetrics.cur.capacity.toFixed(0)} casos/h vs λ=${lambda}/h), con espera media Wq=${qMetrics.cur.wqHours.toFixed(2)}h y pérdida estimada de ${qMetrics.dailyLost.toFixed(1)} casos diarios por impaciencia.`
            : `Process "${processCatalog[processKey]?.name || processKey}"${selectedScopeGroup ? ` scoped to "${selectedScopeGroup.name}" (${selectedScopeGroup.sharePct}%)` : ''} runs at ${(qMetrics.cur.rawRho * 100).toFixed(1)}% utilization (${qMetrics.cur.capacity.toFixed(0)} cases/h vs λ=${lambda}/h), generating Wq=${qMetrics.cur.wqHours.toFixed(2)}h mean wait and ${qMetrics.dailyLost.toFixed(1)} daily abandoned cases.`
        }
        assumptions={[
          {
            label: lang === 'es' ? 'Alcance Segmento / Cohorte' : 'Segment / Cohort Scope',
            value: selectedScopeGroup
              ? `${selectedScopeGroup.name} (${selectedScopeGroup.sharePct}%)`
              : lang === 'es'
                ? 'Base Completa (100%)'
                : 'Full Base (100%)',
          },
          {
            label: lang === 'es' ? 'Demanda (λ) / Servicio (μ)' : 'Arrival (λ) / Service (μ)',
            value: `${lambda}/h · ${mu}/h`,
          },
          {
            label: lang === 'es' ? 'Servidores Activos (c)' : 'Active Servers (c)',
            value: `${servers} (${qMetrics.cur.capacity.toFixed(0)}/h)`,
          },
          {
            label: lang === 'es' ? 'Paciencia Máxima / Costo' : 'Patience / Abandon Cost',
            value: `${patience.toFixed(1)}h · ${fmtCurrency(abandonCost)}`,
          },
        ]}
        resultsSummary={[
          {
            label: lang === 'es' ? 'Utilización Sistema (ρ)' : 'System Utilization (ρ)',
            value: `${(qMetrics.cur.rawRho * 100).toFixed(1)}%`,
            tone: qMetrics.cur.rawRho >= 0.85 ? 'coral' : 'emerald',
          },
          {
            label: lang === 'es' ? 'Espera Media (Wq) / Cola (Lq)' : 'Mean Wait (Wq) / Queue (Lq)',
            value: `${qMetrics.cur.wqHours.toFixed(2)}h · ${qMetrics.cur.lq.toFixed(1)}`,
          },
          {
            label: lang === 'es' ? 'Tasa de Abandono' : 'Abandonment Rate',
            value: `${(qMetrics.cur.abandonRate * 100).toFixed(1)}% (${qMetrics.dailyLost.toFixed(1)}/d)`,
            tone: qMetrics.cur.abandonRate > 0.12 ? 'coral' : 'neutral',
          },
          {
            label: lang === 'es' ? 'Costo Mensual Abandono' : 'Monthly Abandon Cost',
            value: fmtCurrency(qMetrics.monthlyLostCost),
            tone: qMetrics.monthlyLostCost > qMetrics.monthlyServerCost ? 'coral' : 'emerald',
          },
        ]}
        risks={[
          {
            title:
              lang === 'es'
                ? 'Explosión no lineal de espera cerca de ρ → 95%'
                : 'Non-linear wait explosion as ρ → 95%',
            detail:
              lang === 'es'
                ? `Con ρ actual de ${(qMetrics.cur.rawRho * 100).toFixed(1)}%, un alza estacional de +15% en llegadas colapsa el SLA y destruye conversión antes de activar beneficios.`
                : `At ${(qMetrics.cur.rawRho * 100).toFixed(1)}% utilization, a +15% peak arrival surge breaks SLA and blocks benefit activation.`,
            severity: qMetrics.cur.rawRho >= 0.85 ? 'ALTO' : 'MEDIO',
          },
          {
            title:
              lang === 'es'
                ? 'Fricción en onboarding y repactación de deuda'
                : 'Friction in onboarding & billing restructuring',
            detail:
              lang === 'es'
                ? `Cada caso abandonado representa ${fmtCurrency(abandonCost)} en valor perdido y multiplica la probabilidad de churn en las siguientes 4 semanas.`
                : `Each abandoned case costs ${fmtCurrency(abandonCost)} and elevates 30-day churn hazard.`,
            severity: qMetrics.cur.abandonRate > 0.12 ? 'ALTO' : 'MEDIO',
          },
        ]}
        proposals={[
          {
            action:
              lang === 'es'
                ? 'Deflexión digital λ (-22% a -32% vía autoservicio)'
                : 'Self-service λ deflection (-22% to -32%)',
            impact:
              lang === 'es'
                ? 'Automatizar validación de requisitos y preguntas frecuentes reduce ρ bajo 78% sin ampliar planilla fija.'
                : 'Automated pre-checks lower ρ below 78% without permanent headcount.',
            tag: lang === 'es' ? 'MENOR λ' : 'LOWER λ',
          },
          {
            action:
              lang === 'es'
                ? `Refuerzo elástico de canales (+2 servidores a c=${servers + 2} en ventanas peak)`
                : `Elastic peak capacity (+2 servers to c=${servers + 2})`,
            impact:
              lang === 'es'
                ? 'Elimina la cola crónica en inicios de ciclo donde la tolerancia cae bajo 4 horas.'
                : 'Eliminates chronic start-of-cycle queues where patience drops under 4 hours.',
            tag: lang === 'es' ? 'CAPACIDAD c' : 'CAPACITY c',
          },
        ]}
        onOpenGeneralReport={onOpenGeneralReport}
      />
    </div>
  );
}
