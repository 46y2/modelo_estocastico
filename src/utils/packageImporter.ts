import {
  type BenefitLever,
  type ClientDatasetProfile,
  type ClientSegment,
  clientPresets,
  computeArancelFromAnnualArpu,
  type DataPackageMeta,
  type ImportedCohortProfile,
  type ImportedModelOverrides,
  type IndustryKey,
  type Language,
  type LocalizedText,
  type SyntheticRecord,
} from '../data/advisoryData';
import { enrichRecordAcademicFields } from '../data/educationCatalog';

export interface UnifiedPackageImportResult {
  updatedClient: ClientDatasetProfile;
  updatedRecords?: SyntheticRecord[];
  importedModules: string[];
  isNewClient: boolean;
}

const VALID_INDUSTRIES: IndustryKey[] = [
  'education',
  'metro_finance',
  'airport',
  'health',
  'gym',
  'sports_club',
];

function toLocalized(val: unknown, fallback: LocalizedText): LocalizedText {
  if (typeof val === 'string' && val.trim()) {
    return { es: val.trim(), en: val.trim() };
  }
  if (val && typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    const es = typeof obj.es === 'string' ? obj.es.trim() : '';
    const en = typeof obj.en === 'string' ? obj.en.trim() : '';
    if (es || en) {
      return { es: es || en, en: en || es };
    }
  }
  return fallback;
}

function numOr(val: unknown, fallback: number): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

export function normalizeRecords(rawArr: unknown[]): SyntheticRecord[] {
  const out: SyntheticRecord[] = [];
  rawArr.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const r = item as Record<string, unknown>;
    const rawStatus = String(r.status || 'Active');
    const status: SyntheticRecord['status'] =
      rawStatus === 'At Risk' ||
      rawStatus === 'Promoter' ||
      rawStatus === 'Churned' ||
      rawStatus === 'Active'
        ? rawStatus
        : 'Active';

    const strOrUndef = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
    const optNum = (v: unknown) => {
      const n = numOr(v, NaN);
      return Number.isFinite(n) && n > 0 ? n : undefined;
    };

    const base: SyntheticRecord = {
      recordId: String(r.recordId || r.id || `REC-${1001 + idx}`),
      segment: String(r.segment || r.segmento || 'General'),
      area: strOrUndef(r.area ?? r.escuela ?? r.school),
      carreraId: strOrUndef(r.carreraId ?? r.programId),
      carrera: strOrUndef(r.carrera ?? r.programa ?? r.program),
      nivel: strOrUndef(r.nivel ?? r.level),
      modalidad: strOrUndef(r.modalidad ?? r.modality),
      duracionBimestres: optNum(r.duracionBimestres ?? r.bimesters),
      duracionAnos: optNum(r.duracionAnos ?? r.years),
      arancelAnualPromedioClp: optNum(r.arancelAnualPromedioClp ?? r.arancelClp ?? r.arancel),
      tenureMonths: Math.max(1, Math.round(numOr(r.tenureMonths ?? r.tenure, 12))),
      monthlySpendUsd: Math.max(0, numOr(r.monthlySpendUsd ?? r.monthlySpend, 120)),
      engagementIdx: Math.min(100, Math.max(0, Math.round(numOr(r.engagementIdx ?? r.engagement, 70)))),
      belongingIdx: Math.min(100, Math.max(0, Math.round(numOr(r.belongingIdx ?? r.belonging, 62)))),
      benefitAdoption: Math.max(0, numOr(r.benefitAdoption ?? r.adoption, 1)),
      churnRiskPct: Math.min(100, Math.max(0, numOr(r.churnRiskPct ?? r.churnRisk, 22))),
      status,
    };

    out.push(base.carrera || base.area ? enrichRecordAcademicFields(base) : base);
  });
  return out;
}

export function deriveSegmentsFromRecords(
  records: SyntheticRecord[],
  fallbackArpu: number,
  existingSegments: ClientSegment[] = []
): ClientSegment[] {
  if (records.length === 0) return [];
  const groups = new Map<string, SyntheticRecord[]>();
  records.forEach((r) => {
    const key = (r.segment || 'General').trim() || 'General';
    const list = groups.get(key) || [];
    list.push(r);
    groups.set(key, list);
  });

  const total = records.length;
  const entries = Array.from(groups.entries());
  const rawShares = entries.map(([, rows]) => (rows.length / total) * 100);
  const roundedShares = rawShares.map((s) => Math.max(1, Math.round(s)));
  const shareDiff = 100 - roundedShares.reduce((a, b) => a + b, 0);
  if (roundedShares.length > 0 && shareDiff !== 0) {
    roundedShares[0] = Math.max(1, roundedShares[0] + shareDiff);
  }

  return entries.map(([segName, rows], idx) => {
    const avgSpend = rows.reduce((s, r) => s + r.monthlySpendUsd, 0) / rows.length;
    const avgChurn = rows.reduce((s, r) => s + r.churnRiskPct, 0) / rows.length;
    const avgBelong = rows.reduce((s, r) => s + r.belongingIdx, 0) / rows.length;
    const avgEng = rows.reduce((s, r) => s + r.engagementIdx, 0) / rows.length;
    const arpuAnnual = avgSpend > 0 ? Math.round(avgSpend * 12) : fallbackArpu;

    const existing = existingSegments.find(
      (s) =>
        s.name.es.trim().toLowerCase() === segName.toLowerCase() ||
        s.name.en.trim().toLowerCase() === segName.toLowerCase()
    );

    return {
      id: existing?.id || `seg-imp-${idx + 1}`,
      name: existing ? existing.name : { es: segName, en: segName },
      sharePct: roundedShares[idx],
      arpuAnnual,
      baseChurnPct: +Math.min(85, Math.max(2, avgChurn)).toFixed(1),
      belongingScore: Math.round(avgBelong),
      priceSensitivity:
        existing?.priceSensitivity ??
        Math.min(95, Math.max(15, Math.round(35 + avgChurn * 0.8))),
      engagementScore: Math.round(avgEng),
      primaryDriver: existing?.primaryDriver ?? {
        es: `Calibrado desde ${rows.length} registros (churn medio ${avgChurn.toFixed(1)}%, eng ${Math.round(avgEng)}/100)`,
        en: `Calibrated from ${rows.length} records (avg churn ${avgChurn.toFixed(1)}%, eng ${Math.round(avgEng)}/100)`,
      },
      surveyProbe: existing?.surveyProbe ?? {
        es: `Validar en Focus Group drivers de retención y beneficios para "${segName}"`,
        en: `Validate retention drivers and benefit fit for "${segName}" in focus groups`,
      },
    };
  });
}

function normalizeSegments(rawArr: unknown[], fallbackArpu: number): ClientSegment[] {
  const out: ClientSegment[] = [];
  rawArr.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const s = item as Record<string, unknown>;
    const name = toLocalized(s.name, {
      es: `Segmento ${idx + 1}`,
      en: `Segment ${idx + 1}`,
    });
    out.push({
      id: String(s.id || `seg-${idx + 1}`),
      name,
      sharePct: Math.max(1, numOr(s.sharePct ?? s.share, Math.round(100 / Math.max(1, rawArr.length)))),
      arpuAnnual: Math.max(10, numOr(s.arpuAnnual ?? s.arpu, fallbackArpu)),
      baseChurnPct: Math.min(95, Math.max(1, numOr(s.baseChurnPct ?? s.churn, 22))),
      belongingScore: Math.min(100, Math.max(0, Math.round(numOr(s.belongingScore ?? s.belonging, 60)))),
      priceSensitivity: Math.min(100, Math.max(0, Math.round(numOr(s.priceSensitivity, 50)))),
      engagementScore: Math.min(100, Math.max(0, Math.round(numOr(s.engagementScore ?? s.engagement, 70)))),
      primaryDriver: toLocalized(s.primaryDriver, {
        es: 'Driver estructural calibrado por paquete JSON',
        en: 'Structural driver calibrated via JSON package',
      }),
      surveyProbe: toLocalized(s.surveyProbe, {
        es: `Explorar propuesta de valor para ${name.es}`,
        en: `Explore value proposition for ${name.en}`,
      }),
    });
  });
  return out;
}

function normalizeBenefits(rawArr: unknown[]): BenefitLever[] {
  const out: BenefitLever[] = [];
  rawArr.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const b = item as Record<string, unknown>;
    out.push({
      id: String(b.id || `ben-${idx + 1}`),
      name: toLocalized(b.name, { es: `Beneficio ${idx + 1}`, en: `Benefit ${idx + 1}` }),
      category: toLocalized(b.category, { es: 'Programa Beneficios', en: 'Benefit Program' }),
      costPerUserMonthly: Math.max(0, numOr(b.costPerUserMonthly, 5)),
      retentionLiftPts: numOr(b.retentionLiftPts, 2.0),
      enrollmentLiftPts: numOr(b.enrollmentLiftPts, 1.0),
      churnReductionPts: numOr(b.churnReductionPts, 2.0),
      belongingLiftPts: Math.round(numOr(b.belongingLiftPts, 6)),
      defaultActive: typeof b.defaultActive === 'boolean' ? b.defaultActive : idx < 3,
    });
  });
  return out;
}

function normalizeCohorts(rawArr: unknown[]): ImportedCohortProfile[] {
  const out: ImportedCohortProfile[] = [];
  rawArr.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const c = item as Record<string, unknown>;
    const sens = (c.sensitivity && typeof c.sensitivity === 'object' ? c.sensitivity : {}) as Record<string, unknown>;
    out.push({
      id: String(c.id || `coh-${idx + 1}`),
      name: String(c.name || `Cohorte ${idx + 1}`),
      profile: String(c.profile || 'Perfil importado'),
      nuevos: Math.max(10, Math.round(numOr(c.nuevos ?? c.size, 250))),
      baseM12: Math.min(98, Math.max(20, numOr(c.baseM12, 72))),
      riskFactor: String(c.riskFactor || 'Sensibilidad mixta'),
      sensitivity: {
        becas: numOr(sens.becas, 0.28),
        tutoria: numOr(sens.tutoria, 0.25),
        morosidad: numOr(sens.morosidad, 0.26),
        flexibilidad: numOr(sens.flexibilidad, 0.24),
      },
    });
  });
  return out;
}

function extractJsonPackageMeta(
  root: Record<string, unknown>,
  fallbackName: string,
  sourceFileName: string | undefined,
  recordCount: number | undefined,
  importedModules: string[]
): DataPackageMeta {
  const rawMeta = (root.package_meta ?? root.packageMeta ?? root.metadata ?? root.meta) as
    | Record<string, unknown>
    | undefined;

  const pickStr = (...candidates: unknown[]): string | undefined => {
    for (const c of candidates) {
      if (typeof c === 'string' && c.trim()) return c.trim();
    }
    return undefined;
  };

  const explicitName = pickStr(
    rawMeta?.name,
    rawMeta?.packageName,
    rawMeta?.title,
    root.package_name,
    root.packageName
  );
  const explicitVersion = pickStr(
    rawMeta?.version,
    rawMeta?.ver,
    rawMeta?.tag,
    root.version,
    root.package_version
  );

  // Also infer version token from filename if none explicitly provided (e.g. "iplacex_v3.2.json" -> "v3.2")
  const inferredVersion =
    !explicitVersion && sourceFileName
      ? sourceFileName.match(/(?:^|[_\-\s.])(v\d+(?:\.\d+)*)/i)?.[1]
      : undefined;

  return {
    name: explicitName || sourceFileName || fallbackName,
    version: explicitVersion || inferredVersion,
    sourceType: 'json_package',
    loadedAt: new Date().toISOString(),
    recordCount,
    modules: importedModules,
    fileName: sourceFileName,
  };
}

export function importUnifiedJsonPackage(
  rawJson: unknown,
  currentClient: ClientDatasetProfile,
  existingClients: ClientDatasetProfile[],
  lang: Language,
  sourceFileName?: string
): UnifiedPackageImportResult {
  const importedModules: string[] = [];

  // Case 1: Plain SyntheticRecord[] array
  if (Array.isArray(rawJson)) {
    const records = normalizeRecords(rawJson);
    const avgSpend = records.length
      ? records.reduce((s, r) => s + r.monthlySpendUsd, 0) / records.length
      : currentClient.annualArpuUsd / 12;
    const avgChurn = records.length
      ? records.reduce((s, r) => s + r.churnRiskPct, 0) / records.length
      : 100 - currentClient.baseRetentionPct;
    const newRet = Math.max(40, Math.min(96, +(100 - avgChurn).toFixed(1)));
    const newArpu = Math.max(20, Math.round(avgSpend * 12));
    const derivedSegs = deriveSegmentsFromRecords(records, newArpu, currentClient.segments);

    importedModules.push(
      lang === 'es' ? `Registros (N=${records.length})` : `Records (N=${records.length})`,
      lang === 'es' ? `Segmentos (${derivedSegs.length})` : `Segments (${derivedSegs.length})`,
      'Monte Carlo'
    );

    return {
      isNewClient: false,
      updatedRecords: records,
      importedModules,
      updatedClient: {
        ...currentClient,
        annualArpuUsd: newArpu,
        baseRetentionPct: newRet,
        segments: derivedSegs.length > 0 ? derivedSegs : currentClient.segments,
        monteCarlo: {
          ...currentClient.monteCarlo,
          retBase: newRet,
          arancelM: +Math.max(0.05, newArpu / 1000).toFixed(2),
        },
        dataSourceTag: {
          es: `DATASET IMPORTADO (N = ${records.length} REGISTROS · ${derivedSegs.length} SEGMENTOS)`,
          en: `IMPORTED DATASET (N = ${records.length} RECORDS · ${derivedSegs.length} SEGMENTS)`,
        },
        activePackage: {
          name:
            sourceFileName ||
            (lang === 'es' ? `Registros JSON (N=${records.length})` : `JSON Records (N=${records.length})`),
          version: sourceFileName?.match(/(?:^|[_\-\s.])(v\d+(?:\.\d+)*)/i)?.[1],
          sourceType: 'json_package',
          loadedAt: new Date().toISOString(),
          recordCount: records.length,
          modules: importedModules,
          fileName: sourceFileName,
        },
      },
    };
  }

  if (!rawJson || typeof rawJson !== 'object') {
    throw new Error('Formato JSON inválido');
  }

  const root = rawJson as Record<string, unknown>;

  // Case 2: Standalone Monte Carlo params JSON (root has matricula)
  if (typeof root.matricula === 'number' && !root.client_profile && !root.montecarlo_params && !root.montecarlo) {
    importedModules.push('Monte Carlo');
    const updatedClient: ClientDatasetProfile = {
      ...currentClient,
      activeUsers: Math.round(root.matricula),
      baseRetentionPct: numOr(root.retBase, currentClient.baseRetentionPct),
      monteCarlo: {
        ...currentClient.monteCarlo,
        ...(root as Partial<ClientDatasetProfile['monteCarlo']>),
      },
      activePackage: extractJsonPackageMeta(
        root,
        lang === 'es' ? 'Parámetros Monte Carlo JSON' : 'Monte Carlo JSON Params',
        sourceFileName,
        undefined,
        importedModules
      ),
    };
    return { isNewClient: false, updatedClient, importedModules };
  }

  // Case 3: Unified Package JSON
  const cpRaw = (root.client_profile ?? root.clientProfile ?? root.client ?? root.cliente) as
    | Record<string, unknown>
    | undefined;

  let baseClient = currentClient;
  let isNewClient = false;

  if (cpRaw && typeof cpRaw === 'object') {
    const requestedId = typeof cpRaw.id === 'string' && cpRaw.id.trim() ? cpRaw.id.trim() : '';
    const existingMatch = requestedId ? existingClients.find((c) => c.id === requestedId) : undefined;
    const requestedIndustry = String(cpRaw.industry || currentClient.industry) as IndustryKey;
    const safeIndustry = VALID_INDUSTRIES.includes(requestedIndustry)
      ? requestedIndustry
      : currentClient.industry;

    if (existingMatch) {
      baseClient = existingMatch;
    } else if (
      requestedId &&
      requestedId !== 'cliente-slug' &&
      requestedId !== currentClient.id
    ) {
      const tpl = clientPresets.find((c) => c.industry === safeIndustry) || currentClient;
      baseClient = {
        ...tpl,
        id: requestedId,
      };
      isNewClient = true;
    } else if (
      typeof cpRaw.clientName === 'string' &&
      cpRaw.clientName.trim() &&
      cpRaw.clientName.trim() !== currentClient.clientName &&
      requestedId === 'cliente-slug'
    ) {
      const tpl = clientPresets.find((c) => c.industry === safeIndustry) || currentClient;
      baseClient = {
        ...tpl,
        id: `pkg-${Date.now()}`,
      };
      isNewClient = true;
    }

    const hazardPeaks = Array.isArray(cpRaw.hazardPeaks) && cpRaw.hazardPeaks.length >= 6
      ? cpRaw.hazardPeaks.map((n) => numOr(n, 75))
      : baseClient.hazardPeaks;

    baseClient = {
      ...baseClient,
      clientName: typeof cpRaw.clientName === 'string' && cpRaw.clientName.trim() ? cpRaw.clientName.trim() : baseClient.clientName,
      industry: safeIndustry,
      currency: cpRaw.currency === 'USD' || cpRaw.currency === 'CLP' ? cpRaw.currency : baseClient.currency,
      activeUsers: Math.max(50, Math.round(numOr(cpRaw.activeUsers, baseClient.activeUsers))),
      annualArpuUsd: Math.max(10, numOr(cpRaw.annualArpuUsd, baseClient.annualArpuUsd)),
      baseRetentionPct: Math.min(99, Math.max(10, numOr(cpRaw.baseRetentionPct, baseClient.baseRetentionPct))),
      baseMarginPct: Math.min(95, Math.max(1, numOr(cpRaw.baseMarginPct, baseClient.baseMarginPct))),
      exitMultiple: Math.max(1, numOr(cpRaw.exitMultiple, baseClient.exitMultiple)),
      volatilityPct: Math.max(0.5, numOr(cpRaw.volatilityPct, baseClient.volatilityPct)),
      criticalWindowLabel: cpRaw.criticalWindowLabel
        ? toLocalized(cpRaw.criticalWindowLabel, baseClient.criticalWindowLabel)
        : baseClient.criticalWindowLabel,
      hazardPeaks,
    };
    importedModules.push(lang === 'es' ? 'Perfil Cliente' : 'Client Profile');
  }

  // Records
  const rawRecords = root.dataset_registros ?? root.records ?? root.dataset ?? root.registros;
  let updatedRecords: SyntheticRecord[] | undefined;
  if (Array.isArray(rawRecords) && rawRecords.length > 0) {
    updatedRecords = normalizeRecords(rawRecords);
    importedModules.push(`Records (N=${updatedRecords.length})`);
    if (!cpRaw) {
      const avgSpend = updatedRecords.reduce((s, r) => s + r.monthlySpendUsd, 0) / updatedRecords.length;
      const avgChurn = updatedRecords.reduce((s, r) => s + r.churnRiskPct, 0) / updatedRecords.length;
      baseClient = {
        ...baseClient,
        annualArpuUsd: avgSpend > 0 ? Math.round(avgSpend * 12) : baseClient.annualArpuUsd,
        baseRetentionPct: Math.max(40, Math.min(96, +(100 - avgChurn).toFixed(1))),
      };
    }
  }

  // Segments (explicit or auto-derived from records)
  const rawSegments = root.segments ?? root.segmentos;
  if (Array.isArray(rawSegments) && rawSegments.length > 0) {
    baseClient = {
      ...baseClient,
      segments: normalizeSegments(rawSegments, baseClient.annualArpuUsd),
    };
    importedModules.push(
      lang === 'es' ? `Segmentos (${baseClient.segments.length})` : `Segments (${baseClient.segments.length})`
    );
  } else if (updatedRecords && updatedRecords.length > 0) {
    const derived = deriveSegmentsFromRecords(updatedRecords, baseClient.annualArpuUsd, baseClient.segments);
    if (derived.length > 0) {
      baseClient = {
        ...baseClient,
        segments: derived,
      };
      importedModules.push(
        lang === 'es' ? `Segmentos auto-derivados (${derived.length})` : `Auto Segments (${derived.length})`
      );
    }
  }

  // Benefits
  const rawBenefits = root.benefits ?? root.beneficios;
  let benefitAdoptionRate: number | undefined;
  if (Array.isArray(rawBenefits) && rawBenefits.length > 0) {
    baseClient = {
      ...baseClient,
      benefits: normalizeBenefits(rawBenefits),
    };
    importedModules.push(
      lang === 'es' ? `Beneficios (${baseClient.benefits.length})` : `Benefits (${baseClient.benefits.length})`
    );
  } else if (rawBenefits && typeof rawBenefits === 'object') {
    const benObj = rawBenefits as Record<string, unknown>;
    if (Array.isArray(benObj.items) && benObj.items.length > 0) {
      baseClient = {
        ...baseClient,
        benefits: normalizeBenefits(benObj.items),
      };
    }
    if (typeof benObj.adoptionRate === 'number') {
      benefitAdoptionRate = benObj.adoptionRate;
    }
    importedModules.push(lang === 'es' ? 'Beneficios' : 'Benefits');
  }
  if (typeof root.benefitAdoptionRate === 'number') {
    benefitAdoptionRate = root.benefitAdoptionRate;
  }

  // Monte Carlo
  const rawMc = (root.montecarlo_params ?? root.montecarlo ?? root.monteCarlo) as
    | Record<string, unknown>
    | undefined;
  if (rawMc && typeof rawMc === 'object') {
    baseClient = {
      ...baseClient,
      monteCarlo: {
        ...baseClient.monteCarlo,
        matricula: numOr(rawMc.matricula, baseClient.activeUsers),
        crecMat: numOr(rawMc.crecMat, baseClient.monteCarlo.crecMat),
        retBase: numOr(rawMc.retBase, baseClient.baseRetentionPct),
        retVol: numOr(rawMc.retVol, baseClient.monteCarlo.retVol),
        actMedia: numOr(rawMc.actMedia, baseClient.monteCarlo.actMedia),
        actVol: numOr(rawMc.actVol, baseClient.monteCarlo.actVol),
        liftMedia: numOr(rawMc.liftMedia, baseClient.monteCarlo.liftMedia),
        liftVol: numOr(rawMc.liftVol, baseClient.monteCarlo.liftVol),
        arancelM: numOr(rawMc.arancelM, baseClient.monteCarlo.arancelM),
        capexM: numOr(rawMc.capexM, baseClient.monteCarlo.capexM),
        opexM: numOr(rawMc.opexM, baseClient.monteCarlo.opexM),
        wacc: numOr(rawMc.wacc, baseClient.monteCarlo.wacc),
        targetRetPct: numOr(rawMc.targetRetPct, baseClient.monteCarlo.targetRetPct),
        unitLabel: typeof rawMc.unitLabel === 'string' ? rawMc.unitLabel : baseClient.monteCarlo.unitLabel,
        currencyUnit: typeof rawMc.currencyUnit === 'string' ? rawMc.currencyUnit : baseClient.monteCarlo.currencyUnit,
        horizonLabels: Array.isArray(rawMc.horizonLabels)
          ? rawMc.horizonLabels.map(String)
          : baseClient.monteCarlo.horizonLabels,
        horizonShort: Array.isArray(rawMc.horizonShort)
          ? rawMc.horizonShort.map(String)
          : baseClient.monteCarlo.horizonShort,
        programBadge: rawMc.programBadge
          ? toLocalized(rawMc.programBadge, baseClient.monteCarlo.programBadge)
          : baseClient.monteCarlo.programBadge,
      },
    };
    importedModules.push('Monte Carlo');
  } else if (cpRaw || updatedRecords) {
    baseClient = {
      ...baseClient,
      monteCarlo: {
        ...baseClient.monteCarlo,
        matricula: baseClient.activeUsers,
        retBase: baseClient.baseRetentionPct,
        arancelM: computeArancelFromAnnualArpu(
          baseClient.annualArpuUsd,
          baseClient.currency,
          baseClient.monteCarlo.currencyUnit
        ),
      },
    };
  }

  // Remaining model overrides
  const overrides: ImportedModelOverrides = {
    ...(baseClient.importedModels || {}),
  };

  if (benefitAdoptionRate !== undefined) {
    overrides.benefits = { adoptionRate: benefitAdoptionRate };
  }

  // Churn
  const rawChurn = (root.churn_params ?? root.churn) as Record<string, unknown> | undefined;
  if (rawChurn && typeof rawChurn === 'object') {
    overrides.churn = {
      sinLogin: typeof rawChurn.sinLogin === 'number' ? rawChurn.sinLogin : undefined,
      loginsSem: typeof rawChurn.loginsSem === 'number' ? rawChurn.loginsSem : undefined,
      entregasPct: typeof rawChurn.entregasPct === 'number' ? rawChurn.entregasPct : undefined,
      mora: typeof rawChurn.mora === 'number' ? rawChurn.mora : undefined,
      notas: typeof rawChurn.notas === 'number' ? rawChurn.notas : undefined,
      cargaLaboral: typeof rawChurn.cargaLaboral === 'number' ? rawChurn.cargaLaboral : undefined,
      financiamiento: typeof rawChurn.financiamiento === 'string' ? rawChurn.financiamiento : undefined,
      bimestre: typeof rawChurn.bimestre === 'number' ? rawChurn.bimestre : undefined,
    };
    importedModules.push('Churn');
  }

  // Cohorts
  const rawCohorts = (root.cohorts_params ?? root.cohorts) as Record<string, unknown> | undefined;
  if (rawCohorts && typeof rawCohorts === 'object') {
    const cParams = (rawCohorts.params && typeof rawCohorts.params === 'object'
      ? rawCohorts.params
      : rawCohorts) as Record<string, unknown>;
    const rawProfiles = Array.isArray(rawCohorts.cohort_profiles)
      ? normalizeCohorts(rawCohorts.cohort_profiles)
      : undefined;
    overrides.cohorts = {
      params: {
        becas: typeof cParams.becas === 'number' ? cParams.becas : undefined,
        tutoria: typeof cParams.tutoria === 'number' ? cParams.tutoria : undefined,
        morosidad: typeof cParams.morosidad === 'number' ? cParams.morosidad : undefined,
        flexibilidad: typeof cParams.flexibilidad === 'number' ? cParams.flexibilidad : undefined,
      },
      cohort_profiles: rawProfiles,
    };
    importedModules.push(
      rawProfiles?.length ? `Cohortes (${rawProfiles.length})` : 'Cohortes'
    );
  }

  // Markov
  const rawMarkov = (root.markov_inputs ?? root.markov) as Record<string, unknown> | undefined;
  if (rawMarkov && typeof rawMarkov === 'object') {
    const mIn = (rawMarkov.inputs && typeof rawMarkov.inputs === 'object'
      ? rawMarkov.inputs
      : rawMarkov) as Record<string, unknown>;
    const tm = rawMarkov.transition_matrix as Record<string, unknown> | undefined;
    overrides.markov = {
      cohort_size: typeof mIn.cohort_size === 'number' ? mIn.cohort_size : undefined,
      adoption_rate_pct: typeof mIn.adoption_rate_pct === 'number' ? mIn.adoption_rate_pct : undefined,
      churn_reduction_pct: typeof mIn.churn_reduction_pct === 'number' ? mIn.churn_reduction_pct : undefined,
      graduation_boost_pct: typeof mIn.graduation_boost_pct === 'number' ? mIn.graduation_boost_pct : undefined,
      horizon_bimesters: typeof mIn.horizon_bimesters === 'number' ? mIn.horizon_bimesters : undefined,
      transition_matrix: tm
        ? {
            Q: Array.isArray(tm.Q) ? (tm.Q as number[][]) : undefined,
            R: Array.isArray(tm.R) ? (tm.R as number[][]) : undefined,
          }
        : undefined,
    };
    importedModules.push('Markov');
  }

  // Discrete Choice
  const rawDiscrete = (root.discrete_choice_inputs ?? root.discrete_choice ?? root.discrete) as
    | Record<string, unknown>
    | undefined;
  if (rawDiscrete && typeof rawDiscrete === 'object') {
    const dIn = (rawDiscrete.inputs && typeof rawDiscrete.inputs === 'object'
      ? rawDiscrete.inputs
      : rawDiscrete) as Record<string, unknown>;
    const rawAlts = Array.isArray(rawDiscrete.alternatives)
      ? (rawDiscrete.alternatives as Record<string, unknown>[]).map((a, idx) => ({
          id: String(a.id || `alt-${idx + 1}`),
          name: String(a.name || `Alternativa ${idx + 1}`),
          shortLabel: String(a.shortLabel || String(a.name || `Alt ${idx + 1}`).split(' ')[0].slice(0, 14)),
          baseValue: numOr(a.baseValue, 2.0),
          frictionFactor: numOr(a.frictionFactor, 0.9),
          unitCost: numOr(a.unitCost, 12000),
        }))
      : undefined;
    overrides.discrete = {
      target_population: typeof dIn.target_population === 'number' ? dIn.target_population : undefined,
      beta_friction: typeof dIn.beta_friction === 'number' ? dIn.beta_friction : undefined,
      beta_value: typeof dIn.beta_value === 'number' ? dIn.beta_value : undefined,
      activation_friction_0_10:
        typeof dIn.activation_friction_0_10 === 'number' ? dIn.activation_friction_0_10 : undefined,
      logit_scale: typeof dIn.logit_scale === 'number' ? dIn.logit_scale : undefined,
      alternatives: rawAlts,
    };
    importedModules.push('Elección Discreta');
  }

  // Queueing
  const rawQueue = (root.queueing_inputs ?? root.queueing) as Record<string, unknown> | undefined;
  if (rawQueue && typeof rawQueue === 'object') {
    const qIn = (rawQueue.inputs && typeof rawQueue.inputs === 'object'
      ? rawQueue.inputs
      : rawQueue) as Record<string, unknown>;
    const qCosts = (rawQueue.unit_costs && typeof rawQueue.unit_costs === 'object'
      ? rawQueue.unit_costs
      : rawQueue) as Record<string, unknown>;
    overrides.queueing = {
      arrival_rate_lambda_hr:
        typeof qIn.arrival_rate_lambda_hr === 'number' ? qIn.arrival_rate_lambda_hr : undefined,
      service_rate_mu_hr: typeof qIn.service_rate_mu_hr === 'number' ? qIn.service_rate_mu_hr : undefined,
      servers_c: typeof qIn.servers_c === 'number' ? qIn.servers_c : undefined,
      patience_threshold_hrs:
        typeof qIn.patience_threshold_hrs === 'number' ? qIn.patience_threshold_hrs : undefined,
      abandonCost: typeof qCosts.abandonCost === 'number' ? qCosts.abandonCost : undefined,
      serverCostMonthly:
        typeof qCosts.serverCostMonthly === 'number' ? qCosts.serverCostMonthly : undefined,
    };
    importedModules.push('Colas M/M/c');
  }

  // Bayesian
  const rawBayes = (root.bayesian_inputs ?? root.bayesian) as Record<string, unknown> | undefined;
  if (rawBayes && typeof rawBayes === 'object') {
    const bIn = (rawBayes.inputs && typeof rawBayes.inputs === 'object'
      ? rawBayes.inputs
      : rawBayes) as Record<string, unknown>;
    overrides.bayesian = {
      metric:
        bIn.metric === 'ret_b6' || bIn.metric === 'adopcion' || bIn.metric === 'uplift_ret'
          ? bIn.metric
          : undefined,
      prior_mean_pct: typeof bIn.prior_mean_pct === 'number' ? bIn.prior_mean_pct : undefined,
      prior_strength_kappa0:
        typeof bIn.prior_strength_kappa0 === 'number' ? bIn.prior_strength_kappa0 : undefined,
      between_segment_tau_pp:
        typeof bIn.between_segment_tau_pp === 'number' ? bIn.between_segment_tau_pp : undefined,
      field_observed_mean_pct:
        typeof bIn.field_observed_mean_pct === 'number' ? bIn.field_observed_mean_pct : undefined,
      field_sample_n: typeof bIn.field_sample_n === 'number' ? bIn.field_sample_n : undefined,
    };
    importedModules.push('Bayesiano');
  }

  // EBITDA
  const rawEbitda = (root.ebitda_inputs ?? root.ebitda) as Record<string, unknown> | undefined;
  if (rawEbitda && typeof rawEbitda === 'object') {
    overrides.ebitda = {
      pricingVal: typeof rawEbitda.pricingVal === 'number' ? rawEbitda.pricingVal : undefined,
      retentionVal: typeof rawEbitda.retentionVal === 'number' ? rawEbitda.retentionVal : undefined,
      opexVal: typeof rawEbitda.opexVal === 'number' ? rawEbitda.opexVal : undefined,
    };
    if (typeof rawEbitda.exitMultiple === 'number') {
      baseClient = {
        ...baseClient,
        exitMultiple: Math.max(1, rawEbitda.exitMultiple),
      };
    }
    importedModules.push('EBITDA Bridge');
  }

  // Restore parameter checklist provenance metadata if present
  const rawChecklistMeta = root.parameter_checklist_meta as Record<string, unknown> | undefined;
  const rawChecklistStatus = root.parameter_checklist_status as Record<string, unknown> | undefined;
  let importedChecklist = baseClient.parameterChecklist;
  const validSources = new Set(['client_hard', 'open_source', 'system_proposed', 'pending']);

  if (rawChecklistMeta && typeof rawChecklistMeta === 'object') {
    const parsed: Record<string, { verified: boolean; source: 'client_hard' | 'open_source' | 'system_proposed' | 'pending' }> = {};
    Object.entries(rawChecklistMeta).forEach(([k, v]) => {
      if (v && typeof v === 'object') {
        const entry = v as Record<string, unknown>;
        const src = String(entry.source || 'system_proposed');
        parsed[k] = {
          verified: Boolean(entry.verified),
          source: (validSources.has(src) ? src : 'system_proposed') as
            | 'client_hard'
            | 'open_source'
            | 'system_proposed'
            | 'pending',
        };
      }
    });
    if (Object.keys(parsed).length > 0) {
      importedChecklist = parsed;
    }
  } else if (rawChecklistStatus && typeof rawChecklistStatus === 'object') {
    const parsed: Record<string, { verified: boolean; source: 'client_hard' | 'open_source' | 'system_proposed' | 'pending' }> = {};
    Object.entries(rawChecklistStatus).forEach(([k, v]) => {
      if (v && typeof v === 'object') {
        const entry = v as Record<string, unknown>;
        const src = String(entry.source || 'system_proposed');
        parsed[k] = {
          verified: Boolean(entry.verified),
          source: (validSources.has(src) ? src : 'system_proposed') as
            | 'client_hard'
            | 'open_source'
            | 'system_proposed'
            | 'pending',
        };
      }
    });
    if (Object.keys(parsed).length > 0) {
      importedChecklist = parsed;
    }
  }

  baseClient = {
    ...baseClient,
    importedModels: overrides,
    ...(importedChecklist ? { parameterChecklist: importedChecklist } : {}),
    dataSourceTag: {
      es: `PAQUETE JSON INTEGRADO · ${importedModules.length} MÓDULOS CALIBRADOS`,
      en: `INTEGRATED JSON PACKAGE · ${importedModules.length} MODULES CALIBRATED`,
    },
    activePackage: extractJsonPackageMeta(
      root,
      `${baseClient.clientName.split('·')[0].split('—')[0].trim()} · JSON`,
      sourceFileName,
      updatedRecords?.length,
      importedModules
    ),
  };

  return {
    updatedClient: baseClient,
    updatedRecords,
    importedModules,
    isNewClient,
  };
}

export function buildFullPackageTemplate(
  client: ClientDatasetProfile,
  records: SyntheticRecord[]
) {
  const ov = client.importedModels || {};
  return {
    package_meta: {
      name: client.activePackage?.name || `${client.id}_paquete_completo`,
      version: client.activePackage?.version || 'v1.0',
      exportedAt: new Date().toISOString(),
      recordCount: records.length,
    },
    client_profile: {
      id: client.id,
      clientName: client.clientName,
      industry: client.industry,
      currency: client.currency,
      activeUsers: client.activeUsers,
      annualArpuUsd: client.annualArpuUsd,
      baseRetentionPct: client.baseRetentionPct,
      baseMarginPct: client.baseMarginPct,
      exitMultiple: client.exitMultiple,
      volatilityPct: client.volatilityPct,
      criticalWindowLabel: client.criticalWindowLabel,
      hazardPeaks: client.hazardPeaks,
    },
    dataset_registros: records,
    montecarlo_params: client.monteCarlo,
    benefits: client.benefits,
    benefitAdoptionRate: ov.benefits?.adoptionRate ?? 68,
    segments: client.segments,
    churn_params: {
      sinLogin: ov.churn?.sinLogin ?? 6.5,
      loginsSem: ov.churn?.loginsSem ?? 3.4,
      entregasPct: ov.churn?.entregasPct ?? 70,
      mora: ov.churn?.mora ?? 9,
      notas: ov.churn?.notas ?? 4.9,
      cargaLaboral: ov.churn?.cargaLaboral ?? 38,
      financiamiento: ov.churn?.financiamiento ?? 'Todos',
      bimestre: ov.churn?.bimestre ?? 6,
    },
    cohorts_params: {
      params: {
        becas: ov.cohorts?.params?.becas ?? 15,
        tutoria: ov.cohorts?.params?.tutoria ?? 20,
        morosidad: ov.cohorts?.params?.morosidad ?? 12,
        flexibilidad: ov.cohorts?.params?.flexibilidad ?? 18,
      },
      cohort_profiles: ov.cohorts?.cohort_profiles ?? [],
    },
    markov_inputs: {
      inputs: {
        cohort_size: ov.markov?.cohort_size ?? 10000,
        adoption_rate_pct: ov.markov?.adoption_rate_pct ?? 38,
        churn_reduction_pct: ov.markov?.churn_reduction_pct ?? 22,
        graduation_boost_pct: ov.markov?.graduation_boost_pct ?? 14,
        horizon_bimesters: ov.markov?.horizon_bimesters ?? 24,
      },
      transition_matrix: ov.markov?.transition_matrix ?? {
        Q: [
          [0.845, 0.085, 0.015],
          [0.24, 0.54, 0.075],
          [0.14, 0.16, 0.48],
        ],
        R: [
          [0.043, 0.012],
          [0.135, 0.01],
          [0.215, 0.005],
        ],
      },
    },
    discrete_choice_inputs: {
      inputs: {
        target_population: ov.discrete?.target_population ?? 10000,
        beta_friction: ov.discrete?.beta_friction ?? -1.2,
        beta_value: ov.discrete?.beta_value ?? 1.45,
        activation_friction_0_10: ov.discrete?.activation_friction_0_10 ?? 4.0,
        logit_scale: ov.discrete?.logit_scale ?? 1.0,
      },
      alternatives: ov.discrete?.alternatives ?? [],
    },
    queueing_inputs: {
      inputs: {
        arrival_rate_lambda_hr: ov.queueing?.arrival_rate_lambda_hr ?? 85,
        service_rate_mu_hr: ov.queueing?.service_rate_mu_hr ?? 18,
        servers_c: ov.queueing?.servers_c ?? 5,
        patience_threshold_hrs: ov.queueing?.patience_threshold_hrs ?? 6.0,
      },
      unit_costs: {
        abandonCost: ov.queueing?.abandonCost ?? 120000,
        serverCostMonthly: ov.queueing?.serverCostMonthly ?? 850000,
      },
    },
    bayesian_inputs: {
      inputs: {
        metric: ov.bayesian?.metric ?? 'ret_b6',
        prior_mean_pct: ov.bayesian?.prior_mean_pct ?? 62.0,
        prior_strength_kappa0: ov.bayesian?.prior_strength_kappa0 ?? 120,
        between_segment_tau_pp: ov.bayesian?.between_segment_tau_pp ?? 6.5,
        field_observed_mean_pct: ov.bayesian?.field_observed_mean_pct ?? 66.5,
        field_sample_n: ov.bayesian?.field_sample_n ?? 240,
      },
    },
    ebitda_inputs: {
      pricingVal: ov.ebitda?.pricingVal ?? 3.2,
      retentionVal: ov.ebitda?.retentionVal ?? 4.5,
      opexVal: ov.ebitda?.opexVal ?? 3.5,
      exitMultiple: client.exitMultiple,
    },
  };
}
