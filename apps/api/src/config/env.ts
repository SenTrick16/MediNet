import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env from apps/api if present, then cwd
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

function getRequiredEnv(key: string): string {
  const value = process.env[key];
  if (!value || value.trim() === '') {
    throw new Error(`FATAL CONFIGURATION ERROR: Required environment variable "${key}" is missing or empty. Server cannot start safely.`);
  }
  return value.trim();
}

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';

// In production, strictly enforce strong secrets
const jwtSecret = getRequiredEnv('JWT_SECRET');
if (isProduction && jwtSecret.length < 32) {
  throw new Error('FATAL CONFIGURATION ERROR: JWT_SECRET must be at least 32 characters in production.');
}

const masterKek = process.env.PQC_MASTER_KEK || process.env.MASTER_KEY_ENCRYPTION_KEY;
if (isProduction && (!masterKek || masterKek.length < 32)) {
  throw new Error('FATAL CONFIGURATION ERROR: PQC_MASTER_KEK must be set and at least 32 characters in production.');
}

const allowedOriginsRaw = process.env.CORS_ALLOWED_ORIGINS || 'http://localhost:3000,http://127.0.0.1:3000';
const corsAllowedOrigins = allowedOriginsRaw
  .split(',')
  .map(o => o.trim())
  .filter(Boolean);

export const ENV = {
  NODE_ENV: nodeEnv,
  IS_PRODUCTION: isProduction,
  PORT: parseInt(process.env.PORT || '4000', 10),
  JWT_SECRET: jwtSecret,
  PQC_MASTER_KEK: masterKek || 'dev-hospital-master-kek-32bytes-secure-key-2026!',
  CORS_ALLOWED_ORIGINS: corsAllowedOrigins,
  ENABLE_DEMO_ENDPOINTS: process.env.ENABLE_DEMO_ENDPOINTS === 'true' || !isProduction,
  ENABLE_DEMO_OTP: process.env.ENABLE_DEMO_OTP === 'true',
};
