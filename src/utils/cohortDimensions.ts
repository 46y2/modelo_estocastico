import type {
  BenefitLever,
  ClientDatasetProfile,
  Language,
  SyntheticRecord,
} from '../data/advisoryData';
import {
  formatDuracionLabel,
  inferAcademicModalidad,
  inferAcademicNivel,
  IPLACEX_CAREER_CATALOG,
} from '../data/educationCatalog';

export type AnalysisDimensionKey =
  | 'segment'
  | 'escuela'
  | 'nivel'
  | 'modalidad'
  | 'duracion'
  | 'carrera';

export interface AnalysisGroupItem {
  id: string;
  kind: AnalysisDimensionKey;
  name: string;
  subtitle: string;
  sharePct: number;
  usersCount: number;
  arpuAnnual: number;
  baseChurnPct: number;
  baseRetentionPct: number;
  engagementScore: number;
  belongingScore: number;
  priceSensitivity: number;
  primaryDriver: string;
  surveyProbe: string;
  sensitivity: {
    becas: number;
    tutoria: number;
    morosidad: number;
    flexibilidad: number;
  };
  crossBreakdown: { label: string; pct: number }[];
}

function topBreakdownFromRecords(
  rows: SyntheticRecord[],
  picker: (r: SyntheticRecord) => string | undefined,
  maxItems = 3
): { label: string; pct: number }[] {
  if (rows.length === 0) return [];
  const counts = new Map<string, number>();
  rows.forEach((r) => {
    const val = (picker(r) || '').trim();
    if (!val) return;
    counts.set(val, (counts.get(val) || 0) + 1);
  });
  const total = Array.from(counts.values()).reduce((a, b) => a + b, 0) || 1;
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxItems)
    .map(([label, cnt]) => ({ label, pct: Math.round((cnt / total) * 100) }));
}

function normalizeShares(weights: number[]): number[] {
  if (weights.length === 0) return [];
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const rounded = weights.map((w) => Math.max(1, Math.round((w / total) * 100)));
  const diff = 100 - rounded.reduce((a, b) => a + b, 0);
  if (diff !== 0) {
    let maxIdx = 0;
    for (let i = 1; i < rounded.length; i++) {
      if (rounded[i] > rounded[maxIdx]) maxIdx = i;
    }
    rounded[maxIdx] = Math.max(1, rounded[maxIdx] + diff);
  }
  return rounded;
}

export function buildAnalysisGroups(
  activeClient: ClientDatasetProfile,
  records: SyntheticRecord[],
  dimension: AnalysisDimensionKey,
  lang: Language
): AnalysisGroupItem[] {
  const isEdu = activeClient.industry === 'education' || records.some((r) => Boolean(r.carrera || r.area));

  // 1. SEGMENTS (K-Means clusters enriched with live record cohort breakdown)
  if (dimension === 'segment') {
    const segs = activeClient.segments;
    const rawShares = segs.map((s) => s.sharePct);
    const shares = normalizeShares(rawShares);

    return segs.map((seg, idx) => {
      const sharePct = shares[idx];
      const usersCount = Math.max(1, Math.round((activeClient.activeUsers * sharePct) / 100));
      const matched = records.filter(
        (r) =>
          r.segment.trim().toLowerCase() === seg.name.es.trim().toLowerCase() ||
          r.segment.trim().toLowerCase() === seg.name.en.trim().toLowerCase()
      );
      const cross = isEdu
        ? topBreakdownFromRecords(matched, (r) => r.area || r.modalidad)
        : topBreakdownFromRecords(matched, (r) =>
            r.tenureMonths <= 6
              ? lang === 'es'
                ? 'Cohorte 1–6m'
                : '1–6m Cohort'
              : r.tenureMonths <= 12
                ? lang === 'es'
                  ? 'Cohorte 7–12m'
                  : '7–12m Cohort'
                : lang === 'es'
                  ? 'Cohorte >12m'
                  : '>12m Cohort'
          );

      const fallbackCross =
        cross.length > 0
          ? cross
          : isEdu
            ? [
                { label: 'Administración y Negocios', pct: 34 },
                { label: 'Tecnología', pct: 29 },
                { label: 'Salud', pct: 18 },
              ]
            : [{ label: lang === 'es' ? 'Base Activa' : 'Active Base', pct: 100 }];

      return {
        id: seg.id,
        kind: 'segment',
        name: seg.name[lang],
        subtitle: `${sharePct}% ${lang === 'es' ? 'base' : 'share'} · ${usersCount.toLocaleString()} ${activeClient.monteCarlo.unitLabel}`,
        sharePct,
        usersCount,
        arpuAnnual: seg.arpuAnnual,
        baseChurnPct: seg.baseChurnPct,
        baseRetentionPct: +(100 - seg.baseChurnPct).toFixed(1),
        engagementScore: seg.engagementScore,
        belongingScore: seg.belongingScore,
        priceSensitivity: seg.priceSensitivity,
        primaryDriver: seg.primaryDriver[lang],
        surveyProbe: seg.surveyProbe[lang],
        sensitivity: {
          becas: +(0.18 + (seg.priceSensitivity / 100) * 0.34).toFixed(2),
          tutoria: +(0.22 + ((100 - seg.engagementScore) / 100) * 0.28).toFixed(2),
          morosidad: +(0.15 + (seg.priceSensitivity / 100) * 0.32).toFixed(2),
          flexibilidad: +(0.18 + ((100 - seg.belongingScore) / 100) * 0.25).toFixed(2),
        },
        crossBreakdown: fallbackCross,
      };
    });
  }

  // 2. COHORT DIMENSIONS (Escuela, Nivel, Modalidad, Duración, Carrera)
  interface LeafAcc {
    key: string;
    weight: number;
    arpu: number;
    churn: number;
    eng: number;
    bel: number;
    priceSens: number;
    driver: string;
    sens: { becas: number; tutoria: number; morosidad: number; flexibilidad: number };
    rows: SyntheticRecord[];
  }

  const bucket = new Map<string, LeafAcc[]>();

  const pushBucket = (groupKey: string, leaf: LeafAcc) => {
    const arr = bucket.get(groupKey) || [];
    arr.push(leaf);
    bucket.set(groupKey, arr);
  };

  if (isEdu) {
    const careerRecords = records.filter((r) => Boolean(r.carrera || r.area));
    const seenCareers = new Set<string>();

    IPLACEX_CAREER_CATALOG.forEach((prog) => {
      const matched = careerRecords.filter(
        (r) =>
          r.carreraId === prog.carreraId ||
          (r.carrera && r.carrera.toLowerCase() === prog.carrera.toLowerCase())
      );
      seenCareers.add(prog.carreraId);
      seenCareers.add(prog.carrera.toLowerCase());

      const first = matched[0];
      const area = first?.area || prog.area;
      const durBim = first?.duracionBimestres || prog.duracionBimestres;
      const durAnos = first?.duracionAnos || prog.duracionAnos;
      const arancelClp = first?.arancelAnualPromedioClp || prog.arancelAnualPromedioClp;
      const nivel = inferAcademicNivel(prog.carrera, durAnos, first?.nivel);
      const modalidad = inferAcademicModalidad(prog.carrera, area, first?.modalidad);
      const durLabel = formatDuracionLabel(durBim, durAnos);

      const n = matched.length;
      const arpu =
        n > 0
          ? Math.round((matched.reduce((s, r) => s + r.monthlySpendUsd, 0) / n) * 12)
          : Math.round(arancelClp / 950);
      const churn =
        n > 0
          ? matched.reduce((s, r) => s + r.churnRiskPct, 0) / n
          : 100 - prog.baselineM12;
      const eng = n > 0 ? matched.reduce((s, r) => s + r.engagementIdx, 0) / n : 68;
      const bel = n > 0 ? matched.reduce((s, r) => s + r.belongingIdx, 0) / n : 58;
      const priceSens = Math.min(92, Math.max(35, Math.round(45 + prog.sensitivity.becas * 90)));

      const groupKey =
        dimension === 'escuela'
          ? area
          : dimension === 'nivel'
            ? nivel
            : dimension === 'modalidad'
              ? modalidad
              : dimension === 'duracion'
                ? durLabel
                : `${prog.carreraId} · ${prog.carrera}`;

      pushBucket(groupKey, {
        key: groupKey,
        weight: n > 0 ? n * 12 + prog.baselineShareWeight : prog.baselineShareWeight,
        arpu,
        churn,
        eng,
        bel,
        priceSens,
        driver: prog.riskFactor,
        sens: prog.sensitivity,
        rows: matched,
      });
    });

    // Extra uploaded careers outside catalog
    careerRecords.forEach((r) => {
      const cName = (r.carrera || r.area || 'General').trim();
      if ((r.carreraId && seenCareers.has(r.carreraId)) || seenCareers.has(cName.toLowerCase())) {
        return;
      }
      const area = r.area || 'General';
      const durBim = r.duracionBimestres || 10;
      const durAnos = r.duracionAnos || +(durBim / 5).toFixed(1);
      const nivel = inferAcademicNivel(cName, durAnos, r.nivel);
      const modalidad = inferAcademicModalidad(cName, area, r.modalidad);
      const durLabel = formatDuracionLabel(durBim, durAnos);
      const groupKey =
        dimension === 'escuela'
          ? area
          : dimension === 'nivel'
            ? nivel
            : dimension === 'modalidad'
              ? modalidad
              : dimension === 'duracion'
                ? durLabel
                : r.carreraId
                  ? `${r.carreraId} · ${cName}`
                  : cName;

      pushBucket(groupKey, {
        key: groupKey,
        weight: 8,
        arpu: Math.max(200, Math.round(r.monthlySpendUsd * 12)),
        churn: r.churnRiskPct,
        eng: r.engagementIdx,
        bel: r.belongingIdx,
        priceSens: 64,
        driver: `${area} · ${modalidad}`,
        sens: { becas: 0.28, tutoria: 0.30, morosidad: 0.26, flexibilidad: 0.28 },
        rows: [r],
      });
    });
  } else {
    // Non-education fallback cohorts by Tenure / Value Tier from records
    const cohorts: { key: string; rows: SyntheticRecord[]; driver: string; baseChurn: number }[] = [
      {
        key: lang === 'es' ? 'Cohorte Temprana (1–6m)' : 'Early Cohort (1–6m)',
        rows: records.filter((r) => r.tenureMonths <= 6),
        driver: lang === 'es' ? 'Fricción de onboarding y baja adopción inicial' : 'Onboarding & early habit friction',
        baseChurn: Math.min(55, Math.round((100 - activeClient.baseRetentionPct) * 1.35)),
      },
      {
        key: lang === 'es' ? 'Cohorte Consolidación (7–14m)' : 'Mid Cohort (7–14m)',
        rows: records.filter((r) => r.tenureMonths > 6 && r.tenureMonths <= 14),
        driver: lang === 'es' ? 'Elasticidad precio en renovación de ciclo' : 'Renewal price elasticity',
        baseChurn: Math.round(100 - activeClient.baseRetentionPct),
      },
      {
        key: lang === 'es' ? 'Cohorte Madura (>14m)' : 'Mature Cohort (>14m)',
        rows: records.filter((r) => r.tenureMonths > 14),
        driver: lang === 'es' ? 'Retención por pertenencia y beneficios acumulados' : 'Belonging & accumulated benefits',
        baseChurn: Math.max(8, Math.round((100 - activeClient.baseRetentionPct) * 0.65)),
      },
    ];

    cohorts.forEach((c) => {
      const n = c.rows.length;
      pushBucket(c.key, {
        key: c.key,
        weight: Math.max(10, n || 15),
        arpu:
          n > 0
            ? Math.round((c.rows.reduce((s, r) => s + r.monthlySpendUsd, 0) / n) * 12)
            : activeClient.annualArpuUsd,
        churn:
          n > 0 ? c.rows.reduce((s, r) => s + r.churnRiskPct, 0) / n : c.baseChurn,
        eng: n > 0 ? c.rows.reduce((s, r) => s + r.engagementIdx, 0) / n : 68,
        bel: n > 0 ? c.rows.reduce((s, r) => s + r.belongingIdx, 0) / n : 60,
        priceSens: 58,
        driver: c.driver,
        sens: { becas: 0.28, tutoria: 0.28, morosidad: 0.26, flexibilidad: 0.24 },
        rows: c.rows,
      });
    });
  }

  let entries = Array.from(bucket.entries()).map(([name, leaves]) => {
    const totalW = leaves.reduce((s, l) => s + l.weight, 0) || 1;
    const allRows = leaves.flatMap((l) => l.rows);
    const arpuAnnual = Math.round(leaves.reduce((s, l) => s + l.arpu * l.weight, 0) / totalW);
    const baseChurnPct = +(leaves.reduce((s, l) => s + l.churn * l.weight, 0) / totalW).toFixed(1);
    const engagementScore = Math.round(leaves.reduce((s, l) => s + l.eng * l.weight, 0) / totalW);
    const belongingScore = Math.round(leaves.reduce((s, l) => s + l.bel * l.weight, 0) / totalW);
    const priceSensitivity = Math.round(leaves.reduce((s, l) => s + l.priceSens * l.weight, 0) / totalW);
    const becas = +(leaves.reduce((s, l) => s + l.sens.becas * l.weight, 0) / totalW).toFixed(2);
    const tutoria = +(leaves.reduce((s, l) => s + l.sens.tutoria * l.weight, 0) / totalW).toFixed(2);
    const morosidad = +(leaves.reduce((s, l) => s + l.sens.morosidad * l.weight, 0) / totalW).toFixed(2);
    const flexibilidad = +(leaves.reduce((s, l) => s + l.sens.flexibilidad * l.weight, 0) / totalW).toFixed(2);

    const dominantDriver = [...leaves].sort((a, b) => b.churn - a.churn)[0]?.driver || 'Riesgo operativo de cohorte';
    const segBreakdown = topBreakdownFromRecords(allRows, (r) => r.segment, 3);
    const fallbackSegs =
      segBreakdown.length > 0
        ? segBreakdown
        : activeClient.segments.slice(0, 3).map((s) => ({
            label: s.name[lang],
            pct: s.sharePct,
          }));

    return {
      name,
      totalW,
      programsCount: leaves.length,
      sampleCount: allRows.length,
      arpuAnnual,
      baseChurnPct,
      engagementScore,
      belongingScore,
      priceSensitivity,
      driver: dominantDriver,
      sens: { becas, tutoria, morosidad, flexibilidad },
      crossBreakdown: fallbackSegs,
    };
  });

  // Sort by weight descending (and cap Carrera view to top 12 for clean 2D map & optimizer matrix)
  entries.sort((a, b) => b.totalW - a.totalW);
  if (dimension === 'carrera' && entries.length > 12) {
    entries = entries.slice(0, 12);
  }

  const shares = normalizeShares(entries.map((e) => e.totalW));

  return entries.map((e, idx) => {
    const sharePct = shares[idx];
    const usersCount = Math.max(1, Math.round((activeClient.activeUsers * sharePct) / 100));
    const slug = e.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32);
    return {
      id: `coh-${dimension}-${idx}-${slug}`,
      kind: dimension,
      name: e.name,
      subtitle: isEdu
        ? `${sharePct}% ${lang === 'es' ? 'base' : 'share'} · ${e.programsCount} ${
            e.programsCount === 1
              ? lang === 'es'
                ? 'carrera'
                : 'program'
              : lang === 'es'
                ? 'carreras'
                : 'programs'
          }`
        : `${sharePct}% ${lang === 'es' ? 'base' : 'share'} · ${usersCount.toLocaleString()} ${activeClient.monteCarlo.unitLabel}`,
      sharePct,
      usersCount,
      arpuAnnual: e.arpuAnnual,
      baseChurnPct: e.baseChurnPct,
      baseRetentionPct: +(100 - e.baseChurnPct).toFixed(1),
      engagementScore: e.engagementScore,
      belongingScore: e.belongingScore,
      priceSensitivity: e.priceSensitivity,
      primaryDriver: e.driver,
      surveyProbe:
        lang === 'es'
          ? `Encuesta cohorte: validar fricción en "${e.crossBreakdown[0]?.label || e.name}" (${e.baseChurnPct}% churn)`
          : `Cohort probe: test friction in "${e.crossBreakdown[0]?.label || e.name}" (${e.baseChurnPct}% churn)`,
      sensitivity: e.sens,
      crossBreakdown: e.crossBreakdown,
    };
  });
}

/**
 * Computes differential benefit affinity multiplier (0.60x – 1.45x) for a specific Segment or Cohort
 * based on benefit category/mechanics vs the group's structural vulnerabilities.
 */
export function computeBenefitGroupAffinity(
  benefit: BenefitLever,
  group: AnalysisGroupItem
): number {
  const cat = `${benefit.category.es} ${benefit.category.en} ${benefit.name.es} ${benefit.name.en}`.toLowerCase();

  const priceFactor = group.priceSensitivity / 60; // ~0.6 to 1.5
  const engDeficitFactor = (100 - group.engagementScore) / 35; // higher when engagement is low
  const belDeficitFactor = (100 - group.belongingScore) / 42; // higher when belonging is low
  const churnFactor = group.baseChurnPct / 26; // higher risk = higher marginal salvage room

  let score = 0.85 + 0.15 * churnFactor;

  if (
    cat.includes('financ') ||
    cat.includes('cuota') ||
    cat.includes('beca') ||
    cat.includes('billing') ||
    cat.includes('shield') ||
    cat.includes('alivio')
  ) {
    score = 0.55 + 0.55 * priceFactor + 0.25 * churnFactor;
  } else if (
    cat.includes('tutor') ||
    cat.includes('académ') ||
    cat.includes('academic') ||
    cat.includes('hábito') ||
    cat.includes('habit') ||
    cat.includes('onboarding') ||
    cat.includes('asist')
  ) {
    score = 0.58 + 0.42 * engDeficitFactor + 0.28 * group.sensitivity.tutoria * 2.2;
  } else if (
    cat.includes('empleab') ||
    cat.includes('career') ||
    cat.includes('credencial') ||
    cat.includes('employer') ||
    cat.includes('valor') ||
    cat.includes('reconvers')
  ) {
    score = 0.72 + 0.35 * (group.engagementScore / 70) + 0.20 * group.sensitivity.flexibilidad * 1.8;
  } else if (
    cat.includes('pertenencia') ||
    cat.includes('comunidad') ||
    cat.includes('belong') ||
    cat.includes('club') ||
    cat.includes('perks') ||
    cat.includes('cotidiano') ||
    cat.includes('refer')
  ) {
    score = 0.58 + 0.48 * belDeficitFactor + 0.22 * priceFactor;
  }

  return Math.max(0.55, Math.min(1.48, +score.toFixed(2)));
}

/**
 * Generates an intelligent default Benefit -> Group targeting matrix (selecting groups where affinity >= 0.96
 * or the top half most responsive groups for each benefit) so targeted rollout immediately optimizes ROI.
 */
export function buildDefaultTargetedAssignment(
  benefits: BenefitLever[],
  groups: AnalysisGroupItem[]
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (groups.length === 0) return out;

  benefits.forEach((b) => {
    if (!b.defaultActive) {
      out[b.id] = [];
      return;
    }
    const scored = groups
      .map((g) => ({ id: g.id, aff: computeBenefitGroupAffinity(b, g) }))
      .sort((a, bItem) => bItem.aff - a.aff);

    const targetCount = Math.max(1, Math.min(groups.length, Math.ceil(groups.length * 0.6)));
    const selectedIds = scored
      .filter((item, idx) => item.aff >= 0.98 || idx < targetCount)
      .map((item) => item.id);

    out[b.id] = selectedIds;
  });

  return out;
}

export type ScopeDimensionKey = 'all' | AnalysisDimensionKey;

export interface ScopeDimensionTab {
  key: AnalysisDimensionKey;
  label: string;
  shortLabel: string;
}

/**
 * Single source of truth for Segment & Cohort filter tabs across every model page.
 */
export function getScopeDimensionTabs(
  activeClient: ClientDatasetProfile,
  records: SyntheticRecord[],
  lang: Language,
  options?: { includeCarrera?: boolean }
): ScopeDimensionTab[] {
  const isEdu =
    activeClient.industry === 'education' ||
    records.some((r) => Boolean(r.carrera || r.area));

  if (isEdu) {
    const tabs: ScopeDimensionTab[] = [
      {
        key: 'segment',
        label: lang === 'es' ? 'Segmento' : 'Segment',
        shortLabel: lang === 'es' ? 'Segmento' : 'Segment',
      },
      {
        key: 'escuela',
        label: lang === 'es' ? 'Cohorte: Escuela' : 'Cohort: School',
        shortLabel: lang === 'es' ? 'Escuela' : 'School',
      },
      {
        key: 'nivel',
        label: lang === 'es' ? 'Cohorte: Nivel' : 'Cohort: Level',
        shortLabel: lang === 'es' ? 'Nivel' : 'Level',
      },
      {
        key: 'modalidad',
        label: lang === 'es' ? 'Cohorte: Modalidad' : 'Cohort: Modality',
        shortLabel: lang === 'es' ? 'Modalidad' : 'Modality',
      },
      {
        key: 'duracion',
        label: lang === 'es' ? 'Cohorte: Duración' : 'Cohort: Duration',
        shortLabel: lang === 'es' ? 'Duración' : 'Duration',
      },
    ];
    if (options?.includeCarrera) {
      tabs.push({
        key: 'carrera',
        label: lang === 'es' ? 'Cohorte: Carrera' : 'Cohort: Program',
        shortLabel: lang === 'es' ? 'Carrera' : 'Program',
      });
    }
    return tabs;
  }

  return [
    {
      key: 'segment',
      label: lang === 'es' ? 'Segmento' : 'Segment',
      shortLabel: lang === 'es' ? 'Segmento' : 'Segment',
    },
    {
      key: 'escuela',
      label: lang === 'es' ? 'Cohorte: Antigüedad' : 'Cohort: Tenure',
      shortLabel: lang === 'es' ? 'Antigüedad' : 'Tenure',
    },
  ];
}

/**
 * Filters raw SyntheticRecord[] rows matching a selected Segment or Cohort AnalysisGroupItem.
 */
export function filterRecordsByGroup(
  records: SyntheticRecord[],
  group: AnalysisGroupItem | null,
  activeClient?: ClientDatasetProfile
): SyntheticRecord[] {
  if (!group) return records;
  const targetLower = group.name.trim().toLowerCase();

  if (group.kind === 'segment') {
    const segObj = activeClient?.segments.find((s) => s.id === group.id);
    const esName = segObj?.name.es.trim().toLowerCase();
    const enName = segObj?.name.en.trim().toLowerCase();
    return records.filter((r) => {
      const seg = r.segment.trim().toLowerCase();
      return seg === targetLower || (esName && seg === esName) || (enName && seg === enName);
    });
  }

  const isEdu =
    activeClient?.industry === 'education' ||
    records.some((r) => Boolean(r.carrera || r.area));

  if (!isEdu) {
    // Non-education tenure cohorts
    if (targetLower.includes('1–6') || targetLower.includes('temprana') || targetLower.includes('early')) {
      return records.filter((r) => r.tenureMonths <= 6);
    }
    if (targetLower.includes('7–14') || targetLower.includes('consolid') || targetLower.includes('mid')) {
      return records.filter((r) => r.tenureMonths > 6 && r.tenureMonths <= 14);
    }
    return records.filter((r) => r.tenureMonths > 14);
  }

  return records.filter((r) => {
    const cName = r.carrera || r.area || '';
    const area = r.area || 'General';
    const durBim = r.duracionBimestres || 10;
    const durAnos = r.duracionAnos || +(durBim / 5).toFixed(1);
    if (group.kind === 'escuela') {
      return area.trim().toLowerCase() === targetLower;
    }
    if (group.kind === 'nivel') {
      return inferAcademicNivel(cName, durAnos, r.nivel).trim().toLowerCase() === targetLower;
    }
    if (group.kind === 'modalidad') {
      return inferAcademicModalidad(cName, area, r.modalidad).trim().toLowerCase() === targetLower;
    }
    if (group.kind === 'duracion') {
      return formatDuracionLabel(durBim, durAnos).trim().toLowerCase() === targetLower;
    }
    if (group.kind === 'carrera') {
      const fullLabel = r.carreraId ? `${r.carreraId} · ${cName}` : cName;
      return (
        fullLabel.trim().toLowerCase() === targetLower ||
        cName.trim().toLowerCase() === targetLower
      );
    }
    return true;
  });
}

/**
 * Derives a mathematically coherent scoped ClientDatasetProfile when filtering
 * cross-model synthesis (General Analysis) to a specific Segment or Cohort.
 */
export function buildScopedClientProfile(
  activeClient: ClientDatasetProfile,
  group: AnalysisGroupItem | null
): ClientDatasetProfile {
  if (!group) return activeClient;

  const share = Math.max(0.03, group.sharePct / 100);
  const baseMc = activeClient.monteCarlo;
  const baseAvgChurn = Math.max(8, 100 - baseMc.retBase);
  const liftMult = Math.max(0.75, Math.min(1.45, group.baseChurnPct / baseAvgChurn));
  const arpuRatio = group.arpuAnnual / Math.max(1, activeClient.annualArpuUsd);
  const retGap = baseMc.targetRetPct - baseMc.retBase;
  const retDelta = group.baseRetentionPct - activeClient.baseRetentionPct;

  const scopedCohortMatrix = activeClient.cohortMatrix.map((row) =>
    row.map((val, colIdx) =>
      colIdx === 0 ? 100 : Math.min(99, Math.max(20, +(val + retDelta * (colIdx / Math.max(1, row.length - 1))).toFixed(1)))
    )
  );

  return {
    ...activeClient,
    activeUsers: group.usersCount,
    annualArpuUsd: group.arpuAnnual,
    baseRetentionPct: group.baseRetentionPct,
    cohortMatrix: scopedCohortMatrix,
    monteCarlo: {
      ...baseMc,
      matricula: Math.max(150, Math.round(baseMc.matricula * share)),
      retBase: +group.baseRetentionPct.toFixed(1),
      arancelM: +Math.max(0.04, baseMc.arancelM * arpuRatio).toFixed(2),
      capexM: +Math.max(1, baseMc.capexM * Math.max(0.25, share)).toFixed(1),
      opexM: +Math.max(0, baseMc.opexM * share).toFixed(1),
      liftMedia: +(baseMc.liftMedia * liftMult).toFixed(1),
      targetRetPct: +Math.min(95, Math.max(45, group.baseRetentionPct + retGap)).toFixed(1),
    },
  };
}

