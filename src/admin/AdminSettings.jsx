import { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useStore, updateStore } from '../store';
import { useAuth } from '../context/AuthContext';
import { getSuperAdminStatus, getSettings, updateSettings } from '../api/admin';
import AdminManagementTab from './AdminManagementTab';

const TABS = [
  { id: 'general', label: 'General', icon: 'storefront' },
  { id: 'payment', label: 'Payment Gateways', icon: 'payments', perm: 'payment:manage' },
  { id: 'shipping', label: 'Shipping Methods', icon: 'local_shipping' },
  { id: 'notifications', label: 'Notifications', icon: 'notifications' },
  { id: 'admins', label: 'Admin Management', icon: 'manage_accounts', superAdminOrBootstrap: true },
];

export default function AdminSettings() {
  const store = useStore();
  const { user, isSuperAdmin, hasPermission } = useAuth();
  const [activeTab, setActiveTab] = useState('general');
  const [toast, setToast] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [bootstrapInfo, setBootstrapInfo] = useState({ checked: false, superAdminExists: true, secretConfigured: false });

  useEffect(() => {
    if (isSuperAdmin) {
      setBootstrapInfo({ checked: true, superAdminExists: true, secretConfigured: true });
      return;
    }
    if (user?.role === 'admin' && (!user?.adminRole || user?.adminRole === 'admin')) {
      getSuperAdminStatus()
        .then((res) => {
          setBootstrapInfo({
            checked: true,
            superAdminExists: Boolean(res?.superAdminExists),
            secretConfigured: Boolean(res?.secretConfigured),
          });
        })
        .catch(() => {
          setBootstrapInfo({ checked: true, superAdminExists: true, secretConfigured: false });
        });
    }
  }, [user, isSuperAdmin]);

  const showToast = useCallback((msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3200);
  }, []);

  const [settings, setSettings] = useState({
    storeName: 'SnapDent India',
    contactEmail: 'snapdentsindia@gmail.com',
    contactPhone: '+91 98906 53597',
    currency: 'INR',
    lowStockThreshold: 10,
    taxRate: 18,
    gstin: '27AAAFJ2952L1Z7',
    razorpayEnabled: true,
    codEnabled: true,
    razorpayLabel: 'Card / UPI / Net Banking (Razorpay)',
    customerPaysGatewayFee: true,
    gatewayFeePercent: 2.36,
    freeShippingThreshold: 500,
    flatShippingFee: 50,
    deliveryWindow: '3-5 Business Days',
    dispatchCutoff: '2:00 PM IST (Mon-Sat)',
    orderEmailAlerts: true,
    adminOrderAlerts: true,
    lowStockAlerts: true,
    vendorAlertEmails: true,
    ...store.settings,
  });

  useEffect(() => {
    setSettings(prev => ({ ...prev, ...store.settings }));
  }, [store.settings]);

  useEffect(() => {
    if (isSuperAdmin || hasPermission('settings:manage') || hasPermission('payment:manage')) {
      getSettings()
        .then((res) => {
          if (res?.settings) {
            setSettings((prev) => ({ ...prev, ...res.settings }));
            updateStore('settings', res.settings);
          }
        })
        .catch(() => {});
    }
  }, [isSuperAdmin, hasPermission]);

  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const res = await updateSettings(settings);
      const next = res?.settings || settings;
      setSettings((prev) => ({ ...prev, ...next }));
      updateStore('settings', next);
      updateStore('paymentConfig', {
        customerPaysGatewayFee: next.customerPaysGatewayFee !== false,
        gatewayFeePercent: Number(next.gatewayFeePercent ?? 2.36),
        razorpayEnabled: next.razorpayEnabled !== false,
        codEnabled: next.codEnabled !== false,
        razorpayLabel: next.razorpayLabel || 'Card / UPI / Net Banking (Razorpay)',
        freeShippingThreshold: Number(next.freeShippingThreshold ?? 500),
        flatShippingFee: Number(next.flatShippingFee ?? 50),
      });
      showToast('Settings saved successfully!', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to save settings', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <div className="admin-page-header">
        <div>
          <h1>Settings</h1>
          <p>Configure platform preferences, store rules, and administrators</p>
        </div>
        {activeTab !== 'admins' && (
          <button className="admin-btn admin-btn--primary" onClick={handleSave} disabled={isSaving}>
            <span className="material-symbols-outlined">save</span>
            {isSaving ? 'Saving...' : 'Save Settings'}
          </button>
        )}
      </div>

      <div className="admin-tabs">
        {TABS.filter((t) => {
          if (t.superAdminOrBootstrap) {
            return isSuperAdmin || (bootstrapInfo.checked && !bootstrapInfo.superAdminExists);
          }
          if (t.perm && !isSuperAdmin && !hasPermission(t.perm)) return false;
          return true;
        }).map(tab => (
          <button
            key={tab.id}
            type="button"
            className={`admin-tab ${activeTab === tab.id ? 'admin-tab--active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 17 }}>{tab.icon}</span>
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'general' && (
        <>
          <div className="admin-form-card animate-fade-in-up">
            <h3>Store Information</h3>
            <div className="admin-form-row">
              <div className="admin-form-group">
                <label className="admin-form-label">Store Name</label>
                <input
                  type="text"
                  className="admin-form-input"
                  value={settings.storeName || ''}
                  onChange={e => setSettings({ ...settings, storeName: e.target.value })}
                />
              </div>
              <div className="admin-form-group">
                <label className="admin-form-label">Contact Email</label>
                <input
                  type="email"
                  className="admin-form-input"
                  value={settings.contactEmail || settings.email || ''}
                  onChange={e => setSettings({ ...settings, contactEmail: e.target.value })}
                />
              </div>
            </div>
            <div className="admin-form-row">
              <div className="admin-form-group">
                <label className="admin-form-label">Phone Number</label>
                <input
                  type="text"
                  className="admin-form-input"
                  value={settings.contactPhone || settings.phone || ''}
                  onChange={e => setSettings({ ...settings, contactPhone: e.target.value })}
                />
              </div>
              <div className="admin-form-group">
                <label className="admin-form-label">Currency</label>
                <select
                  className="admin-form-select"
                  value={settings.currency || 'INR'}
                  onChange={e => setSettings({ ...settings, currency: e.target.value })}
                >
                  <option value="INR">INR (₹)</option>
                </select>
              </div>
            </div>
            <div className="admin-form-row">
              <div className="admin-form-group">
                <label className="admin-form-label">Low Stock Threshold (Alert limit)</label>
                <input
                  type="number"
                  min={1}
                  className="admin-form-input"
                  value={settings.lowStockThreshold ?? 10}
                  onChange={e => setSettings({ ...settings, lowStockThreshold: Number(e.target.value) || 0 })}
                />
              </div>
            </div>
          </div>

          <div className="admin-form-card animate-fade-in-up">
            <h3>Tax &amp; Legal</h3>
            <div className="admin-form-row">
              <div className="admin-form-group">
                <label className="admin-form-label">Default GST Rate (%)</label>
                <input
                  type="number"
                  min={0}
                  max={28}
                  className="admin-form-input"
                  value={settings.taxRate ?? settings.gstRate ?? 18}
                  onChange={e => setSettings({ ...settings, taxRate: Number(e.target.value) || 0 })}
                />
              </div>
              <div className="admin-form-group">
                <label className="admin-form-label">Company GSTIN</label>
                <input
                  type="text"
                  className="admin-form-input"
                  value={settings.gstin || ''}
                  onChange={e => setSettings({ ...settings, gstin: e.target.value.toUpperCase() })}
                />
              </div>
            </div>
          </div>
        </>
      )}

      {activeTab === 'payment' && (
        <div className="admin-form-card animate-fade-in-up">
          <h3>Payment Gateways</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 14, borderBottom: '1px solid var(--admin-border-light)' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 15 }}>Razorpay Online Checkout</div>
                <div style={{ fontSize: 13, color: '#64748b' }}>Accept Credit/Debit Cards, UPI, and Net Banking via Razorpay</div>
              </div>
              <button
                type="button"
                className={`admin-toggle ${settings.razorpayEnabled ? 'admin-toggle--on' : ''}`}
                onClick={() => setSettings({ ...settings, razorpayEnabled: !settings.razorpayEnabled })}
              />
            </div>

            <div className="admin-form-group">
              <label className="admin-form-label">Razorpay Checkout Label</label>
              <input
                type="text"
                className="admin-form-input"
                value={settings.razorpayLabel || ''}
                onChange={e => setSettings({ ...settings, razorpayLabel: e.target.value })}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 6, paddingBottom: 14, borderBottom: '1px solid var(--admin-border-light)' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 15 }}>Customer Pays Payment Gateway Charges</div>
                <div style={{ fontSize: 13, color: '#64748b' }}>Add Razorpay processing fee to customer total on online payments (Card, UPI, Net Banking); COD stays ₹0</div>
              </div>
              <button
                type="button"
                className={`admin-toggle ${settings.customerPaysGatewayFee !== false ? 'admin-toggle--on' : ''}`}
                onClick={() => setSettings({ ...settings, customerPaysGatewayFee: !(settings.customerPaysGatewayFee !== false) })}
              />
            </div>

            {settings.customerPaysGatewayFee !== false && (
              <div className="admin-form-group">
                <label className="admin-form-label">Payment Gateway Charge Rate (%)</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  max={15}
                  className="admin-form-input"
                  value={settings.gatewayFeePercent ?? 2.36}
                  onChange={e => setSettings({ ...settings, gatewayFeePercent: e.target.value === '' ? '' : Number(e.target.value) })}
                />
                <div className="admin-form-hint">Default 2.36% covers Razorpay 2% fee + 18% GST on the fee</div>
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 6 }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 15 }}>Cash on Delivery (COD)</div>
                <div style={{ fontSize: 13, color: '#64748b' }}>Allow clinics and doctors to pay upon delivery</div>
              </div>
              <button
                type="button"
                className={`admin-toggle ${settings.codEnabled ? 'admin-toggle--on' : ''}`}
                onClick={() => setSettings({ ...settings, codEnabled: !settings.codEnabled })}
              />
            </div>
          </div>
        </div>
      )}

      {activeTab === 'shipping' && (
        <div className="admin-form-card animate-fade-in-up">
          <h3>Shipping Methods &amp; Charges</h3>
          <div className="admin-form-row">
            <div className="admin-form-group">
              <label className="admin-form-label">Free Shipping Minimum Order (₹)</label>
              <input
                type="number"
                min={0}
                className="admin-form-input"
                value={settings.freeShippingThreshold ?? 500}
                onChange={e => setSettings({ ...settings, freeShippingThreshold: Number(e.target.value) || 0 })}
              />
              <div className="admin-form-hint">Orders above this amount receive free standard delivery</div>
            </div>
            <div className="admin-form-group">
              <label className="admin-form-label">Standard Flat Shipping Fee (₹)</label>
              <input
                type="number"
                min={0}
                className="admin-form-input"
                value={settings.flatShippingFee ?? 50}
                onChange={e => setSettings({ ...settings, flatShippingFee: Number(e.target.value) || 0 })}
              />
            </div>
          </div>
          <div className="admin-form-row">
            <div className="admin-form-group">
              <label className="admin-form-label">Estimated Delivery Window</label>
              <input
                type="text"
                className="admin-form-input"
                value={settings.deliveryWindow || ''}
                onChange={e => setSettings({ ...settings, deliveryWindow: e.target.value })}
              />
            </div>
            <div className="admin-form-group">
              <label className="admin-form-label">Same-Day Dispatch Cutoff</label>
              <input
                type="text"
                className="admin-form-input"
                value={settings.dispatchCutoff || ''}
                onChange={e => setSettings({ ...settings, dispatchCutoff: e.target.value })}
              />
            </div>
          </div>
        </div>
      )}

      {activeTab === 'notifications' && (
        <div className="admin-form-card animate-fade-in-up">
          <h3>Email &amp; System Notifications</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {[
              { key: 'orderEmailAlerts', title: 'Customer Order Confirmation Emails', desc: 'Send automated PDF invoice & confirmation when an order is placed' },
              { key: 'adminOrderAlerts', title: 'Admin New Order Alerts', desc: 'Notify administrator inbox on new prepaid or COD orders' },
              { key: 'lowStockAlerts', title: 'Low Stock Alerts', desc: 'Generate system inbox alerts when inventory reaches threshold or runs out' },
              { key: 'vendorAlertEmails', title: 'Vendor Application Alerts', desc: 'Alert admin sidebar badge when new suppliers apply for approval' },
            ].map(opt => (
              <div key={opt.key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 14, borderBottom: '1px solid var(--admin-border-light)' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{opt.title}</div>
                  <div style={{ fontSize: 13, color: '#64748b' }}>{opt.desc}</div>
                </div>
                <button
                  type="button"
                  className={`admin-toggle ${settings[opt.key] ? 'admin-toggle--on' : ''}`}
                  onClick={() => setSettings({ ...settings, [opt.key]: !settings[opt.key] })}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'admins' && (
        <AdminManagementTab showToast={showToast} bootstrapInfo={bootstrapInfo} />
      )}

      {toast && createPortal(
        <div className={`admin-toast admin-toast--${toast.type}`}>
          <span className="material-symbols-outlined">{toast.type === 'error' ? 'error' : 'check_circle'}</span>
          {toast.msg}
        </div>,
        document.body
      )}
    </>
  );
}
