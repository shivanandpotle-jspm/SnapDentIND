import { Router } from 'express';
import { body } from 'express-validator';
import { validate } from '../middleware/validate.js';
import { protect, adminOnly } from '../middleware/auth.js';
import { requireSuperAdmin } from '../middleware/permissions.js';
import {
  getSuperAdminStatus,
  claimSuperAdmin,
  getPermissionMetadata,
  listAdmins,
  inviteAdmin,
  validateInvitationToken,
  acceptInvitation,
  resendInvitation,
  revokeInvitation,
  updateAdmin,
  updateAdminStatus,
  removeAdmin,
  getAuditLogs,
} from '../controllers/adminManagement.controller.js';

const router = Router();

// Public invitation validation & acceptance endpoints (single-use token protected)
router.get('/accept-invitation/:token', validateInvitationToken);

router.post('/accept-invitation/:token', [
  body('name').trim().notEmpty().withMessage('Full name is required'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  validate,
], acceptInvitation);

// One-time migration endpoints for primary admin when no Super Admin exists yet
router.get('/super-admin-status', protect, adminOnly, getSuperAdminStatus);
router.post('/claim-super-admin', protect, adminOnly, claimSuperAdmin);

// All admin management endpoints require Super Admin authorization
router.use(protect, adminOnly, requireSuperAdmin);

router.get('/permissions', getPermissionMetadata);
router.get('/audit-logs', getAuditLogs);
router.get('/', listAdmins);

router.post('/invite', [
  body('email').isEmail().withMessage('Valid email address is required'),
  validate,
], inviteAdmin);

router.post('/resend-invitation/:id', resendInvitation);
router.post('/revoke-invitation/:id', revokeInvitation);
router.patch('/:id', updateAdmin);
router.patch('/:id/status', updateAdminStatus);
router.delete('/:id', removeAdmin);

export default router;
