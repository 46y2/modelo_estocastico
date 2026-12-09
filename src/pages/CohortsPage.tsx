import { useEffect, useMemo, useState, type ChangeEvent, type MouseEvent } from 'react';
import {
  type ClientDatasetProfile,
  type Language,
  parseCsvToRecords,
  type SyntheticRecord,
  type ThemeMode,
} from '../data/advisoryData';

interface CohortsPageProps {
  lang: Language;
  theme: ThemeMode;
  activeClient: ClientDatasetProfile;
  records: SyntheticRecord[];
  onCalibrateFromRecords: (rows: SyntheticRecord[]) => void;
}

type DimensionView = 'carrera' | 'edad' | 'nse' | 'familia' | 'trabajo';
type MetricMode = 'retention' | 'churn' | 'active';

interface CohortSensitivity {
  becas: number;
  tutoria: number;
  morosidad: number;
  flexibilidad: number;
}

interface CohortProfileItem {
  id: string;
  name: string;
  profile: string;
  nuevos: number;
  baseM12: number;
  riskFactor: string;
  sensitivity: CohortSensitivity;
}

interface ComputedCohortRow extends CohortProfileItem {
  simCurve: number[];
  baseCurve: number[];
  m12Sim: number;
  m12Base: number;
}

interface HoverCellState {
  visible: boolean;
  x: number;
  y: number;
  cohortName: string;
  monthNum: number;
  retPct: number;
  basePct: number;
  activeCount: number;
  nuevos: number;
  churnPct: number;
  riskFactor: string;
}

const IPLACEX_PROGRAMS: CohortProfileItem[] = [
  {
    id: 'ing_civil',
    name: 'Ing. Civil',
    profile: '18-22 años, C2, Nuclear, No Trabaja',
    nuevos: 342,
    baseM12: 76,
    riskFactor: 'Carga matemática en M3-M5',
    sensitivity: { becas: 0.22, tutoria: 0.35, morosidad: 0.18, flexibilidad: 0.12 },
  },
  {
    id: 'administracion',
    name: 'Administración',
    profile: '23-27 años, C3, Monoparental, Part-Time',
    nuevos: 412,
    baseM12: 67,
    riskFactor: 'Compatibilidad laboral y arancel',
    sensitivity: { becas: 0.36, tutoria: 0.24, morosidad: 0.34, flexibilidad: 0.32 },
  },
  {
    id: 'medicina',
    name: 'Medicina',
    profile: '18-22 años, C1, Nuclear, No Trabaja',
    nuevos: 185,
    baseM12: 88,
    riskFactor: 'Estrés académico en ciclos clínicos',
    sensitivity: { becas: 0.1, tutoria: 0.22, morosidad: 0.08, flexibilidad: 0.06 },
  },
  {
    id: 'psicologia',
    name: 'Psicología',
    profile: '28-35 años, C2, Unipersonal, Full-Time',
    nuevos: 290,
    baseM12: 64,
    riskFactor: 'Sobrecarga jornada laboral completa',
    sensitivity: { becas: 0.25, tutoria: 0.26, morosidad: 0.28, flexibilidad: 0.38 },
  },
  {
    id: 'derecho',
    name: 'Derecho',
    profile: '>35 años, C3, Nuclear, Independiente',
    nuevos: 245,
    baseM12: 59,
    riskFactor: 'Flujo de ingresos variable / tiempo',
    sensitivity: { becas: 0.3, tutoria: 0.32, morosidad: 0.36, flexibilidad: 0.35 },
  },
  {
    id: 'ing_informatica',
    name: 'Ing. Informática',
    profile: '23-27 años, D, Extensa, Full-Time',
    nuevos: 315,
    baseM12: 72,
    riskFactor: 'Inserción laboral temprana sin título',
    sensitivity: { becas: 0.38, tutoria: 0.25, morosidad: 0.32, flexibilidad: 0.42 },
  },
  {
    id: 'educacion',
    name: 'Educación',
    profile: '23-27 años, C2, Monoparental, Part-Time',
    nuevos: 198,
    baseM12: 66,
    riskFactor: 'Responsabilidades de cuidado familiar',
    sensitivity: { becas: 0.34, tutoria: 0.28, morosidad: 0.3, flexibilidad: 0.34 },
  },
  {
    id: 'enfermeria',
    name: 'Enfermería',
    profile: '18-22 años, C3, Nuclear, No Trabaja',
    nuevos: 275,
    baseM12: 75,
    riskFactor: 'Turnos prácticos y financiamiento',
    sensitivity: { becas: 0.36, tutoria: 0.3, morosidad: 0.28, flexibilidad: 0.16 },
  },
  {
    id: 'diseno',
    name: 'Diseño',
    profile: '<20 años, C1, Monoparental, No Trabaja',
    nuevos: 160,
    baseM12: 68,
    riskFactor: 'Vocación inicial y costos materiales',
    sensitivity: { becas: 0.2, tutoria: 0.34, morosidad: 0.18, flexibilidad: 0.22 },
  },
];

function getSecondaryDimensions(lang: Language, retOffset: number): Record<Exclude<DimensionView, 'carrera'>, CohortProfileItem[]> {
  const clampBase = (val: number) => Math.max(35, Math.min(93, Math.round(val + retOffset)));
  return {
    edad: [
      {
        id: 'edad_18_20',
        name: lang === 'es' ? '< 20 años (Recién Egresados)' : '< 20 yrs (Entry Cohort)',
        profile: lang === 'es' ? 'Ingreso directo, alta dependencia familiar' : 'Direct entry, high family support',
        nuevos: 520,
        baseM12: clampBase(75),
        riskFactor: lang === 'es' ? 'Desorientación vocacional en 1er semestre' : 'Early onboarding disorientation',
        sensitivity: { becas: 0.28, tutoria: 0.42, morosidad: 0.2, flexibilidad: 0.12 },
      },
      {
        id: 'edad_21_25',
        name: lang === 'es' ? '21 - 25 años (Transición)' : '21 - 25 yrs (Transition)',
        profile: lang === 'es' ? 'Mix actividad y primer empleo Part-Time' : 'Study/work transition, Part-Time',
        nuevos: 765,
        baseM12: clampBase(73),
        riskFactor: lang === 'es' ? 'Ingreso al mercado laboral parcial' : 'Schedule shift & budget tension',
        sensitivity: { becas: 0.34, tutoria: 0.28, morosidad: 0.3, flexibilidad: 0.28 },
      },
      {
        id: 'edad_26_35',
        name: lang === 'es' ? '26 - 35 años (Adulto Trabajador)' : '26 - 35 yrs (Working Adult)',
        profile: lang === 'es' ? 'Jornada Full-Time, alta exigencia horaria' : 'Full-Time work, tight availability',
        nuevos: 582,
        baseM12: clampBase(68),
        riskFactor: lang === 'es' ? 'Tensión entre jornada laboral y continuidad' : 'Work-life bandwidth saturation',
        sensitivity: { becas: 0.3, tutoria: 0.24, morosidad: 0.35, flexibilidad: 0.44 },
      },
      {
        id: 'edad_35_plus',
        name: lang === 'es' ? '> 35 años (Upskilling / Senior)' : '> 35 yrs (Senior / Upskilling)',
        profile: lang === 'es' ? 'Jefatura de hogar, alta motivación, poco tiempo' : 'Household head, high motivation',
        nuevos: 350,
        baseM12: clampBase(64),
        riskFactor: lang === 'es' ? 'Imprevistos familiares y financieros' : 'Unexpected family or income shocks',
        sensitivity: { becas: 0.26, tutoria: 0.26, morosidad: 0.38, flexibilidad: 0.46 },
      },
    ],
    nse: [
      {
        id: 'nse_c1',
        name: lang === 'es' ? 'Segmento C1 (Ingresos Altos)' : 'Tier C1 (High Income)',
        profile: lang === 'es' ? 'Baja restricción financiera, alto capital cultural' : 'Low price constraint, high retention',
        nuevos: 345,
        baseM12: clampBase(83),
        riskFactor: lang === 'es' ? 'Cambio de proveedor o programa' : 'Competitive switching',
        sensitivity: { becas: 0.08, tutoria: 0.22, morosidad: 0.06, flexibilidad: 0.16 },
      },
      {
        id: 'nse_c2',
        name: lang === 'es' ? 'Segmento C2 (Medio Típico)' : 'Tier C2 (Upper-Middle)',
        profile: lang === 'es' ? 'Financiamiento mixto copago + beneficio' : 'Mixed copay + targeted perks',
        nuevos: 690,
        baseM12: clampBase(75),
        riskFactor: lang === 'es' ? 'Sensibilidad a reajustes de tarifa' : 'Renewal price elasticity',
        sensitivity: { becas: 0.26, tutoria: 0.28, morosidad: 0.22, flexibilidad: 0.25 },
      },
      {
        id: 'nse_c3',
        name: lang === 'es' ? 'Segmento C3 (Medio Bajo)' : 'Tier C3 (Lower-Middle)',
        profile: lang === 'es' ? 'Alta dependencia de descuentos y beneficios' : 'High subsidy & perk sensitivity',
        nuevos: 742,
        baseM12: clampBase(69),
        riskFactor: lang === 'es' ? 'Pérdida de beneficio por fricción de uso' : 'Benefit lapse / delinquency risk',
        sensitivity: { becas: 0.44, tutoria: 0.34, morosidad: 0.36, flexibilidad: 0.3 },
      },
      {
        id: 'nse_d',
        name: lang === 'es' ? 'Segmento D (Vulnerable)' : 'Tier D (Price-Constrained)',
        profile: lang === 'es' ? 'Alta sensibilidad a liquidez y cuotas' : 'Acute liquidity sensitivity',
        nuevos: 440,
        baseM12: clampBase(63),
        riskFactor: lang === 'es' ? 'Urgencia de liquidez y morosidad crítica' : 'Cashflow shocks & critical arrears',
        sensitivity: { becas: 0.52, tutoria: 0.38, morosidad: 0.45, flexibilidad: 0.36 },
      },
    ],
    familia: [
      {
        id: 'fam_nuclear',
        name: lang === 'es' ? 'Familia Nuclear' : 'Nuclear Household',
        profile: lang === 'es' ? 'Red de apoyo estable, menor carga doméstica' : 'Stable support network',
        nuevos: 947,
        baseM12: clampBase(77),
        riskFactor: lang === 'es' ? 'Exigencia en hitos críticos M3-M5' : 'Milestone friction M3-M5',
        sensitivity: { becas: 0.24, tutoria: 0.3, morosidad: 0.2, flexibilidad: 0.2 },
      },
      {
        id: 'fam_monoparental',
        name: lang === 'es' ? 'Familia Monoparental' : 'Single-Parent Household',
        profile: lang === 'es' ? 'Responsabilidad de cuidado y sustento compartido' : 'Caregiving & sole breadwinner',
        nuevos: 610,
        baseM12: clampBase(66),
        riskFactor: lang === 'es' ? 'Carga de cuidado familiar en meses clave' : 'Caregiving time squeeze',
        sensitivity: { becas: 0.4, tutoria: 0.32, morosidad: 0.36, flexibilidad: 0.42 },
      },
      {
        id: 'fam_unipersonal',
        name: lang === 'es' ? 'Hogar Unipersonal' : 'Single Household',
        profile: lang === 'es' ? 'Autonomía total, autofinanciamiento 100%' : '100% self-funded autonomy',
        nuevos: 345,
        baseM12: clampBase(69),
        riskFactor: lang === 'es' ? 'Cese laboral impacta continuidad directa' : 'Employment disruption',
        sensitivity: { becas: 0.32, tutoria: 0.24, morosidad: 0.38, flexibilidad: 0.36 },
      },
      {
        id: 'fam_extensa',
        name: lang === 'es' ? 'Familia Extensa' : 'Extended Household',
        profile: lang === 'es' ? 'Convivencia multigeneracional, apoyo parcial' : 'Multi-generational household',
        nuevos: 315,
        baseM12: clampBase(71),
        riskFactor: lang === 'es' ? 'Espacio y conectividad en hogar' : 'Home bandwidth & environment',
        sensitivity: { becas: 0.36, tutoria: 0.3, morosidad: 0.3, flexibilidad: 0.32 },
      },
    ],
    trabajo: [
      {
        id: 'trab_no',
        name: lang === 'es' ? 'No Trabaja (Dedicación Exclusiva)' : 'Full Dedication (Non-Working)',
        profile: lang === 'es' ? 'Jornada diurna, alta participación' : 'High daytime engagement',
        nuevos: 862,
        baseM12: clampBase(79),
        riskFactor: lang === 'es' ? 'Deserción temprana M2-M4 sin hábito' : 'Early habit drop-off M2-M4',
        sensitivity: { becas: 0.25, tutoria: 0.36, morosidad: 0.16, flexibilidad: 0.1 },
      },
      {
        id: 'trab_part',
        name: lang === 'es' ? 'Trabaja Part-Time (< 30 hrs)' : 'Part-Time (< 30 hrs/wk)',
        profile: lang === 'es' ? 'Complementa ingresos, alta resiliencia' : 'Supplemental income, resilient',
        nuevos: 610,
        baseM12: clampBase(72),
        riskFactor: lang === 'es' ? 'Sobrecarga en cierres de ciclo' : 'Peak period fatigue',
        sensitivity: { becas: 0.34, tutoria: 0.28, morosidad: 0.28, flexibilidad: 0.34 },
      },
      {
        id: 'trab_full',
        name: lang === 'es' ? 'Trabaja Full-Time (40-44 hrs)' : 'Full-Time (40-44 hrs/wk)',
        profile: lang === 'es' ? 'Jornada extendida / asincrónica, alta madurez' : 'Async / evening schedule',
        nuevos: 500,
        baseM12: clampBase(65),
        riskFactor: lang === 'es' ? 'Agotamiento y topes de horario laboral' : 'Schedule conflicts & burnout',
        sensitivity: { becas: 0.3, tutoria: 0.26, morosidad: 0.36, flexibilidad: 0.48 },
      },
      {
        id: 'trab_indep',
        name: lang === 'es' ? 'Independiente / Cuenta Propia' : 'Self-Employed / Freelance',
        profile: lang === 'es' ? 'Ingresos estacionales, autogestión' : 'Seasonal income volatility',
        nuevos: 245,
        baseM12: clampBase(63),
        riskFactor: lang === 'es' ? 'Volatilidad de ingresos y morosidad' : 'Income volatility & arrears',
        sensitivity: { becas: 0.32, tutoria: 0.24, morosidad: 0.42, flexibilidad: 0.38 },
      },
    ],
  };
}

function seededRandom(seed: number) {
  const x = Math.sin(seed * 9999.91) * 10000;
  return x - Math.floor(x);
}

function getHeatmapStyle(retPct: number): { bg: string; text: string } {
  if (retPct >= 90) return { bg: '#216e4e', text: '#ffffff' };
  if (retPct >= 83) return { bg: '#38875b', text: '#ffffff' };
  if (retPct >= 76) return { bg: '#6ea35a', text: '#ffffff' };
  if (retPct >= 69) return { bg: '#a6ba58', text: '#101b20' };
  if (retPct >= 62) return { bg: '#d9be4c', text: '#101b20' };
  if (retPct >= 55) return { bg: '#e39444', text: '#101b20' };
  if (retPct >= 48) return { bg: '#de643b', text: '#ffffff' };
  return { bg: '#b82e33', text: '#ffffff' };
}

export function CohortsPage({
  lang,
  theme,
  activeClient,
  records,
  onCalibrateFromRecords,
}: CohortsPageProps) {
  const [view, setView] = useState<DimensionView>('carrera');
  const [metricMode, setMetricMode] = useState<MetricMode>('retention');
  const [selectedCohortId, setSelectedCohortId] = useState<string | null>(null);
  const [showSimPanel, setShowSimPanel] = useState<boolean>(true);
  const [monteCarloSeed, setMonteCarloSeed] = useState<number>(1);
  const [fileMsg, setFileMsg] = useState<string>('');

  // Simulation levers
  const [becas, setBecas] = useState<number>(15);
  const [tutoria, setTutoria] = useState<number>(20);
  const [morosidad, setMorosidad] = useState<number>(12);
  const [flexibilidad, setFlexibilidad] = useState<number>(18);

  const [hoverCell, setHoverCell] = useState<HoverCellState>({
    visible: false,
    x: 0,
    y: 0,
    cohortName: '',
    monthNum: 1,
    retPct: 100,
    basePct: 100,
    activeCount: 0,
    nuevos: 0,
    churnPct: 0,
    riskFactor: '',
  });

  useEffect(() => {
    setSelectedCohortId(null);
    setFileMsg('');
  }, [activeClient.id]);

  // Calibrate baseline when dataset records are uploaded or client switches
  const isIplacex = activeClient.id === 'iplacex-edu';
  const benchmarkRet = activeClient.baseRetentionPct;

  const cohortDatasets = useMemo(() => {
    const retOffset = isIplacex ? 0 : benchmarkRet - 74.3;
    const secondary = getSecondaryDimensions(lang, retOffset);

    const primaryList: CohortProfileItem[] = isIplacex
      ? IPLACEX_PROGRAMS
      : activeClient.segments.map((seg, idx) => {
          const sampleBase = Math.max(1200, Math.min(3200, Math.round(activeClient.activeUsers * 0.04)));
          const nuevos = Math.max(95, Math.round((seg.sharePct / 100) * sampleBase));
          return {
            id: seg.id,
            name: seg.name[lang],
            profile: `Share ${seg.sharePct}% · Belonging ${seg.belongingScore}/100 · Eng ${seg.engagementScore}/100`,
            nuevos,
            baseM12: Math.max(38, Math.min(94, 100 - seg.baseChurnPct)),
            riskFactor: seg.primaryDriver[lang],
            sensitivity: {
              becas: +(0.18 + (seg.priceSensitivity / 100) * 0.34).toFixed(2),
              tutoria: +(0.22 + ((100 - seg.engagementScore) / 100) * 0.24).toFixed(2),
              morosidad: +(0.15 + (seg.priceSensitivity / 100) * 0.3).toFixed(2),
              flexibilidad: +(0.16 + idx * 0.07).toFixed(2),
            },
          };
        });

    return {
      carrera: primaryList,
      ...secondary,
    };
  }, [activeClient, isIplacex, benchmarkRet, lang]);

  const computeCohortCurve = (cohort: CohortProfileItem, useBaseline: boolean): number[] => {
    const sens = cohort.sensitivity;
    let deltaM12 = 0;

    if (!useBaseline) {
      deltaM12 += (becas / 100) * 26 * sens.becas;
      deltaM12 += (tutoria / 100) * 22 * sens.tutoria;
      deltaM12 -= ((morosidad - 10) / 100) * 34 * sens.morosidad;
      deltaM12 += (flexibilidad / 100) * 24 * sens.flexibilidad;
      const jitter = (seededRandom(monteCarloSeed + cohort.nuevos) - 0.5) * 1.6;
      deltaM12 += jitter;
    }

    const targetM12 = Math.max(28, Math.min(96, cohort.baseM12 + deltaM12));
    const totalDropM12 = 100 - targetM12;

    const months: number[] = [];
    for (let m = 1; m <= 12; m++) {
      if (m === 1) {
        months.push(100);
      } else {
        const progress = Math.pow((m - 1) / 11, 0.84);
        const val = 100 - totalDropM12 * progress;
        months.push(Math.round(val));
      }
    }
    return months;
  };

  const computedRows: ComputedCohortRow[] = useMemo(() => {
    const list = cohortDatasets[view];
    return list.map((c) => {
      const simCurve = computeCohortCurve(c, false);
      const baseCurve = computeCohortCurve(c, true);
      return {
        ...c,
        simCurve,
        baseCurve,
        m12Sim: simCurve[11],
        m12Base: baseCurve[11],
      };
    });
  }, [cohortDatasets, view, becas, tutoria, morosidad, flexibilidad, monteCarloSeed]);

  const activeRows = useMemo(() => {
    if (!selectedCohortId) return computedRows;
    const filtered = computedRows.filter((r) => r.id === selectedCohortId);
    return filtered.length > 0 ? filtered : computedRows;
  }, [computedRows, selectedCohortId]);

  const kpis = useMemo(() => {
    const totalStudents = activeRows.reduce((acc, r) => acc + r.nuevos, 0) || 1;
    const weightedSimM12 =
      activeRows.reduce((acc, r) => acc + r.m12Sim * r.nuevos, 0) / totalStudents;
    const weightedBaseM12 =
      activeRows.reduce((acc, r) => acc + r.m12Base * r.nuevos, 0) / totalStudents;
    const delta = weightedSimM12 - weightedBaseM12;
    const churnRate = 100 - weightedSimM12;
    const lostStudents = Math.round(totalStudents * (churnRate / 100));

    const clvBase = 13.6;
    const clvSim = Math.max(6.5, Math.min(19.5, clvBase + (weightedSimM12 - 71.8) * 0.28));
    const clvDelta = clvSim - clvBase;

    return {
      totalStudents,
      weightedSimM12,
      weightedBaseM12,
      delta,
      churnRate,
      lostStudents,
      clvSim,
      clvDelta,
    };
  }, [activeRows]);

  const scenarioLabel = useMemo(() => {
    if (becas === 0 && tutoria === 0 && morosidad === 10 && flexibilidad === 0) {
      return lang === 'es' ? 'Escenario: Línea Base Histórica Real' : 'Scenario: Historical Real Baseline';
    }
    if (morosidad >= 24 && becas <= 0) {
      return lang === 'es'
        ? 'Escenario: Estrés Financiero & Alta Deserción'
        : 'Scenario: Financial Stress & High Churn';
    }
    if (becas >= 25 && tutoria >= 30 && flexibilidad >= 25) {
      return lang === 'es'
        ? 'Escenario: Retención Óptima Intervenida'
        : 'Scenario: Optimal Retention Intervention';
    }
    return lang === 'es'
      ? 'Escenario Activo: Simulación Personalizada'
      : 'Active Scenario: Custom Simulation';
  }, [becas, tutoria, morosidad, flexibilidad, lang]);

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
            setFileMsg(
              lang === 'es'
                ? `✓ ${parsed.length} registros JSON cargados y matriz calibrada`
                : `✓ ${parsed.length} JSON records loaded & cohort matrix calibrated`
            );
          } else if (parsed.params) {
            if (typeof parsed.params.becas === 'number') setBecas(parsed.params.becas);
            if (typeof parsed.params.tutoria === 'number') setTutoria(parsed.params.tutoria);
            if (typeof parsed.params.morosidad === 'number') setMorosidad(parsed.params.morosidad);
            if (typeof parsed.params.flexibilidad === 'number') setFlexibilidad(parsed.params.flexibilidad);
            setFileMsg(
              lang === 'es'
                ? '✓ Parámetros de escenario JSON importados'
                : '✓ JSON scenario parameters imported'
            );
          }
        } catch {
          setFileMsg(lang === 'es' ? 'Error al leer JSON' : 'JSON parse error');
        }
      } else {
        const rows = parseCsvToRecords(text);
        if (rows.length > 0) {
          onCalibrateFromRecords(rows);
          setFileMsg(
            lang === 'es'
              ? `✓ ${rows.length} filas CSV cargadas y cohortes calibradas`
              : `✓ ${rows.length} CSV rows loaded & cohorts calibrated`
          );
        } else {
          setFileMsg(lang === 'es' ? 'Formato CSV no reconocido' : 'Unrecognized CSV format');
        }
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportScenario = () => {
    const payload = {
      client: activeClient.clientName,
      view,
      metricMode,
      params: { becas, tutoria, morosidad, flexibilidad },
      kpis,
      cohorts: computedRows.map((r) => ({
        name: r.name,
        nuevos: r.nuevos,
        m12Base: r.m12Base,
        m12Sim: r.m12Sim,
        curveM1toM12: r.simCurve,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cohorts_46_2_${activeClient.id}_${view}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCellEnter = (
    e: MouseEvent<HTMLTableCellElement>,
    row: ComputedCohortRow,
    monthIdx: number
  ) => {
    const retPct = row.simCurve[monthIdx];
    const activeCount = Math.round(row.nuevos * (retPct / 100));
    const pad = 14;
    let left = e.clientX + pad;
    let top = e.clientY + pad;
    if (left + 275 > window.innerWidth) left = e.clientX - 275;
    if (top + 170 > window.innerHeight) top = e.clientY - 170;

    setHoverCell({
      visible: true,
      x: left,
      y: top,
      cohortName: row.name,
      monthNum: monthIdx + 1,
      retPct,
      basePct: row.baseCurve[monthIdx],
      activeCount,
      nuevos: row.nuevos,
      churnPct: 100 - retPct,
      riskFactor: row.riskFactor,
    });
  };

  const handleCellMove = (e: MouseEvent<HTMLTableCellElement>) => {
    if (!hoverCell.visible) return;
    const pad = 14;
    let left = e.clientX + pad;
    let top = e.clientY + pad;
    if (left + 275 > window.innerWidth) left = e.clientX - 275;
    if (top + 170 > window.innerHeight) top = e.clientY - 170;
    setHoverCell((prev) => ({ ...prev, x: left, y: top }));
  };

  // Theme-aware SVG tokens
  const isLight = theme === 'light';
  const svgAxisStroke = isLight ? '#CBD8E0' : '#243741';
  const svgGridStroke = isLight ? '#E2ECF1' : '#22343e';
  const svgTrackFill = isLight ? '#EBF1F5' : '#182830';
  const svgTextPrimary = isLight ? '#0D161C' : '#F4F6F8';
  const svgTextMuted = isLight ? '#5E7582' : '#9fb2bd';
  const svgTickText = isLight ? '#5E7582' : '#7c93a0';
  const svgLegendBg = isLight ? 'rgba(255,255,255,0.92)' : 'rgba(16,27,32,0.88)';
  const svgLegendBorder = isLight ? '#CBD8E0' : '#263840';

  const viewTabs: { key: DimensionView; label: string }[] = [
    {
      key: 'carrera',
      label: isIplacex
        ? lang === 'es'
          ? 'Carrera'
          : 'Program'
        : lang === 'es'
        ? 'Segmento'
        : 'Segment',
    },
    { key: 'edad', label: lang === 'es' ? 'Edad' : 'Age' },
    {
      key: 'nse',
      label: lang === 'es' ? 'Nivel Socioeconómico' : 'Income Tier',
    },
    { key: 'familia', label: lang === 'es' ? 'Tipo de Familia' : 'Household' },
    { key: 'trabajo', label: lang === 'es' ? 'Tipo de Trabajo' : 'Work Status' },
  ];

  // Survival curve points M0-M24
  const survivalSteps = [0, 3, 6, 9, 12, 15, 18, 21, 24];
  const survivalRealPts = survivalSteps.map((m) => {
    if (m === 0) return 100;
    const drop12 = 100 - kpis.weightedBaseM12;
    return Math.max(18, 100 - drop12 * Math.pow(m / 12, 0.85));
  });
  const survivalSimPts = survivalSteps.map((m) => {
    if (m === 0) return 100;
    const drop12 = 100 - kpis.weightedSimM12;
    return Math.max(22, 100 - drop12 * Math.pow(m / 12, 0.82));
  });

  const survW = 260;
  const survH = 165;
  const survPadL = 28;
  const survPadR = 10;
  const survPadT = 14;
  const survPadB = 24;
  const survChartW = survW - survPadL - survPadR;
  const survChartH = survH - survPadT - survPadB;
  const getSurvX = (idx: number) => survPadL + (idx / (survivalSteps.length - 1)) * survChartW;
  const getSurvY = (val: number) => survPadT + survChartH - (val / 100) * survChartH;

  const realPathD = survivalRealPts
    .map((v, i) => `${i === 0 ? 'M' : 'L'} ${getSurvX(i).toFixed(1)} ${getSurvY(v).toFixed(1)}`)
    .join(' ');
  const simPathD = survivalSimPts
    .map((v, i) => `${i === 0 ? 'M' : 'L'} ${getSurvX(i).toFixed(1)} ${getSurvY(v).toFixed(1)}`)
    .join(' ');
  const upperBandD = survivalSimPts
    .map(
      (v, i) =>
        `${i === 0 ? 'M' : 'L'} ${getSurvX(i).toFixed(1)} ${getSurvY(
          Math.min(100, v + i * 0.9)
        ).toFixed(1)}`
    )
    .join(' ');
  const lowerBandD = [...survivalSimPts]
    .reverse()
    .map((v, revI) => {
      const i = survivalSimPts.length - 1 - revI;
      return `L ${getSurvX(i).toFixed(1)} ${getSurvY(Math.max(10, v - i * 0.9)).toFixed(1)}`;
    })
    .join(' ');

  // Chart 1 data (top 4 rows)
  const chart1Sample = computedRows.slice(0, 4);
  const chart1Colors = ['#FF4B3E', '#f56c4e', '#f78c66', '#f9a982'];

  // Chart 2 data (Age x NSE)
  const ageNseGroups = [
    { label: '<20', values: [55, 78, 52, 32] },
    { label: '21-25', values: [98, 152, 138, 78] },
    { label: '26-35', values: [96, 165, 130, 84] },
    { label: '>35', values: [68, 118, 102, 58] },
  ];
  const nsePalette = ['#FF4B3E', '#f5824a', '#f6bd60', isLight ? '#4A7C9B' : '#e4eef3'];

  // Chart 3 Donut (Family & Work)
  const donutSlices = [
    { label: 'Nuclear', pct: 32, color: '#FF4B3E' },
    { label: 'Monoparental', pct: 22, color: '#f5824a' },
    { label: 'Unipersonal', pct: 14, color: isLight ? '#4A7C9B' : '#e4eef3' },
    { label: 'Full-Time', pct: 18, color: '#f6bd60' },
    { label: 'Part-Time', pct: 14, color: '#6E8594' },
  ];
  const donutR = 44;
  const donutCirc = 2 * Math.PI * donutR;
  const activeWorkPct = Math.min(72, Math.max(40, 54 + Math.round(flexibilidad * 0.25)));

  const totalMatrixStudents = computedRows.reduce((s, r) => s + r.nuevos, 0);

  return (
    <div className="site-container">
      {/* Floating Matrix Cell Tooltip */}
      {hoverCell.visible && (
        <div
          style={{
            position: 'fixed',
            left: `${hoverCell.x}px`,
            top: `${hoverCell.y}px`,
            zIndex: 280,
            pointerEvents: 'none',
            background: 'var(--bg-tooltip)',
            border: '1px solid var(--border-strong)',
            borderRadius: '10px',
            padding: '0.75rem 0.9rem',
            width: '255px',
            color: '#F4F6F8',
            boxShadow: '0 16px 34px rgba(0,0,0,0.55)',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderBottom: '1px solid rgba(255,255,255,0.14)',
              paddingBottom: '0.4rem',
              marginBottom: '0.45rem',
            }}
          >
            <strong style={{ fontSize: '0.78rem' }}>{hoverCell.cohortName}</strong>
            <span
              className="font-mono-tech"
              style={{
                fontSize: '0.64rem',
                padding: '0.15rem 0.45rem',
                borderRadius: '5px',
                background: 'rgba(255,75,62,0.2)',
                color: '#FF7066',
                fontWeight: 700,
              }}
            >
              M{hoverCell.monthNum}
            </span>
          </div>
          <div
            className="font-mono-tech"
            style={{ display: 'flex', flexDirection: 'column', gap: '0.22rem', fontSize: '0.7rem' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: '#A3B8C4' }}>
                {lang === 'es' ? 'Retención Simulada:' : 'Simulated Retention:'}
              </span>
              <strong style={{ color: '#4ADE80' }}>{hoverCell.retPct}%</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: '#A3B8C4' }}>
                {lang === 'es' ? 'Retención Base Real:' : 'Real Baseline:'}
              </span>
              <span>{hoverCell.basePct}%</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: '#A3B8C4' }}>
                {lang === 'es' ? 'Activos:' : 'Active:'}
              </span>
              <strong>
                {hoverCell.activeCount.toLocaleString()} / {hoverCell.nuevos.toLocaleString()}
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: '#A3B8C4' }}>
                {lang === 'es' ? 'Churn Acumulado:' : 'Cumulative Churn:'}
              </span>
              <span style={{ color: '#FF7066', fontWeight: 700 }}>
                {hoverCell.churnPct}% ({(hoverCell.nuevos - hoverCell.activeCount).toLocaleString()})
              </span>
            </div>
          </div>
          <div
            style={{
              marginTop: '0.45rem',
              paddingTop: '0.35rem',
              borderTop: '1px solid rgba(255,255,255,0.12)',
              fontSize: '0.67rem',
              color: '#A3B8C4',
            }}
          >
            <strong style={{ color: '#FBBF24' }}>
              {lang === 'es' ? 'Factor crítico: ' : 'Key risk driver: '}
            </strong>
            {hoverCell.riskFactor}
          </div>
        </div>
      )}

      {/* TOP INSTITUTIONAL CONTEXT BAR */}
      <div
        className="hud-panel"
        style={{
          marginBottom: '1.15rem',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
        }}
      >
        <div>
          <div className="font-mono-tech" style={{ fontSize: '0.68rem', color: 'var(--coral)' }}>
            MODELO 05 // COHORT ANALYSIS & MULTIDIMENSIONAL SURVIVAL (M1 – M24)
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
            {activeClient.clientName.split('·')[0].split('—')[0].trim()} ·{' '}
            {lang === 'es'
              ? 'COHORT ANALYSIS: RETENCIÓN & CHURN'
              : 'COHORT ANALYSIS: RETENTION & CHURN'}
          </h1>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-silver)', marginTop: '0.25rem' }}>
            {lang === 'es'
              ? `Muestra de cohortes calibrada (N = ${totalMatrixStudents.toLocaleString()} registros reales + simulados · ${records.length} registros activos cargados)`
              : `Calibrated cohort sample (N = ${totalMatrixStudents.toLocaleString()} real + simulated records · ${records.length} loaded rows)`}
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.55rem' }}>
          <button
            type="button"
            className="btn-primary"
            style={{ padding: '0.48rem 0.9rem', fontSize: '0.68rem' }}
            onClick={() => setShowSimPanel((s) => !s)}
          >
            {showSimPanel
              ? lang === 'es'
                ? 'Ocultar Palancas'
                : 'Hide Levers'
              : lang === 'es'
              ? 'Parámetros de Simulación'
              : 'Simulation Parameters'}
          </button>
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
            onClick={handleExportScenario}
          >
            {lang === 'es' ? 'Exportar Escenario' : 'Export Scenario'}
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

      {/* DIMENSION VIEW SELECTOR BAR */}
      <div
        className="hud-panel"
        style={{
          marginBottom: '1.15rem',
          padding: '0.75rem 1.05rem',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
          <span
            className="font-mono-tech"
            style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginRight: '0.35rem' }}
          >
            {lang === 'es' ? 'DIMENSIÓN DE COHORTE:' : 'COHORT DIMENSION:'}
          </span>
          {viewTabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={`profile-btn ${view === tab.key ? 'active' : ''}`}
              style={{ padding: '0.42rem 0.82rem', fontSize: '0.7rem' }}
              onClick={() => {
                setView(tab.key);
                setSelectedCohortId(null);
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span
          className="font-mono-tech"
          style={{
            fontSize: '0.68rem',
            padding: '0.28rem 0.65rem',
            borderRadius: '6px',
            background: 'var(--coral-soft)',
            color: 'var(--coral)',
            border: '1px solid rgba(255,75,62,0.35)',
            fontWeight: 700,
          }}
        >
          {scenarioLabel}
        </span>
      </div>

      {/* COLLAPSIBLE STOCHASTIC SIMULATION PANEL */}
      {showSimPanel && (
        <section className="hud-panel" style={{ marginBottom: '1.25rem' }}>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
              paddingBottom: '0.8rem',
              marginBottom: '1rem',
              borderBottom: '1px solid var(--border-hairline)',
            }}
          >
            <div className="hud-title" style={{ marginBottom: 0 }}>
              <span>
                {lang === 'es'
                  ? `MOTOR DE SIMULACIÓN ESTOCÁSTICA & PALANCAS (${activeClient.industryLabel.es.toUpperCase()})`
                  : `STOCHASTIC SIMULATION ENGINE & LEVERS (${activeClient.industryLabel.en.toUpperCase()})`}
              </span>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              <button
                type="button"
                className="btn-outline"
                style={{ padding: '0.42rem 0.82rem', fontSize: '0.68rem' }}
                onClick={() => setMonteCarloSeed((s) => s + 1.37)}
              >
                ↻ {lang === 'es' ? 'Recalcular Montecarlo' : 'Recalculate Monte Carlo'}
              </button>
              <button
                type="button"
                className="btn-outline"
                style={{ padding: '0.42rem 0.82rem', fontSize: '0.68rem' }}
                onClick={() => {
                  setBecas(0);
                  setTutoria(0);
                  setMorosidad(10);
                  setFlexibilidad(0);
                }}
              >
                {lang === 'es'
                  ? `Restaurar Base Real (${benchmarkRet.toFixed(1)}%)`
                  : `Restore Baseline (${benchmarkRet.toFixed(1)}%)`}
              </button>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
              gap: '1rem',
            }}
          >
            <div
              style={{
                background: 'var(--bg-inset)',
                border: '1px solid var(--border-hairline)',
                borderRadius: '10px',
                padding: '0.85rem 1rem',
              }}
            >
              <div className="slider-header">
                <label htmlFor="cohort-becas" className="slider-title" style={{ fontSize: '0.78rem' }}>
                  {isIplacex
                    ? lang === 'es'
                      ? 'Cobertura Becas / Beneficios'
                      : 'Scholarships & Perks Coverage'
                    : lang === 'es'
                    ? 'Subsidio / Programa Beneficios'
                    : 'Benefit / Discount Coverage'}
                </label>
                <span className="slider-badge" style={{ color: 'var(--coral)' }}>
                  {becas > 0 ? `+${becas}%` : `${becas}%`}
                </span>
              </div>
              <input
                id="cohort-becas"
                type="range"
                min={-20}
                max={40}
                value={becas}
                onChange={(e) => setBecas(Number(e.target.value))}
              />
              <div
                className="font-mono-tech"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '0.62rem',
                  color: 'var(--text-muted)',
                  marginTop: '0.35rem',
                }}
              >
                <span>-20%</span>
                <span>{lang === 'es' ? 'Mitiga riesgo C3/D' : 'Mitigates C3/D risk'}</span>
                <span>+40%</span>
              </div>
            </div>

            <div
              style={{
                background: 'var(--bg-inset)',
                border: '1px solid var(--border-hairline)',
                borderRadius: '10px',
                padding: '0.85rem 1rem',
              }}
            >
              <div className="slider-header">
                <label htmlFor="cohort-tutoria" className="slider-title" style={{ fontSize: '0.78rem' }}>
                  {isIplacex
                    ? lang === 'es'
                      ? 'Acompañamiento & Tutoría'
                      : 'Tutoring & Coaching'
                    : lang === 'es'
                    ? 'Onboarding & Acompañamiento'
                    : 'Onboarding & Engagement'}
                </label>
                <span className="slider-badge" style={{ color: 'var(--coral)' }}>
                  +{tutoria}%
                </span>
              </div>
              <input
                id="cohort-tutoria"
                type="range"
                min={0}
                max={50}
                value={tutoria}
                onChange={(e) => setTutoria(Number(e.target.value))}
              />
              <div
                className="font-mono-tech"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '0.62rem',
                  color: 'var(--text-muted)',
                  marginTop: '0.35rem',
                }}
              >
                <span>0%</span>
                <span>{lang === 'es' ? 'Clave en M1-M4' : 'Key in M1-M4'}</span>
                <span>+50%</span>
              </div>
            </div>

            <div
              style={{
                background: 'var(--bg-inset)',
                border: '1px solid var(--border-hairline)',
                borderRadius: '10px',
                padding: '0.85rem 1rem',
              }}
            >
              <div className="slider-header">
                <label htmlFor="cohort-morosidad" className="slider-title" style={{ fontSize: '0.78rem' }}>
                  {lang === 'es' ? 'Estrés Económico / Morosidad' : 'Financial Stress / Arrears'}
                </label>
                <span className="slider-badge" style={{ color: '#F59E0B' }}>
                  {morosidad}%
                </span>
              </div>
              <input
                id="cohort-morosidad"
                type="range"
                min={0}
                max={35}
                value={morosidad}
                onChange={(e) => setMorosidad(Number(e.target.value))}
              />
              <div
                className="font-mono-tech"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '0.62rem',
                  color: 'var(--text-muted)',
                  marginTop: '0.35rem',
                }}
              >
                <span>0%</span>
                <span>{lang === 'es' ? 'Impacta Full-Time/C3' : 'Impacts Full-Time/C3'}</span>
                <span>35%</span>
              </div>
            </div>

            <div
              style={{
                background: 'var(--bg-inset)',
                border: '1px solid var(--border-hairline)',
                borderRadius: '10px',
                padding: '0.85rem 1rem',
              }}
            >
              <div className="slider-header">
                <label htmlFor="cohort-flex" className="slider-title" style={{ fontSize: '0.78rem' }}>
                  {isIplacex
                    ? lang === 'es'
                      ? 'Flexibilidad Híbrida / Online'
                      : 'Hybrid / Async Flexibility'
                    : lang === 'es'
                    ? 'Flexibilidad Horaria / Omnicanal'
                    : 'Omnichannel Flexibility'}
                </label>
                <span className="slider-badge" style={{ color: '#10B981' }}>
                  +{flexibilidad}%
                </span>
              </div>
              <input
                id="cohort-flex"
                type="range"
                min={0}
                max={40}
                value={flexibilidad}
                onChange={(e) => setFlexibilidad(Number(e.target.value))}
              />
              <div
                className="font-mono-tech"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '0.62rem',
                  color: 'var(--text-muted)',
                  marginTop: '0.35rem',
                }}
              >
                <span>0%</span>
                <span>{lang === 'es' ? 'Retiene Trabajadores' : 'Retains Workers'}</span>
                <span>+40%</span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 4 NUMBERED KPI CARDS (01 - 04) */}
      <section className="model-kpis-row" style={{ marginBottom: '1.35rem' }}>
        <div className="kpi-tile" style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div className="font-display" style={{ fontSize: '2.75rem', lineHeight: 0.9, color: 'var(--coral)' }}>
            01
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="kpi-tile-lbl">
              {lang === 'es' ? 'COHORTES ACTIVAS:' : 'ACTIVE COHORTS:'}
            </div>
            <div className="kpi-tile-val" style={{ fontSize: '1.32rem' }}>
              {selectedCohortId
                ? lang === 'es'
                  ? '1 Cohorte (Aislada)'
                  : '1 Cohort (Isolated)'
                : `${computedRows.length} ${lang === 'es' ? 'Cohortes' : 'Cohorts'}`}
            </div>
            <div className="kpi-tile-sub">
              {kpis.totalStudents.toLocaleString()} {activeClient.monteCarlo.unitLabel} ·{' '}
              {viewTabs.find((v) => v.key === view)?.label}
            </div>
          </div>
        </div>

        <div className="kpi-tile coral-tile" style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div className="font-display" style={{ fontSize: '2.75rem', lineHeight: 0.9, color: 'var(--coral)' }}>
            02
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="kpi-tile-lbl">
              {lang === 'es' ? 'RETENCIÓN PROMEDIO (M12):' : 'AVG RETENTION (M12):'}
            </div>
            <div className="kpi-tile-val" style={{ fontSize: '1.32rem' }}>
              {kpis.weightedSimM12.toFixed(1)}%
            </div>
            <div
              className="kpi-tile-sub"
              style={{ color: kpis.delta >= 0 ? '#10B981' : 'var(--coral)', fontWeight: 600 }}
            >
              {kpis.delta >= 0 ? '+' : ''}
              {kpis.delta.toFixed(1)}% vs {lang === 'es' ? 'base' : 'base'} ({kpis.weightedBaseM12.toFixed(1)}%)
            </div>
          </div>
        </div>

        <div className="kpi-tile" style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div className="font-display" style={{ fontSize: '2.75rem', lineHeight: 0.9, color: 'var(--coral)' }}>
            03
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="kpi-tile-lbl">
              {lang === 'es' ? 'CHURN RATE ACUM.:' : 'CUMULATIVE CHURN:'}
            </div>
            <div className="kpi-tile-val" style={{ fontSize: '1.32rem' }}>
              {kpis.churnRate.toFixed(1)}%
            </div>
            <div className="kpi-tile-sub">
              {kpis.lostStudents.toLocaleString()} {lang === 'es' ? 'bajas proyectadas a M12' : 'projected losses at M12'}
            </div>
          </div>
        </div>

        <div className="kpi-tile ice-tile" style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div className="font-display" style={{ fontSize: '2.75rem', lineHeight: 0.9, color: 'var(--coral)' }}>
            04
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="kpi-tile-lbl">
              {lang === 'es' ? 'VIDA MEDIA (CLV):' : 'AVERAGE TENURE (CLV):'}
            </div>
            <div className="kpi-tile-val" style={{ fontSize: '1.32rem' }}>
              {kpis.clvSim.toFixed(1)} {lang === 'es' ? 'Meses' : 'Months'}
            </div>
            <div
              className="kpi-tile-sub"
              style={{ color: kpis.clvDelta >= 0 ? '#10B981' : 'var(--coral)', fontWeight: 600 }}
            >
              {kpis.clvDelta >= 0 ? '+' : ''}
              {kpis.clvDelta.toFixed(1)}m {lang === 'es' ? 'permanencia media' : 'avg tenure shift'}
            </div>
          </div>
        </div>
      </section>

      {/* MAIN GRID: LEFT (12-MONTH HEATMAP MATRIX) + RIGHT (05 2x2 CHURN CHARTS) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
          gap: '1.25rem',
          alignItems: 'stretch',
        }}
      >
        {/* LEFT PANEL: 7/12 ON WIDE SCREENS */}
        <section
          className="hud-panel col-span-12 xl:col-span-7"
          style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
        >
          <div>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
                marginBottom: '1rem',
              }}
            >
              <div>
                <h2
                  className="font-display"
                  style={{ fontSize: '1.35rem', color: 'var(--text-white)', lineHeight: 1.05 }}
                >
                  {lang === 'es'
                    ? 'MATRIZ DE RETENCIÓN POR COHORTES (MESES POST-INGRESO)'
                    : 'COHORT RETENTION HEATMAP MATRIX (POST-ENTRY MONTHS)'}
                </h2>
                <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                  {lang === 'es'
                    ? 'Haz clic en una fila para aislarla en KPIs y curva • Pasa el cursor sobre cada celda para detalle'
                    : 'Click any row to isolate in KPIs & survival curve • Hover any cell for diagnostics'}
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                {selectedCohortId && (
                  <button
                    type="button"
                    className="btn-outline"
                    style={{
                      padding: '0.35rem 0.65rem',
                      fontSize: '0.68rem',
                      borderColor: 'var(--coral)',
                      color: 'var(--coral)',
                      background: 'var(--coral-soft)',
                    }}
                    onClick={() => setSelectedCohortId(null)}
                  >
                    ✕ {lang === 'es' ? 'Limpiar filtro' : 'Clear filter'}
                  </button>
                )}
                <select
                  aria-label="Metric Mode"
                  className="quant-input"
                  style={{ width: 'auto', padding: '0.38rem 0.65rem', fontSize: '0.72rem' }}
                  value={metricMode}
                  onChange={(e) => setMetricMode(e.target.value as MetricMode)}
                >
                  <option value="retention">{lang === 'es' ? 'Retención (%)' : 'Retention (%)'}</option>
                  <option value="churn">{lang === 'es' ? 'Churn Acumulado (%)' : 'Cumulative Churn (%)'}</option>
                  <option value="active">{lang === 'es' ? 'Activos (N)' : 'Active Units (N)'}</option>
                </select>
              </div>
            </div>

            <div className="tech-table-wrap">
              <table className="tech-table" style={{ minWidth: '720px' }}>
                <thead>
                  <tr>
                    <th
                      style={{
                        position: 'sticky',
                        left: 0,
                        zIndex: 15,
                        background: 'var(--bg-panel)',
                        minWidth: '170px',
                      }}
                    >
                      {lang === 'es' ? 'Cohorte / Perfil' : 'Cohort / Profile'}
                    </th>
                    <th style={{ textAlign: 'center', width: '62px' }}>
                      {lang === 'es' ? 'Nuevos' : 'Size'}
                    </th>
                    {Array.from({ length: 12 }, (_, i) => (
                      <th key={i} style={{ textAlign: 'center', padding: '0.65rem 0.25rem' }}>
                        M{i + 1}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {computedRows.map((row) => {
                    const isSelected = selectedCohortId === row.id;
                    const isDimmed = selectedCohortId !== null && !isSelected;
                    return (
                      <tr
                        key={row.id}
                        style={{
                          opacity: isDimmed ? 0.42 : 1,
                          background: isSelected ? 'var(--coral-soft)' : 'transparent',
                          transition: 'opacity 0.15s ease',
                        }}
                      >
                        <td
                          onClick={() => setSelectedCohortId((prev) => (prev === row.id ? null : row.id))}
                          style={{
                            position: 'sticky',
                            left: 0,
                            zIndex: 10,
                            cursor: 'pointer',
                            background: isSelected ? 'var(--bg-card-elevated)' : 'var(--bg-card)',
                            borderRight: '1px solid var(--border-hairline)',
                            padding: '0.52rem 0.7rem',
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '0.35rem',
                            }}
                          >
                            <span style={{ fontWeight: 700, fontSize: '0.78rem', color: 'var(--text-white)' }}>
                              {row.name}
                            </span>
                            {isSelected && (
                              <span
                                style={{
                                  width: '6px',
                                  height: '6px',
                                  borderRadius: '50%',
                                  background: 'var(--coral)',
                                  flexShrink: 0,
                                }}
                              />
                            )}
                          </div>
                          <div
                            style={{
                              fontSize: '0.64rem',
                              color: 'var(--text-muted)',
                              maxWidth: '165px',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                            title={row.profile}
                          >
                            {row.profile}
                          </div>
                        </td>

                        <td
                          className="font-mono-tech"
                          style={{
                            textAlign: 'center',
                            fontWeight: 600,
                            fontSize: '0.74rem',
                            color: 'var(--text-silver)',
                            padding: '0.45rem 0.35rem',
                          }}
                        >
                          {row.nuevos}
                        </td>

                        {row.simCurve.map((retPct, mIdx) => {
                          const cellStyle = getHeatmapStyle(retPct);
                          const activeCount = Math.round(row.nuevos * (retPct / 100));
                          const churnPct = 100 - retPct;
                          const displayVal =
                            metricMode === 'churn'
                              ? `${churnPct}%`
                              : metricMode === 'active'
                              ? `${activeCount}`
                              : `${retPct}%`;
                          return (
                            <td
                              key={mIdx}
                              onMouseEnter={(e) => handleCellEnter(e, row, mIdx)}
                              onMouseMove={handleCellMove}
                              onMouseLeave={() => setHoverCell((prev) => ({ ...prev, visible: false }))}
                              style={{ padding: '2px', textAlign: 'center' }}
                            >
                              <div
                                className="font-mono-tech"
                                style={{
                                  backgroundColor: cellStyle.bg,
                                  color: cellStyle.text,
                                  borderRadius: '5px',
                                  padding: '0.38rem 0.15rem',
                                  fontWeight: 700,
                                  fontSize: '0.68rem',
                                  cursor: 'pointer',
                                  userSelect: 'none',
                                }}
                              >
                                {displayVal}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div
            className="font-mono-tech"
            style={{
              marginTop: '1rem',
              paddingTop: '0.8rem',
              borderTop: '1px solid var(--border-hairline)',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.6rem',
              fontSize: '0.67rem',
              color: 'var(--text-muted)',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.55rem' }}>
              <span style={{ fontWeight: 700, color: 'var(--text-silver)' }}>
                {lang === 'es' ? 'Escala:' : 'Scale:'}
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <i style={{ width: '10px', height: '10px', borderRadius: '2px', background: '#267353', display: 'inline-block' }} />
                ≥85%
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <i style={{ width: '10px', height: '10px', borderRadius: '2px', background: '#76a85c', display: 'inline-block' }} />
                75–84%
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <i style={{ width: '10px', height: '10px', borderRadius: '2px', background: '#d9b84a', display: 'inline-block' }} />
                60–74%
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <i style={{ width: '10px', height: '10px', borderRadius: '2px', background: '#e06d3b', display: 'inline-block' }} />
                45–59%
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <i style={{ width: '10px', height: '10px', borderRadius: '2px', background: '#b82e33', display: 'inline-block' }} />
                &lt;45%
              </span>
            </div>
            <div>
              {lang === 'es' ? 'Benchmark Referencia: ' : 'Reference Benchmark: '}
              <strong style={{ color: 'var(--text-white)' }}>{benchmarkRet.toFixed(1)}%</strong>{' '}
              ({lang === 'es' ? '1er Año' : 'Year 1'})
            </div>
          </div>
        </section>

        {/* RIGHT PANEL: 5/12 ON WIDE SCREENS (05 2x2 CHURN SUB-CHARTS) */}
        <section
          className="hud-panel col-span-12 xl:col-span-5"
          style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', marginBottom: '0.9rem' }}>
            <span className="font-display" style={{ fontSize: '2.25rem', lineHeight: 0.9, color: 'var(--coral)' }}>
              05
            </span>
            <div>
              <h2
                className="font-display"
                style={{ fontSize: '1.3rem', color: 'var(--text-white)', lineHeight: 1.02 }}
              >
                {lang === 'es' ? 'SEGMENTACIÓN Y SIMULACIÓN DE CHURN' : 'CHURN SEGMENTATION & SIMULATION'}
              </h2>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                {lang === 'es'
                  ? 'Desglose multidimensional & proyección Montecarlo M0–M24'
                  : 'Multidimensional split & Monte Carlo projection M0–M24'}
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(215px, 1fr))',
              gap: '0.85rem',
              flex: 1,
            }}
          >
            {/* SUB-CHART 1: BY PROGRAM / SEGMENT */}
            <div
              style={{
                background: 'var(--bg-inset)',
                border: '1px solid var(--border-hairline)',
                borderRadius: '10px',
                padding: '0.75rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                <strong style={{ fontSize: '0.74rem', color: 'var(--text-white)' }}>
                  {isIplacex
                    ? lang === 'es'
                      ? 'Por Carrera / Programa'
                      : 'By Program'
                    : lang === 'es'
                    ? 'Por Segmento Activo'
                    : 'By Active Segment'}
                </strong>
                <span className="font-mono-tech" style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>
                  Ret. M12
                </span>
              </div>
              <svg viewBox="0 0 260 165" style={{ width: '100%', height: '160px', overflow: 'visible' }}>
                <line x1="14" y1="139" x2="246" y2="139" stroke={svgAxisStroke} strokeWidth="1" />
                {chart1Sample.map((item, i) => {
                  const chartW = 232;
                  const chartH = 117;
                  const barWidth = 34;
                  const gap = (chartW - barWidth * chart1Sample.length) / (chart1Sample.length + 1);
                  const x = 14 + gap + i * (barWidth + gap);
                  const val = item.m12Sim;
                  const barH = (val / 100) * chartH;
                  const y = 22 + chartH - barH;
                  const shortLabel = item.name.replace('Ing. ', '').split(' ')[0].slice(0, 9);
                  return (
                    <g key={item.id}>
                      <rect x={x} y={22} width={barWidth} height={chartH} rx="4" fill={svgTrackFill} />
                      <rect
                        x={x}
                        y={y}
                        width={barWidth}
                        height={barH}
                        rx="4"
                        fill={chart1Colors[i % chart1Colors.length]}
                      />
                      <text
                        x={x + barWidth / 2}
                        y={y - 5}
                        textAnchor="middle"
                        fill={svgTextPrimary}
                        fontSize="11"
                        fontWeight="700"
                        fontFamily="JetBrains Mono"
                      >
                        {val}%
                      </text>
                      <text
                        x={x + barWidth / 2}
                        y={157}
                        textAnchor="middle"
                        fill={svgTextMuted}
                        fontSize="9.2"
                      >
                        {shortLabel}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* SUB-CHART 2: AGE x NSE */}
            <div
              style={{
                background: 'var(--bg-inset)',
                border: '1px solid var(--border-hairline)',
                borderRadius: '10px',
                padding: '0.75rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                <strong style={{ fontSize: '0.74rem', color: 'var(--text-white)' }}>
                  {lang === 'es' ? 'Segmentos Etarios & NSE' : 'Age & Socioeconomic Mix'}
                </strong>
                <span className="font-mono-tech" style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>
                  {activeClient.monteCarlo.unitLabel}
                </span>
              </div>
              <svg viewBox="0 0 260 145" style={{ width: '100%', height: '140px' }}>
                {[0, 50, 100, 150, 200].map((tick) => {
                  const y = 10 + 113 - (tick / 200) * 113;
                  return (
                    <g key={tick}>
                      <line x1="26" y1={y} x2="252" y2={y} stroke={svgGridStroke} strokeWidth="1" />
                      <text x="22" y={y + 3} textAnchor="end" fill={svgTickText} fontSize="8">
                        {tick}
                      </text>
                    </g>
                  );
                })}
                {ageNseGroups.map((g, gi) => {
                  const groupW = 226 / ageNseGroups.length;
                  const center = 26 + gi * groupW + groupW / 2;
                  const subW = 7;
                  const subGap = 2;
                  const startX = center - (g.values.length * subW + (g.values.length - 1) * subGap) / 2;
                  return (
                    <g key={g.label}>
                      {g.values.map((v, si) => {
                        const adjV = Math.min(195, Math.max(20, v + (si >= 2 ? becas * 0.3 : 0)));
                        const bh = (adjV / 200) * 113;
                        const bx = startX + si * (subW + subGap);
                        const by = 10 + 113 - bh;
                        return (
                          <rect
                            key={si}
                            x={bx}
                            y={by}
                            width={subW}
                            height={bh}
                            rx="1.5"
                            fill={nsePalette[si]}
                          />
                        );
                      })}
                      <text x={center} y={139} textAnchor="middle" fill={svgTextMuted} fontSize="9.2">
                        {g.label}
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
                  gap: '0.7rem',
                  fontSize: '0.62rem',
                  color: 'var(--text-silver)',
                }}
              >
                {['C1', 'C2', 'C3', 'D'].map((lbl, idx) => (
                  <span key={lbl} style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                    <i
                      style={{
                        width: '7px',
                        height: '7px',
                        borderRadius: '2px',
                        background: nsePalette[idx],
                        display: 'inline-block',
                      }}
                    />
                    {lbl}
                  </span>
                ))}
              </div>
            </div>

            {/* SUB-CHART 3: HOUSEHOLD & WORK DONUT */}
            <div
              style={{
                background: 'var(--bg-inset)',
                border: '1px solid var(--border-hairline)',
                borderRadius: '10px',
                padding: '0.75rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                <strong style={{ fontSize: '0.74rem', color: 'var(--text-white)' }}>
                  {lang === 'es' ? 'Tipo Familia & Trabajo' : 'Household & Work Mix'}
                </strong>
                <span className="font-mono-tech" style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>
                  Mix
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '128px' }}>
                <svg viewBox="0 0 128 128" style={{ width: '124px', height: '124px' }}>
                  {(() => {
                    let cumPct = 0;
                    return donutSlices.map((s) => {
                      const dash = (s.pct / 100) * donutCirc;
                      const gap = donutCirc - dash;
                      const offset = -((cumPct / 100) * donutCirc);
                      cumPct += s.pct;
                      return (
                        <circle
                          key={s.label}
                          cx={64}
                          cy={64}
                          r={donutR}
                          fill="transparent"
                          stroke={s.color}
                          strokeWidth="18"
                          strokeDasharray={`${dash - 1.5} ${gap + 1.5}`}
                          strokeDashoffset={offset}
                          transform="rotate(-90 64 64)"
                        />
                      );
                    });
                  })()}
                  <text
                    x="64"
                    y="62"
                    textAnchor="middle"
                    fill={svgTextPrimary}
                    fontSize="13"
                    fontWeight="800"
                    fontFamily="JetBrains Mono"
                  >
                    {activeWorkPct}%
                  </text>
                  <text x="64" y="74" textAnchor="middle" fill={svgTickText} fontSize="8">
                    {lang === 'es' ? 'Trabaja' : 'Employed'}
                  </text>
                </svg>
              </div>
              <div
                className="font-mono-tech"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: '0.2rem',
                  fontSize: '0.58rem',
                  color: 'var(--text-silver)',
                }}
              >
                {donutSlices.map((s) => (
                  <span key={s.label} style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <i style={{ width: '6px', height: '6px', borderRadius: '1px', background: s.color, flexShrink: 0 }} />
                    {s.label}
                  </span>
                ))}
              </div>
            </div>

            {/* SUB-CHART 4: SURVIVAL CURVE M0 - M24 */}
            <div
              style={{
                background: 'var(--bg-inset)',
                border: '1px solid var(--border-hairline)',
                borderRadius: '10px',
                padding: '0.75rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                <strong style={{ fontSize: '0.74rem', color: 'var(--text-white)' }}>
                  {lang === 'es' ? 'Curva de Supervivencia' : 'Survival Curve'}
                </strong>
                <span className="font-mono-tech" style={{ fontSize: '0.62rem', color: 'var(--coral)', fontWeight: 700 }}>
                  M0 – M24
                </span>
              </div>
              <svg viewBox={`0 0 ${survW} ${survH}`} style={{ width: '100%', height: '160px' }}>
                {[0, 20, 40, 60, 80, 100].map((tick) => {
                  const y = getSurvY(tick);
                  return (
                    <g key={tick}>
                      <line
                        x1={survPadL}
                        y1={y}
                        x2={survW - survPadR}
                        y2={y}
                        stroke={svgGridStroke}
                        strokeWidth="1"
                      />
                      <text x={survPadL - 4} y={y + 3} textAnchor="end" fill={svgTickText} fontSize="8">
                        {tick}%
                      </text>
                    </g>
                  );
                })}
                {[0, 2, 4, 6, 8].map((idx) => (
                  <text
                    key={idx}
                    x={getSurvX(idx)}
                    y={survH - 7}
                    textAnchor="middle"
                    fill={svgTextMuted}
                    fontSize="8.5"
                  >
                    M{survivalSteps[idx]}
                  </text>
                ))}
                <path d={`${upperBandD} ${lowerBandD} Z`} fill="rgba(255, 75, 62, 0.18)" />
                <path
                  d={realPathD}
                  fill="none"
                  stroke="#8ca1ad"
                  strokeWidth="1.8"
                  strokeDasharray="3 2"
                />
                <path d={simPathD} fill="none" stroke="#FF4B3E" strokeWidth="2.4" strokeLinecap="round" />

                <g transform={`translate(${survW - 110}, 12)`}>
                  <rect
                    x="0"
                    y="0"
                    width="102"
                    height="28"
                    rx="4"
                    fill={svgLegendBg}
                    stroke={svgLegendBorder}
                  />
                  <line x1="6" y1="9" x2="18" y2="9" stroke="#8ca1ad" strokeWidth="1.8" strokeDasharray="2 2" />
                  <text x="22" y="12" fill={svgTextMuted} fontSize="7.8">
                    {lang === 'es' ? 'Base Real' : 'Real Base'}
                  </text>
                  <line x1="6" y1="20" x2="18" y2="20" stroke="#FF4B3E" strokeWidth="2.2" />
                  <text x="22" y="23" fill={svgTextPrimary} fontSize="7.8" fontWeight="600">
                    {lang === 'es' ? 'Sim. Montecarlo' : 'Sim. Monte Carlo'}
                  </text>
                </g>
              </svg>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
