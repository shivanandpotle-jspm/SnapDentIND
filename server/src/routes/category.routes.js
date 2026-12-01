import { Router } from 'express';
import { protect, adminOnly } from '../middleware/auth.js';
import { requirePermission } from '../middleware/permissions.js';
import { getCategories, createCategory, updateCategory, deleteCategory } from '../controllers/category.controller.js';

const router = Router();

router.get('/', getCategories);
router.post('/', protect, adminOnly, requirePermission('category:manage'), createCategory);
router.put('/:id', protect, adminOnly, requirePermission('category:manage'), updateCategory);
router.delete('/:id', protect, adminOnly, requirePermission('category:manage'), deleteCategory);

export default router;
