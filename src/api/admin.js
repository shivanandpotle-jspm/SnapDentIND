import { get, post, put, patch, del } from './client.js';

export const getDashboardStats = () => get('/admin/dashboard');
export const getCustomers = (params = '') => get(`/admin/customers${params ? '?' + params : ''}`);
export const getSettings = () => get('/admin/settings');
export const updateSettings = (data) => put('/admin/settings', data);

// Multi-admin management & invitations
export const getSuperAdminStatus = () => get('/admin/admins/super-admin-status');
export const claimSuperAdmin = (setupSecret) => post('/admin/admins/claim-super-admin', { setupSecret });
export const getAdminPermissions = () => get('/admin/admins/permissions');
export const getAdmins = (params = '') => get(`/admin/admins${params ? '?' + params : ''}`);
export const inviteAdmin = (data) => post('/admin/admins/invite', data);
export const resendAdminInvitation = (id) => post(`/admin/admins/resend-invitation/${id}`, {});
export const revokeAdminInvitation = (id) => post(`/admin/admins/revoke-invitation/${id}`, {});
export const updateAdmin = (id, data) => patch(`/admin/admins/${id}`, data);
export const updateAdminStatus = (id, status) => patch(`/admin/admins/${id}/status`, { status });
export const removeAdmin = (id) => del(`/admin/admins/${id}`);
export const getAdminAuditLogs = () => get('/admin/admins/audit-logs');

// Public invitation validation & acceptance
export const validateAdminInvitation = (token) => get(`/admin/admins/accept-invitation/${token}`);
export const acceptAdminInvitation = (token, data) => post(`/admin/admins/accept-invitation/${token}`, data);
