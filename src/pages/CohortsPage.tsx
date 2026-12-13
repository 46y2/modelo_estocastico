import { Fragment, useEffect, useMemo, useState, type ChangeEvent, type MouseEvent } from 'react';
import { ExpandableCard } from '../components/ExpandableCard';
import { ReportHeader } from '../components/ReportHeader';
import { SimulationDiagnosis } from '../components/SimulationDiagnosis';
import { TablePagination, useTablePagination } from '../components/TablePagination';
import {
  type ClientDatasetProfile,
  type Language,
  parseCsvToRecords,
  type SyntheticRecord,
  type ThemeMode,
} from '../data/advisoryData';
import {
  formatDuracionLabel,
  inferAcademicModalidad,
  inferAcademicNivel,
  IPLACEX_CAREER_CATALOG,
} from '../data/educationCatalog';

interface CohortsPageProps {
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

type DimensionView =
  | 'carrera'
  | 'escuela'
  | 'nivel'
  | 'modalidad'
  | 'duracion'
  | 'segmento'
  | 'edad'
  | 'nse'
  | 'familia'
  | 'trabajo';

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
  sampleCount?: number;
  baseM12: number;
  riskFactor: string;
  sensitivity: CohortSensitivity;
  area?: string;
  carreraId?: string;
  nivel?: string;
  modalidad?: string;
  duracionLabel?: string;
  duracionBimestres?: number;
  arancelClp?: number;
}

interface ComputedCohortLeaf extends CohortProfileItem {
  simCurve: number[];
  baseCurve: number[];
  m12Sim: number;
  m12Base: number;
}

interface ComputedCohortGroup {
  id: string;
  name: string;
  profile: string;
  nuevos: number;
  sampleCount: number;
  m12Sim: number;
  m12Base: number;
  simCurve: number[];
  baseCurve: number[];
  riskFactor: string;
  children: ComputedCohortLeaf[];
}

interface HoverCellState {
  visible: boolean;
  x: number;
  y: number;
  cohortName: string;
  metaLine?: string;
  monthNum: number;
  retPct: number;
  basePct: number;
  activeCount: number;
  nuevos: number;
  churnPct: number;
  riskFactor: string;
}

const TWO_LEVEL_VIEWS: DimensionView[] = ['carrera', 'escuela', 'nivel', 'modalidad', 'duracion'];

function getSecondaryDimensions(
  lang: Language,
  retOffset: number
): Record<'edad' | 'nse' | 'familia' | 'trabajo', CohortProfileItem[]> {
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
  onOpenGeneralReport,
}: CohortsPageProps) {
  const [view, setView] = useState<DimensionView>('carrera');
  const [metricMode, setMetricMode] = useState<MetricMode>('retention');
  const [selectedCohortId, setSelectedCohortId] = useState<string | null>(null);
  const [expandedGroupIds, setExpandedGroupIds] = useState<Record<string, boolean>>({});
  const [expandAllFlag, setExpandAllFlag] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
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
    setSearchQuery('');
    const impParams = activeClient.importedModels?.cohorts?.params;
    if (impParams) {
      setBecas(impParams.becas ?? 15);
      setTutoria(impParams.tutoria ?? 20);
      setMorosidad(impParams.morosidad ?? 12);
      setFlexibilidad(impParams.flexibilidad ?? 18);
    }
    const clientHasEdu =
      activeClient.industry === 'education' ||
      records.some((r) => Boolean(r.carrera || r.area));
    if (!clientHasEdu && TWO_LEVEL_VIEWS.includes(view)) {
      setView('segmento');
    }
  }, [activeClient]);

  // Reset expand default cleanly when switching between Carrera (expanded 2-level) and summary dimensions (collapsed Level 1 -> expandable to Level 2)
  useEffect(() => {
    setExpandedGroupIds({});
    setExpandAllFlag(view === 'carrera');
  }, [view]);

  const isEducation = activeClient.industry === 'education';
  const isIplacex = activeClient.id === 'iplacex-edu' || isEducation;
  const benchmarkRet = activeClient.baseRetentionPct;

  const hasCareerRecords = useMemo(
    () => records.some((r) => Boolean(r.carrera || r.area)),
    [records]
  );

  // Build unified career-level cohort leaves from uploaded records + 46-career catalog
  const careerLeafItems = useMemo<CohortProfileItem[]>(() => {
    const importedProfiles = activeClient.importedModels?.cohorts?.cohort_profiles;
    const importedSum =
      importedProfiles && importedProfiles.length > 0
        ? importedProfiles.reduce((s, p) => s + p.nuevos, 0)
        : 0;
    const cohortUniverse =
      importedSum > 0
        ? importedSum
        : Math.max(1200, Math.round(activeClient.activeUsers * 0.24));

    const careerRecords = records.filter((r) => r.carrera || r.area);

    // Case A: Education client OR uploaded dataset contains career/school rows
    if (isEducation || careerRecords.length > 0) {
      const groupedByCareer = new Map<string, SyntheticRecord[]>();
      careerRecords.forEach((r) => {
        const key = (r.carreraId || r.carrera || r.area || 'General').trim();
        const arr = groupedByCareer.get(key) || [];
        arr.push(r);
        groupedByCareer.set(key, arr);
      });

      const totalWeight =
        IPLACEX_CAREER_CATALOG.reduce((s, c) => s + c.baselineShareWeight, 0) || 100;
      const totalSample = careerRecords.length || 1;
      const items: CohortProfileItem[] = [];
      const seenKeys = new Set<string>();

      // 1) Process catalog programs (enriching with live record metrics when present in records)
      if (isEducation) {
        IPLACEX_CAREER_CATALOG.forEach((prog) => {
          const matchedRows =
            groupedByCareer.get(prog.carreraId) ||
            groupedByCareer.get(prog.carrera) ||
            careerRecords.filter(
              (r) =>
                r.carreraId === prog.carreraId ||
                (r.carrera && r.carrera.toLowerCase() === prog.carrera.toLowerCase())
            );

          seenKeys.add(prog.carreraId);
          seenKeys.add(prog.carrera.toLowerCase());

          const hasLive = matchedRows.length > 0;
          const n = matchedRows.length;
          const avgChurn = hasLive
            ? matchedRows.reduce((s, r) => s + r.churnRiskPct, 0) / n
            : 100 - prog.baselineM12;
          const avgEng = hasLive
            ? Math.round(matchedRows.reduce((s, r) => s + r.engagementIdx, 0) / n)
            : 68;
          const avgBel = hasLive
            ? Math.round(matchedRows.reduce((s, r) => s + r.belongingIdx, 0) / n)
            : 62;
          const firstRow = matchedRows[0];

          const area = firstRow?.area || prog.area;
          const durBim = firstRow?.duracionBimestres || prog.duracionBimestres;
          const durAnos = firstRow?.duracionAnos || prog.duracionAnos;
          const arancel = firstRow?.arancelAnualPromedioClp || prog.arancelAnualPromedioClp;
          const nivel = inferAcademicNivel(prog.carrera, durAnos, firstRow?.nivel);
          const modalidad = inferAcademicModalidad(prog.carrera, area, firstRow?.modalidad);
          const duracionLabel = formatDuracionLabel(durBim, durAnos);

          const baseM12 = hasLive
            ? Math.max(32, Math.min(95, +(100 - avgChurn).toFixed(1)))
            : Math.max(38, Math.min(93, +(prog.baselineM12 + (benchmarkRet - 74.3) * 0.45).toFixed(1)));

          // Proportional calibrated cohort size (when sample < 500, scale to cohortUniverse so Activos N is realistic)
          const nuevos = hasLive
            ? totalSample >= 500
              ? n
              : Math.max(45, Math.round((n / totalSample) * cohortUniverse))
            : Math.max(60, Math.round((prog.baselineShareWeight / totalWeight) * cohortUniverse));

          const arancelM = (arancel / 1_000_000).toFixed(2);
          const nivelShort = nivel.includes('Profesional') ? 'Profesional' : 'TNS';
          const modShort = modalidad.includes('Semipresencial')
            ? 'Semipresencial'
            : modalidad.includes('Labs')
            ? 'Online + Labs'
            : '100% Online';

          items.push({
            id: prog.carreraId,
            carreraId: prog.carreraId,
            name: `${prog.carreraId} · ${prog.carrera}`,
            profile: `${durBim} bim (${durAnos}a) · ${nivelShort} · ${modShort}${hasLive ? ` · n=${n}` : ''} · $${arancelM}M`,
            nuevos,
            sampleCount: n,
            baseM12,
            riskFactor: hasLive
              ? `${prog.riskFactor} (Eng ${avgEng}/100 · Pert ${avgBel}/100)`
              : prog.riskFactor,
            sensitivity: hasLive
              ? {
                  becas: +(Math.min(0.45, Math.max(0.14, prog.sensitivity.becas * 0.7 + (avgChurn / 100) * 0.25))).toFixed(2),
                  tutoria: +(Math.min(0.48, Math.max(0.18, prog.sensitivity.tutoria * 0.7 + ((100 - avgEng) / 100) * 0.3))).toFixed(2),
                  morosidad: +(Math.min(0.42, Math.max(0.12, prog.sensitivity.morosidad * 0.75 + (avgChurn / 100) * 0.2))).toFixed(2),
                  flexibilidad: prog.sensitivity.flexibilidad,
                }
              : prog.sensitivity,
            area,
            nivel,
            modalidad,
            duracionLabel,
            duracionBimestres: durBim,
            arancelClp: arancel,
          });
        });
      }

      // 2) Add any extra careers present in uploaded records not in the preset 46-career catalog
      groupedByCareer.forEach((rows, key) => {
        const first = rows[0];
        const cId = first.carreraId || key;
        const cName = first.carrera || first.area || key;
        if (seenKeys.has(cId) || seenKeys.has(cName.toLowerCase())) return;

        const n = rows.length;
        const avgChurn = rows.reduce((s, r) => s + r.churnRiskPct, 0) / n;
        const avgEng = Math.round(rows.reduce((s, r) => s + r.engagementIdx, 0) / n);
        const area = first.area || 'General';
        const durBim = first.duracionBimestres || 10;
        const durAnos = first.duracionAnos || +(durBim / 5).toFixed(1);
        const nivel = inferAcademicNivel(cName, durAnos, first.nivel);
        const modalidad = inferAcademicModalidad(cName, area, first.modalidad);
        const duracionLabel = formatDuracionLabel(durBim, durAnos);
        const arancel = first.arancelAnualPromedioClp || Math.round(activeClient.annualArpuUsd * 950);

        items.push({
          id: `dyn-${cId}`,
          carreraId: first.carreraId,
          name: first.carreraId ? `${first.carreraId} · ${cName}` : cName,
          profile: `${durBim} bim (${durAnos}a) · ${nivel.split(' ')[0]} · ${modalidad} · n=${n}`,
          nuevos: totalSample >= 500 ? n : Math.max(40, Math.round((n / totalSample) * cohortUniverse)),
          sampleCount: n,
          baseM12: Math.max(30, Math.min(95, +(100 - avgChurn).toFixed(1))),
          riskFactor: `Calibrado desde ${n} registros (${area} · Eng ${avgEng}/100)`,
          sensitivity: {
            becas: +(0.18 + (avgChurn / 100) * 0.28).toFixed(2),
            tutoria: +(0.22 + ((100 - avgEng) / 100) * 0.25).toFixed(2),
            morosidad: +(0.16 + (avgChurn / 100) * 0.25).toFixed(2),
            flexibilidad: modalidad.includes('Online') ? 0.30 : 0.22,
          },
          area,
          nivel,
          modalidad,
          duracionLabel,
          duracionBimestres: durBim,
          arancelClp: arancel,
        });
      });

      return items;
    }

    // Case B: Non-education clients without career records -> imported profiles or segments
    if (importedProfiles && importedProfiles.length > 0) {
      return importedProfiles.map((p) => ({
        ...p,
        area: p.name,
        nivel: activeClient.industryLabel[lang],
        modalidad: 'Omnicanal',
        duracionLabel: 'Ciclo 12 Meses',
        duracionBimestres: 12,
      }));
    }

    const sampleBase = Math.max(1200, Math.min(3200, Math.round(activeClient.activeUsers * 0.04)));
    return activeClient.segments.map((seg, idx) => ({
      id: seg.id,
      name: seg.name[lang],
      profile: `Share ${seg.sharePct}% · Belonging ${seg.belongingScore}/100 · Eng ${seg.engagementScore}/100`,
      nuevos: Math.max(95, Math.round((seg.sharePct / 100) * sampleBase)),
      baseM12: Math.max(38, Math.min(94, 100 - seg.baseChurnPct)),
      riskFactor: seg.primaryDriver[lang],
      sensitivity: {
        becas: +(0.18 + (seg.priceSensitivity / 100) * 0.34).toFixed(2),
        tutoria: +(0.22 + ((100 - seg.engagementScore) / 100) * 0.24).toFixed(2),
        morosidad: +(0.15 + (seg.priceSensitivity / 100) * 0.3).toFixed(2),
        flexibilidad: +(0.16 + idx * 0.07).toFixed(2),
      },
      area: seg.name[lang],
      nivel: activeClient.industryLabel[lang],
      modalidad: 'Estándar',
      duracionLabel: 'Ciclo 12 Meses',
      duracionBimestres: 12,
    }));
  }, [activeClient, isEducation, records, benchmarkRet, lang]);

  const secondaryDimensions = useMemo(() => {
    const retOffset = isIplacex ? 0 : benchmarkRet - 74.3;
    return getSecondaryDimensions(lang, retOffset);
  }, [isIplacex, benchmarkRet, lang]);

  // Build Latent Segments as cohort rows calibrated against uploaded/live records
  const segmentoItems = useMemo<CohortProfileItem[]>(() => {
    const importedProfiles = activeClient.importedModels?.cohorts?.cohort_profiles;
    const importedSum =
      importedProfiles && importedProfiles.length > 0
        ? importedProfiles.reduce((s, p) => s + p.nuevos, 0)
        : 0;
    const cohortUniverse =
      importedSum > 0
        ? importedSum
        : Math.max(1200, Math.round(activeClient.activeUsers * 0.24));

    return activeClient.segments.map((seg) => {
      const matched = records.filter(
        (r) =>
          r.segment.trim().toLowerCase() === seg.name.es.trim().toLowerCase() ||
          r.segment.trim().toLowerCase() === seg.name.en.trim().toLowerCase()
      );
      const n = matched.length;
      const avgChurn =
        n > 0
          ? matched.reduce((s, r) => s + r.churnRiskPct, 0) / n
          : seg.baseChurnPct;
      const baseRetFromSeg = 100 - seg.baseChurnPct;
      const blendedM12 =
        n > 0 ? +(baseRetFromSeg * 0.55 + (100 - avgChurn) * 0.45).toFixed(1) : baseRetFromSeg;
      const baseM12 = Math.max(32, Math.min(95, blendedM12));

      // Top cohort composition inside this segment (areas / modalities)
      const areaCounts = new Map<string, number>();
      matched.forEach((r) => {
        const key = (r.area || r.modalidad || '').trim();
        if (key) areaCounts.set(key, (areaCounts.get(key) || 0) + 1);
      });
      const topAreas = Array.from(areaCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2)
        .map(([lbl, cnt]) => `${lbl} (${Math.round((cnt / Math.max(1, n)) * 100)}%)`)
        .join(' · ');

      const nuevos = Math.max(90, Math.round((seg.sharePct / 100) * cohortUniverse));

      return {
        id: `seg-${seg.id}`,
        name: seg.name[lang],
        profile: `${seg.sharePct}% base · Belonging ${seg.belongingScore}/100 · Eng ${seg.engagementScore}/100${topAreas ? ` · ${topAreas}` : ''}`,
        nuevos,
        sampleCount: n,
        baseM12,
        riskFactor: seg.primaryDriver[lang],
        sensitivity: {
          becas: +(0.18 + (seg.priceSensitivity / 100) * 0.34).toFixed(2),
          tutoria: +(0.2 + ((100 - seg.engagementScore) / 100) * 0.28).toFixed(2),
          morosidad: +(0.15 + (seg.priceSensitivity / 100) * 0.32).toFixed(2),
          flexibilidad: +(0.18 + ((100 - seg.belongingScore) / 100) * 0.25).toFixed(2),
        },
      };
    });
  }, [activeClient, records, lang]);

  const computeCohortCurve = (cohort: CohortProfileItem, useBaseline: boolean): number[] => {
    const sens = cohort.sensitivity;
    let deltaM12 = 0;

    if (!useBaseline) {
      deltaM12 += (becas / 100) * 26 * sens.becas;
      deltaM12 += (tutoria / 100) * 22 * sens.tutoria;
      deltaM12 -= ((morosidad - 10) / 100) * 34 * sens.morosidad;
      deltaM12 += (flexibilidad / 100) * 24 * sens.flexibilidad;
      const jitter = (seededRandom(monteCarloSeed + cohort.nuevos + cohort.baseM12) - 0.5) * 1.4;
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

  const isTwoLevelView = TWO_LEVEL_VIEWS.includes(view);

  // Compute simulated & baseline curves for active view's leaves
  const computedLeaves = useMemo<ComputedCohortLeaf[]>(() => {
    const rawList = isTwoLevelView
      ? careerLeafItems
      : view === 'segmento'
      ? segmentoItems
      : secondaryDimensions[view as 'edad' | 'nse' | 'familia' | 'trabajo'];

    return rawList.map((c) => {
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
  }, [isTwoLevelView, careerLeafItems, segmentoItems, secondaryDimensions, view, becas, tutoria, morosidad, flexibilidad, monteCarloSeed]);

  // Build 2-level groups when in a 2-level dimension
  const computedGroups = useMemo<ComputedCohortGroup[]>(() => {
    if (!isTwoLevelView) return [];

    const groupMap = new Map<string, ComputedCohortLeaf[]>();
    const durOrder = new Map<string, number>();

    computedLeaves.forEach((leaf) => {
      const groupKey =
        view === 'carrera' || view === 'escuela'
          ? leaf.area || 'General'
          : view === 'nivel'
          ? leaf.nivel || 'Estándar'
          : view === 'modalidad'
          ? leaf.modalidad || '100% Online'
          : leaf.duracionLabel || '10 Bimestres (2 años)';

      if (leaf.duracionBimestres) {
        durOrder.set(groupKey, leaf.duracionBimestres);
      }

      const arr = groupMap.get(groupKey) || [];
      arr.push(leaf);
      groupMap.set(groupKey, arr);
    });

    const entries = Array.from(groupMap.entries());
    if (view === 'duracion') {
      entries.sort((a, b) => (durOrder.get(a[0]) || 99) - (durOrder.get(b[0]) || 99));
    } else {
      entries.sort((a, b) => {
        const sumA = a[1].reduce((s, r) => s + r.nuevos, 0);
        const sumB = b[1].reduce((s, r) => s + r.nuevos, 0);
        return sumB - sumA;
      });
    }

    return entries.map(([groupName, children], idx) => {
      const totalN = children.reduce((s, c) => s + c.nuevos, 0) || 1;
      const sampleCount = children.reduce((s, c) => s + (c.sampleCount || 0), 0);
      const simCurve = Array.from({ length: 12 }, (_, m) =>
        Math.round(children.reduce((s, c) => s + c.simCurve[m] * c.nuevos, 0) / totalN)
      );
      const baseCurve = Array.from({ length: 12 }, (_, m) =>
        Math.round(children.reduce((s, c) => s + c.baseCurve[m] * c.nuevos, 0) / totalN)
      );
      const m12Sim = simCurve[11];
      const m12Base = baseCurve[11];

      const sortedChildren = [...children].sort((a, b) => b.nuevos - a.nuevos);
      const lowestChild = [...children].sort((a, b) => a.m12Sim - b.m12Sim)[0];

      return {
        id: `grp-${view}-${idx}-${groupName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        name: groupName,
        profile:
          lang === 'es'
            ? `${children.length} ${children.length === 1 ? 'carrera' : 'carreras'}${sampleCount > 0 ? ` · ${sampleCount} reg.` : ''} · Base M12 ${m12Base}%`
            : `${children.length} programs${sampleCount > 0 ? ` · ${sampleCount} rows` : ''} · M12 Base ${m12Base}%`,
        nuevos: totalN,
        sampleCount,
        m12Sim,
        m12Base,
        simCurve,
        baseCurve,
        riskFactor: lowestChild
          ? `${lang === 'es' ? 'Mayor exposición en' : 'Peak risk in'} ${lowestChild.name}: ${lowestChild.riskFactor}`
          : 'Riesgo agregado de cohorte',
        children: sortedChildren,
      };
    });
  }, [isTwoLevelView, computedLeaves, view, lang]);

  // Filter leaves/groups by search query
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredGroups = useMemo(() => {
    if (!isTwoLevelView) return [];
    if (!normalizedQuery) return computedGroups;
    return computedGroups
      .map((grp) => {
        const groupMatches = grp.name.toLowerCase().includes(normalizedQuery);
        const matchingChildren = groupMatches
          ? grp.children
          : grp.children.filter(
              (c) =>
                c.name.toLowerCase().includes(normalizedQuery) ||
                c.profile.toLowerCase().includes(normalizedQuery)
            );
        if (matchingChildren.length === 0) return null;
        return { ...grp, children: matchingChildren };
      })
      .filter((g): g is ComputedCohortGroup => g !== null);
  }, [isTwoLevelView, computedGroups, normalizedQuery]);

  const groupsPag = useTablePagination(
    filteredGroups,
    5,
    `${activeClient.id}-${view}-${normalizedQuery}`
  );
  const leavesPag = useTablePagination(
    computedLeaves,
    10,
    `${activeClient.id}-${view}`
  );

  // Determine active leaves for KPI & Survival Curve (NEVER double-counting parents + children)
  const activeLeaves = useMemo<ComputedCohortLeaf[]>(() => {
    if (!selectedCohortId) return computedLeaves;

    if (isTwoLevelView) {
      const matchedGroup = computedGroups.find((g) => g.id === selectedCohortId);
      if (matchedGroup) return matchedGroup.children;
    }

    const matchedLeaf = computedLeaves.filter((l) => l.id === selectedCohortId);
    return matchedLeaf.length > 0 ? matchedLeaf : computedLeaves;
  }, [selectedCohortId, isTwoLevelView, computedGroups, computedLeaves]);

  const selectedLabel = useMemo(() => {
    if (!selectedCohortId) return null;
    const grp = computedGroups.find((g) => g.id === selectedCohortId);
    if (grp) return grp.name;
    const leaf = computedLeaves.find((l) => l.id === selectedCohortId);
    return leaf ? leaf.name : null;
  }, [selectedCohortId, computedGroups, computedLeaves]);

  const kpis = useMemo(() => {
    const totalStudents = activeLeaves.reduce((acc, r) => acc + r.nuevos, 0) || 1;
    const weightedSimM12 =
      activeLeaves.reduce((acc, r) => acc + r.m12Sim * r.nuevos, 0) / totalStudents;
    const weightedBaseM12 =
      activeLeaves.reduce((acc, r) => acc + r.m12Base * r.nuevos, 0) / totalStudents;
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
  }, [activeLeaves]);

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
            onCalibrateFromRecords(parsed, {
              name: file.name,
              fileName: file.name,
              sourceType: 'json_package',
            });
            setFileMsg(
              lang === 'es'
                ? `✓ ${parsed.length} registros JSON cargados y todas las cohortes (carreras, escuelas, nivel, modalidad y duración) calibradas`
                : `✓ ${parsed.length} JSON records loaded & all cohort dimensions calibrated`
            );
          } else if (Array.isArray(parsed.dataset_registros) && parsed.dataset_registros.length > 0) {
            onCalibrateFromRecords(parsed.dataset_registros, {
              name: file.name,
              fileName: file.name,
              sourceType: 'json_package',
            });
            setFileMsg(
              lang === 'es'
                ? `✓ ${parsed.dataset_registros.length} registros JSON cargados y matriz calibrada`
                : `✓ ${parsed.dataset_registros.length} JSON records loaded & cohort matrix calibrated`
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
          onCalibrateFromRecords(rows, {
            name: file.name,
            fileName: file.name,
            sourceType: 'csv',
          });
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
      groups: isTwoLevelView
        ? computedGroups.map((g) => ({
            group: g.name,
            nuevos: g.nuevos,
            m12Base: g.m12Base,
            m12Sim: g.m12Sim,
            carreras: g.children.map((c) => ({
              id: c.carreraId || c.id,
              name: c.name,
              nivel: c.nivel,
              modalidad: c.modalidad,
              duracion: c.duracionLabel,
              nuevos: c.nuevos,
              m12Base: c.m12Base,
              m12Sim: c.m12Sim,
              curveM1toM12: c.simCurve,
            })),
          }))
        : undefined,
      cohorts: computedLeaves.map((r) => ({
        name: r.name,
        area: r.area,
        nivel: r.nivel,
        modalidad: r.modalidad,
        duracion: r.duracionLabel,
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
    row: {
      name: string;
      nuevos: number;
      simCurve: number[];
      baseCurve: number[];
      riskFactor: string;
    },
    monthIdx: number,
    metaLine?: string
  ) => {
    const retPct = row.simCurve[monthIdx];
    const activeCount = Math.round(row.nuevos * (retPct / 100));
    const pad = 14;
    let left = e.clientX + pad;
    let top = e.clientY + pad;
    if (left + 285 > window.innerWidth) left = e.clientX - 285;
    if (top + 185 > window.innerHeight) top = e.clientY - 185;

    setHoverCell({
      visible: true,
      x: left,
      y: top,
      cohortName: row.name,
      metaLine,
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
    if (left + 285 > window.innerWidth) left = e.clientX - 285;
    if (top + 185 > window.innerHeight) top = e.clientY - 185;
    setHoverCell((prev) => ({ ...prev, x: left, y: top }));
  };

  const isGroupExpanded = (groupId: string) => {
    if (normalizedQuery.length > 0) return true;
    if (groupId in expandedGroupIds) return expandedGroupIds[groupId];
    return expandAllFlag;
  };

  const toggleGroupExpand = (groupId: string) => {
    setExpandedGroupIds((prev) => {
      const current = groupId in prev ? prev[groupId] : expandAllFlag;
      return { ...prev, [groupId]: !current };
    });
  };

  const handleToggleAllGroups = () => {
    const next = !expandAllFlag;
    setExpandAllFlag(next);
    setExpandedGroupIds({});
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
    ...(isEducation || hasCareerRecords
      ? [
          {
            key: 'carrera' as DimensionView,
            label:
              lang === 'es'
                ? `Carrera (${careerLeafItems.length})`
                : `Program (${careerLeafItems.length})`,
          },
          { key: 'escuela' as DimensionView, label: lang === 'es' ? 'Escuela' : 'School' },
          { key: 'nivel' as DimensionView, label: lang === 'es' ? 'Nivel' : 'Level' },
          { key: 'modalidad' as DimensionView, label: lang === 'es' ? 'Modalidad' : 'Modality' },
          { key: 'duracion' as DimensionView, label: lang === 'es' ? 'Duración' : 'Duration' },
        ]
      : []),
    {
      key: 'segmento',
      label:
        lang === 'es'
          ? `Segmento (${activeClient.segments.length})`
          : `Segment (${activeClient.segments.length})`,
    },
    { key: 'edad', label: lang === 'es' ? 'Edad' : 'Age' },
    { key: 'nse', label: lang === 'es' ? 'Nivel Socioeconómico' : 'Income Tier' },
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

  // Chart 1 data (Level-1 groups when in 2-level view, or selected group's top 5 careers, or top 4-5 demographic rows)
  const chart1Sample = useMemo(() => {
    if (isTwoLevelView) {
      const selectedGroup = computedGroups.find((g) => g.id === selectedCohortId);
      if (selectedGroup) {
        return selectedGroup.children.slice(0, 5).map((c) => ({
          id: c.id,
          name: c.name.replace(/^CAR-\d+\s*·\s*/i, ''),
          m12Sim: c.m12Sim,
        }));
      }
      return computedGroups.slice(0, 5).map((g) => ({
        id: g.id,
        name: g.name,
        m12Sim: g.m12Sim,
      }));
    }
    return computedLeaves.slice(0, 5).map((c) => ({
      id: c.id,
      name: c.name,
      m12Sim: c.m12Sim,
    }));
  }, [isTwoLevelView, computedGroups, computedLeaves, selectedCohortId]);

  const chart1Colors = ['#FF4B3E', '#f56c4e', '#f78c66', '#f9a982', '#fbc09d'];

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

  const totalMatrixStudents = computedLeaves.reduce((s, r) => s + r.nuevos, 0);
  const distinctSchoolsCount = useMemo(
    () => new Set(careerLeafItems.map((c) => c.area).filter(Boolean)).size,
    [careerLeafItems]
  );

  const lowestLeaf = useMemo(
    () => [...activeLeaves].sort((a, b) => a.m12Sim - b.m12Sim)[0],
    [activeLeaves]
  );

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
            width: '270px',
            color: '#F4F6F8',
            boxShadow: '0 16px 34px rgba(0,0,0,0.55)',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.4rem',
              borderBottom: '1px solid rgba(255,255,255,0.14)',
              paddingBottom: '0.4rem',
              marginBottom: '0.45rem',
            }}
          >
            <strong style={{ fontSize: '0.76rem', lineHeight: 1.2 }}>{hoverCell.cohortName}</strong>
            <span
              className="font-mono-tech"
              style={{
                fontSize: '0.64rem',
                padding: '0.15rem 0.45rem',
                borderRadius: '5px',
                background: 'rgba(255,75,62,0.2)',
                color: '#FF7066',
                fontWeight: 700,
                flexShrink: 0,
              }}
            >
              M{hoverCell.monthNum}
            </span>
          </div>
          {hoverCell.metaLine && (
            <div style={{ fontSize: '0.64rem', color: '#9fb2bd', marginBottom: '0.4rem' }}>
              {hoverCell.metaLine}
            </div>
          )}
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
      <ReportHeader
        eyebrow="MODELO 05 · COHORT ANALYSIS & MULTIDIMENSIONAL SURVIVAL (M1–M24)"
        title={`${lang === 'es' ? 'COHORT ANALYSIS: RETENCIÓN & CHURN' : 'COHORT ANALYSIS: RETENTION & CHURN'} · ${activeClient.clientName.split('·')[0].split('—')[0].trim()}`}
        description={
          lang === 'es'
            ? `Matriz multidimensional en 2 niveles (${distinctSchoolsCount} Escuelas · ${careerLeafItems.length} Carreras) · Universo cohorte N=${totalMatrixStudents.toLocaleString()} (${records.length} registros activos cargados).`
            : `2-level multidimensional cohort matrix (${distinctSchoolsCount} Schools · ${careerLeafItems.length} Programs) · Cohort universe N=${totalMatrixStudents.toLocaleString()} (${records.length} loaded rows).`
        }
        actions={
          <>
            <label className="btn-outline" style={{ cursor: 'pointer' }}>
              {lang === 'es' ? 'Cargar CSV / JSON' : 'Load CSV / JSON'}
              <input type="file" accept=".csv,.json" onChange={handleFileUpload} style={{ display: 'none' }} />
            </label>
            <button type="button" className="btn-outline" onClick={handleExportScenario}>
              {lang === 'es' ? 'Exportar Escenario' : 'Export Scenario'}
            </button>
            <button
              type="button"
              className="btn-primary"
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
              style={{ padding: '0.42rem 0.78rem', fontSize: '0.7rem' }}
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
            background: 'var(--bg-inset)',
            color: 'var(--text-white)',
            border: '1px solid var(--border-hairline)',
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
            <div className="kpi-tile-val" style={{ fontSize: '1.24rem' }}>
              {selectedCohortId
                ? `${activeLeaves.length} ${
                    view === 'segmento'
                      ? activeLeaves.length === 1
                        ? lang === 'es'
                          ? 'Segmento'
                          : 'Segment'
                        : lang === 'es'
                        ? 'Segmentos'
                        : 'Segments'
                      : activeLeaves.length === 1
                      ? lang === 'es'
                        ? 'Carrera'
                        : 'Program'
                      : lang === 'es'
                      ? 'Carreras'
                      : 'Programs'
                  }`
                : isTwoLevelView
                ? `${computedGroups.length} ${lang === 'es' ? 'Grupos' : 'Groups'} · ${computedLeaves.length} ${lang === 'es' ? 'Carreras' : 'Programs'}`
                : view === 'segmento'
                ? `${computedLeaves.length} ${lang === 'es' ? 'Segmentos' : 'Segments'}`
                : `${computedLeaves.length} ${lang === 'es' ? 'Cohortes' : 'Cohorts'}`}
            </div>
            <div className="kpi-tile-sub">
              {kpis.totalStudents.toLocaleString()} {activeClient.monteCarlo.unitLabel} ·{' '}
              {selectedLabel || viewTabs.find((v) => v.key === view)?.label}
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

      {/* MAIN GRID: LEFT (12-MONTH 2-LEVEL HEATMAP MATRIX) + RIGHT (05 2x2 CHURN CHARTS) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
          gap: '1.25rem',
          alignItems: 'stretch',
        }}
      >
        {/* LEFT PANEL: 7/12 ON WIDE SCREENS */}
        <ExpandableCard
          lang={lang}
          className="col-span-12 xl:col-span-7"
          style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
          modalTitle={
            lang === 'es'
              ? 'Matriz de Retención por Cohortes (2 Niveles · M1–M12)'
              : '2-Level Cohort Retention Heatmap (M1–M12)'
          }
          title={
            lang === 'es'
              ? 'MATRIZ DE RETENCIÓN POR COHORTES (2 NIVELES · M1–M12)'
              : '2-LEVEL COHORT RETENTION HEATMAP (M1–M12)'
          }
          badge={
            isTwoLevelView
              ? `${filteredGroups.length} ${lang === 'es' ? 'GRUPOS' : 'GROUPS'}`
              : `${computedLeaves.length} ${lang === 'es' ? 'COHORTES' : 'COHORTS'}`
          }
        >
          <div>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
                marginBottom: '0.85rem',
              }}
            >
              <div>
                <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', margin: 0 }}>
                  {isTwoLevelView
                    ? lang === 'es'
                      ? 'Nivel 1 (Agrupador) expandible a Nivel 2 (Carreras) · Clic en fila para aislar en KPIs y curva'
                      : 'Level 1 (Group) expandable to Level 2 (Programs) · Click any row to isolate KPIs & curve'
                    : lang === 'es'
                    ? 'Haz clic en una fila para aislarla en KPIs y curva • Pasa el cursor sobre cada celda para detalle'
                    : 'Click any row to isolate in KPIs & survival curve • Hover any cell for diagnostics'}
                </p>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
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
                {isTwoLevelView && (
                  <button
                    type="button"
                    className="btn-outline"
                    style={{ padding: '0.35rem 0.65rem', fontSize: '0.68rem' }}
                    onClick={handleToggleAllGroups}
                  >
                    {expandAllFlag
                      ? lang === 'es'
                        ? '▾ Solo Nivel 1'
                        : '▾ Level 1 Only'
                      : lang === 'es'
                      ? `▸ Expandir (${computedLeaves.length})`
                      : `▸ Expand (${computedLeaves.length})`}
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

            {isTwoLevelView && (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.6rem',
                  marginBottom: '0.75rem',
                }}
              >
                <input
                  type="text"
                  className="quant-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    lang === 'es'
                      ? `Buscar entre ${computedLeaves.length} carreras o grupos...`
                      : `Filter ${computedLeaves.length} programs or groups...`
                  }
                  style={{
                    maxWidth: '300px',
                    padding: '0.38rem 0.7rem',
                    fontSize: '0.74rem',
                  }}
                />
                <span className="font-mono-tech" style={{ fontSize: '0.66rem', color: 'var(--text-muted)' }}>
                  {hasCareerRecords
                    ? lang === 'es'
                      ? `✓ Calibrado con ${records.filter((r) => r.carrera || r.area).length} registros reales`
                      : `✓ Calibrated from ${records.filter((r) => r.carrera || r.area).length} loaded records`
                    : lang === 'es'
                    ? `Catálogo oficial (${computedLeaves.length} carreras)`
                    : `Official catalog (${computedLeaves.length} programs)`}
                </span>
              </div>
            )}

            <div className="tech-table-wrap" style={{ maxHeight: '590px', overflowY: 'auto' }}>
              <table className="tech-table" style={{ minWidth: '740px' }}>
                <thead>
                  <tr>
                    <th
                      style={{
                        position: 'sticky',
                        top: 0,
                        left: 0,
                        zIndex: 25,
                        background: 'var(--bg-panel)',
                        minWidth: '215px',
                      }}
                    >
                      {isTwoLevelView
                        ? lang === 'es'
                          ? 'Nivel 1 (Dimensión) / Nivel 2 (Carrera)'
                          : 'Level 1 (Dimension) / Level 2 (Program)'
                        : lang === 'es'
                        ? 'Cohorte / Perfil'
                        : 'Cohort / Profile'}
                    </th>
                    <th style={{ position: 'sticky', top: 0, zIndex: 20, background: 'var(--bg-panel)', textAlign: 'center', width: '62px' }}>
                      {lang === 'es' ? 'Nuevos' : 'Size'}
                    </th>
                    {Array.from({ length: 12 }, (_, i) => (
                      <th
                        key={i}
                        style={{
                          position: 'sticky',
                          top: 0,
                          zIndex: 20,
                          background: 'var(--bg-panel)',
                          textAlign: 'center',
                          padding: '0.65rem 0.25rem',
                        }}
                      >
                        M{i + 1}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {isTwoLevelView
                    ? groupsPag.pageItems.map((grp) => {
                        const expanded = isGroupExpanded(grp.id);
                        const isGrpSelected = selectedCohortId === grp.id;
                        const isGrpDimmed =
                          selectedCohortId !== null &&
                          !isGrpSelected &&
                          !grp.children.some((c) => c.id === selectedCohortId);

                        return (
                          <Fragment key={grp.id}>
                            {/* LEVEL 1: PARENT DIMENSION ROW */}
                            <tr
                              style={{
                                opacity: isGrpDimmed ? 0.48 : 1,
                                background: isGrpSelected ? 'var(--coral-soft)' : 'var(--bg-inset)',
                                transition: 'opacity 0.15s ease',
                              }}
                            >
                              <td
                                style={{
                                  position: 'sticky',
                                  left: 0,
                                  zIndex: 12,
                                  background: isGrpSelected ? 'var(--bg-card-elevated)' : 'var(--bg-panel)',
                                  borderRight: '1px solid var(--border-hairline)',
                                  borderTop: '1px solid var(--border-strong)',
                                  padding: '0.52rem 0.65rem',
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                  <button
                                    type="button"
                                    aria-label={expanded ? 'Collapse group' : 'Expand group'}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleGroupExpand(grp.id);
                                    }}
                                    className="font-mono-tech"
                                    style={{
                                      width: '20px',
                                      height: '20px',
                                      borderRadius: '4px',
                                      border: '1px solid var(--border-hairline)',
                                      background: 'var(--bg-card)',
                                      color: 'var(--text-white)',
                                      fontSize: '0.68rem',
                                      cursor: 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      flexShrink: 0,
                                    }}
                                  >
                                    {expanded ? '▾' : '▸'}
                                  </button>
                                  <div
                                    onClick={() =>
                                      setSelectedCohortId((prev) => (prev === grp.id ? null : grp.id))
                                    }
                                    style={{ cursor: 'pointer', minWidth: 0, flex: 1 }}
                                  >
                                    <div
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: '0.35rem',
                                      }}
                                    >
                                      <span
                                        style={{
                                          fontWeight: 700,
                                          fontSize: '0.78rem',
                                          color: 'var(--text-white)',
                                        }}
                                      >
                                        {grp.name}
                                      </span>
                                      {isGrpSelected && (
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
                                      className="font-mono-tech"
                                      style={{
                                        fontSize: '0.61rem',
                                        color: 'var(--text-muted)',
                                        whiteSpace: 'nowrap',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                      }}
                                    >
                                      {grp.profile}
                                    </div>
                                  </div>
                                </div>
                              </td>

                              <td
                                className="font-mono-tech"
                                style={{
                                  textAlign: 'center',
                                  fontWeight: 700,
                                  fontSize: '0.74rem',
                                  color: 'var(--text-white)',
                                  borderTop: '1px solid var(--border-strong)',
                                  padding: '0.45rem 0.35rem',
                                }}
                              >
                                {grp.nuevos.toLocaleString()}
                              </td>

                              {grp.simCurve.map((retPct, mIdx) => {
                                const cellStyle = getHeatmapStyle(retPct);
                                const activeCount = Math.round(grp.nuevos * (retPct / 100));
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
                                    onMouseEnter={(e) =>
                                      handleCellEnter(
                                        e,
                                        grp,
                                        mIdx,
                                        `${grp.children.length} ${lang === 'es' ? 'carreras agregadas' : 'aggregated programs'}`
                                      )
                                    }
                                    onMouseMove={handleCellMove}
                                    onMouseLeave={() =>
                                      setHoverCell((prev) => ({ ...prev, visible: false }))
                                    }
                                    style={{
                                      padding: '2px',
                                      textAlign: 'center',
                                      borderTop: '1px solid var(--border-strong)',
                                    }}
                                  >
                                    <div
                                      className="font-mono-tech"
                                      style={{
                                        backgroundColor: cellStyle.bg,
                                        color: cellStyle.text,
                                        borderRadius: '5px',
                                        padding: '0.38rem 0.15rem',
                                        fontWeight: 800,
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

                            {/* LEVEL 2: CHILD CAREER ROWS */}
                            {expanded &&
                              grp.children.map((row) => {
                                const isSelected = selectedCohortId === row.id;
                                const isDimmed =
                                  selectedCohortId !== null &&
                                  !isSelected &&
                                  selectedCohortId !== grp.id;
                                const metaLine = [
                                  row.area,
                                  row.nivel?.split(' (')[0],
                                  row.modalidad,
                                  row.duracionLabel,
                                  row.sampleCount ? `n=${row.sampleCount} reg.` : undefined,
                                ]
                                  .filter(Boolean)
                                  .join(' · ');

                                return (
                                  <tr
                                    key={`${grp.id}-${row.id}`}
                                    style={{
                                      opacity: isDimmed ? 0.42 : 1,
                                      background: isSelected ? 'var(--coral-soft)' : 'transparent',
                                      transition: 'opacity 0.15s ease',
                                    }}
                                  >
                                    <td
                                      onClick={() =>
                                        setSelectedCohortId((prev) =>
                                          prev === row.id ? null : row.id
                                        )
                                      }
                                      style={{
                                        position: 'sticky',
                                        left: 0,
                                        zIndex: 10,
                                        cursor: 'pointer',
                                        background: isSelected
                                          ? 'var(--bg-card-elevated)'
                                          : 'var(--bg-card)',
                                        borderRight: '1px solid var(--border-hairline)',
                                        padding: '0.42rem 0.65rem 0.42rem 1.75rem',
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
                                        <span
                                          style={{
                                            fontWeight: 600,
                                            fontSize: '0.73rem',
                                            color: 'var(--text-silver)',
                                          }}
                                        >
                                          <span style={{ color: 'var(--text-muted)', marginRight: '0.3rem' }}>
                                            ↳
                                          </span>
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
                                          fontSize: '0.61rem',
                                          color: 'var(--text-muted)',
                                          maxWidth: '210px',
                                          whiteSpace: 'nowrap',
                                          overflow: 'hidden',
                                          textOverflow: 'ellipsis',
                                          paddingLeft: '0.85rem',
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
                                        fontSize: '0.71rem',
                                        color: 'var(--text-silver)',
                                        padding: '0.38rem 0.35rem',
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
                                          onMouseEnter={(e) => handleCellEnter(e, row, mIdx, metaLine)}
                                          onMouseMove={handleCellMove}
                                          onMouseLeave={() =>
                                            setHoverCell((prev) => ({ ...prev, visible: false }))
                                          }
                                          style={{ padding: '2px', textAlign: 'center' }}
                                        >
                                          <div
                                            className="font-mono-tech"
                                            style={{
                                              backgroundColor: cellStyle.bg,
                                              color: cellStyle.text,
                                              borderRadius: '4px',
                                              padding: '0.32rem 0.12rem',
                                              fontWeight: 700,
                                              fontSize: '0.65rem',
                                              cursor: 'pointer',
                                              userSelect: 'none',
                                              opacity: 0.94,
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
                          </Fragment>
                        );
                      })
                    : leavesPag.pageItems.map((row) => {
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
                              onClick={() =>
                                setSelectedCohortId((prev) => (prev === row.id ? null : row.id))
                              }
                              style={{
                                position: 'sticky',
                                left: 0,
                                zIndex: 10,
                                cursor: 'pointer',
                                background: isSelected
                                  ? 'var(--bg-card-elevated)'
                                  : 'var(--bg-card)',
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
                                <span
                                  style={{
                                    fontWeight: 700,
                                    fontSize: '0.78rem',
                                    color: 'var(--text-white)',
                                  }}
                                >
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
                                  maxWidth: '205px',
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
                                  onMouseLeave={() =>
                                    setHoverCell((prev) => ({ ...prev, visible: false }))
                                  }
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
            {isTwoLevelView ? (
              <TablePagination
                lang={lang}
                page={groupsPag.page}
                pageSize={groupsPag.pageSize}
                totalItems={groupsPag.totalItems}
                totalPages={groupsPag.totalPages}
                startIndex={groupsPag.startIndex}
                endIndex={groupsPag.endIndex}
                onPageChange={groupsPag.setPage}
                onPageSizeChange={groupsPag.setPageSize}
                pageSizeOptions={[5, 10, 25]}
                itemLabel={{ es: 'grupos', en: 'groups' }}
              />
            ) : (
              <TablePagination
                lang={lang}
                page={leavesPag.page}
                pageSize={leavesPag.pageSize}
                totalItems={leavesPag.totalItems}
                totalPages={leavesPag.totalPages}
                startIndex={leavesPag.startIndex}
                endIndex={leavesPag.endIndex}
                onPageChange={leavesPag.setPage}
                onPageSizeChange={leavesPag.setPageSize}
                pageSizeOptions={[5, 10, 25]}
                itemLabel={{ es: 'cohortes', en: 'cohorts' }}
              />
            )}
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
        </ExpandableCard>

        {/* RIGHT PANEL: 5/12 ON WIDE SCREENS (05 2x2 CHURN SUB-CHARTS) */}
        <ExpandableCard
          lang={lang}
          className="col-span-12 xl:col-span-5"
          style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
          modalTitle={
            lang === 'es'
              ? 'Segmentación y Simulación de Churn (M0–M24)'
              : 'Churn Segmentation & Simulation (M0–M24)'
          }
          title={
            <>
              <strong style={{ color: 'var(--coral)', marginRight: '0.45rem' }}>05</strong>
              {lang === 'es' ? 'SEGMENTACIÓN Y SIMULACIÓN DE CHURN' : 'CHURN SEGMENTATION & SIMULATION'}
            </>
          }
          badge="M0–M24"
        >
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: '0.85rem' }}>
            {lang === 'es'
              ? 'Desglose multidimensional & proyección Montecarlo M0–M24'
              : 'Multidimensional split & Monte Carlo projection M0–M24'}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(215px, 1fr))',
              gap: '0.85rem',
              flex: 1,
            }}
          >
            {/* SUB-CHART 1: ACTIVE DIMENSION COMPARISON */}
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
                  {isTwoLevelView
                    ? `${lang === 'es' ? 'Por' : 'By'} ${viewTabs.find((v) => v.key === view)?.label.split(' ')[0]}`
                    : viewTabs.find((v) => v.key === view)?.label}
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
                  const count = Math.max(1, chart1Sample.length);
                  const barWidth = count >= 5 ? 28 : 34;
                  const gap = (chartW - barWidth * count) / (count + 1);
                  const x = 14 + gap + i * (barWidth + gap);
                  const val = item.m12Sim;
                  const barH = (val / 100) * chartH;
                  const y = 22 + chartH - barH;
                  const shortLabel = item.name
                    .replace(/^(Ingeniería en |Técnico en |Escuela de )/i, '')
                    .split(' ')[0]
                    .slice(0, 8);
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
                        fontSize="10.5"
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
                        fontSize="8.6"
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
        </ExpandableCard>
      </div>

      <SimulationDiagnosis
        lang={lang}
        modelName={lang === 'es' ? 'Cohort Analysis (M1–M24)' : 'Cohort Analysis (M1–M24)'}
        verdictLabel={
          kpis.delta >= 0
            ? lang === 'es'
              ? 'EXPANSIÓN DE RETENCIÓN EN COHORTES'
              : 'COHORT RETENTION EXPANSION'
            : lang === 'es'
            ? 'PRESIÓN POR MOROSIDAD ACTIVA'
            : 'ACTIVE DELINQUENCY PRESSURE'
        }
        verdictTone={kpis.delta >= 0 ? 'emerald' : 'coral'}
        executiveSummary={
          lang === 'es'
            ? `Bajo el corte "${selectedLabel || view}" (${scenarioLabel}), la retención ponderada a Mes 12 alcanza ${kpis.weightedSimM12.toFixed(1)}% (${kpis.delta >= 0 ? '+' : ''}${kpis.delta.toFixed(1)} pp frente a base real de ${kpis.weightedBaseM12.toFixed(1)}%), cubriendo ${activeLeaves.length} cohortes y proyectando un CLV promedio de ${kpis.clvSim.toFixed(1)}M.`
            : `Under "${selectedLabel || view}" breakdown (${scenarioLabel}), Month-12 weighted retention reaches ${kpis.weightedSimM12.toFixed(1)}% (${kpis.delta >= 0 ? '+' : ''}${kpis.delta.toFixed(1)} pp vs. ${kpis.weightedBaseM12.toFixed(1)}% real baseline) across ${activeLeaves.length} cohorts.`
        }
        assumptions={[
          {
            label: lang === 'es' ? 'Becas & Alivio / Tutoría' : 'Grants / Tutoring',
            value: `${becas}% · ${tutoria}%`,
          },
          {
            label: lang === 'es' ? 'Morosidad Supuesta / Flexibilidad' : 'Delinquency / Flexibility',
            value: `${morosidad}% · ${flexibilidad}%`,
          },
          {
            label: lang === 'es' ? 'Dimensión / Cobertura' : 'Evaluated Dimension',
            value: `${view.toUpperCase()} (${activeLeaves.length} ${isTwoLevelView ? 'carreras' : 'cohortes'} · N=${kpis.totalStudents.toLocaleString()})`,
          },
          {
            label: lang === 'es' ? 'Ventana Crítica Cliente' : 'Client Critical Window',
            value: activeClient.criticalWindowLabel[lang],
          },
        ]}
        resultsSummary={[
          {
            label: lang === 'es' ? 'Retención Ponderada M12' : 'Weighted M12 Retention',
            value: `${kpis.weightedSimM12.toFixed(1)}% (${kpis.delta >= 0 ? '+' : ''}${kpis.delta.toFixed(1)} pp)`,
            tone: kpis.delta >= 0 ? 'emerald' : 'coral',
          },
          {
            label: lang === 'es' ? 'Deserción Proyectada (M12)' : 'Projected Attrition (M12)',
            value: `${kpis.churnRate.toFixed(1)}% (${kpis.lostStudents.toLocaleString()})`,
            tone: kpis.churnRate >= 30 ? 'coral' : 'neutral',
          },
          {
            label: lang === 'es' ? 'CLV Promedio Simulado' : 'Simulated Mean CLV',
            value: `$${kpis.clvSim.toFixed(1)}M (${kpis.clvDelta >= 0 ? '+' : ''}${kpis.clvDelta.toFixed(1)}M)`,
            tone: kpis.clvDelta >= 0 ? 'emerald' : 'coral',
          },
          {
            label: lang === 'es' ? 'Brecha Real vs Simulada M24' : 'Real vs Sim M24 Spread',
            value: `${survivalRealPts[survivalRealPts.length - 1].toFixed(0)}% → ${survivalSimPts[survivalSimPts.length - 1].toFixed(0)}%`,
          },
        ]}
        risks={[
          {
            title: lang === 'es' ? 'Quiebre Temprano en Cohorte Crítica' : 'Early Drop-Off in Vulnerable Cohort',
            severity: kpis.churnRate >= 28 ? 'ALTO' : 'MEDIO',
            detail:
              lang === 'es'
                ? `Persisten ${kpis.lostStudents.toLocaleString()} bajas estimadas a 12 meses lideradas por ${lowestLeaf?.name || view} (${lowestLeaf?.m12Sim ?? ''}% M12 · ${lowestLeaf?.riskFactor || ''}).`
                : `${kpis.lostStudents.toLocaleString()} projected 12-month exits led by ${lowestLeaf?.name || view}.`,
          },
          {
            title: lang === 'es' ? 'Sensibilidad a Morosidad (>18%)' : 'Delinquency Sensitivity (>18%)',
            severity: morosidad >= 18 ? 'ALTO' : 'MEDIO',
            detail:
              lang === 'es'
                ? `Con morosidad en ${morosidad}%, cada +5 pp adicionales revierte el lift generado por tutorías en las carreras y modalidades con mayor restricción de liquidez.`
                : `At ${morosidad}% delinquency, each additional +5 pp cancels tutoring retention gains in liquidity-constrained cohorts.`,
          },
        ]}
        proposals={[
          {
            action: lang === 'es' ? 'Focalizar palancas por Escuela, Nivel y Modalidad' : 'Target Bottom-2 M12 Cohorts',
            tag: 'COHORT TARGETING',
            impact:
              lang === 'es'
                ? 'Asignar tutoría proactiva en carreras TNS/Online y flexibilidad horaria en Semipresenciales captura el mayor delta marginal de retención.'
                : 'Deploying proactive coaching in Online programs and schedule flexibility in Hybrid tracks captures peak marginal retention.',
          },
          {
            action: lang === 'es' ? 'Sincronizar alertas con módulo Markov & Churn' : 'Sync Triggers with Markov & Churn',
            tag: 'CONTINUIDAD',
            impact:
              lang === 'es'
                ? 'Convertir los quiebres M2–M4 detectados por carrera y duración en reglas de transición temprana antes del cierre anual.'
                : 'Translate M2–M4 heatmap breaks into early-transition interventions ahead of annual renewal.',
          },
        ]}
        onOpenGeneralReport={onOpenGeneralReport}
      />
    </div>
  );
}
