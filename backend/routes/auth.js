import express from 'express';
import bcrypt from 'bcryptjs';
import { body, validationResult } from 'express-validator';
import User from '../models/User.js';
import { authenticateToken } from '../middleware/auth.js';
import { sendPasswordResetEmail } from '../utils/sendEmail.js';
import {
  OTP_EXPIRY_MINUTES,
  OTP_MAX_ATTEMPTS,
  generateAuthToken,
  generateOtp,
  generateUnusablePassword,
  hashOtp,
  safeEqualStrings
} from '../utils/security.js';

const router = express.Router();

const BCRYPT_ROUNDS = 12;
const GENERIC_LOGIN_ERROR = 'Invalid credentials';
const GENERIC_ADMIN_LOGIN_ERROR = 'Invalid admin credentials';
const GENERIC_RESET_REQUEST_MESSAGE = 'If an account is eligible for password reset, a verification code has been sent to your email address.';
const GENERIC_RESET_ERROR = 'Invalid or expired password reset code';

// Precomputed dummy hash to equalize timing when user does not exist or is ineligible
let dummyHashPromise = null;
const getDummyHash = () => {
  if (!dummyHashPromise) {
    dummyHashPromise = bcrypt.hash(generateUnusablePassword(), 10);
  }
  return dummyHashPromise;
};

// Register student
router.post('/register', [
  body('name').isString().trim().notEmpty().withMessage('Name is required'),
  body('email').isEmail().withMessage('Valid email is required'),
  body('password').isString().isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('phone').optional().isMobilePhone('any').withMessage('Valid phone number required'),
  body('usn').optional().isString().trim(),
  body('branch').optional().isString().trim()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, email, password, phone, usn, branch } = req.body;
    const normalizedEmail = email.trim().toLowerCase();

    // Check if user already exists
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(400).json({ message: 'Email already registered' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, BCRYPT_ROUNDS);

    // Determine if CMRIT student
    const isCmritStudent = !!(usn && branch);

    // Create user (always student role)
    const user = new User({
      name,
      email: normalizedEmail,
      password: hashedPassword,
      role: 'student',
      phone,
      usn: isCmritStudent ? usn : undefined,
      branch: isCmritStudent ? branch : undefined,
      isCmritStudent,
      tokenVersion: 0
    });

    await user.save();

    const token = generateAuthToken(user);

    res.status(201).json({
      message: 'Student registered successfully',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isCmritStudent: user.isCmritStudent,
        usn: user.usn,
        branch: user.branch
      }
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ message: 'Registration failed' });
  }
});

// Login (student and MSME accounts only; admin accounts are rejected)
router.post('/login', [
  body('email').isEmail().withMessage('Valid email is required'),
  body('password').isString().notEmpty().withMessage('Password is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { email, password } = req.body;
    const normalizedEmail = email.trim().toLowerCase();

    // Explicitly select password (hidden by default via schema select: false)
    const user = await User.findOne({ email: normalizedEmail }).select('+password');

    if (!user || (user.role !== 'student' && user.role !== 'msme')) {
      // Mitigate simple timing discrepancy
      const dummyHash = await getDummyHash();
      await bcrypt.compare(password, dummyHash);
      return res.status(401).json({ message: GENERIC_LOGIN_ERROR });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: GENERIC_LOGIN_ERROR });
    }

    const token = generateAuthToken(user);

    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isCmritStudent: user.isCmritStudent,
        usn: user.usn,
        branch: user.branch,
        phone: user.phone
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Login failed' });
  }
});

// Get current user profile
router.get('/profile', authenticateToken, async (req, res) => {
  res.json({
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
      isCmritStudent: req.user.isCmritStudent,
      usn: req.user.usn,
      branch: req.user.branch,
      phone: req.user.phone
    }
  });
});

// Admin login (env-configured single admin; no hardcoded fallbacks)
router.post('/admin-login', [
  body('username').isString().trim().notEmpty().withMessage('Username is required'),
  body('password').isString().notEmpty().withMessage('Password is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const adminUsername = process.env.ADMIN_USERNAME?.trim();
    const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD;

    if (!adminUsername || !adminEmail || !adminPassword) {
      console.error('Admin login rejected: ADMIN_USERNAME, ADMIN_EMAIL, or ADMIN_PASSWORD is not configured.');
      return res.status(503).json({ message: 'Admin authentication is not configured' });
    }

    const { username, password } = req.body;
    const normalizedInput = username.trim().toLowerCase();

    const matchesEmail = safeEqualStrings(normalizedInput, adminEmail);
    const matchesUsername = safeEqualStrings(normalizedInput, adminUsername.toLowerCase());
    const passwordMatches = safeEqualStrings(password, adminPassword);

    if (!(matchesEmail || matchesUsername) || !passwordMatches) {
      return res.status(401).json({ message: GENERIC_ADMIN_LOGIN_ERROR });
    }

    // Find existing admin record strictly without promoting non-admin accounts
    let adminUser = await User.findOne({ email: adminEmail });

    if (!adminUser) {
      const unusablePasswordHash = await bcrypt.hash(generateUnusablePassword(), BCRYPT_ROUNDS);
      adminUser = new User({
        name: adminUsername,
        email: adminEmail,
        password: unusablePasswordHash,
        role: 'admin',
        tokenVersion: 0
      });
      await adminUser.save();
    } else if (adminUser.role !== 'admin') {
      console.error('Admin login blocked: configured ADMIN_EMAIL matches a non-admin account.');
      return res.status(401).json({ message: GENERIC_ADMIN_LOGIN_ERROR });
    }

    const token = generateAuthToken(adminUser);

    res.json({
      message: 'Admin login successful',
      token,
      user: {
        id: adminUser._id,
        name: adminUser.name,
        email: adminUser.email,
        role: adminUser.role
      }
    });
  } catch (error) {
    console.error('Admin login error:', error);
    res.status(500).json({ message: 'Admin login failed' });
  }
});

// Request Password Reset Code (student & MSME accounts only)
router.post('/forgot-password', [
  body('email').isEmail().withMessage('Valid email is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const normalizedEmail = req.body.email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });

    // Return generic response for missing accounts and admin accounts to prevent enumeration
    if (!user || user.role === 'admin' || (user.role !== 'student' && user.role !== 'msme')) {
      return res.json({ message: GENERIC_RESET_REQUEST_MESSAGE });
    }

    const resetCode = generateOtp();
    const otpHash = hashOtp(resetCode);
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

    await User.updateOne(
      { _id: user._id, role: { $in: ['student', 'msme'] } },
      {
        $set: {
          resetPasswordToken: otpHash,
          resetPasswordExpires: expiresAt,
          resetPasswordAttempts: 0
        }
      }
    );

    try {
      await sendPasswordResetEmail(user.email, resetCode, user.name);
    } catch (emailErr) {
      console.error('Failed to send reset email via SMTP:', emailErr.message);
    }

    return res.json({ message: GENERIC_RESET_REQUEST_MESSAGE });
  } catch (error) {
    console.error('Forgot password error:', error.message);
    return res.status(500).json({ message: 'Failed to process password reset request' });
  }
});

// Reset Password with Verification Code (student & MSME accounts only)
router.post('/reset-password', [
  body('email').isEmail().withMessage('Valid email is required'),
  body('token').isString().trim().notEmpty().withMessage('Reset code is required'),
  body('newPassword').isString().isLength({ min: 6 }).withMessage('Password must be at least 6 characters')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const normalizedEmail = req.body.email.trim().toLowerCase();
    const submittedOtp = req.body.token.trim();
    const submittedOtpHash = hashOtp(submittedOtp);
    const newPassword = req.body.newPassword;
    const now = new Date();

    const candidate = await User.findOne({ email: normalizedEmail })
      .select('+resetPasswordToken +resetPasswordExpires +resetPasswordAttempts');

    if (
      !candidate ||
      candidate.role === 'admin' ||
      (candidate.role !== 'student' && candidate.role !== 'msme') ||
      !candidate.resetPasswordToken ||
      !candidate.resetPasswordExpires ||
      candidate.resetPasswordExpires <= now
    ) {
      return res.status(400).json({ message: GENERIC_RESET_ERROR });
    }

    if ((candidate.resetPasswordAttempts ?? 0) >= OTP_MAX_ATTEMPTS) {
      await User.updateOne(
        { _id: candidate._id },
        {
          $set: {
            resetPasswordToken: null,
            resetPasswordExpires: null,
            resetPasswordAttempts: 0
          }
        }
      );
      return res.status(400).json({ message: GENERIC_RESET_ERROR });
    }

    const otpMatches = safeEqualStrings(submittedOtpHash, candidate.resetPasswordToken);

    if (!otpMatches) {
      // Atomically increment attempt count; invalidate OTP once max attempts reached
      const incremented = await User.findOneAndUpdate(
        {
          _id: candidate._id,
          role: { $in: ['student', 'msme'] },
          resetPasswordToken: candidate.resetPasswordToken,
          resetPasswordExpires: { $gt: now },
          resetPasswordAttempts: { $lt: OTP_MAX_ATTEMPTS }
        },
        { $inc: { resetPasswordAttempts: 1 } },
        { new: true }
      ).select('+resetPasswordAttempts');

      if (!incremented || (incremented.resetPasswordAttempts ?? 0) >= OTP_MAX_ATTEMPTS) {
        await User.updateOne(
          {
            _id: candidate._id,
            resetPasswordToken: candidate.resetPasswordToken
          },
          {
            $set: {
              resetPasswordToken: null,
              resetPasswordExpires: null,
              resetPasswordAttempts: 0
            }
          }
        );
      }

      return res.status(400).json({ message: GENERIC_RESET_ERROR });
    }

    const hashedPassword = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

    // Atomically consume OTP and rotate tokenVersion to revoke existing JWTs
    const updatedUser = await User.findOneAndUpdate(
      {
        _id: candidate._id,
        role: { $in: ['student', 'msme'] },
        resetPasswordToken: candidate.resetPasswordToken,
        resetPasswordExpires: { $gt: now },
        resetPasswordAttempts: { $lt: OTP_MAX_ATTEMPTS }
      },
      {
        $set: {
          password: hashedPassword,
          resetPasswordToken: null,
          resetPasswordExpires: null,
          resetPasswordAttempts: 0,
          passwordChangedAt: new Date()
        },
        $inc: { tokenVersion: 1 }
      },
      { new: true }
    );

    if (!updatedUser) {
      return res.status(400).json({ message: GENERIC_RESET_ERROR });
    }

    return res.json({ message: 'Password reset successful! You can now log in with your new password.' });
  } catch (error) {
    console.error('Reset password error:', error.message);
    return res.status(500).json({ message: 'Failed to reset password' });
  }
});

export default router;
