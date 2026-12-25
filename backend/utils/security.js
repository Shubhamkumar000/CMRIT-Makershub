import crypto from 'crypto';
import jwt from 'jsonwebtoken';

export const OTP_EXPIRY_MINUTES = 10;
export const OTP_MAX_ATTEMPTS = 5;
export const ADMIN_JWT_EXPIRES_IN = '12h';
export const USER_JWT_EXPIRES_IN = '7d';

/**
 * Constant-time string comparison using SHA-256 digests so unequal lengths
 * do not short-circuit or throw in crypto.timingSafeEqual.
 */
export const safeEqualStrings = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string') {
    return false;
  }
  const digestA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
};

/**
 * Escape user-controlled input before passing to RegExp.
 */
export const escapeRegex = (value) => {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

/**
 * Compute a keyed HMAC-SHA256 hash of a password reset OTP using the
 * dedicated OTP_HMAC_SECRET environment variable.
 */
export const hashOtp = (otp) => {
  const secret = process.env.OTP_HMAC_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error('OTP_HMAC_SECRET is not configured');
  }
  return crypto
    .createHmac('sha256', secret)
    .update(String(otp), 'utf8')
    .digest('hex');
};

/**
 * Generate a cryptographically random 6-digit OTP string.
 */
export const generateOtp = () => {
  return crypto.randomInt(100000, 1000000).toString();
};

/**
 * Generate a bcrypt-ready unusable random password string for env-authenticated
 * admin accounts so database password verification can never succeed.
 */
export const generateUnusablePassword = () => {
  return crypto.randomBytes(48).toString('base64url');
};

/**
 * Sign a JWT carrying userId, role, and tokenVersion with role-appropriate TTL.
 */
export const generateAuthToken = (user) => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not configured');
  }
  const expiresIn = user.role === 'admin' ? ADMIN_JWT_EXPIRES_IN : USER_JWT_EXPIRES_IN;
  return jwt.sign(
    {
      userId: user._id,
      role: user.role,
      tokenVersion: user.tokenVersion ?? 0
    },
    secret,
    { expiresIn }
  );
};

/**
 * Validate required environment variables for server startup.
 */
export const validateRequiredEnv = (env = process.env) => {
  const isProduction = env.NODE_ENV === 'production';
  const missing = [];
  const weak = [];

  if (!env.MONGODB_URI?.trim()) missing.push('MONGODB_URI');
  if (!env.JWT_SECRET?.trim()) missing.push('JWT_SECRET');
  if (!env.OTP_HMAC_SECRET?.trim()) {
    if (isProduction) missing.push('OTP_HMAC_SECRET');
  } else if (isProduction && env.OTP_HMAC_SECRET.trim().length < 32) {
    weak.push('OTP_HMAC_SECRET (must be at least 32 characters in production)');
  }

  if (isProduction) {
    if (env.JWT_SECRET && env.JWT_SECRET.trim().length < 32) {
      weak.push('JWT_SECRET (must be at least 32 characters in production)');
    }
    if (!env.ADMIN_USERNAME?.trim()) missing.push('ADMIN_USERNAME');
    if (!env.ADMIN_EMAIL?.trim()) missing.push('ADMIN_EMAIL');
    if (!env.ADMIN_PASSWORD) {
      missing.push('ADMIN_PASSWORD');
    } else if (env.ADMIN_PASSWORD.length < 12) {
      weak.push('ADMIN_PASSWORD (must be at least 12 characters in production)');
    }
    if (!env.CORS_ORIGINS?.trim()) missing.push('CORS_ORIGINS');
  }

  return {
    ok: missing.length === 0 && weak.length === 0,
    missing,
    weak
  };
};
