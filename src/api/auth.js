import { post, get, put } from './client.js';

export const loginUser = (email, password) => post('/auth/login', { email, password });
export const registerUser = (name, email, password, confirmPassword) =>
  post('/auth/register', {
    name,
    email,
    password,
    ...(confirmPassword !== undefined ? { confirmPassword } : {}),
  });
export const adminLoginUser = (email, password) => post('/auth/admin/login', { email, password });
export const logoutUser = () => post('/auth/logout', {});
export const getProfile = () => get('/auth/me');
export const updateProfile = (data) => put('/auth/profile', data);

// Customer password recovery
export const forgotPassword = (email) => post('/auth/forgot-password', { email });
export const resetPassword = (token, password, confirmPassword) =>
  post(`/auth/reset-password/${token}`, {
    password,
    ...(confirmPassword !== undefined ? { confirmPassword } : {}),
  });

// Admin initial setup & password recovery
export const getAdminSetupStatus = () => get('/admin/setup/status');
export const setupInitialAdmin = (data) => post('/admin/setup', data);
export const adminForgotPassword = (email) => post('/admin/forgot-password', { email });
export const adminResetPassword = (token, password, confirmPassword) =>
  post(`/admin/reset-password/${token}`, {
    password,
    ...(confirmPassword !== undefined ? { confirmPassword } : {}),
  });
