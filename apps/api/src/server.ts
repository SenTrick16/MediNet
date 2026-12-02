import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { PrismaClient } from '@hms/database';
import { NoblePQCProvider, HybridEncryptionService, SignatureService } from '@hms/crypto';
import { ENV } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { autoCancelExpiredAppointments } from './services/appointmentLifecycle.service.js';
import authRouter from './modules/auth/auth.controller.js';
import reportsRouter from './modules/reports/reports.controller.js';
import patientsRouter from './modules/patients/patients.controller.js';
import adminRouter from './modules/admin/admin.controller.js';
import doctorsRouter from './modules/doctors/doctors.controller.js';
import superadminRouter from './modules/superadmin/superadmin.controller.js';
import consentRouter from './modules/consent/consent.controller.js';
import transfersRouter from './modules/transfers/transfers.controller.js';

const app = express();
const port = ENV.PORT;

// Trust first proxy (Render/reverse proxy) so express-rate-limit reads client IP accurately
app.set('trust proxy', 1);

// Security Headers
app.use(helmet());

// Explicit CORS Origin Allowlist with Tenant Context Header (Finding 10)
app.use(cors({
  origin: (origin, callback) => {
    // Allow non-browser requests (e.g., tests, curl, internal server calls)
    if (!origin) return callback(null, true);
    if (ENV.CORS_ALLOWED_ORIGINS.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error(`CORS policy violation: Origin "${origin}" is not allowed.`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-hospital-id']
}));

// Request payload limit (Finding 9)
app.use(express.json({ limit: '15mb' }));

const prisma = new PrismaClient();
const pqcProvider = new NoblePQCProvider();
const encryptionService = new HybridEncryptionService(pqcProvider);
const signatureService = new SignatureService(pqcProvider);

// API Routes
app.use('/api/auth', authRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/patients', patientsRouter);
app.use('/api/admin', adminRouter);
app.use('/api/hospital-admin', adminRouter);
app.use('/api/super-admin', superadminRouter);
app.use('/api/doctors', doctorsRouter);
app.use('/api/consent', consentRouter);
app.use('/api/transfers', transfersRouter);

// Comprehensive Health Check (Finding 15)
app.get('/health', async (req, res) => {
  try {
    // 1. Verify database connectivity
    await prisma.$queryRaw`SELECT 1`;

    // 2. Verify PQC cryptographic engine
    const kem = pqcProvider.generateKEMKeyPair();
    const dsa = pqcProvider.generateSignatureKeyPair();
    const pqcReady = Boolean(kem.publicKey?.length && dsa.publicKey?.length);

    // 3. Verify Multi-Hospital Tenant Readiness
    const hospitalCount = await prisma.hospital.count({ where: { isActive: true } });

    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      database: 'connected',
      activeHospitals: hospitalCount,
      pqc: {
        engine: 'Noble-PQC',
        mlKem768: pqcReady ? 'ready' : 'error',
        mlDsa65: pqcReady ? 'ready' : 'error'
      },
      environment: ENV.NODE_ENV
    });
  } catch (err: any) {
    console.error('[HEALTH_CHECK_FAILED]', err);
    res.status(503).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      database: 'disconnected',
      error: 'Health check probe failed'
    });
  }
});

// PQC Test Endpoint (Restricted to non-production demo environments)
app.get('/test-pqc', async (req, res) => {
  if (!ENV.ENABLE_DEMO_ENDPOINTS) {
    return res.status(403).json({ error: 'Endpoint disabled in production' });
  }

  try {
    const patientKeys = pqcProvider.generateKEMKeyPair();
    const sensitiveData = "Patient has acute bronchitis.";
    const encryptedPayload = await encryptionService.encrypt(sensitiveData, patientKeys.publicKey);
    const decrypted = await encryptionService.decrypt(encryptedPayload, patientKeys.privateKey);

    const adminKeys = pqcProvider.generateSignatureKeyPair();
    const pdfBytes = Buffer.from("PDF_FILE_BYTES_MOCK", 'utf8');
    const signatureInfo = await signatureService.signDocument(pdfBytes, adminKeys.privateKey);
    const isValid = await signatureService.verifyDocument(pdfBytes, signatureInfo.signatureBase64, adminKeys.publicKey);

    res.json({
      pqc: {
        kem: {
          algorithm: 'ML-KEM-768',
          publicKeyLengthBytes: patientKeys.publicKey.length,
          privateKeyLengthBytes: patientKeys.privateKey.length,
          encryptionMatches: decrypted === sensitiveData
        },
        signature: {
          algorithm: 'ML-DSA-65',
          publicKeyLengthBytes: adminKeys.publicKey.length,
          privateKeyLengthBytes: adminKeys.privateKey.length,
          signatureLengthBytes: Buffer.from(signatureInfo.signatureBase64, 'base64').length,
          verified: isValid
        }
      }
    });
  } catch (err: any) {
    res.status(500).json({ error: 'PQC test failed: ' + err.message });
  }
});

// Centralized error handler
app.use(errorHandler);

if (process.env.NODE_ENV !== 'test') {
  app.listen(port, () => {
    console.log(`[Multi-Hospital PQC Backend] Server running on http://localhost:${port}`);
    console.log(`[Multi-Hospital PQC Backend] Health check available at http://localhost:${port}/health`);
  });

  // Initial and periodic (every 60s) cleanup of past expired appointments
  autoCancelExpiredAppointments(prisma).catch(err =>
    console.error('[APPOINTMENT_EXPIRY_INIT_ERROR]', err)
  );

  setInterval(async () => {
    try {
      await autoCancelExpiredAppointments(prisma);
    } catch (err) {
      console.error('[APPOINTMENT_EXPIRY_SWEEPER_ERROR]', err);
    }
  }, 60 * 1000);
}

export { app, prisma };
export default app;
