/**
 * Role-based & permission-based authorization middleware.
 * Supports multi-admin roles (super_admin, admin, product_manager, order_manager, support_manager, custom)
 * alongside vendor and customer roles.
 */

export const ALL_ADMIN_PERMISSIONS = [
  'admin:manage',
  'product:view',
  'product:create',
  'product:update',
  'product:delete',
  'product:approve',
  'category:manage',
  'inventory:manage',
  'order:view',
  'order:update',
  'customer:view',
  'vendor:manage',
  'message:manage',
  'discount:manage',
  'banner:manage',
  'review:manage',
  'settings:manage',
  'payment:manage',
  'analytics:view',
  'user:manage',
  'payout:manage',
];

export const ADMIN_ROLE_LABELS = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  product_manager: 'Product Manager',
  order_manager: 'Order Manager',
  support_manager: 'Support Manager',
  custom: 'Custom Role',
};

export const ADMIN_ROLE_PERMISSIONS = {
  super_admin: [...ALL_ADMIN_PERMISSIONS],
  admin: ALL_ADMIN_PERMISSIONS.filter(p => p !== 'admin:manage'),
  product_manager: [
    'product:view',
    'product:create',
    'product:update',
    'product:delete',
    'category:manage',
    'inventory:manage',
  ],
  order_manager: [
    'order:view',
    'order:update',
    'analytics:view',
  ],
  support_manager: [
    'customer:view',
    'order:view',
    'message:manage',
  ],
  custom: [],
};

const rolePermissions = {
  admin: ADMIN_ROLE_PERMISSIONS.admin,
  vendor: [
    'product:create', 'product:view', 'product:update',
  ],
  customer: [],
};

/**
 * Get effective permissions for a user.
 */
export const getPermissions = (user) => {
  if (!user) return [];

  if (user.role === 'admin') {
    const adminRole = user.adminRole || 'admin';
    if (adminRole === 'super_admin') {
      return [...ALL_ADMIN_PERMISSIONS];
    }
    if (Array.isArray(user.permissions) && user.permissions.length > 0) {
      // Never allow non-super_admin to gain admin:manage even if injected in DB
      return user.permissions.filter(p => p !== 'admin:manage');
    }
    return ADMIN_ROLE_PERMISSIONS[adminRole] || rolePermissions.admin;
  }

  if (Array.isArray(user.permissions) && user.permissions.length > 0) {
    return user.permissions;
  }
  return rolePermissions[user.role] || [];
};

/**
 * Middleware: require Super Admin role.
 */
export const requireSuperAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required.' });
  }
  if (req.user.role !== 'admin' || req.user.adminRole !== 'super_admin') {
    return res.status(403).json({ success: false, error: 'Super Admin access required.' });
  }
  next();
};

/**
 * Middleware: require one of the listed roles.
 */
export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required.' });
  }
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ success: false, error: 'Insufficient role.' });
  }
  next();
};

/**
 * Middleware: require a specific permission (vendors also obey their assigned permissions).
 */
export const requirePermission = (permission) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required.' });
  }
  const perms = getPermissions(req.user);
  if (!perms.includes(permission)) {
    return res.status(403).json({ success: false, error: `Permission denied: ${permission}` });
  }
  next();
};

/**
 * Middleware: require at least one of the specified permissions.
 */
export const requireAnyPermission = (...permissions) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required.' });
  }
  const perms = getPermissions(req.user);
  if (!permissions.some(p => perms.includes(p))) {
    return res.status(403).json({ success: false, error: 'Permission denied.' });
  }
  next();
};

/**
 * All available permissions (for vendor/admin UIs).
 */
export const ALL_PERMISSIONS = [
  'product:create', 'product:view', 'product:update', 'product:delete', 'product:approve',
  'user:manage', 'vendor:manage', 'payout:manage', 'analytics:view',
];

export const DEFAULT_VENDOR_PERMISSIONS = rolePermissions.vendor;
