import test from 'node:test';
import assert from 'node:assert';
import jwt from 'jsonwebtoken';
import { startTestServer, stopTestServer, apiRequest } from './testHelper.js';
import { prisma } from '../src/server.js';
import { ENV } from '../src/config/env.js';

test('Admin Doctor Management & Auditing Suite', async (t) => {
  await startTestServer();

  const timestamp = Date.now();
  const adminEmail = `adm_doc_${timestamp}@example.com`;
  const patientEmail = `pat_adm_${timestamp}@example.com`;
  const doctorEmail = `NewDoctor_${timestamp}@Example.Com`;

  let adminUserId = '';
  let adminToken = '';
  let patientToken = '';
  let departmentId = '';
  let createdDoctorId = '';
  let createdDoctorUserId = '';

  // Setup department
  const dept = await prisma.department.create({
    data: { name: `Cardiology ${timestamp}`, description: 'Heart Care' }
  });
  departmentId = dept.id;

  // Setup Admin user
  const admin = await prisma.user.create({
    data: {
      email: adminEmail,
      passwordHash: 'dummyHash',
      role: 'ADMIN',
      adminProfile: { create: { firstName: 'System', lastName: 'Administrator' } }
    }
  });
  adminUserId = admin.id;
  adminToken = jwt.sign({ id: admin.id, email: adminEmail, role: 'ADMIN' }, ENV.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' });

  // Setup Patient user (to test role restriction)
  const patient = await prisma.user.create({
    data: {
      email: patientEmail,
      passwordHash: 'dummyHash',
      role: 'PATIENT'
    }
  });
  patientToken = jwt.sign({ id: patient.id, email: patientEmail, role: 'PATIENT' }, ENV.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' });

  t.after(async () => {
    // Teardown
    if (createdDoctorUserId) {
      await prisma.appointment.deleteMany({ where: { doctor: { userId: createdDoctorUserId } } });
      await prisma.doctorProfile.deleteMany({ where: { userId: createdDoctorUserId } });
      await prisma.auditLog.deleteMany({ where: { userId: createdDoctorUserId } });
      await prisma.hospitalMembership.deleteMany({ where: { userId: createdDoctorUserId } });
      await prisma.user.deleteMany({ where: { id: createdDoctorUserId } });
    }
    await prisma.adminProfile.deleteMany({ where: { userId: adminUserId } });
    await prisma.auditLog.deleteMany({ where: { userId: { in: [adminUserId, patient.id] } } });
    await prisma.user.deleteMany({ where: { id: { in: [adminUserId, patient.id] } } });
    await prisma.department.deleteMany({ where: { id: departmentId } });
    await stopTestServer();
  });

  await t.test('POST /api/admin/doctors - rejects non-admin users', async () => {
    const res = await apiRequest('/api/admin/doctors', {
      method: 'POST',
      headers: { Authorization: `Bearer ${patientToken}` },
      body: JSON.stringify({
        email: 'some_doc@example.com',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe'
      })
    });

    assert.strictEqual(res.status, 403);
  });

  await t.test('POST /api/admin/doctors - rejects non-existent departmentId', async () => {
    const res = await apiRequest('/api/admin/doctors', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        email: doctorEmail,
        password: 'SecurePassword123!',
        firstName: 'Marcus',
        lastName: 'Welby',
        departmentId: '00000000-0000-0000-0000-000000000000'
      })
    });

    assert.strictEqual(res.status, 400);
    assert.match(res.body.error, /department does not exist/i);
  });

  await t.test('POST /api/admin/doctors - creates doctor with valid department and normalizes email', async () => {
    const res = await apiRequest('/api/admin/doctors', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        email: doctorEmail, // Mixed case input
        password: 'SecureDoctor123!',
        firstName: 'Marcus',
        lastName: 'Welby',
        departmentId
      })
    });

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.doctor.id);
    assert.strictEqual(res.body.doctor.email, doctorEmail.toLowerCase().trim());
    createdDoctorId = res.body.doctor.id;

    // Verify stored user in DB
    const storedUser = await prisma.user.findUnique({
      where: { email: doctorEmail.toLowerCase().trim() },
      include: { doctorProfile: true }
    });
    assert.ok(storedUser);
    assert.strictEqual(storedUser.role, 'DOCTOR');
    assert.strictEqual(storedUser.isActive, true);
    createdDoctorUserId = storedUser.id;

    // Verify audit log for doctor creation
    const createLog = await prisma.auditLog.findFirst({
      where: {
        userId: adminUserId,
        action: 'CREATE_DOCTOR',
        resourceId: storedUser.id
      }
    });
    assert.ok(createLog);
  });

  await t.test('POST /api/admin/doctors - rejects duplicate doctor email', async () => {
    const res = await apiRequest('/api/admin/doctors', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        email: doctorEmail.toLowerCase(),
        password: 'AnotherPassword123!',
        firstName: 'Clone',
        lastName: 'Doctor',
        departmentId
      })
    });

    assert.strictEqual(res.status, 400);
    assert.match(res.body.error, /already exists/i);
    assert.strictEqual(res.body.collision, true);
    assert.ok(res.body.suggestedEmail);
  });

  await t.test('GET /api/admin/doctors/resolve-email - detects collision and progressively resolves unique handle', async () => {
    // dr.priya@citycare.org is already seeded in database
    const res = await apiRequest('/api/admin/doctors/resolve-email?firstName=Priya&lastName=Goyal', {
      headers: { Authorization: `Bearer ${adminToken}` }
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.collisionOccurred, true);
    assert.strictEqual(res.body.email, 'dr.priya.g@citycare.org');
    assert.strictEqual(res.body.takenBaseEmail, 'dr.priya@citycare.org');
  });

  await t.test('PUT /api/admin/doctors/:id/status - deactivates doctor and writes audit log', async () => {
    const res = await apiRequest(`/api/admin/doctors/${createdDoctorId}/status`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ isActive: false })
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.isActive, false);

    // Verify user isActive in DB
    const userInDb = await prisma.user.findUnique({ where: { id: createdDoctorUserId } });
    assert.strictEqual(userInDb?.isActive, false);

    // Verify audit log
    const auditLog = await prisma.auditLog.findFirst({
      where: {
        userId: adminUserId,
        action: 'DEACTIVATE_DOCTOR',
        resourceId: createdDoctorUserId
      }
    });
    assert.ok(auditLog);
  });

  await t.test('PUT /api/admin/doctors/:id/status - reactivates doctor and writes audit log', async () => {
    const res = await apiRequest(`/api/admin/doctors/${createdDoctorId}/status`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ isActive: true })
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.isActive, true);

    const userInDb = await prisma.user.findUnique({ where: { id: createdDoctorUserId } });
    assert.strictEqual(userInDb?.isActive, true);

    const auditLog = await prisma.auditLog.findFirst({
      where: {
        userId: adminUserId,
        action: 'ACTIVATE_DOCTOR',
        resourceId: createdDoctorUserId
      }
    });
    assert.ok(auditLog);
  });
});
