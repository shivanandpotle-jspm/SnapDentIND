import { Router } from 'express';
import { protect, adminOnly } from '../middleware/auth.js';
import { requirePermission } from '../middleware/permissions.js';
import {
  getDiscounts,
  createDiscount,
  updateDiscount,
  deleteDiscount
} from '../controllers/discount.controller.js';

const router = Router();

router.get('/', getDiscounts);
router.post('/', protect, adminOnly, requirePermission('discount:manage'), createDiscount);
router.put('/:id', protect, adminOnly, requirePermission('discount:manage'), updateDiscount);
router.delete('/:id', protect, adminOnly, requirePermission('discount:manage'), deleteDiscount);

export default router;
