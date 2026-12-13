import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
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
  type ThemeMode,
} from '../data/advisoryData';
import {
  type AnalysisGroupItem,
  buildAnalysisGroups,
  type ScopeDimensionKey,
} from '../utils/cohortDimensions';
import { postCrmMessage } from '../utils/crmSync';

interface DiscreteChoicePageProps {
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

interface AlternativeItem {
  id: string;
  name: string;
  shortLabel: string;
  baseValue: number;
  frictionFactor: number;
  unitCost: number;
}

type CatalogPresetKey = 'equilibrado' | 'alivio_costo' | 'pertenencia_plus' | 'empleabilidad';

const IPLACEX_ALTERNATIVES: AlternativeItem[] = [
  {
    id: 'alivio_cuota',
    name: 'Beca Continuidad + Flexibilidad Cuotas',
    shortLabel: 'Beca (alivio)',
    baseValue: 2.35,
    frictionFactor: 1.15,
    unitCost: 24000,
  },
  {
    id: 'tutorias_lms',
    name: 'Tutorías Clave + Apoyo Técnico/LMS',
    shortLabel: 'Tutorías (lms)',
    baseValue: 2.05,
    frictionFactor: 0.85,
    unitCost: 13500,
  },
  {
    id: 'pertenencia_red',
    name: 'Comunidad, Mentorías y Salud/Bienestar',
    shortLabel: 'Comunidad (red)',
    baseValue: 1.95,
    frictionFactor: 0.75,
    unitCost: 11000,
  },
  {
    id: 'empleabilidad',
    name: 'Empleabilidad, CV y Micro-Credenciales',
    shortLabel: 'Empleabilidad',
    baseValue: 1.85,
    frictionFactor: 0.9,
    unitCost: 12000,
  },
  {
    id: 'no_activar',
    name: 'No Activar / Mantener Status Quo',
    shortLabel: 'No Activar',
    baseValue: 1.65,
    frictionFactor: 0,
    unitCost: 0,
  },
];

function buildChoiceModifiersFromGroup(
  group: AnalysisGroupItem | null,
  alternatives: AlternativeItem[]
): Record<string, number> {
  if (!group) return {};
  const priceBias = (group.priceSensitivity - 55) / 100;
  const engDeficit = (70 - group.engagementScore) / 100;
  const belDeficit = (62 - group.belongingScore) / 100;
  const churnBias = (group.baseChurnPct - 24) / 100;

  const mods: Record<string, number> = {
    no_activar: -Math.max(0.05, Math.min(0.32, 0.1 + churnBias * 0.7)),
  };

  alternatives.forEach((alt) => {
    if (alt.id === 'no_activar') return;
    const tag = `${alt.id} ${alt.name}`.toLowerCase();
    if (tag.includes('cuota') || tag.includes('beca') || tag.includes('alivio') || tag.includes('financ')) {
      mods[alt.id] = +(priceBias * 1.35 + churnBias * 0.85).toFixed(2);
    } else if (tag.includes('tutor') || tag.includes('lms') || tag.includes('académ') || tag.includes('apoyo')) {
      mods[alt.id] = +(engDeficit * 1.45 + group.sensitivity.tutoria * 0.35).toFixed(2);
    } else if (tag.includes('perten') || tag.includes('comun') || tag.includes('salud') || tag.includes('red')) {
      mods[alt.id] = +(belDeficit * 1.4 + 0.08).toFixed(2);
    } else if (tag.includes('empleab') || tag.includes('credencial') || tag.includes('cv') || tag.includes('valor')) {
      mods[alt.id] = +((-engDeficit) * 1.25 + 0.12).toFixed(2);
    } else {
      mods[alt.id] = +(priceBias * 0.55 + engDeficit * 0.45).toFixed(2);
    }
  });

  return mods;
}

export function DiscreteChoicePage({
  lang,
  theme,
  activeClient,
  records,
  onCalibrateFromRecords,
  onOpenGeneralReport,
}: DiscreteChoicePageProps) {
  const isIplacex = activeClient.id === 'iplacex-edu';
  const isClp = activeClient.currency === 'CLP';

  const alternativesCatalog = useMemo<AlternativeItem[]>(() => {
    const impAlts = activeClient.importedModels?.discrete?.alternatives;
    if (impAlts && impAlts.length > 0) {
      const mapped = impAlts.map((a) => ({
        id: a.id,
        name: a.name,
        shortLabel: a.shortLabel || a.name.split(' ')[0].slice(0, 14),
        baseValue: a.baseValue,
        frictionFactor: a.frictionFactor,
        unitCost: a.unitCost,
      }));
      if (!mapped.some((m) => m.id === 'no_activar')) {
        mapped.push({
          id: 'no_activar',
          name: lang === 'es' ? 'No Activar / Mantener Status Quo' : 'Do Not Activate / Status Quo',
          shortLabel: lang === 'es' ? 'No Activar' : 'Status Quo',
          baseValue: 1.65,
          frictionFactor: 0,
          unitCost: 0,
        });
      }
      return mapped;
    }

    if (isIplacex) {
      return IPLACEX_ALTERNATIVES.map((alt) => ({
        ...alt,
        name:
          lang === 'en' && alt.id === 'no_activar'
            ? 'Do Not Activate / Status Quo'
            : alt.name,
        shortLabel:
          lang === 'en' && alt.id === 'no_activar' ? 'Status Quo' : alt.shortLabel,
      }));
    }

    const mapped = activeClient.benefits.slice(0, 4).map((b, idx) => ({
      id: b.id,
      name: b.name[lang],
      shortLabel: b.name[lang].split(' ')[0].slice(0, 12),
      baseValue: +(1.7 + b.retentionLiftPts * 0.11 + b.belongingLiftPts * 0.025).toFixed(2),
      frictionFactor: +(0.72 + idx * 0.12).toFixed(2),
      unitCost: isClp ? Math.round(b.costPerUserMonthly * 2 * 950) : +(b.costPerUserMonthly * 2).toFixed(1),
    }));

    mapped.push({
      id: 'no_activar',
      name: lang === 'es' ? 'No Activar / Mantener Status Quo' : 'Do Not Activate / Status Quo',
      shortLabel: lang === 'es' ? 'No Activar' : 'Status Quo',
      baseValue: 1.65,
      frictionFactor: 0,
      unitCost: 0,
    });
    return mapped;
  }, [isIplacex, activeClient.benefits, isClp, lang]);

  const [scopeDim, setScopeDim] = useState<ScopeDimensionKey>('all');
  const [scopeGroupId, setScopeGroupId] = useState<string>('ALL');
  const [activePreset, setActivePreset] = useState<CatalogPresetKey>('equilibrado');
  const [targetPop, setTargetPop] = useState<number>(10000);
  const [betaFriction, setBetaFriction] = useState<number>(-1.2);
  const [betaValue, setBetaValue] = useState<number>(1.45);
  const [activationFriction, setActivationFriction] = useState<number>(4.0);
  const [logitScale, setLogitScale] = useState<number>(1.0);
  const [retainedValue, setRetainedValue] = useState<number>(145000);
  const [activeShift, setActiveShift] = useState<Record<string, number>>({});
  const [hoverAltIdx, setHoverAltIdx] = useState<number | null>(null);
  const [crmStatusMsg, setCrmStatusMsg] = useState<string>('');
  const [crmTimestamp, setCrmTimestamp] = useState<string>('');
  const [toastMsg, setToastMsg] = useState<string>('');

  const scopeGroups = useMemo<AnalysisGroupItem[]>(() => {
    if (scopeDim === 'all') return [];
    return buildAnalysisGroups(activeClient, records, scopeDim, lang);
  }, [scopeDim, activeClient, records, lang]);

  const selectedScopeGroup = useMemo(() => {
    if (scopeDim === 'all' || scopeGroupId === 'ALL') return null;
    return scopeGroups.find((g) => g.id === scopeGroupId) || null;
  }, [scopeDim, scopeGroupId, scopeGroups]);

  const segmentKey = selectedScopeGroup ? selectedScopeGroup.name : lang === 'es' ? 'Base Completa (100%)' : 'Full Base (100%)';

  const getBaseTargetPop = () => {
    const imp = activeClient.importedModels?.discrete;
    if (isIplacex) return imp?.target_population ?? 10000;
    return imp?.target_population ?? Math.max(1000, Math.min(50000, Math.round(activeClient.activeUsers / 5) * 5));
  };

  const getBaseRetainedVal = () =>
    isClp
      ? 145000
      : Math.max(25, Math.round(activeClient.annualArpuUsd * (activeClient.baseMarginPct / 100) * 1.15));

  const handleScopeChange = (nextDim: ScopeDimensionKey, nextGroup: AnalysisGroupItem | null) => {
    setScopeDim(nextDim);
    setScopeGroupId(nextGroup ? nextGroup.id : 'ALL');
    const basePop = getBaseTargetPop();
    const baseVal = getBaseRetainedVal();
    if (!nextGroup) {
      setTargetPop(basePop);
      setRetainedValue(baseVal);
      return;
    }
    const share = Math.max(0.05, nextGroup.sharePct / 100);
    const arpuRatio = nextGroup.arpuAnnual / Math.max(1, activeClient.annualArpuUsd);
    setTargetPop(Math.max(500, Math.round((basePop * share) / 250) * 250));
    setRetainedValue(Math.max(isClp ? 35000 : 15, Math.round(baseVal * arpuRatio)));
  };

  useEffect(() => {
    const imp = activeClient.importedModels?.discrete;
    setScopeDim('all');
    setScopeGroupId('ALL');
    setActivePreset('equilibrado');
    setActiveShift({});
    setBetaFriction(imp?.beta_friction ?? -1.2);
    setBetaValue(imp?.beta_value ?? 1.45);
    setActivationFriction(imp?.activation_friction_0_10 ?? 4.0);
    setLogitScale(imp?.logit_scale ?? 1.0);
    if (isIplacex) {
      setTargetPop(imp?.target_population ?? 10000);
      setRetainedValue(145000);
    } else {
      setTargetPop(
        imp?.target_population ??
          Math.max(1000, Math.min(50000, Math.round(activeClient.activeUsers / 5) * 5))
      );
      setRetainedValue(
        isClp
          ? 145000
          : Math.max(25, Math.round(activeClient.annualArpuUsd * (activeClient.baseMarginPct / 100) * 1.15))
      );
    }
    setCrmStatusMsg('');
    setCrmTimestamp('');
  }, [activeClient, isIplacex, isClp]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2400);
  };

  const fmtCurrency = (val: number) =>
    isClp ? `$${Math.round(val).toLocaleString('es-CL')}` : `$${Math.round(val).toLocaleString('en-US')}`;

  const presets: {
    key: CatalogPresetKey;
    label: string;
    betaFriction: number;
    betaValue: number;
    friction: number;
    scale: number;
    shift: Record<string, number>;
  }[] = useMemo(() => {
    const firstId = alternativesCatalog[0]?.id || 'alivio_cuota';
    const secondId = alternativesCatalog[1]?.id || 'tutorias_lms';
    const thirdId = alternativesCatalog[2]?.id || 'pertenencia_red';
    const fourthId = alternativesCatalog[3]?.id || 'empleabilidad';

    return [
      {
        key: 'equilibrado',
        label: lang === 'es' ? 'Catálogo Equilibrado' : 'Balanced Catalog',
        betaFriction: -1.2,
        betaValue: 1.45,
        friction: 4.0,
        scale: 1.0,
        shift: {},
      },
      {
        key: 'alivio_costo',
        label: isIplacex
          ? lang === 'es'
            ? 'Foco Alivio Cuotas'
            : 'Fee Relief Focus'
          : lang === 'es'
          ? 'Foco Retención Base'
          : 'Core Retention Focus',
        betaFriction: -1.35,
        betaValue: 1.55,
        friction: 3.5,
        scale: 1.05,
        shift: { [firstId]: 0.45 },
      },
      {
        key: 'pertenencia_plus',
        label: lang === 'es' ? 'Foco Pertenencia + Red' : 'Belonging + Community',
        betaFriction: -1.0,
        betaValue: 1.5,
        friction: 2.5,
        scale: 1.1,
        shift: { [thirdId]: 0.5, [secondId]: 0.2 },
      },
      {
        key: 'empleabilidad',
        label: isIplacex
          ? lang === 'es'
            ? 'Foco Empleabilidad'
            : 'Employability Focus'
          : lang === 'es'
          ? 'Foco Valor Agregado'
          : 'Added-Value Focus',
        betaFriction: -1.1,
        betaValue: 1.5,
        friction: 3.0,
        scale: 1.05,
        shift: { [fourthId]: 0.55 },
      },
    ];
  }, [alternativesCatalog, isIplacex, lang]);

  const handleSelectPreset = (p: (typeof presets)[number]) => {
    setActivePreset(p.key);
    setBetaFriction(p.betaFriction);
    setBetaValue(p.betaValue);
    setActivationFriction(p.friction);
    setLogitScale(p.scale);
    setActiveShift(p.shift);
  };

  const handleReset = () => {
    setScopeDim('all');
    setScopeGroupId('ALL');
    setActivePreset('equilibrado');
    setBetaFriction(-1.2);
    setBetaValue(1.45);
    setActivationFriction(4.0);
    setLogitScale(1.0);
    setActiveShift({});
    if (isIplacex) {
      setTargetPop(10000);
      setRetainedValue(145000);
    } else {
      setTargetPop(Math.max(1000, Math.min(50000, Math.round(activeClient.activeUsers / 5) * 5)));
      setRetainedValue(
        isClp
          ? 145000
          : Math.max(25, Math.round(activeClient.annualArpuUsd * (activeClient.baseMarginPct / 100) * 1.15))
      );
    }
    showToast(
      lang === 'es'
        ? 'Parámetros de Elección Discreta restablecidos'
        : 'Discrete Choice parameters reset'
    );
  };

  const choiceResults = useMemo(() => {
    const segMod = buildChoiceModifiersFromGroup(selectedScopeGroup, alternativesCatalog);

    const safeScale = Math.max(1e-6, logitScale);
    const utilities = alternativesCatalog.map((alt) => {
      const mod = (segMod[alt.id] || 0) + (activeShift[alt.id] || 0);
      const perceivedValue = betaValue * (alt.baseValue + mod);
      const frictionPenalty = betaFriction * (activationFriction / 10) * alt.frictionFactor;
      const V = perceivedValue + frictionPenalty;
      const scaledV = safeScale * V;
      return {
        ...alt,
        V,
        scaledV,
        perceivedValue,
        frictionPenalty,
      };
    });

    const maxScaledV = utilities.reduce((m, item) => Math.max(m, item.scaledV), -Infinity);
    const evaluated = utilities.map((item) => ({
      ...item,
      expUtil: Math.exp(item.scaledV - maxScaledV),
    }));

    const sumExp = evaluated.reduce((acc, item) => acc + item.expUtil, 0);
    const logSum = (maxScaledV + Math.log(Math.max(1e-12, sumExp))) / safeScale;

    let totalCost = 0;
    let totalAdopted = 0;
    let noAdoptShare = 0;

    const withProbs = evaluated.map((item) => {
      const prob = sumExp > 0 ? item.expUtil / sumExp : 1 / Math.max(1, evaluated.length);
      const users = Math.round(prob * targetPop);
      const cost = item.id === 'no_activar' ? 0 : users * item.unitCost;
      totalCost += cost;
      if (item.id === 'no_activar') {
        noAdoptShare = prob;
      } else {
        totalAdopted += users;
      }
      return { ...item, prob, users, cost };
    });

    const adoptionShare = 1 - noAdoptShare;
    const incrementalRetained = totalAdopted * 0.28;
    const grossBenefit = incrementalRetained * retainedValue;
    const netReturn = grossBenefit - totalCost;

    const benefitOnly = withProbs
      .filter((x) => x.id !== 'no_activar')
      .sort((a, b) => b.prob - a.prob);
    const topOpt = benefitOnly[0] || withProbs[0];

    return {
      withProbs,
      logSum,
      totalCost,
      totalAdopted,
      adoptionShare,
      netReturn,
      topOpt,
    };
  }, [
    selectedScopeGroup,
    alternativesCatalog,
    activeShift,
    betaValue,
    betaFriction,
    activationFriction,
    logitScale,
    targetPop,
    retainedValue,
  ]);

  const altAccessors = useMemo(
    () => ({
      name: (r: (typeof choiceResults.withProbs)[number]) => r.name,
      V: (r: (typeof choiceResults.withProbs)[number]) => r.V,
      frictionPenalty: (r: (typeof choiceResults.withProbs)[number]) => r.frictionPenalty,
      prob: (r: (typeof choiceResults.withProbs)[number]) => r.prob,
      users: (r: (typeof choiceResults.withProbs)[number]) => r.users,
      cost: (r: (typeof choiceResults.withProbs)[number]) => r.cost,
    }),
    []
  );
  const { sortedItems: sortedAlts, sort: altSort } = useTableSort(
    choiceResults.withProbs,
    altAccessors,
    `${activeClient.id}-${segmentKey}`
  );
  const altPag = useTablePagination(
    sortedAlts,
    5,
    `${activeClient.id}-${segmentKey}-${altSort.key}-${altSort.dir}`
  );

  const latestCrmPayload = useMemo(
    () => ({
      module: 'predictive_models',
      model_type: 'discrete_choice_multinomial_logit',
      client: activeClient.clientName.split('·')[0].split('—')[0].trim(),
      initiative: isIplacex ? 'I09_PDEI_2027_2030' : activeClient.id.toUpperCase(),
      inputs: {
        segment: segmentKey,
        target_population: targetPop,
        beta_friction: betaFriction,
        beta_value: betaValue,
        activation_friction_0_10: activationFriction,
        logit_scale: logitScale,
        retained_unit_value: retainedValue,
      },
      outputs: {
        total_adoption_pct: +(choiceResults.adoptionShare * 100).toFixed(2),
        adopted_units: choiceResults.totalAdopted,
        top_benefit_id: choiceResults.topOpt.id,
        top_benefit_share_pct: +(choiceResults.topOpt.prob * 100).toFixed(2),
        expected_consumer_surplus_logsum: +choiceResults.logSum.toFixed(3),
        estimated_benefit_cost: Math.round(choiceResults.totalCost),
        net_expected_return: Math.round(choiceResults.netReturn),
        shares: choiceResults.withProbs.map((x) => ({
          id: x.id,
          prob_pct: +(x.prob * 100).toFixed(2),
          units: x.users,
          utility: +x.V.toFixed(3),
        })),
      },
    }),
    [
      activeClient.clientName,
      activeClient.id,
      isIplacex,
      segmentKey,
      targetPop,
      betaFriction,
      betaValue,
      activationFriction,
      logitScale,
      retainedValue,
      choiceResults,
    ]
  );

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(latestCrmPayload, null, 2));
      showToast(
        lang === 'es' ? 'JSON de Elección Discreta copiado' : 'Discrete Choice JSON copied'
      );
    } catch {
      showToast(lang === 'es' ? 'Copia el JSON desde el panel inferior' : 'Copy JSON from bottom panel');
    }
  };

  const handleSendCrm = () => {
    postCrmMessage('46Y2_PREDICTIVE_MODEL_RESULT', latestCrmPayload);
    window.dispatchEvent(new CustomEvent('discreteChoiceModelResult', { detail: latestCrmPayload }));
    setCrmStatusMsg(lang === 'es' ? 'Payload emitido al bus CRM' : 'Payload emitted to CRM bus');
    setCrmTimestamp(
      `${lang === 'es' ? 'Emitido:' : 'Sent:'} ${new Date().toLocaleTimeString(lang === 'es' ? 'es-CL' : 'en-US')}`
    );
    showToast(
      lang === 'es'
        ? 'Resultado enviado al módulo de modelos predictivos'
        : 'Result emitted to predictive module'
    );
  };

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
            showToast(
              lang === 'es'
                ? `✓ ${parsed.length} registros JSON cargados`
                : `✓ ${parsed.length} JSON records loaded`
            );
          } else if (parsed.inputs) {
            if (typeof parsed.inputs.target_population === 'number') setTargetPop(parsed.inputs.target_population);
            if (typeof parsed.inputs.beta_friction === 'number') setBetaFriction(parsed.inputs.beta_friction);
            if (typeof parsed.inputs.beta_value === 'number') setBetaValue(parsed.inputs.beta_value);
            if (typeof parsed.inputs.activation_friction_0_10 === 'number') {
              setActivationFriction(parsed.inputs.activation_friction_0_10);
            }
            if (typeof parsed.inputs.logit_scale === 'number') setLogitScale(parsed.inputs.logit_scale);
            showToast(lang === 'es' ? '✓ Parámetros JSON importados' : '✓ JSON parameters imported');
          }
        } catch {
          showToast(lang === 'es' ? 'Error al leer JSON' : 'JSON parse error');
        }
      } else {
        const rows = parseCsvToRecords(text);
        if (rows.length > 0) {
          onCalibrateFromRecords(rows, {
            name: file.name,
            fileName: file.name,
            sourceType: 'csv',
          });
          showToast(
            lang === 'es' ? `✓ ${rows.length} filas CSV cargadas` : `✓ ${rows.length} CSV rows loaded`
          );
        } else {
          showToast(lang === 'es' ? 'Formato CSV no reconocido' : 'Unrecognized CSV format');
        }
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Dual-Theme SVG tokens
  const isLight = theme === 'light';
  const svgGrid = isLight ? '#DCE6EC' : 'rgba(255,255,255,0.08)';
  const svgText = isLight ? '#0D161C' : '#F4F6F8';
  const svgMuted = isLight ? '#5E7582' : '#9EB0B6';
  const emeraldColor = isLight ? '#059669' : '#4FD1A5';
  const iceColor = isLight ? '#2F5E76' : '#6BC4FF';
  const neutralBar = isLight ? '#CBD8E0' : 'rgba(158, 176, 182, 0.45)';
  const valBarColor = isLight ? '#1D4B61' : 'rgba(255, 255, 255, 0.85)';

  const barColors = ['#FF4B3E', emeraldColor, isLight ? '#1D4B61' : '#FFFFFF', iceColor, neutralBar];

  const maxProbPct = Math.max(
    55,
    Math.ceil(Math.max(...choiceResults.withProbs.map((x) => x.prob * 100)) / 10) * 10
  );

  const maxUtilAxis = Math.max(
    4,
    Math.ceil(
      Math.max(
        ...choiceResults.withProbs.map((x) => Math.max(x.perceivedValue, Math.abs(x.frictionPenalty)))
      )
    )
  );

  return (
    <div className="site-container">
      {toastMsg && (
        <div
          className="font-mono-tech"
          style={{
            position: 'fixed',
            bottom: '22px',
            right: '22px',
            background: 'var(--coral)',
            color: '#FFFFFF',
            fontWeight: 700,
            fontSize: '0.75rem',
            padding: '0.65rem 1rem',
            borderRadius: '8px',
            boxShadow: '0 12px 28px rgba(0,0,0,0.45)',
            zIndex: 300,
          }}
        >
          {toastMsg}
        </div>
      )}

      {/* TOP INSTITUTIONAL HEADER */}
      <ReportHeader
        eyebrow="MODELO 07 · DISCRETE CHOICE · MULTINOMIAL LOGIT (CONJOINT)"
        title={`${lang === 'es' ? 'ELECCIÓN DISCRETA (LOGIT)' : 'DISCRETE CHOICE (LOGIT)'} · ${activeClient.clientName.split('·')[0].split('—')[0].trim()}`}
        description={
          lang === 'es'
            ? `Estima la probabilidad de adopción de cada alternativa de beneficio según utilidad esperada, fricción de activación y elasticidad al esfuerzo · Muestra N=${records.length}.`
            : `Estimates benefit package choice share via multinomial logit utility, activation friction, and sensitivity parameters · Sample N=${records.length}.`
        }
        actions={
          <>
            <label className="btn-outline" style={{ cursor: 'pointer' }}>
              {lang === 'es' ? 'Cargar CSV / JSON' : 'Load CSV / JSON'}
              <input type="file" accept=".csv,.json" onChange={handleFileUpload} style={{ display: 'none' }} />
            </label>
            <button type="button" className="btn-outline" onClick={handleReset}>
              {lang === 'es' ? 'Restablecer Base' : 'Reset Base'}
            </button>
            <button type="button" className="btn-outline" onClick={handleCopyJson}>
              {lang === 'es' ? 'Copiar Payload CRM' : 'Copy CRM Payload'}
            </button>
            <button type="button" className="btn-primary" onClick={handleSendCrm}>
              {lang === 'es' ? 'Enviar a CRM / Control' : 'Send to CRM / Control'}
            </button>
          </>
        }
      />

      {/* UNIFIED SEGMENT / COHORT FILTER BAR */}
      <ScopeFilterBar
        lang={lang}
        activeClient={activeClient}
        records={records}
        scopeDim={scopeDim}
        scopeGroupId={scopeGroupId}
        onChangeScope={handleScopeChange}
      />

      {/* MAIN ASYMMETRIC GRID */}
      <div className="model-asymmetric-grid">
        {/* LEFT PARAMETER PANEL */}
        <aside className="hud-panel">
          <div className="hud-title">
            <span>
              <strong style={{ color: 'var(--coral)', marginRight: '0.45rem' }}>01</strong>
              {lang === 'es' ? 'UTILIDAD Y ATRIBUTOS' : 'UTILITY & ATTRIBUTES'}
            </span>
            <span>LOGIT / CONJOINT</span>
          </div>

          <div
            style={{
              marginBottom: '1rem',
              padding: '0.65rem 0.8rem',
              borderRadius: '8px',
              background: 'var(--bg-inset)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <div className="font-mono-tech" style={{ fontSize: '0.62rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              {lang === 'es' ? 'Público Objetivo Activo' : 'Active Target Audience'}
            </div>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-white)', marginTop: '0.2rem' }}>
              {segmentKey}
            </div>
            <div className="font-mono-tech" style={{ fontSize: '0.66rem', color: 'var(--text-silver)', marginTop: '0.18rem' }}>
              {selectedScopeGroup
                ? `${lang === 'es' ? 'Sens. Precio' : 'Price Sens.'} ${selectedScopeGroup.priceSensitivity}/100 · Eng ${selectedScopeGroup.engagementScore} · Pert ${selectedScopeGroup.belongingScore}`
                : lang === 'es'
                  ? '100% base · Elasticidad agregada institucional'
                  : '100% base · Institutional aggregate elasticity'}
            </div>
          </div>

          <div style={{ marginBottom: '1.1rem' }}>
            <div
              className="font-mono-tech"
              style={{
                fontSize: '0.68rem',
                letterSpacing: '0.09em',
                textTransform: 'uppercase',
                color: 'var(--text-muted)',
                marginBottom: '0.45rem',
              }}
            >
              {lang === 'es' ? 'ENFOQUE DE DISEÑO DEL CATÁLOGO' : 'CATALOG DESIGN FOCUS'}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
              {presets.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  className={`benefit-card ${activePreset === p.key ? 'selected' : ''}`}
                  style={{ padding: '0.55rem 0.65rem', fontSize: '0.7rem', fontWeight: 700 }}
                  onClick={() => handleSelectPreset(p)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div style={{ height: '1px', background: 'var(--border-hairline)', margin: '1rem 0' }} />

          <div className="slider-block">
            <div className="slider-header">
              <span className="slider-title" style={{ fontSize: '0.8rem' }}>
                {lang === 'es' ? 'Población Objetivo' : 'Target Population'} ({activeClient.monteCarlo.unitLabel})
              </span>
              <span className="slider-badge">{targetPop.toLocaleString()}</span>
            </div>
            <input
              type="range"
              min={1000}
              max={50000}
              step={500}
              value={targetPop}
              onChange={(e) => setTargetPop(Number(e.target.value))}
            />
          </div>

          <div className="slider-block">
            <div className="slider-header">
              <span className="slider-title" style={{ fontSize: '0.8rem' }}>
                {lang === 'es' ? 'Sensibilidad Esfuerzo / Fricción (βc)' : 'Friction Sensitivity (βc)'}
              </span>
              <span className="slider-badge">{betaFriction.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={-2.6}
              max={-0.3}
              step={0.05}
              value={betaFriction}
              onChange={(e) => setBetaFriction(Number(e.target.value))}
            />
          </div>

          <div className="slider-block">
            <div className="slider-header">
              <span className="slider-title" style={{ fontSize: '0.8rem' }}>
                {lang === 'es' ? 'Peso Valor Percibido (βv)' : 'Perceived Value Weight (βv)'}
              </span>
              <span className="slider-badge">{betaValue.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.4}
              max={2.8}
              step={0.05}
              value={betaValue}
              onChange={(e) => setBetaValue(Number(e.target.value))}
            />
          </div>

          <div className="slider-block">
            <div className="slider-header">
              <span className="slider-title" style={{ fontSize: '0.8rem' }}>
                {lang === 'es' ? 'Fricción Trámite / Activación (0–10)' : 'Activation Friction (0–10)'}
              </span>
              <span className="slider-badge">{activationFriction.toFixed(1)}</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={9.5}
              step={0.5}
              value={activationFriction}
              onChange={(e) => setActivationFriction(Number(e.target.value))}
            />
          </div>

          <div className="slider-block">
            <div className="slider-header">
              <span className="slider-title" style={{ fontSize: '0.8rem' }}>
                {lang === 'es' ? 'Escala Logit (μ, Heterogeneidad)' : 'Logit Scale (μ, Precision)'}
              </span>
              <span className="slider-badge">{logitScale.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={2.0}
              step={0.05}
              value={logitScale}
              onChange={(e) => setLogitScale(Number(e.target.value))}
            />
          </div>

          <div className="slider-block" style={{ marginBottom: '0.75rem' }}>
            <div className="slider-header">
              <span className="slider-title" style={{ fontSize: '0.8rem' }}>
                {lang === 'es' ? 'Margen Retenido / Activación ($)' : 'Retained Margin / Activation ($)'}
              </span>
              <span className="slider-badge">{fmtCurrency(retainedValue)}</span>
            </div>
            <input
              type="range"
              min={isClp ? 50000 : 15}
              max={isClp ? 350000 : 500}
              step={isClp ? 5000 : 5}
              value={retainedValue}
              onChange={(e) => setRetainedValue(Number(e.target.value))}
            />
          </div>

          <div
            style={{
              background: 'var(--bg-inset)',
              borderLeft: '3px solid var(--coral)',
              padding: '0.7rem 0.85rem',
              borderRadius: '0 8px 8px 0',
              fontSize: '0.74rem',
              color: 'var(--text-silver)',
              lineHeight: 1.45,
            }}
          >
            <strong style={{ color: 'var(--text-white)' }}>
              {lang === 'es' ? 'Fórmula Logit: ' : 'Logit Formula: '}
            </strong>
            <span className="font-mono-tech">Pj = exp(μ·Vj) / Σ exp(μ·Vk)</span>{' '}
            {lang === 'es'
              ? 'sobre alternativas del catálogo y Status Quo.'
              : 'across benefit options and Status Quo.'}
          </div>
        </aside>

        {/* RIGHT ANALYTICAL WORKSPACE */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* 4 KPI CARDS */}
          <div className="model-kpis-row" style={{ marginBottom: 0 }}>
            <div className="kpi-tile coral-tile">
              <div className="kpi-tile-lbl">
                01 // {lang === 'es' ? 'ADOPCIÓN TOTAL DEL PROGRAMA' : 'TOTAL PROGRAM ADOPTION'}
              </div>
              <div className="kpi-tile-val">{(choiceResults.adoptionShare * 100).toFixed(1)}%</div>
              <div className="kpi-tile-sub">
                {choiceResults.totalAdopted.toLocaleString()} {activeClient.monteCarlo.unitLabel}{' '}
                {lang === 'es' ? 'activan beneficio' : 'activate a benefit'}
              </div>
            </div>

            <div className="kpi-tile coral-tile">
              <div className="kpi-tile-lbl">
                02 // {lang === 'es' ? 'BENEFICIO LÍDER' : 'TOP PREFERRED BENEFIT'}
              </div>
              <div className="kpi-tile-val" style={{ fontSize: '1.1rem', lineHeight: 1.2 }}>
                {choiceResults.topOpt.name.split('+')[0].trim()}
              </div>
              <div className="kpi-tile-sub">
                {lang === 'es' ? 'Cuota:' : 'Share:'}{' '}
                <strong style={{ color: emeraldColor }}>
                  {(choiceResults.topOpt.prob * 100).toFixed(1)}%
                </strong>{' '}
                ({choiceResults.topOpt.users.toLocaleString()})
              </div>
            </div>

            <div className="kpi-tile ice-tile">
              <div className="kpi-tile-lbl">
                03 // {lang === 'es' ? 'EXCEDENTE CONSUMIDOR (EWTP)' : 'CONSUMER SURPLUS (LOG-SUM)'}
              </div>
              <div className="kpi-tile-val">{choiceResults.logSum.toFixed(2)} u.</div>
              <div className="kpi-tile-sub">
                {lang === 'es' ? 'Log-sum utilidad en' : 'Expected utility in'} {segmentKey}
              </div>
            </div>

            <div className="kpi-tile">
              <div className="kpi-tile-lbl">
                04 // {lang === 'es' ? 'RETORNO NETO ESPERADO' : 'EXPECTED NET RETURN'}
              </div>
              <div className="kpi-tile-val" style={{ fontSize: '1.28rem' }}>
                {fmtCurrency(choiceResults.netReturn)}
              </div>
              <div className="kpi-tile-sub">
                {lang === 'es' ? 'Costo:' : 'Cost:'} {fmtCurrency(choiceResults.totalCost)} ·{' '}
                <strong style={{ color: choiceResults.netReturn >= 0 ? emeraldColor : 'var(--coral)' }}>
                  {choiceResults.netReturn >= 0
                    ? lang === 'es'
                      ? 'Positivo'
                      : 'Positive'
                    : lang === 'es'
                    ? 'Déficit'
                    : 'Deficit'}
                </strong>
              </div>
            </div>
          </div>

          {/* CHARTS ROW: CHOICE SHARE + UTILITY VS FRICTION */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
              gap: '1.25rem',
            }}
          >
            {/* 02 HORIZONTAL BAR CHART: CHOICE SHARE */}
            <ExpandableCard
              lang={lang}
              className="col-span-12 lg:col-span-7"
              modalTitle={lang === 'es' ? 'Cuota de Elección por Alternativa (%)' : 'Choice Share by Alternative (%)'}
              title={
                <>
                  <strong style={{ color: 'var(--coral)', marginRight: '0.4rem' }}>02</strong>
                  {lang === 'es' ? 'CUOTA DE ELECCIÓN POR ALTERNATIVA (%)' : 'CHOICE SHARE BY ALTERNATIVE (%)'}
                </>
              }
              badge="MULTINOMIAL LOGIT"
            >
              <svg viewBox="0 0 560 250" style={{ width: '100%', height: '255px', display: 'block' }}>
                {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                  const tickVal = Math.round(frac * maxProbPct);
                  const x = 132 + frac * 380;
                  return (
                    <g key={frac}>
                      <line x1={x} y1="18" x2={x} y2="215" stroke={svgGrid} strokeWidth="1" />
                      <text x={x} y="232" textAnchor="middle" fill={svgMuted} fontFamily="JetBrains Mono" fontSize="9.5">
                        {tickVal}%
                      </text>
                    </g>
                  );
                })}

                {choiceResults.withProbs.map((item, idx) => {
                  const rowH = 38;
                  const y = 24 + idx * rowH;
                  const pct = item.prob * 100;
                  const barW = Math.min(380, (pct / maxProbPct) * 380);
                  const fill = barColors[idx % barColors.length];
                  return (
                    <g
                      key={item.id}
                      style={{ cursor: 'pointer', opacity: hoverAltIdx !== null && hoverAltIdx !== idx ? 0.55 : 1 }}
                      onMouseEnter={() => setHoverAltIdx(idx)}
                      onMouseLeave={() => setHoverAltIdx(null)}
                    >
                      <text
                        x="124"
                        y={y + 16}
                        textAnchor="end"
                        fill={svgText}
                        fontFamily="Plus Jakarta Sans"
                        fontSize="10.5"
                        fontWeight="600"
                      >
                        {item.shortLabel}
                      </text>
                      <rect x="132" y={y + 3} width="380" height="20" rx="4" fill={isLight ? '#EDF3F6' : 'rgba(255,255,255,0.04)'} />
                      <rect x="132" y={y + 3} width={barW} height="20" rx="4" fill={fill} />
                      <text
                        x={132 + barW + 7}
                        y={y + 17}
                        fill={svgText}
                        fontFamily="JetBrains Mono"
                        fontSize="10"
                        fontWeight="700"
                      >
                        {pct.toFixed(1)}%
                      </text>
                    </g>
                  );
                })}
              </svg>
            </ExpandableCard>

            {/* 03 UTILITY VS FRICTION PENALTY */}
            <ExpandableCard
              lang={lang}
              className="col-span-12 lg:col-span-5"
              modalTitle={lang === 'es' ? 'Utilidad vs. Fricción' : 'Utility vs. Friction'}
              title={
                <>
                  <strong style={{ color: 'var(--coral)', marginRight: '0.4rem' }}>03</strong>
                  {lang === 'es' ? 'UTILIDAD VS. FRICCIÓN' : 'UTILITY VS. FRICTION'}
                </>
              }
              badge={lang === 'es' ? 'POR ALTERNATIVA' : 'BY OPTION'}
            >
              <svg viewBox="0 0 380 250" style={{ width: '100%', height: '235px', display: 'block' }}>
                {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                  const tickVal = (frac * maxUtilAxis).toFixed(1);
                  const y = 20 + 185 - frac * 185;
                  return (
                    <g key={frac}>
                      <line x1="36" y1={y} x2="366" y2={y} stroke={svgGrid} strokeWidth="1" />
                      <text x="30" y={y + 3} textAnchor="end" fill={svgMuted} fontFamily="JetBrains Mono" fontSize="8.8">
                        {tickVal}
                      </text>
                    </g>
                  );
                })}

                {choiceResults.withProbs.map((item, idx) => {
                  const groupW = 330 / choiceResults.withProbs.length;
                  const center = 36 + idx * groupW + groupW / 2;
                  const barW = 16;
                  const valH = (Math.max(0, item.perceivedValue) / maxUtilAxis) * 185;
                  const fricH = (Math.abs(item.frictionPenalty) / maxUtilAxis) * 185;
                  return (
                    <g key={item.id}>
                      <rect
                        x={center - barW - 2}
                        y={205 - valH}
                        width={barW}
                        height={valH}
                        rx="3"
                        fill={valBarColor}
                      />
                      <rect
                        x={center + 2}
                        y={205 - fricH}
                        width={barW}
                        height={fricH}
                        rx="3"
                        fill="#FF4B3E"
                      />
                      <text
                        x={center}
                        y={224}
                        textAnchor="middle"
                        fill={svgMuted}
                        fontFamily="JetBrains Mono"
                        fontSize="8.2"
                      >
                        {item.shortLabel.split(' ')[0].slice(0, 7)}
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
                  gap: '1.1rem',
                  fontSize: '0.64rem',
                  color: 'var(--text-silver)',
                }}
              >
                <span style={{ color: svgText }}>
                  ■ {lang === 'es' ? 'Valor Percibido (βv·val)' : 'Perceived Value'}
                </span>
                <span style={{ color: '#FF4B3E' }}>
                  ■ {lang === 'es' ? 'Penalización Fricción' : 'Friction Penalty'}
                </span>
              </div>
            </ExpandableCard>
          </div>

          {/* 04 ALTERNATIVES TABLE */}
          <ExpandableCard
            lang={lang}
            modalTitle={
              lang === 'es'
                ? `Matriz de Alternativas de Beneficios (${activeClient.clientName.split('·')[0].split('—')[0].trim()})`
                : `Benefit Alternatives Matrix (${activeClient.clientName.split('·')[0].split('—')[0].trim()})`
            }
            title={
              <>
                <strong style={{ color: 'var(--coral)', marginRight: '0.4rem' }}>04</strong>
                {lang === 'es'
                  ? `MATRIZ DE ALTERNATIVAS DE BENEFICIOS (${activeClient.clientName.split('·')[0].split('—')[0].trim()})`
                  : `BENEFIT ALTERNATIVES MATRIX (${activeClient.clientName.split('·')[0].split('—')[0].trim()})`}
              </>
            }
            badge="Vj · Pj · DEMANDA · COSTO"
          >
            <div className="tech-table-wrap">
              <table className="tech-table">
                <thead>
                  <tr>
                    <SortableTh sortKey="name" sort={altSort}>
                      {lang === 'es' ? 'Alternativa' : 'Alternative'}
                    </SortableTh>
                    <SortableTh sortKey="V" sort={altSort} align="right">
                      {lang === 'es' ? 'Utilidad Vj' : 'Utility Vj'}
                    </SortableTh>
                    <SortableTh sortKey="frictionPenalty" sort={altSort} align="right">
                      {lang === 'es' ? 'Fricción' : 'Friction'}
                    </SortableTh>
                    <SortableTh sortKey="prob" sort={altSort} align="right">
                      {lang === 'es' ? 'Prob. Pj' : 'Share Pj'}
                    </SortableTh>
                    <SortableTh sortKey="users" sort={altSort} align="right">
                      {activeClient.monteCarlo.unitLabel}
                    </SortableTh>
                    <SortableTh sortKey="cost" sort={altSort} align="right">
                      {lang === 'es' ? 'Costo Est.' : 'Est. Cost'}
                    </SortableTh>
                  </tr>
                </thead>
                <tbody>
                  {altPag.pageItems.map((item) => {
                    const isTop = item.id === choiceResults.topOpt.id;
                    const isNoAct = item.id === 'no_activar';
                    return (
                      <tr key={item.id}>
                        <td style={{ fontWeight: 700 }}>{item.name}</td>
                        <td className="num-cell">{item.V.toFixed(2)}</td>
                        <td
                          className="num-cell"
                          style={{ color: isNoAct ? 'var(--text-silver)' : 'var(--coral)', fontWeight: 700 }}
                        >
                          {item.frictionPenalty.toFixed(2)}
                        </td>
                        <td
                          className="num-cell"
                          style={{ color: isTop ? emeraldColor : 'var(--text-white)', fontWeight: isTop ? 700 : 500 }}
                        >
                          {(item.prob * 100).toFixed(1)}%
                        </td>
                        <td className="num-cell">{item.users.toLocaleString()}</td>
                        <td className="num-cell">{fmtCurrency(item.cost)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <TablePagination
              lang={lang}
              page={altPag.page}
              pageSize={altPag.pageSize}
              totalItems={altPag.totalItems}
              totalPages={altPag.totalPages}
              startIndex={altPag.startIndex}
              endIndex={altPag.endIndex}
              onPageChange={altPag.setPage}
              onPageSizeChange={altPag.setPageSize}
              pageSizeOptions={[5, 10]}
              itemLabel={{ es: 'alternativas', en: 'alternatives' }}
            />

            <p style={{ fontSize: '0.74rem', color: 'var(--text-silver)', marginTop: '0.65rem', lineHeight: 1.45 }}>
              {lang === 'es'
                ? 'Aplicación en encuestas y focus groups: Estos parámetros iniciales sirven para diseñar las tarjetas de elección discreta (choice cards) en campo y calibrar βv, βc y la penalización por fricción.'
                : 'Survey & focus group application: Use these priors to construct field choice cards and calibrate βv, βc, and activation friction penalties.'}
            </p>
          </ExpandableCard>

          {/* 05 CRM INTEGRATION PAYLOAD */}
          <ExpandableCard
            lang={lang}
            modalTitle={lang === 'es' ? 'Integración CRM / Control de Gestión' : 'CRM / Control Module Integration Payload'}
            title={
              <>
                <strong style={{ color: 'var(--coral)', marginRight: '0.4rem' }}>05</strong>
                {lang === 'es'
                  ? 'INTEGRACIÓN CRM / CONTROL DE GESTIÓN (MÓDULO PREDICTIVO)'
                  : 'CRM / CONTROL MODULE INTEGRATION PAYLOAD'}
              </>
            }
            badge="JSON · 46y2/control_de_proyectos"
          >
            <div
              className="font-mono-tech"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.75rem',
                padding: '0.65rem 0.9rem',
                background: 'var(--bg-inset)',
                border: '1px solid rgba(255,75,62,0.4)',
                borderRadius: '8px',
                fontSize: '0.72rem',
                marginBottom: '0.75rem',
              }}
            >
              <span>
                {lang === 'es' ? 'Contrato:' : 'Contract:'}{' '}
                <strong style={{ color: crmStatusMsg ? '#10B981' : 'var(--coral)' }}>
                  {crmStatusMsg ||
                    (lang === 'es'
                      ? 'Listo para exportar / postMessage'
                      : 'Ready for JSON export / postMessage')}
                </strong>
              </span>
              <span style={{ color: 'var(--text-muted)' }}>
                {crmTimestamp || (lang === 'es' ? 'Sin emisión aún' : 'Not emitted yet')}
              </span>
            </div>

            <pre
              className="font-mono-tech"
              style={{
                background: 'var(--bg-inset)',
                border: '1px solid var(--border-hairline)',
                borderRadius: '8px',
                padding: '0.85rem 1rem',
                fontSize: '0.7rem',
                color: 'var(--text-silver)',
                maxHeight: '190px',
                overflow: 'auto',
                margin: 0,
              }}
            >
              {JSON.stringify(latestCrmPayload, null, 2)}
            </pre>
          </ExpandableCard>
        </div>
      </div>

      <SimulationDiagnosis
            lang={lang}
            modelName={lang === 'es' ? 'Elección Discreta (Logit Multinomial)' : 'Discrete Choice (Multinomial Logit)'}
            verdictLabel={
              choiceResults.adoptionShare >= 0.72 && choiceResults.netReturn > 0
                ? lang === 'es'
                  ? 'ADOPCIÓN ALTA & RETORNO NETO POSITIVO'
                  : 'HIGH ADOPTION & POSITIVE NET RETURN'
                : lang === 'es'
                ? 'REDUCIR FRICCIÓN DE ACTIVACIÓN'
                : 'REDUCE ACTIVATION FRICTION'
            }
            verdictTone={choiceResults.adoptionShare >= 0.72 && choiceResults.netReturn > 0 ? 'emerald' : 'coral'}
            executiveSummary={
              lang === 'es'
                ? `Para una población objetivo de ${targetPop.toLocaleString()} usuarios con fricción de ${activationFriction.toFixed(1)}/10, el modelo Logit estima ${(choiceResults.adoptionShare * 100).toFixed(1)}% de adopción total (${choiceResults.totalAdopted.toLocaleString()} activaciones), liderado por "${choiceResults.topOpt.name}" (${(choiceResults.topOpt.prob * 100).toFixed(1)}%).`
                : `For ${targetPop.toLocaleString()} target users at ${activationFriction.toFixed(1)}/10 friction, the Logit engine estimates ${(choiceResults.adoptionShare * 100).toFixed(1)}% total adoption (${choiceResults.totalAdopted.toLocaleString()} activations), led by "${choiceResults.topOpt.name}" (${(choiceResults.topOpt.prob * 100).toFixed(1)}%).`
            }
            assumptions={[
              {
                label: lang === 'es' ? 'Población Objetivo / Segmento' : 'Target Pop / Segment',
                value: `${targetPop.toLocaleString()} · ${segmentKey}`,
              },
              {
                label: lang === 'es' ? 'Sensibilidad Valor (βv) vs Fricción (βf)' : 'Value (βv) vs Friction (βf)',
                value: `+${betaValue.toFixed(2)} / ${betaFriction.toFixed(2)}`,
              },
              {
                label: lang === 'es' ? 'Fricción Activación / Escala Logit' : 'Activation Friction / Scale',
                value: `${activationFriction.toFixed(1)}/10 · ${logitScale.toFixed(2)}`,
              },
              {
                label: lang === 'es' ? 'Valor Unitario Retenido' : 'Unit Retained Value',
                value: fmtCurrency(retainedValue),
              },
            ]}
            resultsSummary={[
              {
                label: lang === 'es' ? 'Adopción Neta Programa' : 'Net Program Adoption',
                value: `${(choiceResults.adoptionShare * 100).toFixed(1)}% (${choiceResults.totalAdopted.toLocaleString()})`,
                tone: choiceResults.adoptionShare >= 0.7 ? 'emerald' : 'coral',
              },
              {
                label: lang === 'es' ? 'Alternativa Líder (Pj)' : 'Leading Alternative (Pj)',
                value: `${choiceResults.topOpt.shortLabel} · ${(choiceResults.topOpt.prob * 100).toFixed(1)}%`,
              },
              {
                label: lang === 'es' ? 'Excedente Consumidor (LogSum)' : 'Consumer Surplus (LogSum)',
                value: choiceResults.logSum.toFixed(2),
              },
              {
                label: lang === 'es' ? 'Retorno Neto vs Costo Total' : 'Net Return vs Total Cost',
                value: `${fmtCurrency(choiceResults.netReturn)} / ${fmtCurrency(choiceResults.totalCost)}`,
                tone: choiceResults.netReturn > 0 ? 'emerald' : 'coral',
              },
            ]}
            risks={[
              {
                title: lang === 'es' ? 'Fuga hacia "No Activar / Status Quo"' : 'Leakage to Status Quo',
                severity: 1 - choiceResults.adoptionShare >= 0.25 ? 'ALTO' : 'MEDIO',
                detail:
                  lang === 'es'
                    ? `Un ${((1 - choiceResults.adoptionShare) * 100).toFixed(1)}% rechaza activar por esfuerzo percibido (${activationFriction.toFixed(1)}/10), restando masa crítica al programa.`
                    : `${((1 - choiceResults.adoptionShare) * 100).toFixed(1)}% opt out due to activation effort (${activationFriction.toFixed(1)}/10), reducing critical mass.`,
              },
              {
                title: lang === 'es' ? 'Canibalización en Alternativa de Mayor Costo' : 'High-Cost Option Concentration',
                severity: choiceResults.topOpt.unitCost >= 18000 ? 'ALTO' : 'MEDIO',
                detail:
                  lang === 'es'
                    ? `Si "${choiceResults.topOpt.name}" capta >35% de la demanda sin requisitos mínimos, presiona el presupuesto de ${fmtCurrency(choiceResults.totalCost)}.`
                    : `If "${choiceResults.topOpt.name}" captures >35% share without gating rules, budget demand climbs toward ${fmtCurrency(choiceResults.totalCost)}.`,
              },
            ]}
            proposals={[
              {
                action: lang === 'es' ? 'Reducir fricción de onboarding debajo de 2,5/10' : 'Lower Onboarding Friction Below 2.5/10',
                tag: 'CONJOINT DESIGN',
                impact:
                  lang === 'es'
                    ? 'Simplificar validación en 1-clic reduce el abandono hacia Status Quo y eleva el excedente LogSum sin aumentar costo unitario.'
                    : '1-click validation cuts Status Quo opt-out and raises LogSum consumer surplus without higher unit cost.',
              },
              {
                action: lang === 'es' ? 'Validar pesos βv y βf en tarjetas de campo' : 'Calibrate βv and βf via Choice Cards',
                tag: 'CAMPO',
                impact:
                  lang === 'es'
                    ? 'Correr test A/B de 5 paquetes en focus groups y encuestas para confirmar elasticidades por segmento antes del despliegue.'
                    : 'Run 5-card choice experiment in focus groups/surveys to confirm segment elasticities before launch.',
              },
            ]}
            onOpenGeneralReport={onOpenGeneralReport}
          />
    </div>
  );
}
