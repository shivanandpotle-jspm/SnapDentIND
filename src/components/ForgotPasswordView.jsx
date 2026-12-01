import { useState } from 'react';
import { Link } from 'react-router-dom';
import '../pages/Auth.css';

/**
 * Shared password recovery request view parameterized for Customer or Admin flows.
 */
export default function ForgotPasswordView({
  icon = 'lock_reset',
  title = 'Forgot Password',
  subtitle = 'Enter your registered email to receive a password reset link',
  placeholder = 'you@example.com',
  loginPath = '/login',
  loginLabel = 'Back to Sign In',
  onSubmitEmail,
  isAdmin = false,
}) {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Please enter your email address.');
      return;
    }

    setError('');
    setSuccessMsg('');
    setLoading(true);

    try {
      const data = await onSubmitEmail(trimmedEmail);
      setSuccessMsg(
        data?.message ||
        'If an account with that email exists, a password reset link has been sent. Please check your inbox (expires in 15 minutes).'
      );
    } catch (err) {
      setError(err.message || 'Unable to process your request. Please try again.');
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

        {error && <div className="auth-alert auth-alert--error">{error}</div>}
        {successMsg && (
          <div className="auth-alert auth-alert--success">
            {successMsg}
            <div style={{ marginTop: 6, fontWeight: 500 }}>
              The reset link is single-use and expires in 15 minutes.
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="auth-field-group">
            <label className="auth-label">Registered Email Address</label>
            <input
              type="email"
              className="auth-input"
              placeholder={placeholder}
              required
              value={email}
              onChange={e => setEmail(e.target.value)}
              disabled={loading}
            />
          </div>

          <div className="auth-field-group">
            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', height: 52 }}
              disabled={loading}
            >
              {loading ? 'Sending Reset Link...' : 'Send Reset Link'}
            </button>
          </div>
        </form>

        <p className="auth-footer-text">
          Remembered your password?{' '}
          <Link to={loginPath} className="auth-link">{loginLabel}</Link>
        </p>
      </div>
    </main>
  );
}
