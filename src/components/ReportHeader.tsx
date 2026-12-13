import { Database, PackageCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { resolveActivePackageInfo, useActivePackage } from '../context/ActivePackageContext';

interface ReportHeaderProps {
  eyebrow: string;
  title: string;
  description: string;
  actions?: ReactNode;
}

export function ReportHeader({ eyebrow, title, description, actions }: ReportHeaderProps) {
  const pkgCtx = useActivePackage();
  const pkgInfo = pkgCtx
    ? resolveActivePackageInfo(pkgCtx.activeClient, pkgCtx.recordCount, pkgCtx.lang)
    : null;
  const canJumpToData = Boolean(pkgCtx && pkgCtx.activePage !== 'data' && pkgCtx.onOpenDataStudio);

  const badgeInner = pkgInfo && pkgCtx ? (
    <>
      <span
        className={`data-package-dot ${pkgInfo.isExternalUpload ? 'uploaded' : 'base'}`}
        aria-hidden="true"
      />
      {pkgInfo.isExternalUpload ? (
        <PackageCheck size={13} className="data-package-icon uploaded" aria-hidden="true" />
      ) : (
        <Database size={13} className="data-package-icon" aria-hidden="true" />
      )}
      <span className="data-package-kicker">
        {pkgCtx.lang === 'es' ? 'PAQUETE:' : 'PACKAGE:'}
      </span>
      <span className="data-package-name">{pkgInfo.displayName}</span>
      {pkgInfo.versionTag && <span className="data-package-tag">{pkgInfo.versionTag}</span>}
      <span className="data-package-tag muted">{pkgInfo.sourceBadge}</span>
      <span className="data-package-meta">
        N={pkgCtx.activeClient.activeUsers.toLocaleString()} · n={pkgInfo.recordCount.toLocaleString()}
        {pkgInfo.loadedShortTime ? ` · ${pkgInfo.loadedShortTime}` : ''}
      </span>
    </>
  ) : null;

  const fullTooltip = pkgInfo && pkgCtx
    ? canJumpToData
      ? `${pkgInfo.tooltip}\n${pkgCtx.lang === 'es' ? 'Clic para gestionar en Datos Clientes' : 'Click to manage in Clients & Data'}`
      : pkgInfo.tooltip
    : undefined;

  return (
    <div className="hud-panel report-header">
      <div>
        <div className="report-header-eyebrow">{eyebrow}</div>
        <h1 className="report-header-title">{title}</h1>
        <p className="report-header-desc">{description}</p>
      </div>
      {(actions || badgeInner) && (
        <div className="report-header-actions">
          {actions}
          {badgeInner &&
            (canJumpToData ? (
              <button
                type="button"
                className={`data-package-badge interactive ${pkgInfo?.isExternalUpload ? 'uploaded' : ''}`}
                title={fullTooltip}
                onClick={pkgCtx?.onOpenDataStudio}
              >
                {badgeInner}
              </button>
            ) : (
              <div
                role="status"
                className={`data-package-badge ${pkgInfo?.isExternalUpload ? 'uploaded' : ''}`}
                title={fullTooltip}
              >
                {badgeInner}
              </div>
            ))}
        </div>
      )}
    </div>
  );
}
