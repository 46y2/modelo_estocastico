import { useEffect, useMemo, useState, type ChangeEvent, type MouseEvent } from 'react';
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
  translations,
} from '../data/advisoryData';
import {
  type AnalysisDimensionKey,
  buildAnalysisGroups,
  buildDefaultTargetedAssignment,
  computeBenefitGroupAffinity,
} from '../utils/cohortDimensions';

export type AnalyticalModelRoute =
  | 'benefits'
  | 'segmentation'
  | 'ebitda';

interface ModelDetailPageProps {
  model: AnalyticalModelRoute;
  lang: Language;
  activeClient: ClientDatasetProfile;
  records: SyntheticRecord[];
  onCalibrateFromRecords: (
    rows: SyntheticRecord[],
    sourceInfo?: { name?: string; fileName?: string; sourceType?: 'csv' | 'json_package' }
  ) => void;
  onShowTooltip: (e: MouseEvent<SVGElement>, label: string, value: string) => void;
  onHideTooltip: () => void;
  onOpenGeneralReport?: () => void;
}

export function ModelDetailPage({
  model,
  lang,
  activeClient,
  records,
  onCalibrateFromRecords,
  onShowTooltip,
  onHideTooltip,
  onOpenGeneralReport,
}: ModelDetailPageProps) {
  const t = translations[lang];
  const [fileMsg, setFileMsg] = useState<string>('');

  const isEduClient = useMemo(
    () => activeClient.industry === 'education' || records.some((r) => Boolean(r.carrera || r.area)),
    [activeClient, records]
  );

  // Perspective selectors
  const [segDimension, setSegDimension] = useState<AnalysisDimensionKey>('segment');
  const [benefitDimension, setBenefitDimension] = useState<AnalysisDimensionKey>('segment');
  const [benefitTargetMode, setBenefitTargetMode] = useState<'targeted' | 'aggregate'>('targeted');
  const [focusedBenefitGroupId, setFocusedBenefitGroupId] = useState<string>('ALL');

  // Model: Benefits Optimizer
  const [activeBenefitIds, setActiveBenefitIds] = useState<string[]>(() =>
    activeClient.benefits.filter((b) => b.defaultActive).map((b) => b.id)
  );
  const [targetedMap, setTargetedMap] = useState<Record<string, string[]>>({});
  const [benefitAdoptionRate, setBenefitAdoptionRate] = useState<number>(68);

  // Model: EBITDA Bridge
  const [ebitdaScopeDim, setEbitdaScopeDim] = useState<'all' | AnalysisDimensionKey>('all');
  const [ebitdaScopeGroupId, setEbitdaScopeGroupId] = useState<string>('ALL');
  const [pricingVal, setPricingVal] = useState<number>(3.2);
  const [retentionVal, setRetentionVal] = useState<number>(4.5);
  const [opexVal, setOpexVal] = useState<number>(3.5);

  const dimensionTabs = useMemo<{ key: AnalysisDimensionKey; label: string; shortLabel: string }[]>(() => {
    if (isEduClient) {
      return [
        {
          key: 'segment',
          label: lang === 'es' ? 'Segmentos Latentes' : 'Latent Segments',
          shortLabel: lang === 'es' ? 'Segmentos' : 'Segments',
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
        {
          key: 'carrera',
          label: lang === 'es' ? 'Cohorte: Carrera (Top 12)' : 'Cohort: Program (Top 12)',
          shortLabel: lang === 'es' ? 'Carrera' : 'Program',
        },
      ];
    }
    return [
      {
        key: 'segment',
        label: lang === 'es' ? 'Segmentos Latentes' : 'Latent Segments',
        shortLabel: lang === 'es' ? 'Segmentos' : 'Segments',
      },
      {
        key: 'escuela',
        label: lang === 'es' ? 'Cohorte: Antigüedad' : 'Cohort: Tenure',
        shortLabel: lang === 'es' ? 'Cohorte Antigüedad' : 'Tenure Cohort',
      },
    ];
  }, [isEduClient, lang]);

  // Reset client-dependent defaults
  useEffect(() => {
    setActiveBenefitIds(
      activeClient.benefits.filter((b) => b.defaultActive).map((b) => b.id)
    );
    const impBen = activeClient.importedModels?.benefits;
    setBenefitAdoptionRate(impBen?.adoptionRate ?? 68);
    const impEb = activeClient.importedModels?.ebitda;
    setPricingVal(impEb?.pricingVal ?? 3.2);
    setRetentionVal(impEb?.retentionVal ?? 4.5);
    setOpexVal(impEb?.opexVal ?? 3.5);
    setFileMsg('');
    setSegDimension('segment');
    setBenefitDimension('segment');
    setFocusedBenefitGroupId('ALL');
    setEbitdaScopeDim('all');
    setEbitdaScopeGroupId('ALL');
  }, [activeClient]);

  const benefitGroups = useMemo(
    () => buildAnalysisGroups(activeClient, records, benefitDimension, lang),
    [activeClient, records, benefitDimension, lang]
  );

  const segGroups = useMemo(
    () => buildAnalysisGroups(activeClient, records, segDimension, lang),
    [activeClient, records, segDimension, lang]
  );

  const ebitdaGroups = useMemo(
    () =>
      ebitdaScopeDim === 'all'
        ? buildAnalysisGroups(activeClient, records, 'segment', lang)
        : buildAnalysisGroups(activeClient, records, ebitdaScopeDim, lang),
    [activeClient, records, ebitdaScopeDim, lang]
  );

  // Initialize / refresh targeted Benefit x Group map whenever client or benefitGroups dimension changes
  useEffect(() => {
    const defaults = buildDefaultTargetedAssignment(activeClient.benefits, benefitGroups);
    setTargetedMap(defaults);
    setFocusedBenefitGroupId('ALL');
  }, [activeClient, benefitGroups]);

  // Sync activeBenefitIds when targetedMap updates
  const getEffectiveMap = useMemo(() => {
    const map: Record<string, string[]> = {};
    const allGroupIds = benefitGroups.map((g) => g.id);
    activeClient.benefits.forEach((b) => {
      if (benefitTargetMode === 'aggregate') {
        map[b.id] = activeBenefitIds.includes(b.id) ? allGroupIds : [];
      } else {
        map[b.id] = targetedMap[b.id] || [];
      }
    });
    return map;
  }, [activeClient.benefits, benefitGroups, benefitTargetMode, activeBenefitIds, targetedMap]);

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
                ? `✓ ${parsed.length} registros JSON cargados y modelo calibrado`
                : `✓ ${parsed.length} JSON records loaded & calibrated`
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
              ? `✓ ${rows.length} filas CSV cargadas y modelo calibrado`
              : `✓ ${rows.length} CSV rows loaded & calibrated`
          );
        } else {
          setFileMsg(
            lang === 'es' ? 'Formato CSV no reconocido' : 'Unrecognized CSV format'
          );
        }
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Benefits calculations (per-group affinity + coverage + aggregate comparison)
  const benefitModel = useMemo(() => {
    const scale = benefitAdoptionRate / 100;

    const evaluateAllocation = (allocMap: Record<string, string[]>) => {
      const perGroup = benefitGroups.map((g) => {
        const assigned = activeClient.benefits.filter((b) =>
          (allocMap[b.id] || []).includes(g.id)
        );
        const avgAffinity =
          assigned.length > 0
            ? +(
                assigned.reduce((s, b) => s + computeBenefitGroupAffinity(b, g), 0) /
                assigned.length
              ).toFixed(2)
            : 0;

        const retLift = +Math.min(
          18.5,
          assigned.reduce(
            (s, b) => s + b.retentionLiftPts * computeBenefitGroupAffinity(b, g),
            0
          ) * scale
        ).toFixed(1);
        const enrollLift = +Math.min(
          16,
          assigned.reduce(
            (s, b) =>
              s + b.enrollmentLiftPts * (0.76 + 0.24 * computeBenefitGroupAffinity(b, g)),
            0
          ) * scale
        ).toFixed(1);
        const churnDrop = +Math.min(
          21,
          assigned.reduce(
            (s, b) => s + b.churnReductionPts * computeBenefitGroupAffinity(b, g),
            0
          ) * scale
        ).toFixed(1);
        const belongingLift = Math.round(
          assigned.reduce(
            (s, b) => s + b.belongingLiftPts * computeBenefitGroupAffinity(b, g),
            0
          ) * scale
        );

        const monthlyCostPerUser =
          assigned.reduce((s, b) => s + b.costPerUserMonthly, 0) * scale;
        const annualCostM = +(
          (monthlyCostPerUser * 12 * g.usersCount) /
          1_000_000
        ).toFixed(3);

        const newRetention = Math.min(97.5, +(g.baseRetentionPct + retLift).toFixed(1));
        const effectiveRetLift = Math.max(0, +(newRetention - g.baseRetentionPct).toFixed(2));
        const retainedUsersGain = Math.round(g.usersCount * (effectiveRetLift / 100));
        const newUsersGain = Math.round(g.usersCount * (enrollLift / 100));
        const grossRevM =
          ((retainedUsersGain + newUsersGain) * g.arpuAnnual) / 1_000_000;
        const incrementalMarginM = +(
          (grossRevM * (activeClient.baseMarginPct + 12)) /
          100
        ).toFixed(3);
        const netBenefitM = +(incrementalMarginM - annualCostM).toFixed(3);
        const roi = annualCostM > 0 ? +(incrementalMarginM / annualCostM).toFixed(2) : 0;

        return {
          group: g,
          assignedBenefits: assigned,
          avgAffinity,
          retLift,
          enrollLift,
          churnDrop,
          belongingLift,
          annualCostM,
          newRetention,
          retainedUsersGain,
          newUsersGain,
          incrementalMarginM,
          netBenefitM,
          roi,
        };
      });

      const totalUsers = benefitGroups.reduce((s, g) => s + g.usersCount, 0) || 1;
      const weightedBaseRet = +(
        benefitGroups.reduce((s, g) => s + g.baseRetentionPct * g.usersCount, 0) / totalUsers
      ).toFixed(1);
      const weightedRetLift = +(
        perGroup.reduce((s, r) => s + r.retLift * r.group.usersCount, 0) / totalUsers
      ).toFixed(1);
      const weightedEnrollLift = +(
        perGroup.reduce((s, r) => s + r.enrollLift * r.group.usersCount, 0) / totalUsers
      ).toFixed(1);
      const weightedChurnDrop = +(
        perGroup.reduce((s, r) => s + r.churnDrop * r.group.usersCount, 0) / totalUsers
      ).toFixed(1);
      const weightedBelLift = Math.round(
        perGroup.reduce((s, r) => s + r.belongingLift * r.group.usersCount, 0) / totalUsers
      );
      const weightedBelBase = Math.round(
        benefitGroups.reduce((s, g) => s + g.belongingScore * g.usersCount, 0) / totalUsers
      );

      const annualCostM = +perGroup.reduce((s, r) => s + r.annualCostM, 0).toFixed(2);
      const incrementalMarginM = +perGroup
        .reduce((s, r) => s + r.incrementalMarginM, 0)
        .toFixed(2);
      const netBenefitM = +(incrementalMarginM - annualCostM).toFixed(2);
      const roi = annualCostM > 0 ? +(incrementalMarginM / annualCostM).toFixed(2) : 0;
      const retainedUsersGain = perGroup.reduce((s, r) => s + r.retainedUsersGain, 0);
      const newUsersGain = perGroup.reduce((s, r) => s + r.newUsersGain, 0);
      const newRetention = Math.min(97.5, +(weightedBaseRet + weightedRetLift).toFixed(1));

      return {
        perGroup,
        totalUsers,
        weightedBaseRet,
        weightedBelBase,
        retLift: weightedRetLift,
        enrollLift: weightedEnrollLift,
        churnDrop: weightedChurnDrop,
        belongingLift: weightedBelLift,
        annualCostM,
        newRetention,
        retainedUsersGain,
        newUsersGain,
        incrementalMarginM,
        netBenefitM,
        roi,
      };
    };

    const current = evaluateAllocation(getEffectiveMap);

    // Compute 100% blanket aggregate comparison using all benefits that have >=1 group active
    const usedBenefitIds = activeClient.benefits
      .filter((b) => (getEffectiveMap[b.id] || []).length > 0)
      .map((b) => b.id);
    const allIds = benefitGroups.map((g) => g.id);
    const blanketMap: Record<string, string[]> = {};
    activeClient.benefits.forEach((b) => {
      blanketMap[b.id] = usedBenefitIds.includes(b.id) ? allIds : [];
    });
    const blanketBenchmark = evaluateAllocation(blanketMap);

    // Apply optional single-group isolation filter for KPIs & chart
    const focusedRow =
      focusedBenefitGroupId !== 'ALL'
        ? current.perGroup.find((r) => r.group.id === focusedBenefitGroupId) || null
        : null;

    const kpiView = focusedRow
      ? {
          scopeName: focusedRow.group.name,
          scopeUsers: focusedRow.group.usersCount,
          baseRetention: focusedRow.group.baseRetentionPct,
          baseBelonging: focusedRow.group.belongingScore,
          selectedCount: focusedRow.assignedBenefits.length,
          retLift: focusedRow.retLift,
          enrollLift: focusedRow.enrollLift,
          churnDrop: focusedRow.churnDrop,
          belongingLift: focusedRow.belongingLift,
          annualCostM: +focusedRow.annualCostM.toFixed(2),
          newRetention: focusedRow.newRetention,
          retainedUsersGain: focusedRow.retainedUsersGain,
          newUsersGain: focusedRow.newUsersGain,
          incrementalMarginM: +focusedRow.incrementalMarginM.toFixed(2),
          netBenefitM: +focusedRow.netBenefitM.toFixed(2),
          roi: focusedRow.roi,
        }
      : {
          scopeName:
            lang === 'es' ? 'Portafolio Total (Ponderado)' : 'Total Portfolio (Weighted)',
          scopeUsers: current.totalUsers,
          baseRetention: current.weightedBaseRet,
          baseBelonging: current.weightedBelBase,
          selectedCount: usedBenefitIds.length,
          retLift: current.retLift,
          enrollLift: current.enrollLift,
          churnDrop: current.churnDrop,
          belongingLift: current.belongingLift,
          annualCostM: current.annualCostM,
          newRetention: current.newRetention,
          retainedUsersGain: current.retainedUsersGain,
          newUsersGain: current.newUsersGain,
          incrementalMarginM: current.incrementalMarginM,
          netBenefitM: current.netBenefitM,
          roi: current.roi,
        };

    const costSavingsPct =
      blanketBenchmark.annualCostM > 0
        ? Math.round(
            ((blanketBenchmark.annualCostM - current.annualCostM) /
              blanketBenchmark.annualCostM) *
              100
          )
        : 0;

    return {
      current,
      blanketBenchmark,
      kpiView,
      focusedRow,
      usedBenefitCount: usedBenefitIds.length,
      costSavingsPct,
    };
  }, [
    activeClient,
    benefitGroups,
    getEffectiveMap,
    benefitAdoptionRate,
    focusedBenefitGroupId,
    lang,
  ]);

  const benefitMatrixAccessors = useMemo(() => {
    const map: Record<string, (b: (typeof activeClient.benefits)[number]) => string | number> = {
      benefit: (b) => b.name[lang],
      coverage: (b) => {
        const assignedIds = getEffectiveMap[b.id] || [];
        return benefitGroups
          .filter((g) => assignedIds.includes(g.id))
          .reduce((s, g) => s + g.sharePct, 0);
      },
    };
    benefitGroups.forEach((g) => {
      map[`group_${g.id}`] = (b) => {
        const assignedIds = getEffectiveMap[b.id] || [];
        const aff = computeBenefitGroupAffinity(b, g);
        return (assignedIds.includes(g.id) ? 10 : 0) + aff;
      };
    });
    return map;
  }, [benefitGroups, getEffectiveMap, lang]);

  const { sortedItems: sortedBenefitsMatrix, sort: benefitMatrixSort } = useTableSort(
    activeClient.benefits,
    benefitMatrixAccessors,
    `${activeClient.id}-${benefitDimension}-mat`
  );
  const benefitMatrixPag = useTablePagination(
    sortedBenefitsMatrix,
    5,
    `${activeClient.id}-${benefitDimension}-mat-${benefitMatrixSort.key}-${benefitMatrixSort.dir}`
  );

  const benefitRoiAccessors = useMemo(
    () => ({
      name: (r: (typeof benefitModel.current.perGroup)[number]) => r.group.name,
      usersCount: (r: (typeof benefitModel.current.perGroup)[number]) => r.group.usersCount,
      benefitsCount: (r: (typeof benefitModel.current.perGroup)[number]) => r.assignedBenefits.length,
      avgAffinity: (r: (typeof benefitModel.current.perGroup)[number]) =>
        r.assignedBenefits.length > 0 ? r.avgAffinity : -1,
      newRetention: (r: (typeof benefitModel.current.perGroup)[number]) => r.newRetention,
      annualCostM: (r: (typeof benefitModel.current.perGroup)[number]) => r.annualCostM,
      netBenefitM: (r: (typeof benefitModel.current.perGroup)[number]) => r.netBenefitM,
      roi: (r: (typeof benefitModel.current.perGroup)[number]) => r.roi,
    }),
    []
  );
  const { sortedItems: sortedBenefitRoi, sort: benefitRoiSort } = useTableSort(
    benefitModel.current.perGroup,
    benefitRoiAccessors,
    `${activeClient.id}-${benefitDimension}-roi`
  );
  const benefitRoiPag = useTablePagination(
    sortedBenefitRoi,
    10,
    `${activeClient.id}-${benefitDimension}-roi-${benefitRoiSort.key}-${benefitRoiSort.dir}`
  );

  const segProfilesAccessors = useMemo(
    () => ({
      name: (g: (typeof segGroups)[number]) => g.name,
      topCross: (g: (typeof segGroups)[number]) => g.crossBreakdown[0]?.label || '',
      sharePct: (g: (typeof segGroups)[number]) => g.sharePct,
      arpuAnnual: (g: (typeof segGroups)[number]) => g.arpuAnnual,
      baseChurnPct: (g: (typeof segGroups)[number]) => g.baseChurnPct,
      belongingScore: (g: (typeof segGroups)[number]) => g.belongingScore,
      primaryDriver: (g: (typeof segGroups)[number]) => g.primaryDriver,
    }),
    []
  );
  const { sortedItems: sortedSegProfiles, sort: segProfilesSort } = useTableSort(
    segGroups,
    segProfilesAccessors,
    `${activeClient.id}-${segDimension}-seg`
  );
  const segProfilesPag = useTablePagination(
    sortedSegProfiles,
    10,
    `${activeClient.id}-${segDimension}-seg-${segProfilesSort.key}-${segProfilesSort.dir}`
  );

  const toggleBenefitGlobal = (id: string) => {
    if (benefitTargetMode === 'aggregate') {
      setActiveBenefitIds((prev) =>
        prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
      );
      return;
    }
    setTargetedMap((prev) => {
      const cur = prev[id] || [];
      const bObj = activeClient.benefits.find((b) => b.id === id);
      if (cur.length > 0) {
        return { ...prev, [id]: [] };
      }
      if (bObj) {
        const recommended = benefitGroups
          .filter((g) => computeBenefitGroupAffinity(bObj, g) >= 0.96)
          .map((g) => g.id);
        return {
          ...prev,
          [id]: recommended.length > 0 ? recommended : benefitGroups.map((g) => g.id),
        };
      }
      return { ...prev, [id]: benefitGroups.map((g) => g.id) };
    });
  };

  const toggleCellAssignment = (benefitId: string, groupId: string) => {
    if (benefitTargetMode === 'aggregate') {
      // Switching directly into targeted mode starting from current aggregate state
      const nextMap: Record<string, string[]> = {};
      const allIds = benefitGroups.map((g) => g.id);
      activeClient.benefits.forEach((b) => {
        nextMap[b.id] = activeBenefitIds.includes(b.id) ? [...allIds] : [];
      });
      const list = nextMap[benefitId] || [];
      nextMap[benefitId] = list.includes(groupId)
        ? list.filter((id) => id !== groupId)
        : [...list, groupId];
      setTargetedMap(nextMap);
      setBenefitTargetMode('targeted');
      return;
    }

    setTargetedMap((prev) => {
      const cur = prev[benefitId] || [];
      const next = cur.includes(groupId)
        ? cur.filter((id) => id !== groupId)
        : [...cur, groupId];
      return { ...prev, [benefitId]: next };
    });
  };

  const applyOptimalTargeting = () => {
    const activeBenefitsOnly = activeClient.benefits.map((b) => ({
      ...b,
      defaultActive:
        benefitTargetMode === 'aggregate'
          ? activeBenefitIds.includes(b.id)
          : (targetedMap[b.id]?.length || 0) > 0 || b.defaultActive,
    }));
    setTargetedMap(buildDefaultTargetedAssignment(activeBenefitsOnly, benefitGroups));
    setBenefitTargetMode('targeted');
  };

  // EBITDA Waterfall (scoped by Base Completa, Segmento, or Cohorte)
  const selectedEbitdaGroup = useMemo(() => {
    if (ebitdaScopeDim === 'all' || ebitdaScopeGroupId === 'ALL') return null;
    return ebitdaGroups.find((g) => g.id === ebitdaScopeGroupId) || ebitdaGroups[0] || null;
  }, [ebitdaScopeDim, ebitdaScopeGroupId, ebitdaGroups]);

  const ebitdaMetrics = useMemo(() => {
    const scopeUsers = selectedEbitdaGroup
      ? selectedEbitdaGroup.usersCount
      : activeClient.activeUsers;
    const scopeArpu = selectedEbitdaGroup
      ? selectedEbitdaGroup.arpuAnnual
      : activeClient.annualArpuUsd;
    const baseRevenueM = +((scopeUsers * scopeArpu) / 1_000_000).toFixed(2);
    const baseEbitdaM = +((baseRevenueM * activeClient.baseMarginPct) / 100).toFixed(2);

    const avgBaseChurn = Math.max(10, 100 - activeClient.baseRetentionPct);
    const retSensitivity = selectedEbitdaGroup
      ? Math.max(0.75, Math.min(1.45, selectedEbitdaGroup.baseChurnPct / avgBaseChurn))
      : 1.0;

    const pricingImpactM = +(baseRevenueM * (pricingVal / 100) * 0.92).toFixed(2);
    const retentionImpactM = +(
      baseEbitdaM *
      (retentionVal / 100) *
      2.0 *
      retSensitivity
    ).toFixed(2);
    const opexBaseM = Math.max(1, baseRevenueM - baseEbitdaM);
    const opexImpactM = +(opexBaseM * (opexVal / 100) * 0.92).toFixed(2);
    const targetEbitdaM = +(
      baseEbitdaM +
      pricingImpactM +
      retentionImpactM +
      opexImpactM
    ).toFixed(2);
    const deltaEvM = +((targetEbitdaM - baseEbitdaM) * activeClient.exitMultiple).toFixed(2);

    const groupContributions = ebitdaGroups.map((g) => {
      const gRevM = (g.usersCount * g.arpuAnnual) / 1_000_000;
      const gEbM = (gRevM * activeClient.baseMarginPct) / 100;
      const gSens = Math.max(0.75, Math.min(1.45, g.baseChurnPct / avgBaseChurn));
      const gDeltaEb =
        gRevM * (pricingVal / 100) * 0.92 +
        gEbM * (retentionVal / 100) * 2.0 * gSens +
        Math.max(0.2, gRevM - gEbM) * (opexVal / 100) * 0.92;
      return {
        group: g,
        baseEbM: +gEbM.toFixed(2),
        deltaEvM: +(gDeltaEb * activeClient.exitMultiple).toFixed(2),
      };
    });

    return {
      scopeUsers,
      scopeArpu,
      baseRevenueM,
      baseEbitdaM,
      pricingImpactM,
      retentionImpactM,
      opexImpactM,
      targetEbitdaM,
      deltaEvM,
      retSensitivity,
      groupContributions,
    };
  }, [
    selectedEbitdaGroup,
    activeClient,
    pricingVal,
    retentionVal,
    opexVal,
    ebitdaGroups,
  ]);

  const wfBars = [
    {
      label: lang === 'es' ? 'EBITDA Base' : 'Base EBITDA',
      start: 0,
      end: ebitdaMetrics.baseEbitdaM,
      val: ebitdaMetrics.baseEbitdaM,
      fill: 'var(--chart-bar-1)',
      isTotal: true,
    },
    {
      label: 'Pricing',
      start: ebitdaMetrics.baseEbitdaM,
      end: ebitdaMetrics.baseEbitdaM + ebitdaMetrics.pricingImpactM,
      val: ebitdaMetrics.pricingImpactM,
      fill: 'var(--chart-bar-2)',
      isTotal: false,
    },
    {
      label: lang === 'es' ? 'Retención' : 'Retention',
      start: ebitdaMetrics.baseEbitdaM + ebitdaMetrics.pricingImpactM,
      end:
        ebitdaMetrics.baseEbitdaM +
        ebitdaMetrics.pricingImpactM +
        ebitdaMetrics.retentionImpactM,
      val: ebitdaMetrics.retentionImpactM,
      fill: 'var(--chart-bar-3)',
      isTotal: false,
    },
    {
      label: 'OpEx AI',
      start:
        ebitdaMetrics.baseEbitdaM +
        ebitdaMetrics.pricingImpactM +
        ebitdaMetrics.retentionImpactM,
      end: ebitdaMetrics.targetEbitdaM,
      val: ebitdaMetrics.opexImpactM,
      fill: 'var(--chart-bar-4)',
      isTotal: false,
    },
    {
      label: lang === 'es' ? 'EBITDA Año 3' : 'Year 3 EBITDA',
      start: 0,
      end: ebitdaMetrics.targetEbitdaM,
      val: ebitdaMetrics.targetEbitdaM,
      fill: '#FF4B3E',
      isTotal: true,
    },
  ];

  const modelHeaders: Record<AnalyticalModelRoute, { code: string; title: string; desc: string }> = {
    benefits: {
      code: 'MODELO 02 · BENEFIT ARCHITECTURE BY SEGMENT & COHORT',
      title:
        lang === 'es'
          ? 'Optimizador de Beneficios por Segmento o Cohorte'
          : 'Targeted Benefit Optimizer by Segment & Cohort',
      desc:
        lang === 'es'
          ? `Asignación diferencial de beneficios por afinidad de Segmento Latente o Cohorte (N=${activeClient.activeUsers.toLocaleString()} ${activeClient.monteCarlo.unitLabel} · Muestra n=${records.length.toLocaleString()}).`
          : `Differential benefit targeting by Latent Segment or Cohort affinity across N=${activeClient.activeUsers.toLocaleString()} ${activeClient.monteCarlo.unitLabel} · Sample n=${records.length.toLocaleString()}.`,
    },
    segmentation: {
      code: 'MODELO 03 · UNIFIED SEGMENT & COHORT PROFILING',
      title:
        lang === 'es'
          ? 'Segmentación Latente, Cohortes & Guía Cualitativa'
          : 'Latent Segmentation, Cohorts & Qualitative Guide',
      desc:
        lang === 'es'
          ? `Mapeo 2D de engagement vs riesgo de fuga alternando Segmentos K-Means y Cohortes académicas (N=${activeClient.activeUsers.toLocaleString()} ${activeClient.monteCarlo.unitLabel} · Muestra n=${records.length.toLocaleString()}).`
          : `2D engagement vs churn risk map switching cleanly between K-Means Segments and Cohorts (N=${activeClient.activeUsers.toLocaleString()} ${activeClient.monteCarlo.unitLabel} · Sample n=${records.length.toLocaleString()}).`,
    },
    ebitda: {
      code: 'MODELO 10 · EBITDA BRIDGE & VALUATION WATERFALL',
      title:
        lang === 'es'
          ? 'Bridge de EBITDA y Valoración (EV)'
          : 'EBITDA Expansion Bridge & Valuation (EV)',
      desc:
        lang === 'es'
          ? `Puente financiero multi-palanca (pricing, retención, OpEx) segmentable por Segmento o Cohorte sobre ${activeClient.activeUsers.toLocaleString()} ${activeClient.monteCarlo.unitLabel}.`
          : `Multi-lever financial waterfall sliceable by Segment or Cohort across ${activeClient.activeUsers.toLocaleString()} ${activeClient.monteCarlo.unitLabel}.`,
    },
  };

  const shortClient = activeClient.clientName.split('·')[0].split('—')[0].trim();

  return (
    <div className="site-container">
      {/* Unified Institutional Header Bar */}
      <ReportHeader
        eyebrow={modelHeaders[model].code}
        title={`${modelHeaders[model].title} · ${shortClient}`}
        description={modelHeaders[model].desc}
        actions={
          <label className="btn-outline" style={{ cursor: 'pointer' }}>
            {lang === 'es' ? 'Cargar CSV / JSON' : 'Load CSV / JSON'}
            <input type="file" accept=".csv,.json" onChange={handleFileUpload} style={{ display: 'none' }} />
          </label>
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

      {/* ====================================================================
          BENEFITS OPTIMIZER PAGE (TARGETED BY SEGMENT OR COHORT)
         ==================================================================== */}
      {model === 'benefits' && (
        <>
          {/* Granularity & Mode Selector Bar */}
          <div
            className="hud-panel"
            style={{
              marginBottom: '1.15rem',
              padding: '0.75rem 1rem',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
              <span className="font-mono-tech" style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginRight: '0.25rem' }}>
                {lang === 'es' ? 'MODELAR POR:' : 'MODEL BY:'}
              </span>
              {dimensionTabs
                .filter((d) => d.key !== 'carrera')
                .map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    className={`profile-btn ${benefitDimension === tab.key ? 'active' : ''}`}
                    style={{ padding: '0.4rem 0.75rem', fontSize: '0.7rem' }}
                    onClick={() => setBenefitDimension(tab.key)}
                  >
                    {tab.label}
                  </button>
                ))}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
              <span className="font-mono-tech" style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                {lang === 'es' ? 'ASIGNACIÓN:' : 'ROLLOUT:'}
              </span>
              <button
                type="button"
                className={`profile-btn ${benefitTargetMode === 'targeted' ? 'active' : ''}`}
                style={{ padding: '0.4rem 0.72rem', fontSize: '0.7rem' }}
                onClick={() => setBenefitTargetMode('targeted')}
              >
                {lang === 'es' ? 'Focalizada por Afinidad' : 'Affinity Targeted'}
              </button>
              <button
                type="button"
                className={`profile-btn ${benefitTargetMode === 'aggregate' ? 'active' : ''}`}
                style={{ padding: '0.4rem 0.72rem', fontSize: '0.7rem' }}
                onClick={() => setBenefitTargetMode('aggregate')}
              >
                {lang === 'es' ? 'Agregado 100% Base' : '100% Aggregate'}
              </button>
            </div>
          </div>

          <div className="model-asymmetric-grid">
            <aside className="hud-panel">
              <div className="hud-title">
                <span>{lang === 'es' ? 'CATÁLOGO DE BENEFICIOS' : 'BENEFIT PORTFOLIO'}</span>
                <span>{benefitModel.usedBenefitCount}/{activeClient.benefits.length}</span>
              </div>

              <div className="slider-block">
                <div className="slider-header">
                  <span className="slider-title">
                    {lang === 'es' ? 'Tasa de Adopción Esperada' : 'Expected Adoption Rate'}
                  </span>
                  <span className="slider-badge">{benefitAdoptionRate}%</span>
                </div>
                <input
                  type="range"
                  min={25}
                  max={95}
                  step={5}
                  value={benefitAdoptionRate}
                  onChange={(e) => setBenefitAdoptionRate(Number(e.target.value))}
                />
              </div>

              <div style={{ display: 'flex', gap: '0.45rem', marginBottom: '0.85rem' }}>
                <button
                  type="button"
                  className="btn-outline"
                  style={{ flex: 1, padding: '0.4rem 0.5rem', fontSize: '0.68rem' }}
                  onClick={applyOptimalTargeting}
                >
                  ✦ {lang === 'es' ? 'Óptimo por Afinidad' : 'Auto-Target Affinity'}
                </button>
                <button
                  type="button"
                  className="btn-outline"
                  style={{ padding: '0.4rem 0.65rem', fontSize: '0.68rem' }}
                  onClick={() => {
                    const allIds = benefitGroups.map((g) => g.id);
                    const full: Record<string, string[]> = {};
                    activeClient.benefits.forEach((b) => {
                      full[b.id] = b.defaultActive ? [...allIds] : [];
                    });
                    setTargetedMap(full);
                    setBenefitTargetMode('aggregate');
                  }}
                >
                  100%
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                {activeClient.benefits.map((b) => {
                  const assignedIds = getEffectiveMap[b.id] || [];
                  const isSel = assignedIds.length > 0;
                  const coveredShare = benefitGroups
                    .filter((g) => assignedIds.includes(g.id))
                    .reduce((s, g) => s + g.sharePct, 0);

                  return (
                    <button
                      key={b.id}
                      type="button"
                      className={`benefit-card ${isSel ? 'selected' : ''}`}
                      onClick={() => toggleBenefitGlobal(b.id)}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '0.5rem',
                          marginBottom: '0.25rem',
                        }}
                      >
                        <span
                          className="font-mono-tech"
                          style={{
                            fontSize: '0.64rem',
                            color: isSel ? 'var(--coral)' : 'var(--text-muted)',
                          }}
                        >
                          {isSel
                            ? `● ${assignedIds.length}/${benefitGroups.length} GRUPOS (${coveredShare}%)`
                            : '○ INACTIVO'}
                        </span>
                        <span className="font-mono-tech" style={{ fontSize: '0.7rem', color: 'var(--text-silver)' }}>
                          ${b.costPerUserMonthly}/mes
                        </span>
                      </div>
                      <div style={{ fontWeight: 600, fontSize: '0.84rem', color: 'var(--text-white)' }}>
                        {b.name[lang]}
                      </div>
                      <div
                        className="font-mono-tech"
                        style={{ fontSize: '0.68rem', color: 'var(--text-silver)', marginTop: '0.3rem' }}
                      >
                        Ret +{b.retentionLiftPts}p · Mat +{b.enrollmentLiftPts}% · Pert +{b.belongingLiftPts}p
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
              {/* Group Inspection Filter Strip */}
              <div
                className="hud-panel"
                style={{
                  padding: '0.65rem 0.9rem',
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: '0.45rem',
                }}
              >
                <span className="font-mono-tech" style={{ fontSize: '0.66rem', color: 'var(--text-muted)', marginRight: '0.25rem' }}>
                  {lang === 'es' ? 'INSPECCIONAR KPIS:' : 'INSPECT GROUP:'}
                </span>
                <button
                  type="button"
                  className={`profile-btn ${focusedBenefitGroupId === 'ALL' ? 'active' : ''}`}
                  style={{ padding: '0.34rem 0.68rem', fontSize: '0.68rem' }}
                  onClick={() => setFocusedBenefitGroupId('ALL')}
                >
                  {lang === 'es' ? 'Todos (Portafolio 100%)' : 'All (100% Portfolio)'}
                </button>
                {benefitGroups.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    className={`profile-btn ${focusedBenefitGroupId === g.id ? 'active' : ''}`}
                    style={{ padding: '0.34rem 0.68rem', fontSize: '0.68rem' }}
                    onClick={() =>
                      setFocusedBenefitGroupId((prev) => (prev === g.id ? 'ALL' : g.id))
                    }
                  >
                    {g.name} ({g.sharePct}%)
                  </button>
                ))}
              </div>

              <div className="model-kpis-row">
                <div className="kpi-tile coral-tile">
                  <div className="kpi-tile-lbl">
                    {lang === 'es' ? 'RETENCIÓN PROYECTADA' : 'PROJECTED RETENTION'}
                  </div>
                  <div className="kpi-tile-val">{benefitModel.kpiView.newRetention}%</div>
                  <div className="kpi-tile-sub">
                    +{benefitModel.kpiView.retLift} pts {lang === 'es' ? 'vs base' : 'vs baseline'} ({benefitModel.kpiView.baseRetention}%)
                  </div>
                </div>
                <div className="kpi-tile ice-tile">
                  <div className="kpi-tile-lbl">
                    {lang === 'es' ? 'LIFT MATRÍCULA / CONVERSIÓN' : 'ENROLLMENT / SALES LIFT'}
                  </div>
                  <div className="kpi-tile-val">+{benefitModel.kpiView.enrollLift}%</div>
                  <div className="kpi-tile-sub">
                    +{benefitModel.kpiView.newUsersGain.toLocaleString()} {lang === 'es' ? 'nuevos/año' : 'new/yr'}
                  </div>
                </div>
                <div className="kpi-tile">
                  <div className="kpi-tile-lbl">
                    {lang === 'es' ? 'LIFT ÍNDICE PERTENENCIA' : 'BELONGING INDEX LIFT'}
                  </div>
                  <div className="kpi-tile-val">+{benefitModel.kpiView.belongingLift} pts</div>
                  <div className="kpi-tile-sub">
                    {lang === 'es' ? 'Reducción churn:' : 'Churn drop:'} -{benefitModel.kpiView.churnDrop} pts
                  </div>
                </div>
                <div className="kpi-tile coral-tile">
                  <div className="kpi-tile-lbl">
                    {lang === 'es' ? 'ROI NETO DEL PROGRAMA' : 'NET PROGRAM ROI'}
                  </div>
                  <div className="kpi-tile-val">{benefitModel.kpiView.roi}x</div>
                  <div className="kpi-tile-sub">
                    {lang === 'es' ? 'Margen Neto:' : 'Net:'}{' '}
                    {benefitModel.kpiView.netBenefitM >= 0
                      ? `+$${benefitModel.kpiView.netBenefitM}M`
                      : `-$${Math.abs(benefitModel.kpiView.netBenefitM)}M`}{' '}
                    ({lang === 'es' ? 'Costo' : 'Cost'} ${benefitModel.kpiView.annualCostM}M)
                  </div>
                </div>
              </div>

              {/* INTERACTIVE ASSIGNMENT MATRIX: BENEFIT x SEGMENT/COHORT */}
              <ExpandableCard
                lang={lang}
                modalTitle={
                  lang === 'es'
                    ? `Matriz de Asignación Diferencial (Beneficio × ${dimensionTabs.find((d) => d.key === benefitDimension)?.shortLabel})`
                    : `Targeting Matrix (Benefit × ${dimensionTabs.find((d) => d.key === benefitDimension)?.shortLabel})`
                }
                title={
                  lang === 'es'
                    ? `MATRIZ DE ASIGNACIÓN DIFERENCIAL (BENEFICIO × ${dimensionTabs.find((d) => d.key === benefitDimension)?.shortLabel.toUpperCase()})`
                    : `TARGETING MATRIX (BENEFIT × ${dimensionTabs.find((d) => d.key === benefitDimension)?.shortLabel.toUpperCase()})`
                }
                badge={
                  benefitTargetMode === 'targeted'
                    ? lang === 'es'
                      ? 'CLIC EN CELDA PARA ASIGNAR / QUITAR'
                      : 'CLICK CELL TO TOGGLE'
                    : lang === 'es'
                    ? 'MODO AGREGADO 100% (CLIC PARA FOCALIZAR)'
                    : '100% AGGREGATE MODE'
                }
              >
                <div className="tech-table-wrap">
                  <table className="tech-table benefit-matrix-table">
                    <thead>
                      <tr>
                        <SortableTh sortKey="benefit" sort={benefitMatrixSort}>
                          {lang === 'es' ? 'Beneficio ($/mes)' : 'Benefit ($/mo)'}
                        </SortableTh>
                        {benefitGroups.map((g) => (
                          <SortableTh
                            key={g.id}
                            sortKey={`group_${g.id}`}
                            sort={benefitMatrixSort}
                            align="center"
                          >
                            <div>
                              <div style={{ fontWeight: 700, color: 'var(--text-white)' }}>
                                {g.name}
                              </div>
                              <div className="font-mono-tech" style={{ fontSize: '0.56rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                                {g.sharePct}% · {g.baseChurnPct}%
                              </div>
                            </div>
                          </SortableTh>
                        ))}
                        <SortableTh sortKey="coverage" sort={benefitMatrixSort} align="right">
                          {lang === 'es' ? 'Cobertura' : 'Coverage'}
                        </SortableTh>
                      </tr>
                    </thead>
                    <tbody>
                      {benefitMatrixPag.pageItems.map((b) => {
                        const assignedIds = getEffectiveMap[b.id] || [];
                        const covPct = benefitGroups
                          .filter((g) => assignedIds.includes(g.id))
                          .reduce((s, g) => s + g.sharePct, 0);
                        return (
                          <tr key={b.id}>
                            <td>
                              <div style={{ fontWeight: 600, color: 'var(--text-white)' }}>
                                {b.name[lang]}
                              </div>
                              <div className="font-mono-tech" style={{ fontSize: '0.58rem', color: 'var(--text-muted)' }}>
                                ${b.costPerUserMonthly}/mes · Ret +{b.retentionLiftPts}p
                              </div>
                            </td>
                            {benefitGroups.map((g) => {
                              const isAssigned = assignedIds.includes(g.id);
                              const aff = computeBenefitGroupAffinity(b, g);
                              const isHighAff = aff >= 1.05;
                              return (
                                <td key={g.id} style={{ textAlign: 'center', padding: '0.24rem 0.18rem' }}>
                                  <button
                                    type="button"
                                    onClick={() => toggleCellAssignment(b.id, g.id)}
                                    className="font-mono-tech benefit-cell-btn"
                                    style={{
                                      borderRadius: '6px',
                                      border: isAssigned
                                        ? isHighAff
                                          ? '1px solid rgba(16,185,129,0.55)'
                                          : '1px solid rgba(255,75,62,0.5)'
                                        : '1px solid var(--border-hairline)',
                                      background: isAssigned
                                        ? isHighAff
                                          ? 'rgba(16,185,129,0.16)'
                                          : 'var(--coral-soft)'
                                        : 'var(--bg-inset)',
                                      color: isAssigned
                                        ? isHighAff
                                          ? '#10B981'
                                          : 'var(--coral)'
                                        : 'var(--text-muted)',
                                      fontWeight: isAssigned ? 700 : 500,
                                      cursor: 'pointer',
                                      transition: 'all 0.14s ease',
                                    }}
                                    title={
                                      lang === 'es'
                                        ? `Afinidad ${aff}x para ${g.name}. Clic para activar o desactivar.`
                                        : `Affinity ${aff}x for ${g.name}. Click to toggle.`
                                    }
                                  >
                                    {isAssigned ? `✓ ${aff}x` : `— ${aff}x`}
                                  </button>
                                </td>
                              );
                            })}
                            <td className="num-cell" style={{ fontWeight: 700, color: covPct > 0 ? 'var(--text-white)' : 'var(--text-muted)' }}>
                              {covPct}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <TablePagination
                  lang={lang}
                  page={benefitMatrixPag.page}
                  pageSize={benefitMatrixPag.pageSize}
                  totalItems={benefitMatrixPag.totalItems}
                  totalPages={benefitMatrixPag.totalPages}
                  startIndex={benefitMatrixPag.startIndex}
                  endIndex={benefitMatrixPag.endIndex}
                  onPageChange={benefitMatrixPag.setPage}
                  onPageSizeChange={benefitMatrixPag.setPageSize}
                  pageSizeOptions={[5, 10]}
                  itemLabel={{ es: 'beneficios', en: 'benefits' }}
                />

                {/* Comparison Strip: Targeted vs 100% Aggregate */}
                <div
                  className="font-mono-tech"
                  style={{
                    marginTop: '0.85rem',
                    padding: '0.68rem 0.85rem',
                    borderRadius: '8px',
                    background: 'var(--bg-inset)',
                    border: '1px solid var(--border-hairline)',
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '0.65rem',
                    fontSize: '0.7rem',
                    color: 'var(--text-silver)',
                  }}
                >
                  <div>
                    <strong style={{ color: 'var(--text-white)' }}>
                      {benefitTargetMode === 'targeted'
                        ? lang === 'es'
                          ? 'Comparativa Focalizada vs 100% Agregada:'
                          : 'Targeted vs 100% Blanket Comparison:'
                        : lang === 'es'
                        ? 'Modo Agregado 100% activo:'
                        : '100% Blanket Mode active:'}
                    </strong>{' '}
                    ROI <strong style={{ color: '#10B981' }}>{benefitModel.current.roi}x</strong> vs{' '}
                    <span>{benefitModel.blanketBenchmark.roi}x</span> ·{' '}
                    {lang === 'es' ? 'Costo:' : 'Cost:'}{' '}
                    <strong>${benefitModel.current.annualCostM}M</strong> vs ${benefitModel.blanketBenchmark.annualCostM}M
                  </div>
                  {benefitModel.costSavingsPct > 0 && (
                    <span
                      style={{
                        padding: '0.2rem 0.55rem',
                        borderRadius: '5px',
                        background: 'rgba(16,185,129,0.14)',
                        color: '#10B981',
                        fontWeight: 700,
                      }}
                    >
                      -{benefitModel.costSavingsPct}% {lang === 'es' ? 'costo desperdiciado' : 'wasted cost'}
                    </span>
                  )}
                </div>
              </ExpandableCard>

              {/* Base vs Projected SVG Chart (updates with Portfolio or Focused Segment/Cohort) */}
              <div className="hud-panel">
                <div className="hud-title">
                  <span>
                    {lang === 'es'
                      ? `IMPACTO MULTIDIMENSIONAL · ${benefitModel.kpiView.scopeName.toUpperCase()}`
                      : `MULTIDIMENSIONAL IMPACT · ${benefitModel.kpiView.scopeName.toUpperCase()}`}
                  </span>
                  <span>BASE VS PROYECTADO</span>
                </div>
                <svg viewBox="0 0 640 230" style={{ width: '100%', height: '230px' }}>
                  {[
                    {
                      lbl: lang === 'es' ? 'Retención (%)' : 'Retention (%)',
                      base: benefitModel.kpiView.baseRetention,
                      proj: benefitModel.kpiView.newRetention,
                    },
                    {
                      lbl: lang === 'es' ? 'Pertenencia (Idx)' : 'Belonging (Idx)',
                      base: benefitModel.kpiView.baseBelonging,
                      proj: Math.min(98, benefitModel.kpiView.baseBelonging + benefitModel.kpiView.belongingLift),
                    },
                    {
                      lbl: lang === 'es' ? 'Conversión / Matrícula' : 'Enrollment Idx',
                      base: 62,
                      proj: Math.min(98, 62 + benefitModel.kpiView.enrollLift * 1.4),
                    },
                    {
                      lbl: lang === 'es' ? 'Supervivencia Churn' : 'Churn Survival',
                      base: Math.max(25, benefitModel.kpiView.baseRetention - 4),
                      proj: Math.min(
                        98,
                        Math.max(25, benefitModel.kpiView.baseRetention - 4) + benefitModel.kpiView.churnDrop
                      ),
                    },
                  ].map((row, i) => {
                    const y = 24 + i * 50;
                    const maxBarW = 370;
                    const baseW = (row.base / 100) * maxBarW;
                    const projW = (row.proj / 100) * maxBarW;
                    return (
                      <g key={row.lbl}>
                        <text
                          x="0"
                          y={y + 13}
                          fill="var(--text-white)"
                          fontFamily="JetBrains Mono"
                          fontSize="11"
                        >
                          {row.lbl}
                        </text>
                        <rect x="175" y={y} width={maxBarW} height="18" rx="4" fill="var(--bg-track)" />
                        <rect
                          x="175"
                          y={y}
                          width={projW}
                          height="18"
                          rx="4"
                          fill="#FF4B3E"
                          style={{ cursor: 'pointer' }}
                          onMouseMove={(e) =>
                            onShowTooltip(e, `${row.lbl} (Proy):`, `${row.proj.toFixed(1)}`)
                          }
                          onMouseLeave={onHideTooltip}
                        />
                        <rect
                          x="175"
                          y={y}
                          width={baseW}
                          height="18"
                          rx="4"
                          fill="var(--chart-bar-2)"
                          style={{ cursor: 'pointer' }}
                          onMouseMove={(e) =>
                            onShowTooltip(e, `${row.lbl} (Base):`, `${row.base.toFixed(1)}`)
                          }
                          onMouseLeave={onHideTooltip}
                        />
                        <text
                          x="556"
                          y={y + 13}
                          fill="var(--text-white)"
                          fontFamily="JetBrains Mono"
                          fontSize="11"
                          fontWeight="700"
                        >
                          {row.base.toFixed(0)} → {row.proj.toFixed(1)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
                <div
                  className="font-mono-tech"
                  style={{ display: 'flex', gap: '1.5rem', fontSize: '0.72rem', color: 'var(--text-silver)' }}
                >
                  <span>■ {lang === 'es' ? 'Línea Base Actual' : 'Current Baseline'}</span>
                  <span style={{ color: 'var(--coral)' }}>
                    ■ {lang === 'es' ? 'Con Programa de Beneficios' : 'With Benefit Program'}
                  </span>
                </div>
              </div>

              {/* Per Segment / Cohort ROI & Impact Breakdown Table */}
              <ExpandableCard
                lang={lang}
                modalTitle={
                  lang === 'es'
                    ? `Impacto Diferencial & ROI por ${dimensionTabs.find((d) => d.key === benefitDimension)?.shortLabel}`
                    : `Differential Impact & ROI by ${dimensionTabs.find((d) => d.key === benefitDimension)?.shortLabel}`
                }
                title={
                  lang === 'es'
                    ? `IMPACTO DIFERENCIAL & ROI POR ${dimensionTabs.find((d) => d.key === benefitDimension)?.shortLabel.toUpperCase()}`
                    : `DIFFERENTIAL IMPACT & ROI BY ${dimensionTabs.find((d) => d.key === benefitDimension)?.shortLabel.toUpperCase()}`
                }
                badge={`${benefitGroups.length} GRUPOS`}
              >
                <div className="tech-table-wrap">
                  <table className="tech-table">
                    <thead>
                      <tr>
                        <SortableTh sortKey="name" sort={benefitRoiSort}>
                          {dimensionTabs.find((d) => d.key === benefitDimension)?.shortLabel}
                        </SortableTh>
                        <SortableTh sortKey="usersCount" sort={benefitRoiSort} align="right">
                          {lang === 'es' ? 'Base' : 'Users'}
                        </SortableTh>
                        <SortableTh sortKey="benefitsCount" sort={benefitRoiSort} align="right">
                          {lang === 'es' ? 'Benef.' : 'Perks'}
                        </SortableTh>
                        <SortableTh sortKey="avgAffinity" sort={benefitRoiSort} align="right">
                          {lang === 'es' ? 'Afinidad' : 'Affinity'}
                        </SortableTh>
                        <SortableTh sortKey="newRetention" sort={benefitRoiSort} align="right">
                          {lang === 'es' ? 'Ret. Base → Proy.' : 'Ret. Base → Proy.'}
                        </SortableTh>
                        <SortableTh sortKey="annualCostM" sort={benefitRoiSort} align="right">
                          {lang === 'es' ? 'Costo ($M)' : 'Cost ($M)'}
                        </SortableTh>
                        <SortableTh sortKey="netBenefitM" sort={benefitRoiSort} align="right">
                          {lang === 'es' ? 'Margen Neto' : 'Net Margin'}
                        </SortableTh>
                        <SortableTh sortKey="roi" sort={benefitRoiSort} align="right">
                          ROI
                        </SortableTh>
                      </tr>
                    </thead>
                    <tbody>
                      {benefitRoiPag.pageItems.map((row) => {
                        const isFocused = focusedBenefitGroupId === row.group.id;
                        return (
                          <tr
                            key={row.group.id}
                            onClick={() =>
                              setFocusedBenefitGroupId((prev) =>
                                prev === row.group.id ? 'ALL' : row.group.id
                              )
                            }
                            style={{
                              cursor: 'pointer',
                              background: isFocused ? 'var(--coral-soft)' : 'transparent',
                            }}
                          >
                            <td>
                              <div style={{ fontWeight: 700, color: 'var(--text-white)' }}>
                                {row.group.name}
                              </div>
                              <div className="font-mono-tech" style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>
                                {row.group.crossBreakdown
                                  .slice(0, 2)
                                  .map((c) => `${c.label} ${c.pct}%`)
                                  .join(' · ')}
                              </div>
                            </td>
                            <td className="num-cell">{row.group.usersCount.toLocaleString()}</td>
                            <td className="num-cell">{row.assignedBenefits.length}</td>
                            <td className="num-cell" style={{ color: row.avgAffinity >= 1.05 ? '#10B981' : 'var(--text-silver)' }}>
                              {row.assignedBenefits.length > 0 ? `${row.avgAffinity}x` : '—'}
                            </td>
                            <td className="num-cell">
                              <span style={{ color: 'var(--text-muted)' }}>{row.group.baseRetentionPct}%</span>{' '}
                              → <strong style={{ color: '#10B981' }}>{row.newRetention}%</strong>
                            </td>
                            <td className="num-cell">${row.annualCostM.toFixed(2)}M</td>
                            <td
                              className="num-cell"
                              style={{
                                fontWeight: 700,
                                color: row.netBenefitM > 0 ? '#10B981' : row.netBenefitM < 0 ? 'var(--coral)' : 'var(--text-muted)',
                              }}
                            >
                              {row.netBenefitM >= 0 ? `+$${row.netBenefitM.toFixed(2)}M` : `-$${Math.abs(row.netBenefitM).toFixed(2)}M`}
                            </td>
                            <td className="num-cell" style={{ fontWeight: 700 }}>
                              {row.roi > 0 ? `${row.roi}x` : '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <TablePagination
                  lang={lang}
                  page={benefitRoiPag.page}
                  pageSize={benefitRoiPag.pageSize}
                  totalItems={benefitRoiPag.totalItems}
                  totalPages={benefitRoiPag.totalPages}
                  startIndex={benefitRoiPag.startIndex}
                  endIndex={benefitRoiPag.endIndex}
                  onPageChange={benefitRoiPag.setPage}
                  onPageSizeChange={benefitRoiPag.setPageSize}
                  itemLabel={{ es: 'grupos', en: 'groups' }}
                />
              </ExpandableCard>
            </div>
          </div>
        </>
      )}

      {model === 'benefits' && (
        <SimulationDiagnosis
          lang={lang}
          modelName={
            lang === 'es'
              ? `Optimizador de Beneficios (${dimensionTabs.find((d) => d.key === benefitDimension)?.shortLabel})`
              : `Benefit Optimizer (${dimensionTabs.find((d) => d.key === benefitDimension)?.shortLabel})`
          }
          verdictLabel={
            benefitModel.kpiView.netBenefitM > 0 && benefitModel.kpiView.roi >= 2
              ? lang === 'es'
                ? `PORTAFOLIO FOCALIZADO RENTABLE (${benefitModel.kpiView.roi}x ROI)`
                : `PROFITABLE TARGETED ROLLOUT (${benefitModel.kpiView.roi}x ROI)`
              : lang === 'es'
              ? `MARGEN AJUSTADO (${benefitModel.kpiView.roi}x ROI)`
              : `TIGHT MARGIN (${benefitModel.kpiView.roi}x ROI)`
          }
          verdictTone={benefitModel.kpiView.netBenefitM > 0 ? 'emerald' : 'coral'}
          executiveSummary={
            lang === 'es'
              ? `Modelando por ${dimensionTabs.find((d) => d.key === benefitDimension)?.label} (${benefitTargetMode === 'targeted' ? 'Asignación Focalizada' : 'Agregado 100%'}) con ${benefitAdoptionRate}% de adopción en "${benefitModel.kpiView.scopeName}", la retención proyectada sube a ${benefitModel.kpiView.newRetention}% (+${benefitModel.kpiView.retLift} pts) con margen neto de ${benefitModel.kpiView.netBenefitM >= 0 ? '+' : '-'}$${Math.abs(benefitModel.kpiView.netBenefitM)}M (${benefitModel.kpiView.roi}x ROI vs ${benefitModel.blanketBenchmark.roi}x en despliegue masivo 100%).`
              : `Modeled by ${dimensionTabs.find((d) => d.key === benefitDimension)?.label} at ${benefitAdoptionRate}% adoption on "${benefitModel.kpiView.scopeName}", projected retention reaches ${benefitModel.kpiView.newRetention}% (+${benefitModel.kpiView.retLift} pp) yielding ${benefitModel.kpiView.netBenefitM >= 0 ? '+' : '-'}$${Math.abs(benefitModel.kpiView.netBenefitM)}M net margin (${benefitModel.kpiView.roi}x ROI vs ${benefitModel.blanketBenchmark.roi}x blanket).`
          }
          assumptions={[
            {
              label: lang === 'es' ? 'Eje / Modo Despliegue' : 'Axis / Rollout Mode',
              value: `${dimensionTabs.find((d) => d.key === benefitDimension)?.shortLabel} · ${benefitTargetMode === 'targeted' ? (lang === 'es' ? 'Focalizado' : 'Targeted') : '100%'}`,
            },
            {
              label: lang === 'es' ? 'Base Evaluada / Adopción' : 'Evaluated Base / Adoption',
              value: `${benefitModel.kpiView.scopeUsers.toLocaleString()} · ${benefitAdoptionRate}%`,
            },
            {
              label: lang === 'es' ? 'Costo Programa (Focal. vs 100%)' : 'Cost (Targeted vs 100%)',
              value: `$${benefitModel.current.annualCostM}M vs $${benefitModel.blanketBenchmark.annualCostM}M`,
            },
            {
              label: lang === 'es' ? 'Muestra Activa Calibración' : 'Active Calibration Sample',
              value: `N=${records.length}`,
            },
          ]}
          resultsSummary={[
            {
              label: lang === 'es' ? 'Retención Proyectada' : 'Projected Retention',
              value: `${benefitModel.kpiView.newRetention}% (+${benefitModel.kpiView.retLift} pts)`,
              tone: 'emerald',
            },
            {
              label: lang === 'es' ? 'Margen Incremental Neto' : 'Net Incremental Margin',
              value: `${benefitModel.kpiView.netBenefitM >= 0 ? '+' : '-'}$${Math.abs(benefitModel.kpiView.netBenefitM)}M`,
              tone: benefitModel.kpiView.netBenefitM > 0 ? 'emerald' : 'coral',
            },
            {
              label: lang === 'es' ? 'ROI Focalizado vs Masivo' : 'Targeted vs Blanket ROI',
              value: `${benefitModel.kpiView.roi}x (vs ${benefitModel.blanketBenchmark.roi}x)`,
              tone: benefitModel.kpiView.roi >= benefitModel.blanketBenchmark.roi ? 'emerald' : 'neutral',
            },
            {
              label: lang === 'es' ? 'Lift Pertenencia / Captación' : 'Belonging / Acquisition Lift',
              value: `+${benefitModel.kpiView.belongingLift} pts · +${benefitModel.kpiView.enrollLift}%`,
            },
          ]}
          risks={[
            {
              title:
                lang === 'es'
                  ? 'Subsidio ocioso en grupos de baja afinidad'
                  : 'Idle subsidy in low-affinity segments/cohorts',
              detail:
                lang === 'es'
                  ? `Entregar los ${benefitModel.usedBenefitCount} beneficios sin focalizar eleva el costo anual a $${benefitModel.blanketBenchmark.annualCostM}M y diluye el ROI a ${benefitModel.blanketBenchmark.roi}x.`
                  : `Rolling out all ${benefitModel.usedBenefitCount} perks indiscriminately inflates annual cost to $${benefitModel.blanketBenchmark.annualCostM}M.`,
              severity: benefitTargetMode === 'aggregate' ? 'ALTO' : 'MEDIO',
            },
            {
              title:
                lang === 'es'
                  ? 'Adopción real menor al supuesto en cohortes vulnerables'
                  : 'Lower realized adoption in vulnerable cohorts',
              detail:
                lang === 'es'
                  ? `Si las fricciones digitales limitan la activación bajo ${Math.max(25, benefitAdoptionRate - 20)}%, el uplift de retención cae en proporción directa.`
                  : `If onboarding friction drops adoption below ${Math.max(25, benefitAdoptionRate - 20)}%, retention lift scales down linearly.`,
              severity: benefitAdoptionRate >= 70 ? 'MEDIO' : 'ALTO',
            },
          ]}
          proposals={[
            {
              action:
                lang === 'es'
                  ? 'Priorizar celdas con afinidad ≥ 1.10x en la matriz'
                  : 'Prioritize matrix cells with ≥ 1.10x affinity',
              impact:
                lang === 'es'
                  ? `Captura retención incremental donde el costo de adquisición evitado supera en ${benefitModel.current.roi}x el gasto de beneficio.`
                  : `Concentrates budget on segments/cohorts delivering ${benefitModel.current.roi}x incremental return.`,
              tag: lang === 'es' ? 'FOCALIZACIÓN' : 'TARGETING',
            },
            {
              action:
                lang === 'es'
                  ? 'Cruzar resultados entre Segmentos Latentes y Cohortes de Escuela/Modalidad'
                  : 'Cross-check between Latent Segments and Cohorts',
              impact:
                lang === 'es'
                  ? 'Permite empaquetar beneficios diferenciados según nivel, modalidad o perfil laboral sin sobrecostos.'
                  : 'Enables tailored perk bundles across both behavioral segments and structural cohorts.',
              tag: lang === 'es' ? 'ARQUITECTURA' : 'ARCHITECTURE',
            },
          ]}
          onOpenGeneralReport={onOpenGeneralReport}
        />
      )}

      {/* ====================================================================
          LATENT SEGMENTATION & COHORT PERSPECTIVE PAGE
         ==================================================================== */}
      {model === 'segmentation' && (
        <>
          <div
            className="hud-panel"
            style={{
              marginBottom: '1.15rem',
              padding: '0.75rem 1rem',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
              <span className="font-mono-tech" style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginRight: '0.25rem' }}>
                {lang === 'es' ? 'PERSPECTIVA DE PERFILAMIENTO:' : 'PROFILING PERSPECTIVE:'}
              </span>
              {dimensionTabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  className={`profile-btn ${segDimension === tab.key ? 'active' : ''}`}
                  style={{ padding: '0.4rem 0.75rem', fontSize: '0.7rem' }}
                  onClick={() => setSegDimension(tab.key)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="font-mono-tech" style={{ fontSize: '0.68rem', color: 'var(--text-silver)' }}>
              {segGroups.length} {segDimension === 'segment' ? 'K-MEANS' : 'COHORTES'} · 100% BASE
            </span>
          </div>

          <div className="model-asymmetric-grid">
            <aside className="hud-panel">
              <div className="hud-title">
                <span>
                  {lang === 'es'
                    ? 'MAPA 2D ENGAGEMENT VS CHURN'
                    : '2D ENGAGEMENT VS CHURN MAP'}
                </span>
                <span>{segGroups.length} GRUPOS</span>
              </div>
              <svg viewBox="0 0 320 280" style={{ width: '100%', height: '270px' }}>
                <line x1="40" y1="20" x2="40" y2="240" stroke="var(--chart-grid)" />
                <line x1="40" y1="240" x2="300" y2="240" stroke="var(--chart-grid)" />
                <line x1="170" y1="20" x2="170" y2="240" stroke="var(--chart-grid)" strokeDasharray="4 4" />
                <line x1="40" y1="130" x2="300" y2="130" stroke="var(--chart-grid)" strokeDasharray="4 4" />
                <text x="170" y="264" textAnchor="middle" fill="var(--text-silver)" fontFamily="JetBrains Mono" fontSize="9">
                  ENGAGEMENT (0-100) →
                </text>
                <text
                  x="14"
                  y="130"
                  textAnchor="middle"
                  fill="var(--text-silver)"
                  fontFamily="JetBrains Mono"
                  fontSize="9"
                  transform="rotate(-90 14 130)"
                >
                  CHURN RISK (%) →
                </text>
                {segGroups.map((grp) => {
                  const cx = 40 + (grp.engagementScore / 100) * 250;
                  const cy = 240 - Math.min(50, grp.baseChurnPct) * 4.2;
                  const r = Math.max(10, Math.min(24, grp.sharePct * 0.48));
                  const isDanger = grp.baseChurnPct >= 28;
                  return (
                    <g key={grp.id}>
                      <circle
                        cx={cx}
                        cy={cy}
                        r={r}
                        fill={isDanger ? 'rgba(255, 75, 62, 0.34)' : 'var(--chart-poly-fill)'}
                        stroke={isDanger ? '#FF4B3E' : 'var(--chart-poly-stroke)'}
                        strokeWidth="2"
                        style={{ cursor: 'pointer' }}
                        onMouseMove={(e) =>
                          onShowTooltip(
                            e,
                            grp.name,
                            `${grp.sharePct}% · Churn ${grp.baseChurnPct}% · Belonging ${grp.belongingScore}`
                          )
                        }
                        onMouseLeave={onHideTooltip}
                      />
                      <text
                        x={cx}
                        y={cy + 3}
                        textAnchor="middle"
                        fill="var(--text-white)"
                        fontFamily="JetBrains Mono"
                        fontSize="9"
                        fontWeight="700"
                      >
                        {grp.sharePct}%
                      </text>
                    </g>
                  );
                })}
              </svg>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-silver)', marginTop: '0.65rem', lineHeight: 1.5 }}>
                {segDimension === 'segment'
                  ? lang === 'es'
                    ? 'Segmentos Latentes (K-Means): agrupa usuarios por restricción financiera, uso/asistencia, propósito y pertenencia, mostrando qué cohortes predominan en cada clúster.'
                    : 'Latent K-Means segments grouped by price constraint, engagement, career ROI, and belonging.'
                  : lang === 'es'
                  ? `Vista de Cohorte (${dimensionTabs.find((d) => d.key === segDimension)?.shortLabel}): evalúa cada cohorte estructural bajo los mismos 4 ejes de riesgo y revela qué segmentos latentes la componen.`
                  : `Cohort perspective (${dimensionTabs.find((d) => d.key === segDimension)?.shortLabel}): evaluates structural cohorts on the same engagement vs churn axes.`}
              </p>
            </aside>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
              <div className="model-kpis-row">
                <div className="kpi-tile">
                  <div className="kpi-tile-lbl">
                    {segDimension === 'segment'
                      ? lang === 'es'
                        ? 'CLUSTERS ACTIVOS'
                        : 'ACTIVE CLUSTERS'
                      : lang === 'es'
                      ? 'COHORTES ACTIVAS'
                      : 'ACTIVE COHORTS'}
                  </div>
                  <div className="kpi-tile-val">{segGroups.length}</div>
                  <div className="kpi-tile-sub">{lang === 'es' ? 'Cobertura 100% base' : '100% base coverage'}</div>
                </div>
                <div className="kpi-tile coral-tile">
                  <div className="kpi-tile-lbl">{lang === 'es' ? 'MAYOR RIESGO CHURN' : 'HIGHEST RISK'}</div>
                  <div className="kpi-tile-val">
                    {Math.max(...segGroups.map((s) => s.baseChurnPct))}%
                  </div>
                  <div className="kpi-tile-sub">{lang === 'es' ? 'Foco contención' : 'Retention priority'}</div>
                </div>
                <div className="kpi-tile ice-tile">
                  <div className="kpi-tile-lbl">{lang === 'es' ? 'MAYOR PERTENENCIA' : 'PEAK BELONGING'}</div>
                  <div className="kpi-tile-val">
                    {Math.max(...segGroups.map((s) => s.belongingScore))}/100
                  </div>
                  <div className="kpi-tile-sub">{lang === 'es' ? 'Ancla comunidad' : 'Community anchor'}</div>
                </div>
                <div className="kpi-tile">
                  <div className="kpi-tile-lbl">{lang === 'es' ? 'MUESTRA VALIDADA' : 'LOADED SAMPLE'}</div>
                  <div className="kpi-tile-val">{records.length}</div>
                  <div className="kpi-tile-sub">{lang === 'es' ? 'Registros CSV/JSON' : 'CSV/JSON rows'}</div>
                </div>
              </div>

              <ExpandableCard
                lang={lang}
                modalTitle={
                  segDimension === 'segment'
                    ? lang === 'es'
                      ? 'Perfilamiento de Segmentos & Composición por Cohortes'
                      : 'Segment Profiles & Cohort Composition'
                    : lang === 'es'
                    ? `Perfilamiento por Cohorte (${dimensionTabs.find((d) => d.key === segDimension)?.shortLabel})`
                    : 'Cohort Profiles & Latent Segment Mix'
                }
                title={
                  segDimension === 'segment'
                    ? lang === 'es'
                      ? 'PERFILAMIENTO DE SEGMENTOS & COMPOSICIÓN POR COHORTES'
                      : 'SEGMENT PROFILES & COHORT COMPOSITION'
                    : lang === 'es'
                    ? `PERFILAMIENTO POR COHORTE (${dimensionTabs.find((d) => d.key === segDimension)?.shortLabel.toUpperCase()}) & MIX DE SEGMENTOS`
                    : `COHORT PROFILES & LATENT SEGMENT MIX`
                }
                badge={segDimension === 'segment' ? 'K-MEANS + COHORTES' : 'COHORTE + K-MEANS'}
              >
                <div className="tech-table-wrap">
                  <table className="tech-table">
                    <thead>
                      <tr>
                        <SortableTh sortKey="name" sort={segProfilesSort}>
                          {segDimension === 'segment'
                            ? lang === 'es'
                              ? 'Segmento'
                              : 'Segment'
                            : dimensionTabs.find((d) => d.key === segDimension)?.shortLabel}
                        </SortableTh>
                        <SortableTh sortKey="topCross" sort={segProfilesSort}>
                          {segDimension === 'segment'
                            ? lang === 'es'
                              ? 'Cohortes Predominantes'
                              : 'Top Cohorts Inside'
                            : lang === 'es'
                            ? 'Segmentos Predominantes'
                            : 'Top Segments Inside'}
                        </SortableTh>
                        <SortableTh sortKey="sharePct" sort={segProfilesSort} align="right">
                          Share
                        </SortableTh>
                        <SortableTh sortKey="arpuAnnual" sort={segProfilesSort} align="right">
                          ARPU
                        </SortableTh>
                        <SortableTh sortKey="baseChurnPct" sort={segProfilesSort} align="right">
                          Churn
                        </SortableTh>
                        <SortableTh sortKey="belongingScore" sort={segProfilesSort} align="right">
                          {lang === 'es' ? 'Pert.' : 'Belong.'}
                        </SortableTh>
                        <SortableTh sortKey="primaryDriver" sort={segProfilesSort}>
                          {lang === 'es' ? 'Driver Principal & Guía Focus Group' : 'Primary Driver & Probe'}
                        </SortableTh>
                      </tr>
                    </thead>
                    <tbody>
                      {segProfilesPag.pageItems.map((grp) => (
                        <tr key={grp.id}>
                          <td>
                            <div style={{ fontWeight: 700 }}>{grp.name}</div>
                            <div className="font-mono-tech" style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>
                              {grp.usersCount.toLocaleString()} {activeClient.monteCarlo.unitLabel}
                            </div>
                          </td>
                          <td>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.16rem' }}>
                              {grp.crossBreakdown.slice(0, 3).map((cb) => (
                                <span
                                  key={cb.label}
                                  className="font-mono-tech"
                                  style={{ fontSize: '0.63rem', color: 'var(--text-silver)' }}
                                >
                                  • {cb.label} ({cb.pct}%)
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="num-cell">{grp.sharePct}%</td>
                          <td className="num-cell">${grp.arpuAnnual}</td>
                          <td
                            className="num-cell"
                            style={{
                              color: grp.baseChurnPct >= 28 ? 'var(--coral)' : 'var(--text-white)',
                              fontWeight: 700,
                            }}
                          >
                            {grp.baseChurnPct}%
                          </td>
                          <td className="num-cell">{grp.belongingScore}/100</td>
                          <td>
                            <div style={{ color: 'var(--text-white)' }}>
                              {grp.primaryDriver}
                            </div>
                            <div
                              className="font-mono-tech"
                              style={{ fontSize: '0.64rem', color: 'var(--coral)', marginTop: '0.18rem' }}
                            >
                              {grp.surveyProbe}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <TablePagination
                  lang={lang}
                  page={segProfilesPag.page}
                  pageSize={segProfilesPag.pageSize}
                  totalItems={segProfilesPag.totalItems}
                  totalPages={segProfilesPag.totalPages}
                  startIndex={segProfilesPag.startIndex}
                  endIndex={segProfilesPag.endIndex}
                  onPageChange={segProfilesPag.setPage}
                  onPageSizeChange={segProfilesPag.setPageSize}
                  itemLabel={{ es: 'grupos', en: 'groups' }}
                />
              </ExpandableCard>
            </div>
          </div>
        </>
      )}

      {model === 'segmentation' && (() => {
        const sortedByChurn = [...segGroups].sort((a, b) => b.baseChurnPct - a.baseChurnPct);
        const riskiest = sortedByChurn[0] || segGroups[0];
        const anchorGrp = [...segGroups].sort((a, b) => b.belongingScore - a.belongingScore)[0] || segGroups[0];
        const weightedChurn = +(
          segGroups.reduce((acc, s) => acc + s.baseChurnPct * (s.sharePct / 100), 0)
        ).toFixed(1);
        const dimLabel = dimensionTabs.find((d) => d.key === segDimension)?.label || 'Segmentos';

        return (
          <SimulationDiagnosis
            lang={lang}
            modelName={
              lang === 'es'
                ? `Segmentación & Cohortes (${dimLabel})`
                : `Segmentation & Cohorts (${dimLabel})`
            }
            verdictLabel={
              riskiest && riskiest.baseChurnPct >= 30
                ? lang === 'es'
                  ? `BRECHA CRÍTICA · ${riskiest.baseChurnPct}% CHURN EN ${riskiest.name.toUpperCase()}`
                  : `CRITICAL GAP · ${riskiest.baseChurnPct}% CHURN`
                : lang === 'es'
                ? 'CARTERA EQUILIBRADA ENTRE GRUPOS'
                : 'BALANCED GROUP MIX'
            }
            verdictTone={riskiest && riskiest.baseChurnPct >= 28 ? 'coral' : 'emerald'}
            executiveSummary={
              lang === 'es'
                ? `Bajo la perspectiva "${dimLabel}", los ${segGroups.length} grupos explican un churn ponderado de ${weightedChurn}%. "${riskiest?.name}" (${riskiest?.sharePct}% de la base) concentra el mayor riesgo (${riskiest?.baseChurnPct}% churn), mientras "${anchorGrp?.name}" lidera en pertenencia (${anchorGrp?.belongingScore}/100).`
                : `Under "${dimLabel}", ${segGroups.length} groups explain ${weightedChurn}% weighted baseline churn. "${riskiest?.name}" shows peak risk (${riskiest?.baseChurnPct}%).`
            }
            assumptions={[
              {
                label: lang === 'es' ? 'Perspectiva / Grupos Activos' : 'Perspective / Groups',
                value: `${dimLabel} (${segGroups.length})`,
              },
              {
                label: lang === 'es' ? 'Muestra Calibrada (N)' : 'Calibrated Sample (N)',
                value: `${records.length} reg.`,
              },
              {
                label: lang === 'es' ? 'Ejes de Segmentación' : 'Clustering Axes',
                value: lang === 'es' ? 'Restricción · Uso · Pertenencia' : 'Price · Usage · Belonging',
              },
              {
                label: lang === 'es' ? 'Ventana Crítica Cliente' : 'Critical Window',
                value: activeClient.criticalWindowLabel[lang],
              },
            ]}
            resultsSummary={[
              {
                label: lang === 'es' ? 'Grupo Mayor Riesgo' : 'Highest Risk Group',
                value: `${riskiest?.name} (${riskiest?.baseChurnPct}%)`,
                tone: 'coral',
              },
              {
                label: lang === 'es' ? 'Grupo Ancla Pertenencia' : 'Belonging Anchor',
                value: `${anchorGrp?.name} (${anchorGrp?.belongingScore}/100)`,
                tone: 'emerald',
              },
              {
                label: lang === 'es' ? 'Churn Ponderado Cartera' : 'Weighted Portfolio Churn',
                value: `${weightedChurn}%`,
              },
              {
                label: lang === 'es' ? 'Participación Grupo Crítico' : 'Critical Group Share',
                value: `${riskiest?.sharePct}%`,
              },
            ]}
            risks={[
              {
                title:
                  lang === 'es'
                    ? 'Estrategia única diluida sobre grupos heterogéneos'
                    : 'One-size-fits-all rollout across heterogeneous groups',
                detail:
                  lang === 'es'
                    ? `Las motivaciones de "${riskiest?.name}" (${riskiest?.primaryDriver}) difieren del resto; aplicar beneficios indiferenciados reduce el ROI.`
                    : `Drivers for "${riskiest?.name}" differ structurally from anchor groups.`,
                severity: 'ALTO',
              },
              {
                title:
                  lang === 'es'
                    ? 'Composición cruzada oculta sin intervención dual'
                    : 'Cross-composition blind spot',
                detail:
                  lang === 'es'
                    ? `Dentro de "${riskiest?.name}", el subgrupo dominante es "${riskiest?.crossBreakdown[0]?.label || 'Base'}" (${riskiest?.crossBreakdown[0]?.pct || 0}%); intervenir ambos ejes acelera el lift.`
                    : `Dominant sub-group inside "${riskiest?.name}" is "${riskiest?.crossBreakdown[0]?.label || 'Base'}".`,
                severity: 'MEDIO',
              },
            ]}
            proposals={[
              {
                action:
                  lang === 'es'
                    ? `Ejecutar foco cualitativo y beneficios dirigidos en "${riskiest?.name}"`
                    : `Run qualitative probe & targeted perks on "${riskiest?.name}"`,
                impact:
                  lang === 'es'
                    ? `Validar en campo "${riskiest?.surveyProbe}" y activar el paquete específico en el Optimizador de Beneficios.`
                    : `Validate qualitative probe and configure tailored bundle in Benefit Optimizer.`,
                tag: lang === 'es' ? 'FOCALIZACIÓN' : 'TARGETING',
              },
              {
                action:
                  lang === 'es'
                    ? 'Alternar entre Segmentos y Cohortes antes de presupuestar'
                    : 'Switch between Segments and Cohorts prior to budgeting',
                impact:
                  lang === 'es'
                    ? 'Asegura que los beneficios cubran tanto la fricción conductual (segmento) como operativa (escuela/modalidad/duración).'
                    : 'Aligns behavioral and operational retention budgets.',
                tag: lang === 'es' ? 'DOBLE CORTE' : 'DUAL LENS',
              },
            ]}
            onOpenGeneralReport={onOpenGeneralReport}
          />
        );
      })()}

      {/* ====================================================================
          EBITDA BRIDGE & VALUATION PAGE (SLICEABLE BY SEGMENT OR COHORT)
         ==================================================================== */}
      {model === 'ebitda' && (
        <>
          {/* Unified Scope Filter Bar */}
          <ScopeFilterBar
            lang={lang}
            activeClient={activeClient}
            records={records}
            scopeDim={ebitdaScopeDim}
            scopeGroupId={ebitdaScopeGroupId}
            onChangeScope={(nextDim, nextGroup) => {
              setEbitdaScopeDim(nextDim);
              setEbitdaScopeGroupId(nextGroup ? nextGroup.id : 'ALL');
            }}
            label={lang === 'es' ? 'ALCANCE DE MODELAMIENTO:' : 'MODELING SCOPE:'}
          />

          <div className="model-asymmetric-grid">
            <aside className="hud-panel">
              <div className="hud-title">
                <span>{lang === 'es' ? 'PALANCAS DE EXPANSIÓN EV' : 'EV EXPANSION LEVERS'}</span>
                <span>{activeClient.exitMultiple}x MULTIPLE</span>
              </div>

              <div className="slider-block">
                <div className="slider-header">
                  <label htmlFor="pricingSlider" className="slider-title">
                    {t.sld1Label}
                  </label>
                  <span className="slider-badge">+{pricingVal.toFixed(1)}%</span>
                </div>
                <p className="slider-hint">{t.sld1Hint}</p>
                <input
                  type="range"
                  id="pricingSlider"
                  min="0"
                  max="8"
                  step="0.2"
                  value={pricingVal}
                  onChange={(e) => setPricingVal(parseFloat(e.target.value))}
                />
              </div>

              <div className="slider-block">
                <div className="slider-header">
                  <label htmlFor="retentionSlider" className="slider-title">
                    {t.sld2Label}
                  </label>
                  <span className="slider-badge">+{retentionVal.toFixed(1)}%</span>
                </div>
                <p className="slider-hint">{t.sld2Hint}</p>
                <input
                  type="range"
                  id="retentionSlider"
                  min="0"
                  max="10"
                  step="0.5"
                  value={retentionVal}
                  onChange={(e) => setRetentionVal(parseFloat(e.target.value))}
                />
              </div>

              <div className="slider-block">
                <div className="slider-header">
                  <label htmlFor="opexSlider" className="slider-title">
                    {t.sld3Label}
                  </label>
                  <span className="slider-badge">-{opexVal.toFixed(1)}%</span>
                </div>
                <p className="slider-hint">{t.sld3Hint}</p>
                <input
                  type="range"
                  id="opexSlider"
                  min="0"
                  max="9"
                  step="0.5"
                  value={opexVal}
                  onChange={(e) => setOpexVal(parseFloat(e.target.value))}
                />
              </div>

              <button
                type="button"
                className="btn-outline"
                style={{ width: '100%' }}
                onClick={() => {
                  setPricingVal(3.2);
                  setRetentionVal(4.5);
                  setOpexVal(3.5);
                }}
              >
                {t.wfCta}
              </button>
            </aside>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
              <div className="model-kpis-row">
                <div className="kpi-tile">
                  <div className="kpi-tile-lbl">{lang === 'es' ? 'EBITDA BASE' : 'BASE EBITDA'}</div>
                  <div className="kpi-tile-val">${ebitdaMetrics.baseEbitdaM.toFixed(1)}M</div>
                  <div className="kpi-tile-sub">
                    Rev: ${ebitdaMetrics.baseRevenueM}M · {ebitdaMetrics.scopeUsers.toLocaleString()} {activeClient.monteCarlo.unitLabel}
                  </div>
                </div>
                <div className="kpi-tile ice-tile">
                  <div className="kpi-tile-lbl">{t.simEbitdaLbl}</div>
                  <div className="kpi-tile-val">${ebitdaMetrics.targetEbitdaM.toFixed(1)}M</div>
                  <div className="kpi-tile-sub">
                    {selectedEbitdaGroup ? selectedEbitdaGroup.name : lang === 'es' ? 'Margen expandido' : 'Expanded margin'}
                  </div>
                </div>
                <div className="kpi-tile coral-tile">
                  <div className="kpi-tile-lbl">{t.simEvLbl}</div>
                  <div className="kpi-tile-val">+${ebitdaMetrics.deltaEvM.toFixed(1)}M</div>
                  <div className="kpi-tile-sub">{activeClient.exitMultiple}x EV/EBITDA</div>
                </div>
                <div className="kpi-tile">
                  <div className="kpi-tile-lbl">{lang === 'es' ? 'LIFT RETENCIÓN' : 'RETENTION LIFT'}</div>
                  <div className="kpi-tile-val">+${ebitdaMetrics.retentionImpactM.toFixed(1)}M</div>
                  <div className="kpi-tile-sub">
                    {lang === 'es' ? 'Sensibilidad:' : 'Sensitivity:'} {ebitdaMetrics.retSensitivity.toFixed(2)}x
                  </div>
                </div>
              </div>

              <ExpandableCard
                lang={lang}
                modalTitle={t.wfTitle}
                title={
                  <>
                    {t.wfTitle}
                    {selectedEbitdaGroup ? ` · ${selectedEbitdaGroup.name.toUpperCase()}` : ''}
                  </>
                }
                badge={`${activeClient.exitMultiple}x EV/EBITDA`}
              >

                {(() => {
                  const w = 640;
                  const h = 300;
                  const padL = 52;
                  const padR = 24;
                  const padT = 30;
                  const padB = 44;
                  const maxVal = Math.max(4, ebitdaMetrics.targetEbitdaM * 1.18);
                  const getY = (v: number) =>
                    padT + ((maxVal - v) / maxVal) * (h - padT - padB);
                  const zeroY = getY(0);
                  const slotW = (w - padL - padR) / wfBars.length;
                  const barW = Math.min(72, slotW * 0.58);

                  return (
                    <svg viewBox="0 0 640 300" style={{ width: '100%', height: '300px' }}>
                      {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                        const g = +(maxVal * frac).toFixed(1);
                        const y = getY(g);
                        return (
                          <g key={frac}>
                            <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="var(--chart-grid)" />
                            <text x="6" y={y + 4} fill="var(--text-silver)" fontFamily="JetBrains Mono" fontSize="10">
                              ${g}M
                            </text>
                          </g>
                        );
                      })}

                      {wfBars.map((b, idx) => {
                        const x = padL + idx * slotW + (slotW - barW) / 2;
                        const yTop = getY(b.end);
                        const yBot = getY(b.start);
                        const barH = Math.max(4, yBot - yTop);
                        const nextX = padL + (idx + 1) * slotW + (slotW - barW) / 2;
                        const labelText = b.isTotal ? `$${b.val.toFixed(1)}M` : `+$${b.val.toFixed(1)}M`;

                        return (
                          <g key={b.label}>
                            {idx < wfBars.length - 1 && (
                              <line
                                x1={x + barW}
                                y1={yTop}
                                x2={nextX}
                                y2={yTop}
                                stroke="var(--text-muted)"
                                strokeDasharray="3 3"
                              />
                            )}
                            <rect
                              x={x}
                              y={yTop}
                              width={barW}
                              height={barH}
                              rx="6"
                              fill={b.fill}
                              style={{ cursor: 'pointer' }}
                              onMouseMove={(e) => onShowTooltip(e, `${b.label}:`, labelText)}
                              onMouseLeave={onHideTooltip}
                            />
                            <text
                              x={x + barW / 2}
                              y={yTop - 8}
                              textAnchor="middle"
                              fill="var(--text-white)"
                              fontFamily="JetBrains Mono"
                              fontSize="11"
                              fontWeight="700"
                            >
                              {labelText}
                            </text>
                            <text
                              x={x + barW / 2}
                              y={zeroY + 20}
                              textAnchor="middle"
                              fill="var(--text-silver)"
                              fontFamily="JetBrains Mono"
                              fontSize="10"
                            >
                              {b.label}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  );
                })()}
                <p className="font-mono-tech" style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>
                  {t.wfFootnote}
                </p>

                {/* Contribution by Segment / Cohort */}
                <div style={{ marginTop: '1rem', paddingTop: '0.85rem', borderTop: '1px solid var(--border-hairline)' }}>
                  <div className="font-mono-tech" style={{ fontSize: '0.66rem', color: 'var(--text-muted)', marginBottom: '0.55rem' }}>
                    {lang === 'es'
                      ? `APORTE AL ΔEV POR ${ebitdaScopeDim === 'all' ? 'SEGMENTO LATENTE' : dimensionTabs.find((d) => d.key === ebitdaScopeDim)?.shortLabel.toUpperCase()} (CLIC PARA AISLAR):`
                      : `ΔEV CONTRIBUTION BY GROUP (CLICK TO ISOLATE):`}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.5rem' }}>
                    {ebitdaMetrics.groupContributions.map((item) => {
                      const isSel = selectedEbitdaGroup?.id === item.group.id;
                      return (
                        <button
                          key={item.group.id}
                          type="button"
                          onClick={() => {
                            if (ebitdaScopeDim === 'all') setEbitdaScopeDim('segment');
                            setEbitdaScopeGroupId(item.group.id);
                          }}
                          style={{
                            textAlign: 'left',
                            padding: '0.55rem 0.7rem',
                            borderRadius: '8px',
                            border: isSel ? '1px solid var(--coral)' : '1px solid var(--border-hairline)',
                            background: isSel ? 'var(--coral-soft)' : 'var(--bg-inset)',
                            cursor: 'pointer',
                          }}
                        >
                          <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-white)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {item.group.name}
                          </div>
                          <div className="font-mono-tech" style={{ fontSize: '0.68rem', color: '#10B981', fontWeight: 700, marginTop: '0.2rem' }}>
                            +${item.deltaEvM.toFixed(1)}M EV
                          </div>
                          <div className="font-mono-tech" style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>
                            {item.group.sharePct}% base · Churn {item.group.baseChurnPct}%
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </ExpandableCard>
            </div>
          </div>
        </>
      )}

      {model === 'ebitda' && (
        <SimulationDiagnosis
          lang={lang}
          modelName={lang === 'es' ? 'Bridge de EBITDA y Valoración (EV)' : 'EBITDA Bridge & Valuation (EV)'}
          verdictLabel={
            ebitdaMetrics.deltaEvM >= 15
              ? lang === 'es'
                ? `EXPANSIÓN EV +$${ebitdaMetrics.deltaEvM.toFixed(1)}M (${activeClient.exitMultiple}x)`
                : `EV EXPANSION +$${ebitdaMetrics.deltaEvM.toFixed(1)}M`
              : lang === 'es'
              ? `CREACIÓN EV +$${ebitdaMetrics.deltaEvM.toFixed(1)}M (${activeClient.exitMultiple}x)`
              : `EV EXPANSION +$${ebitdaMetrics.deltaEvM.toFixed(1)}M`
          }
          verdictTone={ebitdaMetrics.deltaEvM > 0 ? 'emerald' : 'coral'}
          executiveSummary={
            lang === 'es'
              ? `Sobre ${selectedEbitdaGroup ? `"${selectedEbitdaGroup.name}" (${selectedEbitdaGroup.sharePct}% de la base)` : 'la base total 100%'}, desde un EBITDA base de $${ebitdaMetrics.baseEbitdaM.toFixed(1)}M (margen ${activeClient.baseMarginPct}%), las palancas de pricing (+${pricingVal.toFixed(1)}%), retención (+${retentionVal.toFixed(1)}%, sensibilidad ${ebitdaMetrics.retSensitivity.toFixed(2)}x) y OpEx (-${opexVal.toFixed(1)}%) expanden el EBITDA Año 3 a $${ebitdaMetrics.targetEbitdaM.toFixed(1)}M (+$${ebitdaMetrics.deltaEvM.toFixed(1)}M EV).`
              : `Across ${selectedEbitdaGroup ? `"${selectedEbitdaGroup.name}"` : '100% portfolio'} from $${ebitdaMetrics.baseEbitdaM.toFixed(1)}M base EBITDA, combined levers grow Year-3 EBITDA to $${ebitdaMetrics.targetEbitdaM.toFixed(1)}M (+$${ebitdaMetrics.deltaEvM.toFixed(1)}M EV at ${activeClient.exitMultiple}x).`
          }
          assumptions={[
            {
              label: lang === 'es' ? 'Alcance / Base Activa' : 'Scope / Active Base',
              value: `${selectedEbitdaGroup ? selectedEbitdaGroup.name : 'Base 100%'} (${ebitdaMetrics.scopeUsers.toLocaleString()})`,
            },
            {
              label: lang === 'es' ? 'Ingresos / EBITDA Base' : 'Base Revenue / EBITDA',
              value: `$${ebitdaMetrics.baseRevenueM}M / $${ebitdaMetrics.baseEbitdaM.toFixed(1)}M`,
            },
            {
              label: lang === 'es' ? 'Palanca Pricing / Retención' : 'Pricing / Retention Lever',
              value: `+${pricingVal.toFixed(1)}% / +${retentionVal.toFixed(1)}%`,
            },
            {
              label: lang === 'es' ? 'Eficiencia OpEx / Múltiplo' : 'OpEx Efficiency / Multiple',
              value: `-${opexVal.toFixed(1)}% · ${activeClient.exitMultiple}x`,
            },
          ]}
          resultsSummary={[
            {
              label: lang === 'es' ? 'EBITDA Proyectado Año 3' : 'Projected Year-3 EBITDA',
              value: `$${ebitdaMetrics.targetEbitdaM.toFixed(1)}M`,
              tone: 'emerald',
            },
            {
              label: lang === 'es' ? 'Expansión de Valor (ΔEV)' : 'Enterprise Value Lift (ΔEV)',
              value: `+$${ebitdaMetrics.deltaEvM.toFixed(1)}M`,
              tone: 'emerald',
            },
            {
              label: lang === 'es' ? 'Aporte Retención + Pricing' : 'Retention + Pricing Lift',
              value: `+$${(ebitdaMetrics.retentionImpactM + ebitdaMetrics.pricingImpactM).toFixed(1)}M`,
            },
            {
              label: lang === 'es' ? 'Aporte Eficiencia OpEx' : 'OpEx Efficiency Lift',
              value: `+$${ebitdaMetrics.opexImpactM.toFixed(1)}M`,
            },
          ]}
          risks={[
            {
              title:
                lang === 'es'
                  ? 'Elasticidad adversa al subir pricing sin respaldo de beneficios'
                  : 'Price elasticity backlash without perceived value',
              detail:
                lang === 'es'
                  ? `Subir precios en +${pricingVal.toFixed(1)}% sin anclar primero el valor en retención (+${retentionVal.toFixed(1)}%) erosiona la base activa y neutraliza el múltiplo.`
                  : `Raising pricing +${pricingVal.toFixed(1)}% without pairing retention value risks net subscriber contraction.`,
              severity: pricingVal > 4.5 ? 'ALTO' : 'MEDIO',
            },
            {
              title:
                lang === 'es'
                  ? 'Desfase entre costo de implementación y captura en EBITDA'
                  : 'Timing lag between capex/opex and EBITDA capture',
              detail:
                lang === 'es'
                  ? 'El bridge asume captura estabilizada al Año 3; los bimestres 1 a 4 enfrentan inversión inicial de beneficios y soporte.'
                  : 'Steady-state Year-3 bridge omits J-curve implementation ramp during year 1.',
              severity: 'MEDIO',
            },
          ]}
          proposals={[
            {
              action:
                lang === 'es'
                  ? 'Secuenciar retención antes de ajuste de pricing'
                  : 'Sequence retention uplift ahead of pricing moves',
              impact:
                lang === 'es'
                  ? `La retención aporta +$${ebitdaMetrics.retentionImpactM.toFixed(1)}M directos con bajo riesgo de rechazo, blindando el alza de ARPU posterior.`
                  : `Secures +$${ebitdaMetrics.retentionImpactM.toFixed(1)}M EBITDA base before capturing pricing upside.`,
              tag: lang === 'es' ? 'SECUENCIA P1' : 'SEQUENCE P1',
            },
            {
              action:
                lang === 'es'
                  ? 'Priorizar el grupo de mayor ΔEV marginal en el despliegue'
                  : 'Prioritize top ΔEV group in rollout sequence',
              impact:
                lang === 'es'
                  ? 'Alinea la captura determinística del bridge EV con la asignación focalizada de beneficios.'
                  : 'Aligns deterministic EV bridge with targeted benefit allocation.',
              tag: lang === 'es' ? 'GOBERNANZA EV' : 'EV GOVERNANCE',
            },
          ]}
          onOpenGeneralReport={onOpenGeneralReport}
        />
      )}
    </div>
  );
}

