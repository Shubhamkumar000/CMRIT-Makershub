import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

import User from '../models/User.js';
import MSME from '../models/MSME.js';
import SupportRequest from '../models/SupportRequest.js';
import Notification from '../models/Notification.js';
import Inventory from '../models/Inventory.js';
import authRoutes from '../routes/auth.js';
import msmeRoutes from '../routes/msme.js';
import inventoryRoutes from '../routes/inventory.js';
import {
  escapeRegex,
  generateAuthToken,
  hashOtp,
  validateRequiredEnv
} from '../utils/security.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(__dirname, '..');

// Deterministic isolated test-only secrets (never used in production)
const TEST_JWT_SECRET = crypto.randomBytes(32).toString('hex');
const TEST_OTP_SECRET = crypto.randomBytes(32).toString('hex');
const TEST_ADMIN_USERNAME = 'test_admin_user';
const TEST_ADMIN_EMAIL = 'test-admin@example.test';
const TEST_ADMIN_PASSWORD = `TestAdmin!${crypto.randomBytes(8).toString('hex')}`;
const LEGACY_TEST_PASSWORD = 'old-exposed-password-sample';

const clone = (doc) => {
  if (!doc) return null;
  const copy = {};
  for (const [k, v] of Object.entries(doc)) {
    if (v instanceof mongoose.Types.ObjectId) {
      copy[k] = new mongoose.Types.ObjectId(v.toHexString());
    } else if (v instanceof Date) {
      copy[k] = new Date(v.getTime());
    } else if (Array.isArray(v)) {
      copy[k] = v.slice();
    } else if (v && typeof v === 'object') {
      copy[k] = clone(v);
    } else {
      copy[k] = v;
    }
  }
  return copy;
};
const oid = () => new mongoose.Types.ObjectId();

/**
 * Create a lightweight query wrapper supporting .select() and await/then.
 */
const makeQuery = (resolver) => {
  let projection = null;
  const exec = async () => {
    const result = await resolver();
    if (!result) return result;
    const applyProj = (item) => {
      if (!item || !projection || typeof projection !== 'string') return item;
      const copy = { ...item };
      const tokens = projection.trim().split(/\s+/);
      for (const tok of tokens) {
        if (tok.startsWith('-')) {
          delete copy[tok.slice(1)];
        }
      }
      return copy;
    };
    return Array.isArray(result) ? result.map(applyProj) : applyProj(result);
  };
  const q = {
    select(p) {
      projection = p;
      return q;
    },
    sort() {
      return q;
    },
    populate() {
      return q;
    },
    then(resolve, reject) {
      return exec().then(resolve, reject);
    }
  };
  return q;
};

const matchesFilter = (doc, filter = {}) => {
  for (const [key, cond] of Object.entries(filter)) {
    const val = doc[key];
    if (cond && typeof cond === 'object' && !(cond instanceof mongoose.Types.ObjectId) && !(cond instanceof Date)) {
      if ('$ne' in cond && String(val) === String(cond.$ne)) return false;
      if ('$in' in cond && !cond.$in.includes(val)) return false;
      if ('$gt' in cond && !(val != null && val > cond.$gt)) return false;
      if ('$lt' in cond && !(val != null && val < cond.$lt)) return false;
      if ('$gte' in cond && !(val != null && val >= cond.$gte)) return false;
      if ('$lte' in cond && !(val != null && val <= cond.$lte)) return false;
    } else if (cond instanceof mongoose.Types.ObjectId || val instanceof mongoose.Types.ObjectId) {
      if (String(val) !== String(cond)) return false;
    } else if (val !== cond) {
      return false;
    }
  }
  return true;
};

const applyUpdate = (doc, update = {}) => {
  if (update.$set) {
    for (const [k, v] of Object.entries(update.$set)) {
      doc[k] = v;
    }
  }
  if (update.$inc) {
    for (const [k, v] of Object.entries(update.$inc)) {
      doc[k] = (doc[k] ?? 0) + v;
    }
  }
  for (const [k, v] of Object.entries(update)) {
    if (!k.startsWith('$')) {
      doc[k] = v;
    }
  }
};

// In-memory collections
const store = {
  users: [],
  msmes: [],
  supportRequests: [],
  notifications: [],
  inventory: []
};

const attachModelStubs = () => {
  // User stubs
  User.findOne = (filter) => makeQuery(async () => {
    const found = store.users.find((u) => matchesFilter(u, filter));
    return found ? clone(found) : null;
  });
  User.findById = (id) => makeQuery(async () => {
    const found = store.users.find((u) => String(u._id) === String(id));
    return found ? clone(found) : null;
  });
  User.find = (filter = {}) => makeQuery(async () => {
    return store.users.filter((u) => matchesFilter(u, filter)).map(clone);
  });
  User.updateOne = async (filter, update) => {
    const found = store.users.find((u) => matchesFilter(u, filter));
    if (!found) return { matchedCount: 0, modifiedCount: 0 };
    applyUpdate(found, update);
    return { matchedCount: 1, modifiedCount: 1 };
  };
  User.findOneAndUpdate = (filter, update, opts = {}) => makeQuery(async () => {
    const found = store.users.find((u) => matchesFilter(u, filter));
    if (!found) return null;
    const before = clone(found);
    applyUpdate(found, update);
    return opts.new ? clone(found) : before;
  });
  User.prototype.save = async function () {
    const raw = {
      _id: this._id || oid(),
      name: this.name,
      email: String(this.email).trim().toLowerCase(),
      password: this.password,
      role: this.role || 'student',
      phone: this.phone,
      usn: this.usn,
      branch: this.branch,
      isCmritStudent: this.isCmritStudent ?? false,
      tokenVersion: this.tokenVersion ?? 0,
      passwordChangedAt: this.passwordChangedAt ?? null,
      resetPasswordToken: this.resetPasswordToken ?? null,
      resetPasswordExpires: this.resetPasswordExpires ?? null,
      resetPasswordAttempts: this.resetPasswordAttempts ?? 0
    };
    const idx = store.users.findIndex((u) => String(u._id) === String(raw._id));
    if (idx >= 0) {
      store.users[idx] = raw;
    } else {
      store.users.push(raw);
    }
    Object.assign(this, raw);
    return this;
  };

  // MSME stubs
  MSME.findOne = (filter) => makeQuery(async () => {
    const found = store.msmes.find((m) => matchesFilter(m, filter));
    return found ? clone(found) : null;
  });
  MSME.findById = (id) => makeQuery(async () => {
    const found = store.msmes.find((m) => String(m._id) === String(id));
    return found ? clone(found) : null;
  });
  MSME.findByIdAndUpdate = (id, update, opts = {}) => makeQuery(async () => {
    const found = store.msmes.find((m) => String(m._id) === String(id));
    if (!found) return null;
    const before = clone(found);
    applyUpdate(found, update);
    return opts.new ? clone(found) : before;
  });
  MSME.prototype.save = async function () {
    const raw = {
      _id: this._id || oid(),
      userId: this.userId,
      businessName: this.businessName,
      founderName: this.founderName,
      email: this.email,
      phone: this.phone,
      udyamNumber: this.udyamNumber,
      registrationDate: this.registrationDate,
      businessType: this.businessType,
      sector: this.sector,
      productService: this.productService,
      description: this.description,
      businessStage: this.businessStage,
      supportRequired: this.supportRequired || [],
      supportDescription: this.supportDescription || '',
      documents: this.documents || '',
      status: this.status || 'Under Review',
      referenceId: this.referenceId
    };
    store.msmes.push(raw);
    Object.assign(this, raw);
    return this;
  };

  SupportRequest.insertMany = async (docs) => {
    store.supportRequests.push(...docs);
    return docs;
  };
  Notification.insertMany = async (docs) => {
    store.notifications.push(...docs);
    return docs;
  };

  // Inventory stubs
  Inventory.findById = (id) => makeQuery(async () => {
    const found = store.inventory.find((i) => String(i._id) === String(id));
    return found ? clone(found) : null;
  });
  Inventory.findOneAndUpdate = (filter, update, opts = {}) => makeQuery(async () => {
    const found = store.inventory.find((i) => matchesFilter(i, filter));
    if (!found) return null;
    const before = clone(found);
    applyUpdate(found, update);
    return opts.new ? clone(found) : before;
  });
};

const apiCall = async (baseUrl, route, options = {}) => {
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      ...(options.headers || {})
    },
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {})
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
};

describe('CMRIT MakersHub Auth & Authorization Security Suite (Isolated)', () => {
  let server;
  let baseUrl;
  let studentUser;
  let msmeUser;
  let adminUser;
  let inventoryItem;
  let msmeDoc;

  before(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    process.env.OTP_HMAC_SECRET = TEST_OTP_SECRET;
    process.env.ADMIN_USERNAME = TEST_ADMIN_USERNAME;
    process.env.ADMIN_EMAIL = TEST_ADMIN_EMAIL;
    process.env.ADMIN_PASSWORD = TEST_ADMIN_PASSWORD;

    attachModelStubs();

    const app = express();
    app.use(express.json());
    app.use('/api/auth', authRoutes);
    app.use('/api/msme', msmeRoutes);
    app.use('/api/inventory', inventoryRoutes);

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}/api`;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  beforeEach(async () => {
    process.env.ADMIN_USERNAME = TEST_ADMIN_USERNAME;
    process.env.ADMIN_EMAIL = TEST_ADMIN_EMAIL;
    process.env.ADMIN_PASSWORD = TEST_ADMIN_PASSWORD;
    process.env.OTP_HMAC_SECRET = TEST_OTP_SECRET;

    store.users.length = 0;
    store.msmes.length = 0;
    store.supportRequests.length = 0;
    store.notifications.length = 0;
    store.inventory.length = 0;

    studentUser = {
      _id: oid(),
      name: 'Student User',
      email: 'student@example.test',
      password: await bcrypt.hash('StudentPass123!', 10),
      role: 'student',
      isCmritStudent: true,
      tokenVersion: 0,
      passwordChangedAt: null,
      resetPasswordToken: null,
      resetPasswordExpires: null,
      resetPasswordAttempts: 0
    };

    msmeUser = {
      _id: oid(),
      name: 'MSME User',
      email: 'msme@example.test',
      password: await bcrypt.hash('MsmePass123!', 10),
      role: 'msme',
      isCmritStudent: false,
      tokenVersion: 0,
      passwordChangedAt: null,
      resetPasswordToken: null,
      resetPasswordExpires: null,
      resetPasswordAttempts: 0
    };

    adminUser = {
      _id: oid(),
      name: TEST_ADMIN_USERNAME,
      email: TEST_ADMIN_EMAIL,
      // Simulate a legacy stale hash in DB to verify Student Login rejects admins even if hash matches
      password: await bcrypt.hash(LEGACY_TEST_PASSWORD, 10),
      role: 'admin',
      isCmritStudent: false,
      tokenVersion: 0,
      passwordChangedAt: null,
      resetPasswordToken: null,
      resetPasswordExpires: null,
      resetPasswordAttempts: 0
    };

    store.users.push(studentUser, msmeUser, adminUser);

    msmeDoc = {
      _id: oid(),
      userId: msmeUser._id,
      businessName: 'Demo MSME',
      founderName: 'MSME User',
      email: msmeUser.email,
      phone: '9876543210',
      udyamNumber: 'UDYAM-KA-01-0000001',
      registrationDate: new Date('2025-01-01'),
      businessType: 'LLP',
      sector: 'IoT',
      productService: 'Sensors',
      description: 'IoT prototypes',
      businessStage: 'Prototype',
      supportRequired: [],
      status: 'Under Review',
      referenceId: 'CMRIT-MSME-TEST1'
    };
    store.msmes.push(msmeDoc);

    inventoryItem = {
      _id: oid(),
      name: '3D Printer',
      description: 'Test printer',
      fee: 100,
      cmritFee: 50,
      quantity: 2,
      available: 2,
      status: 'available'
    };
    store.inventory.push(inventoryItem);
  });

  it('allows valid student login and issues 7d token with tokenVersion', async () => {
    const res = await apiCall(baseUrl, '/auth/login', {
      method: 'POST',
      body: { email: studentUser.email, password: 'StudentPass123!' }
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.user.role, 'student');
    const decoded = jwt.verify(res.data.token, TEST_JWT_SECRET);
    assert.equal(decoded.role, 'student');
    assert.equal(decoded.tokenVersion, 0);
    assert.equal(decoded.exp - decoded.iat, 7 * 24 * 60 * 60);
    assert.equal(res.data.user.password, undefined);
  });

  it('allows valid MSME login and issues token with role msme', async () => {
    const res = await apiCall(baseUrl, '/auth/login', {
      method: 'POST',
      body: { email: msmeUser.email, password: 'MsmePass123!' }
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.user.role, 'msme');
    const decoded = jwt.verify(res.data.token, TEST_JWT_SECRET);
    assert.equal(decoded.role, 'msme');
    assert.equal(decoded.tokenVersion, 0);
  });

  it('allows admin login with configured env password and issues 12h JWT', async () => {
    const res = await apiCall(baseUrl, '/auth/admin-login', {
      method: 'POST',
      body: { username: TEST_ADMIN_USERNAME, password: TEST_ADMIN_PASSWORD }
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.user.role, 'admin');
    const decoded = jwt.verify(res.data.token, TEST_JWT_SECRET);
    assert.equal(decoded.role, 'admin');
    assert.equal(decoded.tokenVersion, 0);
    assert.equal(decoded.exp - decoded.iat, 12 * 60 * 60);
  });

  it('rejects old/legacy admin password and fails closed when admin env vars are missing', async () => {
    const oldAttempt = await apiCall(baseUrl, '/auth/admin-login', {
      method: 'POST',
      body: { username: TEST_ADMIN_USERNAME, password: LEGACY_TEST_PASSWORD }
    });
    assert.equal(oldAttempt.status, 401);

    const nonString = await apiCall(baseUrl, '/auth/admin-login', {
      method: 'POST',
      body: { username: { $ne: '' }, password: TEST_ADMIN_PASSWORD }
    });
    assert.equal(nonString.status, 400);

    delete process.env.ADMIN_PASSWORD;
    const unconfigured = await apiCall(baseUrl, '/auth/admin-login', {
      method: 'POST',
      body: { username: TEST_ADMIN_USERNAME, password: TEST_ADMIN_PASSWORD }
    });
    assert.equal(unconfigured.status, 503);
  });

  it('provisions new admin with random unusable bcrypt hash and never promotes existing student account', async () => {
    store.users.length = 0;
    const firstLogin = await apiCall(baseUrl, '/auth/admin-login', {
      method: 'POST',
      body: { username: TEST_ADMIN_EMAIL, password: TEST_ADMIN_PASSWORD }
    });
    assert.equal(firstLogin.status, 200);
    const createdAdmin = store.users.find((u) => u.email === TEST_ADMIN_EMAIL);
    assert.ok(createdAdmin);
    assert.equal(createdAdmin.role, 'admin');
    assert.equal(await bcrypt.compare(TEST_ADMIN_PASSWORD, createdAdmin.password), false);

    // Non-admin collision must NOT be promoted
    store.users.length = 0;
    store.users.push({
      _id: oid(),
      name: 'Collision Student',
      email: TEST_ADMIN_EMAIL,
      password: await bcrypt.hash('StudentPass123!', 10),
      role: 'student',
      tokenVersion: 0
    });
    const blocked = await apiCall(baseUrl, '/auth/admin-login', {
      method: 'POST',
      body: { username: TEST_ADMIN_EMAIL, password: TEST_ADMIN_PASSWORD }
    });
    assert.equal(blocked.status, 401);
    assert.equal(store.users[0].role, 'student');
  });

  it('rejects admin account through Student Login even with matching DB password hash', async () => {
    const res = await apiCall(baseUrl, '/auth/login', {
      method: 'POST',
      body: { email: adminUser.email, password: LEGACY_TEST_PASSWORD }
    });
    assert.equal(res.status, 401);
    assert.equal(res.data.message, 'Invalid credentials');
    assert.equal(res.data.token, undefined);
  });

  it('blocks admin accounts from forgot-password and reset-password with generic responses', async () => {
    const forgotAdmin = await apiCall(baseUrl, '/auth/forgot-password', {
      method: 'POST',
      body: { email: adminUser.email }
    });
    const forgotMissing = await apiCall(baseUrl, '/auth/forgot-password', {
      method: 'POST',
      body: { email: 'nonexistent@example.test' }
    });
    assert.equal(forgotAdmin.status, 200);
    assert.equal(forgotMissing.status, 200);
    assert.equal(forgotAdmin.data.message, forgotMissing.data.message);
    assert.equal(adminUser.resetPasswordToken, null);

    // Even if a reset token existed on an admin doc, reset-password rejects it
    const knownOtp = '123456';
    adminUser.resetPasswordToken = hashOtp(knownOtp);
    adminUser.resetPasswordExpires = new Date(Date.now() + 10 * 60 * 1000);
    const resetAdmin = await apiCall(baseUrl, '/auth/reset-password', {
      method: 'POST',
      body: { email: adminUser.email, token: knownOtp, newPassword: 'NewPassword123!' }
    });
    assert.equal(resetAdmin.status, 400);
    assert.equal(await bcrypt.compare('NewPassword123!', adminUser.password), false);
  });

  it('stores HMAC-hashed OTP, enforces 10m expiry, invalidates after 5 concurrent failed attempts, and revokes JWTs after reset', async () => {
    const validOtp = '654321';
    studentUser.resetPasswordToken = hashOtp(validOtp);
    studentUser.resetPasswordExpires = new Date(Date.now() - 1000); // expired
    const expiredRes = await apiCall(baseUrl, '/auth/reset-password', {
      method: 'POST',
      body: { email: studentUser.email, token: validOtp, newPassword: 'BrandNewPassword!' }
    });
    assert.equal(expiredRes.status, 400);

    // Active OTP: 6 concurrent wrong attempts must lock/clear OTP
    studentUser.resetPasswordToken = hashOtp(validOtp);
    studentUser.resetPasswordExpires = new Date(Date.now() + 10 * 60 * 1000);
    studentUser.resetPasswordAttempts = 0;

    const wrongAttempts = await Promise.all(
      Array.from({ length: 6 }, () =>
        apiCall(baseUrl, '/auth/reset-password', {
          method: 'POST',
          body: { email: studentUser.email, token: '000000', newPassword: 'BrandNewPassword!' }
        })
      )
    );
    assert.ok(wrongAttempts.every((r) => r.status === 400));
    assert.equal(studentUser.resetPasswordToken, null);

    // Even the real OTP must fail once invalidated
    const afterLockout = await apiCall(baseUrl, '/auth/reset-password', {
      method: 'POST',
      body: { email: studentUser.email, token: validOtp, newPassword: 'BrandNewPassword!' }
    });
    assert.equal(afterLockout.status, 400);

    // Successful password reset revokes previously issued JWT
    const oldToken = generateAuthToken(studentUser);
    const beforeResetProfile = await apiCall(baseUrl, '/auth/profile', { token: oldToken });
    assert.equal(beforeResetProfile.status, 200);

    studentUser.resetPasswordToken = hashOtp(validOtp);
    studentUser.resetPasswordExpires = new Date(Date.now() + 10 * 60 * 1000);
    studentUser.resetPasswordAttempts = 0;

    const resetOk = await apiCall(baseUrl, '/auth/reset-password', {
      method: 'POST',
      body: { email: studentUser.email, token: validOtp, newPassword: 'BrandNewPassword!' }
    });
    assert.equal(resetOk.status, 200);
    assert.equal(studentUser.resetPasswordToken, null);
    assert.equal(studentUser.tokenVersion, 1);

    const revokedProfile = await apiCall(baseUrl, '/auth/profile', { token: oldToken });
    assert.equal(revokedProfile.status, 401);

    const newLogin = await apiCall(baseUrl, '/auth/login', {
      method: 'POST',
      body: { email: studentUser.email, password: 'BrandNewPassword!' }
    });
    assert.equal(newLogin.status, 200);
    const freshProfile = await apiCall(baseUrl, '/auth/profile', { token: newLogin.data.token });
    assert.equal(freshProfile.status, 200);
  });

  it('prevents admin downgrade to MSME, refreshes token on student->MSME transition, and blocks unauthorized MSME approval', async () => {
    const adminToken = generateAuthToken(adminUser);
    const studentToken = generateAuthToken(studentUser);
    const msmeToken = generateAuthToken(msmeUser);

    const onboardPayload = {
      businessName: 'New Venture',
      founderName: 'Founder',
      email: 'founder@example.test',
      phone: '9876543210',
      udyamNumber: 'UDYAM-KA-01-9999999',
      registrationDate: '2026-01-01',
      businessType: 'LLP',
      sector: 'Robotics',
      productService: 'Arm',
      description: 'Robot arm',
      businessStage: 'Idea'
    };

    // Admin cannot onboard and be downgraded
    const adminOnboard = await apiCall(baseUrl, '/msme', {
      method: 'POST',
      token: adminToken,
      body: onboardPayload
    });
    assert.equal(adminOnboard.status, 403);
    assert.equal(adminUser.role, 'admin');

    // Student onboarding upgrades role and returns refreshed token
    const studentOnboard = await apiCall(baseUrl, '/msme', {
      method: 'POST',
      token: studentToken,
      body: onboardPayload
    });
    assert.equal(studentOnboard.status, 201);
    assert.equal(studentUser.role, 'msme');
    assert.ok(studentOnboard.data.token);
    const refreshedDecoded = jwt.verify(studentOnboard.data.token, TEST_JWT_SECRET);
    assert.equal(refreshedDecoded.role, 'msme');

    // Owner cannot self-approve MSME status
    const ownerApprove = await apiCall(baseUrl, `/msme/${msmeDoc._id}`, {
      method: 'PUT',
      token: msmeToken,
      body: { status: 'Active', businessName: 'Hacked' }
    });
    assert.equal(ownerApprove.status, 403);
    assert.equal(msmeDoc.status, 'Under Review');

    // Owner cannot mass-assign referenceId or arbitrary fields
    const ownerEdit = await apiCall(baseUrl, `/msme/${msmeDoc._id}`, {
      method: 'PUT',
      token: msmeToken,
      body: { businessName: 'Updated MSME', referenceId: 'FAKE', role: 'admin' }
    });
    assert.equal(ownerEdit.status, 200);
    assert.equal(msmeDoc.businessName, 'Updated MSME');
    assert.equal(msmeDoc.referenceId, 'CMRIT-MSME-TEST1');

    // Admin can approve MSME status
    const adminApprove = await apiCall(baseUrl, `/msme/${msmeDoc._id}`, {
      method: 'PUT',
      token: adminToken,
      body: { status: 'Active' }
    });
    assert.equal(adminApprove.status, 200);
    assert.equal(msmeDoc.status, 'Active');
  });

  it('requires authenticated student/MSME for equipment booking and decrements atomically', async () => {
    const unauth = await apiCall(baseUrl, `/inventory/${inventoryItem._id}/book`, { method: 'POST' });
    assert.equal(unauth.status, 401);
    assert.equal(inventoryItem.available, 2);

    const adminToken = generateAuthToken(adminUser);
    const adminBook = await apiCall(baseUrl, `/inventory/${inventoryItem._id}/book`, {
      method: 'POST',
      token: adminToken
    });
    assert.equal(adminBook.status, 403);
    assert.equal(inventoryItem.available, 2);

    const studentToken = generateAuthToken(studentUser);
    const validBook = await apiCall(baseUrl, `/inventory/${inventoryItem._id}/book`, {
      method: 'POST',
      token: studentToken
    });
    assert.equal(validBook.status, 200);
    assert.equal(validBook.data.available, 1);
  });

  it('validates required production env vars and escapes regex metacharacters', () => {
    const prodMissing = validateRequiredEnv({ NODE_ENV: 'production' });
    assert.equal(prodMissing.ok, false);
    assert.ok(prodMissing.missing.includes('JWT_SECRET'));
    assert.ok(prodMissing.missing.includes('OTP_HMAC_SECRET'));
    assert.ok(prodMissing.missing.includes('ADMIN_PASSWORD'));
    assert.ok(prodMissing.missing.includes('CORS_ORIGINS'));

    const prodWeak = validateRequiredEnv({
      NODE_ENV: 'production',
      MONGODB_URI: 'mongodb://localhost/test',
      JWT_SECRET: 'short',
      OTP_HMAC_SECRET: 'short',
      ADMIN_USERNAME: 'admin',
      ADMIN_EMAIL: 'admin@example.test',
      ADMIN_PASSWORD: 'short',
      CORS_ORIGINS: 'https://example.test'
    });
    assert.equal(prodWeak.ok, false);
    assert.equal(prodWeak.weak.length, 3);

    const prodValid = validateRequiredEnv({
      NODE_ENV: 'production',
      MONGODB_URI: 'mongodb://localhost/test',
      JWT_SECRET: crypto.randomBytes(32).toString('hex'),
      OTP_HMAC_SECRET: crypto.randomBytes(32).toString('hex'),
      ADMIN_USERNAME: 'admin',
      ADMIN_EMAIL: 'admin@example.test',
      ADMIN_PASSWORD: `StrongPass!${crypto.randomBytes(6).toString('hex')}`,
      CORS_ORIGINS: 'https://example.test'
    });
    assert.equal(prodValid.ok, true);

    assert.equal(escapeRegex('a+b*(c)?[d]'), 'a\\+b\\*\\(c\\)\\?\\[d\\]');
  });

  it('blocks server startup, seed script, and unconfirmed admin migration in production mode', () => {
    const serverStart = spawnSync(process.execPath, ['server.js'], {
      cwd: backendDir,
      env: { ...process.env, NODE_ENV: 'production', MONGODB_URI: '', JWT_SECRET: '', OTP_HMAC_SECRET: '', ADMIN_PASSWORD: '', ADMIN_USERNAME: '', ADMIN_EMAIL: '', CORS_ORIGINS: '' },
      encoding: 'utf8'
    });
    assert.notEqual(serverStart.status, 0);
    assert.match(serverStart.stderr, /Missing required environment variables/);

    const seedRun = spawnSync(process.execPath, ['scripts/seed.js'], {
      cwd: backendDir,
      env: { ...process.env, NODE_ENV: 'production', ALLOW_DESTRUCTIVE_SEED: 'true' },
      encoding: 'utf8'
    });
    assert.notEqual(seedRun.status, 0);
    assert.match(seedRun.stderr, /Refusing to run destructive seed script in production/);

    const migrationUnconfirmed = spawnSync(process.execPath, ['scripts/reset-admin-password.js'], {
      cwd: backendDir,
      env: { ...process.env, NODE_ENV: 'production', MONGODB_URI: 'mongodb://127.0.0.1:27017/never-connect', ADMIN_EMAIL: TEST_ADMIN_EMAIL },
      encoding: 'utf8'
    });
    assert.notEqual(migrationUnconfirmed.status, 0);
    assert.match(migrationUnconfirmed.stderr, /Production\/Atlas write blocked/);
  });
});
