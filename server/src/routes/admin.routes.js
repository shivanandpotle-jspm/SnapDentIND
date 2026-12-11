import { Router } from 'express';
import { body } from 'express-validator';
import { validate } from '../middleware/validate.js';
import { protect, adminOnly } from '../middleware/auth.js';
import { requirePermission, requireAnyPermission, getPermissions } from '../middleware/permissions.js';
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
import adminManagementRoutes from './adminManagement.routes.js';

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

// Multi-admin management & invitation routes (accept-invitation is public; management requires Super Admin)
router.use('/admins', adminManagementRoutes);

// Protected admin-only routes with granular permission verification
router.use(protect, adminOnly);

router.get(
  '/dashboard',
  requireAnyPermission('analytics:view', 'order:view', 'product:view', 'customer:view', 'inventory:manage'),
  getDashboardStats
);
router.get('/customers', requireAnyPermission('customer:view', 'user:manage'), getCustomers);
router.get('/settings', requireAnyPermission('settings:manage', 'payment:manage'), getSettings);
router.put(
  '/settings',
  requireAnyPermission('settings:manage', 'payment:manage'),
  (req, res, next) => {
    const paymentKeys = [
      'razorpayEnabled',
      'codEnabled',
      'razorpayLabel',
      'customerPaysGatewayFee',
      'gatewayFeePercent',
      'taxRate',
      'gstin',
    ];
    const touchesPayment = paymentKeys.some((k) => req.body && k in req.body);
    if (touchesPayment && !getPermissions(req.user).includes('payment:manage')) {
      return res.status(403).json({ success: false, error: 'Permission denied: payment:manage' });
    }
    next();
  },
  updateSettings
);
router.put(
  '/settings/payment',
  requirePermission('payment:manage'),
  updateSettings
);

export default router;
