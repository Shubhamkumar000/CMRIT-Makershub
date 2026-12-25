import jwt from 'jsonwebtoken';
import User from '../models/User.js';

const SENSITIVE_USER_FIELDS = '-password -resetPasswordToken -resetPasswordExpires -resetPasswordAttempts';

const isTokenValidForUser = (decoded, user) => {
  if (!decoded || !user) return false;

  const userTokenVersion = user.tokenVersion ?? 0;
  const tokenVersion = decoded.tokenVersion ?? 0;
  if (tokenVersion !== userTokenVersion) {
    return false;
  }

  if (!decoded.role || decoded.role !== user.role) {
    return false;
  }

  if (user.passwordChangedAt && typeof decoded.iat === 'number') {
    const passwordChangedSec = Math.floor(user.passwordChangedAt.getTime() / 1000);
    if (decoded.iat < passwordChangedSec) {
      return false;
    }
  }

  return true;
};

export const authenticateToken = async (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ')
    ? authHeader.split(' ')[1]
    : null;

  if (!token) {
    return res.status(401).json({ message: 'Access token required' });
  }

  if (!process.env.JWT_SECRET) {
    return res.status(503).json({ message: 'Authentication service is not configured' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.userId).select(SENSITIVE_USER_FIELDS);

    if (!user) {
      return res.status(401).json({ message: 'Invalid token - user not found' });
    }

    if (!isTokenValidForUser(decoded, user)) {
      return res.status(401).json({ message: 'Token has been revoked or invalidated' });
    }

    req.user = user;
    next();
  } catch (error) {
    return res.status(403).json({ message: 'Invalid or expired token' });
  }
};

export const requireAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication required' });
  }
  if (req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Admin access required' });
  }
  next();
};

export const requireStudent = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication required' });
  }
  if (req.user.role !== 'student' && req.user.role !== 'msme') {
    return res.status(403).json({ message: 'Student/MSME access required' });
  }
  next();
};

export const optionalAuthenticateToken = async (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ')
    ? authHeader.split(' ')[1]
    : null;

  if (!token || !process.env.JWT_SECRET) {
    req.user = null;
    return next();
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.userId).select(SENSITIVE_USER_FIELDS);
    req.user = user && isTokenValidForUser(decoded, user) ? user : null;
    return next();
  } catch (error) {
    req.user = null;
    return next();
  }
};
