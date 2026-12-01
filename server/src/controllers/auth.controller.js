import crypto from 'crypto';
import User from '../models/User.js';
import { generateToken, setAuthCookie, clearAuthCookie } from '../middleware/auth.js';
import { getPermissions } from '../middleware/permissions.js';
import { sendVerificationEmail, sendPasswordResetEmail } from '../services/email.service.js';

const getFrontendUrl = () =>
  (process.env.FRONTEND_URL || process.env.CLIENT_URL || 'https://snapdent.in')
    .split(',')[0]
    .trim()
    .replace(/\/$/, '');

/**
 * POST /api/auth/register — Customer signup
 */
export const register = async (req, res, next) => {
  try {
    const { name, email, password, confirmPassword } = req.body;
    const normalizedEmail = String(email || '').trim().toLowerCase();

    if (confirmPassword !== undefined && password !== confirmPassword) {
      return res.status(400).json({ success: false, error: 'Passwords do not match.' });
    }

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(400).json({ success: false, error: 'Email already registered.' });
    }

    // Explicitly assign role: 'customer' — never allow role escalation from req.body
    const user = await User.create({
      name: String(name || '').trim(),
      email: normalizedEmail,
      password,
      role: 'customer',
    });

    // Generate verification token and send email
    const verifyToken = user.createVerificationToken();
    await user.save({ validateBeforeSave: false });

    try {
      const verifyUrl = `${getFrontendUrl()}/verify-email/${verifyToken}`;
      await sendVerificationEmail(user.email, user.name, verifyUrl);
    } catch (emailErr) {
      console.error('Verification email failed:', emailErr.message);
      // Don't block registration if email fails
    }

    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    const token = generateToken(user._id);
    if (typeof res.cookie === 'function') setAuthCookie(res, token);

    res.status(201).json({
      success: true,
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isVerified: user.isVerified,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/login — Customer login
 */
export const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, error: 'Please provide email and password.' });
    }

    const user = await User.findOne({ email }).select('+password');
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ success: false, error: 'Invalid email or password.' });
    }

    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    const token = generateToken(user._id);
    if (typeof res.cookie === 'function') setAuthCookie(res, token);

    res.json({
      success: true,
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isVerified: user.isVerified,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/logout — Clear auth HttpOnly cookie
 */
export const logoutUser = (req, res) => {
  if (typeof res.clearCookie === 'function') clearAuthCookie(res);
  res.json({ success: true, message: 'Logged out successfully.' });
};

/**
 * POST /api/auth/admin/login — Admin login
 */
export const adminLogin = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, error: 'Please provide email and password.' });
    }

    // Allow both admin and vendor to log in through this endpoint
    const user = await User.findOne({ email, role: { $in: ['admin', 'vendor'] } }).select('+password');
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ success: false, error: 'Invalid credentials.' });
    }

    if (user.role === 'vendor') {
      if (user.approvalStatus === 'pending') {
        return res.status(403).json({
          success: false,
          error: 'Your vendor account is pending admin approval. You will receive access once approved.',
          approvalStatus: 'pending',
        });
      }
      if (user.approvalStatus === 'rejected') {
        return res.status(403).json({
          success: false,
          error: `Your vendor application was not approved.${user.rejectionReason ? ` Reason: ${user.rejectionReason}` : ''}`,
          approvalStatus: 'rejected',
          rejectionReason: user.rejectionReason,
        });
      }
    }

    if (user.role === 'admin') {
      if (user.adminStatus === 'pending') {
        return res.status(403).json({
          success: false,
          error: 'Please accept your administrator invitation link before signing in.',
        });
      }
      if (user.adminStatus === 'suspended' || user.adminStatus === 'removed') {
        return res.status(403).json({
          success: false,
          error: 'Administrator account is suspended or removed. Contact Super Admin.',
        });
      }
    }

    if (user.isActive === false) {
      return res.status(403).json({ success: false, error: 'Account is disabled. Contact admin.' });
    }

    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    const token = generateToken(user._id);
    if (typeof res.cookie === 'function') setAuthCookie(res, token);

    res.json({
      success: true,
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        adminRole: user.role === 'admin' ? (user.adminRole || 'admin') : undefined,
        adminStatus: user.role === 'admin' ? (user.adminStatus || 'active') : undefined,
        companyName: user.companyName || '',
        permissions: getPermissions(user),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/register-vendor — Public vendor registration
 */
export const registerVendor = async (req, res, next) => {
  try {
    const { name, email, password, phone, companyName, businessCategory, businessDescription, taxId } = req.body;

    if (!name || !email || !password || !companyName) {
      return res.status(400).json({ success: false, error: 'Name, email, password, and company name are required.' });
    }

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(400).json({ success: false, error: 'Email already registered.' });
    }

    const vendor = await User.create({
      name,
      email,
      password,
      phone: phone || '',
      companyName,
      businessCategory: businessCategory || '',
      businessDescription: businessDescription || '',
      taxId: taxId || '',
      role: 'vendor',
      approvalStatus: 'pending',
      isActive: false,
      permissions: ['product:view', 'product:create', 'product:update'],
    });

    res.status(201).json({
      success: true,
      message: 'Your vendor application has been submitted successfully and is pending administrator review.',
      vendor: {
        id: vendor._id,
        name: vendor.name,
        email: vendor.email,
        companyName: vendor.companyName,
        approvalStatus: vendor.approvalStatus,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/auth/me — Get current user profile
 */
export const getMe = async (req, res) => {
  const user = await User.findById(req.user._id);
  res.json({
    success: true,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      adminRole: user.role === 'admin' ? (user.adminRole || 'admin') : undefined,
      adminStatus: user.role === 'admin' ? (user.adminStatus || 'active') : undefined,
      companyName: user.companyName || '',
      permissions: getPermissions(user),
      addresses: user.addresses,
      isVerified: user.isVerified,
      isActive: user.isActive,
      createdAt: user.createdAt,
    },
  });
};

/**
 * PUT /api/auth/profile — Update profile
 */
export const updateProfile = async (req, res, next) => {
  try {
    const { name, phone, addresses } = req.body;
    const updates = {};
    if (name) updates.name = name;
    if (phone) updates.phone = phone;
    if (addresses) updates.addresses = addresses;

    const user = await User.findByIdAndUpdate(req.user._id, updates, {
      new: true,
      runValidators: true,
    });

    res.json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        addresses: user.addresses,
        isVerified: user.isVerified,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/forgot-password — Customer forgot password
 */
export const forgotPassword = async (req, res, next) => {
  try {
    const normalizedEmail = String(req.body.email || '').trim().toLowerCase();
    // Strictly restrict customer password recovery to customer accounts
    const user = await User.findOne({ email: normalizedEmail, role: 'customer' });

    if (!user) {
      // Generic response prevents email enumeration and role probing
      return res.json({
        success: true,
        message: 'If an account with that email exists, a password reset link has been sent.',
      });
    }

    const resetToken = user.createResetToken();
    await user.save({ validateBeforeSave: false });

    const resetUrl = `${getFrontendUrl()}/reset-password/${resetToken}`;

    try {
      await sendPasswordResetEmail(user.email, user.name, resetUrl);
    } catch (emailErr) {
      user.resetPasswordToken = undefined;
      user.resetPasswordExpires = undefined;
      await user.save({ validateBeforeSave: false });
      return res.status(500).json({ success: false, error: 'Failed to send reset email. Please try again later.' });
    }

    res.json({
      success: true,
      message: 'If an account with that email exists, a password reset link has been sent.',
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/reset-password/:token — Customer reset password
 */
export const resetPassword = async (req, res, next) => {
  try {
    const { password, confirmPassword } = req.body;

    if (!password || String(password).length < 6) {
      return res.status(400).json({ success: false, error: 'Password must be at least 6 characters.' });
    }

    if (confirmPassword !== undefined && password !== confirmPassword) {
      return res.status(400).json({ success: false, error: 'Passwords do not match.' });
    }

    const hashedToken = crypto.createHash('sha256').update(String(req.params.token)).digest('hex');

    // Strictly restrict to customer role; enforce expiration & single-use token
    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: Date.now() },
      role: 'customer',
    });

    if (!user) {
      return res.status(400).json({ success: false, error: 'Invalid or expired reset token.' });
    }

    user.password = password;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();

    res.json({
      success: true,
      message: 'Password reset successful. Please sign in with your new password.',
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/auth/verify-email/:token
 */
export const verifyEmail = async (req, res, next) => {
  try {
    const hashedToken = crypto.createHash('sha256').update(req.params.token).digest('hex');

    const user = await User.findOne({
      verificationToken: hashedToken,
      verificationTokenExpires: { $gt: Date.now() },
    });

    if (!user) {
      return res.status(400).json({ success: false, error: 'Invalid or expired verification token.' });
    }

    user.isVerified = true;
    user.verificationToken = undefined;
    user.verificationTokenExpires = undefined;
    await user.save({ validateBeforeSave: false });

    res.json({ success: true, message: 'Email verified successfully.' });
  } catch (error) {
    next(error);
  }
};
