import test from 'node:test';
import assert from 'node:assert';
import { randomUUID } from 'crypto';
import { startTestServer, stopTestServer, apiRequest } from './testHelper.js';
import { prisma } from '../src/server.js';
import argon2 from 'argon2';

test('Authentication & Password Reset Suite', async (t) => {
  await startTestServer();

  const testEmail = `patient_${Date.now()}@example.com`;
  const testPassword = 'SecurePassword123!';
  let patientToken = '';

  t.after(async () => {
    // Cleanup test user and related records
    const users = await prisma.user.findMany({
      where: { email: { in: [testEmail.toLowerCase(), 'another_test@example.com'] } },
      include: { patientProfile: true }
    });
    const userIds = users.map(u => u.id);
    const emails = users.map(u => u.email);
    const patientIds = users.map(u => u.patientProfile?.id).filter(Boolean) as string[];

    await prisma.passwordResetToken.deleteMany({ where: { email: { in: emails } } });
    await prisma.auditLog.deleteMany({ where: { userId: { in: userIds } } });
    if (patientIds.length > 0) {
      await prisma.medicalRecord.deleteMany({ where: { patientId: { in: patientIds } } });
      const appointments = await prisma.appointment.findMany({ where: { patientId: { in: patientIds } }, select: { id: true } });
      const appointmentIds = appointments.map(a => a.id);
      if (appointmentIds.length > 0) {
        const reports = await prisma.medicalReport.findMany({ where: { appointmentId: { in: appointmentIds } }, select: { id: true } });
        const reportIds = reports.map(r => r.id);
        if (reportIds.length > 0) {
          await prisma.reportSignature.deleteMany({ where: { reportId: { in: reportIds } } });
          await prisma.medicalReport.deleteMany({ where: { id: { in: reportIds } } });
        }
        await prisma.appointment.deleteMany({ where: { id: { in: appointmentIds } } });
      }
      await prisma.hospitalPatientProfile.deleteMany({ where: { patientId: { in: patientIds } } });
      await prisma.hospitalMembership.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.patientProfile.deleteMany({ where: { id: { in: patientIds } } });
    }
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await stopTestServer();
  });

  await t.test('POST /api/auth/register - succeeds with valid inputs and strong password', async () => {
    const res = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: testEmail.toUpperCase(), // Test case normalization
        password: testPassword,
        name: 'Test Patient Name',
        dob: '1990-05-15',
        phone: '+919999988888'
      })
    });

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.success, true);

    // Verify stored user email is normalized to lowercase
    const userInDb = await prisma.user.findUnique({
      where: { email: testEmail.toLowerCase() },
      include: { patientProfile: true }
    });
    assert.ok(userInDb);
    assert.strictEqual(userInDb.role, 'PATIENT');
    assert.ok(userInDb.patientProfile);
    assert.ok(userInDb.patientProfile.encryptedFullName.startsWith('{')); // JSON encrypted payload
  });

  await t.test('POST /api/auth/register - rejects duplicate email', async () => {
    const res = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: testEmail,
        password: testPassword,
        name: 'Another Name'
      })
    });

    assert.strictEqual(res.status, 400);
    assert.ok(/already registered/i.test(res.body.error));
  });

  await t.test('POST /api/auth/register - rejects weak password (< 8 chars or no numbers)', async () => {
    const res = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'another_test@example.com',
        password: 'weak',
        name: 'Short Pass Patient'
      })
    });

    assert.strictEqual(res.status, 400);
    assert.ok(res.body.details || res.body.error);
  });

  await t.test('POST /api/auth/login - authenticates and returns valid JWT', async () => {
    const res = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: testEmail,
        password: testPassword
      })
    });

    assert.strictEqual(res.status, 200);
    assert.ok(res.body.token);
    assert.strictEqual(res.body.user.email, testEmail.toLowerCase());
    assert.strictEqual(res.body.user.role, 'PATIENT');
    patientToken = res.body.token;
  });

  await t.test('POST /api/auth/login - rejects incorrect password', async () => {
    const res = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: testEmail,
        password: 'WrongPassword999!'
      })
    });

    assert.strictEqual(res.status, 401);
    assert.ok(/invalid/i.test(res.body.error));
  });

  await t.test('GET /api/patients/me - decrypts patient profile correctly', async () => {
    const res = await apiRequest('/api/patients/me', {
      method: 'GET',
      headers: { Authorization: `Bearer ${patientToken}` }
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.fullName, 'Test Patient Name');
    assert.strictEqual(res.body.dateOfBirth, '1990-05-15');
    assert.strictEqual(res.body.phoneNumber, '+919999988888');
    assert.strictEqual(res.body.encryptedFullName, undefined); // Sensitive raw fields are not leaked
  });

  await t.test('POST /api/auth/forgot-password - returns generic response preventing enumeration', async () => {
    const res = await apiRequest('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email: testEmail })
    });

    assert.strictEqual(res.status, 200);
    assert.ok(/verification code has been generated/i.test(res.body.message));

    // Verify in DB that OTP was stored as an Argon2 hash, not plaintext!
    const tokenRecord = await prisma.passwordResetToken.findFirst({
      where: { email: testEmail.toLowerCase(), used: false }
    });
    assert.ok(tokenRecord);
    assert.ok(tokenRecord.otpHash.startsWith('$argon2'));
  });

  await t.test('POST /api/auth/reset-password - enforces attempt limit lockout', async () => {
    const tokenRecord = await prisma.passwordResetToken.findFirst({
      where: { email: testEmail.toLowerCase(), used: false }
    });
    assert.ok(tokenRecord);

    // Try 5 incorrect OTP attempts
    for (let i = 1; i <= 5; i++) {
      const res = await apiRequest('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email: testEmail,
          otp: '000000',
          newPassword: 'NewPassword999!'
        })
      });
      assert.strictEqual(res.status, 400);
    }

    // Verify the record is now locked
    const lockedRecord = await prisma.passwordResetToken.findUnique({
      where: { id: tokenRecord.id }
    });
    assert.ok(lockedRecord?.used === true || lockedRecord?.attempts! >= 5);
  });

  await t.test('POST /api/auth/reset-password - successfully resets password with valid OTP', async () => {
    // Generate fresh OTP token directly in DB
    const freshOtp = '765432';
    const otpHash = await argon2.hash(freshOtp);
    await prisma.passwordResetToken.create({
      data: {
        email: testEmail.toLowerCase(),
        otpHash,
        token: randomUUID(),
        attempts: 0,
        maxAttempts: 5,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
        used: false
      }
    });

    const newPassword = 'BrandNewPassword2026!';
    const resetRes = await apiRequest('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({
        email: testEmail,
        otp: freshOtp,
        newPassword
      })
    });

    assert.strictEqual(resetRes.status, 200);
    assert.strictEqual(resetRes.body.success, true);

    // Verify login with old password fails
    const oldLogin = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: testEmail, password: testPassword })
    });
    assert.strictEqual(oldLogin.status, 401);

    // Verify login with new password succeeds
    const newLogin = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: testEmail, password: newPassword })
    });
    assert.strictEqual(newLogin.status, 200);
  });
});
