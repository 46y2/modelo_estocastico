import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import {
  type ClientDatasetProfile,
  type Language,
  parseCsvToRecords,
  type SyntheticRecord,
  type ThemeMode,
} from '../data/advisoryData';

interface DiscreteChoicePageProps {
  lang: Language;
  theme: ThemeMode;
  activeClient: ClientDatasetProfile;
  records: SyntheticRecord[];
  onCalibrateFromRecords: (rows: SyntheticRecord[]) => void;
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
    frictionFactor: 0.2,
    unitCost: 0,
  },
];

const SEGMENT_MODIFIERS: Record<string, Record<string, number>> = {
  general: {
    alivio_cuota: 0.0,
    tutorias_lms: 0.0,
    pertenencia_red: 0.0,
    empleabilidad: 0.0,
    no_activar: 0.0,
  },
  trabajador: {
    alivio_cuota: 0.15,
    tutorias_lms: 0.25,
    pertenencia_red: 0.1,
    empleabilidad: 0.2,
    no_activar: -0.1,
  },
  financiero: {
    alivio_cuota: 0.65,
    tutorias_lms: -0.05,
    pertenencia_red: -0.1,
    empleabilidad: 0.05,
    no_activar: -0.25,
  },
  temprano: {
    alivio_cuota: 0.1,
    tutorias_lms: 0.5,
    pertenencia_red: 0.25,
    empleabilidad: -0.15,
    no_activar: -0.15,
  },
  continuidad: {
    alivio_cuota: -0.15,
    tutorias_lms: -0.1,
    pertenencia_red: 0.2,
    empleabilidad: 0.6,
    no_activar: -0.1,
  },
};

export function DiscreteChoicePage({
  lang,
  theme,
  activeClient,
  records,
  onCalibrateFromRecords,
}: DiscreteChoicePageProps) {
  const isIplacex = activeClient.id === 'iplacex-edu';
  const isClp = activeClient.currency === 'CLP';

  const segmentOptions = useMemo(() => {
    if (isIplacex) {
      return [
        { key: 'general', label: lang === 'es' ? 'Cohorte General IPLACEX' : 'General IPLACEX Cohort' },
        { key: 'trabajador', label: lang === 'es' ? 'Trabajador Jornada Variable' : 'Variable-Shift Worker' },
        { key: 'financiero', label: lang === 'es' ? 'Alta Presión Financiera' : 'High Financial Pressure' },
        { key: 'temprano', label: lang === 'es' ? 'Ingreso Temprano (1.er Año)' : 'Early Entry (Year 1)' },
        { key: 'continuidad', label: lang === 'es' ? 'Avance Intermedio / Empleabilidad' : 'Mid-Track / Employability' },
      ];
    }
    return [
      {
        key: 'general',
        label:
          lang === 'es'
            ? `Base Total (${activeClient.clientName.split('·')[0].split('—')[0].trim()})`
            : `Full Base (${activeClient.clientName.split('·')[0].split('—')[0].trim()})`,
      },
      ...activeClient.segments.map((s) => ({
        key: s.id,
        label: s.name[lang],
      })),
    ];
  }, [isIplacex, activeClient, lang]);

  const alternativesCatalog = useMemo<AlternativeItem[]>(() => {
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
      frictionFactor: 0.2,
      unitCost: 0,
    });
    return mapped;
  }, [isIplacex, activeClient.benefits, isClp, lang]);

  const [segmentKey, setSegmentKey] = useState<string>('general');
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

  useEffect(() => {
    setSegmentKey('general');
    setActivePreset('equilibrado');
    setActiveShift({});
    setBetaFriction(-1.2);
    setBetaValue(1.45);
    setActivationFriction(4.0);
    setLogitScale(1.0);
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
    setCrmStatusMsg('');
    setCrmTimestamp('');
  }, [activeClient.id, isIplacex, isClp, activeClient.activeUsers, activeClient.annualArpuUsd, activeClient.baseMarginPct]);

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
    setSegmentKey('general');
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
    const segMod: Record<string, number> = isIplacex
      ? SEGMENT_MODIFIERS[segmentKey] || {}
      : (() => {
          const found = activeClient.segments.find((s) => s.id === segmentKey);
          if (!found) return {};
          const priceBias = (found.priceSensitivity - 50) / 100;
          const engBias = (found.engagementScore - 65) / 100;
          const out: Record<string, number> = { no_activar: -0.15 };
          alternativesCatalog.forEach((alt, idx) => {
            if (alt.id !== 'no_activar') {
              out[alt.id] = idx === 0 ? priceBias * 0.6 : engBias * 0.45;
            }
          });
          return out;
        })();

    const evaluated = alternativesCatalog.map((alt) => {
      const mod = (segMod[alt.id] || 0) + (activeShift[alt.id] || 0);
      const perceivedValue = betaValue * (alt.baseValue + mod);
      const frictionPenalty = betaFriction * (activationFriction / 10) * alt.frictionFactor;
      const V = perceivedValue + frictionPenalty;
      const expUtil = Math.exp(logitScale * V);
      return {
        ...alt,
        V,
        perceivedValue,
        frictionPenalty,
        expUtil,
      };
    });

    const sumExp = evaluated.reduce((acc, item) => acc + item.expUtil, 0);
    const logSum = Math.log(sumExp) / logitScale;

    let totalCost = 0;
    let totalAdopted = 0;
    let noAdoptShare = 0;

    const withProbs = evaluated.map((item) => {
      const prob = item.expUtil / sumExp;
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
    isIplacex,
    segmentKey,
    activeClient.segments,
    alternativesCatalog,
    activeShift,
    betaValue,
    betaFriction,
    activationFriction,
    logitScale,
    targetPop,
    retainedValue,
  ]);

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
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: '46Y2_PREDICTIVE_MODEL_RESULT', payload: latestCrmPayload }, '*');
    }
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
            onCalibrateFromRecords(parsed);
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
          onCalibrateFromRecords(rows);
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
      <div
        className="hud-panel"
        style={{
          marginBottom: '1.25rem',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
        }}
      >
        <div>
          <div className="font-mono-tech" style={{ fontSize: '0.68rem', color: 'var(--coral)' }}>
            MODELO 07 // DISCRETE CHOICE · MULTINOMIAL LOGIT (CONJOINT)
          </div>
          <h1
            className="font-display"
            style={{
              fontSize: 'clamp(1.65rem, 2.7vw, 2.25rem)',
              lineHeight: 1.02,
              color: 'var(--text-white)',
              marginTop: '0.2rem',
            }}
          >
            {lang === 'es' ? 'ELECCIÓN DISCRETA (LOGIT) · ' : 'DISCRETE CHOICE (LOGIT) · '}
            {activeClient.clientName.split('·')[0].split('—')[0].trim()}
          </h1>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-silver)', marginTop: '0.3rem', maxWidth: '800px' }}>
            {lang === 'es'
              ? `Estima la probabilidad de adopción de cada alternativa de beneficio según utilidad esperada, fricción de activación y elasticidad al esfuerzo · Muestra N=${records.length}.`
              : `Estimates benefit package choice share via multinomial logit utility, activation friction, and sensitivity parameters · Sample N=${records.length}.`}
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.55rem' }}>
          <label
            className="btn-outline"
            style={{ cursor: 'pointer', padding: '0.48rem 0.85rem', fontSize: '0.68rem' }}
          >
            {lang === 'es' ? 'Cargar CSV / JSON' : 'Load CSV / JSON'}
            <input type="file" accept=".csv,.json" onChange={handleFileUpload} style={{ display: 'none' }} />
          </label>
          <button
            type="button"
            className="btn-outline"
            style={{ padding: '0.48rem 0.85rem', fontSize: '0.68rem' }}
            onClick={handleReset}
          >
            {lang === 'es' ? 'Restablecer Base' : 'Reset Base'}
          </button>
          <button
            type="button"
            className="btn-outline"
            style={{ padding: '0.48rem 0.85rem', fontSize: '0.68rem' }}
            onClick={handleCopyJson}
          >
            {lang === 'es' ? 'Copiar Payload CRM' : 'Copy CRM Payload'}
          </button>
          <button
            type="button"
            className="btn-primary"
            style={{ padding: '0.48rem 0.9rem', fontSize: '0.68rem' }}
            onClick={handleSendCrm}
          >
            {lang === 'es' ? 'Enviar a CRM / Control' : 'Send to CRM / Control'}
          </button>
        </div>
      </div>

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

          <div className="form-field">
            <label htmlFor="dc-segment-select">
              {lang === 'es' ? 'Segmento Objetivo' : 'Target Segment'}
            </label>
            <select
              id="dc-segment-select"
              value={segmentKey}
              onChange={(e) => setSegmentKey(e.target.value)}
            >
              {segmentOptions.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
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
            <div className="hud-panel col-span-12 lg:col-span-7">
              <div className="hud-title">
                <span>
                  <strong style={{ color: 'var(--coral)', marginRight: '0.4rem' }}>02</strong>
                  {lang === 'es' ? 'CUOTA DE ELECCIÓN POR ALTERNATIVA (%)' : 'CHOICE SHARE BY ALTERNATIVE (%)'}
                </span>
                <span>MULTINOMIAL LOGIT</span>
              </div>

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
            </div>

            {/* 03 UTILITY VS FRICTION PENALTY */}
            <div className="hud-panel col-span-12 lg:col-span-5">
              <div className="hud-title">
                <span>
                  <strong style={{ color: 'var(--coral)', marginRight: '0.4rem' }}>03</strong>
                  {lang === 'es' ? 'UTILIDAD VS. FRICCIÓN' : 'UTILITY VS. FRICTION'}
                </span>
                <span>{lang === 'es' ? 'POR ALTERNATIVA' : 'BY OPTION'}</span>
              </div>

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
            </div>
          </div>

          {/* 04 ALTERNATIVES TABLE */}
          <div className="hud-panel">
            <div className="hud-title">
              <span>
                <strong style={{ color: 'var(--coral)', marginRight: '0.4rem' }}>04</strong>
                {lang === 'es'
                  ? `MATRIZ DE ALTERNATIVAS DE BENEFICIOS (${activeClient.clientName.split('·')[0].split('—')[0].trim()})`
                  : `BENEFIT ALTERNATIVES MATRIX (${activeClient.clientName.split('·')[0].split('—')[0].trim()})`}
              </span>
              <span>Vj · Pj · DEMANDA · COSTO</span>
            </div>

            <div className="tech-table-wrap">
              <table className="tech-table">
                <thead>
                  <tr>
                    <th>{lang === 'es' ? 'Alternativa' : 'Alternative'}</th>
                    <th style={{ textAlign: 'right' }}>{lang === 'es' ? 'Utilidad Vj' : 'Utility Vj'}</th>
                    <th style={{ textAlign: 'right' }}>{lang === 'es' ? 'Fricción' : 'Friction'}</th>
                    <th style={{ textAlign: 'right' }}>{lang === 'es' ? 'Prob. Pj' : 'Share Pj'}</th>
                    <th style={{ textAlign: 'right' }}>{activeClient.monteCarlo.unitLabel}</th>
                    <th style={{ textAlign: 'right' }}>{lang === 'es' ? 'Costo Est.' : 'Est. Cost'}</th>
                  </tr>
                </thead>
                <tbody>
                  {choiceResults.withProbs.map((item) => {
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

            <p style={{ fontSize: '0.74rem', color: 'var(--text-silver)', marginTop: '0.65rem', lineHeight: 1.45 }}>
              {lang === 'es'
                ? 'Aplicación en encuestas y focus groups: Estos parámetros iniciales sirven para diseñar las tarjetas de elección discreta (choice cards) en campo y calibrar βv, βc y la penalización por fricción.'
                : 'Survey & focus group application: Use these priors to construct field choice cards and calibrate βv, βc, and activation friction penalties.'}
            </p>
          </div>

          {/* 05 CRM INTEGRATION PAYLOAD */}
          <div className="hud-panel">
            <div className="hud-title">
              <span>
                <strong style={{ color: 'var(--coral)', marginRight: '0.4rem' }}>05</strong>
                {lang === 'es'
                  ? 'INTEGRACIÓN CRM / CONTROL DE GESTIÓN (MÓDULO PREDICTIVO)'
                  : 'CRM / CONTROL MODULE INTEGRATION PAYLOAD'}
              </span>
              <span>JSON · 46y2/control_de_proyectos</span>
            </div>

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
          </div>
        </div>
      </div>
    </div>
  );
}
