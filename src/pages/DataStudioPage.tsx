import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { ExpandableCard } from '../components/ExpandableCard';
import { ReportHeader } from '../components/ReportHeader';
import { ScopeFilterBar } from '../components/ScopeFilterBar';
import { SimulationDiagnosis } from '../components/SimulationDiagnosis';
import { TablePagination, useTablePagination } from '../components/TablePagination';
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
import {
  type AnalysisGroupItem,
  buildAnalysisGroups,
  filterRecordsByGroup,
  type ScopeDimensionKey,
} from '../utils/cohortDimensions';
import { buildFullPackageTemplate } from '../utils/packageImporter';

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
  onImportPackage: (rawJson: unknown) => string[];
  onOpenGeneralReport?: () => void;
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
  onImportPackage,
  onOpenGeneralReport,
}: DataStudioPageProps) {
  const [sampleSize, setSampleSize] = useState<number>(40);
  const [pasteMode, setPasteMode] = useState<boolean>(false);
  const [csvInput, setCsvInput] = useState<string>('');
  const [importFeedback, setImportFeedback] = useState<string>('');
  const [newClientName, setNewClientName] = useState<string>('');
  const [newIndustry, setNewIndustry] = useState<IndustryKey>('education');
  const [showNewClientForm, setShowNewClientForm] = useState<boolean>(false);
  const [scopeDim, setScopeDim] = useState<ScopeDimensionKey>('all');
  const [scopeGroupId, setScopeGroupId] = useState<string>('ALL');

  useEffect(() => {
    setScopeDim('all');
    setScopeGroupId('ALL');
  }, [activeClient.id]);

  const scopeGroups = useMemo<AnalysisGroupItem[]>(() => {
    if (scopeDim === 'all') return [];
    return buildAnalysisGroups(activeClient, records, scopeDim, lang);
  }, [scopeDim, activeClient, records, lang]);

  const selectedScopeGroup = useMemo(() => {
    if (scopeDim === 'all' || scopeGroupId === 'ALL') return null;
    return scopeGroups.find((g) => g.id === scopeGroupId) || null;
  }, [scopeDim, scopeGroupId, scopeGroups]);

  const filteredRecords = useMemo(
    () => filterRecordsByGroup(records, selectedScopeGroup, activeClient),
    [records, selectedScopeGroup, activeClient]
  );

  const recordsPag = useTablePagination(
    filteredRecords,
    10,
    `${activeClient.id}-${scopeDim}-${scopeGroupId}-${filteredRecords.length}`
  );
  const activeSpec = industryIntakeSpecs[activeClient.industry];
  const intakePag = useTablePagination(activeSpec.requirements, 5, activeClient.industry);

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

  const handleDownloadFullPackage = () => {
    const pkg = buildFullPackageTemplate(activeClient, records);
    const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeClient.id}_paquete_completo_10_modelos.json`;
    a.click();
    URL.revokeObjectURL(url);
    setImportFeedback(
      lang === 'es'
        ? `✓ Paquete JSON maestro exportado (${activeClient.id}_paquete_completo_10_modelos.json)`
        : `✓ Full 10-model JSON package exported`
    );
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      if (file.name.toLowerCase().endsWith('.json')) {
        try {
          const parsed = JSON.parse(text);
          const modules = onImportPackage(parsed);
          setImportFeedback(
            modules.length > 0
              ? lang === 'es'
                ? `✓ Paquete JSON importado (${file.name}) · Módulos calibrados: ${modules.join(', ')}`
                : `✓ JSON package imported (${file.name}) · Calibrated: ${modules.join(', ')}`
              : lang === 'es'
              ? `Archivo JSON leído (${file.name}), pero no se detectaron bloques reconocidos.`
              : `JSON read (${file.name}), no recognized model blocks found.`
          );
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

  const avgEngagement = filteredRecords.length
    ? Math.round(filteredRecords.reduce((s, r) => s + r.engagementIdx, 0) / filteredRecords.length)
    : 0;
  const avgBelonging = filteredRecords.length
    ? Math.round(filteredRecords.reduce((s, r) => s + r.belongingIdx, 0) / filteredRecords.length)
    : 0;
  const atRiskCount = filteredRecords.filter(
    (r) => r.status === 'At Risk' || (r.status !== 'Churned' && r.churnRiskPct >= 38)
  ).length;
  const atRiskShare = filteredRecords.length
    ? Math.round((atRiskCount / filteredRecords.length) * 100)
    : 0;

  return (
    <div className="site-container">
      {/* Institutional Context Header Bar */}
      <ReportHeader
        eyebrow="MÓDULO DE DATOS · CLIENT & INDUSTRY DATA STUDIO"
        title={`${lang === 'es' ? 'DATOS DE CLIENTES Y CALIBRACIÓN' : 'CLIENT DATA & CALIBRATION STUDIO'} · ${activeClient.clientName.split('·')[0].split('—')[0].trim()}`}
        description={`${activeClient.industryLabel[lang].toUpperCase()} · ${activeClient.dataSourceTag[lang]} · ${
          lang === 'es'
            ? `Generación sintética, carga CSV/JSON y calibración transversal de modelos · Muestra N=${records.length}.`
            : `Synthetic generation, CSV/JSON upload & cross-model calibration · Sample N=${records.length}.`
        }`}
        actions={
          <>
            <button
              type="button"
              className="btn-outline"
              onClick={() => setShowNewClientForm((v) => !v)}
            >
              {lang === 'es' ? '+ Nuevo Cliente' : '+ New Client'}
            </button>
            <label className="btn-outline" style={{ cursor: 'pointer' }}>
              {lang === 'es' ? 'Subir CSV / JSON' : 'Upload CSV / JSON'}
              <input type="file" accept=".csv,.json" onChange={handleFileUpload} style={{ display: 'none' }} />
            </label>
            <button
              type="button"
              className="btn-outline"
              onClick={() => {
                setCsvInput(recordsToCsv(records.slice(0, 8)));
                setPasteMode((v) => !v);
              }}
            >
              {lang === 'es' ? 'Pegar Tabla CSV' : 'Paste CSV'}
            </button>
            <button type="button" className="btn-outline" onClick={handleDownloadCsv}>
              {lang === 'es' ? 'Exportar CSV' : 'Export CSV'}
            </button>
            <button type="button" className="btn-outline" onClick={handleDownloadFullPackage}>
              {lang === 'es' ? 'Exportar Paquete JSON' : 'Export JSON Package'}
            </button>
            <label className="btn-primary" style={{ cursor: 'pointer' }}>
              {lang === 'es' ? 'Importar Paquete Completo JSON' : 'Import Full JSON Package'}
              <input type="file" accept=".json" onChange={handleFileUpload} style={{ display: 'none' }} />
            </label>
          </>
        }
      />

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
          <ScopeFilterBar
            lang={lang}
            activeClient={activeClient}
            records={records}
            scopeDim={scopeDim}
            scopeGroupId={scopeGroupId}
            onChangeScope={(nextDim, nextGroup) => {
              setScopeDim(nextDim);
              setScopeGroupId(nextGroup ? nextGroup.id : 'ALL');
            }}
            label={lang === 'es' ? 'FILTRAR DATASET POR:' : 'FILTER DATASET BY:'}
          />

          <div className="model-kpis-row">
            <div className="kpi-tile">
              <div className="kpi-tile-lbl">
                {lang === 'es' ? 'REGISTROS EN VISTA' : 'RECORDS IN VIEW'}
              </div>
              <div className="kpi-tile-val">{filteredRecords.length}</div>
              <div className="kpi-tile-sub">
                {selectedScopeGroup
                  ? `${selectedScopeGroup.name} (${records.length} total)`
                  : lang === 'es'
                    ? 'Muestra activa en modelos'
                    : 'Active model sample'}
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

          {(() => {
            const hasAcademic = filteredRecords.some((r) => Boolean(r.carrera || r.area));
            const schoolCount = new Set(filteredRecords.map((r) => r.area).filter(Boolean)).size;
            const careerCount = new Set(filteredRecords.map((r) => r.carreraId || r.carrera).filter(Boolean)).size;
            return (
              <ExpandableCard
                lang={lang}
                modalTitle={lang === 'es' ? 'Vista Previa de Dataset Activo' : 'Active Dataset Preview'}
                title={
                  <>
                    {lang === 'es' ? 'VISTA PREVIA DE DATASET ACTIVO' : 'ACTIVE DATASET PREVIEW'}
                    {selectedScopeGroup ? ` · ${selectedScopeGroup.name.toUpperCase()}` : ''}
                  </>
                }
                badge={
                  <>
                    {filteredRecords.length} {lang === 'es' ? 'FILAS' : 'ROWS'}
                    {hasAcademic ? ` · ${schoolCount} ESCUELAS · ${careerCount} CARRERAS` : ''}
                  </>
                }
              >
                <div className="tech-table-wrap">
                  <table className="tech-table">
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>{lang === 'es' ? 'Segmento' : 'Segment'}</th>
                        {hasAcademic && (
                          <>
                            <th>{lang === 'es' ? 'Escuela / Carrera' : 'School / Program'}</th>
                            <th>{lang === 'es' ? 'Nivel / Modalidad / Dur.' : 'Level / Modality / Dur.'}</th>
                          </>
                        )}
                        <th style={{ textAlign: 'right' }}>{lang === 'es' ? 'Meses' : 'Tenure'}</th>
                        <th style={{ textAlign: 'right' }}>{lang === 'es' ? 'ARPU/Mes' : 'Mo. Spend'}</th>
                        <th style={{ textAlign: 'right' }}>Eng.</th>
                        <th style={{ textAlign: 'right' }}>{lang === 'es' ? 'Pert.' : 'Belong.'}</th>
                        <th style={{ textAlign: 'right' }}>{lang === 'es' ? 'Riesgo Churn' : 'Churn Risk'}</th>
                        <th>{lang === 'es' ? 'Estado' : 'Status'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recordsPag.pageItems.map((row, idx) => (
                        <tr key={`${row.recordId}-${recordsPag.startIndex + idx}`}>
                          <td className="font-mono-tech">{row.recordId}</td>
                          <td>{row.segment}</td>
                          {hasAcademic && (
                            <>
                              <td>
                                <div style={{ fontWeight: 600, fontSize: '0.75rem', color: 'var(--text-white)' }}>
                                  {row.carreraId ? `${row.carreraId} · ` : ''}{row.carrera || '—'}
                                </div>
                                <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)' }}>
                                  {row.area || '—'}
                                </div>
                              </td>
                              <td className="font-mono-tech" style={{ fontSize: '0.68rem', color: 'var(--text-silver)' }}>
                                <div>{row.nivel?.split(' (')[0] || '—'}</div>
                                <div style={{ color: 'var(--text-muted)' }}>
                                  {row.modalidad || '—'} · {row.duracionBimestres ? `${row.duracionBimestres}b (${row.duracionAnos || ''}a)` : '—'}
                                </div>
                              </td>
                            </>
                          )}
                          <td className="num-cell">{row.tenureMonths}m</td>
                          <td className="num-cell">${row.monthlySpendUsd}</td>
                          <td className="num-cell">{row.engagementIdx}</td>
                          <td className="num-cell">{row.belongingIdx}</td>
                          <td
                            className="num-cell"
                            style={{
                              color: row.churnRiskPct >= 38 ? 'var(--coral)' : 'var(--text-white)',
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
                <TablePagination
                  lang={lang}
                  page={recordsPag.page}
                  pageSize={recordsPag.pageSize}
                  totalItems={recordsPag.totalItems}
                  totalPages={recordsPag.totalPages}
                  startIndex={recordsPag.startIndex}
                  endIndex={recordsPag.endIndex}
                  onPageChange={recordsPag.setPage}
                  onPageSizeChange={recordsPag.setPageSize}
                  itemLabel={{ es: 'registros', en: 'records' }}
                />
                <p
                  className="font-mono-tech"
                  style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.65rem' }}
                >
                  {lang === 'es'
                    ? `Total activo: ${filteredRecords.length} registros${selectedScopeGroup ? ` filtrados (${records.length} totales)` : ''}. Al subir datos de focus groups o encuestas cuantitativas en CSV/JSON, todos los módulos se recalibran en vivo.`
                    : `Active total: ${filteredRecords.length} records${selectedScopeGroup ? ` filtered (${records.length} total)` : ''}. Upload CSV/JSON focus-group or survey outputs anytime to calibrate all models live.`}
                </p>
              </ExpandableCard>
            );
          })()}

          {/* Industry-Specific Required Information Checklist */}
          {(() => {
            const spec = activeSpec;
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
              <ExpandableCard
                lang={lang}
                style={{ marginTop: '1.25rem' }}
                modalTitle={
                  lang === 'es'
                    ? `Insumos Requeridos · ${spec.title.es}`
                    : `Required Client Intake · ${spec.title.en}`
                }
                title={
                  lang === 'es'
                    ? `INSUMOS REQUERIDOS · ${spec.title.es.toUpperCase()}`
                    : `REQUIRED CLIENT INTAKE · ${spec.title.en.toUpperCase()}`
                }
                badge={
                  <>
                    {readyCount}/{spec.requirements.length}{' '}
                    {lang === 'es' ? 'BLOQUES LISTOS' : 'BLOCKS READY'}
                  </>
                }
              >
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
                      {intakePag.pageItems.map((req) => {
                        const isChecked = checkedIds.includes(req.id);
                        return (
                          <tr key={req.id}>
                            <td style={{ textAlign: 'center' }}>
                              <input
                                type="checkbox"
                                checked={isChecked}
                                aria-label={req.fieldName[lang]}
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
                <TablePagination
                  lang={lang}
                  page={intakePag.page}
                  pageSize={intakePag.pageSize}
                  totalItems={intakePag.totalItems}
                  totalPages={intakePag.totalPages}
                  startIndex={intakePag.startIndex}
                  endIndex={intakePag.endIndex}
                  onPageChange={intakePag.setPage}
                  onPageSizeChange={intakePag.setPageSize}
                  pageSizeOptions={[5, 10]}
                  itemLabel={{ es: 'insumos', en: 'inputs' }}
                />
              </ExpandableCard>
            );
          })()}
        </div>
      </div>

      {(() => {
        const spec = industryIntakeSpecs[activeClient.industry];
        const checkedIds = checkedIntakeByClient[activeClient.id] || [];
        const readyCount = spec.requirements.filter((r) => checkedIds.includes(r.id)).length;
        const readinessPct = Math.round((readyCount / Math.max(1, spec.requirements.length)) * 100);
        return (
          <SimulationDiagnosis
            lang={lang}
            modelName={lang === 'es' ? 'Datos de Clientes y Calibración' : 'Client Data & Calibration'}
            verdictLabel={
              readinessPct >= 75 && records.length >= 40
                ? lang === 'es'
                  ? `BASE CALIBRADA (${readinessPct}% INSUMOS)`
                  : `CALIBRATED BASE (${readinessPct}% INTAKE)`
                : lang === 'es'
                ? `PRE-CAMPO (${readinessPct}% INSUMOS)`
                : `PRE-FIELD (${readinessPct}% INTAKE)`
            }
            verdictTone={readinessPct >= 75 ? 'emerald' : 'coral'}
            executiveSummary={
              lang === 'es'
                ? `Dataset activo de ${records.length} registros para ${activeClient.clientName.split('·')[0].trim()} (${activeClient.activeUsers.toLocaleString()} activos, retención base ${activeClient.baseRetentionPct.toFixed(1)}%, σ=${activeClient.volatilityPct.toFixed(1)}%). La madurez de insumos requeridos es ${readinessPct}% (${readyCount}/${spec.requirements.length} bloques).`
                : `Active dataset holds ${records.length} records for ${activeClient.clientName.split('·')[0].trim()} (${readinessPct}% intake readiness across ${spec.requirements.length} required data blocks).`
            }
            assumptions={[
              {
                label: lang === 'es' ? 'Base Activa / ARPU Anual' : 'Active Base / Annual ARPU',
                value: `${activeClient.activeUsers.toLocaleString()} · $${activeClient.annualArpuUsd}`,
              },
              {
                label: lang === 'es' ? 'Retención / Margen EBITDA' : 'Base Retention / Margin',
                value: `${activeClient.baseRetentionPct.toFixed(1)}% · ${activeClient.baseMarginPct.toFixed(1)}%`,
              },
              {
                label: lang === 'es' ? 'Volatilidad Estocástica (σ)' : 'Stochastic Volatility (σ)',
                value: `${activeClient.volatilityPct.toFixed(1)}%`,
              },
              {
                label: lang === 'es' ? 'Madurez Checklist Insumos' : 'Intake Readiness',
                value: `${readyCount}/${spec.requirements.length} (${readinessPct}%)`,
              },
            ]}
            resultsSummary={[
              {
                label: lang === 'es' ? 'Registros Cargados en Memoria' : 'Records in Memory',
                value: `N = ${records.length}`,
                tone: records.length >= 40 ? 'emerald' : 'coral',
              },
              {
                label: lang === 'es' ? 'Engagement / Pertenencia Prom.' : 'Mean Engagement / Belonging',
                value: `${avgEngagement}/100 · ${avgBelonging}/100`,
              },
              {
                label: lang === 'es' ? 'Cohorte en Riesgo (≥38%)' : 'At-Risk Share (≥38%)',
                value: `${atRiskShare}%`,
                tone: atRiskShare >= 30 ? 'coral' : 'neutral',
              },
              {
                label: lang === 'es' ? 'Unidad Temporal Industria' : 'Industry Time Unit',
                value: spec.timeUnit[lang],
              },
            ]}
            risks={[
              {
                title:
                  lang === 'es'
                    ? 'Sesgo por muestra pequeña o supuestos pre-campo'
                    : 'Small-sample bias or pre-field assumptions',
                detail:
                  lang === 'es'
                    ? `Con ${spec.requirements.length - readyCount} bloques de información aún pendientes de carga real, los modelos operan parcialmente con priors triangulares.`
                    : `${spec.requirements.length - readyCount} data blocks still rely on triangular pre-field priors.`,
                severity: readinessPct < 60 ? 'ALTO' : 'MEDIO',
              },
              {
                title:
                  lang === 'es'
                    ? 'Descalibración de gasto o riesgo entre cohortes'
                    : 'Spend or churn drift across cohorts',
                detail:
                  lang === 'es'
                    ? 'Al importar CSV/JSON históricos de ERP o LMS, todos los modelos se recalibran en vivo; evitar mezclar periodos con distinta granularidad.'
                    : 'Verify consistent time units before importing CSV/JSON datasets across all models.',
                severity: 'MEDIO',
              },
            ]}
            proposals={[
              {
                action:
                  lang === 'es'
                    ? 'Completar bloques faltantes usando la Plantilla CSV de Industria'
                    : 'Complete missing data blocks via Industry CSV Template',
                impact:
                  lang === 'es'
                    ? 'Llevar la madurez sobre 80% permite reemplazar priors por evidencia dura en Churn, Cohortes y Bayesiano.'
                    : 'Reaching ≥80% readiness replaces assumptions with hard telemetry across models.',
                tag: lang === 'es' ? 'CALIDAD DATOS' : 'DATA QUALITY',
              },
              {
                action:
                  lang === 'es'
                    ? 'Revisar síntesis consolidada en Análisis General'
                    : 'Review consolidated output in General Analysis',
                impact:
                  lang === 'es'
                    ? 'Verifica al instante cómo los supuestos y registros cargados impactan VAN, EBITDA y riesgo operativo.'
                    : 'Audits how loaded assumptions propagate to NPV, EBITDA and queue load.',
                tag: lang === 'es' ? 'SÍNTESIS 10M' : '10M SYNTHESIS',
              },
            ]}
            onOpenGeneralReport={onOpenGeneralReport}
          />
        );
      })()}
    </div>
  );
}
