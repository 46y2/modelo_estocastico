import { Maximize2, Minimize2, X } from 'lucide-react';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Language } from '../data/advisoryData';

interface ExpandableCardProps {
  lang: Language;
  title: ReactNode;
  badge?: ReactNode;
  className?: string;
  style?: CSSProperties;
  modalTitle?: string;
  children: ReactNode;
}

export function ExpandableCard({
  lang,
  title,
  badge,
  className = '',
  style,
  modalTitle,
  children,
}: ExpandableCardProps) {
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!expanded) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKey);

    // Trigger canvas charts inside expanded cards to re-measure and redraw sharply
    const raf = requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
    });

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
      cancelAnimationFrame(raf);
      requestAnimationFrame(() => {
        window.dispatchEvent(new Event('resize'));
      });
    };
  }, [expanded]);

  const expandBtn = (
    <button
      type="button"
      className="expand-card-btn"
      onClick={() => setExpanded(true)}
      title={lang === 'es' ? 'Ampliar vista en pantalla completa' : 'Expand card view'}
      aria-label={
        modalTitle
          ? `${lang === 'es' ? 'Ampliar' : 'Expand'} ${modalTitle}`
          : lang === 'es'
            ? 'Ampliar card'
            : 'Expand card'
      }
    >
      <Maximize2 size={12} />
      <span>{lang === 'es' ? 'Ampliar' : 'Expand'}</span>
    </button>
  );

  if (expanded) {
    return (
      <>
        <div
          className={`hud-panel ${className}`.trim()}
          style={{
            ...style,
            minHeight: '140px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderStyle: 'dashed',
            opacity: 0.65,
          }}
        >
          <button
            type="button"
            className="expand-card-btn"
            onClick={() => setExpanded(false)}
          >
            <Minimize2 size={13} />
            <span>
              {lang === 'es' ? 'Vista ampliada activa · Volver' : 'Expanded view active · Restore'}
            </span>
          </button>
        </div>

        {createPortal(
          <div
            className="expand-card-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={modalTitle || (lang === 'es' ? 'Vista ampliada' : 'Expanded view')}
            onClick={(e) => {
              if (e.target === e.currentTarget) setExpanded(false);
            }}
          >
            <div className="expand-card-modal">
              <div className="expand-card-modal-header">
                <div className="expand-card-modal-title">{title}</div>
                <div className="hud-title-right">
                  {badge && (
                    <span
                      className="font-mono-tech"
                      style={{
                        fontSize: '0.68rem',
                        color: 'var(--text-silver)',
                        letterSpacing: '0.07em',
                      }}
                    >
                      {badge}
                    </span>
                  )}
                  <button
                    type="button"
                    className="expand-card-btn"
                    onClick={() => setExpanded(false)}
                    aria-label={lang === 'es' ? 'Reducir vista' : 'Close expanded view'}
                  >
                    <X size={13} />
                    <span>{lang === 'es' ? 'Reducir (ESC)' : 'Close (ESC)'}</span>
                  </button>
                </div>
              </div>
              <div className="expand-card-modal-body">{children}</div>
            </div>
          </div>,
          document.body
        )}
      </>
    );
  }

  return (
    <div className={`hud-panel ${className}`.trim()} style={style}>
      <div className="hud-title">
        <span>{title}</span>
        <div className="hud-title-right">
          {badge && <span>{badge}</span>}
          {expandBtn}
        </div>
      </div>
      {children}
    </div>
  );
}
