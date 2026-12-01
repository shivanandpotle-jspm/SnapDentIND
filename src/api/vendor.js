import { get, post, put, del } from './client.js';

// Clean up any legacy plaintext vendor cache from older sessions
try {
  localStorage.removeItem('snapdent_vendors');
} catch (e) {}

// Public vendor registration
export const registerVendor = (data) => post('/auth/register-vendor', data);

// Admin vendor management (server-backed; never falls back to localStorage passwords)
export const getVendors = (params = '') => get(`/admin/vendors${params ? '?' + params : ''}`);
export const getVendor = (id) => get(`/admin/vendors/${id}`);
export const createVendor = (data) => post('/admin/vendors', data);
export const updateVendor = (id, data) => put(`/admin/vendors/${id}`, data);
export const approveVendor = (id, permissions) => put(`/admin/vendors/${id}/approve`, { permissions });
export const rejectVendor = (id, reason) => put(`/admin/vendors/${id}/reject`, { reason });
export const deleteVendor = (id) => del(`/admin/vendors/${id}`);
export const updateVendorPermissions = (id, permissions) => put(`/admin/vendors/${id}/permissions`, { permissions });

// Vendor product access
export const getMyProducts = (params = '') => get(`/products/my${params ? '?' + params : ''}`);
