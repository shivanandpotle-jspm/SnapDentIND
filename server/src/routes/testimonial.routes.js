import { Router } from 'express';
import { protect, optionalAuth } from '../middleware/auth.js';
import { requireRole, requirePermission } from '../middleware/permissions.js';
import {
  getTestimonials,
  createTestimonial,
  updateTestimonial,
  deleteTestimonial,
} from '../controllers/testimonial.controller.js';

const router = Router();

router.get('/', optionalAuth, getTestimonials);
router.post('/', protect, requireRole('admin'), requirePermission('review:manage'), createTestimonial);
router.put('/:id', protect, requireRole('admin'), requirePermission('review:manage'), updateTestimonial);
router.delete('/:id', protect, requireRole('admin'), requirePermission('review:manage'), deleteTestimonial);

export default router;
