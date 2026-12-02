import test from 'node:test';
import assert from 'node:assert';
import jwt from 'jsonwebtoken';
import { NoblePQCProvider, HybridEncryptionService } from '@hms/crypto';
import { startTestServer, stopTestServer, apiRequest } from './testHelper.js';
import { prisma } from '../src/server.js';
import { ENV } from '../src/config/env.js';
import { KeyManagerService } from '../src/services/keyManager.service.js';

test('Medical Reports Lifecycle, PQC Signing, Verification & Authorization Suite', async (t) => {
  await startTestServer();

  const timestamp = Date.now();
  const pqcProvider = new NoblePQCProvider();
  const encService = new HybridEncryptionService(pqcProvider);
  const keyManager = new KeyManagerService(prisma, pqcProvider);

  // Ensure active KEM and DSA keys exist
  const encKey = await keyManager.getActiveEncryptionKey();
  const signingKey = await keyManager.getActiveSigningKey();

  const adminEmail = `rep_admin_${timestamp}@example.com`;
  const doctorEmail = `rep_doc_${timestamp}@example.com`;
  const otherDoctorEmail = `rep_other_doc_${timestamp}@example.com`;
  const patientEmail = `rep_pat_${timestamp}@example.com`;
  const otherPatientEmail = `rep_other_pat_${timestamp}@example.com`;

  const realPatientName = 'Dr. Jane PQC Doe';

  // 1. Setup Department
  const department = await prisma.department.findFirst() || await prisma.department.create({
    data: { name: `Dept ${timestamp}`, description: 'Test Department' }
  });

  // 2. Setup Admin
  const adminUser = await prisma.user.create({
    data: {
      email: adminEmail,
      passwordHash: 'dummyHash',
      role: 'ADMIN',
      adminProfile: { create: { firstName: 'Super', lastName: 'Admin' } }
    },
    include: { adminProfile: true }
  });
  const adminToken = jwt.sign({ id: adminUser.id, email: adminEmail, role: 'ADMIN' }, ENV.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' });

  // 3. Setup Attending Doctor
  const docUser = await prisma.user.create({
    data: {
      email: doctorEmail,
      passwordHash: 'dummyHash',
      role: 'DOCTOR',
      doctorProfile: { create: { firstName: 'Gregory', lastName: 'House', departmentId: department.id } }
    },
    include: { doctorProfile: true }
  });
  const docProfileId = docUser.doctorProfile!.id;
  const docToken = jwt.sign({ id: docUser.id, email: doctorEmail, role: 'DOCTOR' }, ENV.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' });

  // 4. Setup Other Doctor
  const otherDocUser = await prisma.user.create({
    data: {
      email: otherDoctorEmail,
      passwordHash: 'dummyHash',
      role: 'DOCTOR',
      doctorProfile: { create: { firstName: 'Other', lastName: 'Doctor', departmentId: department.id } }
    },
    include: { doctorProfile: true }
  });
  const otherDocToken = jwt.sign({ id: otherDocUser.id, email: otherDoctorEmail, role: 'DOCTOR' }, ENV.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' });

  // 5. Setup Patient 1 with ML-KEM encrypted profile
  const encryptedNamePayload = await encService.encrypt(realPatientName, encKey.publicKeyBytes, encKey.id);
  const patient1User = await prisma.user.create({
    data: {
      email: patientEmail,
      passwordHash: 'dummyHash',
      role: 'PATIENT',
      patientProfile: {
        create: {
          encryptedFullName: JSON.stringify(encryptedNamePayload),
          emailHash: `hash_${patientEmail}`
        }
      }
    },
    include: { patientProfile: true }
  });
  const patient1ProfileId = patient1User.patientProfile!.id;
  const patient1Token = jwt.sign({ id: patient1User.id, email: patientEmail, role: 'PATIENT' }, ENV.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' });

  // 6. Setup Patient 2
  const patient2User = await prisma.user.create({
    data: {
      email: otherPatientEmail,
      passwordHash: 'dummyHash',
      role: 'PATIENT',
      patientProfile: {
        create: {
          encryptedFullName: JSON.stringify(await encService.encrypt('Other Patient', encKey.publicKeyBytes, encKey.id)),
          emailHash: `hash_${otherPatientEmail}`
        }
      }
    },
    include: { patientProfile: true }
  });
  const patient2Token = jwt.sign({ id: patient2User.id, email: otherPatientEmail, role: 'PATIENT' }, ENV.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' });

  // 7. Setup Appointment for Patient 1 with Doctor 1
  const appointment = await prisma.appointment.create({
    data: {
      patientId: patient1ProfileId,
      doctorId: docProfileId,
      scheduledAt: new Date(Date.now() + 86400000),
      durationMinutes: 30,
      status: 'CONFIRMED',
      reasonForVisit: 'Severe chest tightness'
    }
  });

  let createdReportId = '';
  let downloadedPdfBase64 = '';

  t.after(async () => {
    // Teardown
    if (createdReportId) {
      await prisma.reportSignature.deleteMany({ where: { reportId: createdReportId } });
      await prisma.medicalReport.deleteMany({ where: { id: createdReportId } });
    }
    await prisma.appointment.deleteMany({ where: { id: appointment.id } });
    await prisma.patientProfile.deleteMany({ where: { userId: { in: [patient1User.id, patient2User.id] } } });
    await prisma.doctorProfile.deleteMany({ where: { userId: { in: [docUser.id, otherDocUser.id] } } });
    await prisma.adminProfile.deleteMany({ where: { userId: adminUser.id } });
    await prisma.auditLog.deleteMany({ where: { userId: { in: [adminUser.id, docUser.id, otherDocUser.id, patient1User.id, patient2User.id] } } });
    await prisma.user.deleteMany({ where: { id: { in: [adminUser.id, docUser.id, otherDocUser.id, patient1User.id, patient2User.id] } } });
    await stopTestServer();
  });

  await t.test('POST /api/reports/draft - non-assigned doctor cannot create report draft', async () => {
    const res = await apiRequest('/api/reports/draft', {
      method: 'POST',
      headers: { Authorization: `Bearer ${otherDocToken}` },
      body: JSON.stringify({ appointmentId: appointment.id })
    });

    assert.strictEqual(res.status, 403);
    assert.match(res.body.error, /Forbidden/i);
  });

  await t.test('POST /api/reports/draft - assigned doctor creates report draft', async () => {
    const res = await apiRequest('/api/reports/draft', {
      method: 'POST',
      headers: { Authorization: `Bearer ${docToken}` },
      body: JSON.stringify({ appointmentId: appointment.id })
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.status, 'DRAFT');
    assert.strictEqual(res.body.doctorId, docProfileId);
    createdReportId = res.body.id;
  });

  await t.test('PUT /api/reports/:id - non-assigned doctor cannot edit report draft', async () => {
    const res = await apiRequest(`/api/reports/${createdReportId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${otherDocToken}` },
      body: JSON.stringify({
        primaryDiagnosis: 'Unauthorized edit attempt'
      })
    });

    assert.strictEqual(res.status, 403);
    assert.match(res.body.error, /Forbidden/i);
  });

  await t.test('PUT /api/reports/:id - assigned doctor edits report draft', async () => {
    const res = await apiRequest(`/api/reports/${createdReportId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${docToken}` },
      body: JSON.stringify({
        primaryDiagnosis: 'Acute Bronchitis',
        treatment: 'Amoxicillin 500mg TDS x 7 days',
        symptoms: 'Productive cough, low-grade fever',
        notes: 'Rest and hydrate'
      })
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.status, 'DRAFT');
    assert.strictEqual(res.body.primaryDiagnosis, 'Acute Bronchitis');
  });

  await t.test('POST /api/reports/:id/sign - non-admin cannot sign report', async () => {
    const res = await apiRequest(`/api/reports/${createdReportId}/sign`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${docToken}` }
    });

    assert.strictEqual(res.status, 403);
  });

  await t.test('POST /api/reports/:id/sign - rejects signing report that is still in DRAFT', async () => {
    const res = await apiRequest(`/api/reports/${createdReportId}/sign`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` }
    });

    assert.strictEqual(res.status, 400);
    assert.match(res.body.error, /Only reports in PENDING_ADMIN_REVIEW can be approved/i);
  });

  await t.test('PUT /api/reports/:id - doctor submits report for admin review', async () => {
    const res = await apiRequest(`/api/reports/${createdReportId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${docToken}` },
      body: JSON.stringify({ submit: true })
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.status, 'PENDING_ADMIN_REVIEW');
  });

  await t.test('POST /api/reports/:id/sign - admin signs report, decrypting patient name via ML-KEM and signing with ML-DSA-65', async () => {
    const res = await apiRequest(`/api/reports/${createdReportId}/sign`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` }
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.report.status, 'APPROVED');
    assert.ok(res.body.documentBase64);
    assert.ok(res.body.report.pdfUrl);
    assert.ok(res.body.report.documentHash);
    assert.ok(res.body.report.signature);
    assert.strictEqual(res.body.report.signature.keyId, signingKey.id);
  });

  await t.test('GET /api/reports/:id/download - patient downloads own approved report', async () => {
    const res = await apiRequest(`/api/reports/${createdReportId}/download`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${patient1Token}` }
    });

    assert.strictEqual(res.status, 200);
    assert.ok(res.body.documentBase64);
    downloadedPdfBase64 = res.body.documentBase64;
  });

  await t.test('GET /api/reports/:id/download - other patient is forbidden from downloading report', async () => {
    const res = await apiRequest(`/api/reports/${createdReportId}/download`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${patient2Token}` }
    });

    assert.strictEqual(res.status, 403);
    assert.match(res.body.error, /Forbidden/i);
  });

  await t.test('GET /api/reports/:id/download - non-assigned doctor is forbidden from downloading report', async () => {
    const res = await apiRequest(`/api/reports/${createdReportId}/download`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${otherDocToken}` }
    });

    assert.strictEqual(res.status, 403);
    assert.match(res.body.error, /Forbidden/i);
  });

  await t.test('POST /api/reports/:id/verify - successfully verifies authentic signed report PDF using stored keyId', async () => {
    const res = await apiRequest(`/api/reports/${createdReportId}/verify`, {
      method: 'POST',
      body: JSON.stringify({ documentBase64: downloadedPdfBase64 })
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.valid, true);
    assert.strictEqual(res.body.status, 'AUTHENTIC');
    assert.strictEqual(res.body.keyId, signingKey.id);
    assert.strictEqual(res.body.algorithm, 'ML-DSA-65+SHA256');
  });

  await t.test('POST /api/reports/:id/verify - rejects tampered document content', async () => {
    // Tamper single byte in the PDF base64
    const mid = Math.floor(downloadedPdfBase64.length / 2);
    const tamperedChar = downloadedPdfBase64[mid] === 'A' ? 'B' : 'A';
    const tamperedBase64 = downloadedPdfBase64.slice(0, mid) + tamperedChar + downloadedPdfBase64.slice(mid + 1);

    const res = await apiRequest(`/api/reports/${createdReportId}/verify`, {
      method: 'POST',
      body: JSON.stringify({ documentBase64: tamperedBase64 })
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.valid, false);
    assert.strictEqual(res.body.status, 'TAMPERED_OR_INVALID');
  });

  await t.test('POST /api/reports/:id/tamper - non-admin cannot trigger tamper simulation', async () => {
    const res = await apiRequest(`/api/reports/${createdReportId}/tamper`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${patient1Token}` }
    });

    assert.strictEqual(res.status, 403);
  });

  await t.test('POST /api/reports/:id/tamper - admin can trigger tamper simulation in demo mode', async () => {
    const res = await apiRequest(`/api/reports/${createdReportId}/tamper`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` }
    });

    if (ENV.ENABLE_DEMO_ENDPOINTS) {
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);

      // Now verify again without passing altered base64 — download the stored (now tampered) PDF
      const dlRes = await apiRequest(`/api/reports/${createdReportId}/download`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      assert.strictEqual(dlRes.status, 200);

      const verifyRes = await apiRequest(`/api/reports/${createdReportId}/verify`, {
        method: 'POST',
        body: JSON.stringify({ documentBase64: dlRes.body.documentBase64 })
      });
      assert.strictEqual(verifyRes.body.valid, false);
      assert.strictEqual(verifyRes.body.status, 'TAMPERED_OR_INVALID');
    } else {
      assert.strictEqual(res.status, 403);
    }
  });
});
