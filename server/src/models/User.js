import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

const addressSchema = new mongoose.Schema({
  firstName: { type: String, required: true },
  lastName: { type: String, required: true },
  street: { type: String, required: true },
  city: { type: String, required: true },
  state: { type: String, required: true },
  postalCode: { type: String, required: true },
  phone: { type: String, required: true },
  isDefault: { type: Boolean, default: false },
}, { _id: true });

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true,
    maxlength: 100,
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email'],
  },
  password: {
    type: String,
    required: [function () { return this.adminStatus !== 'pending'; }, 'Password is required'],
    minlength: [6, 'Password must be at least 6 characters'],
    select: false, // Don't return password by default
  },
  phone: {
    type: String,
    trim: true,
  },
  role: {
    type: String,
    enum: ['customer', 'admin', 'vendor'],
    default: 'customer',
  },
  companyName: {
    type: String,
    trim: true,
  },
  businessCategory: {
    type: String,
    trim: true,
    default: '',
  },
  businessDescription: {
    type: String,
    default: '',
  },
  taxId: {
    type: String,
    trim: true,
    default: '',
  },
  approvalStatus: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'approved',
  },
  rejectionReason: {
    type: String,
    default: '',
  },
  approvedAt: {
    type: Date,
  },
  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  permissions: [{
    type: String,
  }],
  adminRole: {
    type: String,
    enum: ['super_admin', 'admin', 'product_manager', 'order_manager', 'support_manager', 'custom'],
    default: 'admin',
  },
  adminStatus: {
    type: String,
    enum: ['active', 'pending', 'suspended', 'removed'],
    default: 'active',
  },
  invitedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  invitationTokenHash: String,
  invitationExpires: Date,
  invitationAcceptedAt: Date,
  invitationRevokedAt: Date,
  lastLogin: {
    type: Date,
    default: null,
  },
  sessionInvalidatedAt: Date,
  isActive: {
    type: Boolean,
    default: true,
  },
  addresses: [addressSchema],
  cart: [{
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
    qty: { type: Number, default: 1, min: 1 },
    variant: { type: String, default: '' },
    note: { type: String, default: '', trim: true, maxlength: 500 },
  }],
  isVerified: {
    type: Boolean,
    default: false,
  },
  verificationToken: String,
  verificationTokenExpires: Date,
  resetPasswordToken: String,
  resetPasswordExpires: Date,
  passwordChangedAt: Date,
}, {
  timestamps: true,
});

// Hash password before save
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  if (!this.isNew) {
    this.passwordChangedAt = new Date(Date.now() - 1000);
  }
  next();
});

// Compare password
userSchema.methods.comparePassword = async function (candidatePassword) {
  if (!this.password) return false;
  return bcrypt.compare(candidatePassword, this.password);
};

// Check if password was changed or session was invalidated after JWT was issued
userSchema.methods.changedPasswordAfter = function (jwtTimestamp) {
  const cutoffMs = Math.max(
    this.passwordChangedAt ? this.passwordChangedAt.getTime() : 0,
    this.sessionInvalidatedAt ? this.sessionInvalidatedAt.getTime() : 0
  );
  if (cutoffMs > 0) {
    const cutoffSec = Math.floor(cutoffMs / 1000);
    return jwtTimestamp < cutoffSec;
  }
  return false;
};

// Generate secure admin invitation token (24-hour expiration)
userSchema.methods.createInvitationToken = function () {
  const token = crypto.randomBytes(32).toString('hex');
  this.invitationTokenHash = crypto.createHash('sha256').update(token).digest('hex');
  this.invitationExpires = Date.now() + 24 * 60 * 60 * 1000; // 24 hours
  this.invitationRevokedAt = undefined;
  return token;
};

// Generate email verification token
userSchema.methods.createVerificationToken = function () {
  const token = crypto.randomBytes(32).toString('hex');
  this.verificationToken = crypto.createHash('sha256').update(token).digest('hex');
  this.verificationTokenExpires = Date.now() + 24 * 60 * 60 * 1000; // 24 hours
  return token;
};

// Generate password reset token (15-minute expiration)
userSchema.methods.createResetToken = function () {
  const token = crypto.randomBytes(32).toString('hex');
  this.resetPasswordToken = crypto.createHash('sha256').update(token).digest('hex');
  this.resetPasswordExpires = Date.now() + 15 * 60 * 1000; // 15 minutes
  return token;
};



const User = mongoose.model('User', userSchema);
export default User;
