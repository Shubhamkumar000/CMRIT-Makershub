import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import dns from 'dns';
import dotenv from 'dotenv';
import User from '../models/User.js';
import { generateUnusablePassword } from '../utils/security.js';

dotenv.config();
dns.setServers(['8.8.8.8', '1.1.1.1']);

const args = process.argv.slice(2);
const isDryRun = args.includes('--dry-run');
const isProduction = process.env.NODE_ENV === 'production';
const hasProdConfirmation =
  args.includes('--confirm-production') ||
  process.env.CONFIRM_PRODUCTION_ADMIN_RESET === 'YES';

const run = async () => {
  const mongoUri = process.env.MONGODB_URI?.trim();
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();

  if (!mongoUri) {
    throw new Error('MONGODB_URI is required.');
  }
  if (!adminEmail) {
    throw new Error('ADMIN_EMAIL is required.');
  }

  const isAtlasOrProd = isProduction || mongoUri.startsWith('mongodb+srv://');
  if (!isDryRun && isAtlasOrProd && !hasProdConfirmation) {
    throw new Error(
      'Production/Atlas write blocked. Re-run with --dry-run first, then pass --confirm-production (or set CONFIRM_PRODUCTION_ADMIN_RESET=YES).'
    );
  }

  await mongoose.connect(mongoUri, {
    family: 4,
    serverSelectionTimeoutMS: 15000
  });

  try {
    // Match strictly by ADMIN_EMAIL and role: 'admin' — never touch student/MSME accounts
    const adminUser = await User.findOne({ email: adminEmail, role: 'admin' }).select(
      '_id email role tokenVersion createdAt'
    );

    if (!adminUser) {
      const otherAdmins = await User.find({ role: 'admin' }).select('_id email createdAt');
      console.error('ABORTED: No admin account matched the configured ADMIN_EMAIL and role="admin".');
      if (otherAdmins.length > 0) {
        console.error(
          `Found ${otherAdmins.length} other admin account(s) (NOT modified):`,
          otherAdmins.map((a) => ({ id: String(a._id), email: a.email, createdAt: a.createdAt }))
        );
      }
      process.exitCode = 1;
      return;
    }

    console.log(
      `Matched target admin: id=${adminUser._id}, email=${adminUser.email}, role=${adminUser.role}, tokenVersion=${adminUser.tokenVersion ?? 0}`
    );

    // Inspect for unexpected additional admin accounts without modifying them
    const additionalAdmins = await User.find({
      role: 'admin',
      _id: { $ne: adminUser._id }
    }).select('_id email createdAt');

    if (additionalAdmins.length > 0) {
      console.warn(
        `WARNING: Found ${additionalAdmins.length} unexpected additional admin account(s) (will NOT be modified):`,
        additionalAdmins.map((a) => ({ id: String(a._id), email: a.email, createdAt: a.createdAt }))
      );
    }

    if (isDryRun) {
      console.log(
        '[DRY RUN] No database writes performed. Would replace password with a random unusable bcrypt hash, clear resetPasswordToken/resetPasswordExpires/resetPasswordAttempts, set passwordChangedAt, and increment tokenVersion.'
      );
      return;
    }

    // Generate and immediately discard a cryptographically random password before hashing
    const unusableHash = await bcrypt.hash(generateUnusablePassword(), 12);

    const result = await User.updateOne(
      { _id: adminUser._id, email: adminEmail, role: 'admin' },
      {
        $set: {
          password: unusableHash,
          resetPasswordToken: null,
          resetPasswordExpires: null,
          resetPasswordAttempts: 0,
          passwordChangedAt: new Date()
        },
        $inc: { tokenVersion: 1 }
      }
    );

    if (result.matchedCount !== 1 || result.modifiedCount !== 1) {
      console.error('WARNING: Unexpected update result.', {
        matchedCount: result.matchedCount,
        modifiedCount: result.modifiedCount
      });
      process.exitCode = 1;
      return;
    }

    console.log('SUCCESS: Admin database password replaced with an unusable random hash, pending reset fields cleared, and tokenVersion incremented.');
  } finally {
    await mongoose.disconnect();
  }
};

run().catch(async (error) => {
  console.error('Migration failed:', error.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
