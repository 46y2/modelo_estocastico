import { ArrowLeft, ArrowUpRight, ChevronDown, Moon, Sun } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { HeroGlobeCanvas } from './components/HeroGlobeCanvas';
import { NeuralEngineSection } from './components/NeuralEngineSection';
import { OfficialLogo } from './components/OfficialLogo';
import { RadarSection } from './components/RadarSection';
import {
  agendaPillars,
  type ClientDatasetProfile,
  clientPresets,
  generateSyntheticDataset,
  type Language,
  type SyntheticRecord,
  type ThemeMode,
  translations,
} from './data/advisoryData';
import { BayesianPage } from './pages/BayesianPage';
import { ChurnPage } from './pages/ChurnPage';
import { CohortsPage } from './pages/CohortsPage';
import { DataStudioPage } from './pages/DataStudioPage';
import { DiscreteChoicePage } from './pages/DiscreteChoicePage';
import { MarkovPage } from './pages/MarkovPage';
import { ModelDetailPage } from './pages/ModelDetailPage';
import { MonteCarloPage } from './pages/MonteCarloPage';
import { ProcessBlueprintPage } from './pages/ProcessBlueprintPage';
import { QueueingPage } from './pages/QueueingPage';

export type PageRoute =
  | 'landing'
  | 'data'
  | 'process'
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
    const saved = localStorage.getItem('462_theme');
    return saved === 'light' ? 'light' : 'dark';
  });
  const [activePage, setActivePage] = useState<PageRoute>('landing');
  const [clients, setClients] = useState<ClientDatasetProfile[]>(clientPresets);
  const [activeClientId, setActiveClientId] = useState<string>(clientPresets[0].id);
  const [recordsByClient, setRecordsByClient] = useState<Record<string, SyntheticRecord[]>>(() => ({
    [clientPresets[0].id]: generateSyntheticDataset(clientPresets[0], 40),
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
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const [tooltip, setTooltip] = useState<TooltipState>({
    visible: false,
    x: 0,
    y: 0,
    label: '',
    value: '',
  });

  const t = translations[lang];
  const activeClient = clients.find((c) => c.id === activeClientId) || clients[0];
  const activeRecords =
    recordsByClient[activeClient.id] || generateSyntheticDataset(activeClient, 40);
  const activePillar = agendaPillars[selectedAgendaIdx];

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'light');
    root.classList.add(theme);
    localStorage.setItem('462_theme', theme);
  }, [theme]);

  useEffect(() => {
    const handleOutside = (evt: globalThis.MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(evt.target as Node)) {
        setModelsMenuOpen(false);
      }
    };
    const handleKey = (evt: KeyboardEvent) => {
      if (evt.key === 'Escape') setModelsMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const navigateTo = useCallback((route: PageRoute) => {
    setActivePage(route);
    setModelsMenuOpen(false);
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
          [clientId]: generateSyntheticDataset(target, 40),
        }));
      }
    }
  };

  const handleUpdateClient = (updated: ClientDatasetProfile) => {
    setClients((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
  };

  const handleAddClient = (newClient: ClientDatasetProfile) => {
    setClients((prev) => [...prev, newClient]);
    setActiveClientId(newClient.id);
    setRecordsByClient((prev) => ({
      ...prev,
      [newClient.id]: generateSyntheticDataset(newClient, 40),
    }));
  };

  const handleToggleIntakeItem = (clientId: string, itemId: string) => {
    setCheckedIntakeByClient((prev) => {
      const current = prev[clientId] || [];
      const exists = current.includes(itemId);
      const next = {
        ...prev,
        [clientId]: exists ? current.filter((x) => x !== itemId) : [...current, itemId],
      };
      try {
        localStorage.setItem('462_intake_readiness_v1', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleSetRecords = (rows: SyntheticRecord[], calibrateClient = false) => {
    setRecordsByClient((prev) => ({
      ...prev,
      [activeClient.id]: rows,
    }));

    if (calibrateClient && rows.length > 0) {
      const avgMonthlySpend =
        rows.reduce((s, r) => s + r.monthlySpendUsd, 0) / rows.length;
      const avgChurn = rows.reduce((s, r) => s + r.churnRiskPct, 0) / rows.length;
      const newRet = Math.max(40, Math.min(96, +(100 - avgChurn).toFixed(1)));
      const newArpu = Math.max(20, Math.round(avgMonthlySpend * 12));
      handleUpdateClient({
        ...activeClient,
        annualArpuUsd: newArpu,
        baseRetentionPct: newRet,
        monteCarlo: {
          ...activeClient.monteCarlo,
          retBase: newRet,
          arancelM: +Math.max(0.05, newArpu / 1000).toFixed(2),
        },
        dataSourceTag: {
          es: `DATASET CARGADO (N = ${rows.length} REGISTROS CALIBRADOS)`,
          en: `LOADED DATASET (N = ${rows.length} CALIBRATED RECORDS)`,
        },
      });
    }
  };

  const modelMenuItems: { route: PageRoute; label: string; desc: string }[] = [
    {
      route: 'process',
      label:
        lang === 'es'
          ? 'Arquitectura de Proceso e Insumos (6 Pasos)'
          : 'Process Architecture & Intake (6 Steps)',
      desc:
        lang === 'es'
          ? 'Secuencia lógica, datos por industria y estructura de informe (7 secciones)'
          : 'Logical 6-step sequence, industry data intake & 7-section report contract',
    },
    {
      route: 'montecarlo',
      label: 'Monte Carlo (VAN & PDEI)',
      desc:
        lang === 'es'
          ? '10,000 iteraciones Box-Muller, abanico estocástico y VPN'
          : '10,000 Box-Muller iterations, stochastic cone & NPV',
    },
    {
      route: 'churn',
      label: lang === 'es' ? 'Predictivo de Churn (XGBoost + SHAP)' : 'Predictive Churn (XGBoost + SHAP)',
      desc:
        lang === 'es'
          ? 'Score individual en vivo, supervivencia y drivers SHAP'
          : 'Live individual scoring, survival & SHAP explainability',
    },
    {
      route: 'cohorts',
      label: lang === 'es' ? 'Cohort Analysis (M1–M24)' : 'Cohort Analysis (M1–M24)',
      desc:
        lang === 'es'
          ? 'Matriz de retención por carrera, edad, NSE, familia y trabajo'
          : 'Retention heatmap by segment, age, income, household & work',
    },
    {
      route: 'benefits',
      label: lang === 'es' ? 'Optimizador de Beneficios' : 'Benefit Program Optimizer',
      desc:
        lang === 'es'
          ? 'Impacto en retención, matrícula, pertenencia y ROI neto'
          : 'Retention, enrollment, belonging & net ROI simulation',
    },
    {
      route: 'markov',
      label: lang === 'es' ? 'Cadenas de Markov Absorbibles' : 'Absorbing Markov Chains',
      desc:
        lang === 'es'
          ? 'Matriz fundamental N=(I−Q)⁻¹, absorción B=NR y puente CRM'
          : 'Fundamental matrix N=(I−Q)⁻¹, B=NR absorption & CRM bridge',
    },
    {
      route: 'discrete',
      label: lang === 'es' ? 'Elección Discreta (Logit)' : 'Discrete Choice (Logit)',
      desc:
        lang === 'es'
          ? 'Utilidad sistemática, conjoint/fricción y cuotas de adopción'
          : 'Multinomial logit utility, friction & benefit adoption share',
    },
    {
      route: 'queueing',
      label: lang === 'es' ? 'Teoría de Colas (M/M/c)' : 'Queueing Theory (M/M/c)',
      desc:
        lang === 'es'
          ? 'Saturación ρ, espera Wq, abandono por impaciencia y capacidad c'
          : 'Utilization ρ, wait time Wq, reneging & server capacity c',
    },
    {
      route: 'bayesian',
      label: lang === 'es' ? 'Modelos Bayesianos Jerárquicos' : 'Hierarchical Bayesian Models',
      desc:
        lang === 'es'
          ? 'Partial pooling prior→posterior, IC 95% y reducción de incertidumbre'
          : 'Partial pooling prior→posterior, 95% CrI & uncertainty shrinkage',
    },
    {
      route: 'ebitda',
      label: lang === 'es' ? 'Bridge de EBITDA & EV' : 'EBITDA Bridge & EV',
      desc:
        lang === 'es'
          ? 'Puente financiero multi-palanca y valoración por múltiplo'
          : 'Multi-lever financial waterfall & exit valuation',
    },
  ];

  const isModelRoute = modelMenuItems.some((m) => m.route === activePage);

  return (
    <div>
      {/* Vertical Architectural Coral-Red Rail Tag */}
      <div className="vertical-rail-tag">{t.railTag}</div>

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
          TOP NAVIGATION BAR (4 CORE LINKS + SCALABLE MODELS DROPDOWN)
         ==================================================================== */}
      <header className="navbar">
        <div className="site-container nav-inner">
          <button
            type="button"
            className="brand-logo"
            aria-label="46 & 2 Home"
            onClick={() => navigateTo('landing')}
          >
            <OfficialLogo width={84} height={40} />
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

            <div className="nav-dropdown-wrap" ref={dropdownRef}>
              <button
                type="button"
                className={`nav-route-btn ${isModelRoute ? 'active' : ''}`}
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

              {modelsMenuOpen && (
                <div className="nav-dropdown-menu" role="menu">
                  {modelMenuItems.map((item) => (
                    <button
                      key={item.route}
                      type="button"
                      role="menuitem"
                      className={`nav-dropdown-item ${activePage === item.route ? 'active' : ''}`}
                      onClick={() => navigateTo(item.route)}
                    >
                      <div className="nav-dropdown-item-title">
                        <span>{item.label}</span>
                        {activePage === item.route && (
                          <span style={{ fontSize: '0.62rem' }}>●</span>
                        )}
                      </div>
                      <span className="nav-dropdown-item-sub">{item.desc}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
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
                <span>{t.themeDark}</span>
              </button>
              <button
                type="button"
                className={`segmented-btn ${theme === 'light' ? 'active' : ''}`}
                onClick={() => setTheme('light')}
                title={t.themeLight}
              >
                <Sun size={13} />
                <span>{t.themeLight}</span>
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
          </div>
        </div>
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
                <div className="hero-kicker">{t.heroBadge}</div>

                <h1 className="hero-headline">
                  {t.heroHeadlinePre}
                  <span className="coral">{t.heroHeadlineHighlight}</span>
                  {t.heroHeadlinePost}
                </h1>

                <p className="hero-sub">{t.heroSub}</p>

                <div className="hero-cta-row">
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
                    onClick={() => navigateTo('montecarlo')}
                  >
                    {lang === 'es' ? 'Abrir Simulador Monte Carlo' : 'Open Monte Carlo Simulator'}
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
                <div className="telemetry-card coral-accent">
                  <div className="telemetry-top">
                    <span>{t.kpi1Label}</span>
                    <span>Q4 // AUDIT</span>
                  </div>
                  <div className="telemetry-main">
                    <div className="telemetry-val">+18.4%</div>
                    <div className="telemetry-delta">{t.kpi1Delta}</div>
                  </div>
                  <svg className="telemetry-spark" viewBox="0 0 240 28" preserveAspectRatio="none">
                    <path
                      d="M0 24 L40 21 L80 22 L120 15 L160 13 L200 7 L240 3"
                      fill="none"
                      stroke="#FF4B3E"
                      strokeWidth="2.2"
                    />
                    <circle cx="240" cy="3" r="3.5" fill="var(--text-white)" />
                  </svg>
                </div>

                <div className="telemetry-card">
                  <div className="telemetry-top">
                    <span>{t.kpi2Label}</span>
                    <span>MONTE CARLO</span>
                  </div>
                  <div className="telemetry-main">
                    <div className="telemetry-val">94.8%</div>
                    <div className="telemetry-delta">{t.kpi2Delta}</div>
                  </div>
                  <svg className="telemetry-spark" viewBox="0 0 240 28" preserveAspectRatio="none">
                    <path
                      d="M0 20 L40 18 L80 14 L120 15 L160 9 L200 8 L240 5"
                      fill="none"
                      stroke="var(--chart-poly-stroke)"
                      strokeWidth="2.2"
                    />
                    <circle cx="240" cy="5" r="3.5" fill="var(--text-white)" />
                  </svg>
                </div>

                <div className="telemetry-card">
                  <div className="telemetry-top">
                    <span>{t.kpi3Label}</span>
                    <span>MULTI-SECTOR</span>
                  </div>
                  <div className="telemetry-main">
                    <div className="telemetry-val">{clients.length}</div>
                    <div className="telemetry-delta">{t.kpi3Delta}</div>
                  </div>
                  <svg className="telemetry-spark" viewBox="0 0 240 28" preserveAspectRatio="none">
                    <path
                      d="M0 25 L40 23 L80 19 L120 16 L160 11 L200 9 L240 4"
                      fill="none"
                      stroke="var(--slate-5)"
                      strokeWidth="2.2"
                    />
                    <circle cx="240" cy="4" r="3.5" fill="#FF4B3E" />
                  </svg>
                </div>
              </div>
            </div>
          </section>

          {/* LANDING SECTION: ARCHITECTURAL AGENDA (01–06) WITH DIRECT PAGE LAUNCHERS */}
          <section id="architecture" className="section-block">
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
                    className={`agenda-item ${idx === selectedAgendaIdx ? 'active' : ''}`}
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

              <div className="agenda-blueprint-drawer">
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
            </div>
          </section>

          {/* LANDING SECTION: STRATEGIC & FINANCIAL RADAR */}
          <RadarSection
            lang={lang}
            onShowTooltip={showTooltip}
            onHideTooltip={hideTooltip}
          />

          {/* LANDING SECTION: 46 & 2 STOCHASTIC PROCESS PIPELINE */}
          <NeuralEngineSection
            lang={lang}
            theme={theme}
            activeIndustry={activeClient.industry}
            onNavigate={(route) => navigateTo(route)}
          />

          {/* LANDING SECTION: REFERENCE MANDATES & BENCHMARKS */}
          <section id="cases" className="section-block">
            <div className="site-container">
              <div className="section-header-row">
                <div>
                  <div className="eyebrow">{t.sec05Eyebrow}</div>
                  <h2 className="section-title">
                    {t.sec05TitlePre}
                    <span className="coral">{t.sec05TitleHighlight}</span>
                  </h2>
                  <p className="section-subtitle">{t.sec05Sub}</p>
                </div>
              </div>

              <div className="cases-grid">
                <article className="case-card">
                  <div>
                    <div className="case-region">{t.case1Region}</div>
                    <h3 className="case-title">{t.case1Title}</h3>
                    <p className="case-body">{t.case1Body}</p>
                  </div>
                  <div className="case-metrics">
                    <div>
                      <div className="case-metric-val">+310 bps</div>
                      <div className="case-metric-lbl">{t.case1M1}</div>
                    </div>
                    <div>
                      <div className="case-metric-val">-24%</div>
                      <div className="case-metric-lbl">{t.case1M2}</div>
                    </div>
                  </div>
                </article>

                <article className="case-card">
                  <div>
                    <div className="case-region">{t.case2Region}</div>
                    <h3 className="case-title">{t.case2Title}</h3>
                    <p className="case-body">{t.case2Body}</p>
                  </div>
                  <div className="case-metrics">
                    <div>
                      <div className="case-metric-val">$46.5M</div>
                      <div className="case-metric-lbl">{t.case2M1}</div>
                    </div>
                    <div>
                      <div className="case-metric-val">{lang === 'es' ? '-19 días' : '-19 days'}</div>
                      <div className="case-metric-lbl">{t.case2M2}</div>
                    </div>
                  </div>
                </article>

                <article className="case-card">
                  <div>
                    <div className="case-region">{t.case3Region}</div>
                    <h3 className="case-title">{t.case3Title}</h3>
                    <p className="case-body">{t.case3Body}</p>
                  </div>
                  <div className="case-metrics">
                    <div>
                      <div className="case-metric-val">81.4%</div>
                      <div className="case-metric-lbl">{t.case3M1}</div>
                    </div>
                    <div>
                      <div className="case-metric-val">+14.2%</div>
                      <div className="case-metric-lbl">{t.case3M2}</div>
                    </div>
                  </div>
                </article>
              </div>
            </div>
          </section>
        </>
      )}

      {/* ====================================================================
          ROUTE 2..9: DEDICATED PAGES FOR EACH MODEL & DATA STUDIO
         ==================================================================== */}
      {activePage !== 'landing' && (
        <main className="page-shell">
          <div className="site-container">
            <div className="model-subnav-bar">
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.55rem' }}>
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
                    {modelMenuItems.map((m) => (
                      <option key={m.route} value={m.route}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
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
                  style={{ width: 'auto', minWidth: '215px', padding: '0.4rem 0.7rem', fontSize: '0.72rem' }}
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

          {activePage === 'data' && (
            <DataStudioPage
              lang={lang}
              clients={clients}
              activeClient={activeClient}
              records={activeRecords}
              checkedIntakeByClient={checkedIntakeByClient}
              onToggleIntakeItem={handleToggleIntakeItem}
              onOpenProcessBlueprint={() => navigateTo('process')}
              onSelectClient={handleSelectClient}
              onUpdateClient={handleUpdateClient}
              onAddClient={handleAddClient}
              onSetRecords={handleSetRecords}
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
            />
          )}

          {activePage === 'montecarlo' && (
            <MonteCarloPage
              lang={lang}
              theme={theme}
              activeClient={activeClient}
              onCalibrateFromRecords={(rows) => handleSetRecords(rows, true)}
            />
          )}

          {activePage === 'churn' && (
            <ChurnPage
              lang={lang}
              theme={theme}
              activeClient={activeClient}
              records={activeRecords}
              onCalibrateFromRecords={(rows) => handleSetRecords(rows, true)}
            />
          )}

          {activePage === 'cohorts' && (
            <CohortsPage
              lang={lang}
              theme={theme}
              activeClient={activeClient}
              records={activeRecords}
              onCalibrateFromRecords={(rows) => handleSetRecords(rows, true)}
            />
          )}

          {activePage === 'markov' && (
            <MarkovPage
              lang={lang}
              theme={theme}
              activeClient={activeClient}
              records={activeRecords}
              onCalibrateFromRecords={(rows) => handleSetRecords(rows, true)}
            />
          )}

          {activePage === 'discrete' && (
            <DiscreteChoicePage
              lang={lang}
              theme={theme}
              activeClient={activeClient}
              records={activeRecords}
              onCalibrateFromRecords={(rows) => handleSetRecords(rows, true)}
            />
          )}

          {activePage === 'queueing' && (
            <QueueingPage
              lang={lang}
              theme={theme}
              activeClient={activeClient}
              records={activeRecords}
              onCalibrateFromRecords={(rows) => handleSetRecords(rows, true)}
            />
          )}

          {activePage === 'bayesian' && (
            <BayesianPage
              lang={lang}
              theme={theme}
              activeClient={activeClient}
              records={activeRecords}
              onCalibrateFromRecords={(rows) => handleSetRecords(rows, true)}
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
              onCalibrateFromRecords={(rows) => handleSetRecords(rows, true)}
              onShowTooltip={showTooltip}
              onHideTooltip={hideTooltip}
            />
          )}
        </main>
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
                {t.footerOfficesTitle}
              </div>
              <ul className="office-list">
                <li>
                  <strong>SANTIAGO</strong> — Av. Apoquindo 4501, Las Condes
                </li>
                <li>
                  <strong>NEW YORK</strong> — 432 Park Avenue, Suite 2800
                </li>
                <li>
                  <strong>MADRID</strong> — Paseo de la Castellana 95
                </li>
              </ul>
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
    </div>
  );
}
