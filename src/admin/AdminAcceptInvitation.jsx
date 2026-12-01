import { useState, useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { validateAdminInvitation, acceptAdminInvitation } from '../api/admin';
import '../pages/Auth.css';

export default function AdminAcceptInvitation() {
  const { token } = useParams();
  const navigate = useNavigate();

  const [checking, setChecking] = useState(true);
  const [inviteInfo, setInviteInfo] = useState(null);
  const [invalidReason, setInvalidReason] = useState('');

  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (!token) {
      setInvalidReason('Missing invitation token.');
      setChecking(false);
      return;
    }

    validateAdminInvitation(token)
      .then((res) => {
        if (res?.invitation) {
          setInviteInfo(res.invitation);
          setName(res.invitation.name || '');
        } else {
          setInvalidReason('Invalid or expired invitation.');
        }
      })
      .catch((err) => {
        setInvalidReason(err.message || 'This invitation link is invalid, expired, revoked, or already used.');
      })
      .finally(() => setChecking(false));
  }, [token]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    setError('');

    if (!name.trim()) {
      setError('Full name is required.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await acceptAdminInvitation(token, {
        name: name.trim(),
        password,
        confirmPassword,
      });
      setSuccessMsg(res.message || 'Administrator account activated! Redirecting to login...');
      setTimeout(() => navigate('/admin/login', { replace: true }), 1800);
    } catch (err) {
      setError(err.message || 'Failed to accept invitation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-page" style={{ minHeight: '100vh' }}>
      <div className="auth-card">
        <div className="auth-header">
          <span className="material-symbols-outlined" style={{ fontSize: 48, color: 'var(--primary)', marginBottom: 8 }}>
            verified_user
          </span>
          <h1 className="auth-title">Accept Admin Invitation</h1>
          <p className="auth-subtitle">Complete your SnapDent India administrator registration</p>
        </div>

        {checking ? (
          <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--on-surface-variant)' }}>
            Validating invitation link...
          </div>
        ) : invalidReason ? (
          <div>
            <div className="auth-alert auth-alert--error">{invalidReason}</div>
            <Link
              to="/admin/login"
              className="btn btn-primary"
              style={{ width: '100%', height: 50, display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}
            >
              Go to Admin Login
            </Link>
          </div>
        ) : successMsg ? (
          <div className="auth-alert auth-alert--success">
            {successMsg}
            <div style={{ marginTop: 8 }}>
              <Link to="/admin/login" className="auth-link" style={{ marginLeft: 0 }}>
                Sign In Now &rarr;
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div style={{
              marginBottom: 20,
              padding: '12px 14px',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 10,
              fontSize: 13,
            }}>
              <div>
                <strong>Assigned Role:</strong>{' '}
                <span style={{ color: '#1A3673', fontWeight: 700 }}>{inviteInfo?.roleLabel}</span>
              </div>
              {inviteInfo?.expiresAt && (
                <div style={{ color: '#64748b', marginTop: 4, fontSize: 12 }}>
                  Link valid until {new Date(inviteInfo.expiresAt).toLocaleString('en-IN')}
                </div>
              )}
            </div>

            {error && <div className="auth-alert auth-alert--error">{error}</div>}

            <form onSubmit={handleSubmit} className="auth-form">
              <div className="auth-field-group">
                <label className="auth-label">Full Name</label>
                <input
                  type="text"
                  className="auth-input"
                  placeholder="Enter your full name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={submitting}
                />
              </div>

              <div className="auth-field-group">
                <label className="auth-label">Email Address</label>
                <input
                  type="email"
                  className="auth-input"
                  value={inviteInfo?.email || ''}
                  readOnly
                  disabled
                  style={{ background: '#f1f5f9', cursor: 'not-allowed', color: '#475569' }}
                />
              </div>

              <div className="auth-field-group">
                <label className="auth-label">Password</label>
                <div className="auth-input-wrap">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="auth-input"
                    placeholder="Create password (min. 6 characters)"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={submitting}
                  />
                  <button
                    type="button"
                    className="auth-password-toggle"
                    onClick={() => setShowPassword((p) => !p)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                      {showPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="auth-field-group">
                <label className="auth-label">Confirm Password</label>
                <div className="auth-input-wrap">
                  <input
                    type={showConfirm ? 'text' : 'password'}
                    className="auth-input"
                    placeholder="Confirm password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    disabled={submitting}
                  />
                  <button
                    type="button"
                    className="auth-password-toggle"
                    onClick={() => setShowConfirm((p) => !p)}
                    aria-label={showConfirm ? 'Hide password' : 'Show password'}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                      {showConfirm ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="auth-field-group">
                <button type="submit" className="btn btn-primary" style={{ width: '100%', height: 52 }} disabled={submitting}>
                  {submitting ? 'Activating Account...' : 'Activate Administrator Account'}
                </button>
              </div>
            </form>
          </>
        )}

        <p className="auth-footer-text">
          <Link to="/admin/login" className="auth-link">&larr; Back to Admin Login</Link>
        </p>
      </div>
    </main>
  );
}
