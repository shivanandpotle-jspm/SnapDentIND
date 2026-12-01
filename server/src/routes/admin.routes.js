import { Router } from 'express';
import { body } from 'express-validator';
import { validate } from '../middleware/validate.js';
import { protect, adminOnly } from '../middleware/auth.js';
import {
  getDashboardStats,
  getCustomers,
  getSettings,
  updateSettings,
  getAdminSetupStatus,
  setupInitialAdmin,
  adminForgotPassword,
  adminResetPassword,
} from '../controllers/admin.controller.js';

const router = Router();

// Public one-time admin initialization & admin password recovery routes
router.get('/setup/status', getAdminSetupStatus);

router.post('/setup', [
  body('name').trim().notEmpty().withMessage('Full name is required'),
  body('email').isEmail().withMessage('Valid email address is required'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  validate,
], setupInitialAdmin);

router.post('/forgot-password', [
  body('email').isEmail().withMessage('Valid email address is required'),
  validate,
], adminForgotPassword);

router.post('/reset-password/:token', [
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  validate,
], adminResetPassword);

// Protected admin-only routes
router.use(protect, adminOnly);

router.get('/dashboard', getDashboardStats);
router.get('/customers', getCustomers);
router.get('/settings', getSettings);
router.put('/settings', updateSettings);

export default router;
