import test from 'node:test';
import assert from 'node:assert';
import jwt from 'jsonwebtoken';
import { startTestServer, stopTestServer, apiRequest } from './testHelper.js';
import { prisma } from '../src/server.js';
import { ENV } from '../src/config/env.js';

test('End-to-End Inter-Hospital Transfer and Patient Consent Directive Suite', async (t) => {
  await startTestServer();

  const timestamp = Date.now();

  // Setup: Fetch existing seeded hospitals (CCH-001 and LLH-004)
  const [cityCare, lifeLine] = await Promise.all([
    prisma.hospital.findUnique({ where: { hospitalCode: 'CCH-001' } }),
    prisma.hospital.findUnique({ where: { hospitalCode: 'LLH-004' } })
  ]);
  assert.ok(cityCare, 'City Care Hospital should exist');
  assert.ok(lifeLine, 'LifeLine Hospital should exist');

  // 1. Setup Patient
  const patientUser = await prisma.user.create({
    data: {
      email: `patient_transfer_${timestamp}@example.com`,
      passwordHash: 'dummyHash',
      role: 'PATIENT',
      patientProfile: {
        create: {
          encryptedFullName: Buffer.from('Aditya Sharma').toString('base64'),
          emailHash: `hash_transfer_${timestamp}`,
          hospitalProfiles: {
            create: {
              hospitalId: cityCare!.id,
              hospitalPatientId: `CCH-P-${timestamp}`,
              patientStatus: 'ACTIVE'
            }
          }
        }
      }
    },
    include: { patientProfile: true }
  });

  const patientToken = jwt.sign(
    { id: patientUser.id, email: patientUser.email, role: 'PATIENT' },
    ENV.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '1h' }
  );

  // 2. Setup City Care Admin
  const cityCareAdmin = await prisma.user.create({
    data: {
      email: `admin_cch_${timestamp}@citycare.org`,
      passwordHash: 'dummyHash',
      role: 'HOSPITAL_ADMIN',
      adminProfile: {
        create: {
          firstName: 'CityCare',
          lastName: 'Administrator',
          hospitalId: cityCare!.id,
          isSuperAdmin: false
        }
      }
    }
  });

  const cityCareAdminToken = jwt.sign(
    { id: cityCareAdmin.id, email: cityCareAdmin.email, role: 'HOSPITAL_ADMIN', hospitalId: cityCare!.id },
    ENV.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '1h' }
  );

  // 3. Setup LifeLine Admin
  const lifeLineAdmin = await prisma.user.create({
    data: {
      email: `admin_llh_${timestamp}@lifeline.org`,
      passwordHash: 'dummyHash',
      role: 'HOSPITAL_ADMIN',
      adminProfile: {
        create: {
          firstName: 'LifeLine',
          lastName: 'Administrator',
          hospitalId: lifeLine!.id,
          isSuperAdmin: false
        }
      }
    }
  });

  const lifeLineAdminToken = jwt.sign(
    { id: lifeLineAdmin.id, email: lifeLineAdmin.email, role: 'HOSPITAL_ADMIN', hospitalId: lifeLine!.id },
    ENV.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '1h' }
  );

  // 4. Setup LifeLine Doctor
  const lifeLineDoctor = await prisma.user.create({
    data: {
      email: `dr_llh_${timestamp}@lifeline.org`,
      passwordHash: 'dummyHash',
      role: 'DOCTOR',
      doctorProfile: {
        create: {
          firstName: 'Ananya',
          lastName: 'Deshmukh',
          hospitalId: lifeLine!.id,
          specialization: 'Emergency Medicine'
        }
      }
    }
  });

  const lifeLineDoctorToken = jwt.sign(
    { id: lifeLineDoctor.id, email: lifeLineDoctor.email, role: 'DOCTOR', hospitalId: lifeLine!.id },
    ENV.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '1h' }
  );

  let createdConsentId = '';
  let createdTransferId = '';

  // Test 1: Patient Grants Emergency Consent Directive
  await t.test('POST /api/consent - grants emergency consent and automatically initiates transfer ticket', async () => {
    const res = await apiRequest('/api/consent', {
      method: 'POST',
      headers: { Authorization: `Bearer ${patientToken}` },
      body: JSON.stringify({
        sourceHospitalId: cityCare!.id,
        destinationHospitalId: lifeLine!.id,
        purpose: 'EMERGENCY',
        consentScope: 'ALL_RECORDS',
        clinicalReason: 'Acute chest trauma - emergency record transfer',
        validDays: 15
      })
    });

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.consent);
    assert.strictEqual(res.body.consent.consentStatus, 'APPROVED');
    assert.ok(res.body.transfer, 'Transfer should be created automatically');
    assert.strictEqual(res.body.transfer.transferStatus, 'REQUESTED');
    assert.strictEqual(res.body.transfer.transferType, 'EMERGENCY');

    createdConsentId = res.body.consent.id;
    createdTransferId = res.body.transfer.id;
  });

  // Test 2: City Care Admin sees Outgoing Transfer with full patient details
  await t.test('GET /api/admin/transfers/outgoing - shows patient name, email, and patient hospital ID', async () => {
    const res = await apiRequest('/api/admin/transfers/outgoing', {
      headers: {
        Authorization: `Bearer ${cityCareAdminToken}`,
        'x-hospital-id': cityCare!.id
      }
    });

    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.body));

    const transferItem = res.body.find((t: any) => t.id === createdTransferId);
    assert.ok(transferItem, 'Transfer must appear in City Care outgoing list');
    assert.strictEqual(transferItem.patientName, 'Aditya Sharma');
    assert.strictEqual(transferItem.patientEmail, patientUser.email);
    assert.strictEqual(transferItem.patientHospitalId, `CCH-P-${timestamp}`);
    assert.strictEqual(transferItem.destinationHospital.name, lifeLine!.name);
    assert.strictEqual(transferItem.transferStatus, 'REQUESTED');
  });

  // Test 3: City Care Admin views Active Patient Consents
  await t.test('GET /api/admin/transfers/consents - displays routed patient consent directives', async () => {
    const res = await apiRequest('/api/admin/transfers/consents', {
      headers: {
        Authorization: `Bearer ${cityCareAdminToken}`,
        'x-hospital-id': cityCare!.id
      }
    });

    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.body));
    const consentItem = res.body.find((c: any) => c.id === createdConsentId);
    assert.ok(consentItem, 'Consent must appear in City Care consents list');
    assert.strictEqual(consentItem.patientName, 'Aditya Sharma');
    assert.strictEqual(consentItem.purpose, 'EMERGENCY');
    assert.ok(consentItem.transfers.length > 0, 'Consent should link to the active transfer');
  });

  // Test 4: City Care Admin Dispatches Transfer with PQC Signature & Encryption
  await t.test('POST /api/transfers/:id/dispatch - signs with ML-DSA-65 and encrypts with ML-KEM-768', async () => {
    const res = await apiRequest(`/api/transfers/${createdTransferId}/dispatch`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cityCareAdminToken}`,
        'x-hospital-id': cityCare!.id
      }
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.transfer.status, 'DISPATCHED');
    assert.ok(res.body.transfer.pqc.signingKeyId);
    assert.ok(res.body.transfer.pqc.encryptionKeyId);
  });

  // Test 5: LifeLine Admin sees Incoming Transfer with status DISPATCHED
  await t.test('GET /api/admin/transfers/incoming - LifeLine Admin sees incoming transfer', async () => {
    const res = await apiRequest('/api/admin/transfers/incoming', {
      headers: {
        Authorization: `Bearer ${lifeLineAdminToken}`,
        'x-hospital-id': lifeLine!.id
      }
    });

    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.body));

    const transferItem = res.body.find((t: any) => t.id === createdTransferId);
    assert.ok(transferItem, 'Transfer must appear in LifeLine incoming list');
    assert.strictEqual(transferItem.patientName, 'Aditya Sharma');
    assert.strictEqual(transferItem.transferStatus, 'DISPATCHED');
    assert.strictEqual(transferItem.sourceHospital.name, cityCare!.name);
  });

  // Test 6: LifeLine Admin Ingests Transfer & Verifies Cryptography
  await t.test('POST /api/transfers/:id/receive - verifies ML-DSA-65 and decrypts via ML-KEM-768', async () => {
    const res = await apiRequest(`/api/transfers/${createdTransferId}/receive`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${lifeLineAdminToken}`,
        'x-hospital-id': lifeLine!.id
      }
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.match(res.body.message, /verified against ML-DSA-65 signature/i);
  });

  // Test 7: LifeLine Doctor Views Transferred Records
  await t.test('GET /api/doctors/me/external-records - attending doctor can access transferred records', async () => {
    const res = await apiRequest('/api/doctors/me/external-records', {
      headers: { Authorization: `Bearer ${lifeLineDoctorToken}` }
    });

    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.body));
  });

  await stopTestServer();
});
