import crypto from 'crypto';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import User from '../models/User.js';
import getRazorpay from '../config/razorpay.js';
import { sendOrderConfirmationEmail, sendOrderStatusEmail } from '../services/email.service.js';
import { generateInvoicePDF } from '../utils/invoice.js';
import { generateInvoiceReportPDF } from '../utils/invoiceReport.js';
import ContactMessage from '../models/ContactMessage.js';
import Settings from '../models/Settings.js';
import { getPermissions } from '../middleware/permissions.js';
import {
  calculateGatewayFee,
  calculateOrderTax,
  getStateCode,
  round2,
  SELLER_STATE,
  SELLER_STATE_CODE,
} from '../utils/gst.js';

/**
 * GET /api/orders/payment-config — Public checkout gateway fee & shipping config
 */
export const getPaymentConfig = async (req, res, next) => {
  try {
    const s = await Settings.getStoreSettings();
    res.json({
      success: true,
      config: {
        customerPaysGatewayFee: s.customerPaysGatewayFee !== false,
        gatewayFeePercent: Number(s.gatewayFeePercent ?? 2.36),
        razorpayEnabled: s.razorpayEnabled !== false,
        codEnabled: s.codEnabled !== false,
        razorpayLabel: s.razorpayLabel || 'Card / UPI / Net Banking (Razorpay)',
        freeShippingThreshold: Number(s.freeShippingThreshold ?? 500),
        flatShippingFee: Number(s.flatShippingFee ?? 50),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/orders — Create order + Razorpay payment order
 */
export const createOrder = async (req, res, next) => {
  try {
    const { items, shippingAddress, paymentMethod, discountAmount = 0, discountCode } = req.body;

    if (!items || items.length === 0) {
      return res.status(400).json({ success: false, error: 'No items in order.' });
    }

    // Validate items and fetch authoritative DB prices, HSN codes & GST rates
    const rawItems = [];

    for (const item of items) {
      const product = await Product.findById(item.product);
      if (!product) {
        return res.status(400).json({ success: false, error: `Product ${item.product} not found.` });
      }
      if (product.stock < item.qty) {
        return res.status(400).json({ success: false, error: `Insufficient stock for "${product.name}".` });
      }

      const price = product.discountPrice || product.price;
      rawItems.push({
        product: product._id,
        name: product.name,
        price,
        qty: item.qty,
        variant: item.variant || '',
        note: item.note ? String(item.note).trim() : '',
        hsnCode: product.hsnCode || '',
        gstRate: Number(product.gstRate) || 0,
        image: product.images[0]?.url || '',
      });
    }

    const customerState = shippingAddress?.state || SELLER_STATE;
    const taxSummary = calculateOrderTax({
      items: rawItems,
      customerState,
      discountAmount,
      sellerState: SELLER_STATE,
    });

    const storeSettings = await Settings.getStoreSettings();
    if (paymentMethod === 'cod' && storeSettings.codEnabled === false) {
      return res.status(400).json({ success: false, error: 'Cash on Delivery is currently disabled.' });
    }
    if (paymentMethod !== 'cod' && storeSettings.razorpayEnabled === false) {
      return res.status(400).json({ success: false, error: 'Online payments are currently disabled.' });
    }

    const freeThreshold = Number(storeSettings.freeShippingThreshold ?? 500);
    const flatShipping = Number(storeSettings.flatShippingFee ?? 50);
    const shipping = taxSummary.subtotal > freeThreshold ? 0 : flatShipping;
    const tax = taxSummary.taxTotal;
    const amountBeforeFee = round2(taxSummary.taxableTotal + tax + shipping);
    const { gatewayFee, gatewayFeePercent } = calculateGatewayFee({
      amountBeforeFee,
      paymentMethod,
      customerPaysGatewayFee: storeSettings.customerPaysGatewayFee !== false,
      gatewayFeePercent: Number(storeSettings.gatewayFeePercent ?? 2.36),
    });
    const total = round2(amountBeforeFee + gatewayFee);
    const generatedOrderId = `SD-${Date.now().toString().slice(-8)}${crypto.randomInt(10, 99)}`;

    // Validate and create Razorpay order BEFORE deducting stock or clearing cart
    let razorpayOrder = null;
    if (paymentMethod !== 'cod') {
      const amountInPaise = Math.round(total * 100);
      if (!Number.isFinite(amountInPaise) || amountInPaise < 100) {
        return res.status(400).json({
          success: false,
          error: 'Order total must be at least ₹1.00 (100 paise) for online payment.',
        });
      }

      const razorpay = getRazorpay();
      if (!razorpay) {
        return res.status(500).json({
          success: false,
          error: 'Payment gateway is not configured on the server.',
        });
      }

      try {
        const created = await razorpay.orders.create({
          amount: amountInPaise,
          currency: 'INR',
          receipt: generatedOrderId,
        });
        razorpayOrder = {
          id: created.id,
          order_id: created.id,
          amount: created.amount,
          currency: created.currency,
          receipt: created.receipt,
        };
      } catch (rpErr) {
        console.error('Razorpay orders.create error:', rpErr?.statusCode, rpErr?.error?.code, rpErr?.error?.description || rpErr?.message);
        const status = rpErr?.statusCode === 401 ? 502 : 500;
        const message = rpErr?.statusCode === 401
          ? 'Razorpay gateway authentication failed. Please check Render RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.'
          : (rpErr?.error?.description || 'Failed to create Razorpay payment order.');
        return res.status(status).json({ success: false, error: message });
      }
    }

    const enrichedAddress = {
      ...shippingAddress,
      stateCode: shippingAddress?.stateCode || getStateCode(customerState),
    };

    const order = await Order.create({
      orderId: generatedOrderId,
      user: req.user._id,
      items: taxSummary.items,
      shippingAddress: enrichedAddress,
      sellerState: SELLER_STATE,
      sellerStateCode: SELLER_STATE_CODE,
      placeOfSupply: customerState,
      paymentMethod,
      razorpayOrderId: razorpayOrder?.id || undefined,
      subtotal: taxSummary.subtotal,
      discount: taxSummary.discount,
      discountCode,
      shipping,
      cgstTotal: taxSummary.cgstTotal,
      sgstTotal: taxSummary.sgstTotal,
      igstTotal: taxSummary.igstTotal,
      tax,
      gatewayFeePercent,
      gatewayFee,
      total,
      statusHistory: [{ status: 'pending', note: 'Order placed' }],
    });

    // Deduct stock
    for (const item of taxSummary.items) {
      const updatedProduct = await Product.findByIdAndUpdate(item.product, {
        $inc: { stock: -item.qty },
      }, { new: true });

      if (updatedProduct && updatedProduct.stock <= 0) {
        await ContactMessage.create({
          name: 'System Alerts',
          email: 'system@snapdent.com',
          subject: `Stock Out Alert: ${updatedProduct.name}`,
          message: `The product "${updatedProduct.name}" (SKU: ${updatedProduct.sku}) is now out of stock following Order #${order.orderId}. Please restock.`
        });
      }
    }

    // Clear user's cart
    await User.findByIdAndUpdate(req.user._id, { cart: [] });

    // Finalize COD status if COD
    if (paymentMethod === 'cod') {
      // COD — mark as confirmed
      order.status = 'confirmed';
      order.paymentStatus = 'pending';
      order.statusHistory.push({ status: 'confirmed', note: 'COD order confirmed' });
      await order.save();
    }

    // Send confirmation email for COD immediately
    if (paymentMethod === 'cod') {
      try {
        const invoiceBuffer = await generateInvoicePDF(order);
        await sendOrderConfirmationEmail(req.user.email, req.user.name, order, invoiceBuffer);
      } catch (emailErr) {
        console.error('Order confirmation email failed:', emailErr.message);
      }
    }

    res.status(201).json({
      success: true,
      order,
      razorpayOrder,
      razorpayKeyId: (process.env.RAZORPAY_KEY_ID || '').trim().replace(/^['"]|['"]$/g, '').trim(),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/orders/verify-payment — Verify Razorpay payment signature
 */
export const verifyPayment = async (req, res, next) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, orderId } = req.body;

    if (
      typeof razorpay_order_id !== 'string' || !razorpay_order_id.trim() ||
      typeof razorpay_payment_id !== 'string' || !razorpay_payment_id.trim() ||
      typeof razorpay_signature !== 'string' || !razorpay_signature.trim() ||
      typeof orderId !== 'string' || !orderId.trim()
    ) {
      return res.status(400).json({
        success: false,
        error: 'Missing required payment verification fields.',
      });
    }

    const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim().replace(/^['"]|['"]$/g, '').trim();
    if (!keySecret) {
      return res.status(500).json({
        success: false,
        error: 'Payment verification secret is not configured on the server.',
      });
    }

    const body = `${razorpay_order_id.trim()}|${razorpay_payment_id.trim()}`;
    const expectedSignature = crypto
      .createHmac('sha256', keySecret)
      .update(body)
      .digest('hex');

    const providedSig = razorpay_signature.trim();
    const isValidHex = /^[a-f0-9]+$/i.test(providedSig) && providedSig.length === expectedSignature.length;
    const signaturesMatch = isValidHex && crypto.timingSafeEqual(
      Buffer.from(expectedSignature, 'hex'),
      Buffer.from(providedSig, 'hex')
    );

    if (!signaturesMatch) {
      return res.status(400).json({
        success: false,
        error: 'Payment signature mismatch. Verification failed.',
      });
    }

    const order = await Order.findOne({ orderId: orderId.trim() });
    if (!order) {
      return res.status(404).json({ success: false, error: 'Order not found.' });
    }

    if (req.user.role !== 'admin' && order.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, error: 'Not authorized to verify this order.' });
    }

    if (order.razorpayOrderId && order.razorpayOrderId !== razorpay_order_id.trim()) {
      return res.status(400).json({
        success: false,
        error: 'Razorpay order ID does not match this order.',
      });
    }

    if (order.paymentStatus === 'paid' && order.razorpayPaymentId === razorpay_payment_id.trim()) {
      return res.json({ success: true, order });
    }

    order.paymentStatus = 'paid';
    order.razorpayOrderId = order.razorpayOrderId || razorpay_order_id.trim();
    order.razorpayPaymentId = razorpay_payment_id.trim();
    order.razorpaySignature = providedSig;
    order.status = 'confirmed';
    order.statusHistory.push({ status: 'confirmed', note: 'Payment verified via Razorpay' });
    await order.save();

    // Send confirmation email with invoice for prepaid orders
    await order.populate('user', 'name email');
    try {
      const invoiceBuffer = await generateInvoicePDF(order);
      await sendOrderConfirmationEmail(order.user.email, order.user.name, order, invoiceBuffer);
    } catch (emailErr) {
      console.error('Order confirmation email failed:', emailErr.message);
    }

    res.json({ success: true, order });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/orders/webhook — Razorpay Server Webhook Receiver
 * Verifies X-Razorpay-Signature against raw request body using RAZORPAY_WEBHOOK_SECRET.
 */
export const razorpayWebhook = async (req, res, next) => {
  try {
    const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim().replace(/^['"]|['"]$/g, '').trim();
    if (!webhookSecret) {
      return res.status(500).json({ success: false, error: 'Razorpay webhook secret not configured on server.' });
    }

    const signature = (req.get('x-razorpay-signature') || '').trim();
    const rawBody = Buffer.isBuffer(req.rawBody)
      ? req.rawBody
      : Buffer.from(JSON.stringify(req.body || {}), 'utf8');

    const expectedSignature = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawBody)
      .digest('hex');

    const isValidHex = /^[a-f0-9]+$/i.test(signature) && signature.length === expectedSignature.length;
    const isVerified = isValidHex && crypto.timingSafeEqual(
      Buffer.from(expectedSignature, 'hex'),
      Buffer.from(signature, 'hex')
    );

    if (!isVerified) {
      return res.status(400).json({ success: false, error: 'Invalid Razorpay webhook signature.' });
    }

    const event = req.body?.event;
    const paymentEntity = req.body?.payload?.payment?.entity;
    const orderEntity = req.body?.payload?.order?.entity;
    const refundEntity = req.body?.payload?.refund?.entity;

    if (event === 'payment.captured' || event === 'order.paid') {
      const rzpOrderId = paymentEntity?.order_id || orderEntity?.id;
      const rzpPaymentId = paymentEntity?.id;
      const receiptOrderId = orderEntity?.receipt;

      const query = rzpOrderId
        ? (receiptOrderId ? { $or: [{ razorpayOrderId: rzpOrderId }, { orderId: receiptOrderId }] } : { razorpayOrderId: rzpOrderId })
        : (receiptOrderId ? { orderId: receiptOrderId } : null);

      if (!query) {
        return res.json({ received: true, ignored: 'missing_order_reference' });
      }

      const order = await Order.findOne(query);
      if (!order) {
        return res.json({ received: true, ignored: 'order_not_found' });
      }

      if (order.paymentStatus === 'paid') {
        return res.json({ received: true, status: 'already_paid', orderId: order.orderId });
      }

      const paidPaise = Number(paymentEntity?.amount ?? orderEntity?.amount_paid ?? 0);
      const expectedPaise = Math.round(order.total * 100);
      if (paidPaise > 0 && paidPaise < expectedPaise - 10) {
        return res.status(400).json({ success: false, error: 'Captured amount is less than order total.' });
      }

      order.paymentStatus = 'paid';
      order.razorpayOrderId = order.razorpayOrderId || rzpOrderId;
      if (rzpPaymentId) order.razorpayPaymentId = rzpPaymentId;
      if (order.status === 'pending') {
        order.status = 'confirmed';
      }
      order.statusHistory.push({
        status: order.status,
        note: `Payment confirmed via Razorpay webhook (${event})`,
      });
      await order.save();

      await order.populate('user', 'name email');
      if (order.user?.email) {
        try {
          const invoiceBuffer = await generateInvoicePDF(order);
          await sendOrderConfirmationEmail(order.user.email, order.user.name, order, invoiceBuffer);
        } catch (emailErr) {
          console.error('Webhook order confirmation email failed:', emailErr.message);
        }
      }

      return res.json({ received: true, status: 'confirmed', orderId: order.orderId });
    }

    if (event === 'payment.failed') {
      const rzpOrderId = paymentEntity?.order_id;
      if (rzpOrderId) {
        const order = await Order.findOne({ razorpayOrderId: rzpOrderId });
        if (order && order.paymentStatus !== 'paid') {
          order.paymentStatus = 'failed';
          order.statusHistory.push({
            status: order.status,
            note: `Payment attempt failed via webhook: ${paymentEntity?.error_description || paymentEntity?.error_reason || 'Gateway failure'}`,
          });
          await order.save();
        }
      }
      return res.json({ received: true, status: 'failed_recorded' });
    }

    if (event === 'refund.processed') {
      const rzpPaymentId = refundEntity?.payment_id;
      if (rzpPaymentId) {
        const order = await Order.findOne({ razorpayPaymentId: rzpPaymentId });
        if (order && order.paymentStatus !== 'refunded') {
          order.paymentStatus = 'refunded';
          order.statusHistory.push({
            status: order.status,
            note: 'Refund processed via Razorpay webhook',
          });
          await order.save();
        }
      }
      return res.json({ received: true, status: 'refund_recorded' });
    }

    return res.json({ received: true, ignored: event || 'unhandled_event' });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/orders — List all orders (Admin)
 */
export const getOrders = async (req, res, next) => {
  try {
    const { status, search, page = 1, limit = 20 } = req.query;
    const filter = {};

    if (status && status !== 'All') {
      filter.status = status.toLowerCase();
    }
    if (search) {
      filter.$or = [
        { orderId: { $regex: search, $options: 'i' } },
      ];
    }

    const total = await Order.countDocuments(filter);
    const orders = await Order.find(filter)
      .populate('user', 'name email')
      .sort({ createdAt: -1 })
      .skip((parseInt(page) - 1) * parseInt(limit))
      .limit(parseInt(limit));

    res.json({
      success: true,
      total,
      page: parseInt(page),
      pages: Math.ceil(total / parseInt(limit)),
      orders,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/orders/my-orders — User's own orders
 */
export const getMyOrders = async (req, res, next) => {
  try {
    const orders = await Order.find({ user: req.user._id }).sort({ createdAt: -1 });
    res.json({ success: true, orders, razorpayKeyId: process.env.RAZORPAY_KEY_ID });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/orders/:id — Get single order
 */
export const getOrder = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id).populate('user', 'name email');
    if (!order) {
      return res.status(404).json({ success: false, error: 'Order not found.' });
    }
    const canViewAsAdmin = req.user.role === 'admin' && getPermissions(req.user).includes('order:view');
    if (!canViewAsAdmin && order.user._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, error: 'Not authorized.' });
    }
    res.json({ success: true, order });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/orders/:id/status — Update order status (Admin)
 */
export const updateOrderStatus = async (req, res, next) => {
  try {
    const { status, note } = req.body;
    const order = await Order.findById(req.params.id).populate('user', 'name email');

    if (!order) {
      return res.status(404).json({ success: false, error: 'Order not found.' });
    }

    order.status = status;
    order.statusHistory.push({ status, note: note || `Status updated to ${status}` });

    if (status === 'cancelled' && order.paymentStatus === 'paid') {
      order.paymentStatus = 'refunded';
    }

    await order.save();

    // Send status update email
    try {
      await sendOrderStatusEmail(order.user.email, order.user.name, order);
    } catch (emailErr) {
      console.error('Order status email failed:', emailErr.message);
    }

    res.json({ success: true, order });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/orders/:id/invoice — Download order invoice PDF
 */
export const downloadInvoice = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id).populate('user', 'name email');
    if (!order) {
      return res.status(404).json({ success: false, error: 'Order not found.' });
    }
    
    const canDownloadAsAdmin = req.user.role === 'admin' && getPermissions(req.user).includes('order:view');
    if (!canDownloadAsAdmin && order.user._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, error: 'Not authorized.' });
    }

    const pdfBuffer = await generateInvoicePDF(order);
    
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=Invoice-${order.orderId}.pdf`);
    res.send(pdfBuffer);
  } catch (error) {
    next(error);
  }
};

const IST_OFFSET_MS = 330 * 60 * 1000;
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/**
 * Shared aggregator for Monthly & Yearly GST Invoice Reports.
 */
export const computeInvoiceReportData = ({
  orders = [],
  period = 'monthly',
  year,
  month,
  statusFilter = 'exclude_cancelled',
}) => {
  const normalizedPeriod = period === 'yearly' ? 'yearly' : 'monthly';
  const nowIst = new Date(Date.now() + IST_OFFSET_MS);
  const targetYear = Math.min(2100, Math.max(2020, parseInt(year, 10) || nowIst.getUTCFullYear()));
  const targetMonth = Math.min(12, Math.max(1, parseInt(month, 10) || (nowIst.getUTCMonth() + 1)));

  let cancelledInvoices = 0;
  let paidInvoices = 0;
  let pendingInvoices = 0;

  const includedOrders = [];
  for (const o of orders) {
    if (o.status === 'cancelled') cancelledInvoices++;
    if (statusFilter === 'exclude_cancelled' && o.status === 'cancelled') continue;
    if (statusFilter === 'paid' && o.paymentStatus !== 'paid') continue;
    if (statusFilter === 'delivered' && o.status !== 'delivered') continue;

    if (o.paymentStatus === 'paid') paidInvoices++;
    else if (o.status !== 'cancelled') pendingInvoices++;
    includedOrders.push(o);
  }

  const summary = {
    totalInvoices: includedOrders.length,
    paidInvoices,
    pendingInvoices,
    cancelledInvoices,
    subtotal: 0,
    discountTotal: 0,
    taxableTotal: 0,
    cgstTotal: 0,
    sgstTotal: 0,
    igstTotal: 0,
    taxTotal: 0,
    shippingTotal: 0,
    gatewayFeeTotal: 0,
    grossSales: 0,
  };

  const monthlyBreakdown = normalizedPeriod === 'yearly'
    ? MONTH_NAMES.map((monthName, idx) => ({
        month: idx + 1,
        monthName,
        invoiceCount: 0,
        subtotal: 0,
        discountTotal: 0,
        taxableTotal: 0,
        cgstTotal: 0,
        sgstTotal: 0,
        igstTotal: 0,
        taxTotal: 0,
        shippingTotal: 0,
        gatewayFeeTotal: 0,
        grossSales: 0,
      }))
    : null;

  const invoices = includedOrders.map((o) => {
    const subtotal = round2(o.subtotal || 0);
    const discount = round2(o.discount || 0);
    const taxableAmount = round2(Math.max(0, subtotal - discount));
    const cgstTotal = round2(o.cgstTotal || 0);
    const sgstTotal = round2(o.sgstTotal || 0);
    const igstTotal = round2(o.igstTotal || 0);
    const tax = round2(o.tax ?? (cgstTotal + sgstTotal + igstTotal));
    const shipping = round2(o.shipping || 0);
    const gatewayFee = round2(o.gatewayFee || 0);
    const total = round2(o.total || 0);

    summary.subtotal = round2(summary.subtotal + subtotal);
    summary.discountTotal = round2(summary.discountTotal + discount);
    summary.taxableTotal = round2(summary.taxableTotal + taxableAmount);
    summary.cgstTotal = round2(summary.cgstTotal + cgstTotal);
    summary.sgstTotal = round2(summary.sgstTotal + sgstTotal);
    summary.igstTotal = round2(summary.igstTotal + igstTotal);
    summary.taxTotal = round2(summary.taxTotal + tax);
    summary.shippingTotal = round2(summary.shippingTotal + shipping);
    summary.gatewayFeeTotal = round2(summary.gatewayFeeTotal + gatewayFee);
    summary.grossSales = round2(summary.grossSales + total);

    if (monthlyBreakdown) {
      const istCreated = new Date(new Date(o.createdAt).getTime() + IST_OFFSET_MS);
      const bucket = monthlyBreakdown[istCreated.getUTCMonth()];
      if (bucket) {
        bucket.invoiceCount += 1;
        bucket.subtotal = round2(bucket.subtotal + subtotal);
        bucket.discountTotal = round2(bucket.discountTotal + discount);
        bucket.taxableTotal = round2(bucket.taxableTotal + taxableAmount);
        bucket.cgstTotal = round2(bucket.cgstTotal + cgstTotal);
        bucket.sgstTotal = round2(bucket.sgstTotal + sgstTotal);
        bucket.igstTotal = round2(bucket.igstTotal + igstTotal);
        bucket.taxTotal = round2(bucket.taxTotal + tax);
        bucket.shippingTotal = round2(bucket.shippingTotal + shipping);
        bucket.gatewayFeeTotal = round2(bucket.gatewayFeeTotal + gatewayFee);
        bucket.grossSales = round2(bucket.grossSales + total);
      }
    }

    const addr = o.shippingAddress || {};
    const customerName = o.user?.name
      || `${addr.firstName || ''} ${addr.lastName || ''}`.trim()
      || 'Customer';

    return {
      _id: o._id,
      orderId: o.orderId,
      createdAt: o.createdAt,
      customerName,
      customerEmail: o.user?.email || '',
      companyName: addr.companyName || '',
      buyerGstin: addr.gstin || '',
      placeOfSupply: o.placeOfSupply || addr.state || '',
      paymentMethod: o.paymentMethod,
      paymentStatus: o.paymentStatus,
      status: o.status,
      itemsCount: Array.isArray(o.items) ? o.items.length : 0,
      subtotal,
      discount,
      taxableAmount,
      cgstTotal,
      sgstTotal,
      igstTotal,
      tax,
      shipping,
      gatewayFee,
      total,
    };
  });

  const statusLabels = {
    exclude_cancelled: 'Active Orders (Excl. Cancelled)',
    all: 'All Orders (Incl. Cancelled)',
    paid: 'Paid Invoices Only',
    delivered: 'Delivered Orders Only',
  };

  return {
    period: normalizedPeriod,
    year: targetYear,
    month: normalizedPeriod === 'monthly' ? targetMonth : null,
    label: normalizedPeriod === 'yearly'
      ? `${targetYear}`
      : `${MONTH_NAMES[targetMonth - 1]} ${targetYear}`,
    statusFilter,
    statusLabel: statusLabels[statusFilter] || statusLabels.exclude_cancelled,
    summary,
    monthlyBreakdown,
    invoices,
  };
};

const fetchReportForQuery = async (query) => {
  const period = query.period === 'yearly' ? 'yearly' : 'monthly';
  const nowIst = new Date(Date.now() + IST_OFFSET_MS);
  const year = Math.min(2100, Math.max(2020, parseInt(query.year, 10) || nowIst.getUTCFullYear()));
  const month = Math.min(12, Math.max(1, parseInt(query.month, 10) || (nowIst.getUTCMonth() + 1)));
  const statusFilter = query.statusFilter || 'exclude_cancelled';

  const startDate = period === 'yearly'
    ? new Date(Date.UTC(year, 0, 1, 0, 0, 0) - IST_OFFSET_MS)
    : new Date(Date.UTC(year, month - 1, 1, 0, 0, 0) - IST_OFFSET_MS);
  const endDate = period === 'yearly'
    ? new Date(Date.UTC(year + 1, 0, 1, 0, 0, 0) - IST_OFFSET_MS)
    : new Date(Date.UTC(year, month, 1, 0, 0, 0) - IST_OFFSET_MS);

  const orders = await Order.find({
    createdAt: { $gte: startDate, $lt: endDate },
  })
    .populate('user', 'name email')
    .sort({ createdAt: 1 })
    .lean();

  const currentYear = nowIst.getUTCFullYear();
  const availableYears = [];
  for (let y = Math.min(2024, year); y <= Math.max(currentYear, year); y++) {
    availableYears.push(y);
  }

  const report = computeInvoiceReportData({ orders, period, year, month, statusFilter });
  return { ...report, availableYears: availableYears.reverse() };
};

/**
 * GET /api/orders/reports/invoices — Monthly & Yearly Invoice Report (Admin)
 */
export const getInvoiceReport = async (req, res, next) => {
  try {
    const report = await fetchReportForQuery(req.query || {});
    res.json({ success: true, report });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/orders/reports/invoices/pdf — Download Monthly or Yearly Invoice Report PDF (Admin)
 */
export const downloadInvoiceReportPDF = async (req, res, next) => {
  try {
    const report = await fetchReportForQuery(req.query || {});
    const pdfBuffer = await generateInvoiceReportPDF(report);
    const suffix = report.period === 'yearly'
      ? `${report.year}`
      : `${report.year}-${String(report.month).padStart(2, '0')}`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=SnapDent-Invoice-Report-${suffix}.pdf`);
    res.send(pdfBuffer);
  } catch (error) {
    next(error);
  }
};
