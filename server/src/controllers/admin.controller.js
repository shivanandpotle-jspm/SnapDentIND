import crypto from 'crypto';
import Product from '../models/Product.js';
import Order from '../models/Order.js';
import User from '../models/User.js';
import Category from '../models/Category.js';
import Settings from '../models/Settings.js';
import {
  sendAdminPasswordResetEmail,
  sendAdminSetupConfirmationEmail,
} from '../services/email.service.js';
import { ADMIN_ROLE_PERMISSIONS } from '../middleware/permissions.js';

const getFrontendUrl = () =>
  (process.env.FRONTEND_URL || process.env.CLIENT_URL || 'https://snapdent.in')
    .split(',')[0]
    .trim()
    .replace(/\/$/, '');

const constantTimeEqual = (a, b) => {
  const hashA = crypto.createHash('sha256').update(String(a || '')).digest();
  const hashB = crypto.createHash('sha256').update(String(b || '')).digest();
  return crypto.timingSafeEqual(hashA, hashB);
};

/**
 * GET /api/admin/setup/status — Check if initial one-time admin setup is still available
 */
export const getAdminSetupStatus = async (req, res, next) => {
  try {
    const adminExists = Boolean(await User.exists({ role: 'admin' }));
    const secretConfigured = Boolean(process.env.ADMIN_SETUP_SECRET);
    res.json({
      success: true,
      setupAvailable: !adminExists && secretConfigured,
      adminExists,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/setup — One-time initial admin creation protected by ADMIN_SETUP_SECRET
 * Permanently disables itself once any admin account exists in the database.
 */
export const setupInitialAdmin = async (req, res, next) => {
  try {
    const expectedSecret = process.env.ADMIN_SETUP_SECRET;
    if (!expectedSecret) {
      return res.status(503).json({
        success: false,
        error: 'Initial admin setup is disabled because ADMIN_SETUP_SECRET is not configured.',
      });
    }

    const adminExists = await User.exists({ role: 'admin' });
    if (adminExists) {
      return res.status(403).json({
        success: false,
        error: 'Initial admin setup has already been completed and is permanently disabled.',
      });
    }

    const providedSecret = req.headers['x-setup-secret'] || req.body.setupSecret;
    if (!providedSecret || !constantTimeEqual(providedSecret, expectedSecret)) {
      return res.status(403).json({
        success: false,
        error: 'Invalid setup secret.',
      });
    }

    const { name, email, password, confirmPassword } = req.body;
    const normalizedEmail = String(email || '').trim().toLowerCase();

    if (!name || !normalizedEmail || !password) {
      return res.status(400).json({
        success: false,
        error: 'Full name, email address, and password are required.',
      });
    }

    if (String(password).length < 6) {
      return res.status(400).json({
        success: false,
        error: 'Password must be at least 6 characters.',
      });
    }

    if (confirmPassword !== undefined && password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        error: 'Passwords do not match.',
      });
    }

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        error: 'An account with this email already exists.',
      });
    }

    const admin = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      password,
      role: 'admin',
      adminRole: 'super_admin',
      adminStatus: 'active',
      permissions: [...ADMIN_ROLE_PERMISSIONS.super_admin],
      isVerified: true,
      isActive: true,
    });

    try {
      const adminLoginUrl = `${getFrontendUrl()}/admin/login`;
      await sendAdminSetupConfirmationEmail(admin.email, admin.name, adminLoginUrl);
    } catch (emailErr) {
      console.error('Admin setup confirmation email failed:', emailErr.message);
    }

    res.status(201).json({
      success: true,
      message: 'Initial administrator account created. Setup is now permanently disabled.',
      user: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/forgot-password — Admin password recovery
 */
export const adminForgotPassword = async (req, res, next) => {
  try {
    const normalizedEmail = String(req.body.email || '').trim().toLowerCase();
    // Strictly restrict to admin accounts only
    const admin = await User.findOne({ email: normalizedEmail, role: 'admin' });

    if (!admin) {
      return res.json({
        success: true,
        message: 'If an administrator account with that email exists, a password reset link has been sent.',
      });
    }

    const resetToken = admin.createResetToken();
    await admin.save({ validateBeforeSave: false });

    const resetUrl = `${getFrontendUrl()}/admin/reset-password/${resetToken}`;

    try {
      await sendAdminPasswordResetEmail(admin.email, admin.name, resetUrl);
    } catch (emailErr) {
      admin.resetPasswordToken = undefined;
      admin.resetPasswordExpires = undefined;
      await admin.save({ validateBeforeSave: false });
      return res.status(500).json({
        success: false,
        error: 'Failed to send password reset email. Please check email configuration.',
      });
    }

    res.json({
      success: true,
      message: 'If an administrator account with that email exists, a password reset link has been sent.',
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/reset-password/:token — Admin reset password (single-use, 15m expiry)
 */
export const adminResetPassword = async (req, res, next) => {
  try {
    const { password, confirmPassword } = req.body;

    if (!password || String(password).length < 6) {
      return res.status(400).json({ success: false, error: 'Password must be at least 6 characters.' });
    }

    if (confirmPassword !== undefined && password !== confirmPassword) {
      return res.status(400).json({ success: false, error: 'Passwords do not match.' });
    }

    const hashedToken = crypto.createHash('sha256').update(String(req.params.token)).digest('hex');

    // Strictly restrict to admin role; enforce expiration & single-use
    const admin = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: Date.now() },
      role: 'admin',
    });

    if (!admin) {
      return res.status(400).json({ success: false, error: 'Invalid or expired admin reset token.' });
    }

    admin.password = password;
    admin.resetPasswordToken = undefined;
    admin.resetPasswordExpires = undefined;
    await admin.save();

    res.json({
      success: true,
      message: 'Admin password reset successful. Please sign in with your new password.',
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/admin/dashboard — Dashboard stats
 */
export const getDashboardStats = async (req, res, next) => {
  try {
    const [totalProducts, totalOrders, totalCustomers, categories] = await Promise.all([
      Product.countDocuments(),
      Order.countDocuments(),
      User.countDocuments({ role: 'customer' }),
      Category.countDocuments({ isActive: true }),
    ]);

    const inStock = await Product.countDocuments({ inStock: true });
    const outOfStock = totalProducts - inStock;

    // Revenue calculation
    const revenueResult = await Order.aggregate([
      { $match: { paymentStatus: 'paid' } },
      { $group: { _id: null, total: { $sum: '$total' } } },
    ]);
    const totalRevenue = revenueResult[0]?.total || 0;

    // Pending orders
    const pendingOrders = await Order.countDocuments({ status: 'pending' });

    // Recent orders
    const recentOrders = await Order.find()
      .populate('user', 'name email')
      .sort({ createdAt: -1 })
      .limit(5)
      .lean();

    res.json({
      success: true,
      stats: {
        totalProducts,
        totalOrders,
        totalCustomers,
        totalRevenue,
        inStock,
        outOfStock,
        pendingOrders,
        categories,
      },
      recentOrders,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/admin/customers — List customers
 */
export const getCustomers = async (req, res, next) => {
  try {
    const { search } = req.query;
    const filter = { role: 'customer' };

    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
      ];
    }

    const customers = await User.find(filter)
      .select('-password')
      .sort({ createdAt: -1 })
      .lean();

    // Enrich with order data
    const enriched = await Promise.all(
      customers.map(async (customer) => {
        const orders = await Order.find({ user: customer._id });
        const totalSpent = orders.reduce((sum, o) => sum + o.total, 0);
        return {
          ...customer,
          orderCount: orders.length,
          totalSpent,
          lastOrder: orders[0]?.createdAt || null,
        };
      })
    );

    res.json({ success: true, customers: enriched });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/admin/settings — Get store settings
 */
export const getSettings = async (req, res, next) => {
  try {
    const settings = await Settings.getStoreSettings();
    res.json({ success: true, settings });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/admin/settings — Update store settings
 */
export const updateSettings = async (req, res, next) => {
  try {
    const allowedFields = [
      'storeName', 'contactEmail', 'contactPhone', 'address', 'currency',
      'lowStockThreshold', 'taxRate', 'gstin', 'razorpayEnabled', 'codEnabled',
      'razorpayLabel', 'customerPaysGatewayFee', 'gatewayFeePercent',
      'freeShippingThreshold', 'flatShippingFee', 'deliveryWindow', 'dispatchCutoff',
      'orderEmailAlerts', 'adminOrderAlerts', 'lowStockAlerts', 'vendorAlertEmails',
    ];
    const updates = {};
    for (const key of allowedFields) {
      if (req.body && req.body[key] !== undefined) {
        updates[key] = req.body[key];
      }
    }
    if (updates.gstin !== undefined) {
      updates.gstin = String(updates.gstin).trim().toUpperCase();
    }
    if (updates.gatewayFeePercent !== undefined) {
      const fee = Number(updates.gatewayFeePercent);
      if (!Number.isFinite(fee) || fee < 0 || fee > 15) {
        return res.status(400).json({ success: false, error: 'Gateway charge % must be between 0 and 15.' });
      }
      updates.gatewayFeePercent = Math.round(fee * 100) / 100;
    }

    const saved = await Settings.findOneAndUpdate(
      { key: 'default' },
      { $set: updates, $setOnInsert: { key: 'default' } },
      { new: true, upsert: true, lean: true }
    );
    res.json({ success: true, message: 'Settings updated.', settings: saved });
  } catch (error) {
    next(error);
  }
};
