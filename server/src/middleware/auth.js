import jwt from 'jsonwebtoken';
import User from '../models/User.js';

const COOKIE_NAME = 'snapdent_token';

/**
 * Parse token from HttpOnly cookie or Authorization Bearer header.
 */
const extractToken = (req) => {
  if (req.headers.cookie) {
    const cookies = req.headers.cookie.split(';');
    for (const part of cookies) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      const key = part.slice(0, idx).trim();
      if (key === COOKIE_NAME) {
        const val = decodeURIComponent(part.slice(idx + 1).trim());
        if (val && val !== 'null' && val !== 'undefined') return val;
      }
    }
  }

  if (req.headers.authorization?.startsWith('Bearer')) {
    const bearer = req.headers.authorization.split(' ')[1];
    if (bearer && bearer !== 'null' && bearer !== 'undefined') return bearer;
  }

  return null;
};

/**
 * Set JWT in an HttpOnly cookie (SameSite=None; Secure in production for cross-origin SPA).
 */
export const setAuthCookie = (res, token) => {
  const isProd = process.env.NODE_ENV === 'production';
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
    path: '/',
  });
};

/**
 * Clear JWT HttpOnly cookie on logout.
 */
export const clearAuthCookie = (res) => {
  const isProd = process.env.NODE_ENV === 'production';
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
  });
};

/**
 * Protect routes — require valid JWT token (cookie or Bearer header).
 */
export const protect = async (req, res, next) => {
  try {
    const token = extractToken(req);

    if (!token) {
      return res.status(401).json({ success: false, error: 'Not authorized. No token provided.' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);

    if (!user) {
      return res.status(401).json({ success: false, error: 'User no longer exists.' });
    }

    if (user.isActive === false || (user.role === 'admin' && (user.adminStatus === 'suspended' || user.adminStatus === 'removed' || user.adminStatus === 'pending'))) {
      return res.status(403).json({ success: false, error: 'Account is disabled or suspended. Contact Super Admin.' });
    }

    if (user.changedPasswordAfter && user.changedPasswordAfter(decoded.iat)) {
      return res.status(401).json({ success: false, error: 'Session is no longer valid. Please log in again.' });
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Restrict to admin users only.
 */
export const adminOnly = (req, res, next) => {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ success: false, error: 'Admin access required.' });
  }
  next();
};

/**
 * Optional auth — attach user if token exists, but don't reject.
 */
export const optionalAuth = async (req, res, next) => {
  try {
    const token = extractToken(req);

    if (token) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id);
      if (user && user.isActive !== false && !(user.changedPasswordAfter && user.changedPasswordAfter(decoded.iat))) {
        req.user = user;
      }
    }
  } catch {
    // Token invalid — that's fine, continue as guest
  }
  next();
};

/**
 * Generate JWT token for a user.
 */
export const generateToken = (userId) => {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  });
};
