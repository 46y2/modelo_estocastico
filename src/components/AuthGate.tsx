import type { User } from 'firebase/auth';
import { CheckCircle2, Clock, Loader2, LogOut, Moon, RefreshCw, ShieldAlert, Sun } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { Language, ThemeMode } from '../data/advisoryData';
import {
  signInWithGooglePopup,
  signOutGoogle,
  submitAccessRequest,
  type AccessRequestRecord,
  type AuthAccessStatus,
} from '../firebase';
import { OfficialLogo } from './OfficialLogo';

interface AuthGateProps {
  lang: Language;
  theme: ThemeMode;
  onSetLang: (lang: Language) => void;
  onSetTheme: (theme: ThemeMode) => void;
  authReady: boolean;
  user: User | null;
  accessStatus: AuthAccessStatus | null;
  onRequestSubmitted: (req: AccessRequestRecord) => void;
  onRefreshAccess: () => Promise<void>;
}

export function AuthGate({
  lang,
  theme,
  onSetLang,
  onSetTheme,
  authReady,
  user,
  accessStatus,
  onRequestSubmitted,
  onRefreshAccess,
}: AuthGateProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [submittingReq, setSubmittingReq] = useState(false);
  const [note, setNote] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [reqFeedback, setReqFeedback] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithGooglePopup();
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(
          lang === 'es'
            ? 'Ventana de acceso cerrada antes de completar la autenticación.'
            : 'Sign-in window closed before authentication completed.'
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          lang === 'es'
            ? 'El navegador bloqueó la ventana emergente de Google. Permite popups para continuar.'
            : 'Browser blocked the Google sign-in popup. Please allow popups to continue.'
        );
      } else {
        setAuthError(
          lang === 'es'
            ? 'No fue posible iniciar sesión con Google. Intenta nuevamente.'
            : 'Could not sign in with Google. Please try again.'
        );
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSendRequest = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setAuthError(null);
    setReqFeedback(null);
    setSubmittingReq(true);
    try {
      const record = await submitAccessRequest(user, note);
      onRequestSubmitted(record);
      setReqFeedback(
        lang === 'es'
          ? 'Solicitud enviada. Un administrador revisará y habilitará tu correo Google.'
          : 'Request submitted. An administrator will review and authorize your Google email.'
      );
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : lang === 'es'
            ? 'Error al enviar solicitud.'
            : 'Failed to submit request.'
      );
    } finally {
      setSubmittingReq(false);
    }
  };

  const handleRefresh = async () => {
    setAuthError(null);
    setRefreshing(true);
    try {
      await onRefreshAccess();
    } finally {
      setRefreshing(false);
    }
  };

  const pendingReq = accessStatus?.pendingRequest || null;

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        background: 'var(--bg-body-gradient)',
        position: 'relative',
      }}
    >
      {/* Top minimal header with brand & theme/lang switches */}
      <header
        style={{
          borderBottom: '1px solid var(--border-hairline)',
          background: 'var(--bg-nav)',
          backdropFilter: 'blur(14px)',
        }}
      >
        <div
          className="site-container"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            height: '70px',
            gap: '1rem',
          }}
        >
          <div className="brand-logo" style={{ cursor: 'default' }}>
            <OfficialLogo width={84} height={40} />
            <div className="brand-sub">STRATEGIC QUANTITATIVE ADVISORY</div>
          </div>

          <div className="nav-actions">
            <div className="segmented-toggle" role="group" aria-label="Theme Switcher">
              <button
                type="button"
                className={`segmented-btn ${theme === 'dark' ? 'active' : ''}`}
                onClick={() => onSetTheme('dark')}
              >
                <Moon size={13} />
                <span>{lang === 'es' ? 'Oscuro' : 'Dark'}</span>
              </button>
              <button
                type="button"
                className={`segmented-btn ${theme === 'light' ? 'active' : ''}`}
                onClick={() => onSetTheme('light')}
              >
                <Sun size={13} />
                <span>{lang === 'es' ? 'Claro' : 'Light'}</span>
              </button>
            </div>

            <div className="segmented-toggle" role="group" aria-label="Language Switcher">
              <button
                type="button"
                className={`segmented-btn ${lang === 'es' ? 'active' : ''}`}
                onClick={() => onSetLang('es')}
              >
                ES
              </button>
              <button
                type="button"
                className={`segmented-btn ${lang === 'en' ? 'active' : ''}`}
                onClick={() => onSetLang('en')}
              >
                EN
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Center Auth Card */}
      <main
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '2.5rem 1.25rem',
        }}
      >
        <div
          className="hud-panel"
          style={{
            maxWidth: '510px',
            width: '100%',
            padding: '2.15rem',
            boxShadow: 'var(--shadow-elevated)',
          }}
        >
          {!authReady ? (
            <div style={{ textAlign: 'center', padding: '1.5rem 0' }}>
              <Loader2
                size={28}
                className="animate-spin"
                style={{
                  color: 'var(--coral)',
                  margin: '0 auto 1rem',
                }}
              />
              <div
                className="font-mono-tech"
                style={{
                  fontSize: '0.74rem',
                  letterSpacing: '0.12em',
                  color: 'var(--text-silver)',
                }}
              >
                {lang === 'es' ? 'VERIFICANDO CREDENCIALES GOOGLE…' : 'VERIFYING GOOGLE CREDENTIALS…'}
              </div>
            </div>
          ) : !user ? (
            <div>
              <div className="eyebrow" style={{ marginBottom: '0.7rem' }}>
                {lang === 'es' ? 'ACCESO RESTRINGIDO · GOOGLE SSO' : 'RESTRICTED ACCESS · GOOGLE SSO'}
              </div>

              <h1
                className="font-display"
                style={{
                  fontSize: 'clamp(2rem, 4vw, 2.7rem)',
                  lineHeight: 0.96,
                  color: 'var(--text-white)',
                  marginBottom: '0.85rem',
                }}
              >
                {lang === 'es'
                  ? 'INGRESO AL WORKSPACE CUANTITATIVO'
                  : 'QUANTITATIVE WORKSPACE SIGN-IN'}
              </h1>

              <p
                style={{
                  fontSize: '0.9rem',
                  color: 'var(--text-silver)',
                  lineHeight: 1.58,
                  marginBottom: '1.5rem',
                }}
              >
                {lang === 'es'
                  ? 'Inicia sesión con tu cuenta Google autorizada para acceder a los modelos estocásticos, datos de clientes y simulaciones ejecutivas.'
                  : 'Sign in with your authorized Google account to access stochastic models, client datasets, and executive simulations.'}
              </p>

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={signingIn}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.75rem',
                  padding: '0.88rem 1.25rem',
                  borderRadius: '10px',
                  border: '1px solid var(--border-strong)',
                  background: theme === 'dark' ? '#F8FAFC' : '#0D161C',
                  color: theme === 'dark' ? '#0D161C' : '#FFFFFF',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  cursor: signingIn ? 'wait' : 'pointer',
                  transition: 'transform 0.16s ease, box-shadow 0.16s ease',
                  boxShadow: 'var(--shadow-card)',
                }}
              >
                {signingIn ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                )}
                <span>
                  {signingIn
                    ? lang === 'es'
                      ? 'Conectando con Google…'
                      : 'Connecting with Google…'
                    : lang === 'es'
                      ? 'Continuar con Google'
                      : 'Continue with Google'}
                </span>
              </button>

              {authError && (
                <div
                  style={{
                    marginTop: '1rem',
                    padding: '0.75rem 0.9rem',
                    borderRadius: '8px',
                    border: '1px solid rgba(255, 75, 62, 0.5)',
                    background: 'var(--coral-soft)',
                    color: 'var(--text-white)',
                    fontSize: '0.8rem',
                    lineHeight: 1.45,
                  }}
                >
                  {authError}
                </div>
              )}

              <div
                className="font-mono-tech"
                style={{
                  marginTop: '1.35rem',
                  paddingTop: '1rem',
                  borderTop: '1px solid var(--border-hairline)',
                  fontSize: '0.68rem',
                  color: 'var(--text-muted)',
                  letterSpacing: '0.06em',
                }}
              >
                {lang === 'es'
                  ? 'CONTROL DE ACCESO POR LISTA AUTORIZADA DE CORREOS GOOGLE'
                  : 'ALLOWLIST-GATED ACCESS BY AUTHORIZED GOOGLE EMAIL'}
              </div>
            </div>
          ) : (
            <div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.85rem',
                  paddingBottom: '1rem',
                  marginBottom: '1.1rem',
                  borderBottom: '1px solid var(--border-hairline)',
                }}
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || user.email || 'Google user'}
                    referrerPolicy="no-referrer"
                    style={{
                      width: '44px',
                      height: '44px',
                      borderRadius: '50%',
                      border: '1px solid var(--border-strong)',
                      objectFit: 'cover',
                    }}
                  />
                ) : (
                  <div
                    className="font-mono-tech"
                    style={{
                      width: '44px',
                      height: '44px',
                      borderRadius: '50%',
                      background: 'var(--slate-2)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 700,
                      color: 'var(--text-white)',
                    }}
                  >
                    {(user.email || 'U')[0].toUpperCase()}
                  </div>
                )}

                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontWeight: 700,
                      fontSize: '0.94rem',
                      color: 'var(--text-white)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {user.displayName || user.email}
                  </div>
                  <div
                    className="font-mono-tech"
                    style={{
                      fontSize: '0.72rem',
                      color: 'var(--text-silver)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {user.email}
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.55rem',
                  marginBottom: '0.75rem',
                  color:
                    pendingReq?.status === 'rejected'
                      ? 'var(--coral)'
                      : 'var(--slate-6)',
                }}
              >
                {pendingReq?.status === 'pending' ? (
                  <Clock size={18} />
                ) : (
                  <ShieldAlert size={18} />
                )}
                <span
                  className="font-mono-tech"
                  style={{ fontSize: '0.74rem', fontWeight: 700, letterSpacing: '0.08em' }}
                >
                  {pendingReq?.status === 'pending'
                    ? lang === 'es'
                      ? 'SOLICITUD DE ACCESO PENDIENTE'
                      : 'ACCESS REQUEST PENDING'
                    : pendingReq?.status === 'rejected'
                      ? lang === 'es'
                        ? 'ACCESO NO APROBADO'
                        : 'ACCESS NOT APPROVED'
                      : lang === 'es'
                        ? 'CUENTA SIN AUTORIZACIÓN ACTIVA'
                        : 'ACCOUNT PENDING AUTHORIZATION'}
                </span>
              </div>

              <p
                style={{
                  fontSize: '0.86rem',
                  color: 'var(--text-silver)',
                  lineHeight: 1.55,
                  marginBottom: '1.2rem',
                }}
              >
                {lang === 'es'
                  ? 'Tu cuenta Google se autenticó correctamente, pero aún no figura habilitada en la lista de acceso del sistema. Solicita habilitación al administrador.'
                  : 'Your Google account is signed in, but is not yet enabled on the workspace allowlist. Request authorization from an administrator.'}
              </p>

              <form onSubmit={handleSendRequest}>
                <div className="form-field" style={{ marginBottom: '0.85rem' }}>
                  <label htmlFor="access-request-note">
                    {lang === 'es'
                      ? 'Nota para el administrador (cargo / motivo)'
                      : 'Note for administrator (role / reason)'}
                  </label>
                  <input
                    id="access-request-note"
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    maxLength={300}
                    placeholder={
                      lang === 'es'
                        ? 'Ej. Director Comercial · Revisión modelos Q4'
                        : 'e.g. Commercial Director · Q4 model review'
                    }
                  />
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
                  <button type="submit" className="btn-primary" disabled={submittingReq}>
                    <CheckCircle2 size={14} />
                    <span>
                      {submittingReq
                        ? lang === 'es'
                          ? 'Enviando…'
                          : 'Sending…'
                        : pendingReq
                          ? lang === 'es'
                            ? 'Actualizar Solicitud'
                            : 'Update Request'
                          : lang === 'es'
                            ? 'Solicitar Acceso'
                            : 'Request Access'}
                    </span>
                  </button>

                  <button
                    type="button"
                    className="btn-outline"
                    onClick={handleRefresh}
                    disabled={refreshing}
                  >
                    <RefreshCw size={14} />
                    <span>{lang === 'es' ? 'Verificar' : 'Check Again'}</span>
                  </button>

                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => void signOutGoogle()}
                  >
                    <LogOut size={14} />
                    <span>{lang === 'es' ? 'Cambiar Cuenta' : 'Switch Account'}</span>
                  </button>
                </div>
              </form>

              {reqFeedback && (
                <div
                  style={{
                    marginTop: '1rem',
                    padding: '0.75rem 0.9rem',
                    borderRadius: '8px',
                    border: '1px solid var(--border-strong)',
                    background: 'var(--bg-inset)',
                    color: 'var(--text-white)',
                    fontSize: '0.8rem',
                    lineHeight: 1.45,
                  }}
                >
                  {reqFeedback}
                </div>
              )}

              {authError && (
                <div
                  style={{
                    marginTop: '1rem',
                    padding: '0.75rem 0.9rem',
                    borderRadius: '8px',
                    border: '1px solid rgba(255, 75, 62, 0.5)',
                    background: 'var(--coral-soft)',
                    color: 'var(--text-white)',
                    fontSize: '0.8rem',
                    lineHeight: 1.45,
                  }}
                >
                  {authError}
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      <footer
        style={{
          borderTop: '1px solid var(--border-hairline)',
          padding: '1.1rem 0',
          background: 'var(--bg-footer)',
        }}
      >
        <div
          className="site-container font-mono-tech"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem',
            fontSize: '0.7rem',
            color: 'var(--text-muted)',
          }}
        >
          <span>© 2026 46 &amp; 2 STRATEGIC ADVISORY LLC</span>
          <span>GOOGLE WORKSPACE IDENTITY GATE</span>
        </div>
      </footer>
    </div>
  );
}
