import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  claimSuperAdmin,
  getAdminPermissions,
  getAdmins,
  inviteAdmin,
  resendAdminInvitation,
  revokeAdminInvitation,
  updateAdmin,
  updateAdminStatus,
  removeAdmin,
  getAdminAuditLogs,
} from '../api/admin';

const PERMISSION_LABELS = {
  'admin:manage': 'Manage Administrators & Invites (Super Admin)',
  'product:view': 'View Products',
  'product:create': 'Add Products',
  'product:update': 'Edit Products',
  'product:delete': 'Delete Products',
  'product:approve': 'Approve Vendor Products',
  'category:manage': 'Manage Categories',
  'inventory:manage': 'Manage Inventory',
  'order:view': 'View Orders & Details',
  'order:update': 'Update Order Status',
  'customer:view': 'View Customers',
  'vendor:manage': 'Manage Vendors',
  'message:manage': 'Manage Support Messages',
  'discount:manage': 'Manage Discounts & Offers',
  'banner:manage': 'Manage Promotional Banners',
  'review:manage': 'Manage Doctor Reviews',
  'settings:manage': 'Manage General Settings',
  'payment:manage': 'Manage Payment Gateways & Tax',
  'analytics:view': 'View Dashboard Analytics',
  'user:manage': 'Manage Users',
  'payout:manage': 'Manage Payouts',
};

const ROLE_BADGE_STYLES = {
  super_admin: { background: '#1A3673', color: '#ffffff' },
  admin: { background: '#dbeafe', color: '#1e40af' },
  product_manager: { background: '#ede9fe', color: '#5b21b6' },
  order_manager: { background: '#fef3c7', color: '#92400e' },
  support_manager: { background: '#ccfbf1', color: '#0f766e' },
  custom: { background: '#f1f5f9', color: '#334155' },
};

const STATUS_BADGE_CLASS = {
  active: 'admin-badge--active',
  pending: 'admin-badge--warning',
  suspended: 'admin-badge--danger',
  removed: 'admin-badge--inactive',
};

export default function AdminManagementTab({ showToast, bootstrapInfo }) {
  const { user: currentUser, isSuperAdmin, setUser } = useAuth();
  const [claimSecret, setClaimSecret] = useState('');
  const [claiming, setClaiming] = useState(false);
  const [admins, setAdmins] = useState([]);
  const [roles, setRoles] = useState([]);
  const [allPermissions, setAllPermissions] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAuditLogs, setShowAuditLogs] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');

  // Invite modal state
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    name: '',
    email: '',
    adminRole: 'product_manager',
    permissions: [],
  });
  const [submittingInvite, setSubmittingInvite] = useState(false);

  // Edit modal state
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({
    name: '',
    adminRole: 'admin',
    permissions: [],
    adminStatus: 'active',
  });
  const [submittingEdit, setSubmittingEdit] = useState(false);

  // Confirmation modal state
  const [confirmAction, setConfirmAction] = useState(null);
  const [submittingAction, setSubmittingAction] = useState(false);

  const fetchAll = useCallback(async () => {
    if (!isSuperAdmin) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (roleFilter !== 'all') params.set('role', roleFilter);

      const [permRes, adminsRes] = await Promise.all([
        getAdminPermissions(),
        getAdmins(params.toString()),
      ]);

      if (permRes?.roles) setRoles(permRes.roles);
      if (permRes?.allPermissions) setAllPermissions(permRes.allPermissions);
      if (adminsRes?.admins) setAdmins(adminsRes.admins);
    } catch (err) {
      showToast(err.message || 'Failed to load administrators', 'error');
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, search, statusFilter, roleFilter, showToast]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const loadAuditLogs = async () => {
    try {
      const res = await getAdminAuditLogs();
      setAuditLogs(res?.logs || []);
    } catch (err) {
      showToast(err.message || 'Failed to load audit logs', 'error');
    }
  };

  const handleToggleAudit = () => {
    const next = !showAuditLogs;
    setShowAuditLogs(next);
    if (next) loadAuditLogs();
  };

  const getRoleDefaults = (roleKey) => {
    return roles.find((r) => r.value === roleKey)?.defaultPermissions || [];
  };

  const openInviteModal = () => {
    const defaultRole = 'product_manager';
    setInviteForm({
      name: '',
      email: '',
      adminRole: defaultRole,
      permissions: getRoleDefaults(defaultRole),
    });
    setShowInviteModal(true);
  };

  const handleInviteRoleChange = (newRole) => {
    setInviteForm((prev) => ({
      ...prev,
      adminRole: newRole,
      permissions: getRoleDefaults(newRole),
    }));
  };

  const toggleInvitePermission = (perm) => {
    if (inviteForm.adminRole === 'super_admin' || perm === 'admin:manage') return;
    setInviteForm((prev) => {
      const has = prev.permissions.includes(perm);
      return {
        ...prev,
        permissions: has
          ? prev.permissions.filter((p) => p !== perm)
          : [...prev.permissions, perm],
      };
    });
  };

  const handleInviteSubmit = async (e) => {
    e.preventDefault();
    if (submittingInvite) return;
    setSubmittingInvite(true);
    try {
      const res = await inviteAdmin(inviteForm);
      showToast(res.message || 'Invitation sent!', 'success');
      setShowInviteModal(false);
      await fetchAll();
      if (showAuditLogs) loadAuditLogs();
    } catch (err) {
      showToast(err.message || 'Failed to send invitation', 'error');
    } finally {
      setSubmittingInvite(false);
    }
  };

  const openEditModal = (admin) => {
    setEditTarget(admin);
    setEditForm({
      name: admin.name || '',
      adminRole: admin.adminRole || 'admin',
      permissions: admin.permissions || [],
      adminStatus: admin.adminStatus || 'active',
    });
  };

  const handleEditRoleChange = (newRole) => {
    setEditForm((prev) => ({
      ...prev,
      adminRole: newRole,
      permissions: getRoleDefaults(newRole),
    }));
  };

  const toggleEditPermission = (perm) => {
    if (editForm.adminRole === 'super_admin' || perm === 'admin:manage') return;
    setEditForm((prev) => {
      const has = prev.permissions.includes(perm);
      return {
        ...prev,
        permissions: has
          ? prev.permissions.filter((p) => p !== perm)
          : [...prev.permissions, perm],
      };
    });
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editTarget || submittingEdit) return;
    setSubmittingEdit(true);
    try {
      const res = await updateAdmin(editTarget.id, editForm);
      showToast(res.message || 'Administrator updated!', 'success');
      setEditTarget(null);
      await fetchAll();
      if (showAuditLogs) loadAuditLogs();
    } catch (err) {
      showToast(err.message || 'Failed to update administrator', 'error');
    } finally {
      setSubmittingEdit(false);
    }
  };

  const handleResendInvite = async (admin) => {
    try {
      const res = await resendAdminInvitation(admin.id);
      showToast(res.message || 'Invitation resent!', 'success');
      await fetchAll();
      if (showAuditLogs) loadAuditLogs();
    } catch (err) {
      showToast(err.message || 'Failed to resend invitation', 'error');
    }
  };

  const executeConfirmAction = async () => {
    if (!confirmAction || submittingAction) return;
    setSubmittingAction(true);
    try {
      const { type, admin } = confirmAction;
      if (type === 'suspend') {
        const res = await updateAdminStatus(admin.id, 'suspended');
        showToast(res.message || 'Administrator suspended', 'success');
      } else if (type === 'reactivate') {
        const res = await updateAdminStatus(admin.id, 'active');
        showToast(res.message || 'Administrator reactivated', 'success');
      } else if (type === 'revoke') {
        const res = await revokeAdminInvitation(admin.id);
        showToast(res.message || 'Invitation revoked', 'success');
      } else if (type === 'remove') {
        const res = await removeAdmin(admin.id);
        showToast(res.message || 'Administrator removed', 'success');
      }
      setConfirmAction(null);
      await fetchAll();
      if (showAuditLogs) loadAuditLogs();
    } catch (err) {
      showToast(err.message || 'Action failed', 'error');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleClaimSuperAdmin = async (e) => {
    e.preventDefault();
    if (claiming || !claimSecret.trim()) return;
    setClaiming(true);
    try {
      const res = await claimSuperAdmin(claimSecret.trim());
      if (res?.user) {
        setUser(res.user);
      }
      showToast(res.message || 'Promoted to Super Admin!', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to claim Super Admin', 'error');
    } finally {
      setClaiming(false);
    }
  };

  if (!isSuperAdmin) {
    if (bootstrapInfo?.checked && !bootstrapInfo.superAdminExists) {
      return (
        <div className="admin-form-card animate-fade-in-up" style={{ maxWidth: 620, margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
            <span className="material-symbols-outlined" style={{ fontSize: 34, color: 'var(--admin-accent)' }}>
              shield_person
            </span>
            <div>
              <h3 style={{ border: 'none', padding: 0, margin: 0 }}>Activate Super Admin Access</h3>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>
                One-time setup to promote your primary administrator account ({currentUser?.email}) to Super Admin
              </p>
            </div>
          </div>

          {!bootstrapInfo.secretConfigured ? (
            <div style={{ padding: 16, borderRadius: 10, background: '#fff7ed', border: '1px solid #fed7aa', color: '#9a3412', fontSize: 13, lineHeight: 1.6 }}>
              <strong>Setup Secret Required on Server:</strong>
              <ol style={{ margin: '8px 0 0', paddingLeft: 18 }}>
                <li>Open your Render dashboard &rarr; <strong>snapdent-backend</strong> &rarr; <strong>Environment</strong>.</li>
                <li>Add environment variable <code>ADMIN_SETUP_SECRET</code> with a secret passphrase and save changes.</li>
                <li>Reload this page and enter that secret below to unlock <strong>Invite Admin</strong> &amp; role management.</li>
              </ol>
            </div>
          ) : (
            <form onSubmit={handleClaimSuperAdmin}>
              <div className="admin-form-group">
                <label className="admin-form-label">Server Setup Secret (ADMIN_SETUP_SECRET)</label>
                <input
                  type="password"
                  className="admin-form-input"
                  placeholder="Enter your ADMIN_SETUP_SECRET"
                  required
                  value={claimSecret}
                  onChange={(e) => setClaimSecret(e.target.value)}
                />
                <div className="admin-form-hint">
                  Once promoted, this one-time migration option permanently disables itself.
                </div>
              </div>
              <button type="submit" className="admin-btn admin-btn--primary" disabled={claiming}>
                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>verified_user</span>
                {claiming ? 'Promoting...' : 'Promote My Account to Super Admin'}
              </button>
            </form>
          )}
        </div>
      );
    }

    return (
      <div className="admin-form-card animate-fade-in-up" style={{ textAlign: 'center', padding: 48 }}>
        <span className="material-symbols-outlined" style={{ fontSize: 48, color: '#94a3b8', marginBottom: 12 }}>
          admin_panel_settings
        </span>
        <h3 style={{ border: 'none', padding: 0 }}>Super Admin Access Required</h3>
        <p style={{ color: '#64748b', maxWidth: 460, margin: '8px auto 0', fontSize: 14 }}>
          Only a Super Admin can view, invite, edit, suspend, or remove other administrators.
        </p>
      </div>
    );
  }

  return (
    <div className="animate-fade-in-up">
      {/* Header Actions */}
      <div className="admin-form-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h3 style={{ border: 'none', padding: 0, margin: 0 }}>Administrator Management</h3>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>
            Invite team members, assign roles, customize permissions, and control admin access
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="admin-btn admin-btn--secondary" onClick={handleToggleAudit}>
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>history</span>
            {showAuditLogs ? 'Hide Audit Trail' : 'Audit Trail'}
          </button>
          <button type="button" className="admin-btn admin-btn--primary" onClick={openInviteModal}>
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>person_add</span>
            Invite Admin
          </button>
        </div>
      </div>

      {/* Admins Listing Table */}
      <div className="admin-table-wrap">
        <div className="admin-table-toolbar">
          <div className="admin-table-search">
            <span className="material-symbols-outlined">search</span>
            <input
              placeholder="Search admins by name or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              className="admin-form-select"
              style={{ width: 'auto', height: 36, fontSize: 13 }}
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
            >
              <option value="all">All Roles</option>
              {roles.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
            <select
              className="admin-form-select"
              style={{ width: 'auto', height: 36, fontSize: 13 }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">Active / Pending / Suspended</option>
              <option value="active">Active</option>
              <option value="pending">Pending</option>
              <option value="suspended">Suspended</option>
              <option value="removed">Removed</option>
            </select>
          </div>
        </div>

        <div className="admin-table-container">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Administrator</th>
                <th>Assigned Role</th>
                <th>Account Status</th>
                <th>Invitation</th>
                <th>Date Added</th>
                <th>Last Login</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 36, color: '#64748b' }}>
                    Loading administrators...
                  </td>
                </tr>
              ) : admins.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 36, color: '#64748b' }}>
                    No administrators match the current filters.
                  </td>
                </tr>
              ) : (
                admins.map((adm) => {
                  const isSelf = currentUser?.id === adm.id || currentUser?._id === adm.id;
                  const roleStyle = ROLE_BADGE_STYLES[adm.adminRole] || ROLE_BADGE_STYLES.custom;
                  return (
                    <tr key={adm.id}>
                      <td>
                        <div style={{ fontWeight: 700, color: 'var(--admin-text)' }}>
                          {adm.name} {isSelf && <span style={{ fontSize: 11, color: 'var(--admin-accent)' }}>(You)</span>}
                        </div>
                        <div style={{ fontSize: 12, color: '#64748b' }}>{adm.email}</div>
                      </td>
                      <td>
                        <span className="admin-badge" style={roleStyle}>
                          {adm.roleLabel}
                        </span>
                        <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
                          {adm.permissions?.length || 0} permissions
                        </div>
                      </td>
                      <td>
                        <span
                          className={`admin-badge ${STATUS_BADGE_CLASS[adm.adminStatus] || 'admin-badge--inactive'}`}
                          style={{ textTransform: 'capitalize' }}
                        >
                          {adm.adminStatus}
                        </span>
                      </td>
                      <td>
                        <span style={{ fontSize: 13, fontWeight: 600, color: '#334155' }}>
                          {adm.invitationStatus}
                        </span>
                        {adm.invitedBy?.name && (
                          <div style={{ fontSize: 11, color: '#94a3b8' }}>
                            by {adm.invitedBy.name}
                          </div>
                        )}
                      </td>
                      <td style={{ fontSize: 13, color: '#64748b' }}>
                        {adm.createdAt ? new Date(adm.createdAt).toLocaleDateString('en-IN') : '—'}
                      </td>
                      <td style={{ fontSize: 13, color: '#64748b' }}>
                        {adm.lastLogin ? new Date(adm.lastLogin).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Never'}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                          {adm.adminStatus !== 'removed' && (
                            <button
                              type="button"
                              className="admin-btn admin-btn--secondary admin-btn--sm"
                              onClick={() => openEditModal(adm)}
                              title="Edit details & permissions"
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>edit</span>
                              Edit
                            </button>
                          )}

                          {adm.adminStatus === 'pending' && (
                            <>
                              <button
                                type="button"
                                className="admin-btn admin-btn--secondary admin-btn--sm"
                                onClick={() => handleResendInvite(adm)}
                                title="Resend Invitation"
                              >
                                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>send</span>
                                Resend
                              </button>
                              <button
                                type="button"
                                className="admin-btn admin-btn--danger admin-btn--sm"
                                onClick={() => setConfirmAction({ type: 'revoke', admin: adm })}
                                title="Revoke Invitation"
                              >
                                Revoke
                              </button>
                            </>
                          )}

                          {adm.adminStatus === 'active' && !isSelf && (
                            <button
                              type="button"
                              className="admin-btn admin-btn--secondary admin-btn--sm"
                              onClick={() => setConfirmAction({ type: 'suspend', admin: adm })}
                              title="Suspend Administrator"
                            >
                              Suspend
                            </button>
                          )}

                          {adm.adminStatus === 'suspended' && (
                            <button
                              type="button"
                              className="admin-btn admin-btn--primary admin-btn--sm"
                              onClick={() => setConfirmAction({ type: 'reactivate', admin: adm })}
                              title="Reactivate Administrator"
                            >
                              Reactivate
                            </button>
                          )}

                          {adm.adminStatus !== 'removed' && adm.adminStatus !== 'pending' && !isSelf && (
                            <button
                              type="button"
                              className="admin-btn admin-btn--danger admin-btn--sm"
                              onClick={() => setConfirmAction({ type: 'remove', admin: adm })}
                              title="Remove Administrator"
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>delete</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit Logs Panel */}
      {showAuditLogs && (
        <div className="admin-table-wrap animate-fade-in-up">
          <div className="admin-table-toolbar">
            <h3>Admin Security Audit Trail</h3>
            <button type="button" className="admin-btn admin-btn--secondary admin-btn--sm" onClick={loadAuditLogs}>
              Refresh
            </button>
          </div>
          <div className="admin-table-container">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Target</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>
                      No audit events recorded yet.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td style={{ fontSize: 12, color: '#64748b', whiteSpace: 'nowrap' }}>
                        {new Date(log.createdAt).toLocaleString('en-IN')}
                      </td>
                      <td style={{ fontSize: 13 }}>
                        <strong>{log.actor?.name || 'System'}</strong>
                        <div style={{ fontSize: 11, color: '#64748b' }}>{log.actor?.email}</div>
                      </td>
                      <td>
                        <span className="admin-badge admin-badge--info" style={{ fontSize: 11 }}>
                          {log.action.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td style={{ fontSize: 13 }}>
                        {log.target ? (
                          <>
                            <strong>{log.target.name}</strong>
                            <div style={{ fontSize: 11, color: '#64748b' }}>{log.target.email}</div>
                          </>
                        ) : '—'}
                      </td>
                      <td style={{ fontSize: 12, color: '#475569' }}>
                        {log.metadata?.adminRole && <span>Role: <strong>{log.metadata.adminRole}</strong> </span>}
                        {log.metadata?.email && <span>({log.metadata.email})</span>}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Invite Admin Modal */}
      {showInviteModal && (
        <div className="admin-modal-overlay">
          <div className="admin-modal" style={{ maxWidth: 640 }}>
            <div className="admin-modal__header">
              <h2>Invite New Administrator</h2>
              <button type="button" className="admin-modal__close" onClick={() => setShowInviteModal(false)}>✕</button>
            </div>
            <form onSubmit={handleInviteSubmit}>
              <div className="admin-modal__body" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
                <div className="admin-form-row">
                  <div className="admin-form-group">
                    <label className="admin-form-label">Full Name (Optional)</label>
                    <input
                      type="text"
                      className="admin-form-input"
                      placeholder="e.g. Priya Sharma"
                      value={inviteForm.name}
                      onChange={(e) => setInviteForm({ ...inviteForm, name: e.target.value })}
                    />
                  </div>
                  <div className="admin-form-group">
                    <label className="admin-form-label">Email Address *</label>
                    <input
                      type="email"
                      className="admin-form-input"
                      placeholder="colleague@snapdent.in"
                      required
                      value={inviteForm.email}
                      onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
                    />
                  </div>
                </div>

                <div className="admin-form-group">
                  <label className="admin-form-label">Assigned Role</label>
                  <select
                    className="admin-form-select"
                    value={inviteForm.adminRole}
                    onChange={(e) => handleInviteRoleChange(e.target.value)}
                  >
                    {roles.map((r) => (
                      <option key={r.value} value={r.value}>{r.label}</option>
                    ))}
                  </select>
                </div>

                <div className="admin-form-group">
                  <label className="admin-form-label">
                    Permissions ({inviteForm.permissions.length} selected)
                  </label>
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))',
                    gap: 8,
                    padding: 12,
                    border: '1px solid var(--admin-border-light)',
                    borderRadius: 10,
                    background: '#f8fafc',
                    maxHeight: 240,
                    overflowY: 'auto',
                  }}>
                    {allPermissions
                      .filter((p) => p !== 'admin:manage' || inviteForm.adminRole === 'super_admin')
                      .map((perm) => {
                        const checked = inviteForm.permissions.includes(perm);
                        const locked = inviteForm.adminRole === 'super_admin';
                        return (
                          <label
                            key={perm}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                              fontSize: 12.5,
                              color: '#1e293b',
                              cursor: locked ? 'not-allowed' : 'pointer',
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={locked}
                              onChange={() => toggleInvitePermission(perm)}
                            />
                            <span>{PERMISSION_LABELS[perm] || perm}</span>
                          </label>
                        );
                      })}
                  </div>
                </div>
              </div>
              <div className="admin-modal__footer">
                <button type="button" className="admin-btn admin-btn--secondary" onClick={() => setShowInviteModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="admin-btn admin-btn--primary" disabled={submittingInvite}>
                  <span className="material-symbols-outlined" style={{ fontSize: 18 }}>send</span>
                  {submittingInvite ? 'Sending Invite...' : 'Send Invitation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Admin Modal */}
      {editTarget && (
        <div className="admin-modal-overlay">
          <div className="admin-modal" style={{ maxWidth: 640 }}>
            <div className="admin-modal__header">
              <h2>Edit Administrator</h2>
              <button type="button" className="admin-modal__close" onClick={() => setEditTarget(null)}>✕</button>
            </div>
            <form onSubmit={handleEditSubmit}>
              <div className="admin-modal__body" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
                <div className="admin-form-row">
                  <div className="admin-form-group">
                    <label className="admin-form-label">Full Name *</label>
                    <input
                      type="text"
                      className="admin-form-input"
                      required
                      value={editForm.name}
                      onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    />
                  </div>
                  <div className="admin-form-group">
                    <label className="admin-form-label">Email Address</label>
                    <input
                      type="email"
                      className="admin-form-input"
                      value={editTarget.email}
                      disabled
                    />
                  </div>
                </div>

                <div className="admin-form-row">
                  <div className="admin-form-group">
                    <label className="admin-form-label">Assigned Role</label>
                    <select
                      className="admin-form-select"
                      value={editForm.adminRole}
                      onChange={(e) => handleEditRoleChange(e.target.value)}
                    >
                      {roles.map((r) => (
                        <option key={r.value} value={r.value}>{r.label}</option>
                      ))}
                    </select>
                  </div>
                  {editTarget.adminStatus !== 'pending' && (
                    <div className="admin-form-group">
                      <label className="admin-form-label">Account Status</label>
                      <select
                        className="admin-form-select"
                        value={editForm.adminStatus}
                        onChange={(e) => setEditForm({ ...editForm, adminStatus: e.target.value })}
                      >
                        <option value="active">Active</option>
                        <option value="suspended">Suspended</option>
                      </select>
                    </div>
                  )}
                </div>

                <div className="admin-form-group">
                  <label className="admin-form-label">
                    Permissions ({editForm.permissions.length} selected)
                  </label>
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))',
                    gap: 8,
                    padding: 12,
                    border: '1px solid var(--admin-border-light)',
                    borderRadius: 10,
                    background: '#f8fafc',
                    maxHeight: 240,
                    overflowY: 'auto',
                  }}>
                    {allPermissions
                      .filter((p) => p !== 'admin:manage' || editForm.adminRole === 'super_admin')
                      .map((perm) => {
                        const checked = editForm.permissions.includes(perm);
                        const locked = editForm.adminRole === 'super_admin';
                        return (
                          <label
                            key={perm}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                              fontSize: 12.5,
                              color: '#1e293b',
                              cursor: locked ? 'not-allowed' : 'pointer',
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={locked}
                              onChange={() => toggleEditPermission(perm)}
                            />
                            <span>{PERMISSION_LABELS[perm] || perm}</span>
                          </label>
                        );
                      })}
                  </div>
                </div>
              </div>
              <div className="admin-modal__footer">
                <button type="button" className="admin-btn admin-btn--secondary" onClick={() => setEditTarget(null)}>
                  Cancel
                </button>
                <button type="submit" className="admin-btn admin-btn--primary" disabled={submittingEdit}>
                  {submittingEdit ? 'Saving Changes...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Dialog */}
      {confirmAction && (
        <div className="admin-modal-overlay">
          <div className="admin-modal" style={{ maxWidth: 440 }}>
            <div className="admin-modal__header">
              <h2>
                {confirmAction.type === 'suspend' && 'Suspend Administrator'}
                {confirmAction.type === 'reactivate' && 'Reactivate Administrator'}
                {confirmAction.type === 'revoke' && 'Revoke Invitation'}
                {confirmAction.type === 'remove' && 'Remove Administrator'}
              </h2>
              <button type="button" className="admin-modal__close" onClick={() => setConfirmAction(null)}>✕</button>
            </div>
            <div className="admin-modal__body" style={{ textAlign: 'center', padding: '24px' }}>
              <span className="material-symbols-outlined" style={{ fontSize: 44, color: confirmAction.type === 'reactivate' ? '#16a34a' : 'var(--admin-danger)', marginBottom: 10 }}>
                {confirmAction.type === 'reactivate' ? 'check_circle' : 'warning'}
              </span>
              <p style={{ margin: 0, fontSize: 15 }}>
                Confirm action for <strong>{confirmAction.admin.name}</strong> ({confirmAction.admin.email})?
              </p>
              <p style={{ margin: '8px 0 0', fontSize: 13, color: '#64748b' }}>
                {confirmAction.type === 'suspend' && 'Active sessions will be invalidated immediately and new logins will be blocked.'}
                {confirmAction.type === 'reactivate' && 'This administrator will regain dashboard access with their assigned permissions.'}
                {confirmAction.type === 'revoke' && 'The pending invitation link will immediately stop working.'}
                {confirmAction.type === 'remove' && 'Account access will be permanently disabled while preserving historical audit logs.'}
              </p>
            </div>
            <div className="admin-modal__footer">
              <button type="button" className="admin-btn admin-btn--secondary" onClick={() => setConfirmAction(null)}>
                Cancel
              </button>
              <button
                type="button"
                className={`admin-btn ${confirmAction.type === 'reactivate' ? 'admin-btn--primary' : 'admin-btn--danger'}`}
                onClick={executeConfirmAction}
                disabled={submittingAction}
              >
                {submittingAction ? 'Processing...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
