import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getAdminSetupStatus, setupInitialAdmin } from '../api/auth';
import '../pages/Auth.css';

export default function AdminSetup() {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [setupAvailable, setSetupAvailable] = useState(false);
  const [adminExists, setAdminExists] = useState(false);

  const [form, setForm] = useState({
    setupSecret: '',
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [showSecret, setShowSecret] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    getAdminSetupStatus()
      .then(res => {
        setSetupAvailable(Boolean(res?.setupAvailable));
        setAdminExists(Boolean(res?.adminExists));
      })
      .catch(() => {
        setSetupAvailable(false);
      })
      .finally(() => setChecking(false));
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    setError('');

    if (!form.setupSecret.trim()) {
      setError('Setup secret key is required.');
      return;
    }
    if (form.password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const data = await setupInitialAdmin({
        setupSecret: form.setupSecret,
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        confirmPassword: form.confirmPassword,
      });
      setSuccessMsg(data?.message || 'Admin account created! Redirecting to Admin Login...');
      setTimeout(() => navigate('/admin/login', { replace: true }), 1800);
    } catch (err) {
      setError(err.message || 'Initial admin setup failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page" style={{ minHeight: '100vh' }}>
      <div className="auth-card">
        <div className="auth-header">
          <span className="material-symbols-outlined" style={{ fontSize: 48, color: 'var(--primary)', marginBottom: 8 }}>
            shield_person
          </span>
          <h1 className="auth-title">Initial Admin Setup</h1>
          <p className="auth-subtitle">One-time administrator registration</p>
        </div>

        {checking ? (
          <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--on-surface-variant)' }}>
            Checking setup status...
          </div>
        ) : !setupAvailable ? (
          <div>
            <div className="auth-alert auth-alert--warning">
              {adminExists
                ? 'Initial administrator setup has already been completed and is permanently disabled.'
                : 'Initial administrator setup is disabled on this server (missing server setup secret configuration).'}
            </div>
            <Link
              to="/admin/login"
              className="btn btn-primary"
              style={{ width: '100%', height: 50, display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}
            >
              Go to Admin Login
            </Link>
          </div>
        ) : (
          <>
            {error && <div className="auth-alert auth-alert--error">{error}</div>}
            {successMsg && <div className="auth-alert auth-alert--success">{successMsg}</div>}

            {!successMsg && (
              <form onSubmit={handleSubmit} className="auth-form">
                <div className="auth-field-group">
                  <label className="auth-label">Server Setup Secret</label>
                  <div className="auth-input-wrap">
                    <input
                      type={showSecret ? 'text' : 'password'}
                      className="auth-input"
                      placeholder="Enter ADMIN_SETUP_SECRET"
                      required
                      value={form.setupSecret}
                      onChange={e => setForm({ ...form, setupSecret: e.target.value })}
                      disabled={loading}
                    />
                    <button
                      type="button"
                      className="auth-password-toggle"
                      onClick={() => setShowSecret(s => !s)}
                      aria-label={showSecret ? 'Hide secret' : 'Show secret'}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                        {showSecret ? 'visibility_off' : 'visibility'}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="auth-field-group">
                  <label className="auth-label">Full Name</label>
                  <input
                    type="text"
                    className="auth-input"
                    placeholder="Administrator Name"
                    required
                    value={form.name}
                    onChange={e => setForm({ ...form, name: e.target.value })}
                    disabled={loading}
                  />
                </div>

                <div className="auth-field-group">
                  <label className="auth-label">Email Address</label>
                  <input
                    type="email"
                    className="auth-input"
                    placeholder="admin@snapdent.in"
                    required
                    value={form.email}
                    onChange={e => setForm({ ...form, email: e.target.value })}
                    disabled={loading}
                  />
                </div>

                <div className="auth-field-group">
                  <label className="auth-label">Password</label>
                  <div className="auth-input-wrap">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      className="auth-input"
                      placeholder="Create a password (min. 6 characters)"
                      required
                      minLength={6}
                      value={form.password}
                      onChange={e => setForm({ ...form, password: e.target.value })}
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
                  <label className="auth-label">Confirm Password</label>
                  <div className="auth-input-wrap">
                    <input
                      type={showConfirm ? 'text' : 'password'}
                      className="auth-input"
                      placeholder="Confirm password"
                      required
                      value={form.confirmPassword}
                      onChange={e => setForm({ ...form, confirmPassword: e.target.value })}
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
                    {loading ? 'Initializing Admin...' : 'Initialize Admin Account'}
                  </button>
                </div>
              </form>
            )}
          </>
        )}

        <p className="auth-footer-text">
          <Link to="/admin/login" className="auth-link">&larr; Back to Admin Login</Link>
        </p>
      </div>
    </main>
  );
}
