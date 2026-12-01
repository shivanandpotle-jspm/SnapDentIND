import { Router } from 'express';
import { protect } from '../middleware/auth.js';
import { requireRole } from '../middleware/permissions.js';
import {
  getTestimonials,
  createTestimonial,
  updateTestimonial,
  deleteTestimonial,
} from '../controllers/testimonial.controller.js';

const router = Router();

// Optional auth for GET: if admin token is sent, disabled reviews are also returned
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      await protect(req, res, () => next());
    } else {
      next();
    }
  } catch (err) {
    next();
  }
};

router.get('/', optionalAuth, getTestimonials);
router.post('/', protect, requireRole('admin'), createTestimonial);
router.put('/:id', protect, requireRole('admin'), updateTestimonial);
router.delete('/:id', protect, requireRole('admin'), deleteTestimonial);

export default router;
