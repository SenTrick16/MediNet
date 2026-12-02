import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';

const prisma = new PrismaClient();

async function migrate() {
  console.log('--- Starting Safe Multi-Hospital Data Migration ---');

  // 1. Create or retrieve Initial Hospital: City Care Hospital
  let cityCare = await prisma.hospital.findUnique({
    where: { hospitalCode: 'CCH-001' }
  });

  if (!cityCare) {
    cityCare = await prisma.hospital.create({
      data: {
        name: 'City Care Hospital',
        slug: 'city-care-hospital',
        hospitalCode: 'CCH-001',
        description: 'Primary multispecialty research hospital with advanced post-quantum cryptographic health record security.',
        address: '12 Healthcare Boulevard, Tech City',
        city: 'Tech City',
        state: 'Karnataka',
        phone: '+91 800-248-9227',
        email: 'info@citycare.org',
        isActive: true
      }
    });
    console.log(`[MIGRATION] Created initial hospital: "${cityCare.name}" (${cityCare.hospitalCode})`);
  } else {
    console.log(`[MIGRATION] Existing initial hospital found: "${cityCare.name}" (${cityCare.hospitalCode})`);
  }

  // 2. Associate unassigned Departments
  const updatedDepts = await prisma.department.updateMany({
    where: { hospitalId: null },
    data: { hospitalId: cityCare.id }
  });
  console.log(`[MIGRATION] Associated ${updatedDepts.count} department(s) with ${cityCare.name}`);

  // 3. Associate Doctors & create HospitalMembership
  const doctors = await prisma.doctorProfile.findMany({
    include: { user: true }
  });
  for (const doc of doctors) {
    if (!doc.hospitalId) {
      await prisma.doctorProfile.update({
        where: { id: doc.id },
        data: { hospitalId: cityCare.id }
      });
    }
    // Upsert membership
    await prisma.hospitalMembership.upsert({
      where: {
        userId_hospitalId: {
          userId: doc.userId,
          hospitalId: cityCare.id
        }
      },
      update: { role: 'DOCTOR', status: 'ACTIVE' },
      create: {
        userId: doc.userId,
        hospitalId: cityCare.id,
        role: 'DOCTOR',
        status: 'ACTIVE'
      }
    });
  }
  console.log(`[MIGRATION] Ensured hospital memberships for ${doctors.length} doctor(s)`);

  // 4. Migrate existing Admin to Hospital Admin
  const existingAdmins = await prisma.adminProfile.findMany({
    where: { isSuperAdmin: false },
    include: { user: true }
  });
  for (const admin of existingAdmins) {
    if (!admin.hospitalId) {
      await prisma.adminProfile.update({
        where: { id: admin.id },
        data: { hospitalId: cityCare.id }
      });
    }
    // Ensure User.role is HOSPITAL_ADMIN
    if (admin.user.role === 'ADMIN') {
      await prisma.user.update({
        where: { id: admin.userId },
        data: { role: 'HOSPITAL_ADMIN' }
      });
    }
    await prisma.hospitalMembership.upsert({
      where: {
        userId_hospitalId: {
          userId: admin.userId,
          hospitalId: cityCare.id
        }
      },
      update: { role: 'HOSPITAL_ADMIN', status: 'ACTIVE' },
      create: {
        userId: admin.userId,
        hospitalId: cityCare.id,
        role: 'HOSPITAL_ADMIN',
        status: 'ACTIVE'
      }
    });
  }
  console.log(`[MIGRATION] Configured ${existingAdmins.length} Hospital Admin profile(s)`);

  // 5. Associate Appointments
  const updatedApts = await prisma.appointment.updateMany({
    where: { hospitalId: null },
    data: { hospitalId: cityCare.id }
  });
  console.log(`[MIGRATION] Associated ${updatedApts.count} appointment(s) with ${cityCare.name}`);

  // 6. Associate Medical Reports
  const updatedReps = await prisma.medicalReport.updateMany({
    where: { hospitalId: null },
    data: { hospitalId: cityCare.id }
  });
  console.log(`[MIGRATION] Associated ${updatedReps.count} medical report(s) with ${cityCare.name}`);

  // 7. Associate Medical Records
  const updatedRecs = await prisma.medicalRecord.updateMany({
    where: { hospitalId: null },
    data: { hospitalId: cityCare.id }
  });
  console.log(`[MIGRATION] Associated ${updatedRecs.count} medical record(s) with ${cityCare.name}`);

  // 8. Associate Cryptographic Keys with initial hospital
  const updatedKeys = await prisma.cryptographicKey.updateMany({
    where: { hospitalId: null },
    data: { hospitalId: cityCare.id }
  });
  console.log(`[MIGRATION] Associated ${updatedKeys.count} cryptographic key(s) with ${cityCare.name}`);

  // 9. Associate Patient Profiles & Create HospitalPatientProfile records
  const patients = await prisma.patientProfile.findMany({
    include: { hospitalProfiles: true }
  });
  let patientSeq = 1001;
  for (const patient of patients) {
    const existingHospProf = patient.hospitalProfiles.find(hp => hp.hospitalId === cityCare!.id);
    if (!existingHospProf) {
      const hospPatientId = `CCH-P-${patientSeq++}`;
      await prisma.hospitalPatientProfile.create({
        data: {
          hospitalId: cityCare.id,
          patientId: patient.id,
          hospitalPatientId: hospPatientId,
          patientStatus: 'ACTIVE'
        }
      });
    }

    await prisma.hospitalMembership.upsert({
      where: {
        userId_hospitalId: {
          userId: patient.userId,
          hospitalId: cityCare.id
        }
      },
      update: { role: 'PATIENT', status: 'ACTIVE' },
      create: {
        userId: patient.userId,
        hospitalId: cityCare.id,
        role: 'PATIENT',
        status: 'ACTIVE'
      }
    });
  }
  console.log(`[MIGRATION] Created hospital patient profiles & memberships for ${patients.length} patient(s)`);

  // 10. Bootstrap the single central SUPER_ADMIN account
  const superAdminEmail = 'superadmin@pqc-health.gov.in';
  let superAdminUser = await prisma.user.findUnique({
    where: { email: superAdminEmail }
  });

  if (!superAdminUser) {
    const superAdminPasswordHash = await argon2.hash('SuperAdmin123!');
    superAdminUser = await prisma.user.create({
      data: {
        email: superAdminEmail,
        passwordHash: superAdminPasswordHash,
        role: 'SUPER_ADMIN',
        isActive: true,
        adminProfile: {
          create: {
            firstName: 'Central Platform',
            lastName: 'Super Admin',
            isSuperAdmin: true,
            hospitalId: null // Platform level, no hospital binding
          }
        }
      }
    });
    console.log(`[MIGRATION] Bootstrapped central SUPER_ADMIN: ${superAdminEmail}`);
  } else {
    // Ensure role and profile flags are accurate
    await prisma.user.update({
      where: { id: superAdminUser.id },
      data: { role: 'SUPER_ADMIN' }
    });
    await prisma.adminProfile.upsert({
      where: { userId: superAdminUser.id },
      update: { isSuperAdmin: true, hospitalId: null },
      create: {
        userId: superAdminUser.id,
        firstName: 'Central Platform',
        lastName: 'Super Admin',
        isSuperAdmin: true,
        hospitalId: null
      }
    });
    console.log(`[MIGRATION] Verified existing SUPER_ADMIN account: ${superAdminEmail}`);
  }

  console.log('--- Multi-Hospital Migration Completed Successfully ---');
}

migrate()
  .catch((e) => {
    console.error('[MIGRATION ERROR]', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
