import { IPLACEX_CAREER_CATALOG, enrichRecordAcademicFields } from './educationCatalog';

export type Language = 'es' | 'en';
export type ThemeMode = 'dark' | 'light';
export type RadarProfileKey = 'fintech' | 'retail' | 'infra';
export type IndustryKey =
  | 'education'
  | 'metro_finance'
  | 'airport'
  | 'health'
  | 'gym'
  | 'sports_club';

export interface LocalizedText {
  es: string;
  en: string;
}

export interface ClientSegment {
  id: string;
  name: LocalizedText;
  sharePct: number;
  arpuAnnual: number;
  baseChurnPct: number;
  belongingScore: number;
  priceSensitivity: number; // 0-100
  engagementScore: number; // 0-100
  primaryDriver: LocalizedText;
  surveyProbe: LocalizedText;
}

export interface BenefitLever {
  id: string;
  name: LocalizedText;
  category: LocalizedText;
  costPerUserMonthly: number;
  retentionLiftPts: number;
  enrollmentLiftPts: number;
  churnReductionPts: number;
  belongingLiftPts: number;
  defaultActive: boolean;
}

export interface MonteCarloConfig {
  matricula: number;
  crecMat: number;
  retBase: number;
  retVol: number;
  actMedia: number;
  actVol: number;
  liftMedia: number;
  liftVol: number;
  arancelM: number; // Net annual tuition/ARPU in Millions CLP (or unit currency)
  capexM: number;
  opexM: number;
  wacc: number;
  targetRetPct: number;
  unitLabel: string;
  currencyUnit: string;
  horizonLabels: string[];
  horizonShort: string[];
  programBadge: LocalizedText;
}

export interface ImportedCohortProfile {
  id: string;
  name: string;
  profile: string;
  nuevos: number;
  baseM12: number;
  riskFactor: string;
  sensitivity: {
    becas: number;
    tutoria: number;
    morosidad: number;
    flexibilidad: number;
  };
}

export interface ImportedModelOverrides {
  benefits?: {
    adoptionRate?: number;
  };
  churn?: {
    sinLogin?: number;
    loginsSem?: number;
    entregasPct?: number;
    mora?: number;
    notas?: number;
    cargaLaboral?: number;
    financiamiento?: string;
    bimestre?: number;
  };
  cohorts?: {
    params?: {
      becas?: number;
      tutoria?: number;
      morosidad?: number;
      flexibilidad?: number;
    };
    cohort_profiles?: ImportedCohortProfile[];
  };
  markov?: {
    cohort_size?: number;
    adoption_rate_pct?: number;
    churn_reduction_pct?: number;
    graduation_boost_pct?: number;
    horizon_bimesters?: number;
    transition_matrix?: {
      Q?: number[][];
      R?: number[][];
    };
  };
  discrete?: {
    target_population?: number;
    beta_friction?: number;
    beta_value?: number;
    activation_friction_0_10?: number;
    logit_scale?: number;
    alternatives?: {
      id: string;
      name: string;
      shortLabel?: string;
      baseValue: number;
      frictionFactor: number;
      unitCost: number;
    }[];
  };
  queueing?: {
    arrival_rate_lambda_hr?: number;
    service_rate_mu_hr?: number;
    servers_c?: number;
    patience_threshold_hrs?: number;
    abandonCost?: number;
    serverCostMonthly?: number;
  };
  bayesian?: {
    metric?: 'ret_b6' | 'adopcion' | 'uplift_ret';
    prior_mean_pct?: number;
    prior_strength_kappa0?: number;
    between_segment_tau_pp?: number;
    field_observed_mean_pct?: number;
    field_sample_n?: number;
  };
  ebitda?: {
    pricingVal?: number;
    retentionVal?: number;
    opexVal?: number;
  };
}

export type DataPackageSourceType =
  | 'preset'
  | 'json_package'
  | 'csv'
  | 'pasted_csv'
  | 'synthetic'
  | 'custom_client';

export interface DataPackageMeta {
  name: string;
  version?: string;
  sourceType: DataPackageSourceType;
  loadedAt: string;
  recordCount?: number;
  modules?: string[];
  fileName?: string;
}

export type ParameterProvenance =
  | 'client_hard'
  | 'open_source'
  | 'system_proposed'
  | 'pending';

export interface ParameterChecklistEntry {
  verified: boolean;
  source: ParameterProvenance;
}

export interface ClientDatasetProfile {
  id: string;
  clientName: string;
  industry: IndustryKey;
  industryLabel: LocalizedText;
  dataSourceTag: LocalizedText;
  currency: 'USD' | 'CLP';
  activeUsers: number;
  annualArpuUsd: number;
  baseRetentionPct: number;
  baseMarginPct: number;
  exitMultiple: number;
  volatilityPct: number;
  criticalWindowLabel: LocalizedText;
  hazardPeaks: number[]; // 12-month survival curve starting 100%
  cohortMatrix: number[][]; // 6 cohorts x 6 periods
  segments: ClientSegment[];
  benefits: BenefitLever[];
  markovMatrix: number[][]; // 4x4: [Active, AtRisk, RetainedPromoter, Churned]
  monteCarlo: MonteCarloConfig;
  importedModels?: ImportedModelOverrides;
  activePackage?: DataPackageMeta;
  parameterChecklist?: Record<string, ParameterChecklistEntry>;
}

export interface SyntheticRecord {
  recordId: string;
  segment: string;
  area?: string;
  carreraId?: string;
  carrera?: string;
  nivel?: string;
  modalidad?: string;
  duracionBimestres?: number;
  duracionAnos?: number;
  arancelAnualPromedioClp?: number;
  tenureMonths: number;
  monthlySpendUsd: number;
  engagementIdx: number;
  belongingIdx: number;
  benefitAdoption: number;
  churnRiskPct: number;
  status: 'Active' | 'At Risk' | 'Promoter' | 'Churned';
}

export const clientPresets: ClientDatasetProfile[] = [
  {
    id: 'iplacex-edu',
    clientName: 'IPLACEX · Sistema de Beneficios Estudiantiles (Iniciativa I09)',
    industry: 'education',
    industryLabel: { es: 'Educación Superior Online / IP', en: 'Online Higher Education' },
    dataSourceTag: {
      es: 'PDEI 2027–2030 · ESCENARIO B (B2B2C $0) · CALIBRACIÓN PRE-FOCUS GROUP (20-DIC-2026)',
      en: 'PDEI 2027–2030 · SCENARIO B (B2B2C $0) · PRE-FOCUS GROUP CALIBRATION',
    },
    currency: 'CLP',
    activeUsers: 52137,
    annualArpuUsd: 1850,
    baseRetentionPct: 74.3,
    baseMarginPct: 24.0,
    exitMultiple: 10.5,
    volatilityPct: 14.0,
    criticalWindowLabel: {
      es: 'Ventana Crítica: Bimestres 2–4 (primer año)',
      en: 'Critical Window: Terms 2–4 (first year)',
    },
    hazardPeaks: [100, 94, 88, 83, 79, 76.5, 75, 74.8, 74.5, 74.4, 74.3, 74.3],
    cohortMatrix: [
      [100, 89, 82, 77, 75, 74.3],
      [100, 90, 83, 78, 75.5, 74.6],
      [100, 91, 84, 79, 76.2, 75.0],
      [100, 91.5, 85, 80.5, 77.2, 75.5],
      [100, 92.4, 86.2, 81.8, 78.4, 76.8],
      [100, 93.1, 87.5, 83.0, 79.8, 78.0],
    ],
    monteCarlo: {
      matricula: 52137,
      crecMat: 2.7,
      retBase: 74.3,
      retVol: 1.8,
      actMedia: 40.0,
      actVol: 8.5,
      liftMedia: 3.0,
      liftVol: 1.2,
      arancelM: 1.65,
      capexM: 45,
      opexM: 25,
      wacc: 9.5,
      targetRetPct: 76.0,
      unitLabel: 'alumnos',
      currencyUnit: '$M CLP',
      horizonLabels: ['T0 (2026)', '2027 (PILOTO/O1)', '2028 (OLA 2)', '2029 (OLA 3)', '2030 (META PDEI)'],
      horizonShort: ['T0 (2026)', '2027 (O1)', '2028 (O2)', '2029 (O3)', '2030 (PDEI)'],
      programBadge: {
        es: 'META PDEI 2030: RETENCIÓN ≥ 76.0%',
        en: 'PDEI 2030 TARGET: RETENTION ≥ 76.0%',
      },
    },
    segments: [
      {
        id: 'seg-1',
        name: { es: 'Trabajador Full-Time Nocturno', en: 'Full-Time Night Worker' },
        sharePct: 42,
        arpuAnnual: 1980,
        baseChurnPct: 28,
        belongingScore: 54,
        priceSensitivity: 58,
        engagementScore: 68,
        primaryDriver: {
          es: 'Falta de tiempo, carga laboral y fricción en evaluación asincrónica',
          en: 'Time poverty, work shifts & async assessment friction',
        },
        surveyProbe: {
          es: 'Focus Group: ¿Qué horario y formato de tutoría reduce su estrés semanal?',
          en: 'Focus Group: Which tutoring format reduces weekly study friction?',
        },
      },
      {
        id: 'seg-2',
        name: { es: 'Reconversión Laboral 30+', en: 'Career Switcher 30+' },
        sharePct: 26,
        arpuAnnual: 2150,
        baseChurnPct: 21,
        belongingScore: 66,
        priceSensitivity: 44,
        engagementScore: 81,
        primaryDriver: {
          es: 'Retorno laboral rápido, certificaciones modulares y red de empleabilidad',
          en: 'Fast job ROI, micro-credentials & employer placement network',
        },
        surveyProbe: {
          es: 'Encuesta: Valoración de bolsa laboral activa desde el semestre 2',
          en: 'Survey: Willingness to persist with early job-placement access',
        },
      },
      {
        id: 'seg-3',
        name: { es: 'Joven Técnico Digital', en: 'Digital-Native Tech Youth' },
        sharePct: 20,
        arpuAnnual: 1750,
        baseChurnPct: 25,
        belongingScore: 48,
        priceSensitivity: 72,
        engagementScore: 62,
        primaryDriver: {
          es: 'Sentido de comunidad, beneficios lifestyle cotidianos y gamificación',
          en: 'Peer community belonging, everyday lifestyle perks & gamification',
        },
        surveyProbe: {
          es: 'Focus Group: ¿Qué alianzas (transporte, conectividad, salud) usan semanalmente?',
          en: 'Focus Group: Which daily partner perks drive weekly app habit?',
        },
      },
      {
        id: 'seg-4',
        name: { es: 'Financiamiento Sensible / Cuotas', en: 'Price-Sensitive / Installment' },
        sharePct: 12,
        arpuAnnual: 1520,
        baseChurnPct: 39,
        belongingScore: 51,
        priceSensitivity: 91,
        engagementScore: 59,
        primaryDriver: {
          es: 'Morosidad temporal, imprevistos de ingreso y miedo a deuda acumulada',
          en: 'Temporary delinquency, income shocks & debt anxiety',
        },
        surveyProbe: {
          es: 'Encuesta: Elasticidad ante pausa flexible de cuota sin recargo',
          en: 'Survey: Retention lift from penalty-free installment deferral',
        },
      },
    ],
    benefits: [
      {
        id: 'ben-tutor',
        name: { es: 'Tutoría Adaptativa & Acompañamiento 24/7', en: '24/7 Adaptive Tutoring & Coaching' },
        category: { es: 'Retención Académica', en: 'Academic Retention' },
        costPerUserMonthly: 4.5,
        retentionLiftPts: 4.2,
        enrollmentLiftPts: 2.1,
        churnReductionPts: 4.5,
        belongingLiftPts: 8,
        defaultActive: true,
      },
      {
        id: 'ben-flex',
        name: { es: 'Cuota Flexible + Seguro Continuidad Laboral', en: 'Flexible Billing + Job-Loss Shield' },
        category: { es: 'Alivio Financiero', en: 'Financial Shield' },
        costPerUserMonthly: 3.8,
        retentionLiftPts: 3.6,
        enrollmentLiftPts: 4.8,
        churnReductionPts: 4.1,
        belongingLiftPts: 6,
        defaultActive: true,
      },
      {
        id: 'ben-jobs',
        name: { es: 'Red Empleabilidad & Micro-Credenciales Industria', en: 'Employer Network & Micro-Credentials' },
        category: { es: 'Propuesta de Valor', en: 'Career Value' },
        costPerUserMonthly: 2.9,
        retentionLiftPts: 2.8,
        enrollmentLiftPts: 5.5,
        churnReductionPts: 2.6,
        belongingLiftPts: 11,
        defaultActive: true,
      },
      {
        id: 'ben-club',
        name: { es: 'Club Beneficios Cotidianos (Metro, Salud, Conectividad)', en: 'Daily Perks Club (Transit, Health, Data)' },
        category: { es: 'Frecuencia & Pertenencia', en: 'Daily Habit & Perks' },
        costPerUserMonthly: 5.2,
        retentionLiftPts: 2.4,
        enrollmentLiftPts: 3.9,
        churnReductionPts: 2.2,
        belongingLiftPts: 14,
        defaultActive: false,
      },
      {
        id: 'ben-comm',
        name: { es: 'Comunidad Campus Digital, Mentorías Pares & Eventos', en: 'Digital Campus Community & Peer Mentors' },
        category: { es: 'Identidad & Pertenencia', en: 'Belonging & Identity' },
        costPerUserMonthly: 1.8,
        retentionLiftPts: 2.1,
        enrollmentLiftPts: 1.8,
        churnReductionPts: 2.0,
        belongingLiftPts: 15,
        defaultActive: true,
      },
      {
        id: 'ben-merit',
        name: { es: 'Beca Progreso Continuo (Descuento Semestre 3+)', en: 'Progress Loyalty Grant (Term 3+ Discount)' },
        category: { es: 'Lealtad & Matrícula', en: 'Loyalty & Re-Enrollment' },
        costPerUserMonthly: 6.4,
        retentionLiftPts: 4.9,
        enrollmentLiftPts: 3.2,
        churnReductionPts: 4.8,
        belongingLiftPts: 9,
        defaultActive: false,
      },
    ],
    markovMatrix: [
      [0.78, 0.14, 0.05, 0.03],
      [0.24, 0.44, 0.04, 0.28],
      [0.12, 0.04, 0.82, 0.02],
      [0.02, 0.01, 0.00, 0.97],
    ],
  },
  {
    id: 'metro-fin',
    clientName: 'METRO / RED FINANCIERA — Ecosistema Pagos & Movilidad',
    industry: 'metro_finance',
    industryLabel: { es: 'Metro & Servicios Financieros', en: 'Transit & Financial Services' },
    dataSourceTag: {
      es: 'TELEMETRÍA TRANSACCIONAL + SUPUESTOS TARJETA PREPAGO',
      en: 'TRANSACTION TELEMETRY + PREPAID ASSUMPTIONS',
    },
    currency: 'USD',
    activeUsers: 420000,
    annualArpuUsd: 96,
    baseRetentionPct: 81.0,
    baseMarginPct: 31.0,
    exitMultiple: 12.5,
    volatilityPct: 11.5,
    criticalWindowLabel: {
      es: 'Ventana Crítica: Días 30–90 post-emisión',
      en: 'Critical Window: Days 30–90 post-issuance',
    },
    hazardPeaks: [100, 96, 91, 88, 86, 84.5, 83.2, 82.4, 81.8, 81.3, 81.1, 81.0],
    cohortMatrix: [
      [100, 91, 86, 83, 82, 81],
      [100, 92, 87, 84, 82.5, 81.5],
      [100, 92.5, 88, 85, 83.2, 82.1],
      [100, 93, 89, 86, 84.5, 83.0],
      [100, 94, 90, 87, 85.4, 84.2],
      [100, 94.5, 91, 88.2, 86.5, 85.0],
    ],
    monteCarlo: {
      matricula: 420000,
      crecMat: 4.2,
      retBase: 81.0,
      retVol: 1.5,
      actMedia: 48.0,
      actVol: 7.0,
      liftMedia: 3.4,
      liftVol: 1.0,
      arancelM: 0.096,
      capexM: 120,
      opexM: 65,
      wacc: 10.0,
      targetRetPct: 83.5,
      unitLabel: 'usuarios',
      currencyUnit: '$K USD',
      horizonLabels: ['T0 (2026)', '2027 (Y1)', '2028 (Y2)', '2029 (Y3)', '2030 (Y4)'],
      horizonShort: ['T0', 'Y1', 'Y2', 'Y3', 'Y4'],
      programBadge: {
        es: 'META ECOSISTEMA: RETENCIÓN ≥ 83.5%',
        en: 'ECOSYSTEM TARGET: RETENTION ≥ 83.5%',
      },
    },
    segments: [
      {
        id: 'mf-1',
        name: { es: 'Viajero Diario Recurrente', en: 'Daily Commuter' },
        sharePct: 48,
        arpuAnnual: 118,
        baseChurnPct: 14,
        belongingScore: 68,
        priceSensitivity: 62,
        engagementScore: 89,
        primaryDriver: {
          es: 'Carga automática, ahorro en tarifa integrada y velocidad de acceso',
          en: 'Auto top-up, integrated fare rebates & tap speed',
        },
        surveyProbe: {
          es: 'Encuesta: Adopción de cashback en comercios de estación',
          en: 'Survey: Adoption of station-retail cashback',
        },
      },
      {
        id: 'mf-2',
        name: { es: 'Usuario Financiero Digital', en: 'Digital Wallet User' },
        sharePct: 29,
        arpuAnnual: 135,
        baseChurnPct: 21,
        belongingScore: 59,
        priceSensitivity: 48,
        engagementScore: 76,
        primaryDriver: {
          es: 'Cashback QR, transferencias sin costo y micro-crédito inmediato',
          en: 'QR cashback, zero-fee transfers & instant micro-credit',
        },
        surveyProbe: {
          es: 'Focus Group: Fricción en onboarding biométrico',
          en: 'Focus Group: Biometric onboarding friction',
        },
      },
      {
        id: 'mf-3',
        name: { es: 'Usuario Ocasional / Fin de Semana', en: 'Weekend / Occasional Rider' },
        sharePct: 23,
        arpuAnnual: 42,
        baseChurnPct: 33,
        belongingScore: 41,
        priceSensitivity: 79,
        engagementScore: 43,
        primaryDriver: {
          es: 'Alianzas culturales/gastronómicas y descuentos fuera de hora punta',
          en: 'Off-peak fare promos & leisure partner perks',
        },
        surveyProbe: {
          es: 'Encuesta: Incentivo mínimo para activar carga recurrente',
          en: 'Survey: Threshold incentive for recurring wallet reload',
        },
      },
    ],
    benefits: [
      {
        id: 'mf-b1',
        name: { es: 'Cashback 5% Comercios & Farmacias en Estación', en: '5% Station Retail & Pharmacy Cashback' },
        category: { es: 'Frecuencia', en: 'Frequency' },
        costPerUserMonthly: 1.4,
        retentionLiftPts: 3.4,
        enrollmentLiftPts: 4.1,
        churnReductionPts: 3.2,
        belongingLiftPts: 10,
        defaultActive: true,
      },
      {
        id: 'mf-b2',
        name: { es: 'Viaje Gratis cada 20 Trayectos (Gamificación)', en: 'Free Ride Every 20 Trips' },
        category: { es: 'Lealtad', en: 'Loyalty' },
        costPerUserMonthly: 1.9,
        retentionLiftPts: 4.5,
        enrollmentLiftPts: 5.2,
        churnReductionPts: 4.4,
        belongingLiftPts: 13,
        defaultActive: true,
      },
      {
        id: 'mf-b3',
        name: { es: 'Línea Micro-Liquidez Emergencia Sin Interés 15D', en: '15-Day Zero-Interest Micro-Buffer' },
        category: { es: 'Fintech', en: 'Fintech' },
        costPerUserMonthly: 1.1,
        retentionLiftPts: 3.1,
        enrollmentLiftPts: 3.6,
        churnReductionPts: 3.0,
        belongingLiftPts: 9,
        defaultActive: false,
      },
    ],
    markovMatrix: [
      [0.82, 0.11, 0.05, 0.02],
      [0.28, 0.45, 0.05, 0.22],
      [0.10, 0.03, 0.85, 0.02],
      [0.03, 0.02, 0.00, 0.95],
    ],
  },
  {
    id: 'airport-retail',
    clientName: 'AEROPUERTO HUB — Concesión Retail, Parking & Fast-Pass',
    industry: 'airport',
    industryLabel: { es: 'Aeropuertos & Travel Retail', en: 'Airports & Travel Retail' },
    dataSourceTag: {
      es: 'FLUJOS PASAJEROS + CONVERSIÓN DUTY-FREE',
      en: 'PASSENGER FLOW + DUTY-FREE CONVERSION',
    },
    currency: 'USD',
    activeUsers: 185000,
    annualArpuUsd: 164,
    baseRetentionPct: 76.0,
    baseMarginPct: 28.0,
    exitMultiple: 13.0,
    volatilityPct: 16.5,
    criticalWindowLabel: {
      es: 'Ventana Crítica: Dwell time < 45 min pre-embarque',
      en: 'Critical Window: Dwell time < 45 min pre-boarding',
    },
    hazardPeaks: [100, 95, 90, 86, 83, 81, 79, 78, 77, 76.5, 76.1, 76.0],
    cohortMatrix: [
      [100, 88, 82, 79, 77, 76],
      [100, 89, 83, 80, 78, 76.8],
      [100, 90, 84, 81, 79, 77.5],
      [100, 91, 85, 82, 80, 78.6],
      [100, 92, 86, 83, 81, 79.4],
      [100, 92.5, 87, 84, 82, 80.2],
    ],
    monteCarlo: {
      matricula: 185000,
      crecMat: 5.5,
      retBase: 76.0,
      retVol: 2.2,
      actMedia: 35.0,
      actVol: 8.0,
      liftMedia: 3.8,
      liftVol: 1.3,
      arancelM: 0.164,
      capexM: 85,
      opexM: 38,
      wacc: 10.5,
      targetRetPct: 78.5,
      unitLabel: 'pasajeros',
      currencyUnit: '$K USD',
      horizonLabels: ['T0 (2026)', '2027 (Y1)', '2028 (Y2)', '2029 (Y3)', '2030 (Y4)'],
      horizonShort: ['T0', 'Y1', 'Y2', 'Y3', 'Y4'],
      programBadge: {
        es: 'META CONCESIÓN: RETENCIÓN ≥ 78.5%',
        en: 'CONCESSION TARGET: RETENTION ≥ 78.5%',
      },
    },
    segments: [
      {
        id: 'air-1',
        name: { es: 'Viajero Corporativo Frecuente', en: 'Frequent Corporate Flyer' },
        sharePct: 38,
        arpuAnnual: 290,
        baseChurnPct: 16,
        belongingScore: 71,
        priceSensitivity: 31,
        engagementScore: 84,
        primaryDriver: {
          es: 'Fast-Track seguridad, valet parking y lounge work-pod',
          en: 'Security Fast-Track, valet parking & work-pod access',
        },
        surveyProbe: {
          es: 'Encuesta: Disposición a pagar membresía anual multi-aeropuerto',
          en: 'Survey: Willingness to pay for annual Fast-Pass bundle',
        },
      },
      {
        id: 'air-2',
        name: { es: 'Turista Vacacional / Familia', en: 'Leisure & Family Traveler' },
        sharePct: 44,
        arpuAnnual: 112,
        baseChurnPct: 27,
        belongingScore: 52,
        priceSensitivity: 68,
        engagementScore: 61,
        primaryDriver: {
          es: 'Pre-compra Duty Free con retiro en puerta y combos F&B',
          en: 'Gate-delivery Duty-Free pre-order & F&B bundles',
        },
        surveyProbe: {
          es: 'Focus Group: Fricción en filas de estacionamiento y F&B',
          en: 'Focus Group: Parking & dining queue abandonment',
        },
      },
      {
        id: 'air-3',
        name: { es: 'Pasajero en Conexión Internacional', en: 'International Transit Hub' },
        sharePct: 18,
        arpuAnnual: 84,
        baseChurnPct: 34,
        belongingScore: 40,
        priceSensitivity: 55,
        engagementScore: 49,
        primaryDriver: {
          es: 'Vouchers digitales por escala > 2h y Wi-Fi alta velocidad',
          en: 'Layover >2h digital vouchers & high-speed Wi-Fi',
        },
        surveyProbe: {
          es: 'Encuesta: Conversión vía push geolocalizado en terminal',
          en: 'Survey: Geo-fenced push conversion at arrival gate',
        },
      },
    ],
    benefits: [
      {
        id: 'air-b1',
        name: { es: 'Fast-Track + Reserva Parking Dinámico App', en: 'Fast-Track + Dynamic App Parking' },
        category: { es: 'Tiempo & Fricción', en: 'Speed & Access' },
        costPerUserMonthly: 3.1,
        retentionLiftPts: 4.1,
        enrollmentLiftPts: 4.9,
        churnReductionPts: 3.8,
        belongingLiftPts: 11,
        defaultActive: true,
      },
      {
        id: 'air-b2',
        name: { es: 'Click & Collect Duty-Free en Puerta de Embarque', en: 'Gate Click & Collect Duty-Free' },
        category: { es: 'Conversión Retail', en: 'Retail Conversion' },
        costPerUserMonthly: 2.2,
        retentionLiftPts: 2.9,
        enrollmentLiftPts: 6.1,
        churnReductionPts: 2.5,
        belongingLiftPts: 8,
        defaultActive: true,
      },
      {
        id: 'air-b3',
        name: { es: 'Club Embajador Aeropuerto (Millas + Lounge)', en: 'Airport Ambassador Club' },
        category: { es: 'Lealtad', en: 'Loyalty' },
        costPerUserMonthly: 4.6,
        retentionLiftPts: 3.8,
        enrollmentLiftPts: 3.4,
        churnReductionPts: 3.9,
        belongingLiftPts: 14,
        defaultActive: false,
      },
    ],
    markovMatrix: [
      [0.77, 0.14, 0.06, 0.03],
      [0.25, 0.46, 0.05, 0.24],
      [0.14, 0.04, 0.80, 0.02],
      [0.04, 0.02, 0.00, 0.94],
    ],
  },
  {
    id: 'health-inst',
    clientName: 'RED DE SALUD — Planes Preventivos & Fidelización Pacientes',
    industry: 'health',
    industryLabel: { es: 'Instituciones de Salud', en: 'Healthcare Institutions' },
    dataSourceTag: {
      es: 'ADHERENCIA CLÍNICA + PLANES AMBULATORIOS',
      en: 'CLINICAL ADHERENCE + OUTPATIENT PLANS',
    },
    currency: 'USD',
    activeUsers: 94000,
    annualArpuUsd: 680,
    baseRetentionPct: 84.0,
    baseMarginPct: 19.5,
    exitMultiple: 11.0,
    volatilityPct: 9.5,
    criticalWindowLabel: {
      es: 'Ventana Crítica: Meses 4–7 sin uso preventivo',
      en: 'Critical Window: Months 4–7 zero preventive use',
    },
    hazardPeaks: [100, 97, 94, 91, 88.5, 87, 86, 85.2, 84.8, 84.4, 84.1, 84.0],
    cohortMatrix: [
      [100, 94, 90, 87, 85, 84],
      [100, 94.5, 91, 88, 86, 84.8],
      [100, 95, 91.5, 88.8, 86.5, 85.4],
      [100, 95.5, 92, 89.5, 87.2, 86.1],
      [100, 96, 92.8, 90.1, 88, 87.0],
      [100, 96.4, 93.2, 90.8, 88.8, 87.8],
    ],
    monteCarlo: {
      matricula: 94000,
      crecMat: 3.5,
      retBase: 84.0,
      retVol: 1.2,
      actMedia: 52.0,
      actVol: 6.5,
      liftMedia: 3.2,
      liftVol: 0.9,
      arancelM: 0.68,
      capexM: 60,
      opexM: 30,
      wacc: 9.0,
      targetRetPct: 86.0,
      unitLabel: 'afiliados',
      currencyUnit: '$K USD',
      horizonLabels: ['T0 (2026)', '2027 (Y1)', '2028 (Y2)', '2029 (Y3)', '2030 (Y4)'],
      horizonShort: ['T0', 'Y1', 'Y2', 'Y3', 'Y4'],
      programBadge: {
        es: 'META SALUD PREVENTIVA: RETENCIÓN ≥ 86.0%',
        en: 'PREVENTIVE CARE TARGET: RETENTION ≥ 86.0%',
      },
    },
    segments: [
      {
        id: 'hl-1',
        name: { es: 'Grupo Familiar Preventivo', en: 'Preventive Family Plan' },
        sharePct: 45,
        arpuAnnual: 820,
        baseChurnPct: 12,
        belongingScore: 74,
        priceSensitivity: 49,
        engagementScore: 82,
        primaryDriver: {
          es: 'Telemedicina pediátrica 24/7 y copago $0 en exámenes anuales',
          en: '24/7 pediatric telehealth & zero-copay annual checkups',
        },
        surveyProbe: {
          es: 'Encuesta: Valoración de chequeo preventivo incluido en renovación',
          en: 'Survey: Renewal lift from bundled annual preventive panel',
        },
      },
      {
        id: 'hl-2',
        name: { es: 'Paciente Crónico Seguimiento', en: 'Chronic Care Management' },
        sharePct: 28,
        arpuAnnual: 740,
        baseChurnPct: 15,
        belongingScore: 79,
        priceSensitivity: 42,
        engagementScore: 88,
        primaryDriver: {
          es: 'Despacho farmacia domiciliario y continuidad con médico tratante',
          en: 'Home pharmacy delivery & continuous specialist care',
        },
        surveyProbe: {
          es: 'Focus Group: Adherencia cuando existe recordatorio proactivo',
          en: 'Focus Group: Adherence under proactive nurse navigation',
        },
      },
      {
        id: 'hl-3',
        name: { es: 'Joven Profesional Plan Base', en: 'Young Professional Base' },
        sharePct: 27,
        arpuAnnual: 410,
        baseChurnPct: 26,
        belongingScore: 46,
        priceSensitivity: 76,
        engagementScore: 52,
        primaryDriver: {
          es: 'Salud mental digital, bienestar deportivo y reembolso instantáneo',
          en: 'Digital mental wellness, sports physio & instant claims',
        },
        surveyProbe: {
          es: 'Encuesta: Uso de teleconsulta psicológica y nutricional',
          en: 'Survey: Demand for mental health & nutrition telehealth',
        },
      },
    ],
    benefits: [
      {
        id: 'hl-b1',
        name: { es: 'Telemedicina Triaje <10 min & Salud Mental', en: '<10m Telehealth Triage & Mental Care' },
        category: { es: 'Acceso Inmediato', en: 'Instant Access' },
        costPerUserMonthly: 3.4,
        retentionLiftPts: 3.8,
        enrollmentLiftPts: 4.5,
        churnReductionPts: 3.5,
        belongingLiftPts: 12,
        defaultActive: true,
      },
      {
        id: 'hl-b2',
        name: { es: 'Farmacia Domicilio & Chequeo Preventivo Anual', en: 'Home Rx Delivery & Annual Checkup' },
        category: { es: 'Adherencia', en: 'Adherence' },
        costPerUserMonthly: 4.2,
        retentionLiftPts: 4.4,
        enrollmentLiftPts: 3.8,
        churnReductionPts: 4.1,
        belongingLiftPts: 14,
        defaultActive: true,
      },
    ],
    markovMatrix: [
      [0.85, 0.09, 0.04, 0.02],
      [0.31, 0.44, 0.05, 0.20],
      [0.12, 0.03, 0.84, 0.01],
      [0.02, 0.01, 0.00, 0.97],
    ],
  },
  {
    id: 'gym-launch',
    clientName: 'APERTURA GIMNASIO — Preventa, Capacidad & Retención Mes 3',
    industry: 'gym',
    industryLabel: { es: 'Fitness & Apertura Gimnasios', en: 'Fitness & Gym Launch' },
    dataSourceTag: {
      es: 'MODELO PREVENTA + CURVA DESERCIÓN MES 3–6',
      en: 'PRE-SALE MODEL + MONTH 3–6 CHURN CURVE',
    },
    currency: 'USD',
    activeUsers: 2400,
    annualArpuUsd: 780,
    baseRetentionPct: 64.0,
    baseMarginPct: 29.0,
    exitMultiple: 8.5,
    volatilityPct: 18.0,
    criticalWindowLabel: {
      es: 'Ventana Crítica: Semanas 6–14 (caída de hábito inicial)',
      en: 'Critical Window: Weeks 6–14 (habit drop-off)',
    },
    hazardPeaks: [100, 93, 84, 76, 71, 68, 66.5, 65.5, 64.8, 64.4, 64.1, 64.0],
    cohortMatrix: [
      [100, 84, 74, 68, 65, 64],
      [100, 85, 75, 69, 66, 65],
      [100, 86, 77, 71, 68, 66.5],
      [100, 88, 79, 73, 70, 68.5],
      [100, 89, 81, 75, 72, 70.2],
      [100, 90, 82, 76.5, 73.5, 72.0],
    ],
    monteCarlo: {
      matricula: 2400,
      crecMat: 8.0,
      retBase: 64.0,
      retVol: 3.1,
      actMedia: 55.0,
      actVol: 9.0,
      liftMedia: 5.5,
      liftVol: 1.8,
      arancelM: 0.78,
      capexM: 18,
      opexM: 8,
      wacc: 11.5,
      targetRetPct: 70.0,
      unitLabel: 'socios',
      currencyUnit: '$K USD',
      horizonLabels: ['T0 (Apertura)', '2027 (Y1)', '2028 (Y2)', '2029 (Y3)', '2030 (Y4)'],
      horizonShort: ['T0', 'Y1', 'Y2', 'Y3', 'Y4'],
      programBadge: {
        es: 'META FITNESS: RETENCIÓN ≥ 70.0%',
        en: 'FITNESS TARGET: RETENTION ≥ 70.0%',
      },
    },
    segments: [
      {
        id: 'gym-1',
        name: { es: 'Socio Fundador Preventa Anual', en: 'Founding Pre-Sale Annual Member' },
        sharePct: 35,
        arpuAnnual: 890,
        baseChurnPct: 19,
        belongingScore: 76,
        priceSensitivity: 38,
        engagementScore: 84,
        primaryDriver: {
          es: 'Tarifa congelada vitalicia, evaluación InBody y comunidad fundadora',
          en: 'Locked-in founder rate, InBody tracking & VIP community',
        },
        surveyProbe: {
          es: 'Encuesta: Conversión a plan 12M con 2 sesiones PT incluidas',
          en: 'Survey: 12M plan lock-in with 2 complimentary PT sessions',
        },
      },
      {
        id: 'gym-2',
        name: { es: 'Suscriptor Mensual Post-Apertura', en: 'Monthly Flex Member' },
        sharePct: 47,
        arpuAnnual: 660,
        baseChurnPct: 44,
        belongingScore: 44,
        priceSensitivity: 71,
        engagementScore: 53,
        primaryDriver: {
          es: 'Clases grupales con reserva, tracking de progreso y buddy-pass',
          en: 'Group class booking, progress tracking & buddy passes',
        },
        surveyProbe: {
          es: 'Focus Group: Motivo principal de pausa después del mes 2',
          en: 'Focus Group: Top reason for cancelling after month 2',
        },
      },
      {
        id: 'gym-3',
        name: { es: 'Convenio Corporativo Empresas', en: 'Corporate Wellness Pass' },
        sharePct: 18,
        arpuAnnual: 740,
        baseChurnPct: 28,
        belongingScore: 58,
        priceSensitivity: 50,
        engagementScore: 67,
        primaryDriver: {
          es: 'Acceso en horarios valle (10:00–16:00) y pausas activas',
          en: 'Off-peak access (10am–4pm) & team wellness challenges',
        },
        surveyProbe: {
          es: 'Encuesta: Retención cuando empresa co-financia 50%',
          en: 'Survey: Retention under 50% employer subsidy',
        },
      },
    ],
    benefits: [
      {
        id: 'gym-b1',
        name: { es: 'Onboarding 90 Días + Evaluación Biomecánica', en: '90-Day Onboarding + Biometric Check' },
        category: { es: 'Hábito Temprano', en: 'Early Habit' },
        costPerUserMonthly: 4.0,
        retentionLiftPts: 6.2,
        enrollmentLiftPts: 4.5,
        churnReductionPts: 6.5,
        belongingLiftPts: 13,
        defaultActive: true,
      },
      {
        id: 'gym-b2',
        name: { es: 'Buddy Pass Mensual + Retos por Equipo', en: 'Monthly Buddy Pass + Team Challenges' },
        category: { es: 'Referidos & Comunidad', en: 'Referrals & Belonging' },
        costPerUserMonthly: 2.5,
        retentionLiftPts: 4.8,
        enrollmentLiftPts: 7.4,
        churnReductionPts: 4.4,
        belongingLiftPts: 16,
        defaultActive: true,
      },
    ],
    markovMatrix: [
      [0.72, 0.18, 0.06, 0.04],
      [0.20, 0.40, 0.05, 0.35],
      [0.14, 0.05, 0.79, 0.02],
      [0.03, 0.02, 0.00, 0.95],
    ],
  },
  {
    id: 'sports-club',
    clientName: 'CLUB DEPORTIVO — Programa Beneficios Socios & Abonados',
    industry: 'sports_club',
    industryLabel: { es: 'Clubes Deportivos & Entretenimiento', en: 'Sports Clubs & Fan Loyalty' },
    dataSourceTag: {
      es: 'SOCIOS ACTIVOS + RENOVACIÓN ABONOS + MERCHANDISING',
      en: 'ACTIVE MEMBERS + SEASON RENEWAL + MERCH',
    },
    currency: 'USD',
    activeUsers: 52000,
    annualArpuUsd: 240,
    baseRetentionPct: 79.0,
    baseMarginPct: 26.0,
    exitMultiple: 10.0,
    volatilityPct: 15.0,
    criticalWindowLabel: {
      es: 'Ventana Crítica: Post-temporada / baja deportiva',
      en: 'Critical Window: Off-season renewal window',
    },
    hazardPeaks: [100, 96, 92, 88, 85, 83, 81.5, 80.5, 79.8, 79.4, 79.1, 79.0],
    cohortMatrix: [
      [100, 90, 85, 82, 80, 79],
      [100, 91, 86, 83, 81, 80],
      [100, 91.5, 87, 84, 82, 81],
      [100, 92, 88, 85, 83, 82],
      [100, 93, 89, 86, 84, 83],
      [100, 93.8, 90, 87, 85, 84],
    ],
    monteCarlo: {
      matricula: 52000,
      crecMat: 4.5,
      retBase: 79.0,
      retVol: 1.9,
      actMedia: 44.0,
      actVol: 8.0,
      liftMedia: 4.1,
      liftVol: 1.3,
      arancelM: 0.24,
      capexM: 32,
      opexM: 16,
      wacc: 10.0,
      targetRetPct: 81.5,
      unitLabel: 'socios',
      currencyUnit: '$K USD',
      horizonLabels: ['T0 (2026)', '2027 (Y1)', '2028 (Y2)', '2029 (Y3)', '2030 (Y4)'],
      horizonShort: ['T0', 'Y1', 'Y2', 'Y3', 'Y4'],
      programBadge: {
        es: 'META CLUB: RETENCIÓN ≥ 81.5%',
        en: 'CLUB TARGET: RETENTION ≥ 81.5%',
      },
    },
    segments: [
      {
        id: 'sc-1',
        name: { es: 'Abonado Histórico Estadio/Sede', en: 'Legacy Season Ticket Holder' },
        sharePct: 36,
        arpuAnnual: 410,
        baseChurnPct: 11,
        belongingScore: 91,
        priceSensitivity: 34,
        engagementScore: 90,
        primaryDriver: {
          es: 'Prioridad de asiento, experiencias backstage y reconocimiento antigüedad',
          en: 'Seat priority, backstage access & tenure recognition',
        },
        surveyProbe: {
          es: 'Encuesta: Valoración de reventa oficial de asiento en partidos no asistidos',
          en: 'Survey: Adoption of official seat-resale credit',
        },
      },
      {
        id: 'sc-2',
        name: { es: 'Socio Digital / Hincha Federal', en: 'Digital & Remote Supporter' },
        sharePct: 44,
        arpuAnnual: 120,
        baseChurnPct: 28,
        belongingScore: 67,
        priceSensitivity: 69,
        engagementScore: 64,
        primaryDriver: {
          es: 'Red de descuentos cotidianos (combustibles, retail), streaming y sorteos',
          en: 'Everyday retail/fuel partner club, exclusive content & raffles',
        },
        surveyProbe: {
          es: 'Focus Group: ¿Con qué ahorro mensual la cuota se paga sola?',
          en: 'Focus Group: Monthly partner savings that make fee net-positive',
        },
      },
      {
        id: 'sc-3',
        name: { es: 'Socio Familiar / Rama Deportiva', en: 'Family & Youth Academy Member' },
        sharePct: 20,
        arpuAnnual: 210,
        baseChurnPct: 20,
        belongingScore: 78,
        priceSensitivity: 52,
        engagementScore: 76,
        primaryDriver: {
          es: 'Acceso a infraestructura familiar, clínicas juveniles y tienda oficial',
          en: 'Weekend club facilities, youth clinics & merch bundles',
        },
        surveyProbe: {
          es: 'Encuesta: Retención al incluir 2 entradas familiares por semestre',
          en: 'Survey: Renewal lift from bundled family match passes',
        },
      },
    ],
    benefits: [
      {
        id: 'sc-b1',
        name: { es: 'Red Comercios Aliados ("La Cuota Se Paga Sola")', en: 'Partner Savings Network (Net-Zero Fee)' },
        category: { es: 'Retorno Económico', en: 'Economic Value' },
        costPerUserMonthly: 1.9,
        retentionLiftPts: 4.6,
        enrollmentLiftPts: 6.2,
        churnReductionPts: 4.3,
        belongingLiftPts: 11,
        defaultActive: true,
      },
      {
        id: 'sc-b2',
        name: { es: 'Experiencias Exclusivas + Prioridad Entradas + Merch', en: 'VIP Match Access + Merch Credits' },
        category: { es: 'Pertenencia & Identidad', en: 'Identity & Pride' },
        costPerUserMonthly: 2.6,
        retentionLiftPts: 3.9,
        enrollmentLiftPts: 5.4,
        churnReductionPts: 3.5,
        belongingLiftPts: 18,
        defaultActive: true,
      },
    ],
    markovMatrix: [
      [0.79, 0.13, 0.06, 0.02],
      [0.24, 0.47, 0.05, 0.24],
      [0.10, 0.03, 0.86, 0.01],
      [0.04, 0.02, 0.00, 0.94],
    ],
  },
];

export function computeDefaultSampleSize(populationN: number, targetErrorPct = 3): number {
  const N = Math.max(2, Math.round(populationN));
  const e = Math.max(0.5, targetErrorPct) / 100;
  const n0 = (1.96 * 1.96 * 0.25) / (e * e);
  return Math.min(N, Math.ceil(n0 / (1 + (n0 - 1) / N)));
}

export function generateSyntheticDataset(
  profile: ClientDatasetProfile,
  rowCount = computeDefaultSampleSize(profile.activeUsers)
): SyntheticRecord[] {
  const rows: SyntheticRecord[] = [];
  const totalShare = profile.segments.reduce((acc, s) => acc + s.sharePct, 0) || 100;

  for (let i = 0; i < rowCount; i++) {
    // Pick segment deterministically weighted by sharePct + pseudo-random spread
    const target = ((i * 37) % 100) * (totalShare / 100);
    let cum = 0;
    let chosen = profile.segments[0];
    for (const seg of profile.segments) {
      cum += seg.sharePct;
      if (target <= cum) {
        chosen = seg;
        break;
      }
    }

    const jitter = ((i * 19 + 7) % 21) - 10; // -10 to +10
    const riskJitter = ((i * 23 + 11) % 25) - 12; // -12 to +12 independent spread
    const tenure = Math.max(1, Math.min(36, 4 + ((i * 7) % 28)));
    const monthlySpend = Math.max(
      12,
      Math.round((chosen.arpuAnnual / 12) * (1 + jitter * 0.015))
    );
    const engagement = Math.max(15, Math.min(99, chosen.engagementScore + jitter));
    const belonging = Math.max(15, Math.min(99, chosen.belongingScore + Math.round(jitter * 0.8)));
    const benefitAdoption = (i * 13) % 5; // 0 to 4 active perks
    const earlyWindowBoost = tenure <= 6 ? 8 : tenure <= 12 ? 3 : -2;
    const riskRaw =
      chosen.baseChurnPct -
      benefitAdoption * 2.6 +
      (65 - engagement) * 0.28 +
      (60 - belonging) * 0.14 +
      earlyWindowBoost +
      riskJitter;
    const churnRiskPct = Math.max(4, Math.min(89, Math.round(riskRaw)));

    let status: SyntheticRecord['status'] = 'Active';
    if (i % 19 === 18 || churnRiskPct >= 58) status = 'Churned';
    else if (churnRiskPct >= 38) status = 'At Risk';
    else if (belonging >= 72 && engagement >= 75 && churnRiskPct < 25) status = 'Promoter';

    const prog =
      profile.industry === 'education'
        ? IPLACEX_CAREER_CATALOG[(i * 7 + Math.floor(i / IPLACEX_CAREER_CATALOG.length)) % IPLACEX_CAREER_CATALOG.length]
        : undefined;

    rows.push({
      recordId: `${profile.id.slice(0, 3).toUpperCase()}-${String(1001 + i)}`,
      segment: chosen.name.es,
      ...(prog
        ? {
            area: prog.area,
            carreraId: prog.carreraId,
            carrera: prog.carrera,
            nivel:
              prog.nivel === 'Profesional / Ingeniería'
                ? 'Profesional / Ingeniería (4 años)'
                : 'Técnico Nivel Superior (2–2.5 años)',
            modalidad: prog.modalidad,
            duracionBimestres: prog.duracionBimestres,
            duracionAnos: prog.duracionAnos,
            arancelAnualPromedioClp: prog.arancelAnualPromedioClp,
          }
        : {}),
      tenureMonths: tenure,
      monthlySpendUsd: monthlySpend,
      engagementIdx: engagement,
      belongingIdx: belonging,
      benefitAdoption,
      churnRiskPct,
      status,
    });
  }
  return rows;
}

const DEFAULT_CLP_PER_USD = 900;

export function computeArancelFromAnnualArpu(
  annualArpuUsd: number,
  currency: 'USD' | 'CLP',
  currencyUnit: string
): number {
  const safeArpu = Math.max(0, Number.isFinite(annualArpuUsd) ? annualArpuUsd : 0);
  const unitUpper = (currencyUnit || '').toUpperCase();
  if (currency === 'CLP' && unitUpper.includes('M')) {
    return +Math.max(0.05, (safeArpu * DEFAULT_CLP_PER_USD) / 1_000_000).toFixed(2);
  }
  if (unitUpper.includes('K')) {
    return +Math.max(0.02, safeArpu / 1000).toFixed(3);
  }
  if (unitUpper.includes('M')) {
    return +Math.max(0.001, safeArpu / 1_000_000).toFixed(4);
  }
  return +Math.max(0.02, safeArpu / 1000).toFixed(3);
}

export function formatMonteCarloMoney(
  val: number,
  currencyUnit: string,
  isClp: boolean,
  compactAxis = false
): string {
  const unitUpper = (currencyUnit || '').toUpperCase();
  const isThousandsUnit = unitUpper.includes('K') && !unitUpper.includes('M');
  const absVal = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  const locale = isClp ? 'es-CL' : 'en-US';
  const decimals = compactAxis ? 1 : 2;

  if (isThousandsUnit) {
    if (absVal === 0) return '$0K';
    if (absVal >= 1_000_000) {
      return `${sign}$${(absVal / 1_000_000).toFixed(decimals)}B`;
    }
    if (absVal >= 1_000) {
      return `${sign}$${(absVal / 1_000).toFixed(decimals)}M`;
    }
    return `${sign}$${Math.round(absVal).toLocaleString(locale)}K`;
  }

  if (absVal === 0) return '$0M';
  if (absVal >= 1_000) {
    return `${sign}$${(absVal / 1_000).toFixed(decimals)}B`;
  }
  return `${sign}$${Math.round(absVal).toLocaleString(locale)}M`;
}

function escapeCsvCell(value?: string | number | null): string {
  const str = value === undefined || value === null ? '' : String(value);
  if (/[",\r\n;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function parseFiniteNum(raw: string | undefined, fallback: number): number {
  if (raw === undefined) return fallback;
  const cleaned = raw.trim().replace(/,/g, '.');
  if (!cleaned) return fallback;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

function parseOptionalNum(raw: string | undefined): number | undefined {
  if (raw === undefined) return undefined;
  const cleaned = raw.trim().replace(/,/g, '.');
  if (!cleaned) return undefined;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : undefined;
}

function normalizeStatusValue(raw: string | undefined): SyntheticRecord['status'] {
  const low = (raw || '').trim().toLowerCase();
  if (low === 'at risk' || low === 'at_risk' || low === 'en riesgo') return 'At Risk';
  if (low === 'promoter' || low === 'promotor') return 'Promoter';
  if (low === 'churned' || low === 'desertor' || low === 'fuga') return 'Churned';
  return 'Active';
}

export function recordsToCsv(records: SyntheticRecord[]): string {
  const hasAcademic = records.some((r) => r.carrera || r.area);
  if (!hasAcademic) {
    const header =
      'recordId,segment,tenureMonths,monthlySpendUsd,engagementIdx,belongingIdx,benefitAdoption,churnRiskPct,status';
    const lines = records.map((r) =>
      [
        escapeCsvCell(r.recordId),
        escapeCsvCell(r.segment),
        r.tenureMonths,
        r.monthlySpendUsd,
        r.engagementIdx,
        r.belongingIdx,
        r.benefitAdoption,
        r.churnRiskPct,
        escapeCsvCell(r.status),
      ].join(',')
    );
    return [header, ...lines].join('\n');
  }
  const header =
    'recordId,segment,area,carreraId,carrera,nivel,modalidad,duracionBimestres,duracionAnos,arancelAnualPromedioClp,tenureMonths,monthlySpendUsd,engagementIdx,belongingIdx,benefitAdoption,churnRiskPct,status';
  const lines = records.map((r) =>
    [
      escapeCsvCell(r.recordId),
      escapeCsvCell(r.segment),
      escapeCsvCell(r.area),
      escapeCsvCell(r.carreraId),
      escapeCsvCell(r.carrera),
      escapeCsvCell(r.nivel),
      escapeCsvCell(r.modalidad),
      r.duracionBimestres ?? '',
      r.duracionAnos ?? '',
      r.arancelAnualPromedioClp ?? '',
      r.tenureMonths,
      r.monthlySpendUsd,
      r.engagementIdx,
      r.belongingIdx,
      r.benefitAdoption,
      r.churnRiskPct,
      escapeCsvCell(r.status),
    ].join(',')
  );
  return [header, ...lines].join('\n');
}

export function parseCsvToRecords(csvText: string): SyntheticRecord[] {
  const cleanText = csvText.replace(/^\uFEFF/, '');
  const lines = cleanText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headerLine = lines[0];
  const commaCount = (headerLine.match(/,/g) || []).length;
  const semiCount = (headerLine.match(/;/g) || []).length;
  const delimiter = semiCount > commaCount ? ';' : ',';

  const headers = parseCsvLine(headerLine, delimiter).map((h) =>
    h.toLowerCase().replace(/[\s_-]+/g, '')
  );
  const hasKnownHeader =
    headers.includes('recordid') ||
    headers.includes('segment') ||
    headers.includes('segmento') ||
    headers.includes('tenuremonths') ||
    headers.includes('monthlyspendusd') ||
    headers.includes('churnriskpct');
  const hasNamedAcademic =
    headers.includes('carrera') || headers.includes('area') || headers.includes('escuela');

  const parsed: SyntheticRecord[] = [];
  for (let i = 1; i < lines.length; i++) {
    const raw = parseCsvLine(lines[i], delimiter);
    if (raw.length < 7) continue;

    if (hasKnownHeader) {
      const getVal = (keys: string[]) => {
        for (const k of keys) {
          const idx = headers.indexOf(k);
          if (idx >= 0 && raw[idx] !== undefined && raw[idx] !== '') return raw[idx];
        }
        return undefined;
      };
      const rec: SyntheticRecord = {
        recordId: getVal(['recordid', 'id', 'userid', 'studentid']) || `REC-${1000 + i}`,
        segment: getVal(['segment', 'segmento']) || 'General',
        ...(hasNamedAcademic
          ? {
              area: getVal(['area', 'escuela', 'school']),
              carreraId: getVal(['carreraid']),
              carrera: getVal(['carrera', 'program', 'programa']),
              nivel: getVal(['nivel', 'level']),
              modalidad: getVal(['modalidad', 'modality']),
              duracionBimestres: parseOptionalNum(getVal(['duracionbimestres'])),
              duracionAnos: parseOptionalNum(getVal(['duracionanos'])),
              arancelAnualPromedioClp: parseOptionalNum(
                getVal(['arancelanualpromedioclp', 'arancel'])
              ),
            }
          : {}),
        tenureMonths: Math.max(0, Math.round(parseFiniteNum(getVal(['tenuremonths', 'tenure']), 6))),
        monthlySpendUsd: Math.max(
          0,
          parseFiniteNum(getVal(['monthlyspendusd', 'monthlyspend', 'spend', 'arpu']), 100)
        ),
        engagementIdx: Math.max(
          0,
          Math.min(100, parseFiniteNum(getVal(['engagementidx', 'engagement']), 65))
        ),
        belongingIdx: Math.max(
          0,
          Math.min(100, parseFiniteNum(getVal(['belongingidx', 'belonging']), 60))
        ),
        benefitAdoption: Math.max(
          0,
          Math.round(parseFiniteNum(getVal(['benefitadoption', 'adoption']), 0))
        ),
        churnRiskPct: Math.max(
          0,
          Math.min(100, parseFiniteNum(getVal(['churnriskpct', 'churnrisk', 'churn']), 20))
        ),
        status: normalizeStatusValue(getVal(['status', 'estado'])),
      };
      parsed.push(hasNamedAcademic ? enrichRecordAcademicFields(rec) : rec);
    } else {
      parsed.push({
        recordId: raw[0] || `REC-${1000 + i}`,
        segment: raw[1] || 'General',
        tenureMonths: Math.max(0, Math.round(parseFiniteNum(raw[2], 6))),
        monthlySpendUsd: Math.max(0, parseFiniteNum(raw[3], 100)),
        engagementIdx: Math.max(0, Math.min(100, parseFiniteNum(raw[4], 65))),
        belongingIdx: Math.max(0, Math.min(100, parseFiniteNum(raw[5], 60))),
        benefitAdoption: Math.max(0, Math.round(parseFiniteNum(raw[6], 0))),
        churnRiskPct: Math.max(0, Math.min(100, parseFiniteNum(raw[7], 20))),
        status: normalizeStatusValue(raw[8]),
      });
    }
  }
  return parsed;
}

// ==========================================================================
// LEGACY LANDING / RADAR / AGENDA DATA (UPDATED FOR INTERNAL MODE)
// ==========================================================================
export interface AgendaPillar {
  num: string;
  title: LocalizedText;
  desc: LocalizedText;
  deliverable: LocalizedText;
  kpi1: { lbl: LocalizedText; val: string };
  kpi2: { lbl: LocalizedText; val: string };
}

export interface RadarAxis {
  label: LocalizedText;
  val: number;
  isRedline: boolean;
}

export interface RadarProfile {
  company: LocalizedText;
  overall: number;
  delta: string;
  note: LocalizedText;
  axes: RadarAxis[];
  redline: {
    title: LocalizedText;
    score: number;
    desc: LocalizedText;
  };
  recs: LocalizedText[];
  timelineHist: number[];
  timelineProj: number[];
}

export const translations: Record<Language, Record<string, string>> = {
  es: {
    railTag: '46 & 2 // MODELOS ESTOCÁSTICOS',
    brandSub: 'ESTRATEGIA · FINANZAS · DATA',
    navModels: '01. Modelos',
    navData: '02. Datos & Clientes',
    navRadar: '03. Radar',
    navEngine: '04. Motor Neural',
    navCases: '05. Mandatos',
    themeDark: 'Oscuro',
    themeLight: 'Claro',

    heroBadge: 'PLATAFORMA INTERNA DE MODELAMIENTO ESTOCÁSTICO Y VALORACIÓN',
    heroHeadlinePre: 'MODELAMIENTO ',
    heroHeadlineHighlight: 'ESTOCÁSTICO Y ESTRATÉGICO',
    heroHeadlinePost: ' MULTISECTORIAL.',
    heroSub:
      'Suite interna unificada de 46 & 2 para simular Monte Carlo, churn predictivo, cohortes, segmentación, cadenas de Markov y programas de beneficios en educación, transporte, aeropuertos, salud, fitness y clubes.',
    heroBtnPrimary: 'Abrir Suite de Modelos',
    heroBtnSecondary: 'Generar / Cargar Datos',
    kpi1Label: 'EXPANSIÓN MEDIANA DE EBITDA',
    kpi1Delta: '↑ +420 bps vs Benchmark',
    kpi2Label: 'CONFIANZA PREDICTIVA DEL MODELO',
    kpi2Delta: '10,000 Escenarios / Q',
    kpi3Label: 'CLIENTES & PLANTILLAS ACTIVAS',
    kpi3Delta: '6 Industrias Homologadas',

    secDataEyebrow: '02 // MOTOR DE DATOS POR CLIENTE E INDUSTRIA',
    secDataTitlePre: 'GENERADOR Y CARGADOR DE ',
    secDataTitleHighlight: 'DATOS SINTÉTICOS / REALES',
    secDataSub:
      'Selecciona una industria o cliente (ej. Iplacex), ajusta los supuestos base mientras llegan los focus groups y encuestas, genera datos sintéticos o carga tu propio CSV/JSON para alimentar todos los modelos en vivo.',

    secModelsEyebrow: '01 // SUITE HOMOLOGADA DE MODELOS ESTOCÁSTICOS & ANALÍTICA',
    secModelsTitlePre: 'SIETE MOTORES DE ',
    secModelsTitleHighlight: 'DECISIÓN CUANTITATIVA',
    secModelsSub:
      'Todos los modelos comparten una arquitectura visual y matemática común alimentada por el cliente activo. Cambia de modelo o ajusta parámetros sin perder contexto.',

    sec01Eyebrow: '05 // ARQUITECTURA DE CAPACIDADES',
    sec01TitlePre: 'SEIS VECTORES DE ',
    sec01TitleHighlight: 'VENTAJA ASIMÉTRICA',
    sec01Sub:
      'Integramos rigor de banca de inversión con ingeniería de datos en producción. Selecciona cualquier vector para inspeccionar el entregable ejecutivo.',
    blueprintPrefix: 'ENTREGABLE EJECUTIVO // VECTOR ',

    sec02Eyebrow: '03 // TELEMETRÍA ORGANIZACIONAL & FINANCIERA',
    sec02TitlePre: 'RADAR DE SALUD ESTRATÉGICA Y ',
    sec02TitleHighlight: 'ALERTAS REDLINE',
    sec02Sub:
      'Diagnóstico multidimensional que detecta compresión de márgenes, ineficiencia de capital o fricción operativa antes de que impacten el estado de resultados.',
    profFintech: '01. Fintech Scale-Up (Serie C)',
    profRetail: '02. Retail & Logística Omnicanal',
    profInfra: '03. Infraestructura Industrial & Energía',
    radarConfLbl: 'CONFIANZA DEL MODELO',
    radarHorizonLbl: 'HORIZONTE PREDICTIVO',
    radarIndexTitle: 'ÍNDICE ESTRATÉGICO GLOBAL',
    radarDriversTitle: 'DRIVERS CUANTITATIVOS',
    radarRiskBadge: 'RIESGO DETECTADO',
    radarRecTitle: 'PRESCRIPCIONES ALGORÍTMICAS',
    timelineTitle: 'TRAYECTORIA HISTÓRICA VS. PROYECCIÓN ML (14 TRIMESTRES)',
    timelineLegend: '● HISTÓRICO   ┄ PROYECCIÓN 46 & 2',

    sec03Eyebrow: '04 // ARQUITECTURA DE DECISIÓN EN TIEMPO REAL',
    sec03TitlePre: 'EL MOTOR DE INTELIGENCIA ',
    sec03TitleHighlight: '46 & 2',
    sec03Sub:
      'Ingestamos telemetría fragmentada de ERPs, encuestas, SIES/reguladores y cohortes de clientes, procesándola mediante modelos propietarios.',
    sigIn1: 'TELEMETRÍA ERP & LEDGER',
    sigIn2: 'ELASTICIDAD & PRECIOS',
    sigIn3: 'VELOCIDAD DE COHORTES',
    sigIn4: 'ENCUESTAS & FOCUS GROUPS',
    sigIn5: 'COSTO MARGINAL BENEFICIOS',
    sigOut1: 'CLUSTERS & SEGMENTOS',
    sigOut2: 'PRICING & BECAS ÓPTIMAS',
    sigOut3: 'RETENCIÓN & PERTENENCIA',
    sigOut4: 'SIMULACIÓN MONTE CARLO',
    sigOut5: 'ROI PROGRAMA & EV',
    mini1Title: 'TOP VALUE DRIVERS DETECTADOS',
    drv1: 'Arquitectura de Beneficios & Pricing',
    drv2: 'Reducción de Churn Predictivo',
    drv3: 'Automatización OpEx & Onboarding',
    drv4: 'Reasignación CapEx Disciplinada',
    mini2Title: 'TENDENCIA DE ALPHA ACUMULADO',
    mini3Title: 'SÍNTESIS EJECUTIVA AUTOMATIZADA',
    ins1: 'Elasticidad precio-beneficio permite elevar retención +7.8 pts y pertenencia +19 pts con ROI neto positivo.',
    ins2: 'Intervención temprana en ventana crítica (bimestres 2–4) reduce deserción acumulada en 24%.',

    sec04Eyebrow: 'MODELO 07 // BRIDGE FINANCIERO',
    sec04TitlePre: 'SIMULADOR DE ',
    sec04TitleHighlight: 'BRIDGE DE EBITDA',
    sec04TitlePost: ' Y VALORACIÓN (EV)',
    sec04Sub:
      'Modela en tiempo real el impacto compuesto sobre los ingresos base y EBITDA del cliente activo.',
    sld1Label: 'Optimización Dinámica de Precios / Arancel',
    sld1Hint: 'Captura de margen neto vía segmentación algorítmica de elasticidad.',
    sld2Label: 'Expansión de Retención (NDR / Permanencia Lift)',
    sld2Hint: 'Reducción de churn temprano y programa de beneficios guiado por ML.',
    sld3Label: 'Eficiencia & Automatización OpEx',
    sld3Hint: 'Reingeniería de procesos core y asignación inteligente de recursos.',
    simEbitdaLbl: 'EBITDA PROYECTADO (AÑO 3)',
    simEvLbl: 'CREACIÓN DE VALOR (Δ EV)',
    wfTitle: 'PUENTE DE EXPANSIÓN DE EBITDA ($ MILLONES USD)',
    wfMultiple: 'MÚLTIPLO BASE',
    wfFootnote: '* Basado en usuarios activos, ARPU anual y margen del cliente seleccionado.',
    wfCta: 'Resetear Parámetros',

    sec05Eyebrow: '06 // TRACK RECORD & REFERENCIAS INTERNAS',
    sec05TitlePre: 'MANDATOS DE REFERENCIA Y ',
    sec05TitleHighlight: 'BENCHMARKS',
    sec05Sub:
      'Resultados auditables utilizados como línea base para calibrar nuestros modelos en América Latina, Norteamérica y Europa.',
    case1Region: 'SANTIAGO & SÃO PAULO · BANCA & MEDIOS DE PAGO',
    case1Title: 'TRANSFORMACIÓN DE MÁRGENES Y RIESGO CREDITICIO',
    case1Body:
      'Rediseño de motores de originación y pricing ajustado por riesgo mediante gradient boosting sobre 4.2M de clientes.',
    case1M1: 'Expansión NIM',
    case1M2: 'Pérdida Esperada',
    case2Region: 'NEW YORK & CDMX · LOGÍSTICA & RETAIL',
    case2Title: 'TESIS M&A Y OPTIMIZACIÓN DE RED REGIONAL',
    case2Body:
      'Due diligence comercial cuantitativo para adquisición transfronteriza de $380M y gemelo digital de inventarios.',
    case2M1: 'Sinergias Capturadas',
    case2M2: 'Ciclo de Conversión',
    case3Region: 'SANTIAGO & MADRID · EDUCACIÓN & SUSCRIPCIONES',
    case3Title: 'ARQUITECTURA DE BENEFICIOS Y RETENCIÓN COHORTES',
    case3Body:
      'Diseño de programa de beneficios por segmento y alerta temprana de deserción previo a ciclo de matrícula.',
    case3M1: 'Retención 1er Año',
    case3M2: 'Lift Matrícula',

    footerTagline:
      'Suite interna de consultoría cuantitativa en Estrategia Corporativa, Modelos Estocásticos y Ciencia de Datos.',
    footerOfficesTitle: 'PRESENCIA GLOBAL',
    footerPracticeTitle: 'MÓDULOS HOMOLOGADOS',
    prac1: 'Monte Carlo & Valoración Estocástica',
    prac2: 'Churn Predictivo, Cohortes & Markov',
    prac3: 'Segmentación Latente & Survey Modeling',
    prac4: 'Optimizador de Beneficios & Pertenencia',
  },
  en: {
    railTag: '46 & 2 // STOCHASTIC MODELS',
    brandSub: 'STRATEGY · FINANCE · DATA',
    navModels: '01. Models',
    navData: '02. Data & Clients',
    navRadar: '03. Radar',
    navEngine: '04. Neural Engine',
    navCases: '05. Mandates',
    themeDark: 'Dark',
    themeLight: 'Light',

    heroBadge: 'INTERNAL STOCHASTIC MODELING & VALUATION WORKSPACE',
    heroHeadlinePre: 'CROSS-INDUSTRY ',
    heroHeadlineHighlight: 'STOCHASTIC & STRATEGIC',
    heroHeadlinePost: ' MODELING.',
    heroSub:
      'Unified internal 46 & 2 suite to simulate Monte Carlo, predictive churn, cohorts, latent segmentation, Markov chains, and benefit programs across education, transit/finance, airports, healthcare, gyms, and sports clubs.',
    heroBtnPrimary: 'Open Model Suite',
    heroBtnSecondary: 'Generate / Load Data',
    kpi1Label: 'MEDIAN EBITDA EXPANSION',
    kpi1Delta: '↑ +420 bps vs Benchmark',
    kpi2Label: 'MODEL PREDICTIVE CONFIDENCE',
    kpi2Delta: '10,000 Trials / Q',
    kpi3Label: 'ACTIVE CLIENTS & TEMPLATES',
    kpi3Delta: '6 Standardized Industries',

    secDataEyebrow: '02 // CLIENT & INDUSTRY DATA STUDIO',
    secDataTitlePre: 'SYNTHETIC & REAL ',
    secDataTitleHighlight: 'DATASET GENERATOR & LOADER',
    secDataSub:
      'Select an industry or client (e.g. Iplacex), tune baseline assumptions while survey/focus-group data arrives, generate synthetic datasets, or upload your own CSV/JSON to feed every model live.',

    secModelsEyebrow: '01 // HOMOLOGATED STOCHASTIC & ANALYTICAL MODEL SUITE',
    secModelsTitlePre: 'SEVEN QUANTITATIVE ',
    secModelsTitleHighlight: 'DECISION ENGINES',
    secModelsSub:
      'Every model shares a unified visual grammar and mathematical backbone powered by the active client dataset.',

    sec01Eyebrow: '05 // CAPABILITY ARCHITECTURE',
    sec01TitlePre: 'SIX VECTORS OF ',
    sec01TitleHighlight: 'ASYMMETRIC ADVANTAGE',
    sec01Sub:
      'We integrate investment-banking rigor with production-grade data engineering. Select any vector to inspect its executive blueprint.',
    blueprintPrefix: 'EXECUTIVE BLUEPRINT // VECTOR ',

    sec02Eyebrow: '03 // ORGANIZATIONAL & FINANCIAL TELEMETRY',
    sec02TitlePre: 'STRATEGIC HEALTH RADAR & ',
    sec02TitleHighlight: 'REDLINE ALERTS',
    sec02Sub:
      'Real-time multidimensional diagnostics detecting margin compression, capital inefficiency, or operational friction before they hit the P&L.',
    profFintech: '01. Fintech Scale-Up (Series C)',
    profRetail: '02. Omnichannel Retail & Logistics',
    profInfra: '03. Industrial Infrastructure & Energy',
    radarConfLbl: 'MODEL CONFIDENCE',
    radarHorizonLbl: 'PREDICTIVE HORIZON',
    radarIndexTitle: 'OVERALL STRATEGIC INDEX',
    radarDriversTitle: 'QUANTITATIVE DRIVERS',
    radarRiskBadge: 'RISK DETECTED',
    radarRecTitle: 'ALGORITHMIC PRESCRIPTIONS',
    timelineTitle: 'HISTORICAL TRAJECTORY VS. ML PROJECTION (14 QUARTERS)',
    timelineLegend: '● HISTORICAL   ┄ 46 & 2 PROJECTION',

    sec03Eyebrow: '04 // REAL-TIME DECISION ARCHITECTURE',
    sec03TitlePre: 'THE ',
    sec03TitleHighlight: '46 & 2',
    sec03TitlePost: ' INTELLIGENCE ENGINE',
    sec03Sub:
      'We ingest fragmented telemetry across ERPs, surveys, regulators, and customer cohorts—processing signals through proprietary models.',
    sigIn1: 'ERP & LEDGER TELEMETRY',
    sigIn2: 'MARKET & PRICING ELASTICITY',
    sigIn3: 'COHORT VELOCITY & LTV',
    sigIn4: 'SURVEYS & FOCUS GROUPS',
    sigIn5: 'MARGINAL BENEFIT COST',
    sigOut1: 'CLUSTERS & SEGMENTS',
    sigOut2: 'OPTIMAL PRICING & GRANTS',
    sigOut3: 'RETENTION & BELONGING',
    sigOut4: 'MONTE CARLO SIMULATION',
    sigOut5: 'PROGRAM ROI & EV',
    mini1Title: 'DETECTED TOP VALUE DRIVERS',
    drv1: 'Benefit & Pricing Architecture',
    drv2: 'Predictive Churn Reduction',
    drv3: 'OpEx & Onboarding Automation',
    drv4: 'Disciplined CapEx Reallocation',
    mini2Title: 'CUMULATIVE ALPHA TREND',
    mini3Title: 'AUTOMATED EXECUTIVE SYNTHESIS',
    ins1: 'Price-benefit elasticity supports +7.8 pts retention lift and +19 pts belonging with positive net ROI.',
    ins2: 'Early intervention during critical window (terms 2–4) cuts cumulative attrition by 24%.',

    sec04Eyebrow: 'MODEL 07 // FINANCIAL BRIDGE',
    sec04TitlePre: '',
    sec04TitleHighlight: 'EBITDA BRIDGE',
    sec04TitlePost: ' & VALUATION (EV) SIMULATOR',
    sec04Sub:
      'Model the real-time compounding impact across the active client revenue and EBITDA baseline.',
    sld1Label: 'Dynamic Pricing / Tuition Optimization',
    sld1Hint: 'Net margin capture via algorithmic elasticity segmentation.',
    sld2Label: 'Retention Expansion (NDR / Persistence Lift)',
    sld2Hint: 'Early churn mitigation and ML-guided benefit design.',
    sld3Label: 'OpEx Efficiency & Automation',
    sld3Hint: 'Core workflow re-engineering and intelligent resource allocation.',
    simEbitdaLbl: 'PROJECTED EBITDA (YEAR 3)',
    simEvLbl: 'ENTERPRISE VALUE CREATED (Δ EV)',
    wfTitle: 'EBITDA EXPANSION BRIDGE ($ MILLIONS USD)',
    wfMultiple: 'BASE MULTIPLE',
    wfFootnote: '* Driven by active users, annual ARPU, and margin of the selected client.',
    wfCta: 'Reset Parameters',

    sec05Eyebrow: '06 // TRACK RECORD & INTERNAL BENCHMARKS',
    sec05TitlePre: 'REFERENCE MANDATES & ',
    sec05TitleHighlight: 'BENCHMARKS',
    sec05Sub:
      'Auditable outcomes used as calibration baselines across Latin America, North America, and Europe.',
    case1Region: 'SANTIAGO & SÃO PAULO · BANKING & PAYMENTS',
    case1Title: 'MARGIN & CREDIT RISK TRANSFORMATION',
    case1Body:
      'Redesigned origination and risk-adjusted pricing engines via gradient boosting across 4.2M retail clients.',
    case1M1: 'NIM Expansion',
    case1M2: 'Expected Credit Loss',
    case2Region: 'NEW YORK & MEXICO CITY · LOGISTICS & RETAIL',
    case2Title: 'M&A THESIS & REGIONAL NETWORK OPTIMIZATION',
    case2Body:
      'Quantitative commercial due diligence for a $380M cross-border acquisition and inventory digital twin.',
    case2M1: 'Captured Synergies',
    case2M2: 'Cash Conversion Cycle',
    case3Region: 'SANTIAGO & MADRID · EDUCATION & SUBSCRIPTIONS',
    case3Title: 'BENEFIT ARCHITECTURE & COHORT RETENTION',
    case3Body:
      'Segmented student/member benefit architecture and early-warning attrition triggers ahead of enrollment cycles.',
    case3M1: 'Year-1 Retention',
    case3M2: 'Enrollment Lift',

    footerTagline:
      'Internal quantitative advisory suite in Corporate Strategy, Stochastic Models, and Applied Data Science.',
    footerOfficesTitle: 'GLOBAL FOOTPRINT',
    footerPracticeTitle: 'HOMOLOGATED MODULES',
    prac1: 'Monte Carlo & Stochastic Valuation',
    prac2: 'Predictive Churn, Cohorts & Markov',
    prac3: 'Latent Segmentation & Survey Modeling',
    prac4: 'Benefit & Belonging Optimizer',
  },
};

export const agendaPillars: AgendaPillar[] = [
  {
    num: '01',
    title: { es: 'CORPORATE STRATEGY', en: 'CORPORATE STRATEGY' },
    desc: {
      es: 'Definición de tesis de crecimiento, expansión regional, arquitectura de portafolio y posicionamiento competitivo defensible.',
      en: 'Growth thesis architecture, cross-border expansion, portfolio optimization, and defensible competitive positioning.',
    },
    deliverable: {
      es: 'Blueprint Estratégico a 36 Meses, Mapa de Pools de Utilidad y Roadmap de Ejecución Trimestral para Directorio.',
      en: '36-Month Strategic Blueprint, Profit-Pool Mapping, and Quarterly Board Execution Roadmap.',
    },
    kpi1: { lbl: { es: 'HORIZONTE DE VALOR', en: 'VALUE HORIZON' }, val: '36 Months' },
    kpi2: { lbl: { es: 'CRECIMIENTO TOP-LINE', en: 'TOP-LINE CAGR' }, val: '+19.4%' },
  },
  {
    num: '02',
    title: { es: 'QUANTITATIVE FINANCE', en: 'QUANTITATIVE FINANCE' },
    desc: {
      es: 'Modelamiento estocástico de flujo de caja, estructura óptima de capital, cobertura de riesgo cambiario y valoración DCF.',
      en: 'Stochastic cash-flow modeling, optimal capital structure, FX risk hedging, and institutional DCF valuation.',
    },
    deliverable: {
      es: 'Motor Financiero Integrado con Simulación Monte Carlo de 10,000 escenarios y sensibilidad WACC.',
      en: 'Integrated Financial Engine with 10,000-trial Monte Carlo simulation and WACC sensitivity.',
    },
    kpi1: { lbl: { es: 'OPTIMIZACIÓN WACC', en: 'WACC REDUCTION' }, val: '-145 bps' },
    kpi2: { lbl: { es: 'PRECISIÓN FORECAST', en: 'FORECAST ACCURACY' }, val: '96.2%' },
  },
  {
    num: '03',
    title: { es: 'PREDICTIVE DATA SCIENCE', en: 'PREDICTIVE DATA SCIENCE' },
    desc: {
      es: 'Pipelines de machine learning en producción para elasticidad de precios, propensión de churn y segmentación latente.',
      en: 'Production machine-learning pipelines for dynamic price elasticity, churn propensity, and latent clustering.',
    },
    deliverable: {
      es: 'Modelos ML calibrados con datos reales o sintéticos, inferencia en tiempo real y monitoreo de drift.',
      en: 'Calibrated ML models on real or synthetic datasets with real-time inference and drift telemetry.',
    },
    kpi1: { lbl: { es: 'LIFT DE MARGEN BRUTO', en: 'GROSS MARGIN LIFT' }, val: '+340 bps' },
    kpi2: { lbl: { es: 'REDUCCIÓN DE CHURN', en: 'CHURN REDUCTION' }, val: '-28.5%' },
  },
  {
    num: '04',
    title: { es: 'M&A & CAPITAL ALLOCATION', en: 'M&A & CAPITAL ALLOCATION' },
    desc: {
      es: 'Due diligence comercial y de datos, valoración de sinergias, estructuración de transacciones e integración post-fusión.',
      en: 'Commercial & data due diligence, synergy quantification, deal structuring, and post-merger integration (PMI).',
    },
    deliverable: {
      es: 'Dossier de Inversión para Comité de M&A, Auditoría Granular de Cohortes y Plan de Captura Día-100.',
      en: 'Investment Committee Dossier, Granular Cohort Audit, and Day-100 Synergy Capture Playbook.',
    },
    kpi1: { lbl: { es: 'SINERGIAS CAPTURADAS', en: 'SYNERGY REALIZATION' }, val: '108% Plan' },
    kpi2: { lbl: { es: 'TIR MEDIANA DEALS', en: 'MEDIAN DEAL IRR' }, val: '26.4%' },
  },
  {
    num: '05',
    title: { es: 'BENEFIT & LOYALTY DESIGN', en: 'BENEFIT & LOYALTY DESIGN' },
    desc: {
      es: 'Diseño económico y conductual de programas de beneficios para elevar matrícula, retención, frecuencia de uso y pertenencia.',
      en: 'Economic & behavioral benefit program design lifting enrollment, retention, usage frequency, and belonging.',
    },
    deliverable: {
      es: 'Matriz de Impacto por Segmento, Simulador de ROI Neto de Beneficios y Guía de Levantamiento Focus Group.',
      en: 'Segment Impact Matrix, Net Benefit ROI Simulator, and Focus Group Research Blueprint.',
    },
    kpi1: { lbl: { es: 'LIFT PERTENENCIA', en: 'BELONGING LIFT' }, val: '+24 pts' },
    kpi2: { lbl: { es: 'ROI PROGRAMA', en: 'PROGRAM ROI' }, val: '3.4x' },
  },
  {
    num: '06',
    title: { es: 'STOCHASTIC MARKOV & LTV', en: 'STOCHASTIC MARKOV & LTV' },
    desc: {
      es: 'Cadenas de Markov para proyectar transiciones de estado (Activo, Riesgo, Promotor, Fuga) y valor de vida del cliente.',
      en: 'Markov state-transition modeling across Active, At-Risk, Promoter, and Churned states for LTV maximization.',
    },
    deliverable: {
      es: 'Matriz de Transición Probabilística a 8 Ciclos, Distribución Estacionaria y Valor Presente de Cohorte.',
      en: '8-Cycle Probabilistic Transition Matrix, Steady-State Distribution, and Cohort Present Value.',
    },
    kpi1: { lbl: { es: 'EXPANSIÓN LTV', en: 'LTV EXPANSION' }, val: '+28.4%' },
    kpi2: { lbl: { es: 'PRECISION TRANSICIÓN', en: 'TRANSITION FIT' }, val: '94.1%' },
  },
];

export const radarProfiles: Record<RadarProfileKey, RadarProfile> = {
  fintech: {
    company: { es: 'FINTECH SCALE-UP — CORREDOR LATAM & US', en: 'FINTECH SCALE-UP — LATAM & US CORRIDOR' },
    overall: 84,
    delta: '+7.4 pts',
    note: {
      es: 'Posición superior al percentil 82 de su cohorte sectorial.',
      en: 'Outperforming the 82nd percentile of its peer cohort.',
    },
    axes: [
      { label: { es: 'Margen Neto', en: 'Net Margin' }, val: 86, isRedline: false },
      { label: { es: 'Eficiencia Capital', en: 'Capital Eff.' }, val: 79, isRedline: false },
      { label: { es: 'CAC Payback', en: 'CAC Payback' }, val: 34, isRedline: true },
      { label: { es: 'Retención NDR', en: 'NDR Retention' }, val: 91, isRedline: false },
      { label: { es: 'Madurez Data', en: 'Data Maturity' }, val: 88, isRedline: false },
      { label: { es: 'Velocidad OpEx', en: 'OpEx Velocity' }, val: 82, isRedline: false },
    ],
    redline: {
      title: { es: 'DERIVA EN CAC PAYBACK', en: 'CAC PAYBACK DRIFT' },
      score: 34,
      desc: {
        es: 'El costo marginal de adquisición en canales paid creció 19% en los últimos 2 trimestres, presionando el margen de contribución.',
        en: 'Marginal acquisition cost across paid channels rose 19% over the last 2 quarters, compressing contribution margin.',
      },
    },
    recs: [
      { es: 'Reasignar 28% del presupuesto paid hacia canales B2B de alta conversión orgánica.', en: 'Reallocate 28% of paid spend toward high-converting B2B organic channels.' },
      { es: 'Implementar pricing escalonado por volumen transaccional en segmento Mid-Market.', en: 'Deploy tiered transactional volume pricing across Mid-Market accounts.' },
      { es: 'Activar modelo de propensión de churn temprano en los primeros 45 días.', en: 'Activate 45-day early churn propensity scoring.' },
    ],
    timelineHist: [62, 65, 68, 70, 72, 75, 79, 82, 84],
    timelineProj: [84, 86, 89, 91, 93, 95],
  },
  retail: {
    company: { es: 'RETAIL & LOGÍSTICA OMNICANAL — CONO SUR', en: 'OMNICHANNEL RETAIL & LOGISTICS — SOUTHERN CONE' },
    overall: 76,
    delta: '+4.1 pts',
    note: {
      es: 'Fuerte expansión digital con oportunidad crítica en rotación de inventarios.',
      en: 'Strong digital expansion with critical upside in inventory turnover.',
    },
    axes: [
      { label: { es: 'Margen Bruto', en: 'Gross Margin' }, val: 78, isRedline: false },
      { label: { es: 'Rotación Stock', en: 'Inventory Turn' }, val: 31, isRedline: true },
      { label: { es: 'Conversión Web', en: 'Digital Conv.' }, val: 85, isRedline: false },
      { label: { es: 'Costo Logístico', en: 'Logistics Cost' }, val: 74, isRedline: false },
      { label: { es: 'Pricing Dinámico', en: 'Dynamic Pricing' }, val: 81, isRedline: false },
      { label: { es: 'Flujo Libre Caja', en: 'Free Cash Flow' }, val: 72, isRedline: false },
    ],
    redline: {
      title: { es: 'SOBRESTOCK EN NODOS REGIONALES', en: 'REGIONAL HUB OVERSTOCK' },
      score: 31,
      desc: {
        es: 'Días de inventario (DIO) subieron a 78 días en categorías de baja rotación, inmovilizando $18.4M en capital de trabajo.',
        en: 'Days Inventory Outstanding (DIO) climbed to 78 days in slow-moving SKUs, trapping $18.4M in working capital.',
      },
    },
    recs: [
      { es: 'Desplegar motor de reposición probabilística por tienda y elasticidad local.', en: 'Deploy probabilistic store-level replenishment driven by local elasticity.' },
      { es: 'Liquidación algorítmica de SKUs cola larga con markdown dinámico.', en: 'Algorithmic clearance of long-tail SKUs using dynamic markdown curves.' },
      { es: 'Consolidar rutas de última milla en 4 centros urbanos principales.', en: 'Consolidate last-mile routing across 4 primary metro hubs.' },
    ],
    timelineHist: [58, 60, 61, 64, 67, 70, 72, 74, 76],
    timelineProj: [76, 79, 82, 85, 88, 90],
  },
  infra: {
    company: { es: 'INFRAESTRUCTURA INDUSTRIAL & ENERGÍA — ANDINA', en: 'INDUSTRIAL INFRASTRUCTURE & ENERGY — ANDEAN' },
    overall: 81,
    delta: '+5.8 pts',
    note: {
      es: 'Flujos contratados resilientes con desviación en eficiencia CapEx de expansión.',
      en: 'Resilient contracted cash flows with variance in expansion CapEx efficiency.',
    },
    axes: [
      { label: { es: 'EBITDA Margen', en: 'EBITDA Margin' }, val: 89, isRedline: false },
      { label: { es: 'Disciplina CapEx', en: 'CapEx Discipline' }, val: 36, isRedline: true },
      { label: { es: 'Utilización Activos', en: 'Asset Uptime' }, val: 87, isRedline: false },
      { label: { es: 'Cobertura Deuda', en: 'Debt Coverage' }, val: 84, isRedline: false },
      { label: { es: 'Telemetría IoT', en: 'IoT Telemetry' }, val: 79, isRedline: false },
      { label: { es: 'ROIC Operativo', en: 'Operating ROIC' }, val: 82, isRedline: false },
    ],
    redline: {
      title: { es: 'SOBRECOSTO EN CAPEX DE EXPANSIÓN', en: 'EXPANSION CAPEX OVERRUN' },
      score: 36,
      desc: {
        es: 'Desviación presupuestaria del 14.5% en contratistas de ingeniería y retrasos en hitos críticos de puesta en marcha.',
        en: '14.5% budget variance across engineering contractors and delays in critical commissioning milestones.',
      },
    },
    recs: [
      { es: 'Re-indexar contratos EPC con penalidades por hitos y auditoría digital semanal.', en: 'Re-index EPC contracts with milestone penalties and weekly digital audits.' },
      { es: 'Priorizar proyectos con TIR > 18% mediante optimización de portafolio CapEx.', en: 'Prioritize projects exceeding 18% IRR via CapEx portfolio optimization.' },
      { es: 'Escalar mantenimiento predictivo para elevar disponibilidad operativa al 98.5%.', en: 'Scale predictive maintenance to lift asset availability to 98.5%.' },
    ],
    timelineHist: [66, 68, 71, 72, 74, 76, 78, 80, 81],
    timelineProj: [81, 83, 86, 88, 90, 92],
  },
};
