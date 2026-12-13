import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { ExpandableCard } from '../components/ExpandableCard';
import {
  computeSamplingStats,
  PopulationModeler,
  requiredSampleSizeForError,
  type TargetErrorMarginPct,
} from '../components/PopulationModeler';
import { ReportHeader } from '../components/ReportHeader';
import { ScopeFilterBar } from '../components/ScopeFilterBar';
import { SimulationDiagnosis } from '../components/SimulationDiagnosis';
import {
  SortableTh,
  TablePagination,
  useTablePagination,
  useTableSort,
} from '../components/TablePagination';
import {
  type ClientDatasetProfile,
  clientPresets,
  computeDefaultSampleSize,
  type DataPackageSourceType,
  type IndustryKey,
  type Language,
  parseCsvToRecords,
  recordsToCsv,
  type SyntheticRecord,
} from '../data/advisoryData';
import {
  buildInitialChecklistState,
  summarizeParameterChecklist,
} from '../data/parameterChecklistSchema';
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
  onOpenParameters: () => void;
  onOpenProcessBlueprint: () => void;
  onSelectClient: (clientId: string) => void;
  onUpdateClient: (updated: ClientDatasetProfile) => void;
  onAddClient: (newClient: ClientDatasetProfile) => void;
  onSetRecords: (
    rows: SyntheticRecord[],
    calibrateClient?: boolean,
    sourceInfo?: {
      name?: string;
      fileName?: string;
      sourceType?: DataPackageSourceType;
      version?: string;
    }
  ) => void;
  onImportPackage: (rawJson: unknown, sourceFileName?: string) => string[];
  onOpenGeneralReport?: () => void;
}

export function DataStudioPage({
  lang,
  clients,
  activeClient,
  records,
  onOpenParameters,
  onOpenProcessBlueprint,
  onSelectClient,
  onAddClient,
  onSetRecords,
  onImportPackage,
  onOpenGeneralReport,
}: DataStudioPageProps) {
  const [pasteMode, setPasteMode] = useState<boolean>(false);
  const [csvInput, setCsvInput] = useState<string>('');
  const [importFeedback, setImportFeedback] = useState<string>('');
  const [newClientName, setNewClientName] = useState<string>('');
  const [newIndustry, setNewIndustry] = useState<IndustryKey>('education');
  const [showNewClientForm, setShowNewClientForm] = useState<boolean>(false);
  const [scopeDim, setScopeDim] = useState<ScopeDimensionKey>('all');
  const [scopeGroupId, setScopeGroupId] = useState<string>('ALL');
  const [targetErrorPct, setTargetErrorPct] = useState<TargetErrorMarginPct>(3);
  const [liveSampleN, setLiveSampleN] = useState<number>(records.length || 100);
  const [livePopulationN, setLivePopulationN] = useState<number>(activeClient.activeUsers);

  const handleSamplingPreviewChange = useCallback((sampleN: number, populationN: number) => {
    setLiveSampleN(sampleN);
    setLivePopulationN(populationN);
  }, []);

  useEffect(() => {
    setScopeDim('all');
    setScopeGroupId('ALL');
    setLiveSampleN(records.length || 100);
    setLivePopulationN(activeClient.activeUsers);
  }, [activeClient.id, activeClient.activeUsers, records.length]);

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

  const recordsSortAccessors = useMemo(
    () => ({
      recordId: (r: SyntheticRecord) => r.recordId,
      segment: (r: SyntheticRecord) => r.segment,
      carrera: (r: SyntheticRecord) => `${r.carrera || ''} ${r.area || ''}`,
      nivel: (r: SyntheticRecord) => `${r.nivel || ''} ${r.modalidad || ''}`,
      tenureMonths: (r: SyntheticRecord) => r.tenureMonths,
      monthlySpendUsd: (r: SyntheticRecord) => r.monthlySpendUsd,
      engagementIdx: (r: SyntheticRecord) => r.engagementIdx,
      belongingIdx: (r: SyntheticRecord) => r.belongingIdx,
      churnRiskPct: (r: SyntheticRecord) => r.churnRiskPct,
      status: (r: SyntheticRecord) => r.status,
    }),
    []
  );
  const { sortedItems: sortedRecords, sort: recordsSort } = useTableSort(
    filteredRecords,
    recordsSortAccessors,
    `${activeClient.id}-${scopeDim}-${scopeGroupId}`
  );
  const recordsPag = useTablePagination(
    sortedRecords,
    10,
    `${activeClient.id}-${scopeDim}-${scopeGroupId}-${filteredRecords.length}-${recordsSort.key}-${recordsSort.dir}`
  );

  const activeSpec = industryIntakeSpecs[activeClient.industry];
  const parameterSummary = useMemo(() => {
    const init = buildInitialChecklistState(activeClient, records.length);
    return summarizeParameterChecklist(init.meta);
  }, [activeClient, records.length]);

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
          const modules = onImportPackage(parsed, file.name);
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
          onSetRecords(parsed, true, {
            name: file.name,
            fileName: file.name,
            sourceType: 'csv',
          });
          setImportFeedback(
            lang === 'es'
              ? `✓ ${parsed.length} filas CSV cargadas (${file.name}) y todos los modelos calibrados`
              : `✓ ${parsed.length} CSV rows loaded (${file.name}) and all models calibrated`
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
      onSetRecords(parsed, true, {
        name: lang === 'es' ? 'Tabla CSV Pegada' : 'Pasted CSV Table',
        sourceType: 'pasted_csv',
      });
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
      activePackage: {
        name: `${newClientName.trim()} · Base`,
        sourceType: 'custom_client',
        loadedAt: new Date().toISOString(),
        recordCount: computeDefaultSampleSize(template.activeUsers),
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
            ? `Universo N=${activeClient.activeUsers.toLocaleString()} ${activeClient.monteCarlo.unitLabel} · Muestra de calibración n=${records.length.toLocaleString()} (±${computeSamplingStats(records.length, activeClient.activeUsers).me95Pct.toFixed(1)}%).`
            : `Population N=${activeClient.activeUsers.toLocaleString()} ${activeClient.monteCarlo.unitLabel} · Calibration sample n=${records.length.toLocaleString()} (±${computeSamplingStats(records.length, activeClient.activeUsers).me95Pct.toFixed(1)}%).`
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

      {/* Full-width Data Studio Workspace (Unified Modeler replaces old sidebar) */}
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
                {lang === 'es' ? 'POBLACIÓN EN ANÁLISIS (N)' : 'POPULATION IN SCOPE (N)'}
              </div>
              <div className="kpi-tile-val">
                {(selectedScopeGroup
                  ? selectedScopeGroup.usersCount
                  : activeClient.activeUsers
                ).toLocaleString()}
              </div>
              <div className="kpi-tile-sub">
                {selectedScopeGroup
                  ? lang === 'es'
                    ? `${selectedScopeGroup.sharePct}% del universo · Muestra n=${filteredRecords.length.toLocaleString()}/${records.length.toLocaleString()}`
                    : `${selectedScopeGroup.sharePct}% of universe · Sample n=${filteredRecords.length.toLocaleString()}/${records.length.toLocaleString()}`
                  : lang === 'es'
                    ? `Muestra calibración n=${records.length.toLocaleString()} · ±${computeSamplingStats(records.length, activeClient.activeUsers).me95Pct.toFixed(1)}%`
                    : `Calibration sample n=${records.length.toLocaleString()} · ±${computeSamplingStats(records.length, activeClient.activeUsers).me95Pct.toFixed(1)}%`}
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
                    {lang === 'es' ? 'MUESTRA' : 'SAMPLE'} n={filteredRecords.length.toLocaleString()} · N={(selectedScopeGroup ? selectedScopeGroup.usersCount : activeClient.activeUsers).toLocaleString()}
                    {hasAcademic ? ` · ${schoolCount} ESC. · ${careerCount} CARR.` : ''}
                  </>
                }
              >
                <div className="tech-table-wrap">
                  <table className="tech-table tech-table-compact">
                    <thead>
                      <tr>
                        <SortableTh sortKey="recordId" sort={recordsSort}>ID</SortableTh>
                        <SortableTh sortKey="segment" sort={recordsSort}>
                          {lang === 'es' ? 'Segmento' : 'Segment'}
                        </SortableTh>
                        {hasAcademic && (
                          <>
                            <SortableTh sortKey="carrera" sort={recordsSort}>
                              {lang === 'es' ? 'Escuela / Carrera' : 'School / Program'}
                            </SortableTh>
                            <SortableTh sortKey="nivel" sort={recordsSort}>
                              {lang === 'es' ? 'Nivel / Mod.' : 'Level / Mod.'}
                            </SortableTh>
                          </>
                        )}
                        <SortableTh sortKey="tenureMonths" sort={recordsSort} align="right">
                          {lang === 'es' ? 'Mes' : 'Mo.'}
                        </SortableTh>
                        <SortableTh sortKey="monthlySpendUsd" sort={recordsSort} align="right">
                          {lang === 'es' ? '$/Mes' : '$/Mo'}
                        </SortableTh>
                        <SortableTh sortKey="engagementIdx" sort={recordsSort} align="right">
                          Eng.
                        </SortableTh>
                        <SortableTh sortKey="belongingIdx" sort={recordsSort} align="right">
                          {lang === 'es' ? 'Pert.' : 'Bel.'}
                        </SortableTh>
                        <SortableTh sortKey="churnRiskPct" sort={recordsSort} align="right">
                          Churn
                        </SortableTh>
                        <SortableTh sortKey="status" sort={recordsSort}>
                          {lang === 'es' ? 'Estado' : 'Status'}
                        </SortableTh>
                      </tr>
                    </thead>
                    <tbody>
                      {recordsPag.pageItems.map((row, idx) => (
                        <tr key={`${row.recordId}-${recordsPag.startIndex + idx}`}>
                          <td className="font-mono-tech compact-nowrap">{row.recordId}</td>
                          <td className="compact-wrap-cell">{row.segment}</td>
                          {hasAcademic && (
                            <>
                              <td className="compact-wrap-cell">
                                <div className="compact-primary-line">
                                  {row.carreraId ? `${row.carreraId} · ` : ''}{row.carrera || '—'}
                                </div>
                                <div className="compact-secondary-line">
                                  {row.area || '—'}
                                </div>
                              </td>
                              <td className="font-mono-tech compact-wrap-cell">
                                <div className="compact-secondary-line" style={{ color: 'var(--text-silver)' }}>
                                  {row.nivel?.split(' (')[0] || '—'}
                                </div>
                                <div className="compact-secondary-line">
                                  {row.modalidad || '—'} · {row.duracionBimestres ? `${row.duracionBimestres}b` : '—'}
                                </div>
                              </td>
                            </>
                          )}
                          <td className="num-cell compact-nowrap">{row.tenureMonths}m</td>
                          <td className="num-cell compact-nowrap">${row.monthlySpendUsd}</td>
                          <td className="num-cell compact-nowrap">{row.engagementIdx}</td>
                          <td className="num-cell compact-nowrap">{row.belongingIdx}</td>
                          <td
                            className="num-cell compact-nowrap"
                            style={{
                              color: row.churnRiskPct >= 38 ? 'var(--coral)' : 'var(--text-white)',
                              fontWeight: 700,
                            }}
                          >
                            {row.churnRiskPct}%
                          </td>
                          <td
                            className="font-mono-tech compact-nowrap"
                            style={{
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
                    ? `Universo proyectado: N=${(selectedScopeGroup ? selectedScopeGroup.usersCount : activeClient.activeUsers).toLocaleString()} ${activeClient.monteCarlo.unitLabel} · Muestra de calibración activa: n=${filteredRecords.length.toLocaleString()}${selectedScopeGroup ? ` filtrados (${records.length.toLocaleString()} totales)` : ''} (±${computeSamplingStats(records.length, activeClient.activeUsers).me95Pct.toFixed(1)}% IC 95%).`
                    : `Projected population: N=${(selectedScopeGroup ? selectedScopeGroup.usersCount : activeClient.activeUsers).toLocaleString()} ${activeClient.monteCarlo.unitLabel} · Active calibration sample: n=${filteredRecords.length.toLocaleString()}${selectedScopeGroup ? ` filtered (${records.length.toLocaleString()} total)` : ''} (±${computeSamplingStats(records.length, activeClient.activeUsers).me95Pct.toFixed(1)}% 95% CI).`}
                </p>
              </ExpandableCard>
            );
          })()}

          {/* Interactive Population Curve & Segment Modeler */}
          <PopulationModeler
            lang={lang}
            activeClient={activeClient}
            records={records}
            targetErrorPct={targetErrorPct}
            onChangeTargetErrorPct={setTargetErrorPct}
            onSamplingPreviewChange={handleSamplingPreviewChange}
            onApplyModeledPackage={(pkg, fileName) => {
              onImportPackage(pkg, fileName);
            }}
            onNotify={setImportFeedback}
          />

          {/* Consolidated Parameters & Variables Readiness Bridge (eliminates duplicate intake table) */}
          {(() => {
            const spec = activeSpec;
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
              <div className="panel-card" style={{ marginTop: '1.25rem' }}>
                <div className="panel-card-header">
                  <span>
                    {lang === 'es'
                      ? `CHECKLIST CONSOLIDADO DE PARÁMETROS Y VARIABLES · ${spec.title.es.toUpperCase()}`
                      : `CONSOLIDATED PARAMETERS & VARIABLES CHECKLIST · ${spec.title.en.toUpperCase()}`}
                  </span>
                  <span style={{ color: parameterSummary.readinessPct >= 75 ? '#4FD1A5' : 'var(--coral)' }}>
                    {parameterSummary.verifiedCount}/{parameterSummary.totalCount}{' '}
                    {lang === 'es' ? `VERIFICADOS (${parameterSummary.readinessPct}%)` : `VERIFIED (${parameterSummary.readinessPct}%)`}
                  </span>
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '0.85rem',
                    fontSize: '0.78rem',
                    color: 'var(--text-silver)',
                  }}
                >
                  <div style={{ flex: '1 1 360px', minWidth: 0 }}>
                    <p style={{ margin: '0 0 0.45rem', lineHeight: 1.5 }}>
                      {lang === 'es'
                        ? 'Para evitar duplicidad de supuestos, todas las variables de entrada (población, segmentos y pesos, catálogo de beneficios, cohortes, Markov, colas, Monte Carlo, Bayes y EBITDA) se gestionan en una sola pauta interactiva con tooltips, propuesta automática del sistema y exportación/importación JSON para revisión AI.'
                        : 'To avoid duplicate prompts, all input variables (population, segments & weights, benefits catalog, cohorts, Markov, queueing, Monte Carlo, Bayesian & EBITDA) are managed in one interactive checklist with tooltips, system proposals, and JSON export/import for AI review.'}
                    </p>
                    <div
                      className="font-mono-tech"
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '0.85rem',
                        fontSize: '0.68rem',
                        color: 'var(--text-muted)',
                      }}
                    >
                      <span>
                        <strong style={{ color: '#4FD1A5' }}>{parameterSummary.clientHardCount}</strong>{' '}
                        {lang === 'es' ? 'Dato Cliente' : 'Client Hard'}
                      </span>
                      <span>
                        <strong style={{ color: '#60A5FA' }}>{parameterSummary.openSourceCount}</strong>{' '}
                        {lang === 'es' ? 'Fuente Abierta' : 'Open Source'}
                      </span>
                      <span>
                        <strong style={{ color: '#F5B942' }}>{parameterSummary.proposedCount}</strong>{' '}
                        {lang === 'es' ? 'Propuesto Sistema' : 'System Proposed'}
                      </span>
                      <span>
                        <strong style={{ color: 'var(--coral)' }}>{parameterSummary.pendingCount}</strong>{' '}
                        {lang === 'es' ? 'Pendientes' : 'Pending'}
                      </span>
                      <span>
                        · {lang === 'es' ? 'Unidad:' : 'Time unit:'} {spec.timeUnit[lang]}
                      </span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ padding: '0.45rem 0.85rem', fontSize: '0.68rem' }}
                      onClick={onOpenParameters}
                    >
                      {lang === 'es' ? 'Abrir Parámetros y Variables →' : 'Open Parameters & Variables →'}
                    </button>
                    <button
                      type="button"
                      className="btn-outline"
                      style={{ padding: '0.45rem 0.72rem', fontSize: '0.68rem' }}
                      onClick={handleDownloadIndustryCsv}
                    >
                      {lang === 'es' ? 'Plantilla CSV Industria' : 'Industry CSV Template'}
                    </button>
                    <button
                      type="button"
                      className="btn-outline"
                      style={{ padding: '0.45rem 0.72rem', fontSize: '0.68rem' }}
                      onClick={onOpenProcessBlueprint}
                    >
                      {lang === 'es' ? 'Pipeline 6 Pasos →' : '6-Step Pipeline →'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
      </div>

      {(() => {
        const readyCount = parameterSummary.verifiedCount;
        const totalParamBlocks = parameterSummary.totalCount;
        const readinessPct = parameterSummary.readinessPct;

        const stats = computeSamplingStats(liveSampleN, livePopulationN);
        const reqTargetN = requiredSampleSizeForError(targetErrorPct, livePopulationN);
        const req5N = requiredSampleSizeForError(5, livePopulationN);
        const missingCases = Math.max(0, reqTargetN - stats.n);
        const precisionMet = stats.me95Pct <= targetErrorPct;
        const invitesAt20Pct = Math.ceil(missingCases / 0.2);
        const segCount = Math.max(1, activeClient.segments.length);
        const minPerSegment = Math.max(30, Math.ceil(reqTargetN / segCount));

        return (
          <SimulationDiagnosis
            lang={lang}
            modelName={lang === 'es' ? 'Datos de Clientes y Calibración' : 'Client Data & Calibration'}
            verdictLabel={
              precisionMet && readinessPct >= 75
                ? lang === 'es'
                  ? `PRECISIÓN ±${targetErrorPct}% CUMPLIDA (${readinessPct}% PARÁMETROS)`
                  : `±${targetErrorPct}% PRECISION MET (${readinessPct}% PARAMS)`
                : lang === 'es'
                ? `ERROR ACTUAL ±${stats.me95Pct.toFixed(1)}% · META ±${targetErrorPct}%`
                : `CURRENT ±${stats.me95Pct.toFixed(1)}% · TARGET ±${targetErrorPct}%`
            }
            verdictTone={precisionMet ? 'emerald' : 'coral'}
            executiveSummary={
              lang === 'es'
                ? `Con población total N=${stats.N.toLocaleString()} y muestra n=${stats.n}, el error estándar es ±${stats.sePct.toFixed(2)}% y el margen de error al 95% (con corrección de población finita) es ±${stats.me95Pct.toFixed(1)}%. Para la meta pedida de ±${targetErrorPct}% se requieren n=${reqTargetN.toLocaleString()} casos válidos${missingCases > 0 ? ` (faltan +${missingCases.toLocaleString()} registros)` : ' (meta alcanzada)'}. Madurez del checklist de parámetros: ${readinessPct}% (${readyCount}/${totalParamBlocks} verificados).`
                : `With total population N=${stats.N.toLocaleString()} and sample n=${stats.n}, standard error is ±${stats.sePct.toFixed(2)}% and 95% FPC margin of error is ±${stats.me95Pct.toFixed(1)}%. Target ±${targetErrorPct}% requires n=${reqTargetN.toLocaleString()} valid cases${missingCases > 0 ? ` (+${missingCases.toLocaleString()} needed)` : ' (target met)'}. Parameter checklist readiness: ${readinessPct}% (${readyCount}/${totalParamBlocks} verified).`
            }
            assumptions={[
              {
                label: lang === 'es' ? 'Población (N) / Muestra (n)' : 'Population (N) / Sample (n)',
                value: `${stats.N.toLocaleString()} · n = ${stats.n}`,
              },
              {
                label: lang === 'es' ? 'Error Estándar / Margen 95%' : 'Standard Error / 95% ME',
                value: `SE ±${stats.sePct.toFixed(2)}% · ME ±${stats.me95Pct.toFixed(1)}%`,
              },
              {
                label: lang === 'es' ? 'Meta Margen Error Pedida' : 'Requested Target Error',
                value: `±${targetErrorPct}% (n req = ${reqTargetN.toLocaleString()})`,
              },
              {
                label: lang === 'es' ? 'Retención / Volatilidad (σ)' : 'Retention / Volatility (σ)',
                value: `${activeClient.baseRetentionPct.toFixed(1)}% · σ=${activeClient.volatilityPct.toFixed(1)}%`,
              },
            ]}
            resultsSummary={[
              {
                label: lang === 'es' ? 'Margen de Error Actual (95%)' : 'Current 95% Margin of Error',
                value: `±${stats.me95Pct.toFixed(1)}%`,
                tone: precisionMet ? 'emerald' : 'coral',
              },
              {
                label: lang === 'es' ? 'Brecha para Meta Pedida' : 'Sample Gap to Target',
                value: missingCases > 0 ? `+${missingCases.toLocaleString()} casos` : '✓ Meta cumplida',
                tone: missingCases === 0 ? 'emerald' : 'coral',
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
            ]}
            risks={[
              {
                title:
                  missingCases > 0
                    ? lang === 'es'
                      ? `Brecha muestral frente a la meta ±${targetErrorPct}%`
                      : `Sample gap vs. ±${targetErrorPct}% target`
                    : lang === 'es'
                    ? 'Sesgo de no respuesta o desequilibrio entre segmentos'
                    : 'Non-response bias or segment imbalance',
                detail:
                  missingCases > 0
                    ? lang === 'es'
                      ? `El margen actual (±${stats.me95Pct.toFixed(1)}%) supera el umbral pedido (±${targetErrorPct}%). Las inferencias por sub-segmento en Churn, Logit y Bayesiano tendrán intervalos de confianza más amplios hasta completar n=${reqTargetN.toLocaleString()}.`
                      : `Current margin (±${stats.me95Pct.toFixed(1)}%) exceeds the ±${targetErrorPct}% target until n=${reqTargetN.toLocaleString()} is reached.`
                    : lang === 'es'
                    ? `Aunque el n global cumple ±${targetErrorPct}%, valida que ningún segmento quede bajo 30 respuestas efectivas para evitar sobreajuste.`
                    : `Global n meets ±${targetErrorPct}%; ensure every segment retains at least 30 valid responses.`,
                severity: missingCases > 0 ? 'ALTO' : 'BAJO',
              },
              {
                title:
                  lang === 'es'
                    ? 'Parámetros de entrada pendientes de verificación'
                    : 'Input parameters pending verification',
                detail:
                  lang === 'es'
                    ? `Con ${totalParamBlocks - readyCount} parámetros pendientes o propuestos (${readinessPct}% verificados en Parámetros y Variables), los modelos operan parcialmente con benchmarks de industria.`
                    : `${totalParamBlocks - readyCount} parameters remain unverified (${readinessPct}% verified in Parameters & Variables), partially relying on industry benchmarks.`,
                severity: readinessPct < 60 ? 'ALTO' : 'MEDIO',
              },
            ]}
            proposals={[
              ...(missingCases > 0
                ? [
                    {
                      action:
                        lang === 'es'
                          ? `Levantar +${missingCases.toLocaleString()} registros válidos para alcanzar ±${targetErrorPct}% (n=${reqTargetN.toLocaleString()})`
                          : `Collect +${missingCases.toLocaleString()} valid responses to reach ±${targetErrorPct}% (n=${reqTargetN.toLocaleString()})`,
                      impact:
                        lang === 'es'
                          ? `Con tasa de respuesta esperada de 20% en encuesta digital/LMS, despachar ~${invitesAt20Pct.toLocaleString()} invitaciones estratificadas por participación de segmento (~${minPerSegment} respuestas/segmento en promedio).`
                          : `At ~20% response rate, send ~${invitesAt20Pct.toLocaleString()} stratified invitations (~${minPerSegment} responses/segment).`,
                      tag: lang === 'es' ? `META ±${targetErrorPct}%` : `TARGET ±${targetErrorPct}%`,
                    },
                    ...(targetErrorPct < 5 && stats.n < req5N
                      ? [
                          {
                            action:
                              lang === 'es'
                                ? `Ejecutar levantamiento en 2 olas: primero hito ±5% (n=${req5N.toLocaleString()}) y luego escalar a ±${targetErrorPct}%`
                                : `Run 2-wave fieldwork: hit ±5% first (n=${req5N.toLocaleString()}), then scale to ±${targetErrorPct}%`,
                            impact:
                              lang === 'es'
                                ? `Alcanzar n=${req5N.toLocaleString()} primero reduce el error de ±${stats.me95Pct.toFixed(1)}% a ±5.0% con menor costo inicial y permite calibrar priors Bayesianos antes de completar la segunda ola.`
                                : `Reaching n=${req5N.toLocaleString()} first cuts error from ±${stats.me95Pct.toFixed(1)}% to ±5.0% before scaling wave 2.`,
                            tag: lang === 'es' ? 'ESTRATEGIA 2 OLAS' : '2-WAVE PLAN',
                          },
                        ]
                      : [
                          {
                            action:
                              lang === 'es'
                                ? 'Aplicar afijación proporcional y sobre-muestreo en cohortes de alto riesgo'
                                : 'Apply proportional stratification with high-risk cohort oversampling',
                            impact:
                              lang === 'es'
                                ? `Usar muestreo estratificado por los ${segCount} segmentos y cohortes críticas reduce la varianza efectiva (efecto diseño < 1) y acelera la convergencia al error ±${targetErrorPct}%.`
                                : `Stratifying across the ${segCount} segments lowers variance and accelerates convergence toward ±${targetErrorPct}%.`,
                            tag: lang === 'es' ? 'ESTRATIFICACIÓN' : 'STRATIFICATION',
                          },
                        ]),
                  ]
                : [
                    {
                      action:
                        lang === 'es'
                          ? `Congelar paquete JSON auditado con precisión ±${targetErrorPct}% cumplida (n=${stats.n})`
                          : `Lock audited JSON package with ±${targetErrorPct}% precision achieved (n=${stats.n})`,
                      impact:
                        lang === 'es'
                          ? `Verifica cuotas mínimas de ≥30 casos en cada uno de los ${segCount} segmentos y descarga el paquete JSON como línea base para los 10 modelos.`
                          : `Confirm ≥30 cases across all ${segCount} segments and download the JSON package as your audited baseline.`,
                      tag: lang === 'es' ? `✓ META ±${targetErrorPct}%` : `✓ TARGET ±${targetErrorPct}%`,
                    },
                  ]),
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
            ]}
            onOpenGeneralReport={onOpenGeneralReport}
          />
        );
      })()}
    </div>
  );
}
