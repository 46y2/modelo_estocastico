import type { User } from 'firebase/auth';
import { Check, RefreshCw, ShieldCheck, Trash2, UserPlus, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { SortableTh, TablePagination, useTablePagination, useTableSort } from './TablePagination';
import type { Language } from '../data/advisoryData';
import {
  SUPER_ADMIN_EMAIL,
  fetchAccessRequests,
  fetchAuthorizedUsers,
  removeAuthorizedUser,
  resolveAccessRequest,
  upsertAuthorizedUser,
  type AccessRequestRecord,
  type AuthorizedUserRecord,
  type UserRole,
} from '../firebase';

interface AccessControlModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  currentUser: User;
}

export function AccessControlModal({
  isOpen,
  onClose,
  lang,
  currentUser,
}: AccessControlModalProps) {
  const [users, setUsers] = useState<AuthorizedUserRecord[]>([]);
  const [requests, setRequests] = useState<AccessRequestRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<UserRole>('analyst');
  const usersSortAccessors = useMemo(
    () => ({
      user: (u: AuthorizedUserRecord) => `${u.displayName} ${u.email}`,
      role: (u: AuthorizedUserRecord) => u.role,
      active: (u: AuthorizedUserRecord) => u.active,
    }),
    []
  );
  const { sortedItems: sortedUsers, sort: usersSort } = useTableSort(
    users,
    usersSortAccessors,
    users.length
  );
  const usersPag = useTablePagination(
    sortedUsers,
    10,
    `${users.length}-${usersSort.key}-${usersSort.dir}`
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [authList, reqList] = await Promise.all([
        fetchAuthorizedUsers(),
        fetchAccessRequests(),
      ]);
      setUsers(authList);
      setRequests(reqList);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'es'
            ? 'No se pudieron cargar los accesos.'
            : 'Could not load access list.'
      );
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    if (isOpen) {
      void loadData();
    }
  }, [isOpen, loadData]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleInviteSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    setSaving(true);
    try {
      await upsertAuthorizedUser(currentUser, inviteEmail, inviteName, inviteRole, true);
      setFeedback(
        lang === 'es'
          ? `Correo ${inviteEmail.trim().toLowerCase()} autorizado como ${inviteRole}.`
          : `Authorized ${inviteEmail.trim().toLowerCase()} as ${inviteRole}.`
      );
      setInviteEmail('');
      setInviteName('');
      setInviteRole('analyst');
      await loadData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'es'
            ? 'Error al autorizar correo.'
            : 'Error authorizing email.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRoleChange = async (u: AuthorizedUserRecord, nextRole: UserRole) => {
    if (u.email.toLowerCase() === SUPER_ADMIN_EMAIL) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await upsertAuthorizedUser(currentUser, u.email, u.displayName, nextRole, u.active);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error updating role');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (u: AuthorizedUserRecord) => {
    if (u.email.toLowerCase() === SUPER_ADMIN_EMAIL) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await upsertAuthorizedUser(currentUser, u.email, u.displayName, u.role, !u.active);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error toggling status');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUser = async (u: AuthorizedUserRecord) => {
    if (
      u.email.toLowerCase() === SUPER_ADMIN_EMAIL ||
      u.email.toLowerCase() === (currentUser.email || '').toLowerCase()
    ) {
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      await removeAuthorizedUser(u.emailKey);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error removing user');
    } finally {
      setSaving(false);
    }
  };

  const handleResolveRequest = async (
    req: AccessRequestRecord,
    approve: boolean,
    role: UserRole = 'analyst'
  ) => {
    setSaving(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await resolveAccessRequest(currentUser, req, approve, role);
      setFeedback(
        approve
          ? lang === 'es'
            ? `Acceso aprobado para ${req.email} (${role}).`
            : `Approved ${req.email} as ${role}.`
          : lang === 'es'
            ? `Solicitud rechazada para ${req.email}.`
            : `Rejected request for ${req.email}.`
      );
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error resolving request');
    } finally {
      setSaving(false);
    }
  };

  const pendingRequests = requests.filter((r) => r.status === 'pending');

  const roleLabels: Record<UserRole, string> = {
    admin: lang === 'es' ? 'Administrador' : 'Admin',
    analyst: lang === 'es' ? 'Analista (Edición)' : 'Analyst (Edit)',
    viewer: lang === 'es' ? 'Lector (Solo lectura)' : 'Viewer (Read-only)',
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'es' ? 'Gestión de Accesos Google' : 'Google Access Control'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 250,
        background: 'rgba(5, 10, 14, 0.78)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.25rem',
      }}
    >
      <div
        className="hud-panel"
        style={{
          width: '100%',
          maxWidth: '880px',
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          padding: 0,
          overflow: 'hidden',
          boxShadow: 'var(--shadow-elevated)',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid var(--border-hairline)',
            background: 'var(--bg-panel)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <ShieldCheck size={20} style={{ color: 'var(--coral)' }} />
            <div>
              <div
                className="font-mono-tech"
                style={{
                  fontSize: '0.66rem',
                  letterSpacing: '0.12em',
                  color: 'var(--text-muted)',
                  textTransform: 'uppercase',
                }}
              >
                {lang === 'es' ? 'CONTROL DE IDENTIDAD GOOGLE' : 'GOOGLE IDENTITY CONTROL'}
              </div>
              <h2
                className="font-display"
                style={{ fontSize: '1.6rem', lineHeight: 1, color: 'var(--text-white)' }}
              >
                {lang === 'es' ? 'USUARIOS Y ACCESOS AUTORIZADOS' : 'AUTHORIZED USERS & ACCESS'}
              </h2>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              type="button"
              className="btn-outline"
              style={{ padding: '0.45rem 0.75rem', fontSize: '0.68rem' }}
              onClick={() => void loadData()}
              disabled={loading || saving}
            >
              <RefreshCw size={13} />
              <span>{lang === 'es' ? 'Actualizar' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              className="btn-outline"
              style={{ padding: '0.45rem 0.65rem' }}
              onClick={onClose}
              aria-label={lang === 'es' ? 'Cerrar' : 'Close'}
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div
          style={{
            padding: '1.35rem 1.5rem',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '1.35rem',
          }}
        >
          {/* Feedback / Errors */}
          {feedback && (
            <div
              style={{
                padding: '0.7rem 0.95rem',
                borderRadius: '8px',
                border: '1px solid var(--border-strong)',
                background: 'var(--bg-inset)',
                fontSize: '0.82rem',
                color: 'var(--text-white)',
              }}
            >
              {feedback}
            </div>
          )}

          {errorMsg && (
            <div
              style={{
                padding: '0.7rem 0.95rem',
                borderRadius: '8px',
                border: '1px solid rgba(255, 75, 62, 0.5)',
                background: 'var(--coral-soft)',
                fontSize: '0.82rem',
                color: 'var(--text-white)',
              }}
            >
              {errorMsg}
            </div>
          )}

          {/* Authorize new Google account form */}
          <form
            onSubmit={handleInviteSubmit}
            style={{
              background: 'var(--bg-inset)',
              border: '1px solid var(--border-hairline)',
              borderRadius: '10px',
              padding: '1.05rem 1.15rem',
            }}
          >
            <div
              className="font-mono-tech"
              style={{
                fontSize: '0.68rem',
                fontWeight: 700,
                letterSpacing: '0.09em',
                color: 'var(--text-silver)',
                marginBottom: '0.75rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
              }}
            >
              <UserPlus size={14} />
              <span>
                {lang === 'es'
                  ? 'AUTORIZAR NUEVO CORREO GOOGLE'
                  : 'AUTHORIZE NEW GOOGLE EMAIL'}
              </span>
            </div>

            <div className="access-invite-grid">
              <div className="form-field" style={{ marginBottom: 0 }}>
                <label htmlFor="invite-google-email">
                  {lang === 'es' ? 'Correo Google' : 'Google Email'}
                </label>
                <input
                  id="invite-google-email"
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="usuario@empresa.com"
                />
              </div>

              <div className="form-field" style={{ marginBottom: 0 }}>
                <label htmlFor="invite-google-name">
                  {lang === 'es' ? 'Nombre' : 'Display Name'}
                </label>
                <input
                  id="invite-google-name"
                  type="text"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder={lang === 'es' ? 'Nombre y apellido' : 'Full name'}
                />
              </div>

              <div className="form-field" style={{ marginBottom: 0 }}>
                <label htmlFor="invite-google-role">
                  {lang === 'es' ? 'Rol' : 'Role'}
                </label>
                <select
                  id="invite-google-role"
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as UserRole)}
                >
                  <option value="analyst">{roleLabels.analyst}</option>
                  <option value="viewer">{roleLabels.viewer}</option>
                  <option value="admin">{roleLabels.admin}</option>
                </select>
              </div>

              <button
                type="submit"
                className="btn-primary"
                disabled={saving}
                style={{ height: '39px', padding: '0 1rem' }}
              >
                {lang === 'es' ? 'Autorizar' : 'Authorize'}
              </button>
            </div>
          </form>

          {/* Pending Requests */}
          {pendingRequests.length > 0 && (
            <div>
              <div
                className="font-mono-tech"
                style={{
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  letterSpacing: '0.09em',
                  color: 'var(--coral)',
                  marginBottom: '0.6rem',
                }}
              >
                {lang === 'es'
                  ? `SOLICITUDES PENDIENTES (${pendingRequests.length})`
                  : `PENDING ACCESS REQUESTS (${pendingRequests.length})`}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                {pendingRequests.map((req) => (
                  <div
                    key={req.uid}
                    style={{
                      background: 'var(--bg-inset)',
                      border: '1px solid rgba(255, 75, 62, 0.45)',
                      borderRadius: '10px',
                      padding: '0.85rem 1rem',
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.75rem',
                    }}
                  >
                    <div style={{ minWidth: '220px', flex: 1 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-white)' }}>
                        {req.displayName}{' '}
                        <span
                          className="font-mono-tech"
                          style={{ fontWeight: 400, fontSize: '0.74rem', color: 'var(--text-silver)' }}
                        >
                          · {req.email}
                        </span>
                      </div>
                      {req.note && (
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                          “{req.note}”
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                      <button
                        type="button"
                        className="btn-outline"
                        style={{ padding: '0.38rem 0.7rem', fontSize: '0.66rem' }}
                        disabled={saving}
                        onClick={() => void handleResolveRequest(req, true, 'analyst')}
                      >
                        <Check size={12} />
                        <span>{lang === 'es' ? 'Aprobar Analista' : 'Approve Analyst'}</span>
                      </button>
                      <button
                        type="button"
                        className="btn-outline"
                        style={{ padding: '0.38rem 0.7rem', fontSize: '0.66rem' }}
                        disabled={saving}
                        onClick={() => void handleResolveRequest(req, true, 'viewer')}
                      >
                        <Check size={12} />
                        <span>{lang === 'es' ? 'Aprobar Lector' : 'Approve Viewer'}</span>
                      </button>
                      <button
                        type="button"
                        className="btn-outline"
                        style={{
                          padding: '0.38rem 0.7rem',
                          fontSize: '0.66rem',
                          borderColor: 'rgba(255, 75, 62, 0.5)',
                          color: 'var(--coral)',
                        }}
                        disabled={saving}
                        onClick={() => void handleResolveRequest(req, false)}
                      >
                        <X size={12} />
                        <span>{lang === 'es' ? 'Rechazar' : 'Reject'}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Authorized Users Table */}
          <div>
            <div
              className="font-mono-tech"
              style={{
                fontSize: '0.68rem',
                fontWeight: 700,
                letterSpacing: '0.09em',
                color: 'var(--text-silver)',
                marginBottom: '0.6rem',
              }}
            >
              {lang === 'es'
                ? `CUENTAS GOOGLE EN LISTA AUTORIZADA (${users.length})`
                : `AUTHORIZED GOOGLE ACCOUNTS (${users.length})`}
            </div>

            <div className="tech-table-wrap">
              <table className="tech-table">
                <thead>
                  <tr>
                    <SortableTh sortKey="user" sort={usersSort}>
                      {lang === 'es' ? 'Usuario / Correo' : 'User / Email'}
                    </SortableTh>
                    <SortableTh sortKey="role" sort={usersSort}>
                      {lang === 'es' ? 'Rol' : 'Role'}
                    </SortableTh>
                    <SortableTh sortKey="active" sort={usersSort}>
                      {lang === 'es' ? 'Estado' : 'Status'}
                    </SortableTh>
                    <th style={{ textAlign: 'right' }}>{lang === 'es' ? 'Acciones' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && users.length === 0 ? (
                    <tr>
                      <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                        {lang === 'es' ? 'Cargando usuarios…' : 'Loading users…'}
                      </td>
                    </tr>
                  ) : users.length === 0 ? (
                    <tr>
                      <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                        {lang === 'es'
                          ? 'No hay usuarios adicionales registrados todavía.'
                          : 'No additional users registered yet.'}
                      </td>
                    </tr>
                  ) : (
                    usersPag.pageItems.map((u) => {
                      const isSuper = u.email.toLowerCase() === SUPER_ADMIN_EMAIL;
                      const isSelf =
                        u.email.toLowerCase() === (currentUser.email || '').toLowerCase();
                      return (
                        <tr key={u.emailKey}>
                          <td>
                            <div style={{ fontWeight: 700, color: 'var(--text-white)' }}>
                              {u.displayName}{' '}
                              {isSuper && (
                                <span
                                  className="font-mono-tech"
                                  style={{
                                    marginLeft: '0.4rem',
                                    fontSize: '0.62rem',
                                    padding: '0.12rem 0.42rem',
                                    borderRadius: '4px',
                                    background: 'var(--slate-2)',
                                    border: '1px solid var(--border-strong)',
                                    color: 'var(--text-white)',
                                  }}
                                >
                                  SUPER ADMIN
                                </span>
                              )}
                            </div>
                            <div
                              className="font-mono-tech"
                              style={{ fontSize: '0.72rem', color: 'var(--text-silver)' }}
                            >
                              {u.email}
                            </div>
                          </td>
                          <td>
                            <select
                              className="quant-input"
                              style={{ width: 'auto', padding: '0.32rem 0.6rem', fontSize: '0.72rem' }}
                              value={u.role}
                              disabled={isSuper || saving}
                              onChange={(e) => void handleRoleChange(u, e.target.value as UserRole)}
                            >
                              <option value="admin">{roleLabels.admin}</option>
                              <option value="analyst">{roleLabels.analyst}</option>
                              <option value="viewer">{roleLabels.viewer}</option>
                            </select>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="profile-btn"
                              disabled={isSuper || saving}
                              onClick={() => void handleToggleActive(u)}
                              style={{
                                padding: '0.28rem 0.65rem',
                                fontSize: '0.66rem',
                                fontWeight: 700,
                                color: u.active ? 'var(--slate-6)' : 'var(--coral)',
                                borderColor: u.active
                                  ? 'var(--border-strong)'
                                  : 'rgba(255, 75, 62, 0.45)',
                              }}
                            >
                              {u.active
                                ? lang === 'es'
                                  ? 'ACTIVO'
                                  : 'ACTIVE'
                                : lang === 'es'
                                  ? 'SUSPENDIDO'
                                  : 'SUSPENDED'}
                            </button>
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              className="btn-outline"
                              style={{
                                padding: '0.32rem 0.55rem',
                                opacity: isSuper || isSelf ? 0.35 : 1,
                                cursor: isSuper || isSelf ? 'not-allowed' : 'pointer',
                              }}
                              disabled={isSuper || isSelf || saving}
                              onClick={() => void handleDeleteUser(u)}
                              title={lang === 'es' ? 'Eliminar acceso' : 'Revoke access'}
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              lang={lang}
              totalItems={usersPag.totalItems}
              page={usersPag.page}
              totalPages={usersPag.totalPages}
              pageSize={usersPag.pageSize}
              startIndex={usersPag.startIndex}
              endIndex={usersPag.endIndex}
              onPageChange={usersPag.setPage}
              onPageSizeChange={usersPag.setPageSize}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
