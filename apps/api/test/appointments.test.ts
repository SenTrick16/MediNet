import test from 'node:test';
import assert from 'node:assert';
import { randomUUID } from 'crypto';
import jwt from 'jsonwebtoken';
import { DateTime } from 'luxon';
import { startTestServer, stopTestServer, apiRequest } from './testHelper.js';
import { prisma } from '../src/server.js';
import { ENV } from '../src/config/env.js';

test('Appointments Scheduling & State Machine Suite', async (t) => {
  await startTestServer();

  const timestamp = Date.now();
  const patientEmail = `apt_patient_${timestamp}@example.com`;
  const doctorEmail = `apt_doctor_${timestamp}@example.com`;
  const otherDoctorEmail = `apt_other_doc_${timestamp}@example.com`;

  let patientUserId = '';
  let patientProfileId = '';
  let patientToken = '';

  let doctorUserId = '';
  let doctorProfileId = '';
  let doctorToken = '';

  let otherDoctorUserId = '';
  let otherDoctorProfileId = '';
  let otherDoctorToken = '';

  let createdAppointmentId = '';

  // Setup test users directly in DB
  const department = await prisma.department.findFirst() || await prisma.department.create({
    data: { name: `Test Dept ${timestamp}`, description: 'Test Department' }
  });

  // 1. Patient User
  const patientUser = await prisma.user.create({
    data: {
      email: patientEmail,
      passwordHash: 'dummyHash',
      role: 'PATIENT',
      patientProfile: {
        create: {
          encryptedFullName: JSON.stringify({ ciphertext: 'dummy', iv: 'iv', salt: 'salt', tag: 'tag', algorithm: 'Noble-PQC-ML-KEM-768-AES-256-GCM' })
        }
      }
    },
    include: { patientProfile: true }
  });
  patientUserId = patientUser.id;
  patientProfileId = patientUser.patientProfile!.id;
  patientToken = jwt.sign({ id: patientUserId, email: patientEmail, role: 'PATIENT' }, ENV.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' });

  // 2. Doctor User
  const doctorUser = await prisma.user.create({
    data: {
      email: doctorEmail,
      passwordHash: 'dummyHash',
      role: 'DOCTOR',
      doctorProfile: {
        create: {
          firstName: 'Active',
          lastName: 'Doctor',
          departmentId: department.id
        }
      }
    },
    include: { doctorProfile: true }
  });
  doctorUserId = doctorUser.id;
  doctorProfileId = doctorUser.doctorProfile!.id;
  doctorToken = jwt.sign({ id: doctorUserId, email: doctorEmail, role: 'DOCTOR' }, ENV.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' });

  // 3. Other Doctor User
  const otherDocUser = await prisma.user.create({
    data: {
      email: otherDoctorEmail,
      passwordHash: 'dummyHash',
      role: 'DOCTOR',
      doctorProfile: {
        create: {
          firstName: 'Other',
          lastName: 'Doctor',
          departmentId: department.id
        }
      }
    },
    include: { doctorProfile: true }
  });
  otherDoctorUserId = otherDocUser.id;
  otherDoctorProfileId = otherDocUser.doctorProfile!.id;
  otherDoctorToken = jwt.sign({ id: otherDoctorUserId, email: otherDoctorEmail, role: 'DOCTOR' }, ENV.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' });

  t.after(async () => {
    // Teardown
    if (createdAppointmentId) {
      await prisma.appointment.deleteMany({ where: { id: createdAppointmentId } });
    }
    await prisma.appointment.deleteMany({ where: { patientId: patientProfileId } });
    await prisma.hospitalPatientProfile.deleteMany({ where: { patientId: patientProfileId } });
    await prisma.hospitalMembership.deleteMany({ where: { userId: { in: [patientUserId, doctorUserId, otherDoctorUserId] } } });
    await prisma.patientProfile.deleteMany({ where: { userId: patientUserId } });
    await prisma.doctorProfile.deleteMany({ where: { userId: { in: [doctorUserId, otherDoctorUserId] } } });
    await prisma.auditLog.deleteMany({ where: { userId: { in: [patientUserId, doctorUserId, otherDoctorUserId] } } });
    await prisma.user.deleteMany({ where: { id: { in: [patientUserId, doctorUserId, otherDoctorUserId] } } });
    await stopTestServer();
  });

  await t.test('POST /api/patients/me/appointments - rejects past date (yesterday)', async () => {
    const yesterday = DateTime.now().setZone('Asia/Kolkata').minus({ days: 1 }).set({ hour: 10, minute: 0, second: 0 }).toISO();

    const res = await apiRequest('/api/patients/me/appointments', {
      method: 'POST',
      headers: { Authorization: `Bearer ${patientToken}` },
      body: JSON.stringify({
        doctorId: doctorProfileId,
        scheduledAt: yesterday,
        reasonForVisit: 'Past checkup'
      })
    });

    assert.strictEqual(res.status, 400);
    assert.match(res.body.error, /must be in the future/i);
  });

  await t.test('POST /api/patients/me/appointments - rejects past time on current day (Asia/Kolkata)', async () => {
    const kolkataNow = DateTime.now().setZone('Asia/Kolkata');
    // If current time is past 08:30 AM, test a slot earlier today
    if (kolkataNow.hour > 8 || (kolkataNow.hour === 8 && kolkataNow.minute >= 30)) {
      const earlierToday = kolkataNow.set({ hour: 8, minute: 0, second: 0, millisecond: 0 }).toISO();

      const res = await apiRequest('/api/patients/me/appointments', {
        method: 'POST',
        headers: { Authorization: `Bearer ${patientToken}` },
        body: JSON.stringify({
          doctorId: doctorProfileId,
          scheduledAt: earlierToday,
          reasonForVisit: 'Earlier today slot'
        })
      });

      assert.strictEqual(res.status, 400);
      assert.match(res.body.error, /already passed today|must be in the future/i);
    }
  });

  await t.test('POST /api/patients/me/appointments - rejects slot not on 30-minute boundary', async () => {
    const tomorrow1015 = DateTime.now().setZone('Asia/Kolkata').plus({ days: 1 }).set({ hour: 10, minute: 15, second: 0, millisecond: 0 }).toISO();

    const res = await apiRequest('/api/patients/me/appointments', {
      method: 'POST',
      headers: { Authorization: `Bearer ${patientToken}` },
      body: JSON.stringify({
        doctorId: doctorProfileId,
        scheduledAt: tomorrow1015,
        reasonForVisit: 'Misaligned slot'
      })
    });

    assert.strictEqual(res.status, 400);
    assert.match(res.body.error, /30-minute increments/i);
  });

  await t.test('POST /api/patients/me/appointments - rejects slot outside hospital working hours (08:00 - 20:00)', async () => {
    const tomorrowNight = DateTime.now().setZone('Asia/Kolkata').plus({ days: 1 }).set({ hour: 22, minute: 0, second: 0, millisecond: 0 }).toISO();

    const res = await apiRequest('/api/patients/me/appointments', {
      method: 'POST',
      headers: { Authorization: `Bearer ${patientToken}` },
      body: JSON.stringify({
        doctorId: doctorProfileId,
        scheduledAt: tomorrowNight,
        reasonForVisit: 'Late night slot'
      })
    });

    assert.strictEqual(res.status, 400);
    assert.match(res.body.error, /consultation hours/i);
  });

  await t.test('POST /api/patients/me/appointments - successfully books valid future slot', async () => {
    const tomorrowSlot = DateTime.now().setZone('Asia/Kolkata').plus({ days: 2 }).set({ hour: 11, minute: 0, second: 0, millisecond: 0 }).toISO();

    const res = await apiRequest('/api/patients/me/appointments', {
      method: 'POST',
      headers: { Authorization: `Bearer ${patientToken}` },
      body: JSON.stringify({
        doctorId: doctorProfileId,
        scheduledAt: tomorrowSlot,
        reasonForVisit: 'General Consultation'
      })
    });

    assert.strictEqual(res.status, 201);
    assert.ok(res.body.id);
    assert.strictEqual(res.body.status, 'PENDING');
    createdAppointmentId = res.body.id;
  });

  await t.test('POST /api/patients/me/appointments - rejects double-booking for same doctor and slot', async () => {
    const tomorrowSlot = DateTime.now().setZone('Asia/Kolkata').plus({ days: 2 }).set({ hour: 11, minute: 0, second: 0, millisecond: 0 }).toISO();

    const res = await apiRequest('/api/patients/me/appointments', {
      method: 'POST',
      headers: { Authorization: `Bearer ${patientToken}` },
      body: JSON.stringify({
        doctorId: doctorProfileId,
        scheduledAt: tomorrowSlot,
        reasonForVisit: 'Duplicate booking attempt'
      })
    });

    assert.strictEqual(res.status, 409);
    assert.match(res.body.error, /booked by another patient/i);
  });

  await t.test('PUT /api/doctors/me/appointments/:id/status - non-assigned doctor cannot alter status', async () => {
    const res = await apiRequest(`/api/doctors/me/appointments/${createdAppointmentId}/status`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${otherDoctorToken}` },
      body: JSON.stringify({ status: 'CONFIRMED' })
    });

    assert.strictEqual(res.status, 403);
    assert.match(res.body.error, /Forbidden/i);
  });

  await t.test('PUT /api/doctors/me/appointments/:id/status - attending doctor confirms appointment (PENDING -> CONFIRMED)', async () => {
    const res = await apiRequest(`/api/doctors/me/appointments/${createdAppointmentId}/status`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${doctorToken}` },
      body: JSON.stringify({ status: 'CONFIRMED' })
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.status, 'CONFIRMED');
  });

  await t.test('PUT /api/doctors/me/appointments/:id/status - attending doctor completes appointment (CONFIRMED -> COMPLETED)', async () => {
    const res = await apiRequest(`/api/doctors/me/appointments/${createdAppointmentId}/status`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${doctorToken}` },
      body: JSON.stringify({ status: 'COMPLETED' })
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.status, 'COMPLETED');
  });

  await t.test('PUT /api/doctors/me/appointments/:id/status - rejects invalid transition from terminal state (COMPLETED -> PENDING)', async () => {
    const res = await apiRequest(`/api/doctors/me/appointments/${createdAppointmentId}/status`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${doctorToken}` },
      body: JSON.stringify({ status: 'PENDING' })
    });

    assert.strictEqual(res.status, 400);
    assert.match(res.body.error, /Invalid status transition/i);
  });

  await t.test('GET /api/doctors/me/appointments - auto-cancels past expired appointments (Not Eligible Now)', async () => {
    // Create an expired appointment in the past
    const pastDate = new Date(Date.now() - 2 * 60 * 60 * 1000); // 2 hours ago
    const expiredAppt = await prisma.appointment.create({
      data: {
        patientId: patientProfileId,
        doctorId: doctorProfileId,
        scheduledAt: pastDate,
        status: 'PENDING',
        reasonForVisit: 'Expired consultation test'
      }
    });

    // Query doctor appointments, which should auto-cancel it
    const res = await apiRequest('/api/doctors/me/appointments', {
      headers: { Authorization: `Bearer ${doctorToken}` }
    });

    assert.strictEqual(res.status, 200);
    const found = res.body.find((a: any) => a.id === expiredAppt.id);
    assert.ok(found, 'Expired appointment should be in list');
    assert.strictEqual(found.status, 'CANCELLED');
    assert.match(found.notes || '', /Not Eligible Now/i);

    // Clean up
    await prisma.appointment.delete({ where: { id: expiredAppt.id } });
  });

  await t.test('PUT /api/doctors/me/appointments/:id/status - blocks confirming expired appointment', async () => {
    const pastDate = new Date(Date.now() - 3 * 60 * 60 * 1000); // 3 hours ago
    const expiredAppt = await prisma.appointment.create({
      data: {
        patientId: patientProfileId,
        doctorId: doctorProfileId,
        scheduledAt: pastDate,
        status: 'PENDING',
        reasonForVisit: 'Expired confirmation block test'
      }
    });

    const res = await apiRequest(`/api/doctors/me/appointments/${expiredAppt.id}/status`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${doctorToken}` },
      body: JSON.stringify({ status: 'CONFIRMED' })
    });

    assert.strictEqual(res.status, 400);
    assert.match(res.body.error, /Not Eligible Now/i);

    // Verify DB record status was updated to CANCELLED
    const inDb = await prisma.appointment.findUnique({ where: { id: expiredAppt.id } });
    assert.strictEqual(inDb?.status, 'CANCELLED');

    // Clean up
    await prisma.appointment.delete({ where: { id: expiredAppt.id } });
  });
});
