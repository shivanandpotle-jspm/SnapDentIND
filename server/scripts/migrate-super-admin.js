import 'dotenv/config';
import mongoose from 'mongoose';
import User from '../src/models/User.js';
import { ADMIN_ROLE_PERMISSIONS } from '../src/middleware/permissions.js';

const targetEmail = process.argv[2]?.trim().toLowerCase();

if (!targetEmail) {
  console.error('Usage: node server/scripts/migrate-super-admin.js <primary-admin-email>');
  process.exit(1);
}

const uri = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/snapdent';

try {
  await mongoose.connect(uri);
  const admin = await User.findOne({ email: targetEmail, role: 'admin' });

  if (!admin) {
    console.error(`No admin account found with email: ${targetEmail}`);
    process.exit(1);
  }

  admin.adminRole = 'super_admin';
  admin.adminStatus = 'active';
  admin.isActive = true;
  admin.permissions = [...ADMIN_ROLE_PERMISSIONS.super_admin];
  await admin.save({ validateBeforeSave: false });

  console.log(`Successfully promoted ${admin.email} to Super Admin.`);
  process.exit(0);
} catch (error) {
  console.error('Migration failed:', error.message);
  process.exit(1);
}
