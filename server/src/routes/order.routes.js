import { Router } from 'express';
import { protect, adminOnly } from '../middleware/auth.js';
import { requirePermission } from '../middleware/permissions.js';
import {
  createOrder,
  getOrders,
  getMyOrders,
  getOrder,
  updateOrderStatus,
  verifyPayment,
  razorpayWebhook,
  downloadInvoice,
  getPaymentConfig,
  getInvoiceReport,
  downloadInvoiceReportPDF,
} from '../controllers/order.controller.js';

const router = Router();

router.get('/payment-config', getPaymentConfig);
router.post('/webhook', razorpayWebhook);
router.post('/', protect, createOrder);
router.post('/verify-payment', protect, verifyPayment);
router.get('/reports/invoices', protect, adminOnly, requirePermission('order:view'), getInvoiceReport);
router.get('/reports/invoices/pdf', protect, adminOnly, requirePermission('order:view'), downloadInvoiceReportPDF);
router.get('/', protect, adminOnly, requirePermission('order:view'), getOrders);
router.get('/my-orders', protect, getMyOrders);
router.get('/:id', protect, getOrder);
router.get('/:id/invoice', protect, downloadInvoice);
router.put('/:id/status', protect, adminOnly, requirePermission('order:update'), updateOrderStatus);

export default router;
