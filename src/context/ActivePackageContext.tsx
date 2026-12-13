import { createContext, useContext } from 'react';
import type { ClientDatasetProfile, DataPackageSourceType, Language } from '../data/advisoryData';

export interface ActivePackageContextValue {
  activeClient: ClientDatasetProfile;
  recordCount: number;
  lang: Language;
  activePage: string;
  onOpenDataStudio?: () => void;
}

export const ActivePackageContext = createContext<ActivePackageContextValue | null>(null);

export function useActivePackage(): ActivePackageContextValue | null {
  return useContext(ActivePackageContext);
}

export interface ResolvedPackageBadgeInfo {
  displayName: string;
  versionTag?: string;
  sourceBadge: string;
  sourceType: DataPackageSourceType;
  isExternalUpload: boolean;
  recordCount: number;
  loadedShortTime?: string;
  tooltip: string;
}

function formatShortTimestamp(iso: string, lang: Language): string | undefined {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return undefined;
  return dt.toLocaleString(lang === 'es' ? 'es-CL' : 'en-US', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function getSourceLabel(sourceType: DataPackageSourceType, lang: Language): string {
  switch (sourceType) {
    case 'json_package':
      return 'JSON';
    case 'csv':
      return 'CSV';
    case 'pasted_csv':
      return lang === 'es' ? 'CSV PEGADO' : 'PASTED CSV';
    case 'synthetic':
      return lang === 'es' ? 'SINTÉTICO' : 'SYNTHETIC';
    case 'custom_client':
      return lang === 'es' ? 'CUSTOM' : 'CUSTOM';
    case 'preset':
    default:
      return 'BASE';
  }
}

export function resolveActivePackageInfo(
  client: ClientDatasetProfile,
  recordCount: number,
  lang: Language
): ResolvedPackageBadgeInfo {
  const shortClient = client.clientName.split('·')[0].split('—')[0].trim();
  const pkg = client.activePackage;

  if (pkg) {
    const sourceBadge = getSourceLabel(pkg.sourceType, lang);
    const isExternalUpload =
      pkg.sourceType === 'json_package' ||
      pkg.sourceType === 'csv' ||
      pkg.sourceType === 'pasted_csv';
    const loadedShortTime = formatShortTimestamp(pkg.loadedAt, lang);
    const fullTime = new Date(pkg.loadedAt);
    const fullTimeLabel = Number.isNaN(fullTime.getTime())
      ? ''
      : fullTime.toLocaleString(lang === 'es' ? 'es-CL' : 'en-US');

    const lines: string[] = [
      `${lang === 'es' ? 'Paquete activo' : 'Active package'}: ${pkg.name}${pkg.version ? ` (${pkg.version})` : ''}`,
      `${lang === 'es' ? 'Origen' : 'Source'}: ${sourceBadge}${pkg.fileName && pkg.fileName !== pkg.name ? ` · ${pkg.fileName}` : ''}`,
      `${lang === 'es' ? 'Población total' : 'Total population'}: N=${client.activeUsers.toLocaleString()} ${client.monteCarlo.unitLabel}`,
      `${lang === 'es' ? 'Muestra de calibración' : 'Calibration sample'}: n=${recordCount.toLocaleString()}`,
    ];
    if (fullTimeLabel) {
      lines.push(`${lang === 'es' ? 'Cargado' : 'Loaded'}: ${fullTimeLabel}`);
    }
    if (pkg.modules && pkg.modules.length > 0) {
      lines.push(`${lang === 'es' ? 'Módulos calibrados' : 'Calibrated modules'}: ${pkg.modules.join(', ')}`);
    }
    lines.push(client.dataSourceTag[lang]);

    return {
      displayName: pkg.name,
      versionTag: pkg.version,
      sourceBadge,
      sourceType: pkg.sourceType,
      isExternalUpload,
      recordCount,
      loadedShortTime,
      tooltip: lines.join('\n'),
    };
  }

  const defaultName =
    lang === 'es' ? `Base Demo · ${shortClient}` : `${shortClient} · Base Preset`;

  return {
    displayName: defaultName,
    sourceBadge: 'BASE',
    sourceType: 'preset',
    isExternalUpload: false,
    recordCount,
    tooltip: [
      `${lang === 'es' ? 'Paquete activo' : 'Active package'}: ${defaultName}`,
      `${lang === 'es' ? 'Origen' : 'Source'}: ${client.dataSourceTag[lang]}`,
      `${lang === 'es' ? 'Población total' : 'Total population'}: N=${client.activeUsers.toLocaleString()} ${client.monteCarlo.unitLabel}`,
      `${lang === 'es' ? 'Muestra de calibración' : 'Calibration sample'}: n=${recordCount.toLocaleString()}`,
    ].join('\n'),
  };
}
