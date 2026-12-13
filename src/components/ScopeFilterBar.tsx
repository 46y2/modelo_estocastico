import { useMemo } from 'react';
import type { ClientDatasetProfile, Language, SyntheticRecord } from '../data/advisoryData';
import {
  type AnalysisDimensionKey,
  type AnalysisGroupItem,
  buildAnalysisGroups,
  getScopeDimensionTabs,
  type ScopeDimensionKey,
} from '../utils/cohortDimensions';

interface ScopeFilterBarProps {
  lang: Language;
  activeClient: ClientDatasetProfile;
  records: SyntheticRecord[];
  scopeDim: ScopeDimensionKey;
  scopeGroupId: string;
  onChangeScope: (nextDim: ScopeDimensionKey, nextGroup: AnalysisGroupItem | null) => void;
  /** When false, hides the "Base Completa (100%)" tab and always keeps a dimension active (e.g. Bayesian pooling axis) */
  allowAll?: boolean;
  /** When true (and allowAll is false), adds an "All groups in dimension" chip in Row 2 so users can view all groups or focus one */
  allowAllInDimension?: boolean;
  includeCarrera?: boolean;
  label?: string;
}

export function ScopeFilterBar({
  lang,
  activeClient,
  records,
  scopeDim,
  scopeGroupId,
  onChangeScope,
  allowAll = true,
  allowAllInDimension = false,
  includeCarrera = false,
  label,
}: ScopeFilterBarProps) {
  const tabs = useMemo(
    () => getScopeDimensionTabs(activeClient, records, lang, { includeCarrera }),
    [activeClient, records, lang, includeCarrera]
  );

  const activeGroups = useMemo<AnalysisGroupItem[]>(() => {
    if (scopeDim === 'all') return [];
    return buildAnalysisGroups(activeClient, records, scopeDim, lang);
  }, [scopeDim, activeClient, records, lang]);

  const selectedGroup = useMemo(() => {
    if (scopeDim === 'all' || scopeGroupId === 'ALL') return null;
    return activeGroups.find((g) => g.id === scopeGroupId) || null;
  }, [scopeDim, scopeGroupId, activeGroups]);

  const handleSelectDimension = (nextDim: ScopeDimensionKey) => {
    if (nextDim === 'all') {
      onChangeScope('all', null);
      return;
    }
    const nextGroups = buildAnalysisGroups(activeClient, records, nextDim, lang);
    if (allowAllInDimension) {
      onChangeScope(nextDim, null);
    } else {
      onChangeScope(nextDim, nextGroups[0] || null);
    }
  };

  const activeDimMeta = tabs.find((t) => t.key === scopeDim);

  return (
    <div
      className="hud-panel"
      style={{
        marginBottom: '1.15rem',
        padding: '0.75rem 1rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.6rem',
      }}
    >
      {/* Row 1: Dimension Tabs + Scope Summary */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.6rem',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem' }}>
          <span
            className="font-mono-tech"
            style={{
              fontSize: '0.66rem',
              color: 'var(--text-muted)',
              marginRight: '0.25rem',
              letterSpacing: '0.06em',
            }}
          >
            {label || (lang === 'es' ? 'FILTRO SEGMENTO / COHORTE:' : 'SEGMENT / COHORT FILTER:')}
          </span>

          {allowAll && (
            <button
              type="button"
              className={`profile-btn ${scopeDim === 'all' ? 'active' : ''}`}
              style={{ padding: '0.36rem 0.72rem', fontSize: '0.69rem' }}
              onClick={() => handleSelectDimension('all')}
            >
              {lang === 'es' ? 'Base Completa (100%)' : 'Full Base (100%)'}
            </button>
          )}

          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={`profile-btn ${scopeDim === tab.key ? 'active' : ''}`}
              style={{ padding: '0.36rem 0.72rem', fontSize: '0.69rem' }}
              onClick={() => handleSelectDimension(tab.key as AnalysisDimensionKey)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span
          className="font-mono-tech"
          style={{
            fontSize: '0.66rem',
            color: selectedGroup ? 'var(--text-white)' : 'var(--text-silver)',
          }}
        >
          {selectedGroup
            ? `${selectedGroup.name} · ${selectedGroup.sharePct}% (N=${selectedGroup.usersCount.toLocaleString()} ${activeClient.monteCarlo.unitLabel}) · Ret ${selectedGroup.baseRetentionPct}%`
            : scopeDim !== 'all'
              ? `${activeDimMeta?.shortLabel || ''}: ${activeGroups.length} ${lang === 'es' ? 'grupos' : 'groups'} · N=${activeClient.activeUsers.toLocaleString()}`
              : `${lang === 'es' ? 'Base Total' : 'Full Base'} · N=${activeClient.activeUsers.toLocaleString()} ${activeClient.monteCarlo.unitLabel} · n=${records.length.toLocaleString()} · Ret ${activeClient.baseRetentionPct.toFixed(1)}%`}
        </span>
      </div>

      {/* Row 2: Specific Group Chips when a Segment or Cohort dimension is active */}
      {scopeDim !== 'all' && activeGroups.length > 0 && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '0.38rem',
            paddingTop: '0.45rem',
            borderTop: '1px solid var(--border-hairline)',
          }}
        >
          <span
            className="font-mono-tech"
            style={{ fontSize: '0.64rem', color: 'var(--text-muted)', marginRight: '0.2rem' }}
          >
            {allowAllInDimension
              ? lang === 'es'
                ? 'FOCO GRUPO:'
                : 'GROUP FOCUS:'
              : lang === 'es'
                ? 'AISLAR GRUPO:'
                : 'ISOLATE GROUP:'}
          </span>

          {allowAllInDimension && (
            <button
              type="button"
              className={`profile-btn ${!selectedGroup ? 'active' : ''}`}
              style={{ padding: '0.3rem 0.62rem', fontSize: '0.67rem' }}
              onClick={() => onChangeScope(scopeDim, null)}
            >
              {lang === 'es' ? `Todos (${activeGroups.length})` : `All (${activeGroups.length})`}
            </button>
          )}

          {activeGroups.map((g) => {
            const isSel = selectedGroup?.id === g.id;
            return (
              <button
                key={g.id}
                type="button"
                className={`profile-btn ${isSel ? 'active' : ''}`}
                style={{ padding: '0.3rem 0.62rem', fontSize: '0.67rem' }}
                onClick={() => onChangeScope(scopeDim, g)}
              >
                {g.name} ({g.sharePct}% · Ret {g.baseRetentionPct}%)
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
