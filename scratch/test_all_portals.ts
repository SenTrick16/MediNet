import { startTestServer, stopTestServer, apiRequest } from '../apps/api/test/testHelper.js';
import { prisma } from '../apps/api/src/server.js';
import assert from 'node:assert';

async function run() {
  console.log('=== STARTING COMPLETE MULTI-PORTAL VERIFICATION SUITE ===');
  await startTestServer();

  // ==========================================
  // SECTION 1: PATIENT PORTAL
  // ==========================================
  console.log('\n--- 1. Testing Patient Portal (aditya@example.com) ---');
  
  // 1a. Test login with Password123!
  const patientLogin1 = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'aditya@example.com', password: 'Password123!' })
  });
  console.log('Login with Password123! status:', patientLogin1.status, patientLogin1.ok ? 'SUCCESS' : patientLogin1.body?.error);
  assert.strictEqual(patientLogin1.status, 200, 'Patient login with Password123! must succeed');
  assert.strictEqual(patientLogin1.body.user.role, 'PATIENT');

  // 1b. Test login with Patient123! (demo alias)
  const patientLogin2 = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'aditya@example.com', password: 'Patient123!' })
  });
  console.log('Login with Patient123! status:', patientLogin2.status, patientLogin2.ok ? 'SUCCESS' : patientLogin2.body?.error);
  assert.strictEqual(patientLogin2.status, 200, 'Patient login with Patient123! demo alias must succeed');

  const patientToken = patientLogin1.body.token;

  // 1c. Fetch patient profile
  const patientProfile = await apiRequest('/api/patients/me', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  console.log('GET /api/patients/me status:', patientProfile.status);
  console.log('Patient Profile Data:', {
    email: patientProfile.body?.email,
    fullName: patientProfile.body?.fullName,
    hospitalsCount: patientProfile.body?.hospitals?.length,
    hospitals: patientProfile.body?.hospitals?.map((h: any) => `${h.hospitalName} (${h.hospitalPatientId})`)
  });
  assert.strictEqual(patientProfile.status, 200);
  assert.ok(patientProfile.body.hospitals.length > 0, 'Patient should have hospital memberships');

  // 1d. Fetch appointments
  const patientAppts = await apiRequest('/api/patients/me/appointments', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  console.log('GET /api/patients/me/appointments status:', patientAppts.status, 'Count:', patientAppts.body?.length);
  assert.strictEqual(patientAppts.status, 200);

  // 1e. Fetch reports
  const patientReports = await apiRequest('/api/patients/me/reports', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  console.log('GET /api/patients/me/reports status:', patientReports.status, 'Count:', patientReports.body?.length);
  assert.strictEqual(patientReports.status, 200);

  // 1f. Fetch consents
  const patientConsents = await apiRequest('/api/consent/me', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  console.log('GET /api/consent/me status:', patientConsents.status, 'Count:', patientConsents.body?.length);
  assert.strictEqual(patientConsents.status, 200);

  // 1g. Fetch transfers
  const patientTransfers = await apiRequest('/api/transfers/me', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  console.log('GET /api/transfers/me status:', patientTransfers.status, 'Count:', patientTransfers.body?.length);
  assert.strictEqual(patientTransfers.status, 200);

  // ==========================================
  // SECTION 2: DOCTOR PORTAL
  // ==========================================
  console.log('\n--- 2. Testing Doctor Portal (dr.ram@citycare.org) ---');
  
  const doctorLogin = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'dr.ram@citycare.org', password: 'Password123!' })
  });
  console.log('Doctor login status:', doctorLogin.status, doctorLogin.ok ? 'SUCCESS' : doctorLogin.body?.error);
  assert.strictEqual(doctorLogin.status, 200);
  assert.strictEqual(doctorLogin.body.user.role, 'DOCTOR');

  const doctorToken = doctorLogin.body.token;

  // 2b. Fetch doctor appointments
  const doctorAppts = await apiRequest('/api/doctors/me/appointments', {
    headers: { Authorization: `Bearer ${doctorToken}` }
  });
  console.log('GET /api/doctors/me/appointments status:', doctorAppts.status, 'Count:', doctorAppts.body?.length);
  assert.strictEqual(doctorAppts.status, 200);

  // 2c. Fetch doctor external transferred records
  const doctorExtRecords = await apiRequest('/api/doctors/me/external-records', {
    headers: { Authorization: `Bearer ${doctorToken}` }
  });
  console.log('GET /api/doctors/me/external-records status:', doctorExtRecords.status, 'Count:', doctorExtRecords.body?.length);
  assert.strictEqual(doctorExtRecords.status, 200);

  // ==========================================
  // SECTION 3: HOSPITAL ADMIN PORTAL (City Care)
  // ==========================================
  console.log('\n--- 3. Testing Hospital Admin Portal (admin@citycare.org) ---');

  const adminLogin = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@citycare.org', password: 'Password123!' })
  });
  console.log('Admin login status:', adminLogin.status, adminLogin.ok ? 'SUCCESS' : adminLogin.body?.error);
  assert.strictEqual(adminLogin.status, 200);
  assert.strictEqual(adminLogin.body.user.role, 'HOSPITAL_ADMIN');

  const adminToken = adminLogin.body.token;
  const adminHospId = adminLogin.body.user.hospitalId;

  // 3a. Admin Profile
  const adminProfile = await apiRequest('/api/admin/me', {
    headers: { Authorization: `Bearer ${adminToken}`, 'x-hospital-id': adminHospId }
  });
  console.log('GET /api/admin/me status:', adminProfile.status, 'Hospital:', adminProfile.body?.hospital?.name);
  assert.strictEqual(adminProfile.status, 200);

  // 3b. Pending Reports
  const pendingReports = await apiRequest('/api/admin/reports/pending', {
    headers: { Authorization: `Bearer ${adminToken}`, 'x-hospital-id': adminHospId }
  });
  console.log('GET /api/admin/reports/pending status:', pendingReports.status, 'Count:', pendingReports.body?.length);
  assert.strictEqual(pendingReports.status, 200);

  // 3c. Hospital Doctors
  const adminDoctors = await apiRequest('/api/admin/doctors', {
    headers: { Authorization: `Bearer ${adminToken}`, 'x-hospital-id': adminHospId }
  });
  console.log('GET /api/admin/doctors status:', adminDoctors.status, 'Count:', adminDoctors.body?.length);
  assert.strictEqual(adminDoctors.status, 200);

  // 3d. Hospital Departments
  const adminDepts = await apiRequest('/api/admin/departments', {
    headers: { Authorization: `Bearer ${adminToken}`, 'x-hospital-id': adminHospId }
  });
  console.log('GET /api/admin/departments status:', adminDepts.status, 'Count:', adminDepts.body?.length);
  assert.strictEqual(adminDepts.status, 200);

  // 3e. Outgoing Transfers
  const outgoingTransfers = await apiRequest('/api/admin/transfers/outgoing', {
    headers: { Authorization: `Bearer ${adminToken}`, 'x-hospital-id': adminHospId }
  });
  console.log('GET /api/admin/transfers/outgoing status:', outgoingTransfers.status, 'Count:', outgoingTransfers.body?.length);
  assert.strictEqual(outgoingTransfers.status, 200);
  if (outgoingTransfers.body?.length > 0) {
    const first = outgoingTransfers.body[0];
    console.log('Outgoing Sample:', {
      id: first.id,
      patientName: first.patientName,
      patientEmail: first.patientEmail,
      patientHospitalId: first.patientHospitalId,
      status: first.transferStatus,
      destination: first.destinationHospital?.name
    });
  }

  // 3f. Incoming Transfers
  const incomingTransfers = await apiRequest('/api/admin/transfers/incoming', {
    headers: { Authorization: `Bearer ${adminToken}`, 'x-hospital-id': adminHospId }
  });
  console.log('GET /api/admin/transfers/incoming status:', incomingTransfers.status, 'Count:', incomingTransfers.body?.length);
  assert.strictEqual(incomingTransfers.status, 200);

  // 3g. Patient Consents
  const adminConsents = await apiRequest('/api/admin/transfers/consents', {
    headers: { Authorization: `Bearer ${adminToken}`, 'x-hospital-id': adminHospId }
  });
  console.log('GET /api/admin/transfers/consents status:', adminConsents.status, 'Count:', adminConsents.body?.length);
  assert.strictEqual(adminConsents.status, 200);

  // 3h. Hospital Audit Logs (Tenant Isolated)
  const auditLogs = await apiRequest('/api/admin/audit-logs', {
    headers: { Authorization: `Bearer ${adminToken}`, 'x-hospital-id': adminHospId }
  });
  console.log('GET /api/admin/audit-logs status:', auditLogs.status, 'Count:', auditLogs.body?.length);
  assert.strictEqual(auditLogs.status, 200);
  const containsSuperAdmin = auditLogs.body?.some((l: any) => l.role === 'SUPER_ADMIN' || l.user?.role === 'SUPER_ADMIN');
  assert.strictEqual(containsSuperAdmin, false, 'Hospital admin audit logs must not leak Super Admin entries');

  // ==========================================
  // SECTION 4: SUPER ADMIN PORTAL
  // ==========================================
  console.log('\n--- 4. Testing Super Admin Portal (superadmin@pqc-health.gov.in) ---');

  const superLogin = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'superadmin@pqc-health.gov.in', password: 'Password123!' })
  });
  console.log('Super Admin login status:', superLogin.status, superLogin.ok ? 'SUCCESS' : superLogin.body?.error);
  assert.strictEqual(superLogin.status, 200);
  assert.strictEqual(superLogin.body.user.role, 'SUPER_ADMIN');

  const superToken = superLogin.body.token;

  // 4a. Global Stats
  const globalStats = await apiRequest('/api/super-admin/stats', {
    headers: { Authorization: `Bearer ${superToken}` }
  });
  console.log('GET /api/super-admin/stats status:', globalStats.status, 'Total Hospitals:', globalStats.body?.totalHospitals, 'Total Patients:', globalStats.body?.totalPatients);
  assert.strictEqual(globalStats.status, 200);

  // 4b. All Hospitals
  const allHospitals = await apiRequest('/api/super-admin/hospitals', {
    headers: { Authorization: `Bearer ${superToken}` }
  });
  console.log('GET /api/super-admin/hospitals status:', allHospitals.status, 'Hospitals Count:', allHospitals.body?.length);
  assert.strictEqual(allHospitals.status, 200);

  // 4c. Global Platform Audit Logs
  const globalLogs = await apiRequest('/api/super-admin/audit-logs', {
    headers: { Authorization: `Bearer ${superToken}` }
  });
  console.log('GET /api/super-admin/audit-logs status:', globalLogs.status, 'Total Logs:', globalLogs.body?.total);
  assert.strictEqual(globalLogs.status, 200);

  // 4d. Cryptographic Key Registry
  const keyRegistry = await apiRequest('/api/super-admin/keys', {
    headers: { Authorization: `Bearer ${superToken}` }
  });
  console.log('GET /api/super-admin/keys status:', keyRegistry.status, 'Keys Count:', keyRegistry.body?.length);
  assert.strictEqual(keyRegistry.status, 200);

  console.log('\n=== ALL PORTALS VERIFIED AND FUNCTIONING 100% SUCCESSFULLY! ===');
  await stopTestServer();
}

run().catch(err => {
  console.error('[TEST_RUN_ERROR]', err);
  process.exit(1);
});
