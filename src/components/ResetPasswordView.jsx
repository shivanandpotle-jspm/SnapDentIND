import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import '../pages/Auth.css';

/**
 * Shared password reset view parameterized for Customer or Admin flows.
 */
export default function ResetPasswordView({
  icon = 'key',
  title = 'Reset Password',
  subtitle = 'Choose a strong new password for your account',
  loginPath = '/login',
  loginLabel = 'Sign In',
  forgotPath = '/forgot-password',
  onResetSubmit,
  isAdmin = false,
}) {
  const { token } = useParams();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [tokenExpiredOrInvalid, setTokenExpiredOrInvalid] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    setError('');

    if (!token) {
      setTokenExpiredOrInvalid(true);
      setError('Missing reset token. Please request a new password reset link.');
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

    setLoading(true);
    try {
      const data = await onResetSubmit(token, password, confirmPassword);
      setSuccessMsg(data?.message || 'Password updated successfully! Redirecting to login...');
      setTimeout(() => navigate(loginPath, { replace: true }), 1800);
    } catch (err) {
      const msg = err.message || 'Invalid or expired reset link.';
      setError(msg);
      if (msg.toLowerCase().includes('token') || msg.toLowerCase().includes('expired') || msg.toLowerCase().includes('invalid')) {
        setTokenExpiredOrInvalid(true);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page" style={isAdmin ? { minHeight: '100vh' } : undefined}>
      <div className="auth-card">
        <div className="auth-header">
          <span className="material-symbols-outlined" style={{ fontSize: 46, color: 'var(--primary)', marginBottom: 8 }}>
            {icon}
          </span>
          <h1 className="auth-title">{title}</h1>
          <p className="auth-subtitle">{subtitle}</p>
        </div>

        {error && (
          <div className="auth-alert auth-alert--error">
            {error}
            {tokenExpiredOrInvalid && (
              <div style={{ marginTop: 8 }}>
                <Link to={forgotPath} className="auth-link" style={{ marginLeft: 0 }}>
                  Request a new reset link &rarr;
                </Link>
              </div>
            )}
          </div>
        )}

        {successMsg && (
          <div className="auth-alert auth-alert--success">
            {successMsg}
            <div style={{ marginTop: 8 }}>
              <Link to={loginPath} className="auth-link" style={{ marginLeft: 0 }}>
                Go to {loginLabel} &rarr;
              </Link>
            </div>
          </div>
        )}

        {!successMsg && (
          <form onSubmit={handleSubmit} className="auth-form">
            <div className="auth-field-group">
              <label className="auth-label">New Password</label>
              <div className="auth-input-wrap">
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="auth-input"
                  placeholder="Enter new password (min. 6 characters)"
                  required
                  minLength={6}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  disabled={loading}
                />
                <button
                  type="button"
                  className="auth-password-toggle"
                  onClick={() => setShowPassword(p => !p)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>

            <div className="auth-field-group">
              <label className="auth-label">Confirm New Password</label>
              <div className="auth-input-wrap">
                <input
                  type={showConfirm ? 'text' : 'password'}
                  className="auth-input"
                  placeholder="Confirm new password"
                  required
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  disabled={loading}
                />
                <button
                  type="button"
                  className="auth-password-toggle"
                  onClick={() => setShowConfirm(p => !p)}
                  aria-label={showConfirm ? 'Hide password' : 'Show password'}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                    {showConfirm ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>

            <div className="auth-field-group">
              <button
                type="submit"
                className="btn btn-primary"
                style={{ width: '100%', height: 52 }}
                disabled={loading}
              >
                {loading ? 'Updating Password...' : 'Update Password'}
              </button>
            </div>
          </form>
        )}

        <p className="auth-footer-text">
          <Link to={loginPath} className="auth-link">&larr; Back to {loginLabel}</Link>
        </p>
      </div>
    </main>
  );
}
