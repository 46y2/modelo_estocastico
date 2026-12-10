import type { ReactNode } from 'react';

interface ReportHeaderProps {
  eyebrow: string;
  title: string;
  description: string;
  actions?: ReactNode;
}

export function ReportHeader({ eyebrow, title, description, actions }: ReportHeaderProps) {
  return (
    <div className="hud-panel report-header">
      <div>
        <div className="report-header-eyebrow">{eyebrow}</div>
        <h1 className="report-header-title">{title}</h1>
        <p className="report-header-desc">{description}</p>
      </div>
      {actions && <div className="report-header-actions">{actions}</div>}
    </div>
  );
}
