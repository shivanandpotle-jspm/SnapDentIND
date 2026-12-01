import crypto from 'crypto';
import User from '../models/User.js';
import AdminAuditLog from '../models/AdminAuditLog.js';
import {
  ALL_ADMIN_PERMISSIONS,
  ADMIN_ROLE_LABELS,
  ADMIN_ROLE_PERMISSIONS,
  getPermissions,
} from '../middleware/permissions.js';
import { sendAdminInvitationEmail } from '../services/email.service.js';

const VALID_ADMIN_ROLES = Object.keys(ADMIN_ROLE_LABELS);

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

const logAudit = async ({ actorId, targetId = null, action, metadata = {}, req }) => {
  try {
    await AdminAuditLog.create({
      actor: actorId,
      target: targetId,
      action,
      metadata,
      ipAddress: req?.ip || req?.headers?.['x-forwarded-for'] || '',
    });
  } catch (err) {
    console.error('Failed to write AdminAuditLog:', err.message);
  }
};

const computeInvitationStatus = (admin) => {
  if (admin.adminStatus === 'active' || admin.invitationAcceptedAt) {
    return admin.invitationAcceptedAt ? 'Accepted' : 'Direct';
  }
  if (admin.invitationRevokedAt) return 'Revoked';
  if (admin.adminStatus === 'pending') {
    if (admin.invitationExpires && new Date(admin.invitationExpires) < new Date()) {
      return 'Expired';
    }
    return 'Pending';
  }
  return 'Inactive';
};

const sanitizeAdmin = (admin) => ({
  id: admin._id,
  name: admin.name,
  email: admin.email,
  role: admin.role,
  adminRole: admin.adminRole || 'admin',
  roleLabel: ADMIN_ROLE_LABELS[admin.adminRole || 'admin'] || 'Admin',
  permissions: getPermissions(admin),
  adminStatus: admin.adminStatus || (admin.isActive === false ? 'suspended' : 'active'),
  invitationStatus: computeInvitationStatus(admin),
  invitedBy: admin.invitedBy
    ? { id: admin.invitedBy._id || admin.invitedBy, name: admin.invitedBy.name, email: admin.invitedBy.email }
    : null,
  invitationExpires: admin.invitationExpires || null,
  invitationAcceptedAt: admin.invitationAcceptedAt || null,
  lastLogin: admin.lastLogin || null,
  createdAt: admin.createdAt,
  updatedAt: admin.updatedAt,
});

const sanitizePermissionsForRole = (adminRole, requestedPermissions) => {
  if (adminRole === 'super_admin') {
    return [...ALL_ADMIN_PERMISSIONS];
  }
  if (Array.isArray(requestedPermissions) && requestedPermissions.length > 0) {
    return requestedPermissions.filter(
      (p) => ALL_ADMIN_PERMISSIONS.includes(p) && p !== 'admin:manage'
    );
  }
  return [...(ADMIN_ROLE_PERMISSIONS[adminRole] || ADMIN_ROLE_PERMISSIONS.admin)];
};

const countOtherActiveSuperAdmins = async (excludeUserId) => {
  return User.countDocuments({
    _id: { $ne: excludeUserId },
    role: 'admin',
    adminRole: 'super_admin',
    isActive: { $ne: false },
    $or: [{ adminStatus: 'active' }, { adminStatus: { $exists: false } }],
  });
};

/**
 * GET /api/admin/admins/super-admin-status — Check if a Super Admin already exists
 */
export const getSuperAdminStatus = async (req, res, next) => {
  try {
    const superAdminExists = Boolean(
      await User.exists({
        role: 'admin',
        adminRole: 'super_admin',
        adminStatus: { $ne: 'removed' },
      })
    );
    res.json({
      success: true,
      superAdminExists,
      secretConfigured: Boolean(process.env.ADMIN_SETUP_SECRET),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/admins/claim-super-admin — One-time migration of primary admin to Super Admin
 * Protected by ADMIN_SETUP_SECRET and permanently disabled once any Super Admin exists.
 */
export const claimSuperAdmin = async (req, res, next) => {
  try {
    const expectedSecret = process.env.ADMIN_SETUP_SECRET;
    if (!expectedSecret) {
      return res.status(503).json({
        success: false,
        error: 'ADMIN_SETUP_SECRET is not configured in the server environment variables.',
      });
    }

    const superAdminExists = await User.exists({
      role: 'admin',
      adminRole: 'super_admin',
      adminStatus: { $ne: 'removed' },
    });
    if (superAdminExists) {
      return res.status(403).json({
        success: false,
        error: 'A Super Admin already exists. One-time migration is permanently disabled.',
      });
    }

    if (req.user.role !== 'admin' || (req.user.adminRole && req.user.adminRole !== 'admin')) {
      return res.status(403).json({
        success: false,
        error: 'Only the legacy primary admin account can claim Super Admin.',
      });
    }

    const providedSecret = req.headers?.['x-setup-secret'] || req.body?.setupSecret;
    if (!providedSecret || !constantTimeEqual(providedSecret, expectedSecret)) {
      return res.status(403).json({
        success: false,
        error: 'Invalid ADMIN_SETUP_SECRET.',
      });
    }

    const admin = await User.findById(req.user._id);
    admin.adminRole = 'super_admin';
    admin.adminStatus = 'active';
    admin.isActive = true;
    admin.permissions = [...ALL_ADMIN_PERMISSIONS];
    await admin.save({ validateBeforeSave: false });

    await logAudit({
      actorId: admin._id,
      targetId: admin._id,
      action: 'ADMIN_ROLE_CHANGED',
      metadata: {
        email: admin.email,
        adminRole: 'super_admin',
        reason: 'Primary admin migrated to Super Admin',
      },
      req,
    });

    res.json({
      success: true,
      message: 'You have been promoted to Super Admin! Admin Management is now unlocked.',
      user: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        adminRole: 'super_admin',
        adminStatus: 'active',
        permissions: [...ALL_ADMIN_PERMISSIONS],
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/admin/admins/permissions — Metadata for roles & permissions
 */
export const getPermissionMetadata = async (req, res) => {
  res.json({
    success: true,
    roles: VALID_ADMIN_ROLES.map((key) => ({
      value: key,
      label: ADMIN_ROLE_LABELS[key],
      defaultPermissions: ADMIN_ROLE_PERMISSIONS[key],
    })),
    allPermissions: ALL_ADMIN_PERMISSIONS,
  });
};

/**
 * GET /api/admin/admins — List all admin accounts
 */
export const listAdmins = async (req, res, next) => {
  try {
    const { search, status, role } = req.query;
    const filter = { role: 'admin' };

    if (status && status !== 'all') {
      filter.adminStatus = status;
    } else {
      // Hide soft-removed admins unless explicitly requested
      filter.adminStatus = { $ne: 'removed' };
    }

    if (role && role !== 'all') {
      filter.adminRole = role;
    }

    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
      ];
    }

    const admins = await User.find(filter)
      .select('-password -invitationTokenHash -resetPasswordToken')
      .populate('invitedBy', 'name email')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      count: admins.length,
      admins: admins.map(sanitizeAdmin),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/admins/invite — Invite a new administrator (Super Admin only)
 */
export const inviteAdmin = async (req, res, next) => {
  try {
    const { name, email, adminRole = 'admin', permissions } = req.body;
    const normalizedEmail = String(email || '').trim().toLowerCase();

    if (!normalizedEmail) {
      return res.status(400).json({ success: false, error: 'Valid email address is required.' });
    }

    if (!VALID_ADMIN_ROLES.includes(adminRole)) {
      return res.status(400).json({ success: false, error: 'Invalid admin role specified.' });
    }

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      if (existing.adminStatus === 'pending') {
        return res.status(400).json({
          success: false,
          error: 'An invitation is already pending for this email. Use Resend Invitation instead.',
        });
      }
      return res.status(400).json({
        success: false,
        error: 'An account with this email address already exists.',
      });
    }

    const assignedPermissions = sanitizePermissionsForRole(adminRole, permissions);
    const displayName = String(name || '').trim() || normalizedEmail.split('@')[0];

    const newAdmin = new User({
      name: displayName,
      email: normalizedEmail,
      role: 'admin',
      adminRole,
      permissions: assignedPermissions,
      adminStatus: 'pending',
      isActive: false,
      isVerified: false,
      invitedBy: req.user._id,
    });

    const rawInviteToken = newAdmin.createInvitationToken();
    await newAdmin.save();

    const inviteUrl = `${getFrontendUrl()}/admin/accept-invitation/${rawInviteToken}`;

    try {
      await sendAdminInvitationEmail(newAdmin.email, {
        inviteeName: name ? displayName : '',
        inviterName: req.user.name || 'SnapDent Super Admin',
        roleLabel: ADMIN_ROLE_LABELS[adminRole] || 'Admin',
        inviteUrl,
        expiresHours: 24,
      });
    } catch (emailErr) {
      // Roll back the unsent pending record so the Super Admin can retry after fixing email config
      await User.findByIdAndDelete(newAdmin._id);
      return res.status(500).json({
        success: false,
        error: `Failed to send invitation email: ${emailErr.message}`,
      });
    }

    await logAudit({
      actorId: req.user._id,
      targetId: newAdmin._id,
      action: 'ADMIN_INVITED',
      metadata: {
        email: newAdmin.email,
        adminRole,
        permissions: assignedPermissions,
      },
      req,
    });

    res.status(201).json({
      success: true,
      message: `Invitation sent to ${newAdmin.email}.`,
      admin: sanitizeAdmin(newAdmin),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/admin/admins/accept-invitation/:token — Verify invitation token before showing form
 */
export const validateInvitationToken = async (req, res, next) => {
  try {
    const hashedToken = crypto.createHash('sha256').update(String(req.params.token)).digest('hex');

    const admin = await User.findOne({
      role: 'admin',
      adminStatus: 'pending',
      invitationTokenHash: hashedToken,
      invitationExpires: { $gt: Date.now() },
      invitationRevokedAt: { $exists: false },
    }).select('name email adminRole invitationExpires');

    if (!admin) {
      return res.status(400).json({
        success: false,
        error: 'This invitation link is invalid, expired, revoked, or has already been used.',
      });
    }

    res.json({
      success: true,
      invitation: {
        name: admin.name,
        email: admin.email,
        adminRole: admin.adminRole || 'admin',
        roleLabel: ADMIN_ROLE_LABELS[admin.adminRole || 'admin'] || 'Admin',
        expiresAt: admin.invitationExpires,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/admins/accept-invitation/:token — Accept invitation and activate admin account
 */
export const acceptInvitation = async (req, res, next) => {
  try {
    const { name, password, confirmPassword } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, error: 'Full name is required.' });
    }
    if (!password || String(password).length < 6) {
      return res.status(400).json({ success: false, error: 'Password must be at least 6 characters.' });
    }
    if (confirmPassword !== undefined && password !== confirmPassword) {
      return res.status(400).json({ success: false, error: 'Passwords do not match.' });
    }

    const hashedToken = crypto.createHash('sha256').update(String(req.params.token)).digest('hex');

    const admin = await User.findOne({
      role: 'admin',
      adminStatus: 'pending',
      invitationTokenHash: hashedToken,
      invitationExpires: { $gt: Date.now() },
      invitationRevokedAt: { $exists: false },
    });

    if (!admin) {
      return res.status(400).json({
        success: false,
        error: 'This invitation link is invalid, expired, revoked, or has already been used.',
      });
    }

    // Never accept role or permissions from req.body — preserve Super Admin's assignment
    admin.name = String(name).trim();
    admin.password = password;
    admin.adminStatus = 'active';
    admin.isActive = true;
    admin.isVerified = true;
    admin.invitationAcceptedAt = new Date();
    admin.invitationTokenHash = undefined;
    admin.invitationExpires = undefined;
    admin.invitationRevokedAt = undefined;

    await admin.save();

    await logAudit({
      actorId: admin._id,
      targetId: admin._id,
      action: 'INVITATION_ACCEPTED',
      metadata: {
        email: admin.email,
        adminRole: admin.adminRole,
      },
      req,
    });

    res.json({
      success: true,
      message: 'Your administrator account has been activated. Please sign in.',
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/admins/resend-invitation/:id — Regenerate token & resend invite email
 */
export const resendInvitation = async (req, res, next) => {
  try {
    const admin = await User.findOne({ _id: req.params.id, role: 'admin' });
    if (!admin) {
      return res.status(404).json({ success: false, error: 'Administrator record not found.' });
    }
    if (admin.adminStatus !== 'pending') {
      return res.status(400).json({ success: false, error: 'Only pending invitations can be resent.' });
    }

    const rawInviteToken = admin.createInvitationToken();
    await admin.save({ validateBeforeSave: false });

    const inviteUrl = `${getFrontendUrl()}/admin/accept-invitation/${rawInviteToken}`;

    await sendAdminInvitationEmail(admin.email, {
      inviteeName: admin.name,
      inviterName: req.user.name || 'SnapDent Super Admin',
      roleLabel: ADMIN_ROLE_LABELS[admin.adminRole || 'admin'] || 'Admin',
      inviteUrl,
      expiresHours: 24,
    });

    await logAudit({
      actorId: req.user._id,
      targetId: admin._id,
      action: 'INVITATION_RESENT',
      metadata: { email: admin.email },
      req,
    });

    res.json({
      success: true,
      message: `A fresh invitation has been sent to ${admin.email}.`,
      admin: sanitizeAdmin(admin),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/admins/revoke-invitation/:id — Revoke a pending invitation
 */
export const revokeInvitation = async (req, res, next) => {
  try {
    const admin = await User.findOne({ _id: req.params.id, role: 'admin' });
    if (!admin) {
      return res.status(404).json({ success: false, error: 'Administrator record not found.' });
    }
    if (admin.adminStatus !== 'pending') {
      return res.status(400).json({ success: false, error: 'Only pending invitations can be revoked.' });
    }

    admin.invitationTokenHash = undefined;
    admin.invitationExpires = undefined;
    admin.invitationRevokedAt = new Date();
    admin.adminStatus = 'removed';
    admin.isActive = false;
    await admin.save({ validateBeforeSave: false });

    await logAudit({
      actorId: req.user._id,
      targetId: admin._id,
      action: 'INVITATION_REVOKED',
      metadata: { email: admin.email },
      req,
    });

    res.json({
      success: true,
      message: `Invitation for ${admin.email} has been revoked.`,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/admin/admins/:id — Edit admin name, role, permissions, or status
 */
export const updateAdmin = async (req, res, next) => {
  try {
    const { name, adminRole, permissions, adminStatus } = req.body;
    const admin = await User.findOne({ _id: req.params.id, role: 'admin' });

    if (!admin) {
      return res.status(404).json({ success: false, error: 'Administrator not found.' });
    }

    if (admin.adminStatus === 'removed') {
      return res.status(400).json({ success: false, error: 'Cannot edit a removed administrator.' });
    }

    const isSelf = admin._id.toString() === req.user._id.toString();

    if (adminRole && !VALID_ADMIN_ROLES.includes(adminRole)) {
      return res.status(400).json({ success: false, error: 'Invalid admin role.' });
    }

    // Prevent demoting or suspending the last active Super Admin
    const isCurrentlySuperAdmin = admin.adminRole === 'super_admin' && admin.adminStatus === 'active';
    const wouldLoseSuperAdmin =
      (adminRole && adminRole !== 'super_admin') ||
      (adminStatus && adminStatus !== 'active');

    if (isCurrentlySuperAdmin && wouldLoseSuperAdmin) {
      const otherSupers = await countOtherActiveSuperAdmins(admin._id);
      if (otherSupers === 0) {
        return res.status(400).json({
          success: false,
          error: 'Cannot demote or suspend the last active Super Admin.',
        });
      }
      if (isSelf) {
        return res.status(400).json({
          success: false,
          error: 'You cannot demote or suspend your own active Super Admin account.',
        });
      }
    }

    const prevRole = admin.adminRole;
    const prevPerms = JSON.stringify(admin.permissions || []);

    if (name !== undefined && String(name).trim()) {
      admin.name = String(name).trim();
    }

    let securityChanged = false;
    if (adminRole !== undefined) {
      if (admin.adminRole !== adminRole) securityChanged = true;
      admin.adminRole = adminRole;
      admin.permissions = sanitizePermissionsForRole(adminRole, permissions);
    } else if (permissions !== undefined) {
      admin.permissions = sanitizePermissionsForRole(admin.adminRole || 'admin', permissions);
      if (JSON.stringify(admin.permissions) !== prevPerms) securityChanged = true;
    }

    if (adminStatus !== undefined && ['active', 'suspended'].includes(adminStatus) && admin.adminStatus !== 'pending') {
      if (admin.adminStatus !== adminStatus) securityChanged = true;
      admin.adminStatus = adminStatus;
      admin.isActive = adminStatus === 'active';
    }

    if (securityChanged) {
      // Immediately invalidate existing JWT sessions for the target admin
      admin.sessionInvalidatedAt = new Date();
    }

    await admin.save({ validateBeforeSave: false });

    const action =
      adminRole !== undefined && prevRole !== adminRole
        ? 'ADMIN_ROLE_CHANGED'
        : permissions !== undefined
          ? 'ADMIN_PERMISSIONS_UPDATED'
          : 'ADMIN_UPDATED';

    await logAudit({
      actorId: req.user._id,
      targetId: admin._id,
      action,
      metadata: {
        email: admin.email,
        adminRole: admin.adminRole,
        permissions: admin.permissions,
        adminStatus: admin.adminStatus,
      },
      req,
    });

    res.json({
      success: true,
      message: 'Administrator updated successfully.',
      admin: sanitizeAdmin(admin),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/admin/admins/:id/status — Suspend or Reactivate an administrator
 */
export const updateAdminStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!['active', 'suspended'].includes(status)) {
      return res.status(400).json({ success: false, error: 'Status must be active or suspended.' });
    }

    const admin = await User.findOne({ _id: req.params.id, role: 'admin' });
    if (!admin || admin.adminStatus === 'removed') {
      return res.status(404).json({ success: false, error: 'Administrator not found.' });
    }
    if (admin.adminStatus === 'pending') {
      return res.status(400).json({ success: false, error: 'Pending administrators must accept their invitation first.' });
    }

    if (admin._id.toString() === req.user._id.toString() && status === 'suspended') {
      return res.status(400).json({ success: false, error: 'You cannot suspend your own account.' });
    }

    if (status === 'suspended' && admin.adminRole === 'super_admin') {
      const otherSupers = await countOtherActiveSuperAdmins(admin._id);
      if (otherSupers === 0) {
        return res.status(400).json({ success: false, error: 'Cannot suspend the last active Super Admin.' });
      }
    }

    admin.adminStatus = status;
    admin.isActive = status === 'active';
    admin.sessionInvalidatedAt = new Date();
    await admin.save({ validateBeforeSave: false });

    await logAudit({
      actorId: req.user._id,
      targetId: admin._id,
      action: status === 'suspended' ? 'ADMIN_SUSPENDED' : 'ADMIN_REACTIVATED',
      metadata: { email: admin.email },
      req,
    });

    res.json({
      success: true,
      message: status === 'suspended' ? `${admin.email} suspended.` : `${admin.email} reactivated.`,
      admin: sanitizeAdmin(admin),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/admin/admins/:id — Soft-remove an administrator
 */
export const removeAdmin = async (req, res, next) => {
  try {
    const admin = await User.findOne({ _id: req.params.id, role: 'admin' });
    if (!admin || admin.adminStatus === 'removed') {
      return res.status(404).json({ success: false, error: 'Administrator not found.' });
    }

    if (admin._id.toString() === req.user._id.toString()) {
      return res.status(400).json({ success: false, error: 'You cannot remove your own account.' });
    }

    if (admin.adminRole === 'super_admin' && admin.adminStatus === 'active') {
      const otherSupers = await countOtherActiveSuperAdmins(admin._id);
      if (otherSupers === 0) {
        return res.status(400).json({ success: false, error: 'Cannot remove the last active Super Admin.' });
      }
    }

    admin.adminStatus = 'removed';
    admin.isActive = false;
    admin.invitationTokenHash = undefined;
    admin.invitationExpires = undefined;
    admin.sessionInvalidatedAt = new Date();
    await admin.save({ validateBeforeSave: false });

    await logAudit({
      actorId: req.user._id,
      targetId: admin._id,
      action: 'ADMIN_REMOVED',
      metadata: { email: admin.email, previousRole: admin.adminRole },
      req,
    });

    res.json({
      success: true,
      message: `Administrator ${admin.email} has been removed.`,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/admin/admins/audit-logs — Fetch recent administrative audit logs
 */
export const getAuditLogs = async (req, res, next) => {
  try {
    const logs = await AdminAuditLog.find()
      .populate('actor', 'name email adminRole')
      .populate('target', 'name email adminRole')
      .sort({ createdAt: -1 })
      .limit(100);

    res.json({
      success: true,
      logs: logs.map((log) => ({
        id: log._id,
        action: log.action,
        actor: log.actor ? { id: log.actor._id, name: log.actor.name, email: log.actor.email } : null,
        target: log.target ? { id: log.target._id, name: log.target.name, email: log.target.email } : null,
        metadata: log.metadata,
        createdAt: log.createdAt,
      })),
    });
  } catch (error) {
    next(error);
  }
};
