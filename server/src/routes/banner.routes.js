import { Router } from 'express';
import { protect, optionalAuth } from '../middleware/auth.js';
import { requireRole, requirePermission } from '../middleware/permissions.js';
import {
  getBanners,
  createBanner,
  updateBanner,
  deleteBanner,
} from '../controllers/banner.controller.js';

const router = Router();

router.get('/', optionalAuth, getBanners);
router.post('/', protect, requireRole('admin'), requirePermission('banner:manage'), createBanner);
router.put('/:id', protect, requireRole('admin'), requirePermission('banner:manage'), updateBanner);
router.delete('/:id', protect, requireRole('admin'), requirePermission('banner:manage'), deleteBanner);

export default router;
