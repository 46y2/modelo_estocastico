import { useState, type ChangeEvent } from 'react';
import {
  type ClientDatasetProfile,
  clientPresets,
  generateSyntheticDataset,
  type IndustryKey,
  type Language,
  parseCsvToRecords,
  recordsToCsv,
  type SyntheticRecord,
} from '../data/advisoryData';
import { industryIntakeSpecs } from '../data/processArchitectureData';

interface DataStudioPageProps {
  lang: Language;
  clients: ClientDatasetProfile[];
  activeClient: ClientDatasetProfile;
  records: SyntheticRecord[];
  checkedIntakeByClient: Record<string, string[]>;
  onToggleIntakeItem: (clientId: string, itemId: string) => void;
  onOpenProcessBlueprint: () => void;
  onSelectClient: (clientId: string) => void;
  onUpdateClient: (updated: ClientDatasetProfile) => void;
  onAddClient: (newClient: ClientDatasetProfile) => void;
  onSetRecords: (rows: SyntheticRecord[], calibrateClient?: boolean) => void;
}

export function DataStudioPage({
  lang,
  clients,
  activeClient,
  records,
  checkedIntakeByClient,
  onToggleIntakeItem,
  onOpenProcessBlueprint,
  onSelectClient,
  onUpdateClient,
  onAddClient,
  onSetRecords,
}: DataStudioPageProps) {
  const [sampleSize, setSampleSize] = useState<number>(40);
  const [pasteMode, setPasteMode] = useState<boolean>(false);
  const [csvInput, setCsvInput] = useState<string>('');
  const [importFeedback, setImportFeedback] = useState<string>('');
  const [newClientName, setNewClientName] = useState<string>('');
  const [newIndustry, setNewIndustry] = useState<IndustryKey>('education');
  const [showNewClientForm, setShowNewClientForm] = useState<boolean>(false);

  const handleGenerate = () => {
    const generated = generateSyntheticDataset(activeClient, sampleSize);
    onSetRecords(generated, false);
    setImportFeedback(
      lang === 'es'
        ? `✓ ${generated.length} registros sintéticos generados para ${activeClient.clientName}`
        : `✓ ${generated.length} synthetic records generated for ${activeClient.clientName}`
    );
  };

  const handleDownloadCsv = () => {
    const csv = recordsToCsv(records);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeClient.id}_dataset.csv`;
    a.click();
    URL.revokeObjectURL(url);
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
            onSetRecords(parsed, true);
            setImportFeedback(
              lang === 'es'
                ? `✓ ${parsed.length} registros JSON cargados y modelos calibrados`
                : `✓ ${parsed.length} JSON records loaded and models calibrated`
            );
          }
        } catch {
          setImportFeedback(
            lang === 'es' ? 'Error al leer archivo JSON' : 'Failed to parse JSON file'
          );
        }
      } else {
        const parsed = parseCsvToRecords(text);
        if (parsed.length > 0) {
          onSetRecords(parsed, true);
          setImportFeedback(
            lang === 'es'
              ? `✓ ${parsed.length} filas CSV cargadas y todos los modelos calibrados`
              : `✓ ${parsed.length} CSV rows loaded and all models calibrated`
          );
        } else {
          setImportFeedback(
            lang === 'es'
              ? 'Formato CSV no reconocido. Usa la plantilla exportable.'
              : 'Unrecognized CSV format. Use the exportable template.'
          );
        }
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleApplyPastedCsv = () => {
    const parsed = parseCsvToRecords(csvInput);
    if (parsed.length > 0) {
      onSetRecords(parsed, true);
      setPasteMode(false);
      setCsvInput('');
      setImportFeedback(
        lang === 'es'
          ? `✓ ${parsed.length} registros importados y calibrados en todos los modelos`
          : `✓ ${parsed.length} records imported and calibrated across all models`
      );
    } else {
      setImportFeedback(
        lang === 'es'
          ? 'No se detectaron filas válidas. Incluye encabezado + al menos 1 fila.'
          : 'No valid rows detected. Include header + at least 1 row.'
      );
    }
  };

  const handleCreateClient = () => {
    if (!newClientName.trim()) return;
    const template =
      clientPresets.find((c) => c.industry === newIndustry) || clientPresets[0];
    const id = `custom-${Date.now()}`;
    const created: ClientDatasetProfile = {
      ...template,
      id,
      clientName: newClientName.trim(),
      dataSourceTag: {
        es: 'CLIENTE PERSONALIZADO // SUPUESTOS EDITABLES',
        en: 'CUSTOM CLIENT // EDITABLE ASSUMPTIONS',
      },
    };
    onAddClient(created);
    setNewClientName('');
    setShowNewClientForm(false);
  };

  const avgEngagement = records.length
    ? Math.round(records.reduce((s, r) => s + r.engagementIdx, 0) / records.length)
    : 0;
  const avgBelonging = records.length
    ? Math.round(records.reduce((s, r) => s + r.belongingIdx, 0) / records.length)
    : 0;
  const atRiskShare = records.length
    ? Math.round(
        (records.filter((r) => r.status === 'At Risk' || r.churnRiskPct >= 45).length /
          records.length) *
          100
      )
    : 0;

  return (
    <div className="site-container">
      {/* Institutional Context Header Bar */}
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
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <span
            style={{
              width: '10px',
              height: '10px',
              borderRadius: '50%',
              background: 'var(--coral)',
              flexShrink: 0,
            }}
          />
          <div>
            <div
              className="font-mono-tech"
              style={{
                fontSize: '0.78rem',
                fontWeight: 700,
                letterSpacing: '0.1em',
                color: 'var(--text-white)',
                textTransform: 'uppercase',
              }}
            >
              {activeClient.clientName}
            </div>
            <div className="font-mono-tech" style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
              {activeClient.industryLabel[lang].toUpperCase()} · {activeClient.dataSourceTag[lang]}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', alignItems: 'center' }}>
          <button
            type="button"
            className="btn-outline"
            style={{ padding: '0.45rem 0.85rem', fontSize: '0.68rem' }}
            onClick={() => setShowNewClientForm((v) => !v)}
          >
            {lang === 'es' ? '+ Nuevo Cliente' : '+ New Client'}
          </button>
          <label
            className="btn-outline"
            style={{ cursor: 'pointer', padding: '0.45rem 0.85rem', fontSize: '0.68rem' }}
          >
            {lang === 'es' ? 'Subir CSV / JSON' : 'Upload CSV / JSON'}
            <input type="file" accept=".csv,.json" onChange={handleFileUpload} style={{ display: 'none' }} />
          </label>
          <button
            type="button"
            className="btn-outline"
            style={{ padding: '0.45rem 0.85rem', fontSize: '0.68rem' }}
            onClick={() => {
              setCsvInput(recordsToCsv(records.slice(0, 8)));
              setPasteMode((v) => !v);
            }}
          >
            {lang === 'es' ? 'Pegar Tabla CSV' : 'Paste CSV'}
          </button>
          <button
            type="button"
            className="btn-outline"
            style={{ padding: '0.45rem 0.85rem', fontSize: '0.68rem' }}
            onClick={handleDownloadCsv}
          >
            {lang === 'es' ? 'Exportar CSV' : 'Export CSV'}
          </button>
        </div>
      </div>

      {/* Client Selector Tabs */}
      <div className="profile-switcher" style={{ marginBottom: '1.25rem' }} role="tablist" aria-label="Client Datasets">
        {clients.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={c.id === activeClient.id}
            className={`profile-btn ${c.id === activeClient.id ? 'active' : ''}`}
            onClick={() => onSelectClient(c.id)}
          >
            {c.clientName.split('·')[0].split('—')[0].trim()}
          </button>
        ))}
      </div>

      {showNewClientForm && (
        <div className="hud-panel" style={{ marginBottom: '1.25rem' }}>
          <div className="hud-title">
            <span>{lang === 'es' ? 'CREAR NUEVO CLIENTE / PROYECTO' : 'CREATE NEW CLIENT / PROJECT'}</span>
            <span>TEMPLATE CLONER</span>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '1rem',
              alignItems: 'end',
            }}
          >
            <div className="form-field" style={{ marginBottom: 0 }}>
              <label htmlFor="new-client-name">
                {lang === 'es' ? 'Nombre Cliente / Proyecto' : 'Client / Project Name'}
              </label>
              <input
                id="new-client-name"
                type="text"
                value={newClientName}
                onChange={(e) => setNewClientName(e.target.value)}
                placeholder={lang === 'es' ? 'Ej. Clínica Alemana — Plan Preventivo' : 'e.g. Regional Health Network'}
              />
            </div>
            <div className="form-field" style={{ marginBottom: 0 }}>
              <label htmlFor="new-client-industry">
                {lang === 'es' ? 'Plantilla de Industria Base' : 'Base Industry Template'}
              </label>
              <select
                id="new-client-industry"
                value={newIndustry}
                onChange={(e) => setNewIndustry(e.target.value as IndustryKey)}
              >
                <option value="education">{lang === 'es' ? 'Educación Superior (Iplacex)' : 'Higher Education'}</option>
                <option value="metro_finance">{lang === 'es' ? 'Metro / Financiero' : 'Transit & Finance'}</option>
                <option value="airport">{lang === 'es' ? 'Aeropuerto & Retail' : 'Airport & Travel Retail'}</option>
                <option value="health">{lang === 'es' ? 'Instituciones de Salud' : 'Healthcare'}</option>
                <option value="gym">{lang === 'es' ? 'Apertura de Gimnasio' : 'Gym Launch'}</option>
                <option value="sports_club">{lang === 'es' ? 'Club Deportivo' : 'Sports Club'}</option>
              </select>
            </div>
            <button type="button" className="btn-primary" onClick={handleCreateClient}>
              {lang === 'es' ? 'Crear & Activar Cliente' : 'Create & Activate'}
            </button>
          </div>
        </div>
      )}

      {importFeedback && (
        <div
          className="font-mono-tech"
          style={{
            fontSize: '0.74rem',
            color: 'var(--coral)',
            marginBottom: '1.1rem',
            padding: '0.65rem 0.9rem',
            borderRadius: '8px',
            border: '1px solid rgba(255,75,62,0.4)',
            background: 'var(--coral-soft)',
          }}
        >
          {importFeedback}
        </div>
      )}

      {pasteMode && (
        <div className="hud-panel" style={{ marginBottom: '1.25rem' }}>
          <div className="hud-title">
            <span>{lang === 'es' ? 'PEGAR REGISTROS CSV (CON ENCABEZADO)' : 'PASTE CSV RECORDS (WITH HEADER)'}</span>
            <span>AUTO-CALIBRACIÓN</span>
          </div>
          <div className="form-field">
            <textarea
              rows={6}
              value={csvInput}
              onChange={(e) => setCsvInput(e.target.value)}
              style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem' }}
            />
          </div>
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <button type="button" className="btn-primary" onClick={handleApplyPastedCsv}>
              {lang === 'es' ? 'Cargar & Calibrar Modelos' : 'Load & Calibrate Models'}
            </button>
            <button type="button" className="btn-outline" onClick={() => setPasteMode(false)}>
              {lang === 'es' ? 'Cancelar' : 'Cancel'}
            </button>
          </div>
        </div>
      )}

      <div className="model-asymmetric-grid">
        {/* Left: Editable Assumptions + Synthetic Generator */}
        <aside className="hud-panel">
          <div className="hud-title">
            <span>{lang === 'es' ? 'SUPUESTOS BASE & GENERADOR' : 'BASELINE ASSUMPTIONS'}</span>
            <span>LIVE SYNC</span>
          </div>

          <div className="form-field">
            <label htmlFor="assump-users">
              {lang === 'es' ? 'Usuarios / Alumnos Activos' : 'Active Users / Students'}
            </label>
            <input
              id="assump-users"
              type="number"
              min={100}
              step={100}
              value={activeClient.activeUsers}
              onChange={(e) => {
                const users = Math.max(100, Number(e.target.value) || 100);
                onUpdateClient({
                  ...activeClient,
                  activeUsers: users,
                  monteCarlo: { ...activeClient.monteCarlo, matricula: users },
                });
              }}
            />
          </div>

          <div className="form-field">
            <label htmlFor="assump-arpu">
              {lang === 'es' ? 'ARPU / Arancel Anual (USD Eq.)' : 'Annual ARPU / Tuition (USD Eq.)'}
            </label>
            <input
              id="assump-arpu"
              type="number"
              min={20}
              step={20}
              value={activeClient.annualArpuUsd}
              onChange={(e) =>
                onUpdateClient({
                  ...activeClient,
                  annualArpuUsd: Math.max(20, Number(e.target.value) || 20),
                })
              }
            />
          </div>

          <div className="slider-block">
            <div className="slider-header">
              <span className="slider-title">
                {lang === 'es' ? 'Retención Base Anual' : 'Baseline Annual Retention'}
              </span>
              <span className="slider-badge">{activeClient.baseRetentionPct.toFixed(1)}%</span>
            </div>
            <input
              type="range"
              min={40}
              max={96}
              step={0.5}
              value={activeClient.baseRetentionPct}
              onChange={(e) => {
                const ret = Number(e.target.value);
                onUpdateClient({
                  ...activeClient,
                  baseRetentionPct: ret,
                  monteCarlo: { ...activeClient.monteCarlo, retBase: ret },
                });
              }}
            />
          </div>

          <div className="slider-block">
            <div className="slider-header">
              <span className="slider-title">
                {lang === 'es' ? 'Margen EBITDA Base' : 'Baseline EBITDA Margin'}
              </span>
              <span className="slider-badge">{activeClient.baseMarginPct.toFixed(1)}%</span>
            </div>
            <input
              type="range"
              min={8}
              max={55}
              step={0.5}
              value={activeClient.baseMarginPct}
              onChange={(e) =>
                onUpdateClient({
                  ...activeClient,
                  baseMarginPct: Number(e.target.value),
                })
              }
            />
          </div>

          <div className="slider-block">
            <div className="slider-header">
              <span className="slider-title">
                {lang === 'es' ? 'Volatilidad Estocástica (σ)' : 'Stochastic Volatility (σ)'}
              </span>
              <span className="slider-badge">{activeClient.volatilityPct.toFixed(1)}%</span>
            </div>
            <input
              type="range"
              min={4}
              max={35}
              step={0.5}
              value={activeClient.volatilityPct}
              onChange={(e) =>
                onUpdateClient({
                  ...activeClient,
                  volatilityPct: Number(e.target.value),
                })
              }
            />
          </div>

          <div
            style={{
              borderTop: '1px solid var(--border-hairline)',
              paddingTop: '1rem',
              marginTop: '0.5rem',
            }}
          >
            <div className="form-field">
              <label htmlFor="synth-size">
                {lang === 'es' ? 'Tamaño Muestra Sintética' : 'Synthetic Sample Size'}
              </label>
              <select
                id="synth-size"
                value={sampleSize}
                onChange={(e) => setSampleSize(Number(e.target.value))}
              >
                <option value={25}>25 {lang === 'es' ? 'registros' : 'records'}</option>
                <option value={40}>40 {lang === 'es' ? 'registros' : 'records'}</option>
                <option value={100}>100 {lang === 'es' ? 'registros' : 'records'}</option>
                <option value={250}>250 {lang === 'es' ? 'registros' : 'records'}</option>
              </select>
            </div>
            <button
              type="button"
              className="btn-primary"
              style={{ width: '100%' }}
              onClick={handleGenerate}
            >
              {lang === 'es' ? 'Generar Dataset Sintético' : 'Generate Synthetic Dataset'}
            </button>
          </div>
        </aside>

        {/* Right: Summary KPIs + Live Data Table Preview */}
        <div>
          <div className="model-kpis-row">
            <div className="kpi-tile">
              <div className="kpi-tile-lbl">
                {lang === 'es' ? 'REGISTROS EN MEMORIA' : 'LOADED RECORDS'}
              </div>
              <div className="kpi-tile-val">{records.length}</div>
              <div className="kpi-tile-sub">
                {lang === 'es' ? 'Muestra activa en modelos' : 'Active model sample'}
              </div>
            </div>
            <div className="kpi-tile ice-tile">
              <div className="kpi-tile-lbl">
                {lang === 'es' ? 'ENGAGEMENT PROMEDIO' : 'MEAN ENGAGEMENT'}
              </div>
              <div className="kpi-tile-val">{avgEngagement}/100</div>
              <div className="kpi-tile-sub">
                {lang === 'es' ? 'Uso digital / asistencia' : 'Digital / attendance'}
              </div>
            </div>
            <div className="kpi-tile">
              <div className="kpi-tile-lbl">
                {lang === 'es' ? 'ÍNDICE PERTENENCIA' : 'BELONGING INDEX'}
              </div>
              <div className="kpi-tile-val">{avgBelonging}/100</div>
              <div className="kpi-tile-sub">
                {lang === 'es' ? 'Identidad & comunidad' : 'Identity & affinity'}
              </div>
            </div>
            <div className="kpi-tile coral-tile">
              <div className="kpi-tile-lbl">
                {lang === 'es' ? 'SEGMENTO EN RIESGO' : 'AT-RISK COHORT'}
              </div>
              <div className="kpi-tile-val">{atRiskShare}%</div>
              <div className="kpi-tile-sub">{activeClient.criticalWindowLabel[lang]}</div>
            </div>
          </div>

          <div className="hud-panel">
            <div className="hud-title">
              <span>{lang === 'es' ? 'VISTA PREVIA DE DATASET ACTIVO' : 'ACTIVE DATASET PREVIEW'}</span>
              <span>{records.length} {lang === 'es' ? 'FILAS' : 'ROWS'}</span>
            </div>
            <div className="tech-table-wrap">
              <table className="tech-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>{lang === 'es' ? 'Segmento' : 'Segment'}</th>
                    <th style={{ textAlign: 'right' }}>{lang === 'es' ? 'Meses' : 'Tenure'}</th>
                    <th style={{ textAlign: 'right' }}>{lang === 'es' ? 'ARPU/Mes' : 'Mo. Spend'}</th>
                    <th style={{ textAlign: 'right' }}>Eng.</th>
                    <th style={{ textAlign: 'right' }}>{lang === 'es' ? 'Pert.' : 'Belong.'}</th>
                    <th style={{ textAlign: 'right' }}>{lang === 'es' ? 'Riesgo Churn' : 'Churn Risk'}</th>
                    <th>{lang === 'es' ? 'Estado' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody>
                  {records.slice(0, 10).map((row) => (
                    <tr key={row.recordId}>
                      <td className="font-mono-tech">{row.recordId}</td>
                      <td>{row.segment}</td>
                      <td className="num-cell">{row.tenureMonths}m</td>
                      <td className="num-cell">${row.monthlySpendUsd}</td>
                      <td className="num-cell">{row.engagementIdx}</td>
                      <td className="num-cell">{row.belongingIdx}</td>
                      <td
                        className="num-cell"
                        style={{
                          color: row.churnRiskPct >= 40 ? 'var(--coral)' : 'var(--text-white)',
                          fontWeight: 700,
                        }}
                      >
                        {row.churnRiskPct}%
                      </td>
                      <td
                        className="font-mono-tech"
                        style={{
                          fontSize: '0.72rem',
                          color:
                            row.status === 'At Risk' || row.status === 'Churned'
                              ? 'var(--coral)'
                              : 'var(--slate-6)',
                        }}
                      >
                        {row.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p
              className="font-mono-tech"
              style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.75rem' }}
            >
              {lang === 'es'
                ? `Mostrando 10 de ${records.length} registros. Al subir datos de focus groups o encuestas cuantitativas en CSV/JSON, todos los módulos (Cohortes, Churn y Supervivencia, Markov, Elección Discreta, Colas, Monte Carlo, Bayesiano y Beneficios/EBITDA) se recalibran en vivo.`
                : `Showing 10 of ${records.length} records. Upload CSV/JSON focus-group or survey outputs anytime to calibrate all stochastic & analytical modules live.`}
            </p>
          </div>

          {/* Industry-Specific Required Information Checklist */}
          {(() => {
            const spec = industryIntakeSpecs[activeClient.industry];
            const checkedIds = checkedIntakeByClient[activeClient.id] || [];
            const readyCount = spec.requirements.filter((r) => checkedIds.includes(r.id)).length;
            const handleDownloadIndustryCsv = () => {
              const csv = `${spec.sampleCsvHeader}\n${spec.sampleCsvRows.join('\n')}\n`;
              const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `plantilla_insumos_${spec.industry}.csv`;
              a.click();
              URL.revokeObjectURL(url);
            };
            return (
              <div className="hud-panel" style={{ marginTop: '1.25rem' }}>
                <div className="hud-title" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
                  <span>
                    {lang === 'es'
                      ? `INSUMOS REQUERIDOS · ${spec.title.es.toUpperCase()}`
                      : `REQUIRED CLIENT INTAKE · ${spec.title.en.toUpperCase()}`}
                  </span>
                  <span>
                    {readyCount}/{spec.requirements.length}{' '}
                    {lang === 'es' ? 'BLOQUES LISTOS' : 'BLOCKS READY'}
                  </span>
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '0.6rem',
                    marginBottom: '0.75rem',
                    fontSize: '0.76rem',
                    color: 'var(--text-silver)',
                  }}
                >
                  <span>
                    <strong style={{ color: 'var(--text-white)' }}>
                      {lang === 'es' ? 'Unidad de Tiempo: ' : 'Time Unit: '}
                    </strong>
                    {spec.timeUnit[lang]} ·{' '}
                    <strong style={{ color: 'var(--text-white)' }}>
                      {lang === 'es' ? 'Foco: ' : 'Focus: '}
                    </strong>
                    {spec.criticalMetrics[lang]}
                  </span>
                  <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn-outline"
                      style={{ padding: '0.35rem 0.7rem', fontSize: '0.66rem' }}
                      onClick={handleDownloadIndustryCsv}
                    >
                      {lang === 'es' ? 'Plantilla CSV Industria' : 'Industry CSV Template'}
                    </button>
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ padding: '0.35rem 0.75rem', fontSize: '0.66rem' }}
                      onClick={onOpenProcessBlueprint}
                    >
                      {lang === 'es' ? 'Ver Pipeline 6 Pasos e Informe →' : 'View 6-Step Pipeline & Report →'}
                    </button>
                  </div>
                </div>

                <div className="tech-table-wrap">
                  <table className="tech-table">
                    <thead>
                      <tr>
                        <th style={{ width: '40px', textAlign: 'center' }}>OK</th>
                        <th>{lang === 'es' ? 'Tipo' : 'Tier'}</th>
                        <th>{lang === 'es' ? 'Información Necesaria' : 'Required Data'}</th>
                        <th>{lang === 'es' ? 'Fuente' : 'Source'}</th>
                        <th>{lang === 'es' ? 'Modelos' : 'Models'}</th>
                        <th>{lang === 'es' ? 'Supuesto Pre-Campo' : 'Pre-Field Fallback'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {spec.requirements.map((req) => {
                        const isChecked = checkedIds.includes(req.id);
                        return (
                          <tr key={req.id}>
                            <td style={{ textAlign: 'center' }}>
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => onToggleIntakeItem(activeClient.id, req.id)}
                                style={{ accentColor: 'var(--coral)', cursor: 'pointer' }}
                              />
                            </td>
                            <td
                              className="font-mono-tech"
                              style={{
                                fontSize: '0.68rem',
                                color: req.category === 'field_assumption' ? 'var(--coral)' : 'var(--text-white)',
                                fontWeight: 700,
                              }}
                            >
                              {req.categoryLabel[lang]}
                            </td>
                            <td style={{ fontWeight: 600 }}>{req.fieldName[lang]}</td>
                            <td style={{ color: 'var(--text-silver)' }}>{req.sourceSystem[lang]}</td>
                            <td className="font-mono-tech" style={{ fontSize: '0.68rem' }}>
                              {req.feedsModels[lang]}
                            </td>
                            <td style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                              {req.assumptionFallback[lang]}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
