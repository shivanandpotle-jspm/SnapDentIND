import mongoose from 'mongoose';

const adminAuditLogSchema = new mongoose.Schema({
  actor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  target: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
    index: true,
  },
  action: {
    type: String,
    required: true,
    enum: [
      'ADMIN_INVITED',
      'INVITATION_ACCEPTED',
      'INVITATION_REVOKED',
      'INVITATION_RESENT',
      'ADMIN_UPDATED',
      'ADMIN_ROLE_CHANGED',
      'ADMIN_PERMISSIONS_UPDATED',
      'ADMIN_SUSPENDED',
      'ADMIN_REACTIVATED',
      'ADMIN_REMOVED',
    ],
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {},
  },
  ipAddress: {
    type: String,
    default: '',
  },
}, {
  timestamps: true,
});

adminAuditLogSchema.index({ createdAt: -1 });

const AdminAuditLog = mongoose.model('AdminAuditLog', adminAuditLogSchema);
export default AdminAuditLog;
