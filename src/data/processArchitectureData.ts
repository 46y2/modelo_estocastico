import type { ClientDatasetProfile, IndustryKey, Language, LocalizedText } from './advisoryData';

export type ModelRouteRef =
  | 'cohorts'
  | 'churn'
  | 'markov'
  | 'discrete'
  | 'queueing'
  | 'montecarlo'
  | 'bayesian'
  | 'benefits'
  | 'segmentation'
  | 'ebitda';

export interface ProcessPipelineStep {
  stepNum: number;
  orderLabel: LocalizedText;
  phaseTitle: LocalizedText;
  stepName: LocalizedText;
  models: { label: LocalizedText; route: ModelRouteRef }[];
  whatWeDo: LocalizedText;
  whatWeGet: LocalizedText;
  hygieneRule: LocalizedText;
  enablesDecision: LocalizedText;
  requiredInputs: LocalizedText[];
}

export interface IndustryDataRequirementItem {
  id: string;
  category: 'hard_data' | 'behavioral_proxy' | 'field_assumption';
  categoryLabel: LocalizedText;
  fieldName: LocalizedText;
  sourceSystem: LocalizedText;
  feedsModels: LocalizedText;
  assumptionFallback: LocalizedText;
}

export interface IndustryIntakeSpec {
  industry: IndustryKey;
  title: LocalizedText;
  timeUnit: LocalizedText;
  criticalMetrics: LocalizedText;
  sampleCsvHeader: string;
  sampleCsvRows: string[];
  requirements: IndustryDataRequirementItem[];
}

export interface ReportSectionTemplate {
  num: string;
  title: LocalizedText;
  purpose: LocalizedText;
  bullets: LocalizedText[];
}

export const pipelineSteps: ProcessPipelineStep[] = [
  {
    stepNum: 1,
    orderLabel: { es: 'PASO 1 · ORDEN 1.º', en: 'STEP 1 · ORDER 1ST' },
    phaseTitle: {
      es: 'Diagnóstico Base y Segmentación',
      en: 'Baseline Diagnostics & Segmentation',
    },
    stepName: {
      es: 'Línea Base y Estructura de Cohortes',
      en: 'Baseline & Cohort Structure',
    },
    models: [
      { label: { es: 'Análisis de Cohortes', en: 'Cohort Analysis' }, route: 'cohorts' },
      { label: { es: 'Churn Predictivo', en: 'Predictive Churn' }, route: 'churn' },
      { label: { es: 'Segmentación', en: 'Segmentation' }, route: 'segmentation' },
    ],
    whatWeDo: {
      es: 'Se define la unidad de tiempo (bimestre, mes, trimestre o ciclo), se agrupan los usuarios por cohorte de entrada y se construye la segmentación operativa inicial combinando variables estructurales con proxies conductuales de uso, pago o fricción.',
      en: 'Defines the time unit (bimester, month, quarter, or cycle), groups users by entry cohort, and builds initial operational segmentation combining structural attributes with behavioral usage, payment, and friction proxies.',
    },
    whatWeGet: {
      es: 'Tasas base de permanencia/retención, churn histórico o calibrado y ranking de segmentos según propensión al abandono.',
      en: 'Baseline retention rates, historical or calibrated churn, and segment ranking by attrition propensity.',
    },
    hygieneRule: {
      es: 'Regla de higiene: separar explícitamente parámetros respaldados por datos duros de supuestos [mínimo, moda, máximo] en etapas pre-encuesta.',
      en: 'Hygiene rule: explicitly separate hard-data parameters from [min, mode, max] pre-survey assumptions.',
    },
    enablesDecision: {
      es: 'Línea base de retención/abandono, definición de segmentos accionables y mapa de riesgo inicial.',
      en: 'Retention/attrition baseline, actionable segment definitions, and initial risk map.',
    },
    requiredInputs: [
      {
        es: 'Histórico de cohortes de entrada y bajas por ciclo',
        en: 'Historical entry cohorts and attrition logs by cycle',
      },
      {
        es: 'Variables de segmentación (jornada, edad, nivel de gasto, plan/carrera)',
        en: 'Segmentation variables (tenure, age, spend tier, plan/program)',
      },
      {
        es: 'Proxies conductuales (logins, asistencia, atraso en cuotas, reclamos)',
        en: 'Behavioral proxies (logins, attendance, billing delinquency, tickets)',
      },
    ],
  },
  {
    stepNum: 2,
    orderLabel: { es: 'PASO 2 · ORDEN 2.º', en: 'STEP 2 · ORDER 2ND' },
    phaseTitle: {
      es: 'Curvas de Riesgo y Timing',
      en: 'Hazard Curves & Intervention Timing',
    },
    stepName: {
      es: 'Timing de Quiebre y Ventanas de Intervención',
      en: 'Drop-Off Timing & Intervention Windows',
    },
    models: [
      {
        label: { es: 'Supervivencia S(t) / h(t) (en Churn)', en: 'Survival S(t) / h(t) (in Churn)' },
        route: 'churn',
      },
    ],
    whatWeDo: {
      es: 'Se modela el tiempo hasta el evento de salida/abandono mediante funciones de supervivencia S(t) y tasas de riesgo h(t), evaluando covariables y hazard ratios (HR) según el momento de activación.',
      en: 'Models time-to-churn via survival functions S(t) and hazard rates h(t), evaluating covariates and hazard ratios (HR) across activation timing.',
    },
    whatWeGet: {
      es: 'Identificación de los períodos críticos donde se acelera el riesgo, tiempo medio restringido de permanencia (RMST) y ventana óptima para intervenir antes del quiebre.',
      en: 'Identification of critical acceleration windows, Restricted Mean Survival Time (RMST), and optimal pre-drop-off intervention timing.',
    },
    hygieneRule: {
      es: 'Calibrar ventanas críticas según ciclos reales del cliente (ej. Bimestres 2–4 en educación o días 15–45 en membresías).',
      en: 'Calibrate critical windows to real client cycles (e.g., Terms 2–4 in higher ed or Days 15–45 in memberships).',
    },
    enablesDecision: {
      es: 'Definición de cuándo intervenir (timing) para maximizar retención antes de la fuga irreversible.',
      en: 'Defines when to intervene (timing) to maximize retention before irreversible churn.',
    },
    requiredInputs: [
      {
        es: 'Fecha de alta/matrícula y fecha exacta o período de baja/censura',
        en: 'Enrollment/signup date and exact churn or censoring timestamp',
      },
      {
        es: 'Covariables de riesgo temprano (días sin uso, mora temprana, notas/asistencia)',
        en: 'Early risk covariates (days inactive, early delinquency, engagement)',
      },
    ],
  },
  {
    stepNum: 3,
    orderLabel: { es: 'PASO 3 · ORDEN 2.º', en: 'STEP 3 · ORDER 2ND' },
    phaseTitle: {
      es: 'Dinámica de Estados y Absorción',
      en: 'State Dynamics & Absorption',
    },
    stepName: {
      es: 'Dinámica de Estados y Absorción (Markov)',
      en: 'State Transitions & Absorbing Markov Chains',
    },
    models: [
      {
        label: { es: 'Cadenas de Markov Absorbibles', en: 'Absorbing Markov Chains' },
        route: 'markov',
      },
    ],
    whatWeDo: {
      es: 'Se formalizan los estados transitorios (Activo al día, En riesgo, Congelado/Moroso) y estados absorbentes (Baja/Desertor, Egresado/Renovado), construyendo la matriz de transición P (bloques Q y R).',
      en: 'Formalizes transient states (Active, At-Risk, Frozen/Delinquent) and absorbing states (Churned, Graduated/Renewed), building transition matrix P (Q and R blocks).',
    },
    whatWeGet: {
      es: 'Matriz fundamental N = (I − Q)⁻¹ (períodos esperados en cada estado transitorio) y probabilidades de absorción B = NR comparando escenario base vs. intervención.',
      en: 'Fundamental matrix N = (I − Q)⁻¹ (expected periods in each transient state) and absorption probabilities B = NR comparing baseline vs. intervention.',
    },
    hygieneRule: {
      es: 'Toda fila de transición debe sumar exactamente 100%; aislar mejoras de transición hacia recuperación vs. freno de fuga.',
      en: 'Every transition row must sum to 100%; separate recovery transitions from direct churn prevention.',
    },
    enablesDecision: {
      es: 'Cómo cambian los flujos entre estados intermedios y destinos finales (LTV y tasa de éxito terminal).',
      en: 'Quantifies how interventions reshape multi-period flows and terminal destination shares.',
    },
    requiredInputs: [
      {
        es: 'Estados mensuales/bimestrales por ID de usuario entre t y t+1',
        en: 'Period-to-period user state snapshots (t to t+1)',
      },
      {
        es: 'Definición de estados absorbentes terminales del cliente',
        en: 'Client-specific absorbing terminal state definitions',
      },
    ],
  },
  {
    stepNum: 4,
    orderLabel: { es: 'PASO 4 · ORDEN 3.º', en: 'STEP 4 · ORDER 3RD' },
    phaseTitle: {
      es: 'Diseño de Oferta y Viabilidad Operativa',
      en: 'Offer Design & Operational Viability',
    },
    stepName: {
      es: 'Adopción, Preferencia y Capacidad sin Colas',
      en: 'Adoption Choice & Queueing Capacity Check',
    },
    models: [
      { label: { es: 'Elección Discreta (Logit)', en: 'Discrete Choice (Logit)' }, route: 'discrete' },
      { label: { es: 'Teoría de Colas (M/M/c)', en: 'Queueing Theory (M/M/c)' }, route: 'queueing' },
      { label: { es: 'Optimizador de Beneficios', en: 'Benefit Optimizer' }, route: 'benefits' },
    ],
    whatWeDo: {
      es: 'Con Elección Discreta se estima cómo eligen los usuarios cada alternativa de beneficio frente al status quo; con Teoría de Colas se verifica que los canales de atención/validación absorban la demanda sin saturarse (ρ).',
      en: 'Discrete Choice estimates benefit option selection vs. status quo under friction; Queueing Theory verifies service/validation channels absorb demand without saturating (ρ).',
    },
    whatWeGet: {
      es: 'Cuota estimada de adopción por alternativa, excedente del consumidor, costo operativo y diagnóstico de espera Wq o abandono por fila.',
      en: 'Estimated choice shares per alternative, consumer surplus, activation cost, and wait-time Wq / reneging diagnostics.',
    },
    hygieneRule: {
      es: 'Mantener saturación operativa ρ < 0.85 en ventanas peak; penalizar fricción de trámite en tarjetas de elección.',
      en: 'Maintain operational utilization ρ < 0.85 during peak windows; penalize administrative friction in choice cards.',
    },
    enablesDecision: {
      es: 'Selección de alternativas con mayor adopción neta y validación de capacidad operativa sin cuellos de botella.',
      en: 'Selects benefit packages with highest net adoption and ensures zero operational bottlenecks.',
    },
    requiredInputs: [
      {
        es: 'Catálogo de beneficios, costo unitario mensual y fricción de acceso (0–10)',
        en: 'Benefit catalog, unit monthly cost, and activation friction (0–10)',
      },
      {
        es: 'Tasa de llegadas (λ/día), capacidad de atención (μ), dotación (c) y paciencia',
        en: 'Arrival rate (λ/day), service rate (μ), server count (c), and patience threshold',
      },
    ],
  },
  {
    stepNum: 5,
    orderLabel: { es: 'PASO 5 · ORDEN 4.º', en: 'STEP 5 · ORDER 4TH' },
    phaseTitle: {
      es: 'Consolidación de Escenarios',
      en: 'Scenario Consolidation',
    },
    stepName: {
      es: 'Simulación de Escenarios y Caso de Negocio',
      en: 'Stochastic Scenarios & Business Case',
    },
    models: [
      { label: { es: 'Monte Carlo (VAN & PDEI)', en: 'Monte Carlo (NPV & PDEI)' }, route: 'montecarlo' },
      { label: { es: 'Bridge de EBITDA & EV', en: 'EBITDA Bridge & EV' }, route: 'ebitda' },
    ],
    whatWeDo: {
      es: 'Se integran las distribuciones de adopción, uplift de retención/matrícula, pertenencia, CapEx/OpEx y costos marginales en simulaciones estocásticas de 10,000 iteraciones.',
      en: 'Integrates distributions of adoption, retention/enrollment uplift, belonging, CapEx/OpEx, and marginal costs into 10,000-trial stochastic simulations.',
    },
    whatWeGet: {
      es: 'Rangos probabilísticos (P10, P50, P90) para retención, margen neto incremental, VAN, payback y probabilidad de cumplir guardrails y metas estratégicas.',
      en: 'Probabilistic bands (P10, P50, P90) for retention, incremental net margin, NPV, payback, and target guardrail probability.',
    },
    hygieneRule: {
      es: 'Evaluar guardrails de canibalización, subsidio ineficiente y techo presupuestario bajo escenario Conservador (P10).',
      en: 'Stress-test cannibalization, inefficient subsidy, and budget cap guardrails under the Conservative (P10) percentile.',
    },
    enablesDecision: {
      es: 'Decisión ejecutiva de escalar, ajustar diseño o condicionar a piloto según riesgo-retorno.',
      en: 'Executive decision to scale, redesign, or stage via pilot based on risk-adjusted return.',
    },
    requiredInputs: [
      {
        es: 'ARPU / arancel neto anual, margen de contribución, CapEx, OpEx y tasa de descuento (WACC)',
        en: 'Net annual ARPU/tuition, contribution margin, CapEx, OpEx, and discount rate (WACC)',
      },
      {
        es: 'Metas de retención, crecimiento de captación/matrícula y techo presupuestario',
        en: 'Retention targets, enrollment/acquisition growth, and budget ceilings',
      },
    ],
  },
  {
    stepNum: 6,
    orderLabel: { es: 'PASO 6 · ORDEN 5.º–6.º', en: 'STEP 6 · ORDER 5TH–6TH' },
    phaseTitle: {
      es: 'Calibración con Evidencia y CRM',
      en: 'Field Evidence Calibration & CRM',
    },
    stepName: {
      es: 'Actualización Bayesiana y Operacionalización',
      en: 'Bayesian Field Update & CRM Operationalization',
    },
    models: [
      {
        label: { es: 'Modelos Bayesianos Jerárquicos', en: 'Hierarchical Bayesian Models' },
        route: 'bayesian',
      },
    ],
    whatWeDo: {
      es: 'A medida que llegan datos de focus groups, encuestas cuantitativas o pilotos, se actualizan los priors por segmento mediante partial pooling y se emiten payloads JSON al CRM / Control de Gestión.',
      en: 'As focus group, quantitative survey, and pilot telemetry arrives, priors update via hierarchical partial pooling and standardized JSON payloads emit to CRM / Control.',
    },
    whatWeGet: {
      es: 'Medias posteriores por segmento, intervalos creíbles (IC 95%) más estrechos y trazabilidad continua de supuestos vs. reales en 46y2/control_de_proyectos.',
      en: 'Updated segment posterior means, tighter 95% credible intervals, and continuous assumption-vs-actual auditability in 46y2/control_de_proyectos.',
    },
    hygieneRule: {
      es: 'No sobrerreaccionar a muestras pequeñas (n < 60): el peso del prior (κ₀) protege contra ruido en segmentos incipientes.',
      en: 'Never overreact to small field subsamples (n < 60): prior strength (κ₀) protects against noisy segment estimates.',
    },
    enablesDecision: {
      es: 'Recalibración controlada de los pasos 1 a 5 y gobierno continuo de la iniciativa.',
      en: 'Controlled recalibration of steps 1–5 and ongoing initiative governance.',
    },
    requiredInputs: [
      {
        es: 'Resultados de focus groups (guía cualitativa / preferencias) y encuestas (n efectivo)',
        en: 'Focus group findings and quantitative survey results (effective sample n)',
      },
      {
        es: 'Telemetría real del piloto (tasa de activación, retención observada por segmento)',
        en: 'Live pilot telemetry (activation rate, observed segment retention)',
      },
    ],
  },
];

export const industryIntakeSpecs: Record<IndustryKey, IndustryIntakeSpec> = {
  education: {
    industry: 'education',
    title: {
      es: 'Educación Superior Online / IP (ej. IPLACEX · I09)',
      en: 'Online Higher Education (e.g. IPLACEX · I09)',
    },
    timeUnit: { es: 'Bimestre / Semestre Académico', en: 'Academic Bimester / Term' },
    criticalMetrics: {
      es: 'Retención 1.er año (B2–B4), Matrícula nueva, Baja de churn, Pertenencia y Arancel retenido',
      en: 'Year-1 Retention (Terms 2–4), New Enrollment, Churn Reduction, Belonging & Retained Tuition',
    },
    sampleCsvHeader:
      'recordId,segment,tenureMonths,monthlySpendUsd,engagementIdx,belongingIdx,benefitAdoption,churnRiskPct,status',
    sampleCsvRows: [
      'EDU-1001,Trabajador Full-Time Nocturno,4,165,64,52,1,29,Active',
      'EDU-1002,Financiamiento Sensible / Cuotas,2,126,41,39,0,58,At Risk',
      'EDU-1003,Reconversión Laboral 30+,10,179,84,71,1,14,Promoter',
      'EDU-1004,Joven Técnico Digital,3,146,56,48,0,37,At Risk',
    ],
    requirements: [
      {
        id: 'edu-1',
        category: 'hard_data',
        categoryLabel: { es: 'Dato Duro · SES / ERP', en: 'Hard Data · Regulator / ERP' },
        fieldName: {
          es: 'Matrícula histórica por cohorte, carrera/modalidad y bajas bimestrales',
          en: 'Historical enrollment by cohort, program/modality, and term attrition',
        },
        sourceSystem: { es: 'SIES / Superintendencia / Registro Académico', en: 'Regulator (SIES) / Academic ERP' },
        feedsModels: { es: 'Cohortes · Supervivencia · Markov · Monte Carlo', en: 'Cohorts · Survival · Markov · Monte Carlo' },
        assumptionFallback: {
          es: 'Si falta detalle de cohorte: usar tasa base institucional (74.3%) con banda [71.0%, 74.3%, 77.5%].',
          en: 'Fallback: institutional baseline (74.3%) with [71.0%, 74.3%, 77.5%] prior range.',
        },
      },
      {
        id: 'edu-2',
        category: 'behavioral_proxy',
        categoryLabel: { es: 'Proxy Conductual · LMS / Cobranza', en: 'Behavioral Proxy · LMS / Billing' },
        fieldName: {
          es: 'Días sin login LMS, entregas de evaluación (%), días de mora y carga laboral',
          en: 'Days without LMS login, assignment completion (%), delinquency days, work hours',
        },
        sourceSystem: { es: 'LMS Moodle/Canvas + Portal Pagos + CRM Atención', en: 'LMS Telemetry + Billing + Support CRM' },
        feedsModels: { es: 'Churn Predictivo · Supervivencia · Teoría de Colas', en: 'Predictive Churn · Survival · Queueing' },
        assumptionFallback: {
          es: 'Pre-extracción: usar distribuciones calibradas de alumnos nocturnos y morosidad temprana.',
          en: 'Pre-extraction fallback: calibrated distributions of night-shift workers & early arrears.',
        },
      },
      {
        id: 'edu-3',
        category: 'field_assumption',
        categoryLabel: { es: 'Campo · Focus Groups / Encuesta', en: 'Field Data · Focus Groups / Survey' },
        fieldName: {
          es: 'Valoración por tipo de beneficio (tutoría, alivio cuotas, empleabilidad, comunidad) y fricción de uso',
          en: 'Utility weights across benefits (tutoring, fee relief, placement, community) & activation friction',
        },
        sourceSystem: { es: 'Focus Groups Cualitativos + Encuesta Cuantitativa', en: 'Qualitative Focus Groups + Quantitative Survey' },
        feedsModels: { es: 'Elección Discreta · Beneficios · Bayesiano Jerárquico', en: 'Discrete Choice · Benefits · Hierarchical Bayesian' },
        assumptionFallback: {
          es: 'Inicializar priors [mín, moda, máx] de activación [28%, 40%, 54%] y actualizar con n encuestado.',
          en: 'Seed [min, mode, max] activation prior [28%, 40%, 54%] and update via Bayesian n.',
        },
      },
    ],
  },
  metro_finance: {
    industry: 'metro_finance',
    title: {
      es: 'Metro / Tarjeta Financiera y Pagos',
      en: 'Metro Transit & Financial Card',
    },
    timeUnit: { es: 'Mes Calendario', en: 'Calendar Month' },
    criticalMetrics: {
      es: 'Recurrencia de carga/uso, Retención de tarjetahabientes, Cross-sell y Margen financiero',
      en: 'Top-up / Card Frequency, Cardholder Retention, Cross-Sell & Net Financial Margin',
    },
    sampleCsvHeader:
      'recordId,segment,tenureMonths,monthlySpendUsd,engagementIdx,belongingIdx,benefitAdoption,churnRiskPct,status',
    sampleCsvRows: [
      'MET-2001,Commuter Diario L1–L6,18,54,88,69,1,12,Promoter',
      'MET-2002,Usuario Ocasional Tarjeta Física,4,19,42,35,0,47,At Risk',
      'MET-2003,Digital Cashback / Comercios,9,78,79,64,1,18,Active',
    ],
    requirements: [
      {
        id: 'met-1',
        category: 'hard_data',
        categoryLabel: { es: 'Dato Duro · Core Tarjeta', en: 'Hard Data · Card Core' },
        fieldName: {
          es: 'Emisión mensual por cohorte, transacciones/mes, saldos y cuentas inactivas (>60 días)',
          en: 'Monthly card cohorts, transaction count, balances, and >60d dormancy logs',
        },
        sourceSystem: { es: 'Core Financiero / Switch Transaccional', en: 'Card Core / Payment Switch' },
        feedsModels: { es: 'Cohortes · Markov · Monte Carlo', en: 'Cohorts · Markov · Monte Carlo' },
        assumptionFallback: {
          es: 'Usar tasa base de actividad 78% y ARPU mensual por frecuencia de viaje.',
          en: 'Fallback to 78% baseline activity rate and trip-frequency ARPU.',
        },
      },
      {
        id: 'met-2',
        category: 'behavioral_proxy',
        categoryLabel: { es: 'Proxy · Validadores & App', en: 'Behavioral Proxy · Gate & App' },
        fieldName: {
          es: 'Frecuencia semanal en torniquetes, recargas digitales vs. boletería y tiempos de fila',
          en: 'Weekly gate taps, digital vs. booth top-ups, and service queue wait times',
        },
        sourceSystem: { es: 'Telemetría Validadores + App Móvil + Soporte', en: 'Gate Telemetry + Mobile App + Support' },
        feedsModels: { es: 'Churn Predictivo · Teoría de Colas · Supervivencia', en: 'Predictive Churn · Queueing · Survival' },
        assumptionFallback: {
          es: 'Calibrar horas punta y paciencia de espera (2–5 hrs/tickets o minutos en fila física).',
          en: 'Calibrate peak arrival intensity and wait patience thresholds.',
        },
      },
      {
        id: 'met-3',
        category: 'field_assumption',
        categoryLabel: { es: 'Campo · Conjoint / Cashback', en: 'Field Data · Conjoint / Perks' },
        fieldName: {
          es: 'Elasticidad a cashback en transporte, comercios afiliados y fricción de enrolamiento digital',
          en: 'Elasticity to transit cashback, merchant discounts, and KYC onboarding friction',
        },
        sourceSystem: { es: 'Encuesta Tarjetahabientes + Piloto A/B', en: 'Cardholder Survey + A/B Pilot' },
        feedsModels: { es: 'Elección Discreta · Bayesiano Jerárquico', en: 'Discrete Choice · Hierarchical Bayesian' },
        assumptionFallback: {
          es: 'Prior de adopción digital [30%, 44%, 58%] segmentado por commuter vs. ocasional.',
          en: 'Prior adoption [30%, 44%, 58%] split across daily commuters vs. occasional riders.',
        },
      },
    ],
  },
  airport: {
    industry: 'airport',
    title: {
      es: 'Aeropuerto & Travel Retail / Beneficios Viajero',
      en: 'Airport & Travel Retail Loyalty',
    },
    timeUnit: { es: 'Trimestre / Viaje', en: 'Quarter / Trip Cycle' },
    criticalMetrics: {
      es: 'Penetración de compra en terminal, Ticket promedio, Uso de Fast-Track/Lounge y Recompra',
      en: 'Terminal Retail Conversion, Average Ticket, Lounge/Fast-Track Usage & Repeat Visits',
    },
    sampleCsvHeader:
      'recordId,segment,tenureMonths,monthlySpendUsd,engagementIdx,belongingIdx,benefitAdoption,churnRiskPct,status',
    sampleCsvRows: [
      'AIR-3001,Viajero Corporativo Frecuente,24,142,81,72,1,15,Promoter',
      'AIR-3002,Turista Internacional Estacional,6,95,49,44,0,41,At Risk',
    ],
    requirements: [
      {
        id: 'air-1',
        category: 'hard_data',
        categoryLabel: { es: 'Dato Duro · PAX & POS', en: 'Hard Data · PAX & POS' },
        fieldName: {
          es: 'Tráfico de pasajeros por ruta/temporada, boletas duty-free/F&B y membresías activas',
          en: 'Passenger throughput by route/season, duty-free/F&B receipts, and active passes',
        },
        sourceSystem: { es: 'POS Concesionarios + Registro PAX + App Aeropuerto', en: 'Concession POS + PAX Feed + App' },
        feedsModels: { es: 'Cohortes · Monte Carlo · Bridge EBITDA', en: 'Cohorts · Monte Carlo · EBITDA Bridge' },
        assumptionFallback: {
          es: 'Usar estacionalidad trimestral y ticket medio por perfil nacional/internacional.',
          en: 'Use quarterly seasonality and average ticket by domestic/international profile.',
        },
      },
      {
        id: 'air-2',
        category: 'behavioral_proxy',
        categoryLabel: { es: 'Proxy · Flujos & Colas', en: 'Behavioral Proxy · Flow & Queues' },
        fieldName: {
          es: 'Tiempos de espera en seguridad/migración, anticipación de llegada y tasa de abandono en filas F&B',
          en: 'Security/immigration wait times, dwell time before boarding, and F&B queue abandonment',
        },
        sourceSystem: { es: 'Sensores Flujo Terminal + Turnero Lounge/Fast-Track', en: 'Terminal Flow Sensors + Fast-Track Logs' },
        feedsModels: { es: 'Teoría de Colas (M/M/c) · Churn / Recurrencia', en: 'Queueing Theory (M/M/c) · Repeat Usage' },
        assumptionFallback: {
          es: 'Modelar llegadas λ en ventanas de salida peak con paciencia de 15–35 min pre-embarque.',
          en: 'Model departure peak arrivals λ with 15–35 min pre-boarding patience.',
        },
      },
      {
        id: 'air-3',
        category: 'field_assumption',
        categoryLabel: { es: 'Campo · Preferencias Viajero', en: 'Field Data · Traveler Choice' },
        fieldName: {
          es: 'Disposición a activar beneficios (Fast-Track, Parking, Descuento Duty-Free, Lounge)',
          en: 'Willingness to activate Fast-Track, Parking, Duty-Free discounts, or Lounge bundles',
        },
        sourceSystem: { es: 'Encuesta Intercepto en Sala Embarque / Post-Vuelo', en: 'Gate Intercept / Post-Flight Survey' },
        feedsModels: { es: 'Elección Discreta · Bayesiano Jerárquico', en: 'Discrete Choice · Hierarchical Bayesian' },
        assumptionFallback: {
          es: 'Seed de conversión [25%, 36%, 48%] según dwell time disponible.',
          en: 'Seed conversion [25%, 36%, 48%] conditioned on terminal dwell time.',
        },
      },
    ],
  },
  health: {
    industry: 'health',
    title: {
      es: 'Instituciones de Salud / Planes Preventivos',
      en: 'Healthcare Networks & Preventive Plans',
    },
    timeUnit: { es: 'Mes / Ciclo Clínico', en: 'Month / Clinical Cycle' },
    criticalMetrics: {
      es: 'Adherencia preventiva, Retención de convenio/plan, No-show en agenda y LTV familiar',
      en: 'Preventive Adherence, Plan Retention, Appointment No-Show Rate & Family LTV',
    },
    sampleCsvHeader:
      'recordId,segment,tenureMonths,monthlySpendUsd,engagementIdx,belongingIdx,benefitAdoption,churnRiskPct,status',
    sampleCsvRows: [
      'HLT-4001,Familia Carga Pediátrica,15,92,85,78,1,11,Promoter',
      'HLT-4002,Paciente Crónico Sin Control,5,68,44,49,0,46,At Risk',
    ],
    requirements: [
      {
        id: 'hlt-1',
        category: 'hard_data',
        categoryLabel: { es: 'Dato Duro · HIS / Convenios', en: 'Hard Data · HIS / Plans' },
        fieldName: {
          es: 'Padrón de beneficiarios por cohorte, renovaciones, siniestralidad y prestaciones utilizadas',
          en: 'Beneficiary roster by cohort, plan renewals, utilization claims, and cancellations',
        },
        sourceSystem: { es: 'HIS Clínico + Facturación Convenios', en: 'Clinical HIS + Plan Billing' },
        feedsModels: { es: 'Cohortes · Markov · Monte Carlo', en: 'Cohorts · Markov · Monte Carlo' },
        assumptionFallback: {
          es: 'Base retención 81% y gasto anual equivalente por grupo familiar.',
          en: '81% baseline retention and household annual ARPU proxy.',
        },
      },
      {
        id: 'hlt-2',
        category: 'behavioral_proxy',
        categoryLabel: { es: 'Proxy · Agenda & Espera', en: 'Behavioral Proxy · Scheduling' },
        fieldName: {
          es: 'Tasa de inasistencia (no-show), demora en asignación de hora y abandono en call center',
          en: 'No-show rate, appointment wait lag, and call-center / triage abandonment',
        },
        sourceSystem: { es: 'Agenda Médica + Telemedicina + Contact Center', en: 'Booking System + Telehealth + Contact Center' },
        feedsModels: { es: 'Teoría de Colas · Churn Predictivo · Supervivencia', en: 'Queueing · Predictive Churn · Survival' },
        assumptionFallback: {
          es: 'Simular capacidad de box/telemedicina y reneging si espera supera umbral crítico.',
          en: 'Simulate clinician slot capacity and patient reneging beyond wait threshold.',
        },
      },
      {
        id: 'hlt-3',
        category: 'field_assumption',
        categoryLabel: { es: 'Campo · Percepción Paciente', en: 'Field Data · Patient Value' },
        fieldName: {
          es: 'Valoración de telemedicina 24/7, copago cero en exámenes preventivos y club farmacia',
          en: 'Value weight on 24/7 telehealth, $0 preventive lab copays, and pharmacy perks',
        },
        sourceSystem: { es: 'Encuesta NPS / Post-Atención + Focus Group Pacientes', en: 'Post-Visit Survey + Patient Focus Groups' },
        feedsModels: { es: 'Elección Discreta · Bayesiano Jerárquico', en: 'Discrete Choice · Hierarchical Bayesian' },
        assumptionFallback: {
          es: 'Prior adherencia [35%, 48%, 62%] actualizado por segmento etario y crónico.',
          en: 'Prior adherence [35%, 48%, 62%] updated by age & chronic segment.',
        },
      },
    ],
  },
  gym: {
    industry: 'gym',
    title: {
      es: 'Apertura / Operación de Gimnasios',
      en: 'Gym Launch & Fitness Memberships',
    },
    timeUnit: { es: 'Mes de Membresía', en: 'Membership Month' },
    criticalMetrics: {
      es: 'Sobrevivencia mes 3–6, Asistencia semanal, Ocupación en hora punta y Recupero de inversión',
      en: 'Month 3–6 Survival, Weekly Attendance, Peak Capacity Utilization & CapEx Payback',
    },
    sampleCsvHeader:
      'recordId,segment,tenureMonths,monthlySpendUsd,engagementIdx,belongingIdx,benefitAdoption,churnRiskPct,status',
    sampleCsvRows: [
      'GYM-5001,Socio Rutina Mañana / Clases,11,59,86,77,1,13,Promoter',
      'GYM-5002,Inscripción Enero Sin Hábito,2,49,28,31,0,64,At Risk',
    ],
    requirements: [
      {
        id: 'gym-1',
        category: 'hard_data',
        categoryLabel: { es: 'Dato Duro · Planes & Bajas', en: 'Hard Data · Plans & Churn' },
        fieldName: {
          es: 'Altas por mes (ej. efecto enero/marzo), congelamientos, bajas por plan y ticket promedio',
          en: 'Monthly signups (seasonal spikes), freezes, cancellations by tier, and average fee',
        },
        sourceSystem: { es: 'ERP Club / Pasarela Suscripción', en: 'Club Management ERP / Billing' },
        feedsModels: { es: 'Cohortes · Supervivencia · Markov · Monte Carlo', en: 'Cohorts · Survival · Markov · Monte Carlo' },
        assumptionFallback: {
          es: 'Benchmarks de caída aguda entre días 30–90 si asistencia < 1.5 visitas/sem.',
          en: 'Industry benchmark steep hazard in days 30–90 when visits < 1.5/week.',
        },
      },
      {
        id: 'gym-2',
        category: 'behavioral_proxy',
        categoryLabel: { es: 'Proxy · Tornos & Clases', en: 'Behavioral Proxy · Access & Classes' },
        fieldName: {
          es: 'Check-ins semanales, días desde última visita y lista de espera en clases/máquinas peak',
          en: 'Weekly check-ins, days since last visit, and peak class/equipment waitlists',
        },
        sourceSystem: { es: 'Control Acceso Biométrico/QR + App Reservas', en: 'Turnstile Access Logs + Booking App' },
        feedsModels: { es: 'Churn Predictivo · Teoría de Colas (Aforo)', en: 'Predictive Churn · Queueing (Capacity)' },
        assumptionFallback: {
          es: 'Modelar franja 18:00–21:00 (ρ) para evitar deserción por saturación de salas.',
          en: 'Model 18:00–21:00 peak utilization (ρ) to prevent overcrowding churn.',
        },
      },
      {
        id: 'gym-3',
        category: 'field_assumption',
        categoryLabel: { es: 'Campo · Retención & Comunidad', en: 'Field Data · Habit & Community' },
        fieldName: {
          es: 'Impacto de onboarding guiado, retos grupales, nutrición y pase invitado en sentido de pertenencia',
          en: 'Lift from guided onboarding, group challenges, nutrition perks, and buddy passes',
        },
        sourceSystem: { es: 'Encuesta Socios Mes 1 + Focus Group Ex-Socios', en: 'Month-1 Member Survey + Churned Focus Group' },
        feedsModels: { es: 'Elección Discreta · Beneficios · Bayesiano Jerárquico', en: 'Discrete Choice · Benefits · Hierarchical Bayesian' },
        assumptionFallback: {
          es: 'Rango inicial retención mes 6 [52%, 61%, 70%] calibrable en pre-apertura.',
          en: 'Pre-launch Month-6 retention prior [52%, 61%, 70%].',
        },
      },
    ],
  },
  sports_club: {
    industry: 'sports_club',
    title: {
      es: 'Programa de Beneficios Clubes Deportivos',
      en: 'Sports Club Fan & Member Benefits',
    },
    timeUnit: { es: 'Temporada / Mes', en: 'Season / Month' },
    criticalMetrics: {
      es: 'Renovación de abono/socio, Pertenencia al club, Gasto en merchandising/estadio y Alianzas B2B2C',
      en: 'Membership Renewal, Club Belonging, Matchday/Merch Spend & B2B2C Partner Usage',
    },
    sampleCsvHeader:
      'recordId,segment,tenureMonths,monthlySpendUsd,engagementIdx,belongingIdx,benefitAdoption,churnRiskPct,status',
    sampleCsvRows: [
      'CLB-6001,Socio Abonado Histórico,36,85,89,94,1,8,Promoter',
      'CLB-6002,Hincha Digital Regional,5,22,58,67,0,34,At Risk',
    ],
    requirements: [
      {
        id: 'clb-1',
        category: 'hard_data',
        categoryLabel: { es: 'Dato Duro · Padrón Socios', en: 'Hard Data · Member Registry' },
        fieldName: {
          es: 'Renovaciones por categoría de socio, asistencia estadio, compras tienda y morosidad cuotas',
          en: 'Renewals by membership tier, stadium attendance, store spend, and fee arrears',
        },
        sourceSystem: { es: 'CRM Socios + Ticketera + E-Commerce Club', en: 'Member CRM + Ticketing + Club Store' },
        feedsModels: { es: 'Cohortes · Markov · Monte Carlo', en: 'Cohorts · Markov · Monte Carlo' },
        assumptionFallback: {
          es: 'Separar socios estadio presencial vs. hinchas digitales/regionales.',
          en: 'Split matchday attendees vs. digital/remote supporters.',
        },
      },
      {
        id: 'clb-2',
        category: 'behavioral_proxy',
        categoryLabel: { es: 'Proxy · Canje & Accesos', en: 'Behavioral Proxy · Redemptions' },
        fieldName: {
          es: 'Canje de beneficios con sponsors, apertura de app/newsletter y filas en acreditación/accesos',
          en: 'Sponsor perk redemptions, app engagement, and stadium gate/accreditation wait times',
        },
        sourceSystem: { es: 'Plataforma Beneficios + Control Accesos', en: 'Perks Platform + Gate Control' },
        feedsModels: { es: 'Churn Predictivo · Teoría de Colas', en: 'Predictive Churn · Queueing' },
        assumptionFallback: {
          es: 'Medir días de partido como picos λ para validar capacidad de canje y accesos.',
          en: 'Model matchday spikes λ to stress-test redemption and gate capacity.',
        },
      },
      {
        id: 'clb-3',
        category: 'field_assumption',
        categoryLabel: { es: 'Campo · Encuesta Hinchas', en: 'Field Data · Supporter Study' },
        fieldName: {
          es: 'Preferencia entre prioridad entradas, descuentos sponsors cotidianos, experiencias plantel y merchandising',
          en: 'Preference across ticket priority, daily sponsor discounts, squad experiences, and merch perks',
        },
        sourceSystem: { es: 'Encuesta Base Socios/Hinchas + Focus Groups', en: 'Member Survey + Focus Groups' },
        feedsModels: { es: 'Elección Discreta · Bayesiano Jerárquico', en: 'Discrete Choice · Hierarchical Bayesian' },
        assumptionFallback: {
          es: 'Estimar adopción B2B2C [34%, 46%, 59%] para calibrar aportes de sponsors.',
          en: 'Estimate B2B2C adoption [34%, 46%, 59%] to size sponsor co-funding.',
        },
      },
    ],
  },
};

export const reportSections: ReportSectionTemplate[] = [
  {
    num: '01',
    title: {
      es: 'Resumen Ejecutivo y Conclusiones Clave',
      en: 'Executive Summary & Key Takeaways',
    },
    purpose: {
      es: 'Síntesis de hallazgos en retención, baja de churn, captación/matrícula, pertenencia y sostenibilidad económica con tabla P10 / P50 / P90.',
      en: 'Synthesizes findings across retention, churn reduction, acquisition/enrollment, belonging, and financial sustainability with P10 / P50 / P90 table.',
    },
    bullets: [
      {
        es: 'Tabla resumen de escenarios: Conservador (P10), Base (P50) y Expansivo (P90).',
        en: 'Scenario summary table: Conservative (P10), Base (P50), and Upside (P90).',
      },
      {
        es: 'Decisión recomendada: escalar, ajustar diseño, condicionar a piloto o validar en campo.',
        en: 'Recommended decision: scale, redesign, stage via pilot, or validate in the field.',
      },
    ],
  },
  {
    num: '02',
    title: {
      es: 'Contexto, Datos Disponibles y Definición de Segmentos',
      en: 'Context, Available Data & Segment Definitions',
    },
    purpose: {
      es: 'Descripción del mandato, horizonte, fuentes duras vs. supuestos [mín, moda, máx] y caracterización accionable de segmentos.',
      en: 'Documents mandate, horizon, hard data vs. [min, mode, max] assumptions, and actionable segment profiles.',
    },
    bullets: [
      {
        es: 'Separación explícita entre datos institucionales/históricos, proxies conductuales y supuestos pre-campo.',
        en: 'Explicit split between institutional/historical data, behavioral proxies, and pre-field assumptions.',
      },
      {
        es: 'Puntos de fricción y sensibilidad esperada a beneficios por segmento.',
        en: 'Friction points and expected benefit sensitivity by segment.',
      },
    ],
  },
  {
    num: '03',
    title: {
      es: 'Resultados del Modelamiento Estocástico (Lectura Integrada)',
      en: 'Stochastic Modeling Results (Integrated Readout)',
    },
    purpose: {
      es: 'Lectura encadenada de los 8 motores: Cohortes/Churn → Supervivencia/Markov → Elección Discreta/Colas → Montecarlo/Bayesiano.',
      en: 'Chained readout across all 8 engines: Cohorts/Churn → Survival/Markov → Discrete Choice/Queues → Monte Carlo/Bayesian.',
    },
    bullets: [
      {
        es: 'Cohortes, Churn y Supervivencia: focos de fuga temprana y ventana óptima de intervención.',
        en: 'Cohorts, Churn & Survival: early attrition pockets and optimal intervention timing.',
      },
      {
        es: 'Markov, Elección Discreta y Colas: cambio en absorción B=NR, cuota de adopción y saturación ρ.',
        en: 'Markov, Discrete Choice & Queues: shift in B=NR absorption, choice shares, and utilization ρ.',
      },
      {
        es: 'Montecarlo y Bayesiano: rangos probabilísticos, sensibilidad y grado de certeza (IC 95%).',
        en: 'Monte Carlo & Bayesian: probability bands, sensitivity, and 95% credible certainty.',
      },
    ],
  },
  {
    num: '04',
    title: {
      es: 'Propuestas de Diseño (Programa / Iniciativa / Solución)',
      en: 'Design Proposals (Program / Initiative Architecture)',
    },
    purpose: {
      es: 'Arquitectura recomendada de beneficios, reglas de activación, timing oportuno por segmento y contrapartidas saludables.',
      en: 'Recommended benefit architecture, activation triggers, segment-level timing, and healthy behavioral reciprocation.',
    },
    bullets: [
      {
        es: 'Paquetes prioritarios orientados a retención, captación/matrícula y pertenencia.',
        en: 'Priority packages targeting retention, enrollment/acquisition, and belonging.',
      },
      {
        es: 'Reglas de elegibilidad para evitar subsidio ineficiente.',
        en: 'Eligibility rules preventing inefficient subsidy.',
      },
    ],
  },
  {
    num: '05',
    title: {
      es: 'Plan de Implementación y Gobernanza',
      en: 'Implementation Plan & Governance',
    },
    purpose: {
      es: 'Despliegue por etapas (piloto controlado, ajustes operativos, escalamiento) y tablero de seguimiento en CRM.',
      en: 'Phased rollout (controlled pilot, operational tuning, scale-up) and CRM tracking governance.',
    },
    bullets: [
      {
        es: 'Hitos de piloto controlado y criterios cuantitativos de paso a escala.',
        en: 'Controlled pilot milestones and quantitative stage-gate thresholds.',
      },
      {
        es: 'Métricas vivas sincronizadas vía JSON en 46y2/control_de_proyectos.',
        en: 'Live metrics synced via JSON payload into 46y2/control_de_proyectos.',
      },
    ],
  },
  {
    num: '06',
    title: {
      es: 'Riesgos Críticos y Estrategias de Mitigación',
      en: 'Critical Risks & Mitigation Playbook',
    },
    purpose: {
      es: 'Controles preventivos sobre canibalización, saturación operativa, sesgo pre-campo y desviación presupuestaria.',
      en: 'Preventive guardrails against cannibalization, queue saturation, pre-field bias, and budget drift.',
    },
    bullets: [
      {
        es: 'Canibalización / subsidio ineficiente · Saturación de procesos (ρ ≥ 0.85).',
        en: 'Cannibalization / inefficient subsidy · Process saturation (ρ ≥ 0.85).',
      },
      {
        es: 'Desviación por supuestos pre-campo · Riesgo financiero por costo unitario o uso excesivo.',
        en: 'Pre-field assumption drift · Unit cost or excess utilization budget risk.',
      },
    ],
  },
  {
    num: '07',
    title: {
      es: 'Plan de Validación en Campo y Próximos Pasos',
      en: 'Field Validation Plan & Next Steps',
    },
    purpose: {
      es: 'Hipótesis prioritarias para focus groups y encuestas cuantitativas que alimentarán la actualización Bayesiana.',
      en: 'Priority hypotheses for focus groups and quantitative surveys feeding the Bayesian update loop.',
    },
    bullets: [
      {
        es: 'Guía de preguntas y choice cards para focus groups y encuesta piloto.',
        en: 'Question guide and choice cards for focus groups and pilot surveys.',
      },
      {
        es: 'Calendario de recalibración Bayesiana (κ₀ → posterior) antes de inversión total.',
        en: 'Bayesian recalibration cadence (κ₀ → posterior) ahead of full capital deployment.',
      },
    ],
  },
];

export function buildExecutiveReportMarkdown(
  client: ClientDatasetProfile,
  recordCount: number,
  checkedRequirementIds: string[],
  lang: Language
): string {
  const spec = industryIntakeSpecs[client.industry];
  const shortName = client.clientName.split('·')[0].split('—')[0].trim();
  const readyCount = spec.requirements.filter((r) => checkedRequirementIds.includes(r.id)).length;
  const mc = client.monteCarlo;

  if (lang === 'en') {
    return [
      `# Executive Stochastic Modeling Report — ${client.clientName}`,
      `**Firm:** 46 & 2 × Outside Co. · **Industry:** ${client.industryLabel.en} · **Generated:** ${new Date().toISOString().slice(0, 10)}`,
      '',
      `## 01. Executive Summary & Key Takeaways`,
      `- **Active Base:** ${client.activeUsers.toLocaleString('en-US')} ${mc.unitLabel} | **Baseline Retention:** ${client.baseRetentionPct.toFixed(1)}% | **Target:** ${mc.targetRetPct.toFixed(1)}%`,
      `- **Expected Benefit Lift:** +${mc.liftMedia.toFixed(1)} pp (σ = ${mc.liftVol.toFixed(1)} pp) at ${mc.actMedia.toFixed(0)}% activation.`,
      `- **P10 / P50 / P90 Decision Gate:** Stress-test conservative scenario under CapEx ${mc.capexM} & OpEx ${mc.opexM} (${mc.currencyUnit}).`,
      '',
      `## 02. Context, Available Data & Segments`,
      `- **Source Status:** ${client.dataSourceTag.en} (Sample N=${recordCount})`,
      `- **Data Intake Readiness:** ${readyCount}/${spec.requirements.length} blocks verified`,
      ...client.segments.map(
        (s) =>
          `- **${s.name.en}** (${s.sharePct}% share · Churn ${s.baseChurnPct}% · Belonging ${s.belongingScore}/100): ${s.primaryDriver.en}`
      ),
      '',
      `## 03. Integrated Readout Across the 8 Models`,
      `- **Cohorts & Churn:** ${client.criticalWindowLabel.en}.`,
      `- **Survival & Markov:** Hazard acceleration tracked across 12 periods; B=NR absorption shifts from baseline ${client.baseRetentionPct.toFixed(1)}% upward under active benefits.`,
      `- **Discrete Choice & Queueing:** Validate activation friction vs. utilization ρ < 0.85 before launch.`,
      `- **Monte Carlo & Bayesian:** Use partial pooling once focus group / survey sample (n) arrives.`,
      '',
      `## 04. Benefit Program Design`,
      ...client.benefits.map(
        (b) =>
          `- **${b.name.en}** (${b.category.en}): +${b.retentionLiftPts} pts retention, +${b.enrollmentLiftPts} pts acquisition, +${b.belongingLiftPts} pts belonging ($${b.costPerUserMonthly}/mo).`
      ),
      '',
      `## 05–07. Governance, Risk Mitigation & Field Validation`,
      `- Monitor cannibalization, peak queue saturation (ρ), and pre-field assumption drift.`,
      `- Feed focus group & survey findings into Hierarchical Bayesian model prior to full rollout.`,
    ].join('\n');
  }

  return [
    `# Informe Detallado de Modelamiento Estocástico — ${client.clientName}`,
    `**Firma:** 46 & 2 × Outside Co. · **Industria:** ${client.industryLabel.es} · **Fecha:** ${new Date().toISOString().slice(0, 10)}`,
    '',
    `## 01. Resumen Ejecutivo y Conclusiones Clave`,
    `- **Base Activa:** ${client.activeUsers.toLocaleString('es-CL')} ${mc.unitLabel} | **Retención Base:** ${client.baseRetentionPct.toFixed(1)}% | **Meta:** ${mc.targetRetPct.toFixed(1)}%`,
    `- **Uplift Esperado del Programa:** +${mc.liftMedia.toFixed(1)} pp (σ = ${mc.liftVol.toFixed(1)} pp) con activación media de ${mc.actMedia.toFixed(0)}%.`,
    `- **Escenarios (P10 / P50 / P90):** Validar sostenibilidad financiera bajo CapEx ${mc.capexM} y OpEx ${mc.opexM} (${mc.currencyUnit}, WACC ${mc.wacc}%).`,
    '',
    `## 02. Contexto, Datos Disponibles y Definición de Segmentos`,
    `- **Estado de Datos (${shortName}):** ${client.dataSourceTag.es} (Muestra N=${recordCount})`,
    `- **Madurez de Insumos:** ${readyCount}/${spec.requirements.length} bloques de información confirmados.`,
    ...client.segments.map(
      (s) =>
        `- **${s.name.es}** (${s.sharePct}% masa · Churn ${s.baseChurnPct}% · Pertenencia ${s.belongingScore}/100): ${s.primaryDriver.es}`
    ),
    '',
    `## 03. Resultados del Modelamiento Estocástico (Lectura Integrada)`,
    `- **Cohortes y Churn:** ${client.criticalWindowLabel.es}.`,
    `- **Supervivencia y Markov:** Curva de riesgo S(t)/h(t) y absorción terminal B=NR comparando línea base (${client.baseRetentionPct.toFixed(1)}%) vs. intervención.`,
    `- **Elección Discreta y Colas:** Evaluar fricción de activación y resguardar saturación operativa ρ < 0.85 en ventanas peak.`,
    `- **Montecarlo y Bayesiano:** Consolidar bandas P10–P90 y recalibrar con partial pooling al ingresar evidencia de campo.`,
    '',
    `## 04. Propuestas de Diseño (Programa de Beneficios)`,
    ...client.benefits.map(
      (b) =>
        `- **${b.name.es}** (${b.category.es}): +${b.retentionLiftPts} pts retención, +${b.enrollmentLiftPts} pts captación/matrícula, +${b.belongingLiftPts} pts pertenencia ($${b.costPerUserMonthly}/mes eq.).`
    ),
    '',
    `## 05. Plan de Implementación y Gobernanza`,
    `- Despliegue por etapas: Piloto controlado → Ajuste operativo → Escalamiento monitoreado en 46y2/control_de_proyectos.`,
    '',
    `## 06. Riesgos Críticos y Mitigación`,
    `- Controlar canibalización / subsidio ineficiente, saturación de atención/validación (Teoría de Colas), sesgo pre-campo y techo presupuestario.`,
    '',
    `## 07. Plan de Validación en Campo y Próximos Pasos`,
    `- Contrastar hipótesis prioritarias en focus groups y encuestas cuantitativas para actualizar priors en el módulo Bayesiano Jerárquico.`,
  ].join('\n');
}
