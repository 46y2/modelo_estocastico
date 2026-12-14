import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronDown,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { AccessControlModal } from './components/AccessControlModal';
import { AuthGate } from './components/AuthGate';
import { FooterGlobeCanvas } from './components/FooterGlobeCanvas';
import { HeroGlobeCanvas } from './components/HeroGlobeCanvas';
import { NeuralEngineSection } from './components/NeuralEngineSection';
import { OfficialLogo } from './components/OfficialLogo';
import { PillarMotionChart } from './components/PillarMotionChart';
import { RadarSection } from './components/RadarSection';
import { ActivePackageContext } from './context/ActivePackageContext';
import {
  agendaPillars,
  type ClientDatasetProfile,
  clientPresets,
  computeArancelFromAnnualArpu,
  type DataPackageSourceType,
  generateSyntheticDataset,
  type Language,
  type SyntheticRecord,
  type ThemeMode,
  translations,
} from './data/advisoryData';
import {
  auth,
  loadSharedWorkspaces,
  resolveUserAuthorization,
  saveSharedWorkspace,
  signOutGoogle,
  syncSignedInUserProfile,
  type AccessRequestRecord,
  type AuthAccessStatus,
} from './firebase';
import { BayesianPage } from './pages/BayesianPage';
import { ChurnPage } from './pages/ChurnPage';
import { CohortsPage } from './pages/CohortsPage';
import { DataStudioPage } from './pages/DataStudioPage';
import { DiscreteChoicePage } from './pages/DiscreteChoicePage';
import { GeneralAnalysisPage } from './pages/GeneralAnalysisPage';
import { MarkovPage } from './pages/MarkovPage';
import { ModelDetailPage } from './pages/ModelDetailPage';
import { MonteCarloPage } from './pages/MonteCarloPage';
import { ParametersPage } from './pages/ParametersPage';
import { ProcessBlueprintPage } from './pages/ProcessBlueprintPage';
import { QueueingPage } from './pages/QueueingPage';
import {
  deriveSegmentsFromRecords,
  importUnifiedJsonPackage,
  normalizeRecords,
} from './utils/packageImporter';
import { useCountUp, useInViewOnce } from './hooks/useLandingMotion';

export type PageRoute =
  | 'landing'
  | 'parameters'
  | 'data'
  | 'process'
  | 'general'
  | 'montecarlo'
  | 'benefits'
  | 'segmentation'
  | 'churn'
  | 'cohorts'
  | 'markov'
  | 'discrete'
  | 'queueing'
  | 'bayesian'
  | 'ebitda';

interface TooltipState {
  visible: boolean;
  x: number;
  y: number;
  label: string;
  value: string;
}

const VALID_PAGE_ROUTES: ReadonlySet<PageRoute> = new Set<PageRoute>([
  'landing',
  'parameters',
  'data',
  'process',
  'general',
  'montecarlo',
  'benefits',
  'segmentation',
  'churn',
  'cohorts',
  'markov',
  'discrete',
  'queueing',
  'bayesian',
  'ebitda',
]);

function parseRouteFromHash(hash: string): PageRoute | null {
  if (!hash || hash === '#' || hash === '#/') return 'landing';
  if (!hash.startsWith('#/')) return null;
  const candidate = hash.slice(2).split(/[?#]/)[0] as PageRoute;
  return VALID_PAGE_ROUTES.has(candidate) ? candidate : null;
}

const pillarToRoute: Record<string, PageRoute> = {
  '01': 'ebitda',
  '02': 'montecarlo',
  '03': 'churn',
  '04': 'cohorts',
  '05': 'benefits',
  '06': 'markov',
};

export default function App() {
  const [lang, setLang] = useState<Language>('es');
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem('462_theme');
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [activePage, setActivePage] = useState<PageRoute>(() =>
    typeof window !== 'undefined' ? (parseRouteFromHash(window.location.hash) ?? 'landing') : 'landing'
  );
  const [clients, setClients] = useState<ClientDatasetProfile[]>(clientPresets);
  const [activeClientId, setActiveClientId] = useState<string>(clientPresets[0].id);
  const [recordsByClient, setRecordsByClient] = useState<Record<string, SyntheticRecord[]>>(() => ({
    [clientPresets[0].id]: generateSyntheticDataset(clientPresets[0]),
  }));
  const [checkedIntakeByClient, setCheckedIntakeByClient] = useState<Record<string, string[]>>(() => {
    try {
      const saved = localStorage.getItem('462_intake_readiness_v1');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore storage errors
    }
    return {
      'iplacex-edu': ['edu-1'],
    };
  });
  const [selectedAgendaIdx, setSelectedAgendaIdx] = useState<number>(0);
  const [modelsMenuOpen, setModelsMenuOpen] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [accessStatus, setAccessStatus] = useState<AuthAccessStatus | null>(null);
  const [accessModalOpen, setAccessModalOpen] = useState<boolean>(false);
  const [userMenuOpen, setUserMenuOpen] = useState<boolean>(false);
  const dropdownRef = useRef<HTMLElement | null>(null);
  const userMenuRef = useRef<HTMLDivElement | null>(null);
  const workspaceSyncTimersRef = useRef<Record<string, number>>({});
  const checkedIntakeRef = useRef<Record<string, string[]>>(checkedIntakeByClient);
  const [tooltip, setTooltip] = useState<TooltipState>({
    visible: false,
    x: 0,
    y: 0,
    label: '',
    value: '',
  });

  const t = translations[lang];
  const activeClient = clients.find((c) => c.id === activeClientId) || clients[0];
  const activeRecords = useMemo(
    () => recordsByClient[activeClient.id] || generateSyntheticDataset(activeClient),
    [recordsByClient, activeClient]
  );
  const activePillar = agendaPillars[selectedAgendaIdx];
  const canEditWorkspaces =
    Boolean(currentUser) &&
    Boolean(accessStatus?.authorized) &&
    (accessStatus?.role === 'admin' || accessStatus?.role === 'analyst');

  const isLandingVisible =
    authReady && Boolean(currentUser) && Boolean(accessStatus?.authorized) && activePage === 'landing';
  const heroKpi1 = useCountUp(18.4, { durationMs: 1150, active: isLandingVisible, decimals: 1 });
  const heroKpi2 = useCountUp(94.8, { durationMs: 1250, active: isLandingVisible, decimals: 1 });
  const heroKpi3 = useCountUp(clients.length, { durationMs: 900, active: isLandingVisible, decimals: 0 });
  const agendaReveal = useInViewOnce<HTMLElement>(0.12);

  useEffect(() => {
    checkedIntakeRef.current = checkedIntakeByClient;
  }, [checkedIntakeByClient]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'light');
    root.classList.add(theme);
    try {
      localStorage.setItem('462_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const refreshAccessForUser = useCallback(async (user: User) => {
    try {
      await syncSignedInUserProfile(user);
    } catch {
      // Non-fatal profile timestamp update error
    }
    const status = await resolveUserAuthorization(user);
    setAccessStatus(status);
  }, []);

  useEffect(() => {
    let mounted = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!mounted) return;
      if (!user) {
        setCurrentUser(null);
        setAccessStatus(null);
        setAccessModalOpen(false);
        setUserMenuOpen(false);
        setAuthReady(true);
        return;
      }
      setCurrentUser(user);
      try {
        await refreshAccessForUser(user);
      } catch (err) {
        console.error('Auth resolution error:', err);
        if (mounted) {
          setAccessStatus({
            authorized: false,
            role: null,
            isSuperAdmin: false,
            pendingRequest: null,
          });
        }
      } finally {
        if (mounted) setAuthReady(true);
      }
    });
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [refreshAccessForUser]);

  useEffect(() => {
    if (!authReady || !currentUser || !accessStatus?.authorized) return;
    let active = true;
    void loadSharedWorkspaces()
      .then((shared) => {
        if (!active || shared.length === 0) return;
        setClients((prev) => {
          const map = new Map<string, ClientDatasetProfile>(prev.map((c) => [c.id, c]));
          shared.forEach((rec) => {
            if (rec.profile && rec.profile.id) {
              map.set(rec.profile.id, rec.profile);
            }
          });
          return Array.from(map.values());
        });
        setCheckedIntakeByClient((prev) => {
          const merged = { ...prev };
          shared.forEach((rec) => {
            if (Array.isArray(rec.intakeChecked) && rec.id) {
              merged[rec.id] = rec.intakeChecked;
            }
          });
          try {
            localStorage.setItem('462_intake_readiness_v1', JSON.stringify(merged));
          } catch {
            // ignore storage errors
          }
          return merged;
        });
      })
      .catch((err) => {
        console.error('Failed loading shared workspaces:', err);
      });
    return () => {
      active = false;
    };
  }, [authReady, currentUser, accessStatus?.authorized]);

  useEffect(() => {
    const timers = workspaceSyncTimersRef.current;
    return () => {
      Object.values(timers).forEach((timerId) => window.clearTimeout(timerId));
    };
  }, []);

  useEffect(() => {
    const handleOutside = (evt: globalThis.MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(evt.target as Node)) {
        setModelsMenuOpen(false);
        setMobileMenuOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(evt.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    const handleKey = (evt: KeyboardEvent) => {
      if (evt.key === 'Escape') {
        setModelsMenuOpen(false);
        setMobileMenuOpen(false);
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseRouteFromHash(window.location.hash);
      if (parsed) {
        setActivePage(parsed);
        setModelsMenuOpen(false);
        setMobileMenuOpen(false);
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigateTo = useCallback((route: PageRoute) => {
    setActivePage(route);
    setModelsMenuOpen(false);
    setMobileMenuOpen(false);
    const nextHash = route === 'landing' ? '#/' : `#/${route}`;
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const showTooltip = useCallback(
    (evt: MouseEvent<SVGElement>, label: string, value: string) => {
      setTooltip({
        visible: true,
        x: evt.clientX + 14,
        y: evt.clientY - 32,
        label,
        value,
      });
    },
    []
  );

  const hideTooltip = useCallback(() => {
    setTooltip((prev) => ({ ...prev, visible: false }));
  }, []);

  const handleSelectClient = (clientId: string) => {
    setActiveClientId(clientId);
    if (!recordsByClient[clientId]) {
      const target = clients.find((c) => c.id === clientId);
      if (target) {
        setRecordsByClient((prev) => ({
          ...prev,
          [clientId]: generateSyntheticDataset(target),
        }));
      }
    }
  };

  const queueWorkspaceSync = useCallback(
    (clientProfile: ClientDatasetProfile, intakeOverride?: string[]) => {
      if (!canEditWorkspaces || !currentUser) return;
      const clientId = clientProfile.id;
      const existingTimer = workspaceSyncTimersRef.current[clientId];
      if (existingTimer) {
        window.clearTimeout(existingTimer);
      }
      workspaceSyncTimersRef.current[clientId] = window.setTimeout(() => {
        const intake = intakeOverride ?? checkedIntakeRef.current[clientId] ?? [];
        void saveSharedWorkspace(clientProfile, currentUser, intake).catch((err) => {
          console.error('Workspace Firestore sync error:', err);
        });
      }, 900);
    },
    [canEditWorkspaces, currentUser]
  );

  const handleUpdateClient = (updated: ClientDatasetProfile) => {
    setClients((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    queueWorkspaceSync(updated);
  };

  const handleAddClient = (newClient: ClientDatasetProfile) => {
    setClients((prev) => [...prev, newClient]);
    setActiveClientId(newClient.id);
    setRecordsByClient((prev) => ({
      ...prev,
      [newClient.id]: generateSyntheticDataset(newClient),
    }));
    queueWorkspaceSync(newClient, []);
  };

  const handleToggleIntakeItem = (clientId: string, itemId: string) => {
    setCheckedIntakeByClient((prev) => {
      const current = prev[clientId] || [];
      const exists = current.includes(itemId);
      const nextList = exists ? current.filter((x) => x !== itemId) : [...current, itemId];
      const next = {
        ...prev,
        [clientId]: nextList,
      };
      try {
        localStorage.setItem('462_intake_readiness_v1', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      const targetClient = clients.find((c) => c.id === clientId);
      if (targetClient) {
        queueWorkspaceSync(targetClient, nextList);
      }
      return next;
    });
  };

  const handleSetRecords = (
    rows: SyntheticRecord[],
    calibrateClient = false,
    sourceInfo?: {
      name?: string;
      fileName?: string;
      sourceType?: DataPackageSourceType;
      version?: string;
    }
  ) => {
    const normalized = normalizeRecords(rows as unknown[]);
    const finalRows = normalized.length > 0 ? normalized : rows;

    setRecordsByClient((prev) => ({
      ...prev,
      [activeClient.id]: finalRows,
    }));

    const inferredVersion =
      sourceInfo?.version ??
      sourceInfo?.fileName?.match(/(?:^|[_\-\s.])(v\d+(?:\.\d+)*)/i)?.[1];
    const nextPackageMeta = sourceInfo
      ? {
          name:
            sourceInfo.name ||
            sourceInfo.fileName ||
            (lang === 'es'
              ? `Dataset Cargado (n=${finalRows.length.toLocaleString()})`
              : `Loaded Dataset (n=${finalRows.length.toLocaleString()})`),
          version: inferredVersion,
          sourceType: sourceInfo.sourceType || 'csv',
          loadedAt: new Date().toISOString(),
          recordCount: finalRows.length,
          fileName: sourceInfo.fileName,
        }
      : undefined;

    if (calibrateClient && finalRows.length > 0) {
      const avgMonthlySpend =
        finalRows.reduce((s, r) => s + r.monthlySpendUsd, 0) / finalRows.length;
      const avgChurn = finalRows.reduce((s, r) => s + r.churnRiskPct, 0) / finalRows.length;
      const newRet = Math.max(40, Math.min(96, +(100 - avgChurn).toFixed(1)));
      const newArpu = Math.max(20, Math.round(avgMonthlySpend * 12));
      const derivedSegs = deriveSegmentsFromRecords(finalRows, newArpu, activeClient.segments);
      handleUpdateClient({
        ...activeClient,
        annualArpuUsd: newArpu,
        baseRetentionPct: newRet,
        segments: derivedSegs.length > 0 ? derivedSegs : activeClient.segments,
        monteCarlo: {
          ...activeClient.monteCarlo,
          retBase: newRet,
          arancelM: computeArancelFromAnnualArpu(
            newArpu,
            activeClient.currency,
            activeClient.monteCarlo.currencyUnit
          ),
        },
        dataSourceTag: {
          es: `DATASET CARGADO (n = ${finalRows.length.toLocaleString()} REGISTROS CALIBRADOS)`,
          en: `LOADED DATASET (n = ${finalRows.length.toLocaleString()} CALIBRATED RECORDS)`,
        },
        activePackage: nextPackageMeta || {
          name:
            lang === 'es'
              ? `Dataset Calibrado (n=${finalRows.length.toLocaleString()})`
              : `Calibrated Dataset (n=${finalRows.length.toLocaleString()})`,
          sourceType: 'csv',
          loadedAt: new Date().toISOString(),
          recordCount: finalRows.length,
        },
      });
    } else if (nextPackageMeta) {
      handleUpdateClient({
        ...activeClient,
        activePackage: nextPackageMeta,
      });
    }
  };

  const handleImportPackage = (rawJson: unknown, sourceFileName?: string) => {
    const result = importUnifiedJsonPackage(rawJson, activeClient, clients, lang, sourceFileName);
    const { updatedClient, updatedRecords, importedModules, isNewClient } = result;

    if (isNewClient) {
      setClients((prev) => [...prev, updatedClient]);
      setActiveClientId(updatedClient.id);
    } else {
      const targetExists = clients.some((c) => c.id === updatedClient.id);
      if (targetExists) {
        setClients((prev) =>
          prev.map((c) => (c.id === updatedClient.id ? updatedClient : c))
        );
        setActiveClientId(updatedClient.id);
      } else {
        setClients((prev) =>
          prev.map((c) => (c.id === activeClient.id ? updatedClient : c))
        );
      }
    }

    if (updatedRecords && updatedRecords.length > 0) {
      setRecordsByClient((prev) => ({
        ...prev,
        [updatedClient.id]: updatedRecords,
      }));
    } else if (isNewClient) {
      setRecordsByClient((prev) => ({
        ...prev,
        [updatedClient.id]: generateSyntheticDataset(updatedClient),
      }));
    }

    queueWorkspaceSync(updatedClient);
    return importedModules;
  };

  const processBlueprintItem: {
    step: string;
    route: PageRoute;
    label: string;
    desc: string;
  } = {
    step: '00',
    route: 'process',
    label:
      lang === 'es'
        ? 'Arquitectura de Proceso e Insumos (6 Pasos)'
        : 'Process Architecture & Intake (6 Steps)',
    desc:
      lang === 'es'
        ? 'Secuencia lógica, datos por industria y contrato de informe (7 secciones)'
        : 'Logical 6-step sequence, industry data intake & 7-section report contract',
  };

  const modelPhases: {
    phaseCode: string;
    title: string;
    verifyHint: string;
    items: { step: string; route: PageRoute; label: string; desc: string }[];
  }[] = [
    {
      phaseCode: lang === 'es' ? 'FASE 1' : 'PHASE 1',
      title: lang === 'es' ? 'Base, Segmentos y Riesgo' : 'Baseline, Segments & Risk',
      verifyHint:
        lang === 'es'
          ? 'Verifica que distribución de riesgo y drivers de fuga coincidan con matrícula, morosidad e inactividad.'
          : 'Verify risk distribution and churn drivers align with observed enrollment, arrears & inactivity.',
      items: [
        {
          step: '01',
          route: 'segmentation',
          label:
            lang === 'es'
              ? 'Segmentación Latente & Focus Groups'
              : 'Latent Segmentation & Focus Groups',
          desc:
            lang === 'es'
              ? 'Diagnóstico de segmentos base (SEG_01–SEG_05) y perfilamiento previo a beneficios'
              : 'Baseline segment profiling & qualitative drivers prior to benefit simulation',
        },
        {
          step: '02',
          route: 'churn',
          label:
            lang === 'es'
              ? 'Churn Predictivo (XGBoost + SHAP)'
              : 'Predictive Churn (XGBoost + SHAP)',
          desc:
            lang === 'es'
              ? 'Score individual, peso de fricción financiera y ventana crítica Bimestres 2–4'
              : 'Individual churn scoring, financial friction & critical Bimesters 2–4 window',
        },
      ],
    },
    {
      phaseCode: lang === 'es' ? 'FASE 2' : 'PHASE 2',
      title: lang === 'es' ? 'Preferencia y Operación' : 'Preference & Operations',
      verifyHint:
        lang === 'es'
          ? 'Verifica activación ≤ 2 clics (SSO) y capacidad operativa (ρ ≤ 78%) sin destruir la adopción.'
          : 'Verify low-friction activation (≤ 2 clicks) and service capacity (ρ ≤ 78%) sustain adoption.',
      items: [
        {
          step: '03',
          route: 'discrete',
          label: lang === 'es' ? 'Elección Discreta (Logit)' : 'Discrete Choice (Logit)',
          desc:
            lang === 'es'
              ? 'Preferencia relativa y adopción potencial frente a No Activar / Status Quo'
              : 'Multinomial logit preference & potential adoption vs. Status Quo',
        },
        {
          step: '04',
          route: 'queueing',
          label: lang === 'es' ? 'Teoría de Colas (M/M/c)' : 'Queueing Theory (M/M/c)',
          desc:
            lang === 'es'
              ? 'Saturación ρ (≤ 78%), espera Wq, abandono y capacidad objetivo c'
              : 'Utilization ρ (≤ 78%), wait time Wq, reneging & target server capacity c',
        },
      ],
    },
    {
      phaseCode: lang === 'es' ? 'FASE 3' : 'PHASE 3',
      title: lang === 'es' ? 'Trayectorias y Calibración' : 'Trajectories & Calibration',
      verifyHint:
        lang === 'es'
          ? 'Verifica reducción real de absorción a deserción y permanencia acumulada (ancla B6 y 2027–2030).'
          : 'Verify true dropout absorption reduction and cumulative persistence (B6 anchor & 2027–2030).',
      items: [
        {
          step: '05',
          route: 'cohorts',
          label: lang === 'es' ? 'Cohort Analysis (M1–M24)' : 'Cohort Analysis (M1–M24)',
          desc:
            lang === 'es'
              ? 'Retención longitudinal por carrera, escuela, nivel, modalidad y duración'
              : 'Longitudinal retention across program, school, level, modality & duration',
        },
        {
          step: '06',
          route: 'markov',
          label: lang === 'es' ? 'Cadenas de Markov Absorbibles' : 'Absorbing Markov Chains',
          desc:
            lang === 'es'
              ? 'Transiciones a 24 bimestres (S0–S2 → A1 Desertor / A2 Egresado) N=(I−Q)⁻¹'
              : '24-bimester state transitions (transient → dropout/graduation) N=(I−Q)⁻¹',
        },
        {
          step: '07',
          route: 'bayesian',
          label: lang === 'es' ? 'Modelos Bayesianos Jerárquicos' : 'Hierarchical Bayesian Models',
          desc:
            lang === 'es'
              ? 'Actualización prior→posterior con datos de campo y piloto (IC 95%)'
              : 'Prior-to-posterior empirical updating from pilot & field data (95% CrI)',
        },
      ],
    },
    {
      phaseCode: lang === 'es' ? 'FASE 4' : 'PHASE 4',
      title: lang === 'es' ? 'Portafolio y PDEI' : 'Portfolio & Stochastic PDEI',
      verifyHint:
        lang === 'es'
          ? 'Verifica probabilidad de alcanzar meta de retención y rango P10 / P50 / P90 del VAN.'
          : 'Verify probability of hitting retention target and P10 / P50 / P90 NPV uncertainty cone.',
      items: [
        {
          step: '08',
          route: 'benefits',
          label: lang === 'es' ? 'Optimizador de Beneficios' : 'Benefit Program Optimizer',
          desc:
            lang === 'es'
              ? 'Mix óptimo (ben-1 a ben-6): balance lift de retención, pertenencia y costo'
              : 'Optimal benefit mix balancing retention lift, belonging & unit cost',
        },
        {
          step: '09',
          route: 'montecarlo',
          label: 'Monte Carlo (VAN & PDEI)',
          desc:
            lang === 'es'
              ? '10,000 escenarios, meta retención 2030 y distribución P10–P50–P90 del VAN'
              : '10,000 scenarios, 2030 retention target probability & P10–P50–P90 NPV',
        },
      ],
    },
    {
      phaseCode: lang === 'es' ? 'FASE 5' : 'PHASE 5',
      title: lang === 'es' ? 'Finanzas y Guardrails' : 'Financials & Guardrails',
      verifyHint:
        lang === 'es'
          ? 'Verifica que el retorno cumpla guardrails de sostenibilidad sin supuestos inflados.'
          : 'Verify return satisfies sustainability guardrails without unapproved subsidies.',
      items: [
        {
          step: '10',
          route: 'ebitda',
          label: lang === 'es' ? 'Bridge de EBITDA & EV' : 'EBITDA Bridge & EV',
          desc:
            lang === 'es'
              ? 'Traducción a pricing, retención, opex, múltiplo EV y guardrails de Directorio'
              : 'Executive bridge to pricing, retention, opex, exit multiple & guardrails',
        },
      ],
    },
  ];

  const modelMenuItems = [
    processBlueprintItem,
    ...modelPhases.flatMap((phase) => phase.items),
  ];

  const isModelRoute = modelMenuItems.some((m) => m.route === activePage);
  const isModelNavHighlighted = modelMenuItems.some(
    (m) => m.route === activePage && m.route !== 'segmentation'
  );

  if (!authReady || !currentUser || !accessStatus?.authorized) {
    return (
      <AuthGate
        lang={lang}
        theme={theme}
        onSetLang={setLang}
        onSetTheme={setTheme}
        authReady={authReady}
        user={currentUser}
        accessStatus={accessStatus}
        onRequestSubmitted={(req: AccessRequestRecord) => {
          setAccessStatus((prev) => ({
            authorized: prev?.authorized ?? false,
            role: prev?.role ?? null,
            isSuperAdmin: prev?.isSuperAdmin ?? false,
            pendingRequest: req,
          }));
        }}
        onRefreshAccess={async () => {
          if (currentUser) {
            await refreshAccessForUser(currentUser);
          }
        }}
      />
    );
  }

  const userDisplayInitial = (
    currentUser.displayName ||
    currentUser.email ||
    'U'
  )[0].toUpperCase();

  const roleBadgeLabel =
    accessStatus.role === 'admin'
      ? 'ADMIN'
      : accessStatus.role === 'analyst'
        ? lang === 'es'
          ? 'ANALISTA'
          : 'ANALYST'
        : lang === 'es'
          ? 'LECTOR'
          : 'VIEWER';

  return (
    <div>
      {/* Floating Interactive SVG Tooltip */}
      <div
        className="chart-tooltip"
        style={{
          left: `${tooltip.x}px`,
          top: `${tooltip.y}px`,
          opacity: tooltip.visible ? 1 : 0,
        }}
        role="status"
        aria-hidden={!tooltip.visible}
      >
        {tooltip.label} <strong>{tooltip.value}</strong>
      </div>

      {/* ====================================================================
          TOP NAVIGATION BAR (4 CORE LINKS + 2-LINE HORIZONTAL MODELS SUBMENU)
         ==================================================================== */}
      <header className="navbar" ref={dropdownRef}>
        <div className="site-container nav-inner">
          <button
            type="button"
            className="brand-logo"
            aria-label="46 & 2 Home"
            onClick={() => navigateTo('landing')}
          >
            <OfficialLogo width={76} height={34} />
            <div className="brand-sub">{t.brandSub}</div>
          </button>

          <nav className="nav-links" aria-label="Primary Navigation">
            <button
              type="button"
              className={`nav-route-btn ${activePage === 'landing' ? 'active' : ''}`}
              onClick={() => navigateTo('landing')}
            >
              {lang === 'es' ? 'Inicio' : 'Home'}
            </button>

            <button
              type="button"
              className={`nav-route-btn ${activePage === 'parameters' ? 'active' : ''}`}
              onClick={() => navigateTo('parameters')}
            >
              {lang === 'es' ? 'Parámetros' : 'Parameters'}
            </button>

            <button
              type="button"
              className={`nav-route-btn ${activePage === 'data' ? 'active' : ''}`}
              onClick={() => navigateTo('data')}
            >
              {lang === 'es' ? 'Datos Clientes' : 'Clients & Data'}
            </button>

            <button
              type="button"
              className={`nav-route-btn ${activePage === 'segmentation' ? 'active' : ''}`}
              onClick={() => navigateTo('segmentation')}
            >
              {lang === 'es' ? 'Segmentos' : 'Segments'}
            </button>

            <button
              type="button"
              className={`nav-route-btn ${isModelNavHighlighted || modelsMenuOpen ? 'active' : ''}`}
              aria-expanded={modelsMenuOpen}
              aria-haspopup="menu"
              onClick={() => setModelsMenuOpen((open) => !open)}
            >
              <span>{lang === 'es' ? 'Modelos' : 'Models'}</span>
              <ChevronDown
                size={14}
                style={{
                  transform: modelsMenuOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                  transition: 'transform 0.18s ease',
                }}
              />
            </button>

            <button
              type="button"
              className={`nav-route-btn ${activePage === 'general' ? 'active' : ''}`}
              onClick={() => navigateTo('general')}
            >
              {lang === 'es' ? 'Análisis General' : 'General Analysis'}
            </button>
          </nav>

          <div className="nav-actions">
            <div className="segmented-toggle" role="group" aria-label="Theme Switcher">
              <button
                type="button"
                className={`segmented-btn ${theme === 'dark' ? 'active' : ''}`}
                onClick={() => setTheme('dark')}
                title={t.themeDark}
              >
                <Moon size={13} />
                <span className="nav-theme-label">{t.themeDark}</span>
              </button>
              <button
                type="button"
                className={`segmented-btn ${theme === 'light' ? 'active' : ''}`}
                onClick={() => setTheme('light')}
                title={t.themeLight}
              >
                <Sun size={13} />
                <span className="nav-theme-label">{t.themeLight}</span>
              </button>
            </div>

            <div className="segmented-toggle" role="group" aria-label="Language Switcher">
              <button
                type="button"
                className={`segmented-btn ${lang === 'es' ? 'active' : ''}`}
                onClick={() => setLang('es')}
              >
                ES
              </button>
              <button
                type="button"
                className={`segmented-btn ${lang === 'en' ? 'active' : ''}`}
                onClick={() => setLang('en')}
              >
                EN
              </button>
            </div>

            <div ref={userMenuRef} style={{ position: 'relative', display: 'flex' }}>
              <button
                type="button"
                className="segmented-toggle"
                onClick={() => setUserMenuOpen((open) => !open)}
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
                title={currentUser.email || ''}
                style={{
                  height: '100%',
                  padding: '3px 10px 3px 6px',
                  gap: '0.48rem',
                  color: 'var(--text-white)',
                  cursor: 'pointer',
                }}
              >
                {currentUser.photoURL ? (
                  <img
                    src={currentUser.photoURL}
                    alt={currentUser.displayName || 'Google User'}
                    referrerPolicy="no-referrer"
                    style={{
                      width: '24px',
                      height: '24px',
                      borderRadius: '9999px',
                      objectFit: 'cover',
                      flexShrink: 0,
                    }}
                  />
                ) : (
                  <span
                    className="font-mono-tech"
                    style={{
                      width: '24px',
                      height: '24px',
                      borderRadius: '9999px',
                      background: 'var(--slate-2)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      flexShrink: 0,
                    }}
                  >
                    {userDisplayInitial}
                  </span>
                )}
                <span
                  className="font-mono-tech nav-theme-label"
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    color: 'var(--text-silver)',
                    letterSpacing: '0.06em',
                  }}
                >
                  {roleBadgeLabel}
                </span>
                <ChevronDown size={12} style={{ color: 'var(--text-muted)' }} />
              </button>

              {userMenuOpen && (
                <div
                  role="menu"
                  style={{
                    position: 'absolute',
                    right: 0,
                    top: 'calc(100% + 8px)',
                    width: 'min(260px, calc(100vw - 1.5rem))',
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border-strong)',
                    borderRadius: '10px',
                    boxShadow: 'var(--shadow-elevated)',
                    padding: '0.7rem',
                    zIndex: 180,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.5rem',
                  }}
                >
                  <div
                    style={{
                      paddingBottom: '0.55rem',
                      borderBottom: '1px solid var(--border-hairline)',
                    }}
                  >
                    <div
                      style={{
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        color: 'var(--text-white)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {currentUser.displayName || currentUser.email}
                    </div>
                    <div
                      className="font-mono-tech"
                      style={{
                        fontSize: '0.68rem',
                        color: 'var(--text-silver)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {currentUser.email}
                    </div>
                    <div
                      className="font-mono-tech"
                      style={{
                        fontSize: '0.62rem',
                        color: 'var(--text-muted)',
                        marginTop: '0.2rem',
                        letterSpacing: '0.06em',
                      }}
                    >
                      {lang === 'es' ? `ROL: ${roleBadgeLabel}` : `ROLE: ${roleBadgeLabel}`}
                    </div>
                  </div>

                  {accessStatus.role === 'admin' && (
                    <button
                      type="button"
                      role="menuitem"
                      className="btn-outline"
                      style={{
                        width: '100%',
                        justifyContent: 'flex-start',
                        padding: '0.5rem 0.72rem',
                        fontSize: '0.68rem',
                      }}
                      onClick={() => {
                        setUserMenuOpen(false);
                        setAccessModalOpen(true);
                      }}
                    >
                      <ShieldCheck size={14} />
                      <span>
                        {lang === 'es' ? 'Administrar Accesos Google' : 'Manage Google Access'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    className="btn-outline"
                    style={{
                      width: '100%',
                      justifyContent: 'flex-start',
                      padding: '0.5rem 0.72rem',
                      fontSize: '0.68rem',
                    }}
                    onClick={() => {
                      setUserMenuOpen(false);
                      void signOutGoogle();
                    }}
                  >
                    <LogOut size={14} />
                    <span>{lang === 'es' ? 'Cerrar sesión' : 'Sign out'}</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              className="mobile-menu-btn"
              aria-label={lang === 'es' ? 'Menú de navegación' : 'Navigation menu'}
              aria-expanded={mobileMenuOpen}
              onClick={() => {
                setMobileMenuOpen((open) => !open);
                setModelsMenuOpen(false);
              }}
            >
              {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="mobile-nav-drawer" role="navigation" aria-label={lang === 'es' ? 'Navegación móvil' : 'Mobile navigation'}>
            <div className="site-container">
              <div className="mobile-nav-links">
                <button
                  type="button"
                  className={`nav-route-btn ${activePage === 'landing' ? 'active' : ''}`}
                  onClick={() => navigateTo('landing')}
                >
                  {lang === 'es' ? 'Inicio' : 'Home'}
                </button>
                <button
                  type="button"
                  className={`nav-route-btn ${activePage === 'parameters' ? 'active' : ''}`}
                  onClick={() => navigateTo('parameters')}
                >
                  {lang === 'es' ? 'Parámetros y Variables' : 'Parameters & Variables'}
                </button>
                <button
                  type="button"
                  className={`nav-route-btn ${activePage === 'data' ? 'active' : ''}`}
                  onClick={() => navigateTo('data')}
                >
                  {lang === 'es' ? 'Datos Clientes' : 'Clients & Data'}
                </button>
                <button
                  type="button"
                  className={`nav-route-btn ${activePage === 'segmentation' ? 'active' : ''}`}
                  onClick={() => navigateTo('segmentation')}
                >
                  {lang === 'es' ? 'Segmentos' : 'Segments'}
                </button>
                <button
                  type="button"
                  className={`nav-route-btn ${activePage === 'general' ? 'active' : ''}`}
                  onClick={() => navigateTo('general')}
                >
                  {lang === 'es' ? 'Análisis General' : 'General Analysis'}
                </button>
              </div>
              <div className="nav-models-seq-bar" style={{ marginBottom: '0.65rem' }}>
                <span className="nav-models-seq-kicker">
                  {lang === 'es'
                    ? 'SECUENCIA RECOMENDADA (5 FASES · 01 → 10)'
                    : 'RECOMMENDED SEQUENCE (5 PHASES · 01 → 10)'}
                </span>
                <button
                  type="button"
                  className={`nav-models-blueprint-btn ${activePage === 'process' ? 'active' : ''}`}
                  onClick={() => navigateTo('process')}
                >
                  <span>00</span>
                  <span>{processBlueprintItem.label}</span>
                </button>
              </div>
              <div className="nav-phases-grid">
                {modelPhases.map((phase) => (
                  <div key={phase.phaseCode} className="nav-phase-col">
                    <div className="nav-phase-header" title={phase.verifyHint}>
                      <span className="nav-phase-badge">{phase.phaseCode}</span>
                      <span className="nav-phase-title">{phase.title}</span>
                    </div>
                    <div className="nav-phase-items">
                      {phase.items.map((item) => (
                        <button
                          key={item.route}
                          type="button"
                          className={`nav-models-item ${activePage === item.route ? 'active' : ''}`}
                          onClick={() => navigateTo(item.route)}
                        >
                          <div className="nav-models-item-top">
                            <span>{lang === 'es' ? `PASO ${item.step}` : `STEP ${item.step}`}</span>
                            {activePage === item.route && <span>●</span>}
                          </div>
                          <span className="nav-models-item-title">{item.label}</span>
                          <span className="nav-models-item-sub">{item.desc}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {modelsMenuOpen && (
          <div
            className="nav-models-drawer"
            role="menu"
            aria-label={lang === 'es' ? 'Secuencia de Modelos (5 Fases)' : 'Sequential Models (5 Phases)'}
          >
            <div className="site-container">
              <div className="nav-models-seq-bar">
                <span className="nav-models-seq-kicker">
                  {lang === 'es'
                    ? 'SECUENCIA RECOMENDADA DE MODELACIÓN · 5 FASES (01 → 10)'
                    : 'RECOMMENDED MODELING SEQUENCE · 5 PHASES (01 → 10)'}
                </span>
                <button
                  type="button"
                  role="menuitem"
                  className={`nav-models-blueprint-btn ${activePage === 'process' ? 'active' : ''}`}
                  onClick={() => navigateTo('process')}
                  title={`${processBlueprintItem.label} — ${processBlueprintItem.desc}`}
                >
                  <span>{processBlueprintItem.step}</span>
                  <span>{processBlueprintItem.label}</span>
                  {activePage === 'process' && <span>●</span>}
                </button>
              </div>
              <div className="nav-phases-grid">
                {modelPhases.map((phase) => (
                  <div key={phase.phaseCode} className="nav-phase-col">
                    <div className="nav-phase-header" title={phase.verifyHint}>
                      <span className="nav-phase-badge">{phase.phaseCode}</span>
                      <span className="nav-phase-title">{phase.title}</span>
                    </div>
                    <div className="nav-phase-items">
                      {phase.items.map((item) => (
                        <button
                          key={item.route}
                          type="button"
                          role="menuitem"
                          className={`nav-models-item ${activePage === item.route ? 'active' : ''}`}
                          onClick={() => navigateTo(item.route)}
                          title={`${phase.phaseCode} · ${item.step} — ${item.label}\n${item.desc}\n${phase.verifyHint}`}
                        >
                          <div className="nav-models-item-top">
                            <span>{lang === 'es' ? `PASO ${item.step}` : `STEP ${item.step}`}</span>
                            {activePage === item.route && <span>●</span>}
                          </div>
                          <span className="nav-models-item-title">{item.label}</span>
                          <span className="nav-models-item-sub">{item.desc}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </header>

      {/* ====================================================================
          ROUTE 1: LANDING VIEW (PURE BRAND & ARCHITECTURE SHOWCASE — NO EMBEDDED MODELS)
         ==================================================================== */}
      {activePage === 'landing' && (
        <>
          {/* HERO SECTION */}
          <section id="top" className="hero">
            <HeroGlobeCanvas theme={theme} />

            <div className="site-container hero-grid">
              <div className="hero-content">
                <div className="hero-kicker hero-anim hero-anim-1">{t.heroBadge}</div>

                <h1 className="hero-headline hero-anim hero-anim-2">
                  {t.heroHeadlinePre}
                  <span className="coral">{t.heroHeadlineHighlight}</span>
                  {t.heroHeadlinePost}
                </h1>

                <p className="hero-sub hero-anim hero-anim-3">{t.heroSub}</p>

                <div className="hero-cta-row hero-anim hero-anim-4">
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => navigateTo('process')}
                  >
                    {lang === 'es' ? 'Arquitectura de Proceso (6 Pasos)' : 'Process Architecture (6 Steps)'}
                    <ArrowUpRight size={15} />
                  </button>
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => navigateTo('data')}
                  >
                    {t.heroBtnSecondary}
                  </button>
                </div>
              </div>

              <div className="hero-telemetry-stack">
                <div className="telemetry-card coral-accent hero-card-anim hero-card-anim-1">
                  <div className="telemetry-top">
                    <span>{t.kpi1Label}</span>
                    <span className="telemetry-live-tag">
                      <span className="live-pulse-dot" aria-hidden="true" />
                      Q4 // AUDIT
                    </span>
                  </div>
                  <div className="telemetry-main">
                    <div className="telemetry-val">+{heroKpi1.toFixed(1)}%</div>
                    <div className="telemetry-delta">{t.kpi1Delta}</div>
                  </div>
                  <svg className="telemetry-spark" viewBox="0 0 240 28" preserveAspectRatio="none">
                    <path
                      d="M0 24 L40 21 L80 22 L120 15 L160 13 L200 7 L240 3"
                      fill="none"
                      stroke="#FF4B3E"
                      strokeWidth="2.2"
                      pathLength={100}
                      className="sparkline-draw sparkline-delay-1"
                    />
                    <circle cx="240" cy="3" r="6" fill="rgba(255, 75, 62, 0.32)" className="spark-beacon" style={{ transformOrigin: '240px 3px' }} />
                    <circle cx="240" cy="3" r="3.5" fill="var(--text-white)" />
                  </svg>
                </div>

                <div className="telemetry-card hero-card-anim hero-card-anim-2">
                  <div className="telemetry-top">
                    <span>{t.kpi2Label}</span>
                    <span>MONTE CARLO</span>
                  </div>
                  <div className="telemetry-main">
                    <div className="telemetry-val">{heroKpi2.toFixed(1)}%</div>
                    <div className="telemetry-delta">{t.kpi2Delta}</div>
                  </div>
                  <svg className="telemetry-spark" viewBox="0 0 240 28" preserveAspectRatio="none">
                    <path
                      d="M0 20 L40 18 L80 14 L120 15 L160 9 L200 8 L240 5"
                      fill="none"
                      stroke="var(--chart-poly-stroke)"
                      strokeWidth="2.2"
                      pathLength={100}
                      className="sparkline-draw sparkline-delay-2"
                    />
                    <circle cx="240" cy="5" r="6" fill="rgba(137, 194, 217, 0.3)" className="spark-beacon" style={{ transformOrigin: '240px 5px' }} />
                    <circle cx="240" cy="5" r="3.5" fill="var(--text-white)" />
                  </svg>
                </div>

                <div className="telemetry-card hero-card-anim hero-card-anim-3">
                  <div className="telemetry-top">
                    <span>{t.kpi3Label}</span>
                    <span>MULTI-SECTOR</span>
                  </div>
                  <div className="telemetry-main">
                    <div className="telemetry-val">{heroKpi3}</div>
                    <div className="telemetry-delta">{t.kpi3Delta}</div>
                  </div>
                  <svg className="telemetry-spark" viewBox="0 0 240 28" preserveAspectRatio="none">
                    <path
                      d="M0 25 L40 23 L80 19 L120 16 L160 11 L200 9 L240 4"
                      fill="none"
                      stroke="var(--slate-5)"
                      strokeWidth="2.2"
                      pathLength={100}
                      className="sparkline-draw sparkline-delay-3"
                    />
                    <circle cx="240" cy="4" r="6" fill="rgba(255, 75, 62, 0.32)" className="spark-beacon" style={{ transformOrigin: '240px 4px' }} />
                    <circle cx="240" cy="4" r="3.5" fill="#FF4B3E" />
                  </svg>
                </div>
              </div>
            </div>
          </section>

          {/* LANDING SECTION: ARCHITECTURAL AGENDA (01–06) WITH DIRECT PAGE LAUNCHERS */}
          <section
            id="architecture"
            ref={agendaReveal.ref}
            className={`section-block landing-reveal ${agendaReveal.inView ? 'is-visible' : ''}`}
          >
            <div className="ambient-halo" style={{ top: '5%', right: '-150px' }} />
            <div className="site-container">
              <div className="section-header-row">
                <div>
                  <div className="eyebrow">{t.sec01Eyebrow}</div>
                  <h2 className="section-title">
                    {t.sec01TitlePre}
                    <span className="coral">{t.sec01TitleHighlight}</span>
                  </h2>
                  <p className="section-subtitle">{t.sec01Sub}</p>
                </div>
              </div>

              <div className="agenda-grid">
                {agendaPillars.map((pillar, idx) => (
                  <button
                    key={pillar.num}
                    type="button"
                    className={`agenda-item agenda-stagger ${idx === selectedAgendaIdx ? 'active' : ''}`}
                    style={{ transitionDelay: `${idx * 55}ms` }}
                    onClick={() => setSelectedAgendaIdx(idx)}
                  >
                    <div className="agenda-num-title">
                      <div className="agenda-num">{pillar.num}</div>
                      <h3 className="agenda-title">{pillar.title[lang]}</h3>
                    </div>
                    <p className="agenda-desc">{pillar.desc[lang]}</p>
                  </button>
                ))}
              </div>

              <div key={activePillar.num} className="agenda-blueprint-drawer agenda-drawer-swap">
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', minWidth: 0 }}>
                  <div>
                    <div
                      className="font-mono-tech"
                      style={{
                        fontSize: '0.7rem',
                        letterSpacing: '0.14em',
                        color: 'var(--coral)',
                        marginBottom: '0.4rem',
                      }}
                    >
                      {t.blueprintPrefix}
                      {activePillar.num}
                    </div>
                    <h4
                      className="font-display"
                      style={{
                        fontSize: '1.9rem',
                        color: 'var(--text-white)',
                        lineHeight: 1,
                        marginBottom: '0.55rem',
                      }}
                    >
                      {activePillar.title[lang]}
                    </h4>
                    <p
                      style={{
                        fontSize: '0.92rem',
                        color: 'var(--text-silver)',
                        lineHeight: 1.55,
                        marginBottom: '1rem',
                      }}
                    >
                      {activePillar.deliverable[lang]}
                    </p>
                    <button
                      type="button"
                      className="btn-outline"
                      onClick={() => navigateTo(pillarToRoute[activePillar.num] || 'montecarlo')}
                    >
                      {lang === 'es' ? 'Abrir Página del Modelo' : 'Open Model Workspace'}
                      <ArrowUpRight size={14} />
                    </button>
                  </div>
                  <div className="blueprint-kpis">
                    <div className="blueprint-kpi-card">
                      <div className="lbl">{activePillar.kpi1.lbl[lang]}</div>
                      <div className="val">{activePillar.kpi1.val}</div>
                    </div>
                    <div className="blueprint-kpi-card">
                      <div className="lbl">{activePillar.kpi2.lbl[lang]}</div>
                      <div className="val" style={{ color: 'var(--coral)' }}>
                        {activePillar.kpi2.val}
                      </div>
                    </div>
                  </div>
                </div>
                <PillarMotionChart pillarNum={activePillar.num} lang={lang} theme={theme} />
              </div>
            </div>
          </section>

          {/* LANDING SECTION: STRATEGIC & FINANCIAL RADAR */}
          <RadarSection
            lang={lang}
            onShowTooltip={showTooltip}
            onHideTooltip={hideTooltip}
          />

          {/* LANDING SECTION: 46 & 2 INSTITUTIONAL STOCHASTIC ARCHITECTURE DIAGRAM */}
          <NeuralEngineSection lang={lang} theme={theme} />
        </>
      )}

      {/* ====================================================================
          ROUTE 2..9: DEDICATED PAGES FOR EACH MODEL & DATA STUDIO
         ==================================================================== */}
      {activePage !== 'landing' && (
        <ActivePackageContext.Provider
          value={{
            activeClient,
            recordCount: activeRecords.length,
            lang,
            activePage,
            onOpenDataStudio: () => navigateTo('data'),
          }}
        >
        <main className="page-shell">
          <div className="site-container">
            <div className="model-subnav-bar">
              <div className="model-subnav-tabs-row">
                <button
                  type="button"
                  className="btn-outline"
                  style={{ padding: '0.42rem 0.78rem', fontSize: '0.68rem' }}
                  onClick={() => navigateTo('landing')}
                >
                  <ArrowLeft size={13} />
                  <span>{lang === 'es' ? 'Inicio' : 'Home'}</span>
                </button>
                <button
                  type="button"
                  className={`profile-btn ${activePage === 'parameters' ? 'active' : ''}`}
                  style={{ padding: '0.42rem 0.78rem', fontSize: '0.68rem' }}
                  onClick={() => navigateTo('parameters')}
                >
                  {lang === 'es' ? 'Parámetros' : 'Parameters'}
                </button>
                <button
                  type="button"
                  className={`profile-btn ${activePage === 'data' ? 'active' : ''}`}
                  style={{ padding: '0.42rem 0.78rem', fontSize: '0.68rem' }}
                  onClick={() => navigateTo('data')}
                >
                  {lang === 'es' ? 'Datos Clientes' : 'Clients & Data'}
                </button>
                <button
                  type="button"
                  className={`profile-btn ${activePage === 'segmentation' ? 'active' : ''}`}
                  style={{ padding: '0.42rem 0.78rem', fontSize: '0.68rem' }}
                  onClick={() => navigateTo('segmentation')}
                >
                  {lang === 'es' ? 'Segmentos' : 'Segments'}
                </button>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <label
                    htmlFor="active-model-select"
                    className="font-mono-tech"
                    style={{ fontSize: '0.66rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}
                  >
                    {lang === 'es' ? 'MODELO:' : 'MODEL:'}
                  </label>
                  <select
                    id="active-model-select"
                    className="quant-input"
                    style={{ width: 'auto', minWidth: '220px', padding: '0.4rem 0.7rem', fontSize: '0.72rem' }}
                    value={isModelRoute ? activePage : ''}
                    onChange={(e) => {
                      if (e.target.value) navigateTo(e.target.value as PageRoute);
                    }}
                  >
                    {!isModelRoute && (
                      <option value="">
                        {lang === 'es' ? 'Seleccionar modelo…' : 'Select model…'}
                      </option>
                    )}
                    <optgroup
                      label={lang === 'es' ? '00 · Arquitectura de Proceso' : '00 · Process Architecture'}
                    >
                      <option value={processBlueprintItem.route}>
                        00 · {processBlueprintItem.label}
                      </option>
                    </optgroup>
                    {modelPhases.map((phase) => (
                      <optgroup
                        key={phase.phaseCode}
                        label={`${phase.phaseCode} · ${phase.title}`}
                      >
                        {phase.items.map((m) => (
                          <option key={m.route} value={m.route}>
                            {m.step} · {m.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  className={`profile-btn ${activePage === 'general' ? 'active' : ''}`}
                  style={{ padding: '0.42rem 0.85rem', fontSize: '0.68rem' }}
                  onClick={() => navigateTo('general')}
                >
                  {lang === 'es' ? 'Análisis General' : 'General Analysis'}
                </button>
              </div>

              <div className="model-subnav-client-row">
                <label
                  htmlFor="active-client-select"
                  className="font-mono-tech"
                  style={{ fontSize: '0.66rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}
                >
                  {lang === 'es' ? 'CLIENTE:' : 'CLIENT:'}
                </label>
                <select
                  id="active-client-select"
                  className="quant-input"
                  style={{ width: 'auto', minWidth: '240px', padding: '0.4rem 0.7rem', fontSize: '0.72rem' }}
                  value={activeClient.id}
                  onChange={(e) => handleSelectClient(e.target.value)}
                >
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.clientName.split('·')[0].split('—')[0].trim()} ({c.industryLabel[lang]})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {activePage === 'general' && (
            <GeneralAnalysisPage
              lang={lang}
              theme={theme}
              activeClient={activeClient}
              records={activeRecords}
              checkedIntakeByClient={checkedIntakeByClient}
              onNavigateModel={(route) => navigateTo(route)}
            />
          )}

          {activePage === 'parameters' && (
            <ParametersPage
              lang={lang}
              activeClient={activeClient}
              records={activeRecords}
              onImportPackage={handleImportPackage}
              onOpenDataStudio={() => navigateTo('data')}
              onOpenGeneralReport={() => navigateTo('general')}
            />
          )}

          {activePage === 'data' && (
            <DataStudioPage
              lang={lang}
              clients={clients}
              activeClient={activeClient}
              records={activeRecords}
              onOpenParameters={() => navigateTo('parameters')}
              onOpenProcessBlueprint={() => navigateTo('process')}
              onSelectClient={handleSelectClient}
              onUpdateClient={handleUpdateClient}
              onAddClient={handleAddClient}
              onSetRecords={handleSetRecords}
              onImportPackage={handleImportPackage}
              onOpenGeneralReport={() => navigateTo('general')}
            />
          )}

          {activePage === 'process' && (
            <ProcessBlueprintPage
              lang={lang}
              theme={theme}
              activeClient={activeClient}
              records={activeRecords}
              checkedIntakeByClient={checkedIntakeByClient}
              onToggleIntakeItem={handleToggleIntakeItem}
              onNavigateModel={(route) => navigateTo(route)}
              onOpenGeneralReport={() => navigateTo('general')}
            />
          )}

          {activePage === 'montecarlo' && (
            <MonteCarloPage
              lang={lang}
              theme={theme}
              activeClient={activeClient}
              records={activeRecords}
              onCalibrateFromRecords={(rows, src) => handleSetRecords(rows, true, src)}
              onOpenGeneralReport={() => navigateTo('general')}
            />
          )}

          {activePage === 'churn' && (
            <ChurnPage
              lang={lang}
              theme={theme}
              activeClient={activeClient}
              records={activeRecords}
              onCalibrateFromRecords={(rows, src) => handleSetRecords(rows, true, src)}
              onOpenGeneralReport={() => navigateTo('general')}
            />
          )}

          {activePage === 'cohorts' && (
            <CohortsPage
              lang={lang}
              theme={theme}
              activeClient={activeClient}
              records={activeRecords}
              onCalibrateFromRecords={(rows, src) => handleSetRecords(rows, true, src)}
              onOpenGeneralReport={() => navigateTo('general')}
            />
          )}

          {activePage === 'markov' && (
            <MarkovPage
              lang={lang}
              theme={theme}
              activeClient={activeClient}
              records={activeRecords}
              onCalibrateFromRecords={(rows, src) => handleSetRecords(rows, true, src)}
              onOpenGeneralReport={() => navigateTo('general')}
            />
          )}

          {activePage === 'discrete' && (
            <DiscreteChoicePage
              lang={lang}
              theme={theme}
              activeClient={activeClient}
              records={activeRecords}
              onCalibrateFromRecords={(rows, src) => handleSetRecords(rows, true, src)}
              onOpenGeneralReport={() => navigateTo('general')}
            />
          )}

          {activePage === 'queueing' && (
            <QueueingPage
              lang={lang}
              theme={theme}
              activeClient={activeClient}
              records={activeRecords}
              onCalibrateFromRecords={(rows, src) => handleSetRecords(rows, true, src)}
              onOpenGeneralReport={() => navigateTo('general')}
            />
          )}

          {activePage === 'bayesian' && (
            <BayesianPage
              lang={lang}
              theme={theme}
              activeClient={activeClient}
              records={activeRecords}
              onCalibrateFromRecords={(rows, src) => handleSetRecords(rows, true, src)}
              onOpenGeneralReport={() => navigateTo('general')}
            />
          )}

          {(activePage === 'benefits' ||
            activePage === 'segmentation' ||
            activePage === 'ebitda') && (
            <ModelDetailPage
              model={activePage}
              lang={lang}
              activeClient={activeClient}
              records={activeRecords}
              onCalibrateFromRecords={(rows, src) => handleSetRecords(rows, true, src)}
              onShowTooltip={showTooltip}
              onHideTooltip={hideTooltip}
              onOpenGeneralReport={() => navigateTo('general')}
            />
          )}
        </main>
        </ActivePackageContext.Provider>
      )}

      {/* ====================================================================
          INTERNAL EXECUTIVE FOOTER
         ==================================================================== */}
      <footer className="footer">
        <div className="site-container">
          <div className="footer-grid">
            <div>
              <div className="brand-logo" style={{ marginBottom: '1.1rem' }}>
                <OfficialLogo width={116} height={56} />
              </div>
              <p
                style={{
                  color: 'var(--text-silver)',
                  fontSize: '0.9rem',
                  maxWidth: '390px',
                }}
              >
                {t.footerTagline}
              </p>
            </div>

            <div className="footer-globe-block">
              <div
                className="font-mono-tech footer-globe-title"
                style={{
                  fontSize: '0.72rem',
                  letterSpacing: '0.14em',
                  color: 'var(--text-silver)',
                }}
              >
                {t.footerOfficesTitle}
              </div>
              <div className="footer-globe-wrap">
                <FooterGlobeCanvas theme={theme} />
              </div>
            </div>

            <div>
              <div
                className="font-mono-tech"
                style={{
                  fontSize: '0.72rem',
                  letterSpacing: '0.14em',
                  color: 'var(--text-silver)',
                  marginBottom: '1rem',
                }}
              >
                {t.footerPracticeTitle}
              </div>
              <ul className="office-list">
                <li>
                  <button
                    type="button"
                    style={{ background: 'none', border: 'none', color: 'inherit', padding: 0, textAlign: 'left' }}
                    onClick={() => navigateTo('montecarlo')}
                  >
                    {t.prac1}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    style={{ background: 'none', border: 'none', color: 'inherit', padding: 0, textAlign: 'left' }}
                    onClick={() => navigateTo('churn')}
                  >
                    {t.prac2}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    style={{ background: 'none', border: 'none', color: 'inherit', padding: 0, textAlign: 'left' }}
                    onClick={() => navigateTo('segmentation')}
                  >
                    {t.prac3}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    style={{ background: 'none', border: 'none', color: 'inherit', padding: 0, textAlign: 'left' }}
                    onClick={() => navigateTo('benefits')}
                  >
                    {t.prac4}
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div
            className="font-mono-tech"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '1rem',
              paddingTop: '1.5rem',
              borderTop: '1px solid var(--border-hairline)',
              fontSize: '0.72rem',
              color: 'var(--text-muted)',
            }}
          >
            <span>© 2026 46 &amp; 2 STRATEGIC ADVISORY LLC. INTERNAL ANALYTICS WORKSPACE.</span>
            <span>DARK / LIGHT DUAL THEME · ES / EN BILINGUAL</span>
          </div>
        </div>
      </footer>

      {accessStatus.role === 'admin' && (
        <AccessControlModal
          isOpen={accessModalOpen}
          onClose={() => setAccessModalOpen(false)}
          lang={lang}
          currentUser={currentUser}
        />
      )}
    </div>
  );
}
