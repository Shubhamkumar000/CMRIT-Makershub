import express from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { body, validationResult } from 'express-validator';
import User from '../models/User.js';
import config from '../config/env.js';
import { authenticateToken } from '../middleware/auth.js';
import { sendPasswordResetEmail } from '../utils/sendEmail.js';

const router = express.Router();

const RESET_CODE_TTL_MS = 15 * 60 * 1000;
const MAX_RESET_ATTEMPTS = 5;
const GENERIC_RESET_REQUEST_MESSAGE = 'If an account exists for this email, a password reset code has been sent to it.';
const INVALID_RESET_CODE_MESSAGE = 'Invalid or expired password reset code';

const normalizeEmail = (email) => email.trim().toLowerCase();

const signToken = (user) => jwt.sign(
  { userId: user._id, role: user.role },
  config.jwtSecret,
  { expiresIn: '7d' }
);

// Compares two strings in constant time so response timing does not leak how much of a secret matched.
const safeEqual = (a, b) => {
  const digestA = crypto.createHash('sha256').update(String(a)).digest();
  const digestB = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(digestA, digestB);
};

// Reset codes are stored hashed, so a database leak does not expose usable codes.
const hashResetCode = (code) => crypto.createHash('sha256').update(code).digest('hex');

// Register student
router.post('/register', [
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('email').isEmail().withMessage('Valid email is required'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('phone').optional().isMobilePhone('any').withMessage('Valid phone number required'),
  body('usn').optional().trim(),
  body('branch').optional().trim()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, password, phone, usn, branch } = req.body;
    const email = normalizeEmail(req.body.email);

    // The admin email is reserved: an account registered with it could later be promoted to admin.
    if (email === config.admin.email) {
      return res.status(400).json({ message: 'Email already registered' });
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: 'Email already registered' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Determine if CMRIT student
    const isCmritStudent = !!(usn && branch);

    // Create user
    const user = new User({
      name,
      email,
      password: hashedPassword,
      role: 'student',
      phone,
      usn: isCmritStudent ? usn : undefined,
      branch: isCmritStudent ? branch : undefined,
      isCmritStudent
    });

    await user.save();

    const token = signToken(user);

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

// Login (students and MSME users). Admins must use /admin-login.
router.post('/login', [
  body('email').isEmail().withMessage('Valid email is required'),
  body('password').notEmpty().withMessage('Password is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { password } = req.body;
    const email = normalizeEmail(req.body.email);

    // Find user
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    // Check password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    // Admin credentials are managed through ADMIN_PASSWORD; the stored hash may be stale,
    // so the admin account must not be usable through this route.
    if (user.role === 'admin') {
      return res.status(403).json({ message: 'Administrators must sign in through the admin login page.' });
    }

    const token = signToken(user);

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

// Admin login: the single admin's credentials come from ADMIN_USERNAME / ADMIN_EMAIL / ADMIN_PASSWORD.
router.post('/admin-login', [
  body('username').isString().trim().notEmpty().withMessage('Username is required'),
  body('password').isString().notEmpty().withMessage('Password is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { username, password } = req.body;
    const normalizedInput = username.trim().toLowerCase();
    const { username: adminUsername, email: adminEmail, password: adminPassword } = config.admin;

    const usernameMatches = normalizedInput === adminEmail || normalizedInput === adminUsername.toLowerCase();
    // Always run the password comparison so timing does not reveal whether the username matched.
    const passwordMatches = safeEqual(password, adminPassword);

    if (!usernameMatches || !passwordMatches) {
      return res.status(401).json({ message: 'Invalid admin credentials' });
    }

    let adminUser = await User.findOne({ email: adminEmail });

    if (!adminUser) {
      adminUser = new User({
        name: adminUsername || 'Administrator',
        email: adminEmail,
        password: await bcrypt.hash(adminPassword, 10),
        role: 'admin'
      });
      await adminUser.save();
    } else if (adminUser.role !== 'admin') {
      // Never promote an existing non-admin account: whoever registered it would gain admin access.
      console.error(`Admin login refused: account ${adminEmail} exists but is not an admin. Resolve this in the database.`);
      return res.status(409).json({ message: 'Admin account conflict. Contact the system maintainer.' });
    } else if (!(await bcrypt.compare(adminPassword, adminUser.password))) {
      // Keep the stored hash in step with ADMIN_PASSWORD so an old password stops working everywhere.
      adminUser.password = await bcrypt.hash(adminPassword, 10);
      await adminUser.save();
    }

    const token = signToken(adminUser);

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

// Request Password Reset Code (Forgot Password)
router.post('/forgot-password', [
  body('email').isEmail().withMessage('Valid email is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const email = normalizeEmail(req.body.email);
    const user = await User.findOne({ email });

    // Same response whether or not the account exists, so this endpoint cannot be used to discover accounts.
    // Admin passwords are managed through ADMIN_PASSWORD, so admins never receive a reset code.
    if (!user || user.role === 'admin') {
      return res.json({ message: GENERIC_RESET_REQUEST_MESSAGE });
    }

    const resetCode = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');

    user.resetPasswordToken = hashResetCode(resetCode);
    user.resetPasswordExpires = new Date(Date.now() + RESET_CODE_TTL_MS);
    user.resetPasswordAttempts = 0;
    await user.save();

    try {
      await sendPasswordResetEmail(user.email, resetCode, user.name);
    } catch (emailErr) {
      // The code itself is never logged.
      console.error(`Failed to send password reset email to user ${user._id}:`, emailErr.message);
    }

    res.json({ message: GENERIC_RESET_REQUEST_MESSAGE });
  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({ message: 'Failed to process password reset request' });
  }
});

// Reset Password with Verification Code
router.post('/reset-password', [
  body('email').isEmail().withMessage('Valid email is required'),
  body('token').isString().trim().notEmpty().withMessage('Reset code is required'),
  body('newPassword').isLength({ min: 6 }).withMessage('Password must be at least 6 characters')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { token, newPassword } = req.body;
    const email = normalizeEmail(req.body.email);

    // Count the attempt atomically before checking the code, so parallel guesses cannot exceed the limit.
    const user = await User.findOneAndUpdate(
      {
        email,
        role: { $ne: 'admin' },
        resetPasswordToken: { $ne: null },
        resetPasswordExpires: { $gt: new Date() },
        resetPasswordAttempts: { $lt: MAX_RESET_ATTEMPTS }
      },
      { $inc: { resetPasswordAttempts: 1 } },
      { new: true }
    );

    if (!user) {
      return res.status(400).json({ message: INVALID_RESET_CODE_MESSAGE });
    }

    if (!safeEqual(hashResetCode(token.trim()), user.resetPasswordToken)) {
      if (user.resetPasswordAttempts >= MAX_RESET_ATTEMPTS) {
        user.resetPasswordToken = null;
        user.resetPasswordExpires = null;
        await user.save();
        return res.status(400).json({ message: 'Too many incorrect attempts. Please request a new reset code.' });
      }
      return res.status(400).json({ message: INVALID_RESET_CODE_MESSAGE });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    user.resetPasswordToken = null;
    user.resetPasswordExpires = null;
    user.resetPasswordAttempts = 0;
    await user.save();

    res.json({ message: 'Password reset successful! You can now log in with your new password.' });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ message: 'Failed to reset password' });
  }
});

export default router;
