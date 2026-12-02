import test from 'node:test';
import assert from 'node:assert';
import jwt from 'jsonwebtoken';
import { startTestServer, stopTestServer, apiRequest } from './testHelper.js';
import { prisma } from '../src/server.js';
import { ENV } from '../src/config/env.js';

test('Multi-Hospital Tenant Isolation, Administration & PQC Transfer Suite', async (t) => {
  await startTestServer();

  const timestamp = Date.now();

  // Test entities
  let superAdminToken = '';
  let hospitalAdminA_Token = '';
  let hospitalAdminB_Token = '';
  let patientToken = '';
  let patientUserId = '';
  let patientProfileId = '';

  let hospitalA_Id = '';
  let hospitalB_Id = '';
  let newlyCreatedHospitalId = '';

  // Setup: Fetch existing seeded hospitals (CCH-001 and ADH-002)
  const [hospA, hospB] = await Promise.all([
    prisma.hospital.findUnique({ where: { hospitalCode: 'CCH-001' } }),
    prisma.hospital.findUnique({ where: { hospitalCode: 'ADH-002' } })
  ]);
  assert.ok(hospA, 'Hospital A (CCH-001) should exist from seed');
  assert.ok(hospB, 'Hospital B (ADH-002) should exist from seed');
  hospitalA_Id = hospA!.id;
  hospitalB_Id = hospB!.id;

  // 1. Setup Super Admin
  const superAdminUser = await prisma.user.create({
    data: {
      email: `super_test_${timestamp}@pqc-health.gov.in`,
      passwordHash: 'dummyHash',
      role: 'SUPER_ADMIN',
      adminProfile: {
        create: {
          firstName: 'Global',
          lastName: 'Director',
          isSuperAdmin: true
        }
      }
    }
  });
  superAdminToken = jwt.sign(
    { id: superAdminUser.id, email: superAdminUser.email, role: 'SUPER_ADMIN', isSuperAdmin: true },
    ENV.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '1h' }
  );

  // 2. Setup Hospital Admin for Hospital A
  const adminAUser = await prisma.user.create({
    data: {
      email: `adminA_${timestamp}@cch.org`,
      passwordHash: 'dummyHash',
      role: 'HOSPITAL_ADMIN',
      adminProfile: {
        create: {
          firstName: 'Admin',
          lastName: 'HospitalA',
          hospitalId: hospitalA_Id,
          isSuperAdmin: false
        }
      },
      hospitalMemberships: {
        create: {
          hospitalId: hospitalA_Id,
          role: 'HOSPITAL_ADMIN',
          status: 'ACTIVE'
        }
      }
    }
  });
  hospitalAdminA_Token = jwt.sign(
    { id: adminAUser.id, email: adminAUser.email, role: 'HOSPITAL_ADMIN', hospitalId: hospitalA_Id },
    ENV.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '1h' }
  );

  // 3. Setup Hospital Admin for Hospital B
  const adminBUser = await prisma.user.create({
    data: {
      email: `adminB_${timestamp}@adh.org`,
      passwordHash: 'dummyHash',
      role: 'HOSPITAL_ADMIN',
      adminProfile: {
        create: {
          firstName: 'Admin',
          lastName: 'HospitalB',
          hospitalId: hospitalB_Id,
          isSuperAdmin: false
        }
      },
      hospitalMemberships: {
        create: {
          hospitalId: hospitalB_Id,
          role: 'HOSPITAL_ADMIN',
          status: 'ACTIVE'
        }
      }
    }
  });
  hospitalAdminB_Token = jwt.sign(
    { id: adminBUser.id, email: adminBUser.email, role: 'HOSPITAL_ADMIN', hospitalId: hospitalB_Id },
    ENV.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '1h' }
  );

  // 4. Setup Multi-Hospital Patient
  const patientUser = await prisma.user.create({
    data: {
      email: `patient_multi_${timestamp}@example.com`,
      passwordHash: 'dummyHash',
      role: 'PATIENT',
      patientProfile: {
        create: {
          encryptedFullName: Buffer.from('Multi Hospital Patient').toString('base64'),
          emailHash: `hash_patient_${timestamp}`
        }
      },
      hospitalMemberships: {
        create: {
          hospitalId: hospitalA_Id,
          role: 'PATIENT',
          status: 'ACTIVE'
        }
      }
    },
    include: { patientProfile: true }
  });
  patientUserId = patientUser.id;
  patientProfileId = patientUser.patientProfile!.id;

  // Create initial hospital patient profile in Hospital A
  await prisma.hospitalPatientProfile.create({
    data: {
      hospitalId: hospitalA_Id,
      patientId: patientProfileId,
      hospitalPatientId: `CCH-P-${timestamp.toString().slice(-4)}`
    }
  });

  patientToken = jwt.sign(
    { id: patientUserId, email: patientUser.email, role: 'PATIENT', hospitalId: hospitalA_Id },
    ENV.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '1h' }
  );

  // Teardown
  t.after(async () => {
    // Delete test-created resources
    await prisma.interHospitalTransfer.deleteMany({ where: { patientId: patientProfileId } });
    await prisma.patientConsent.deleteMany({ where: { patientId: patientProfileId } });
    await prisma.medicalRecord.deleteMany({ where: { patientId: patientProfileId } });
    await prisma.hospitalPatientProfile.deleteMany({ where: { patientId: patientProfileId } });
    await prisma.hospitalMembership.deleteMany({ where: { userId: { in: [superAdminUser.id, adminAUser.id, adminBUser.id, patientUserId] } } });
    await prisma.patientProfile.deleteMany({ where: { id: patientProfileId } });
    await prisma.adminProfile.deleteMany({ where: { userId: { in: [superAdminUser.id, adminAUser.id, adminBUser.id] } } });
    await prisma.auditLog.deleteMany({ where: { userId: { in: [superAdminUser.id, adminAUser.id, adminBUser.id, patientUserId] } } });
    await prisma.user.deleteMany({ where: { id: { in: [superAdminUser.id, adminAUser.id, adminBUser.id, patientUserId] } } });

    if (newlyCreatedHospitalId) {
      await prisma.cryptographicKey.deleteMany({ where: { hospitalId: newlyCreatedHospitalId } });
      await prisma.department.deleteMany({ where: { hospitalId: newlyCreatedHospitalId } });
      await prisma.hospital.deleteMany({ where: { id: newlyCreatedHospitalId } });
    }

    await stopTestServer();
  });

  // Test 1: Public Hospital Directory
  await t.test('GET /api/auth/hospitals - lists active hospitals publicly', async () => {
    const res = await apiRequest('/api/auth/hospitals');
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.body));
    assert.ok(res.body.length >= 4, 'Should contain at least the 4 seeded hospitals');
    const cch = res.body.find((h: any) => h.hospitalCode === 'CCH-001');
    assert.ok(cch, 'City Care Hospital should be present');
  });

  // Test 2: Super Admin Platform Metrics
  await t.test('GET /api/super-admin/stats - Super Admin retrieves global platform metrics', async () => {
    const res = await apiRequest('/api/super-admin/stats', {
      headers: { Authorization: `Bearer ${superAdminToken}` }
    });
    assert.strictEqual(res.status, 200);
    assert.ok(res.body.totalHospitals >= 4);
    assert.ok(res.body.totalKeys >= 8);
  });

  // Test 3: Super Admin Hospital Onboarding with Automated PQC Key Provisioning
  await t.test('POST /api/super-admin/hospitals - onboards new hospital with ML-KEM-768 & ML-DSA-65 keys', async () => {
    const uniqueCode = `TEST-${timestamp.toString().slice(-4)}`;
    const res = await apiRequest('/api/super-admin/hospitals', {
      method: 'POST',
      headers: { Authorization: `Bearer ${superAdminToken}` },
      body: JSON.stringify({
        name: 'Apex Super Specialty Hospital',
        hospitalCode: uniqueCode,
        address: '42 Science City Road',
        city: 'Kolkata',
        state: 'West Bengal',
        phone: '+91-33-2222-3333',
        email: `apex_${timestamp}@hospital.gov.in`,
        description: 'Advanced tertiary care and research facility'
      })
    });

    assert.strictEqual(res.status, 201);
    assert.ok(res.body.success);
    assert.ok(res.body.hospital.id);
    newlyCreatedHospitalId = res.body.hospital.id;

    // Verify cryptographic keys were automatically provisioned for this new tenant
    const keys = await prisma.cryptographicKey.findMany({
      where: { hospitalId: newlyCreatedHospitalId }
    });
    assert.strictEqual(keys.length, 2, 'Should have provisioned exactly 2 PQC keys (ML-KEM-768 and ML-DSA-65)');
    assert.ok(keys.some(k => k.algorithm === 'ML-KEM-768'));
    assert.ok(keys.some(k => k.algorithm === 'ML-DSA-65'));
  });

  // Test 4: Hospital Admin Tenant Isolation
  await t.test('GET /api/admin/stats - Hospital Admin is strictly scoped to assigned hospital', async () => {
    // Admin A calls stats
    const resA = await apiRequest('/api/admin/stats', {
      headers: { Authorization: `Bearer ${hospitalAdminA_Token}` }
    });
    assert.strictEqual(resA.status, 200);

    // Admin B calls stats
    const resB = await apiRequest('/api/admin/stats', {
      headers: { Authorization: `Bearer ${hospitalAdminB_Token}` }
    });
    assert.strictEqual(resB.status, 200);

    // Verify non-admin cannot access admin endpoint
    const resPatient = await apiRequest('/api/admin/stats', {
      headers: { Authorization: `Bearer ${patientToken}` }
    });
    assert.strictEqual(resPatient.status, 403);
  });

  // Test 4b: Hospital Admin Audit Log Tenant Isolation & Super Admin Exclusion
  await t.test('GET /api/admin/audit-logs - Hospital Admin sees only hospital-internal logs, strictly excluding Super Admin logs', async () => {
    // 1. Seed two audit logs for Hospital A: one by Super Admin, one by Hospital Admin A
    await prisma.auditLog.create({
      data: {
        hospitalId: hospitalA_Id,
        userId: superAdminUser.id,
        role: 'SUPER_ADMIN',
        action: 'UPDATE_SYSTEM_POLICY',
        resourceType: 'System',
        resourceId: hospitalA_Id,
        success: true
      }
    });

    await prisma.auditLog.create({
      data: {
        hospitalId: hospitalA_Id,
        userId: adminAUser.id,
        role: 'HOSPITAL_ADMIN',
        action: 'UPDATE_HOSPITAL_ROSTER',
        resourceType: 'Hospital',
        resourceId: hospitalA_Id,
        success: true
      }
    });

    // 2. Hospital Admin A calls GET /api/admin/audit-logs
    const res = await apiRequest('/api/admin/audit-logs', {
      headers: { Authorization: `Bearer ${hospitalAdminA_Token}` }
    });

    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.body));

    // Hospital Admin A must see hospital-internal log
    const hasHospitalAdminLog = res.body.some((l: any) => l.action === 'UPDATE_HOSPITAL_ROSTER');
    assert.strictEqual(hasHospitalAdminLog, true, 'Hospital Admin should see hospital internal action');

    // Hospital Admin A MUST NOT see Super Admin log
    const hasSuperAdminLog = res.body.some(
      (l: any) => l.role === 'SUPER_ADMIN' ||
                  l.user?.role === 'SUPER_ADMIN' ||
                  l.user?.email?.includes('superadmin') ||
                  l.action === 'UPDATE_SYSTEM_POLICY'
    );
    assert.strictEqual(hasSuperAdminLog, false, 'Hospital Admin MUST NOT see Super Admin actions in hospital audit trail');

    // 3. Super Admin calls platform audit logs filtered by Hospital A and CAN see both
    const superRes = await apiRequest(`/api/super-admin/audit-logs?hospitalId=${hospitalA_Id}`, {
      headers: { Authorization: `Bearer ${superAdminToken}` }
    });
    assert.strictEqual(superRes.status, 200);
    const superHasSuperLog = superRes.body.logs.some((l: any) => l.action === 'UPDATE_SYSTEM_POLICY');
    assert.strictEqual(superHasSuperLog, true, 'Super Admin CAN see Super Admin actions on Hospital A');
  });

  // Test 5: Multi-Hospital Patient Enrollment
  await t.test('POST /api/auth/join-hospital - patient enrolls in second hospital with distinct ID', async () => {
    const res = await apiRequest('/api/auth/join-hospital', {
      method: 'POST',
      headers: { Authorization: `Bearer ${patientToken}` },
      body: JSON.stringify({ hospitalId: hospitalB_Id })
    });

    assert.strictEqual(res.status, 201);
    assert.ok(res.body.success);
    assert.ok(res.body.hospital.patientHospitalId.includes('-P-'));

    // Check GET /me returns both hospitals
    const meRes = await apiRequest('/api/patients/me', {
      headers: { Authorization: `Bearer ${patientToken}` }
    });
    assert.strictEqual(meRes.status, 200);
    assert.strictEqual(meRes.body.hospitals.length, 2);
  });

  // Test 6: Patient Grants Inter-Hospital Consent
  let createdConsentId = '';
  await t.test('POST /api/consent - patient grants purpose-limited consent between hospitals', async () => {
    const res = await apiRequest('/api/consent', {
      method: 'POST',
      headers: { Authorization: `Bearer ${patientToken}` },
      body: JSON.stringify({
        sourceHospitalId: hospitalA_Id,
        destinationHospitalId: hospitalB_Id,
        purpose: 'SECOND_OPINION',
        consentScope: 'ALL_RECORDS',
        validDays: 14
      })
    });

    assert.strictEqual(res.status, 201);
    assert.ok(res.body.success);
    assert.strictEqual(res.body.consent.consentStatus, 'APPROVED');
    createdConsentId = res.body.consent.id;
  });

  // Test 7: Inter-Hospital Transfer Initiation
  let createdTransferId = '';
  await t.test('POST /api/transfers/request - requests record transfer backed by valid consent', async () => {
    const res = await apiRequest('/api/transfers/request', {
      method: 'POST',
      headers: { Authorization: `Bearer ${patientToken}` },
      body: JSON.stringify({
        sourceHospitalId: hospitalA_Id,
        destinationHospitalId: hospitalB_Id,
        clinicalReason: 'Cardiology second opinion consultation at Apollo Hospital',
        transferType: 'SECOND_OPINION',
        consentId: createdConsentId
      })
    });

    assert.strictEqual(res.status, 201);
    assert.ok(res.body.success);
    assert.strictEqual(res.body.transfer.transferStatus, 'REQUESTED');
    createdTransferId = res.body.transfer.id;
  });

  // Test 8: PQC Record Dispatch (ML-DSA-65 Manifest Signature + ML-KEM-768 Package Encryption)
  await t.test('POST /api/transfers/:id/dispatch - source hospital dispatches PQC package', async () => {
    // Hospital B staff cannot dispatch Hospital A's transfer
    const unauthorizedRes = await apiRequest(`/api/transfers/${createdTransferId}/dispatch`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${hospitalAdminB_Token}` }
    });
    assert.strictEqual(unauthorizedRes.status, 403);

    // Hospital A staff dispatches
    const res = await apiRequest(`/api/transfers/${createdTransferId}/dispatch`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${hospitalAdminA_Token}` }
    });

    assert.strictEqual(res.status, 200);
    assert.ok(res.body.success);
    assert.strictEqual(res.body.transfer.status, 'DISPATCHED');
    assert.strictEqual(res.body.transfer.pqc.signingAlgorithm, 'ML-DSA-65+SHA256');
    assert.strictEqual(res.body.transfer.pqc.encryptionAlgorithm, 'ML-KEM-768+HKDF-SHA256+AES-256-GCM');
  });

  // Test 9: PQC Record Receive, Cryptographic Verification & Ingestion
  await t.test('POST /api/transfers/:id/receive - destination hospital decapsulates, verifies ML-DSA & ingests', async () => {
    // Hospital A staff cannot receive Hospital B's transfer
    const unauthorizedRes = await apiRequest(`/api/transfers/${createdTransferId}/receive`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${hospitalAdminA_Token}` }
    });
    assert.strictEqual(unauthorizedRes.status, 403);

    // Hospital B staff receives and cryptographically validates
    const res = await apiRequest(`/api/transfers/${createdTransferId}/receive`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${hospitalAdminB_Token}` }
    });

    assert.strictEqual(res.status, 200);
    assert.ok(res.body.success);
    assert.match(res.body.message, /verified against ML-DSA-65 signature and SHA-256 hashes/i);
  });

  // Test 10: Patient Revokes Consent
  await t.test('PUT /api/consent/:id/revoke - patient revokes consent', async () => {
    const res = await apiRequest(`/api/consent/${createdConsentId}/revoke`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${patientToken}` }
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.consent.consentStatus, 'REVOKED');
  });
});
