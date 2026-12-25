import dotenv from 'dotenv';

dotenv.config();

// Values that have been published (README, SETUP, git history) and must never be accepted.
const KNOWN_WEAK_JWT_SECRETS = new Set([
  'your-super-secret-jwt-key-change-this-in-production'
]);
const KNOWN_WEAK_ADMIN_PASSWORDS = new Set(['REDACTED_PASSWORD']);

const MIN_JWT_SECRET_LENGTH = 32;
const MIN_ADMIN_PASSWORD_LENGTH = 12;

const isProduction = process.env.NODE_ENV === 'production';
const problems = [];

const read = (name) => {
  const value = process.env[name];
  return typeof value === 'string' ? value.trim() : '';
};

const mongodbUri = read('MONGODB_URI');
if (!mongodbUri) problems.push('MONGODB_URI is required.');

const jwtSecret = read('JWT_SECRET');
if (!jwtSecret) {
  problems.push('JWT_SECRET is required.');
} else if (jwtSecret.length < MIN_JWT_SECRET_LENGTH) {
  problems.push(`JWT_SECRET must be at least ${MIN_JWT_SECRET_LENGTH} characters (generate one with: openssl rand -base64 48).`);
} else if (KNOWN_WEAK_JWT_SECRETS.has(jwtSecret)) {
  problems.push('JWT_SECRET is a publicly known placeholder. Generate a new one with: openssl rand -base64 48');
}

// Not trimmed: a password may legitimately start or end with whitespace.
const adminPassword = process.env.ADMIN_PASSWORD || '';
if (!adminPassword) {
  problems.push('ADMIN_PASSWORD is required.');
} else if (adminPassword.length < MIN_ADMIN_PASSWORD_LENGTH) {
  problems.push(`ADMIN_PASSWORD must be at least ${MIN_ADMIN_PASSWORD_LENGTH} characters.`);
} else if (KNOWN_WEAK_ADMIN_PASSWORDS.has(adminPassword)) {
  problems.push('ADMIN_PASSWORD is a publicly known default. Choose a new one.');
}

const corsOrigins = read('CORS_ORIGINS')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
if (isProduction && corsOrigins.length === 0) {
  problems.push('CORS_ORIGINS is required in production (comma-separated list of allowed frontend URLs).');
}

if (problems.length > 0) {
  console.error('❌ Invalid server configuration. Refusing to start:');
  problems.forEach((problem) => console.error(`   - ${problem}`));
  process.exit(1);
}

const config = Object.freeze({
  isProduction,
  port: Number(read('PORT')) || 5000,
  mongodbUri,
  jwtSecret,
  corsOrigins,
  admin: Object.freeze({
    username: read('ADMIN_USERNAME') || 'admin',
    email: (read('ADMIN_EMAIL') || 'admin@cmrit.ac.in').toLowerCase(),
    password: adminPassword
  })
});

export default config;
