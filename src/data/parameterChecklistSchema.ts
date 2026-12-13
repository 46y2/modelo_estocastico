import {
  type ClientDatasetProfile,
  computeArancelFromAnnualArpu,
  computeDefaultSampleSize,
  type IndustryKey,
  type Language,
  type LocalizedText,
  type ParameterChecklistEntry,
  type ParameterProvenance,
  type SyntheticRecord,
} from './advisoryData';

export type ParameterDomainId =
  | 'population_economy'
  | 'segments_weights'
  | 'benefits_catalog'
  | 'cohorts_churn'
  | 'markov_choice'
  | 'queueing_ops'
  | 'financial_bayesian';

export interface ParameterDomainMeta {
  id: ParameterDomainId;
  code: string;
  title: LocalizedText;
  subtitle: LocalizedText;
  crmDeliverables: LocalizedText;
  isTableEditor?: 'segments' | 'benefits';
}

export interface ParameterFieldSpec {
  key: string;
  domain: ParameterDomainId;
  label: LocalizedText;
  unit: string;
  inputType: 'number' | 'select';
  min?: number;
  max?: number;
  step?: number;
  selectOptions?: { value: string; label: LocalizedText }[];
  feedsModels: LocalizedText;
  crmArtifact: LocalizedText;
  tooltipWhat: LocalizedText;
  tooltipWhereToGet: LocalizedText;
  tooltipHygiene: LocalizedText;
  defaultSourceIfUnset: ParameterProvenance;
  readValue: (client: ClientDatasetProfile, sampleN: number) => number | string;
  proposeValue: (
    client: ClientDatasetProfile,
    draftPopulationN: number,
    draftRetentionPct: number
  ) => { value: number | string; rationale: LocalizedText; rangeHint: string };
}

export const PARAMETER_DOMAINS: ParameterDomainMeta[] = [
  {
    id: 'population_economy',
    code: '01',
    title: { es: 'Universo, Economía Base y Muestra', en: 'Population, Unit Economics & Sample' },
    subtitle: {
      es: 'Define la escala poblacional N, ingresos unitarios, retención base, volatilidad y muestra n.',
      en: 'Defines population scale N, unit economics, base retention, volatility & calibration sample n.',
    },
    crmDeliverables: {
      es: 'Ficha Cliente · Línea Base Financiera · Diseño Muestral',
      en: 'Client Brief · Financial Baseline · Sampling Plan',
    },
  },
  {
    id: 'segments_weights',
    code: '02',
    title: { es: 'Segmentos Latentes y Pesos Relativos', en: 'Latent Segments & Relative Weights' },
    subtitle: {
      es: 'Estructura de la población sintética: pesos (%), churn base, engagement, pertenencia y ARPU por perfil.',
      en: 'Synthetic population structure: share weights (%), base churn, engagement, belonging & ARPU per profile.',
    },
    crmDeliverables: {
      es: 'Mapa de Segmentación · Población Sintética · Guía Focus Groups',
      en: 'Segmentation Map · Synthetic Population · Focus Group Guide',
    },
    isTableEditor: 'segments',
  },
  {
    id: 'benefits_catalog',
    code: '03',
    title: { es: 'Productos / Beneficios e Impacto Esperado', en: 'Products / Benefits & Impact Weights' },
    subtitle: {
      es: 'Catálogo de palancas de valor: costo mensual unitario, lift en retención, matrícula, pertenencia y adopción.',
      en: 'Value lever catalog: monthly unit cost, retention/enrollment/belonging lifts & target adoption.',
    },
    crmDeliverables: {
      es: 'Portafolio de Beneficios · Matriz de Asignación · ROI Programa',
      en: 'Benefit Portfolio · Targeting Matrix · Program ROI',
    },
    isTableEditor: 'benefits',
  },
  {
    id: 'cohorts_churn',
    code: '04',
    title: { es: 'Parámetros de Cohorte y Drivers de Churn', en: 'Cohort Levers & Churn Risk Drivers' },
    subtitle: {
      es: 'Pesos relativos de palancas longitudinales (M1–M24) y línea base conductual para XGBoost + SHAP.',
      en: 'Longitudinal cohort lever weights (M1–M24) and behavioral baseline for XGBoost + SHAP.',
    },
    crmDeliverables: {
      es: 'Curvas de Supervivencia · Score Individual de Fuga · Alertas Tempranas',
      en: 'Survival Curves · Individual Churn Score · Early Warnings',
    },
  },
  {
    id: 'markov_choice',
    code: '05',
    title: { es: 'Transiciones (Markov) y Preferencia (Elección Discreta)', en: 'State Transitions (Markov) & Discrete Choice' },
    subtitle: {
      es: 'Flujos entre estados transitorios/absorbentes y sensibilidades a valor percibido vs. fricción.',
      en: 'Flows across transient/absorbing states and perceived value vs. friction sensitivities.',
    },
    crmDeliverables: {
      es: 'Matriz N=(I−Q)⁻¹ y Absorción · Tarjetas de Elección (Choice Cards)',
      en: 'Fundamental Matrix N & Absorption · Field Choice Cards',
    },
  },
  {
    id: 'queueing_ops',
    code: '06',
    title: { es: 'Procesos Críticos y Capacidad Operativa (Colas)', en: 'Critical Processes & Service Capacity (Queueing)' },
    subtitle: {
      es: 'Demanda horaria (λ), velocidad de atención (μ), dotación (c), paciencia y costos de abandono/servidor.',
      en: 'Arrival rate (λ), service rate (μ), staffing (c), patience threshold & abandon/server costs.',
    },
    crmDeliverables: {
      es: 'Diagnóstico Cuellos de Botella · Dimensionamiento Dotación · SLA',
      en: 'Bottleneck Diagnosis · Staffing Sizing · SLA',
    },
  },
  {
    id: 'financial_bayesian',
    code: '07',
    title: { es: 'Caso de Negocio (Monte Carlo, Bayesiano y EBITDA)', en: 'Business Case (Monte Carlo, Bayesian & EBITDA)' },
    subtitle: {
      es: 'Supuestos estocásticos CapEx/OpEx/WACC, evidencia empírica prior→posterior y palancas de valoración EV.',
      en: 'Stochastic CapEx/OpEx/WACC assumptions, Bayesian prior→posterior evidence & EV valuation levers.',
    },
    crmDeliverables: {
      es: 'Informe Ejecutivo 7 Secciones · Caso de Negocio P10/P50/P90 · Bridge EV',
      en: '7-Section Executive Report · P10/P50/P90 Business Case · EV Bridge',
    },
  },
];

interface IndustryBenchmarkPack {
  retVol: number;
  actMedia: number;
  actVol: number;
  liftMedia: number;
  liftVol: number;
  wacc: number;
  crecMat: number;
  sinLogin: number;
  loginsSem: number;
  entregasPct: number;
  mora: number;
  notas: number;
  cargaLaboral: number;
  bimestre: number;
  becas: number;
  tutoria: number;
  morosidad: number;
  flexibilidad: number;
  betaValue: number;
  betaFriction: number;
  activationFriction: number;
  logitScale: number;
  lambdaHr: number;
  muHr: number;
  serversC: number;
  patienceHrs: number;
  abandonCost: number;
  serverCostMonthly: number;
  kappa0: number;
  tauPp: number;
  pricingVal: number;
  retentionVal: number;
  opexVal: number;
}

const INDUSTRY_BENCHMARKS: Record<IndustryKey, IndustryBenchmarkPack> = {
  education: {
    retVol: 2.2,
    actMedia: 44,
    actVol: 8.5,
    liftMedia: 4.1,
    liftVol: 1.2,
    wacc: 9.5,
    crecMat: 4.5,
    sinLogin: 6.5,
    loginsSem: 3.4,
    entregasPct: 70,
    mora: 9,
    notas: 4.9,
    cargaLaboral: 38,
    bimestre: 6,
    becas: 15,
    tutoria: 20,
    morosidad: 12,
    flexibilidad: 18,
    betaValue: 1.45,
    betaFriction: -1.2,
    activationFriction: 4.0,
    logitScale: 1.0,
    lambdaHr: 85,
    muHr: 18,
    serversC: 5,
    patienceHrs: 6.0,
    abandonCost: 120000,
    serverCostMonthly: 850000,
    kappa0: 120,
    tauPp: 6.5,
    pricingVal: 3.2,
    retentionVal: 4.5,
    opexVal: 3.5,
  },
  metro_finance: {
    retVol: 1.8,
    actMedia: 52,
    actVol: 7.0,
    liftMedia: 3.2,
    liftVol: 0.9,
    wacc: 10.5,
    crecMat: 6.0,
    sinLogin: 4.0,
    loginsSem: 5.2,
    entregasPct: 82,
    mora: 5,
    notas: 5.6,
    cargaLaboral: 40,
    bimestre: 4,
    becas: 18,
    tutoria: 12,
    morosidad: 15,
    flexibilidad: 20,
    betaValue: 1.55,
    betaFriction: -1.45,
    activationFriction: 3.2,
    logitScale: 1.0,
    lambdaHr: 140,
    muHr: 28,
    serversC: 6,
    patienceHrs: 2.5,
    abandonCost: 85,
    serverCostMonthly: 1800,
    kappa0: 140,
    tauPp: 5.0,
    pricingVal: 2.8,
    retentionVal: 3.8,
    opexVal: 4.2,
  },
  airport: {
    retVol: 2.5,
    actMedia: 38,
    actVol: 9.0,
    liftMedia: 3.5,
    liftVol: 1.1,
    wacc: 8.8,
    crecMat: 5.2,
    sinLogin: 10.0,
    loginsSem: 2.1,
    entregasPct: 74,
    mora: 3,
    notas: 5.4,
    cargaLaboral: 35,
    bimestre: 3,
    becas: 14,
    tutoria: 16,
    morosidad: 8,
    flexibilidad: 22,
    betaValue: 1.35,
    betaFriction: -1.5,
    activationFriction: 3.5,
    logitScale: 1.0,
    lambdaHr: 210,
    muHr: 32,
    serversC: 8,
    patienceHrs: 1.2,
    abandonCost: 42,
    serverCostMonthly: 2200,
    kappa0: 110,
    tauPp: 7.0,
    pricingVal: 4.0,
    retentionVal: 3.2,
    opexVal: 3.0,
  },
  health: {
    retVol: 1.9,
    actMedia: 48,
    actVol: 7.5,
    liftMedia: 3.8,
    liftVol: 1.0,
    wacc: 9.0,
    crecMat: 4.0,
    sinLogin: 8.0,
    loginsSem: 2.6,
    entregasPct: 78,
    mora: 6,
    notas: 5.3,
    cargaLaboral: 36,
    bimestre: 4,
    becas: 16,
    tutoria: 22,
    morosidad: 10,
    flexibilidad: 18,
    betaValue: 1.6,
    betaFriction: -1.35,
    activationFriction: 3.8,
    logitScale: 1.0,
    lambdaHr: 115,
    muHr: 20,
    serversC: 7,
    patienceHrs: 3.0,
    abandonCost: 110,
    serverCostMonthly: 2100,
    kappa0: 130,
    tauPp: 5.5,
    pricingVal: 3.0,
    retentionVal: 4.2,
    opexVal: 3.8,
  },
  gym: {
    retVol: 3.2,
    actMedia: 55,
    actVol: 9.5,
    liftMedia: 5.0,
    liftVol: 1.5,
    wacc: 11.0,
    crecMat: 7.0,
    sinLogin: 5.5,
    loginsSem: 3.0,
    entregasPct: 65,
    mora: 7,
    notas: 4.8,
    cargaLaboral: 40,
    bimestre: 3,
    becas: 12,
    tutoria: 24,
    morosidad: 14,
    flexibilidad: 22,
    betaValue: 1.4,
    betaFriction: -1.25,
    activationFriction: 2.8,
    logitScale: 1.0,
    lambdaHr: 95,
    muHr: 24,
    serversC: 5,
    patienceHrs: 1.5,
    abandonCost: 48,
    serverCostMonthly: 1450,
    kappa0: 100,
    tauPp: 7.5,
    pricingVal: 3.5,
    retentionVal: 5.0,
    opexVal: 3.2,
  },
  sports_club: {
    retVol: 2.0,
    actMedia: 50,
    actVol: 8.0,
    liftMedia: 3.6,
    liftVol: 1.0,
    wacc: 9.5,
    crecMat: 4.2,
    sinLogin: 7.0,
    loginsSem: 2.8,
    entregasPct: 76,
    mora: 6,
    notas: 5.5,
    cargaLaboral: 34,
    bimestre: 6,
    becas: 14,
    tutoria: 18,
    morosidad: 10,
    flexibilidad: 20,
    betaValue: 1.5,
    betaFriction: -1.15,
    activationFriction: 3.0,
    logitScale: 1.0,
    lambdaHr: 60,
    muHr: 16,
    serversC: 5,
    patienceHrs: 4.0,
    abandonCost: 135,
    serverCostMonthly: 1700,
    kappa0: 110,
    tauPp: 6.0,
    pricingVal: 3.8,
    retentionVal: 4.0,
    opexVal: 2.8,
  },
};

export function getIndustryBenchmark(industry: IndustryKey): IndustryBenchmarkPack {
  return INDUSTRY_BENCHMARKS[industry] || INDUSTRY_BENCHMARKS.education;
}

export const PARAMETER_FIELDS: ParameterFieldSpec[] = [
  // ======================== 01. POPULATION & UNIT ECONOMICS ========================
  {
    key: 'activeUsers',
    domain: 'population_economy',
    label: { es: 'Universo Poblacional Total (N)', en: 'Total Population Universe (N)' },
    unit: 'usuarios',
    inputType: 'number',
    min: 100,
    step: 100,
    feedsModels: { es: 'Todos los 10 Modelos', en: 'All 10 Models' },
    crmArtifact: { es: 'Dimensionamiento Mercado / Base Activa', en: 'Active Base Sizing' },
    tooltipWhat: {
      es: 'Total real de alumnos, clientes, socios o usuarios activos sobre los cuales se proyectan ingresos, retención, costos de programa y valoración EV. Puede ir desde cientos hasta millones en consumo masivo.',
      en: 'Actual total active students, customers, or users onto which revenues, retention, benefit costs, and EV valuation are projected. Scales from hundreds to millions.',
    },
    tooltipWhereToGet: {
      es: 'Dato duro desde ERP, matrícula vigente (SIES/CNED en educación), base CRM activa o memorias anuales públicas.',
      en: 'Hard data from ERP, active enrollment registry, CRM active base, or public annual reports.',
    },
    tooltipHygiene: {
      es: 'Separar usuarios activos vigentes de históricos inactivos para no inflar el impacto financiero.',
      en: 'Separate currently active users from inactive historical records to avoid inflating financial impact.',
    },
    defaultSourceIfUnset: 'client_hard',
    readValue: (c) => c.activeUsers,
    proposeValue: (c) => ({
      value: c.activeUsers,
      rationale: {
        es: 'Línea base institucional registrada en el perfil del cliente.',
        en: 'Institutional baseline recorded in the client profile.',
      },
      rangeHint: `[${Math.round(c.activeUsers * 0.85).toLocaleString()} – ${Math.round(c.activeUsers * 1.15).toLocaleString()}]`,
    }),
  },
  {
    key: 'annualArpuUsd',
    domain: 'population_economy',
    label: { es: 'ARPU / Arancel Anual Neto (USD Eq.)', en: 'Net Annual ARPU / Tuition (USD Eq.)' },
    unit: 'USD/año',
    inputType: 'number',
    min: 10,
    step: 10,
    feedsModels: { es: 'Monte Carlo · Beneficios · EBITDA · Segmentos', en: 'Monte Carlo · Benefits · EBITDA · Segments' },
    crmArtifact: { es: 'Unit Economics & LTV', en: 'Unit Economics & LTV' },
    tooltipWhat: {
      es: 'Ingreso neto anual promedio por usuario/alumno activo después de becas o descuentos base. Determina el valor económico de cada punto de retención salvado.',
      en: 'Average net annual revenue per active user/student after baseline discounts. Determines the economic value of each retained user.',
    },
    tooltipWhereToGet: {
      es: 'Ingresos operacionales totales / base activa promedio (ERP Financiero o aranceles públicos referenciales SIES).',
      en: 'Total operating revenue divided by average active base (ERP or public tuition/pricing benchmarks).',
    },
    tooltipHygiene: {
      es: 'Usar ingreso neto cobrado (no precio de lista bruto) para evitar sobreestimar VAN y ROI.',
      en: 'Use net realized revenue (not gross list price) to avoid overstating NPV and ROI.',
    },
    defaultSourceIfUnset: 'client_hard',
    readValue: (c) => c.annualArpuUsd,
    proposeValue: (c) => ({
      value: c.annualArpuUsd,
      rationale: {
        es: 'ARPU neto de referencia calibrado para la industria y escala del cliente.',
        en: 'Reference net ARPU calibrated to the client industry and scale.',
      },
      rangeHint: `$${Math.round(c.annualArpuUsd * 0.8)} – $${Math.round(c.annualArpuUsd * 1.2)}`,
    }),
  },
  {
    key: 'baseRetentionPct',
    domain: 'population_economy',
    label: { es: 'Retención Base Anual (Línea Base)', en: 'Baseline Annual Retention' },
    unit: '%',
    inputType: 'number',
    min: 20,
    max: 99,
    step: 0.1,
    feedsModels: { es: 'Cohortes · Monte Carlo · Markov · Bayesiano · EBITDA', en: 'Cohorts · Monte Carlo · Markov · Bayesian · EBITDA' },
    crmArtifact: { es: 'Diagnóstico Retención & Meta PDEI', en: 'Retention Baseline & Target' },
    tooltipWhat: {
      es: 'Porcentaje de usuarios/alumnos que permanecen activos al cabo de 12 meses (o ciclo anual) sin intervención nueva. El churn base implícito es (100% − Retención).',
      en: 'Percentage of users/students remaining active after 12 months without new interventions. Implied base churn is (100% − Retention).',
    },
    tooltipWhereToGet: {
      es: 'Registros históricos de matrícula/renovación año-a-año o benchmark sectorial público (ej. SIES 1er año).',
      en: 'Historical YoY renewal/retention logs or public sector benchmarks.',
    },
    tooltipHygiene: {
      es: 'Validar si incluye deserción temprana (primeros 90 días / Bimestres 1–2) para consistencia con Cohortes.',
      en: 'Verify whether early drop-off is included so it aligns cleanly with Cohort survival curves.',
    },
    defaultSourceIfUnset: 'client_hard',
    readValue: (c) => c.baseRetentionPct,
    proposeValue: (c) => ({
      value: c.baseRetentionPct,
      rationale: {
        es: 'Tasa histórica base observada o benchmark sectorial de permanencia.',
        en: 'Observed historical retention rate or industry benchmark.',
      },
      rangeHint: `${Math.max(30, +(c.baseRetentionPct - 4).toFixed(1))}% – ${Math.min(97, +(c.baseRetentionPct + 4).toFixed(1))}%`,
    }),
  },
  {
    key: 'baseMarginPct',
    domain: 'population_economy',
    label: { es: 'Margen EBITDA Operacional Base', en: 'Baseline EBITDA Margin' },
    unit: '%',
    inputType: 'number',
    min: 1,
    max: 85,
    step: 0.5,
    feedsModels: { es: 'EBITDA Bridge · Beneficios · Markov', en: 'EBITDA Bridge · Benefits · Markov' },
    crmArtifact: { es: 'Bridge Financiero & Valoración EV', en: 'Financial Bridge & EV Valuation' },
    tooltipWhat: {
      es: 'Margen operacional antes de intereses, impuestos y depreciación de la operación actual. Define cuánto EBITDA incremental genera cada dólar de ingreso retenido.',
      en: 'Current operating EBITDA margin. Determines incremental EBITDA contribution per retained revenue dollar.',
    },
    tooltipWhereToGet: {
      es: 'Estado de Resultados (EE.FF.) del cliente o comparables públicos del sector.',
      en: 'Client P&L statements or public sector comparables.',
    },
    tooltipHygiene: {
      es: 'Mantener consistencia entre margen de contribución incremental y margen EBITDA consolidado.',
      en: 'Keep incremental contribution margin consistent with consolidated EBITDA margin.',
    },
    defaultSourceIfUnset: 'open_source',
    readValue: (c) => c.baseMarginPct,
    proposeValue: (c) => ({
      value: c.baseMarginPct,
      rationale: {
        es: 'Benchmark de margen EBITDA para operadores de escala comparable en la industria.',
        en: 'EBITDA margin benchmark for comparable operators in this sector.',
      },
      rangeHint: `${Math.max(5, c.baseMarginPct - 5)}% – ${Math.min(70, c.baseMarginPct + 5)}%`,
    }),
  },
  {
    key: 'exitMultiple',
    domain: 'population_economy',
    label: { es: 'Múltiplo de Valoración (EV / EBITDA)', en: 'Valuation Multiple (EV / EBITDA)' },
    unit: 'x',
    inputType: 'number',
    min: 2,
    max: 30,
    step: 0.5,
    feedsModels: { es: 'EBITDA Bridge · Análisis General', en: 'EBITDA Bridge · General Analysis' },
    crmArtifact: { es: 'Creación de Valor Patrimonial (EV)', en: 'Enterprise Value Creation (EV)' },
    tooltipWhat: {
      es: 'Múltiplo de mercado utilizado para traducir la expansión de EBITDA recurrente en creación de Valor Empresa (Enterprise Value).',
      en: 'Market multiple used to translate recurring EBITDA expansion into Enterprise Value creation.',
    },
    tooltipWhereToGet: {
      es: 'Transacciones M&A comparables, Damodaran sector multiples o tesis del fondo/directorio.',
      en: 'Comparable M&A transactions, Damodaran sector multiples, or board/PE valuation thesis.',
    },
    tooltipHygiene: {
      es: 'Usar un múltiplo conservador de entrada/salida (evitar múltiplos pico de burbuja).',
      en: 'Use a conservative entry/exit multiple to avoid inflating headline EV.',
    },
    defaultSourceIfUnset: 'open_source',
    readValue: (c) => c.exitMultiple,
    proposeValue: (c) => ({
      value: c.exitMultiple,
      rationale: {
        es: 'Múltiplo sectorial estándar EV/EBITDA para la vertical del cliente.',
        en: 'Standard sector EV/EBITDA multiple for the client vertical.',
      },
      rangeHint: `${Math.max(3, c.exitMultiple - 2)}x – ${c.exitMultiple + 2}x`,
    }),
  },
  {
    key: 'volatilityPct',
    domain: 'population_economy',
    label: { es: 'Volatilidad / Dispersión Estocástica (σ)', en: 'Stochastic Dispersion (σ)' },
    unit: '%',
    inputType: 'number',
    min: 4,
    max: 35,
    step: 0.5,
    feedsModels: { es: 'Población Sintética · Monte Carlo', en: 'Synthetic Population · Monte Carlo' },
    crmArtifact: { es: 'Generación de Población Sintética', en: 'Synthetic Population Generation' },
    tooltipWhat: {
      es: 'Controla qué tan heterogéneos son los individuos dentro de cada segmento al generar la población sintética (ancho de las campanas gaussianas).',
      en: 'Controls individual heterogeneity within each segment when generating synthetic records (Gaussian width).',
    },
    tooltipWhereToGet: {
      es: 'Desviación estándar histórica de retención/uso por cohorte, o 12%–16% como prior cuando no hay microdatos.',
      en: 'Historical SD of cohort retention/usage, or 12%–16% prior when microdata are unavailable.',
    },
    tooltipHygiene: {
      es: 'Si hay poca información empírica, preferir volatilidad ≥ 14% para no subestimar la cola de riesgo.',
      en: 'Under scarce empirical data, keep volatility ≥ 14% to avoid understating tail risk.',
    },
    defaultSourceIfUnset: 'system_proposed',
    readValue: (c) => c.volatilityPct,
    proposeValue: () => ({
      value: 14,
      rationale: {
        es: 'Dispersión estándar recomendada (14%) para poblaciones heterogéneas pre-encuesta.',
        en: 'Recommended 14% dispersion for heterogeneous pre-survey populations.',
      },
      rangeHint: '10% – 20%',
    }),
  },
  {
    key: 'sampleN',
    domain: 'population_economy',
    label: { es: 'Tamaño Muestra Sintética de Calibración (n)', en: 'Synthetic Calibration Sample Size (n)' },
    unit: 'reg.',
    inputType: 'number',
    min: 30,
    max: 9604,
    step: 10,
    feedsModels: { es: 'Datos Clientes · Segmentos · Churn · Cohortes', en: 'Clients & Data · Segments · Churn · Cohorts' },
    crmArtifact: { es: 'Dataset Sintético Calibrado (FPC)', en: 'Calibrated Synthetic Dataset (FPC)' },
    tooltipWhat: {
      es: 'Cantidad de micro-registros sintéticos generados para calibrar proporciones, tablas y gráficos sin ralentizar el navegador. Escala por fórmula FPC independientemente de si N son miles o millones.',
      en: 'Number of synthetic micro-records generated to calibrate proportions and charts cleanly. Scales via FPC regardless of whether N is thousands or millions.',
    },
    tooltipWhereToGet: {
      es: 'Calculado automáticamente por corrección de población finita (IC 95%): ±5% (~382), ±3% (~1,046–1,068), ±2% (~2,400).',
      en: 'Auto-computed via finite population correction (95% CI): ±5% (~382), ±3% (~1,046–1,068), ±2% (~2,400).',
    },
    tooltipHygiene: {
      es: 'Mantener al menos el n requerido para ±3% (máx. 1,068 incluso en consumo masivo con millones de clientes).',
      en: 'Keep at least the ±3% sample size (caps at 1,068 even for multi-million mass-consumer populations).',
    },
    defaultSourceIfUnset: 'system_proposed',
    readValue: (_c, sampleN) => sampleN,
    proposeValue: (_c, draftPopulationN) => {
      const rec = computeDefaultSampleSize(draftPopulationN, 3);
      return {
        value: rec,
        rationale: {
          es: `Fórmula FPC exacta para margen de error ±3% (IC 95%) sobre N=${draftPopulationN.toLocaleString()}.`,
          en: `Exact FPC sample size for ±3% margin of error (95% CI) on N=${draftPopulationN.toLocaleString()}.`,
        },
        rangeHint: `±5%: ${computeDefaultSampleSize(draftPopulationN, 5)} · ±3%: ${rec}`,
      };
    },
  },

  // ======================== 04. COHORTS & CHURN DRIVERS ========================
  {
    key: 'cohorts_becas',
    domain: 'cohorts_churn',
    label: { es: 'Peso Palanca Cohortes: Alivio Financiero / Becas', en: 'Cohort Lever Weight: Financial Relief / Grants' },
    unit: 'pts',
    inputType: 'number',
    min: 0,
    max: 50,
    step: 1,
    feedsModels: { es: 'Análisis de Cohortes (M1–M24)', en: 'Cohort Analysis (M1–M24)' },
    crmArtifact: { es: 'Simulador Longitudinal de Cohortes', en: 'Longitudinal Cohort Simulator' },
    tooltipWhat: {
      es: 'Intensidad inicial (%) del programa de alivio financiero, descuentos o becas condicionadas aplicado sobre la matriz de cohortes.',
      en: 'Baseline intensity (%) of financial relief, discounts, or conditional grants applied to the cohort survival matrix.',
    },
    tooltipWhereToGet: {
      es: 'Política comercial/becas vigente del cliente o elasticidad estimada en focus groups.',
      en: 'Active client discount/grant policy or elasticity estimated in focus groups.',
    },
    tooltipHygiene: {
      es: 'Evaluar junto a sensibilidad a precio por segmento para evitar subsidio a usuarios que ya iban a permanecer.',
      en: 'Pair with segment price sensitivity to avoid subsidizing users who would stay anyway.',
    },
    defaultSourceIfUnset: 'system_proposed',
    readValue: (c) => c.importedModels?.cohorts?.params?.becas ?? getIndustryBenchmark(c.industry).becas,
    proposeValue: (c) => {
      const b = getIndustryBenchmark(c.industry);
      return {
        value: b.becas,
        rationale: { es: 'Intensidad recomendada por industria en Ola 1.', en: 'Recommended Wave-1 industry intensity.' },
        rangeHint: '10 – 25 pts',
      };
    },
  },
  {
    key: 'cohorts_tutoria',
    domain: 'cohorts_churn',
    label: { es: 'Peso Palanca Cohortes: Acompañamiento / Tutoría', en: 'Cohort Lever Weight: Coaching / Onboarding' },
    unit: 'pts',
    inputType: 'number',
    min: 0,
    max: 50,
    step: 1,
    feedsModels: { es: 'Análisis de Cohortes (M1–M24)', en: 'Cohort Analysis (M1–M24)' },
    crmArtifact: { es: 'Intervención Temprana por Cohorte', en: 'Early Cohort Intervention' },
    tooltipWhat: {
      es: 'Intensidad de acompañamiento proactivo, tutoría o customer success en la ventana crítica temprana.',
      en: 'Intensity of proactive onboarding, tutoring, or customer success during the early critical window.',
    },
    tooltipWhereToGet: {
      es: 'Tasa de cobertura actual de tutores/ejecutivos o meta operativa del proyecto.',
      en: 'Current advisor/tutor coverage rate or project operating target.',
    },
    tooltipHygiene: {
      es: 'Contrastar con dotación disponible (c) en Teoría de Colas para asegurar viabilidad operativa.',
      en: 'Cross-check against server capacity (c) in Queueing Theory for operational feasibility.',
    },
    defaultSourceIfUnset: 'system_proposed',
    readValue: (c) => c.importedModels?.cohorts?.params?.tutoria ?? getIndustryBenchmark(c.industry).tutoria,
    proposeValue: (c) => {
      const b = getIndustryBenchmark(c.industry);
      return {
        value: b.tutoria,
        rationale: { es: 'Cobertura estándar de acompañamiento temprano.', en: 'Standard early-stage support coverage.' },
        rangeHint: '12 – 30 pts',
      };
    },
  },
  {
    key: 'cohorts_morosidad',
    domain: 'cohorts_churn',
    label: { es: 'Peso Palanca Cohortes: Gestión Preventiva Morosidad', en: 'Cohort Lever Weight: Proactive Arrears Relief' },
    unit: 'pts',
    inputType: 'number',
    min: 0,
    max: 50,
    step: 1,
    feedsModels: { es: 'Análisis de Cohortes (M1–M24)', en: 'Cohort Analysis (M1–M24)' },
    crmArtifact: { es: 'Plan Mitigación Fricción de Pago', en: 'Payment Friction Mitigation Plan' },
    tooltipWhat: {
      es: 'Nivel de intervención sobre repactaciones flexibles, recordatorios inteligentes y flexibilización de mora temprana.',
      en: 'Intensity of flexible payment plans, smart reminders, and early delinquency mitigation.',
    },
    tooltipWhereToGet: {
      es: 'Área de cobranza / finanzas del cliente (% cartera recuperable en mora 1–30 días).',
      en: 'Client collections/finance team (% recoverable delinquency in days 1–30).',
    },
    tooltipHygiene: {
      es: 'Medir mora como señal preventiva antes del bloqueo automático de cuenta/plataforma.',
      en: 'Track arrears as a leading indicator prior to automated account suspension.',
    },
    defaultSourceIfUnset: 'system_proposed',
    readValue: (c) => c.importedModels?.cohorts?.params?.morosidad ?? getIndustryBenchmark(c.industry).morosidad,
    proposeValue: (c) => {
      const b = getIndustryBenchmark(c.industry);
      return {
        value: b.morosidad,
        rationale: { es: 'Esfuerzo balanceado de contención preventiva de mora.', en: 'Balanced proactive arrears containment.' },
        rangeHint: '8 – 22 pts',
      };
    },
  },
  {
    key: 'cohorts_flexibilidad',
    domain: 'cohorts_churn',
    label: { es: 'Peso Palanca Cohortes: Flexibilidad y Comunidad', en: 'Cohort Lever Weight: Flexibility & Community' },
    unit: 'pts',
    inputType: 'number',
    min: 0,
    max: 50,
    step: 1,
    feedsModels: { es: 'Análisis de Cohortes (M1–M24)', en: 'Cohort Analysis (M1–M24)' },
    crmArtifact: { es: 'Estrategia Pertenencia & Flexibilidad', en: 'Belonging & Flexibility Strategy' },
    tooltipWhat: {
      es: 'Peso de beneficios orientados a flexibilidad horaria/uso, pausas temporales y sentido de comunidad/identidad.',
      en: 'Weight of flexibility perks, temporary freezes, and community/belonging initiatives.',
    },
    tooltipWhereToGet: {
      es: 'Encuestas de satisfacción/NPS, motivos de baja declarados y talleres cualitativos.',
      en: 'NPS/CSAT surveys, stated churn reasons, and qualitative focus groups.',
    },
    tooltipHygiene: {
      es: 'Crítico en perfiles con alta carga laboral/familiar donde el churn no es solo precio.',
      en: 'Critical for time-constrained profiles where churn is driven by friction, not price alone.',
    },
    defaultSourceIfUnset: 'system_proposed',
    readValue: (c) => c.importedModels?.cohorts?.params?.flexibilidad ?? getIndustryBenchmark(c.industry).flexibilidad,
    proposeValue: (c) => {
      const b = getIndustryBenchmark(c.industry);
      return {
        value: b.flexibilidad,
        rationale: { es: 'Prior recomendado para adultos/usuarios con restricciones de tiempo.', en: 'Recommended prior for time-constrained users.' },
        rangeHint: '12 – 28 pts',
      };
    },
  },
  {
    key: 'churn_sinLogin',
    domain: 'cohorts_churn',
    label: { es: 'Inactividad Media sin Uso / Login', en: 'Mean Inactivity Days (No Login / Usage)' },
    unit: 'días',
    inputType: 'number',
    min: 0,
    max: 60,
    step: 0.5,
    feedsModels: { es: 'Churn Predictivo (XGBoost + SHAP)', en: 'Predictive Churn (XGBoost + SHAP)' },
    crmArtifact: { es: 'Umbral Alerta Inactividad Digital', en: 'Digital Inactivity Alert Threshold' },
    tooltipWhat: {
      es: 'Promedio de días consecutivos sin acceso a la plataforma/servicio (proxy conductual #1 en modelos de fuga).',
      en: 'Average consecutive days without platform/service usage (#1 behavioral predictor in churn models).',
    },
    tooltipWhereToGet: {
      es: 'Logs de LMS, App móvil, torniquetes o plataforma transaccional del cliente.',
      en: 'LMS logs, mobile app telemetry, access gates, or client transaction logs.',
    },
    tooltipHygiene: {
      es: 'Si supera los 10–14 días sin uso, el riesgo SHAP escala de forma no lineal.',
      en: 'Above 10–14 inactive days, SHAP churn risk escalates non-linearly.',
    },
    defaultSourceIfUnset: 'open_source',
    readValue: (c) => c.importedModels?.churn?.sinLogin ?? getIndustryBenchmark(c.industry).sinLogin,
    proposeValue: (c) => {
      const b = getIndustryBenchmark(c.industry);
      return {
        value: b.sinLogin,
        rationale: { es: 'Mediana conductual observada en plataformas comparables.', en: 'Observed behavioral median in comparable platforms.' },
        rangeHint: '3 – 12 días',
      };
    },
  },
  {
    key: 'churn_mora',
    domain: 'cohorts_churn',
    label: { es: 'Días de Mora / Atraso Promedio', en: 'Mean Delinquency / Payment Delay' },
    unit: 'días',
    inputType: 'number',
    min: 0,
    max: 90,
    step: 1,
    feedsModels: { es: 'Churn Predictivo (XGBoost + SHAP)', en: 'Predictive Churn (XGBoost + SHAP)' },
    crmArtifact: { es: 'Score de Fricción Financiera', en: 'Financial Friction Score' },
    tooltipWhat: {
      es: 'Días promedio de atraso en cuotas, arancel o suscripción mensual. Es uno de los mayores amplificadores de churn involuntario.',
      en: 'Average overdue payment days on tuition or subscription billing. Major driver of involuntary churn.',
    },
    tooltipWhereToGet: {
      es: 'ERP financiero / módulo de facturación y cobranza del cliente.',
      en: 'Client billing, ERP, and collections module.',
    },
    tooltipHygiene: {
      es: 'Diferenciar usuarios con financiamiento estatal/automático (mora 0) de copago directo.',
      en: 'Separate auto-pay/subsidized users from direct out-of-pocket payers.',
    },
    defaultSourceIfUnset: 'client_hard',
    readValue: (c) => c.importedModels?.churn?.mora ?? getIndustryBenchmark(c.industry).mora,
    proposeValue: (c) => {
      const b = getIndustryBenchmark(c.industry);
      return {
        value: b.mora,
        rationale: { es: 'Promedio de mora temprana para la vertical activa.', en: 'Early delinquency benchmark for the active vertical.' },
        rangeHint: '2 – 18 días',
      };
    },
  },
  {
    key: 'churn_entregasPct',
    domain: 'cohorts_churn',
    label: { es: 'Tasa de Cumplimiento / Adherencia Base', en: 'Baseline Engagement / Completion Rate' },
    unit: '%',
    inputType: 'number',
    min: 10,
    max: 100,
    step: 1,
    feedsModels: { es: 'Churn Predictivo (XGBoost + SHAP)', en: 'Predictive Churn (XGBoost + SHAP)' },
    crmArtifact: { es: 'Índice de Adherencia / Uso Efectivo', en: 'Adherence / Effective Usage Index' },
    tooltipWhat: {
      es: 'Porcentaje de actividades críticas completadas (entregas académicas, asistencia semanal o uso recurrente del servicio core).',
      en: 'Percentage of core activities completed (assignments, weekly visits, or core product usage).',
    },
    tooltipWhereToGet: {
      es: 'LMS académico, analítica de producto o registros de asistencia/consumo.',
      en: 'Academic LMS, product analytics, or attendance/usage logs.',
    },
    tooltipHygiene: {
      es: 'Caídas bajo 60% suelen anticipar deserción con 30–60 días de adelanto.',
      en: 'Drops below 60% typically predict churn 30–60 days in advance.',
    },
    defaultSourceIfUnset: 'open_source',
    readValue: (c) => c.importedModels?.churn?.entregasPct ?? getIndustryBenchmark(c.industry).entregasPct,
    proposeValue: (c) => {
      const b = getIndustryBenchmark(c.industry);
      return {
        value: b.entregasPct,
        rationale: { es: 'Adherencia media sectorial para cohorte estándar.', en: 'Sector average adherence for a standard cohort.' },
        rangeHint: '55% – 85%',
      };
    },
  },
  {
    key: 'churn_bimestre',
    domain: 'cohorts_churn',
    label: { es: 'Ventana Crítica de Riesgo (Ciclo / Bimestre)', en: 'Critical Risk Window (Cycle / Term)' },
    unit: 'ciclo',
    inputType: 'number',
    min: 1,
    max: 12,
    step: 1,
    feedsModels: { es: 'Churn Predictivo · Supervivencia h(t)', en: 'Predictive Churn · Hazard h(t)' },
    crmArtifact: { es: 'Calendario Óptimo de Intervención', en: 'Optimal Intervention Calendar' },
    tooltipWhat: {
      es: 'Período o bimestre donde se concentra el pico de hazard h(t) y se evalúa la retención ancla del proyecto (ej. B2–B6).',
      en: 'Cycle or bimester where peak hazard h(t) concentrates and anchor retention is evaluated.',
    },
    tooltipWhereToGet: {
      es: 'Curva histórica de bajas por antigüedad del cliente o hitos de renovación/PDEI.',
      en: 'Historical attrition curve by tenure or contractual renewal milestones.',
    },
    tooltipHygiene: {
      es: 'Activar intervención al menos 1 ciclo antes del pico de hazard observado.',
      en: 'Trigger interventions at least 1 cycle before the observed hazard peak.',
    },
    defaultSourceIfUnset: 'client_hard',
    readValue: (c) => c.importedModels?.churn?.bimestre ?? getIndustryBenchmark(c.industry).bimestre,
    proposeValue: (c) => {
      const b = getIndustryBenchmark(c.industry);
      return {
        value: b.bimestre,
        rationale: { es: 'Ciclo ancla recomendado para la estructura temporal de la industria.', en: 'Recommended anchor cycle for this industry time unit.' },
        rangeHint: 'Ciclo 2 – 6',
      };
    },
  },

  // ======================== 05. MARKOV & DISCRETE CHOICE ========================
  {
    key: 'markov_adoption',
    domain: 'markov_choice',
    label: { es: 'Adopción Esperada en Trayectoria Markov', en: 'Expected Adoption in Markov Trajectory' },
    unit: '%',
    inputType: 'number',
    min: 5,
    max: 95,
    step: 1,
    feedsModels: { es: 'Cadenas de Markov Absorbibles', en: 'Absorbing Markov Chains' },
    crmArtifact: { es: 'Proyección Flujos Multi-Período', en: 'Multi-Period Flow Projection' },
    tooltipWhat: {
      es: 'Proporción de la cohorte activa que adopta efectivamente el programa de beneficios y modifica su matriz de transición P.',
      en: 'Share of the active cohort that adopts the benefit program and shifts its transition matrix P.',
    },
    tooltipWhereToGet: {
      es: 'Salida del modelo de Elección Discreta (Logit) o piloto real de activación.',
      en: 'Output from Discrete Choice (Logit) or empirical pilot activation rate.',
    },
    tooltipHygiene: {
      es: 'Mantener alineada con la adopción media de Monte Carlo y Elección Discreta.',
      en: 'Keep aligned with Monte Carlo mean adoption and Discrete Choice total share.',
    },
    defaultSourceIfUnset: 'system_proposed',
    readValue: (c) => c.importedModels?.markov?.adoption_rate_pct ?? Math.round(c.monteCarlo.actMedia),
    proposeValue: (c) => ({
      value: Math.round(c.monteCarlo.actMedia),
      rationale: { es: 'Sincronizado con la media de activación configurada en el caso base.', en: 'Synchronized with base-case mean activation.' },
      rangeHint: '30% – 55%',
    }),
  },
  {
    key: 'markov_churnRed',
    domain: 'markov_choice',
    label: { es: 'Reducción Relativa de Fuga por Adopción (Markov)', en: 'Relative Churn Reduction Among Adopters (Markov)' },
    unit: '%',
    inputType: 'number',
    min: 0,
    max: 60,
    step: 1,
    feedsModels: { es: 'Cadenas de Markov Absorbibles', en: 'Absorbing Markov Chains' },
    crmArtifact: { es: 'Impacto en Absorción A1 (Deserción)', en: 'Dropout Absorption Impact (A1)' },
    tooltipWhat: {
      es: 'Reducción porcentual relativa de la probabilidad de transitar al estado absorbente A1 (Desertor/Baja) entre quienes adoptan el programa.',
      en: 'Relative percentage reduction in transition probability into absorbing state A1 (Churned) among adopters.',
    },
    tooltipWhereToGet: {
      es: 'Estudios cuasi-experimentales previos, piloto A/B o benchmark de programas de fidelización.',
      en: 'Prior quasi-experimental studies, A/B pilot, or loyalty program benchmarks.',
    },
    tooltipHygiene: {
      es: 'En etapas pre-piloto usar rango prudente [15% – 28%] para evitar sobrepromesa en absorción.',
      en: 'In pre-pilot stages use a prudent [15% – 28%] band to avoid overpromising.',
    },
    defaultSourceIfUnset: 'system_proposed',
    readValue: (c) => c.importedModels?.markov?.churn_reduction_pct ?? 22,
    proposeValue: () => ({
      value: 22,
      rationale: { es: 'Benchmark conservador de reducción de fuga en adoptantes activos.', en: 'Conservative churn-reduction benchmark for active adopters.' },
      rangeHint: '15% – 30%',
    }),
  },
  {
    key: 'markov_horizon',
    domain: 'markov_choice',
    label: { es: 'Horizonte de Simulación de Estados', en: 'State Transition Horizon' },
    unit: 'ciclos',
    inputType: 'number',
    min: 6,
    max: 36,
    step: 1,
    feedsModels: { es: 'Cadenas de Markov Absorbibles', en: 'Absorbing Markov Chains' },
    crmArtifact: { es: 'Curva de Permanencia y Egreso/LTV', en: 'Persistence & LTV Horizon' },
    tooltipWhat: {
      es: 'Número de ciclos (ej. 24 bimestres = 4 años de carrera o 24 meses de membresía) sobre los cuales se proyectan las transiciones.',
      en: 'Number of cycles (e.g., 24 bimesters = 4 years) over which state transitions are projected.',
    },
    tooltipWhereToGet: {
      es: 'Duración promedio del contrato/carrera o horizonte del plan estratégico (ej. PDEI 2027–2030).',
      en: 'Average contract/program length or strategic plan horizon.',
    },
    tooltipHygiene: {
      es: 'Alinear con el horizonte del caso financiero (Monte Carlo).',
      en: 'Align with the financial business-case horizon.',
    },
    defaultSourceIfUnset: 'client_hard',
    readValue: (c) => c.importedModels?.markov?.horizon_bimesters ?? 24,
    proposeValue: () => ({
      value: 24,
      rationale: { es: 'Horizonte estándar de 24 ciclos (4 años bimestrales o 2 años mensuales).', en: 'Standard 24-cycle strategic horizon.' },
      rangeHint: '12 – 24 ciclos',
    }),
  },
  {
    key: 'discrete_betaValue',
    domain: 'markov_choice',
    label: { es: 'Sensibilidad al Valor Percibido (βv · Logit)', en: 'Perceived Value Sensitivity (βv · Logit)' },
    unit: 'β',
    inputType: 'number',
    min: 0.3,
    max: 3.5,
    step: 0.05,
    feedsModels: { es: 'Elección Discreta (Logit Multinomial)', en: 'Discrete Choice (Multinomial Logit)' },
    crmArtifact: { es: 'Elasticidad de Preferencia por Beneficio', en: 'Benefit Preference Elasticity' },
    tooltipWhat: {
      es: 'Peso positivo del valor percibido en la utilidad Vj de cada alternativa. A mayor βv, los usuarios responden más fuerte al valor del beneficio.',
      en: 'Positive weight of perceived value in alternative utility Vj. Higher βv means stronger adoption response to benefit value.',
    },
    tooltipWhereToGet: {
      es: 'Calibración directa mediante Choice Cards (encuesta de elección discreta) o prior sectorial [1.2–1.6].',
      en: 'Direct calibration via field choice-card surveys or sector prior [1.2–1.6].',
    },
    tooltipHygiene: {
      es: 'Antes del levantamiento en campo, fijar βv entre 1.3 y 1.6 y contrastar con β de fricción.',
      en: 'Before field surveys, keep βv between 1.3 and 1.6 and balance against friction β.',
    },
    defaultSourceIfUnset: 'system_proposed',
    readValue: (c) => c.importedModels?.discrete?.beta_value ?? getIndustryBenchmark(c.industry).betaValue,
    proposeValue: (c) => {
      const b = getIndustryBenchmark(c.industry);
      return {
        value: b.betaValue,
        rationale: { es: 'Prior Logit estándar calibrado para preferencias de servicios.', en: 'Standard Logit prior calibrated for service benefits.' },
        rangeHint: '1.20 – 1.70',
      };
    },
  },
  {
    key: 'discrete_friction',
    domain: 'markov_choice',
    label: { es: 'Fricción Operativa de Activación (0–10)', en: 'Activation Friction Score (0–10)' },
    unit: '/10',
    inputType: 'number',
    min: 0,
    max: 10,
    step: 0.2,
    feedsModels: { es: 'Elección Discreta (Logit Multinomial)', en: 'Discrete Choice (Multinomial Logit)' },
    crmArtifact: { es: 'Diagnóstico UX / Trámite de Acceso', en: 'UX / Access Friction Audit' },
    tooltipWhat: {
      es: 'Nivel de esfuerzo, formularios, validaciones manuales o clics que exige activar el beneficio (0 = 1 clic SSO; 10 = trámite presencial engorroso).',
      en: 'Effort, forms, manual checks, or clicks needed to activate a benefit (0 = 1-click SSO; 10 = heavy manual paperwork).',
    },
    tooltipWhereToGet: {
      es: 'Auditoría de journey actual (mystery shopper / UX) o diseño objetivo de plataforma digital.',
      en: 'Current UX journey audit or target digital platform specification.',
    },
    tooltipHygiene: {
      es: 'Regla 46&2: fricción > 4.5 destruye más de un tercio de la adopción potencial.',
      en: '46&2 Rule: friction > 4.5 destroys over one-third of potential adoption.',
    },
    defaultSourceIfUnset: 'open_source',
    readValue: (c) =>
      c.importedModels?.discrete?.activation_friction_0_10 ?? getIndustryBenchmark(c.industry).activationFriction,
    proposeValue: (c) => {
      const b = getIndustryBenchmark(c.industry);
      return {
        value: b.activationFriction,
        rationale: { es: 'Fricción típica de portales web sin SSO optimizado.', en: 'Typical friction for web portals without streamlined SSO.' },
        rangeHint: '1.5 (SSO) – 6.0 (manual)',
      };
    },
  },

  // ======================== 06. CRITICAL PROCESSES & QUEUEING ========================
  {
    key: 'queue_lambda',
    domain: 'queueing_ops',
    label: { es: 'Tasa de Llegadas en Canal Crítico (λ)', en: 'Critical Channel Arrival Rate (λ)' },
    unit: 'casos/hr',
    inputType: 'number',
    min: 5,
    max: 5000,
    step: 5,
    feedsModels: { es: 'Teoría de Colas (M/M/c + Abandono)', en: 'Queueing Theory (M/M/c + Reneging)' },
    crmArtifact: { es: 'Perfil de Demanda Peak de Atención', en: 'Peak Service Demand Profile' },
    tooltipWhat: {
      es: 'Número promedio de tickets, solicitudes de activación o consultas que ingresan por hora en ventanas peak del canal crítico.',
      en: 'Average incoming tickets, activation requests, or inquiries per hour during peak windows.',
    },
    tooltipWhereToGet: {
      es: 'Logs de Mesa de Ayuda (Zendesk/Freshdesk/CRM), Call Center o volumen de trámites en inicio de ciclo.',
      en: 'Helpdesk logs (Zendesk/CRM), Call Center volume, or peak-cycle request records.',
    },
    tooltipHygiene: {
      es: 'Medir demanda en semanas peak (matrícula, cierre de mes o lanzamiento de beneficio), no solo promedio anual.',
      en: 'Measure peak-week demand (enrollment, billing close, launch), not just annual averages.',
    },
    defaultSourceIfUnset: 'client_hard',
    readValue: (c) => c.importedModels?.queueing?.arrival_rate_lambda_hr ?? getIndustryBenchmark(c.industry).lambdaHr,
    proposeValue: (c, draftPopulationN) => {
      const b = getIndustryBenchmark(c.industry);
      const scale = Math.max(0.5, Math.min(8, draftPopulationN / Math.max(1000, c.activeUsers)));
      const proposed = Math.round((b.lambdaHr * scale) / 5) * 5;
      return {
        value: Math.max(10, proposed),
        rationale: {
          es: `Escalado proporcionalmente a la población N=${draftPopulationN.toLocaleString()} en hora peak.`,
          en: `Scaled proportionally to population N=${draftPopulationN.toLocaleString()} at peak hour.`,
        },
        rangeHint: `${Math.max(10, Math.round(proposed * 0.7))} – ${Math.round(proposed * 1.4)} casos/hr`,
      };
    },
  },
  {
    key: 'queue_mu',
    domain: 'queueing_ops',
    label: { es: 'Tasa de Servicio por Ejecutivo / Canal (μ)', en: 'Service Rate per Agent / Server (μ)' },
    unit: 'casos/hr',
    inputType: 'number',
    min: 1,
    max: 500,
    step: 1,
    feedsModels: { es: 'Teoría de Colas (M/M/c + Abandono)', en: 'Queueing Theory (M/M/c + Reneging)' },
    crmArtifact: { es: 'Productividad Operativa de Atención', en: 'Service Productivity Benchmark' },
    tooltipWhat: {
      es: 'Cantidad de casos que un ejecutivo, validador o módulo de atención resuelve por hora (= 60 / TMO en minutos).',
      en: 'Number of requests one agent/server resolves per hour (= 60 / AHT in minutes).',
    },
    tooltipWhereToGet: {
      es: 'TMO (Tiempo Medio de Operación) reportado por el CRM/contact center del cliente.',
      en: 'AHT (Average Handle Time) reported by client CRM/contact center.',
    },
    tooltipHygiene: {
      es: 'Incluir tiempo de back-office/validación post-llamada (ACW) para no sobreestimar capacidad real.',
      en: 'Include post-call wrap-up time (ACW) so true capacity is not overstated.',
    },
    defaultSourceIfUnset: 'client_hard',
    readValue: (c) => c.importedModels?.queueing?.service_rate_mu_hr ?? getIndustryBenchmark(c.industry).muHr,
    proposeValue: (c) => {
      const b = getIndustryBenchmark(c.industry);
      return {
        value: b.muHr,
        rationale: { es: 'Equivalente a TMO estándar de la vertical incluyendo validación.', en: 'Equivalent to standard industry AHT including validation.' },
        rangeHint: `${Math.max(4, Math.round(b.muHr * 0.7))} – ${Math.round(b.muHr * 1.3)} casos/hr`,
      };
    },
  },
  {
    key: 'queue_servers',
    domain: 'queueing_ops',
    label: { es: 'Dotación Activa de Servidores / Agentes (c)', en: 'Active Staff / Server Count (c)' },
    unit: 'agentes',
    inputType: 'number',
    min: 1,
    max: 500,
    step: 1,
    feedsModels: { es: 'Teoría de Colas (M/M/c + Abandono)', en: 'Queueing Theory (M/M/c + Reneging)' },
    crmArtifact: { es: 'Capacidad Instalada & Brecha Dotación', en: 'Installed Capacity & Staffing Gap' },
    tooltipWhat: {
      es: 'Número de ejecutivos o módulos operando en paralelo. Determina la utilización ρ = λ / (c·μ); si ρ ≥ 0.85 se disparan las colas.',
      en: 'Number of parallel agents/servers. Drives utilization ρ = λ / (c·μ); above 0.85 wait times spike.',
    },
    tooltipWhereToGet: {
      es: 'Dotación asignada por turno en operación de soporte/validación del cliente.',
      en: 'Shift staffing roster in client support/validation operations.',
    },
    tooltipHygiene: {
      es: 'Guardrail 46&2: mantener ρ ≤ 78% en horario peak (c ≥ λ / (0.78·μ)).',
      en: '46&2 Guardrail: maintain ρ ≤ 78% during peak hours (c ≥ λ / (0.78·μ)).',
    },
    defaultSourceIfUnset: 'client_hard',
    readValue: (c) => c.importedModels?.queueing?.servers_c ?? getIndustryBenchmark(c.industry).serversC,
    proposeValue: (c, draftPopulationN) => {
      const b = getIndustryBenchmark(c.industry);
      const scale = Math.max(0.5, Math.min(8, draftPopulationN / Math.max(1000, c.activeUsers)));
      const estLambda = b.lambdaHr * scale;
      const optimalC = Math.max(2, Math.ceil(estLambda / (0.78 * b.muHr)));
      return {
        value: optimalC,
        rationale: {
          es: `Dotación mínima sugerida para operar bajo el guardrail ρ ≤ 78% sin saturación.`,
          en: `Minimum staffing recommended to stay below the ρ ≤ 78% guardrail.`,
        },
        rangeHint: `${Math.max(2, optimalC - 1)} – ${optimalC + 2} agentes`,
      };
    },
  },
  {
    key: 'queue_patience',
    domain: 'queueing_ops',
    label: { es: 'Umbral de Paciencia antes de Abandono', en: 'Patience Threshold Before Reneging' },
    unit: 'hrs',
    inputType: 'number',
    min: 0.2,
    max: 48,
    step: 0.2,
    feedsModels: { es: 'Teoría de Colas (M/M/c + Abandono)', en: 'Queueing Theory (M/M/c + Reneging)' },
    crmArtifact: { es: 'SLA Máximo de Respuesta', en: 'Max Response SLA' },
    tooltipWhat: {
      es: 'Tiempo máximo promedio que el usuario espera respuesta/resolución antes de abandonar la solicitud o desistir del beneficio.',
      en: 'Average maximum wait time before the user abandons the ticket or gives up on activating the benefit.',
    },
    tooltipWhereToGet: {
      es: 'Estudio de abandonos en tickets/call center o SLA comprometido por canal.',
      en: 'Helpdesk/call-center abandonment logs or committed channel SLA.',
    },
    tooltipHygiene: {
      es: 'En canales digitales síncronos la paciencia se mide en minutos/pocas horas; en tickets asincrónicos en 4–12h.',
      en: 'Synchronous channels have minutes-to-hours patience; async tickets typically tolerate 4–12h.',
    },
    defaultSourceIfUnset: 'system_proposed',
    readValue: (c) => c.importedModels?.queueing?.patience_threshold_hrs ?? getIndustryBenchmark(c.industry).patienceHrs,
    proposeValue: (c) => {
      const b = getIndustryBenchmark(c.industry);
      return {
        value: b.patienceHrs,
        rationale: { es: 'Tolerancia media sectorial antes de reneging.', en: 'Sector average tolerance before reneging.' },
        rangeHint: `${Math.max(0.5, +(b.patienceHrs * 0.6).toFixed(1))} – ${+(b.patienceHrs * 1.5).toFixed(1)} hrs`,
      };
    },
  },

  // ======================== 07. FINANCIAL, MONTE CARLO, BAYESIAN & EBITDA ========================
  {
    key: 'mc_targetRetPct',
    domain: 'financial_bayesian',
    label: { es: 'Meta Estratégica de Retención (Objetivo)', en: 'Strategic Retention Target' },
    unit: '%',
    inputType: 'number',
    min: 30,
    max: 99,
    step: 0.1,
    feedsModels: { es: 'Monte Carlo · Análisis General · Bayesiano', en: 'Monte Carlo · General Analysis · Bayesian' },
    crmArtifact: { es: 'Guardrail de Cumplimiento de Meta', en: 'Target Achievement Guardrail' },
    tooltipWhat: {
      es: 'Meta formal comprometida ante Directorio o plan estratégico (ej. PDEI 2027–2030). Monte Carlo calcula la probabilidad exacta de alcanzarla.',
      en: 'Formal retention goal committed to the Board/strategic plan. Monte Carlo computes the exact probability of hitting it.',
    },
    tooltipWhereToGet: {
      es: 'Plan Estratégico del cliente (PDEI / presupuesto anual / tesis de inversión).',
      en: 'Client Strategic Plan, annual budget, or investment thesis.',
    },
    tooltipHygiene: {
      es: 'Debe estar por sobre la retención base pero dentro de un uplift realizable (+2 a +6 pp).',
      en: 'Should sit above base retention within a realistic uplift band (+2 to +6 pp).',
    },
    defaultSourceIfUnset: 'client_hard',
    readValue: (c) => c.monteCarlo.targetRetPct,
    proposeValue: (_c, _n, draftRet) => {
      const target = +Math.min(97, draftRet + 3.5).toFixed(1);
      return {
        value: target,
        rationale: { es: 'Meta ambiciosa pero realista (+3.5 pp sobre retención base).', en: 'Ambitious yet achievable target (+3.5 pp over base retention).' },
        rangeHint: `+2.0 a +5.0 pp sobre base`,
      };
    },
  },
  {
    key: 'mc_actMedia',
    domain: 'financial_bayesian',
    label: { es: 'Adopción Media Esperada (Monte Carlo)', en: 'Expected Mean Adoption (Monte Carlo)' },
    unit: '%',
    inputType: 'number',
    min: 5,
    max: 95,
    step: 1,
    feedsModels: { es: 'Monte Carlo (10,000 iter.)', en: 'Monte Carlo (10,000 trials)' },
    crmArtifact: { es: 'Distribución Estocástica de Adopción', en: 'Stochastic Adoption Distribution' },
    tooltipWhat: {
      es: 'Media de activación del programa en las simulaciones estocásticas. Si cambia aquí, también sirve de ancla para el caso de negocio.',
      en: 'Mean program activation across stochastic simulations. Anchors the probabilistic business case.',
    },
    tooltipWhereToGet: {
      es: 'Modelo de Elección Discreta o benchmark de adopción de programas digitales.',
      en: 'Discrete Choice output or digital benefit program adoption benchmarks.',
    },
    tooltipHygiene: {
      es: 'Combinar siempre con volatilidad de adopción (actVol) para capturar riesgo de baja penetración.',
      en: 'Always pair with adoption volatility (actVol) to capture under-adoption risk.',
    },
    defaultSourceIfUnset: 'system_proposed',
    readValue: (c) => c.monteCarlo.actMedia,
    proposeValue: (c) => ({
      value: getIndustryBenchmark(c.industry).actMedia,
      rationale: { es: 'Tasa media de adopción en programas con onboarding digital.', en: 'Average adoption rate for digital-onboarding programs.' },
      rangeHint: '35% – 55%',
    }),
  },
  {
    key: 'mc_liftMedia',
    domain: 'financial_bayesian',
    label: { es: 'Uplift Medio en Retención (Monte Carlo)', en: 'Expected Retention Uplift (Monte Carlo)' },
    unit: 'pp',
    inputType: 'number',
    min: 0.2,
    max: 18,
    step: 0.1,
    feedsModels: { es: 'Monte Carlo · Caso de Negocio', en: 'Monte Carlo · Business Case' },
    crmArtifact: { es: 'Impacto Incremental en Permanencia', en: 'Incremental Retention Impact' },
    tooltipWhat: {
      es: 'Puntos porcentuales de mejora esperada en retención entre los usuarios que adoptan activamente el programa.',
      en: 'Expected percentage-point retention lift among active adopters.',
    },
    tooltipWhereToGet: {
      es: 'Piloto empírico, Bayesiano posterior o salida del Optimizador de Beneficios.',
      en: 'Empirical pilot, Bayesian posterior, or Benefit Optimizer output.',
    },
    tooltipHygiene: {
      es: 'Actualizar en cuanto lleguen los primeros datos de campo mediante el modelo Bayesiano.',
      en: 'Update as soon as first field pilot data arrive via the Bayesian model.',
    },
    defaultSourceIfUnset: 'system_proposed',
    readValue: (c) => c.monteCarlo.liftMedia,
    proposeValue: (c) => ({
      value: getIndustryBenchmark(c.industry).liftMedia,
      rationale: { es: 'Uplift medio conservador respaldado por casos comparables.', en: 'Conservative mean uplift supported by comparable cases.' },
      rangeHint: '2.5 – 5.5 pp',
    }),
  },
  {
    key: 'mc_capexM',
    domain: 'financial_bayesian',
    label: { es: 'CapEx Inicial de Implementación', en: 'Initial Implementation CapEx' },
    unit: 'MM',
    inputType: 'number',
    min: 0,
    max: 50000,
    step: 5,
    feedsModels: { es: 'Monte Carlo (VAN & Payback)', en: 'Monte Carlo (NPV & Payback)' },
    crmArtifact: { es: 'Presupuesto de Inversión (CapEx)', en: 'Capital Budget (CapEx)' },
    tooltipWhat: {
      es: 'Inversión inicial única (plataforma digital, integraciones SSO/CRM, diseño y lanzamiento) expresada en la unidad monetaria del modelo.',
      en: 'One-time upfront investment (digital platform, SSO/CRM integrations, launch) in the model currency unit.',
    },
    tooltipWhereToGet: {
      es: 'Cotizaciones TI / proveedores + estimación interna de puesta en marcha.',
      en: 'IT/vendor quotes plus internal launch cost estimates.',
    },
    tooltipHygiene: {
      es: 'Separar claramente CapEx año 0 de OpEx recurrente anual para cálculo riguroso de VAN y payback.',
      en: 'Clearly separate Year-0 CapEx from recurring annual OpEx for accurate NPV and payback.',
    },
    defaultSourceIfUnset: 'client_hard',
    readValue: (c) => c.monteCarlo.capexM,
    proposeValue: (c) => ({
      value: c.monteCarlo.capexM,
      rationale: { es: 'CapEx base calibrado en la unidad monetaria del cliente.', en: 'Baseline CapEx calibrated in client currency units.' },
      rangeHint: `${Math.round(c.monteCarlo.capexM * 0.7)} – ${Math.round(c.monteCarlo.capexM * 1.3)}`,
    }),
  },
  {
    key: 'mc_opexM',
    domain: 'financial_bayesian',
    label: { es: 'OpEx Anual Recurrente del Programa', en: 'Recurring Annual Program OpEx' },
    unit: 'MM/año',
    inputType: 'number',
    min: 0,
    max: 50000,
    step: 5,
    feedsModels: { es: 'Monte Carlo (VAN & Margen Neto)', en: 'Monte Carlo (NPV & Net Margin)' },
    crmArtifact: { es: 'Presupuesto Operacional (OpEx)', en: 'Operating Budget (OpEx)' },
    tooltipWhat: {
      es: 'Costo operacional fijo y variable recurrente por año (operación, soporte, licencias y gestión del programa).',
      en: 'Recurring annual operating cost (operations, support, licenses, and program management).',
    },
    tooltipWhereToGet: {
      es: 'Presupuesto operativo del área dueña del proyecto y costos de dotación (Colas).',
      en: 'Project owner operating budget and staffing costs from Queueing.',
    },
    tooltipHygiene: {
      es: 'Verificar que el OpEx incluya los ejecutivos adicionales necesarios para mantener ρ ≤ 78%.',
      en: 'Ensure OpEx covers any extra agents required to maintain ρ ≤ 78%.',
    },
    defaultSourceIfUnset: 'client_hard',
    readValue: (c) => c.monteCarlo.opexM,
    proposeValue: (c) => ({
      value: c.monteCarlo.opexM,
      rationale: { es: 'OpEx anual de referencia en la escala del cliente.', en: 'Reference annual OpEx at the client scale.' },
      rangeHint: `${Math.round(c.monteCarlo.opexM * 0.75)} – ${Math.round(c.monteCarlo.opexM * 1.25)}`,
    }),
  },
  {
    key: 'mc_wacc',
    domain: 'financial_bayesian',
    label: { es: 'Tasa de Descuento (WACC)', en: 'Discount Rate (WACC)' },
    unit: '%',
    inputType: 'number',
    min: 3,
    max: 25,
    step: 0.5,
    feedsModels: { es: 'Monte Carlo (VAN P10/P50/P90)', en: 'Monte Carlo (NPV P10/P50/P90)' },
    crmArtifact: { es: 'Tasa Hurdle de Evaluación Financiera', en: 'Financial Evaluation Hurdle Rate' },
    tooltipWhat: {
      es: 'Costo promedio ponderado de capital usado para descontar flujos futuros al Valor Actual Neto (VAN).',
      en: 'Weighted Average Cost of Capital used to discount future cash flows to Net Present Value (NPV).',
    },
    tooltipWhereToGet: {
      es: 'Gerencia de Finanzas / CFO del cliente o tasa hurdle estándar del directorio.',
      en: 'Client CFO/Finance team or board standard hurdle rate.',
    },
    tooltipHygiene: {
      es: 'Usar WACC real si los flujos no incluyen inflación, o nominal si proyectan reajuste IPC.',
      en: 'Use real WACC for constant-currency cash flows or nominal WACC if inflation is projected.',
    },
    defaultSourceIfUnset: 'open_source',
    readValue: (c) => c.monteCarlo.wacc,
    proposeValue: (c) => ({
      value: getIndustryBenchmark(c.industry).wacc,
      rationale: { es: 'WACC sectorial estándar para proyectos de retención.', en: 'Standard sector WACC for retention investments.' },
      rangeHint: '8.0% – 12.0%',
    }),
  },
  {
    key: 'bayes_fieldN',
    domain: 'financial_bayesian',
    label: { es: 'Tamaño Muestra Evidencia de Campo (Bayesiano)', en: 'Field Evidence Sample Size (Bayesian)' },
    unit: 'casos',
    inputType: 'number',
    min: 0,
    max: 5000,
    step: 10,
    feedsModels: { es: 'Modelos Bayesianos Jerárquicos', en: 'Hierarchical Bayesian Models' },
    crmArtifact: { es: 'Peso Evidencia vs. Prior (IC 95%)', en: 'Evidence vs. Prior Weight (95% CrI)' },
    tooltipWhat: {
      es: 'Número real de encuestas, participantes de focus groups o casos de piloto ya recogidos en campo (0 si aún estás en etapa pre-campo).',
      en: 'Actual count of completed surveys, focus-group participants, or pilot observations collected so far (0 if pre-field).',
    },
    tooltipWhereToGet: {
      es: 'Levantamiento cuantitativo/cualitativo de campo o datos del piloto Ola 1.',
      en: 'Quantitative/qualitative field survey tracker or Wave-1 pilot results.',
    },
    tooltipHygiene: {
      es: 'Con n_campo = 0 el modelo opera 100% sobre el prior; al cargar evidencia actualiza el posterior sin sobre-reaccionar.',
      en: 'At field_n = 0 the model runs 100% on priors; adding field data smoothly shrinks uncertainty.',
    },
    defaultSourceIfUnset: 'system_proposed',
    readValue: (c) => c.importedModels?.bayesian?.field_sample_n ?? 240,
    proposeValue: () => ({
      value: 240,
      rationale: { es: 'Tamaño típico de encuesta piloto cuantitativa inicial.', en: 'Typical initial quantitative pilot survey size.' },
      rangeHint: '0 (pre-campo) – 600 (encuesta plena)',
    }),
  },
  {
    key: 'ebitda_pricing',
    domain: 'financial_bayesian',
    label: { es: 'Palanca EBITDA: Mix / Pricing Neto', en: 'EBITDA Lever: Net Pricing / Mix' },
    unit: '%',
    inputType: 'number',
    min: -5,
    max: 15,
    step: 0.1,
    feedsModels: { es: 'Bridge de EBITDA & EV', en: 'EBITDA Bridge & EV' },
    crmArtifact: { es: 'Cascada de Expansión de Margen', en: 'Margin Expansion Waterfall' },
    tooltipWhat: {
      es: 'Mejora porcentual esperada en precio neto o mix de planes/programas de mayor contribución.',
      en: 'Expected percentage improvement in net pricing or higher-margin plan/program mix.',
    },
    tooltipWhereToGet: {
      es: 'Comité comercial/pricing o elasticidad de precio por segmento.',
      en: 'Commercial/pricing committee or segment price elasticity.',
    },
    tooltipHygiene: {
      es: 'Validar que no supere la elasticidad de los segmentos más sensibles a precio.',
      en: 'Ensure increases stay below the elasticity threshold of price-sensitive segments.',
    },
    defaultSourceIfUnset: 'system_proposed',
    readValue: (c) => c.importedModels?.ebitda?.pricingVal ?? getIndustryBenchmark(c.industry).pricingVal,
    proposeValue: (c) => ({
      value: getIndustryBenchmark(c.industry).pricingVal,
      rationale: { es: 'Mejora prudente de mix/pricing sin erosión de volumen.', en: 'Prudent mix/pricing optimization without volume erosion.' },
      rangeHint: '1.5% – 4.5%',
    }),
  },
  {
    key: 'ebitda_opex',
    domain: 'financial_bayesian',
    label: { es: 'Palanca EBITDA: Eficiencia / Automatización OpEx', en: 'EBITDA Lever: OpEx Efficiency / Automation' },
    unit: '%',
    inputType: 'number',
    min: -5,
    max: 20,
    step: 0.1,
    feedsModels: { es: 'Bridge de EBITDA & EV', en: 'EBITDA Bridge & EV' },
    crmArtifact: { es: 'Plan de Eficiencia Operacional', en: 'Operational Efficiency Plan' },
    tooltipWhat: {
      es: 'Reducción porcentual de costos operacionales mediante autoservicio digital, automatización de validaciones y foco en segmentos rentables.',
      en: 'Percentage operating cost reduction via digital self-service, automated validation, and targeted spend.',
    },
    tooltipWhereToGet: {
      es: 'Diagnóstico de procesos críticos (Colas) y ahorro por focalización de beneficios.',
      en: 'Critical process audit (Queueing) and targeted-benefit cost savings.',
    },
    tooltipHygiene: {
      es: 'Considerar ahorros netos después de licencias tecnológicas y soporte.',
      en: 'Account for net savings after software licenses and support overhead.',
    },
    defaultSourceIfUnset: 'system_proposed',
    readValue: (c) => c.importedModels?.ebitda?.opexVal ?? getIndustryBenchmark(c.industry).opexVal,
    proposeValue: (c) => ({
      value: getIndustryBenchmark(c.industry).opexVal,
      rationale: { es: 'Eficiencia estándar capturable mediante autoservicio y focalización.', en: 'Standard efficiency capturable via self-service and targeting.' },
      rangeHint: '2.0% – 6.0%',
    }),
  },
];

export interface ParameterChecklistSummary {
  totalCount: number;
  verifiedCount: number;
  clientHardCount: number;
  openSourceCount: number;
  proposedCount: number;
  pendingCount: number;
  readinessPct: number;
}

export function buildInitialChecklistState(
  client: ClientDatasetProfile,
  sampleN: number
): {
  values: Record<string, number | string>;
  meta: Record<string, ParameterChecklistEntry>;
} {
  const saved = client.parameterChecklist || {};
  const values: Record<string, number | string> = {};
  const meta: Record<string, ParameterChecklistEntry> = {};

  PARAMETER_FIELDS.forEach((field) => {
    const val = field.readValue(client, sampleN);
    values[field.key] = val;
    const existing = saved[field.key];
    if (existing) {
      meta[field.key] = existing;
    } else {
      const source = field.defaultSourceIfUnset;
      meta[field.key] = {
        verified: source === 'client_hard' || source === 'open_source',
        source,
      };
    }
  });

  // Also track block-level verification for segments & benefits
  meta['__segments__'] = saved['__segments__'] ?? {
    verified: client.segments.length > 0,
    source: 'client_hard',
  };
  meta['__benefits__'] = saved['__benefits__'] ?? {
    verified: client.benefits.length > 0,
    source: 'system_proposed',
  };

  return { values, meta };
}

export function summarizeParameterChecklist(
  meta: Record<string, ParameterChecklistEntry>
): ParameterChecklistSummary {
  const keys = [...PARAMETER_FIELDS.map((f) => f.key), '__segments__', '__benefits__'];
  let verifiedCount = 0;
  let clientHardCount = 0;
  let openSourceCount = 0;
  let proposedCount = 0;
  let pendingCount = 0;

  keys.forEach((k) => {
    const entry = meta[k];
    if (!entry) {
      pendingCount += 1;
      return;
    }
    if (entry.verified) verifiedCount += 1;
    if (entry.source === 'client_hard') clientHardCount += 1;
    else if (entry.source === 'open_source') openSourceCount += 1;
    else if (entry.source === 'system_proposed') proposedCount += 1;
    else pendingCount += 1;
  });

  const totalCount = keys.length;
  const readinessPct = totalCount > 0 ? Math.round((verifiedCount / totalCount) * 100) : 0;

  return {
    totalCount,
    verifiedCount,
    clientHardCount,
    openSourceCount,
    proposedCount,
    pendingCount,
    readinessPct,
  };
}

export function buildFoundationPackageFromChecklist(params: {
  client: ClientDatasetProfile;
  values: Record<string, number | string>;
  meta: Record<string, ParameterChecklistEntry>;
  segments: ClientDatasetProfile['segments'];
  benefits: ClientDatasetProfile['benefits'];
  benefitAdoptionRate: number;
  records: SyntheticRecord[];
  lang: Language;
  packageLabel?: string;
}) {
  const { client, values, meta, segments, benefits, benefitAdoptionRate, records, lang, packageLabel } =
    params;

  const num = (key: string, fallback: number) => {
    const v = Number(values[key]);
    return Number.isFinite(v) ? v : fallback;
  };

  const activeUsers = Math.max(100, Math.round(num('activeUsers', client.activeUsers)));
  const annualArpuUsd = Math.max(10, Math.round(num('annualArpuUsd', client.annualArpuUsd)));
  const baseRetentionPct = +Math.min(99, Math.max(20, num('baseRetentionPct', client.baseRetentionPct))).toFixed(1);
  const baseMarginPct = +Math.min(85, Math.max(1, num('baseMarginPct', client.baseMarginPct))).toFixed(1);
  const exitMultiple = +Math.min(30, Math.max(2, num('exitMultiple', client.exitMultiple))).toFixed(1);
  const volatilityPct = +Math.min(35, Math.max(4, num('volatilityPct', client.volatilityPct))).toFixed(1);

  const bench = getIndustryBenchmark(client.industry);
  const ov = client.importedModels || {};
  const summary = summarizeParameterChecklist(meta);

  const arancelM = computeArancelFromAnnualArpu(
    annualArpuUsd,
    client.currency,
    client.monteCarlo.currencyUnit
  );

  const markovAdoption = num('markov_adoption', num('mc_actMedia', client.monteCarlo.actMedia));
  const markovChurnRed = num('markov_churnRed', ov.markov?.churn_reduction_pct ?? 22);
  const markovHorizon = Math.round(num('markov_horizon', ov.markov?.horizon_bimesters ?? 24));
  const betaValue = num('discrete_betaValue', ov.discrete?.beta_value ?? bench.betaValue);
  const actFriction = num('discrete_friction', ov.discrete?.activation_friction_0_10 ?? bench.activationFriction);

  const lambdaHr = num('queue_lambda', ov.queueing?.arrival_rate_lambda_hr ?? bench.lambdaHr);
  const muHr = num('queue_mu', ov.queueing?.service_rate_mu_hr ?? bench.muHr);
  const serversC = Math.max(1, Math.round(num('queue_servers', ov.queueing?.servers_c ?? bench.serversC)));
  const patienceHrs = num('queue_patience', ov.queueing?.patience_threshold_hrs ?? bench.patienceHrs);

  const targetRetPct = +num('mc_targetRetPct', client.monteCarlo.targetRetPct).toFixed(1);
  const actMedia = num('mc_actMedia', client.monteCarlo.actMedia);
  const liftMedia = num('mc_liftMedia', client.monteCarlo.liftMedia);
  const capexM = num('mc_capexM', client.monteCarlo.capexM);
  const opexM = num('mc_opexM', client.monteCarlo.opexM);
  const wacc = num('mc_wacc', client.monteCarlo.wacc);
  const fieldSampleN = Math.max(0, Math.round(num('bayes_fieldN', ov.bayesian?.field_sample_n ?? 240)));

  const pricingVal = num('ebitda_pricing', ov.ebitda?.pricingVal ?? bench.pricingVal);
  const opexVal = num('ebitda_opex', ov.ebitda?.opexVal ?? bench.opexVal);
  const retentionVal = +(ov.ebitda?.retentionVal ?? Math.max(1.5, +(targetRetPct - baseRetentionPct).toFixed(1)));

  const shortClient = client.clientName.split('·')[0].split('—')[0].trim();

  return {
    package_meta: {
      name: packageLabel?.trim() || `${shortClient} · Fundamentos Calibrados`,
      version: `v${new Date().toISOString().slice(0, 10)}`,
      sourceType: 'json_package',
      exportedAt: new Date().toISOString(),
      populationN: activeUsers,
      recordCount: records.length,
      checklistReadinessPct: summary.readinessPct,
    },
    ai_review_brief: {
      purpose:
        lang === 'es'
          ? 'Paquete estructurado de fundamentos y supuestos del modelo 46&2 listo para auditoría con modelos de IA externos (Gemini, Claude, GPT) o integración CRM.'
          : 'Structured 46&2 model foundation & assumption package ready for external AI review or CRM sync.',
      client: client.clientName,
      industry: client.industry,
      provenance_summary: {
        verified_blocks: `${summary.verifiedCount}/${summary.totalCount} (${summary.readinessPct}%)`,
        client_hard_data: summary.clientHardCount,
        open_source_benchmarks: summary.openSourceCount,
        system_proposed: summary.proposedCount,
        pending_confirmation: summary.pendingCount,
      },
      review_instructions_for_ai:
        lang === 'es'
          ? 'Revisa consistencia interna entre activeUsers, segments (pesos deben sumar 100%), benefits (costo vs lift), queueing (utilización rho = lambda/(c*mu) <= 0.85) y montecarlo_params. Propón ajustes en las variables marcadas como system_proposed o pending y devuelve el JSON con la misma estructura para re-cargar en la app.'
          : 'Audit internal consistency across activeUsers, segments (weights sum to 100%), benefits (cost vs lift), queueing (rho = lambda/(c*mu) <= 0.85), and montecarlo_params. Suggest refinements on system_proposed or pending variables and return the updated JSON in the same schema.',
    },
    parameter_checklist_status: Object.fromEntries(
      PARAMETER_FIELDS.map((f) => [
        f.key,
        {
          label: f.label[lang],
          value: values[f.key],
          unit: f.unit,
          verified: meta[f.key]?.verified ?? false,
          source: meta[f.key]?.source ?? f.defaultSourceIfUnset,
          feedsModels: f.feedsModels[lang],
        },
      ])
    ),
    parameter_checklist_meta: meta,
    client_profile: {
      id: client.id,
      clientName: client.clientName,
      industry: client.industry,
      currency: client.currency,
      activeUsers,
      annualArpuUsd,
      baseRetentionPct,
      baseMarginPct,
      exitMultiple,
      volatilityPct,
      criticalWindowLabel: client.criticalWindowLabel,
      hazardPeaks: client.hazardPeaks,
    },
    segments,
    benefits,
    benefitAdoptionRate,
    dataset_registros: records,
    montecarlo_params: {
      ...client.monteCarlo,
      matricula: activeUsers,
      retBase: baseRetentionPct,
      arancelM,
      actMedia,
      liftMedia,
      capexM,
      opexM,
      wacc,
      targetRetPct,
    },
    churn_params: {
      sinLogin: num('churn_sinLogin', ov.churn?.sinLogin ?? bench.sinLogin),
      loginsSem: ov.churn?.loginsSem ?? bench.loginsSem,
      entregasPct: num('churn_entregasPct', ov.churn?.entregasPct ?? bench.entregasPct),
      mora: num('churn_mora', ov.churn?.mora ?? bench.mora),
      notas: ov.churn?.notas ?? bench.notas,
      cargaLaboral: ov.churn?.cargaLaboral ?? bench.cargaLaboral,
      financiamiento: ov.churn?.financiamiento ?? 'Todos',
      bimestre: Math.round(num('churn_bimestre', ov.churn?.bimestre ?? bench.bimestre)),
    },
    cohorts_params: {
      params: {
        becas: num('cohorts_becas', ov.cohorts?.params?.becas ?? bench.becas),
        tutoria: num('cohorts_tutoria', ov.cohorts?.params?.tutoria ?? bench.tutoria),
        morosidad: num('cohorts_morosidad', ov.cohorts?.params?.morosidad ?? bench.morosidad),
        flexibilidad: num('cohorts_flexibilidad', ov.cohorts?.params?.flexibilidad ?? bench.flexibilidad),
      },
      cohort_profiles: ov.cohorts?.cohort_profiles ?? [],
    },
    markov_inputs: {
      inputs: {
        cohort_size: Math.min(activeUsers, Math.max(1000, Math.round(activeUsers * 0.2))),
        adoption_rate_pct: markovAdoption,
        churn_reduction_pct: markovChurnRed,
        graduation_boost_pct: ov.markov?.graduation_boost_pct ?? 14,
        horizon_bimesters: markovHorizon,
      },
      transition_matrix: ov.markov?.transition_matrix,
    },
    discrete_choice_inputs: {
      inputs: {
        target_population: Math.min(activeUsers, Math.max(1000, Math.round(activeUsers * 0.25))),
        beta_friction: ov.discrete?.beta_friction ?? bench.betaFriction,
        beta_value: betaValue,
        activation_friction_0_10: actFriction,
        logit_scale: ov.discrete?.logit_scale ?? bench.logitScale,
      },
      alternatives: ov.discrete?.alternatives ?? [],
    },
    queueing_inputs: {
      inputs: {
        arrival_rate_lambda_hr: lambdaHr,
        service_rate_mu_hr: muHr,
        servers_c: serversC,
        patience_threshold_hrs: patienceHrs,
      },
      unit_costs: {
        abandonCost: ov.queueing?.abandonCost ?? bench.abandonCost,
        serverCostMonthly: ov.queueing?.serverCostMonthly ?? bench.serverCostMonthly,
      },
    },
    bayesian_inputs: {
      inputs: {
        metric: ov.bayesian?.metric ?? 'ret_b6',
        prior_mean_pct: ov.bayesian?.prior_mean_pct ?? baseRetentionPct,
        prior_strength_kappa0: ov.bayesian?.prior_strength_kappa0 ?? bench.kappa0,
        between_segment_tau_pp: ov.bayesian?.between_segment_tau_pp ?? bench.tauPp,
        field_observed_mean_pct: ov.bayesian?.field_observed_mean_pct ?? +(baseRetentionPct + liftMedia * 0.6).toFixed(1),
        field_sample_n: fieldSampleN,
      },
    },
    ebitda_inputs: {
      pricingVal,
      retentionVal,
      opexVal,
      exitMultiple,
    },
  };
}
