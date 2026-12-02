import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';
import { NoblePQCProvider, HybridEncryptionService, KeyProtectionService, SignatureService } from '@hms/crypto';

const prisma = new PrismaClient();
const pqc = new NoblePQCProvider();
const encService = new HybridEncryptionService(pqc);
const sigService = new SignatureService(pqc);
const keyProtection = new KeyProtectionService();

async function main() {
  console.log('=== Running Idempotent Multi-Hospital Database Seeding ===');

  const defaultPasswordHash = await argon2.hash('Password123!');
  const doctorPasswordHash = defaultPasswordHash;
  const patientPasswordHash = defaultPasswordHash;
  const superAdminPasswordHash = defaultPasswordHash;

  // ==========================================
  // 1. BOOTSTRAP CENTRAL SUPER ADMIN
  // ==========================================
  const superAdminEmail = 'superadmin@pqc-health.gov.in';
  let superAdmin = await prisma.user.findUnique({ where: { email: superAdminEmail } });
  if (!superAdmin) {
    superAdmin = await prisma.user.create({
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
            hospitalId: null
          }
        }
      }
    });
    console.log(`[SEED] Created central platform SUPER_ADMIN: ${superAdminEmail}`);
  } else {
    await prisma.user.update({
      where: { id: superAdmin.id },
      data: { role: 'SUPER_ADMIN', isActive: true }
    });
    await prisma.adminProfile.upsert({
      where: { userId: superAdmin.id },
      update: { isSuperAdmin: true, hospitalId: null },
      create: {
        userId: superAdmin.id,
        firstName: 'Central Platform',
        lastName: 'Super Admin',
        isSuperAdmin: true,
        hospitalId: null
      }
    });
    console.log(`[SEED] Verified central platform SUPER_ADMIN: ${superAdminEmail}`);
  }

  // ==========================================
  // 2. DEFINE 4 HEALTHCARE NETWORK HOSPITALS
  // ==========================================
  const hospitalsData = [
    {
      name: 'City Care Hospital',
      slug: 'city-care-hospital',
      hospitalCode: 'CCH-001',
      description: 'Premier academic medical center pioneering post-quantum cryptographic health data security.',
      address: '12 Healthcare Boulevard, Tech City',
      city: 'Tech City',
      state: 'Karnataka',
      phone: '+91 800-248-9227',
      email: 'info@citycare.org',
      adminEmail: 'admin@citycare.org',
      adminFirstName: 'Rajesh',
      adminLastName: 'Khanna',
      departments: [
        { name: 'Cardiology', desc: 'Heart and cardiovascular care' },
        { name: 'Dermatology', desc: 'Skin, hair, and cosmetic dermatology' },
        { name: 'Orthopedics', desc: 'Bone, joint, and spine surgery' },
        { name: 'General Medicine', desc: 'Primary adult care and internal medicine' }
      ],
      doctors: [
        { email: 'dr.ram@citycare.org', firstName: 'Ram', lastName: 'Sharma', deptName: 'Cardiology', spec: 'Interventional Cardiology' },
        { email: 'dr.priya@citycare.org', firstName: 'Priya', lastName: 'Nair', deptName: 'Dermatology', spec: 'Clinical Dermatology' },
        { email: 'dr.arjun@citycare.org', firstName: 'Arjun', lastName: 'Mehta', deptName: 'Orthopedics', spec: 'Joint Replacement' },
        { email: 'dr.neha@citycare.org', firstName: 'Neha', lastName: 'Joshi', deptName: 'General Medicine', spec: 'Internal Medicine' }
      ]
    },
    {
      name: 'Apollo Hospital',
      slug: 'apollo-hospital',
      hospitalCode: 'ADH-002',
      description: 'Multispecialty tertiary hospital with national centers of excellence in Oncology and Neurology.',
      address: '45 Healthway Avenue, Metro City',
      city: 'Metro City',
      state: 'Delhi',
      phone: '+91 11-2345-6789',
      email: 'contact@apollo.org',
      adminEmail: 'admin@apollo.org',
      adminFirstName: 'Sunita',
      adminLastName: 'Rao',
      departments: [
        { name: 'Cardiology', desc: 'Cardiac diagnostics and bypass surgeries' },
        { name: 'Oncology', desc: 'Comprehensive cancer therapy and radiation' },
        { name: 'Neurology', desc: 'Brain, stroke, and nervous system disorders' },
        { name: 'Emergency Medicine', desc: 'Level-1 24/7 trauma and emergency care' }
      ],
      doctors: [
        { email: 'dr.vikram@apollo.org', firstName: 'Vikram', lastName: 'Sharma', deptName: 'Cardiology', spec: 'Electrophysiology' },
        { email: 'dr.anjali@apollo.org', firstName: 'Anjali', lastName: 'Verma', deptName: 'Oncology', spec: 'Medical Oncology' },
        { email: 'dr.karan@apollo.org', firstName: 'Karan', lastName: 'Kapoor', deptName: 'Neurology', spec: 'Neurovascular Care' }
      ]
    },
    {
      name: 'Sunrise Hospital',
      slug: 'sunrise-hospital',
      hospitalCode: 'SMC-003',
      description: 'Regional specialty hospital with focused care in pediatrics, pulmonology, and outpatient diagnostics.',
      address: '88 Green Valley Road, Coastal City',
      city: 'Coastal City',
      state: 'Maharashtra',
      phone: '+91 22-8765-4321',
      email: 'help@sunrise.org',
      adminEmail: 'admin@sunrise.org',
      adminFirstName: 'Manoj',
      adminLastName: 'Desai',
      departments: [
        { name: 'Pediatrics', desc: 'Child health and neonatal intensive care' },
        { name: 'Pulmonology', desc: 'Respiratory medicine and asthma management' },
        { name: 'Gastroenterology', desc: 'Digestive tract and endoscopic procedures' },
        { name: 'General Medicine', desc: 'Outpatient consultations and preventive checkups' }
      ],
      doctors: [
        { email: 'dr.snehal@sunrise.org', firstName: 'Snehal', lastName: 'Deshmukh', deptName: 'Pediatrics', spec: 'Pediatric Care' },
        { email: 'dr.pranav@sunrise.org', firstName: 'Pranav', lastName: 'Kulkarni', deptName: 'Pulmonology', spec: 'Respiratory Care' }
      ]
    },
    {
      name: 'LifeLine Hospital',
      slug: 'lifeline-hospital',
      hospitalCode: 'LLH-004',
      description: 'Modern healthcare center offering comprehensive nephrology, endocrinology, and general surgery.',
      address: '102 Heritage Park, Tech City',
      city: 'Tech City',
      state: 'Karnataka',
      phone: '+91 80-9988-7766',
      email: 'care@lifeline.org',
      adminEmail: 'admin@lifeline.org',
      adminFirstName: 'Deepa',
      adminLastName: 'Menon',
      departments: [
        { name: 'Cardiology', desc: 'Preventive cardiology and cardiac imaging' },
        { name: 'Nephrology', desc: 'Kidney care and dialysis services' },
        { name: 'Endocrinology', desc: 'Diabetes and metabolic care' },
        { name: 'General Surgery', desc: 'Minimally invasive and laparoscopic surgery' }
      ],
      doctors: [
        { email: 'dr.debashis@lifeline.org', firstName: 'Debashis', lastName: 'Bose', deptName: 'Nephrology', spec: 'Nephrology & Dialysis' },
        { email: 'dr.lakshmi@lifeline.org', firstName: 'Lakshmi', lastName: 'Iyer', deptName: 'Cardiology', spec: 'Non-Invasive Cardiology' }
      ]
    }
  ];

  const createdHospitals: Record<string, any> = {};

  for (const hData of hospitalsData) {
    // 2.1 Upsert Hospital
    let hospital = await prisma.hospital.findUnique({
      where: { hospitalCode: hData.hospitalCode }
    });

    if (!hospital) {
      hospital = await prisma.hospital.create({
        data: {
          name: hData.name,
          slug: hData.slug,
          hospitalCode: hData.hospitalCode,
          description: hData.description,
          address: hData.address,
          city: hData.city,
          state: hData.state,
          phone: hData.phone,
          email: hData.email,
          isActive: true
        }
      });
      console.log(`[SEED] Created Hospital: ${hospital.name} (${hospital.hospitalCode})`);
    } else {
      console.log(`[SEED] Hospital exists: ${hospital.name} (${hospital.hospitalCode})`);
    }

    createdHospitals[hData.hospitalCode] = hospital;

    // 2.2 Dedicated PQC Keys for each Hospital (Finding 1, Finding 6, Master Plan 11)
    const existingSigKey = await prisma.cryptographicKey.findFirst({
      where: { hospitalId: hospital.id, purpose: 'SIGNATURE', status: 'ACTIVE' }
    });
    if (!existingSigKey) {
      const sigKeys = pqc.generateSignatureKeyPair();
      const rawPriv = Buffer.from(sigKeys.privateKey).toString('base64');
      const wrappedPriv = keyProtection.wrapPrivateKey(rawPriv);

      await prisma.cryptographicKey.create({
        data: {
          hospitalId: hospital.id,
          algorithm: 'ML-DSA-65',
          purpose: 'SIGNATURE',
          version: 1,
          status: 'ACTIVE',
          keyEncryptionType: 'LOCAL_KEK',
          publicKeyBytes: Buffer.from(sigKeys.publicKey).toString('base64'),
          privateKeyBytes: wrappedPriv
        }
      });
      console.log(`  -> Initialized ML-DSA-65 Signing Key for ${hospital.name}`);
    }

    const existingEncKey = await prisma.cryptographicKey.findFirst({
      where: { hospitalId: hospital.id, purpose: 'ENCRYPTION', status: 'ACTIVE' }
    });
    if (!existingEncKey) {
      const kemKeys = pqc.generateKEMKeyPair();
      const rawPriv = Buffer.from(kemKeys.privateKey).toString('base64');
      const wrappedPriv = keyProtection.wrapPrivateKey(rawPriv);

      await prisma.cryptographicKey.create({
        data: {
          hospitalId: hospital.id,
          algorithm: 'ML-KEM-768',
          purpose: 'ENCRYPTION',
          version: 1,
          status: 'ACTIVE',
          keyEncryptionType: 'LOCAL_KEK',
          publicKeyBytes: Buffer.from(kemKeys.publicKey).toString('base64'),
          privateKeyBytes: wrappedPriv
        }
      });
      console.log(`  -> Initialized ML-KEM-768 Encryption Key for ${hospital.name}`);
    }

    // 2.3 Upsert Hospital Admin
    let adminUser = await prisma.user.findUnique({
      where: { email: hData.adminEmail }
    });
    if (!adminUser) {
      adminUser = await prisma.user.create({
        data: {
          email: hData.adminEmail,
          passwordHash: defaultPasswordHash,
          role: 'HOSPITAL_ADMIN',
          isActive: true,
          adminProfile: {
            create: {
              firstName: hData.adminFirstName,
              lastName: hData.adminLastName,
              isSuperAdmin: false,
              hospitalId: hospital.id
            }
          }
        }
      });
      console.log(`  -> Created Hospital Admin: ${hData.adminEmail}`);
    } else {
      await prisma.user.update({
        where: { id: adminUser.id },
        data: { role: 'HOSPITAL_ADMIN', isActive: true }
      });
      await prisma.adminProfile.upsert({
        where: { userId: adminUser.id },
        update: { hospitalId: hospital.id, isSuperAdmin: false },
        create: {
          userId: adminUser.id,
          firstName: hData.adminFirstName,
          lastName: hData.adminLastName,
          isSuperAdmin: false,
          hospitalId: hospital.id
        }
      });
    }

    // Membership for Hospital Admin
    await prisma.hospitalMembership.upsert({
      where: {
        userId_hospitalId: { userId: adminUser.id, hospitalId: hospital.id }
      },
      update: { role: 'HOSPITAL_ADMIN', status: 'ACTIVE' },
      create: {
        userId: adminUser.id,
        hospitalId: hospital.id,
        role: 'HOSPITAL_ADMIN',
        status: 'ACTIVE'
      }
    });

    // 2.4 Departments
    const deptMap: Record<string, string> = {};
    for (const d of hData.departments) {
      const dept = await prisma.department.upsert({
        where: {
          hospitalId_name: { hospitalId: hospital.id, name: d.name }
        },
        update: { description: d.desc },
        create: {
          hospitalId: hospital.id,
          name: d.name,
          description: d.desc
        }
      });
      deptMap[d.name] = dept.id;
    }

    // 2.5 Doctors
    for (const doc of hData.doctors) {
      let docUser = await prisma.user.findUnique({ where: { email: doc.email } });
      const deptId = deptMap[doc.deptName] || null;

      if (!docUser) {
        docUser = await prisma.user.create({
          data: {
            email: doc.email,
            passwordHash: doctorPasswordHash,
            role: 'DOCTOR',
            isActive: true,
            doctorProfile: {
              create: {
                firstName: doc.firstName,
                lastName: doc.lastName,
                specialization: doc.spec,
                departmentId: deptId,
                hospitalId: hospital.id
              }
            }
          }
        });
        console.log(`  -> Created Doctor: ${doc.email} (${doc.spec})`);
      } else {
        await prisma.doctorProfile.upsert({
          where: { userId: docUser.id },
          update: { hospitalId: hospital.id, departmentId: deptId, specialization: doc.spec },
          create: {
            userId: docUser.id,
            firstName: doc.firstName,
            lastName: doc.lastName,
            specialization: doc.spec,
            departmentId: deptId,
            hospitalId: hospital.id
          }
        });
      }

      await prisma.hospitalMembership.upsert({
        where: {
          userId_hospitalId: { userId: docUser.id, hospitalId: hospital.id }
        },
        update: { role: 'DOCTOR', status: 'ACTIVE' },
        create: {
          userId: docUser.id,
          hospitalId: hospital.id,
          role: 'DOCTOR',
          status: 'ACTIVE'
        }
      });
    }
  }

  // ==========================================
  // 3. MULTI-HOSPITAL PATIENTS & MEMBERSHIPS
  // ==========================================
  console.log('\n[SEED] Setting up Multi-Hospital Patients and Memberships...');

  const cityCare = createdHospitals['CCH-001'];
  const apollo = createdHospitals['ADH-002'];
  const sunrise = createdHospitals['SMC-003'];
  const lifeline = createdHospitals['LLH-004'];

  const cityCareKemKey = await prisma.cryptographicKey.findFirst({
    where: { hospitalId: cityCare.id, purpose: 'ENCRYPTION', status: 'ACTIVE' }
  });
  const cityCareKemPubKey = Buffer.from(cityCareKemKey!.publicKeyBytes, 'base64');

  const patientsList = [
    {
      email: 'aditya@example.com',
      name: 'Aditya Goyal',
      dob: '1995-08-12',
      phone: '+919876543210',
      registrations: [
        { hospital: cityCare, code: 'CCH-P-1001' },
        { hospital: apollo, code: 'ADH-P-2001' } // Dual hospital patient!
      ]
    },
    {
      email: 'rahul@example.com',
      name: 'Rahul Kumar',
      dob: '1988-03-22',
      phone: '+919876543211',
      registrations: [
        { hospital: cityCare, code: 'CCH-P-1002' }
      ]
    },
    {
      email: 'sneha@example.com',
      name: 'Sneha Sharma',
      dob: '1992-11-05',
      phone: '+919876543212',
      registrations: [
        { hospital: cityCare, code: 'CCH-P-1003' },
        { hospital: sunrise, code: 'SMC-P-3001' } // Also registered at Sunrise!
      ]
    },
    {
      email: 'ananya@example.com',
      name: 'Ananya Verma',
      dob: '2001-01-15',
      phone: '+919876543213',
      registrations: [
        { hospital: lifeline, code: 'LLH-P-4001' }
      ]
    }
  ];

  const createdPatientProfiles: Record<string, any> = {};

  for (const p of patientsList) {
    let user = await prisma.user.findUnique({
      where: { email: p.email },
      include: { patientProfile: true }
    });

    if (!user) {
      const encName = await encService.encrypt(p.name, cityCareKemPubKey, cityCareKemKey!.id);
      const encDob = await encService.encrypt(p.dob, cityCareKemPubKey, cityCareKemKey!.id);
      const encPhone = await encService.encrypt(p.phone, cityCareKemPubKey, cityCareKemKey!.id);

      user = await prisma.user.create({
        data: {
          email: p.email,
          passwordHash: patientPasswordHash,
          role: 'PATIENT',
          isActive: true,
          patientProfile: {
            create: {
              encryptedFullName: JSON.stringify(encName),
              encryptedDateOfBirth: JSON.stringify(encDob),
              encryptedPhoneNumber: JSON.stringify(encPhone),
              emailHash: 'hash_' + p.email
            }
          }
        },
        include: { patientProfile: true }
      });
      console.log(`  -> Created Patient: ${p.name} (${p.email})`);
    }

    createdPatientProfiles[p.email] = user.patientProfile!;

    // Create hospital memberships & hospital-specific patient profiles
    for (const reg of p.registrations) {
      await prisma.hospitalMembership.upsert({
        where: {
          userId_hospitalId: { userId: user.id, hospitalId: reg.hospital.id }
        },
        update: { role: 'PATIENT', status: 'ACTIVE' },
        create: {
          userId: user.id,
          hospitalId: reg.hospital.id,
          role: 'PATIENT',
          status: 'ACTIVE'
        }
      });

      await prisma.hospitalPatientProfile.upsert({
        where: {
          hospitalId_patientId: { hospitalId: reg.hospital.id, patientId: user.patientProfile!.id }
        },
        update: { hospitalPatientId: reg.code, patientStatus: 'ACTIVE' },
        create: {
          hospitalId: reg.hospital.id,
          patientId: user.patientProfile!.id,
          hospitalPatientId: reg.code,
          patientStatus: 'ACTIVE'
        }
      });
      console.log(`    -> Registered at ${reg.hospital.name} with ID: ${reg.code}`);
    }
  }

  // ==========================================
  // 4. DEMONSTRATION CONSENTS & TRANSFERS
  // ==========================================
  console.log('\n[SEED] Setting up Inter-Hospital Consents and Transfers...');

  const adityaProfile = createdPatientProfiles['aditya@example.com'];
  const rahulProfile = createdPatientProfiles['rahul@example.com'];
  const snehaProfile = createdPatientProfiles['sneha@example.com'];

  const apolloDrSharma = await prisma.doctorProfile.findFirst({
    where: { hospitalId: apollo.id, firstName: 'Vikram' }
  });

  // Consent 1: Aditya Goyal grants consent for Apollo Hospital Dr. Sharma (Active Approved)
  const consent1 = await prisma.patientConsent.findFirst({
    where: { patientId: adityaProfile.id, destinationHospitalId: apollo.id }
  });
  let consent1Id = consent1?.id;
  if (!consent1) {
    const createdConsent = await prisma.patientConsent.create({
      data: {
        patientId: adityaProfile.id,
        sourceHospitalId: cityCare.id,
        destinationHospitalId: apollo.id,
        recipientDoctorId: apolloDrSharma?.id || null,
        purpose: 'SECOND_OPINION',
        consentScope: 'SELECTED_RECORDS',
        selectedRecordIds: JSON.stringify(['record-cardiac-2026', 'report-hypertension-2026']),
        consentVersion: 1,
        consentStatus: 'APPROVED',
        grantedAt: new Date(),
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // 30 days
      }
    });
    consent1Id = createdConsent.id;
    console.log(`  -> Created APPROVED Consent for Aditya Goyal -> Apollo Hospital`);
  }

  // Consent 2: Rahul Kumar (Revoked Consent demonstration)
  const consent2 = await prisma.patientConsent.findFirst({
    where: { patientId: rahulProfile.id, destinationHospitalId: apollo.id }
  });
  if (!consent2) {
    await prisma.patientConsent.create({
      data: {
        patientId: rahulProfile.id,
        sourceHospitalId: cityCare.id,
        destinationHospitalId: apollo.id,
        purpose: 'TRANSFER_OF_CARE',
        consentScope: 'ALL_RECORDS',
        selectedRecordIds: JSON.stringify([]),
        consentVersion: 1,
        consentStatus: 'REVOKED',
        grantedAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
        revokedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000)
      }
    });
    console.log(`  -> Created REVOKED Consent for Rahul Kumar (Testing Revocation Policy)`);
  }

  // Transfer 1: Completed Cross-Hospital Transfer with ML-DSA Signed Manifest & ML-KEM Package
  const existingTransfer = await prisma.interHospitalTransfer.findFirst({
    where: { patientId: adityaProfile.id, destinationHospitalId: apollo.id }
  });

  if (!existingTransfer) {
    const cityCareSigKey = await prisma.cryptographicKey.findFirst({
      where: { hospitalId: cityCare.id, purpose: 'SIGNATURE', status: 'ACTIVE' }
    });
    const apolloKemKey = await prisma.cryptographicKey.findFirst({
      where: { hospitalId: apollo.id, purpose: 'ENCRYPTION', status: 'ACTIVE' }
    });

    const manifestData = {
      transferId: 'TRF-2026-001',
      sourceHospital: cityCare.hospitalCode,
      destinationHospital: apollo.hospitalCode,
      patientId: 'CCH-P-1001',
      recordsCount: 1,
      documentHashes: ['e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
      timestamp: new Date().toISOString()
    };
    const manifestBytes = Buffer.from(JSON.stringify(manifestData), 'utf8');

    // Unwrapped CityCare ML-DSA private key for manifest signing
    const rawSigPriv = keyProtection.unwrapPrivateKey(cityCareSigKey!.privateKeyBytes!);
    const sigResult = await sigService.signDocument(manifestBytes, Buffer.from(rawSigPriv, 'base64'));

    // Encapsulate with Apollo ML-KEM-768 public key
    const apolloKemPubKey = Buffer.from(apolloKemKey!.publicKeyBytes, 'base64');
    const clinicalPayload = JSON.stringify({
      diagnosis: 'Hypertension and follow-up cardiac evaluation',
      medications: ['Amlodipine 5mg', 'Aspirin 75mg'],
      attendingDoctor: 'Dr. Ram Sharma'
    });
    const encPackage = await encService.encrypt(clinicalPayload, apolloKemPubKey, apolloKemKey!.id);

    await prisma.interHospitalTransfer.create({
      data: {
        sourceHospitalId: cityCare.id,
        destinationHospitalId: apollo.id,
        patientId: adityaProfile.id,
        initiatedBy: 'PATIENT',
        clinicalReason: 'Cardiology second opinion with Dr. Vikram Sharma',
        transferType: 'SECOND_OPINION',
        consentId: consent1Id,
        transferStatus: 'COMPLETED',
        transferManifest: JSON.stringify(manifestData),
        manifestSignature: sigResult.signatureBase64,
        signingKeyId: cityCareSigKey!.id,
        encryptedPackage: encPackage.ciphertextBase64,
        kemCiphertext: encPackage.kemCiphertextBase64,
        nonce: encPackage.nonceBase64,
        authTag: encPackage.authTagBase64,
        recipientDoctorId: apolloDrSharma?.id || null,
        requestedAt: new Date(Date.now() - 48 * 3600 * 1000),
        approvedAt: new Date(Date.now() - 24 * 3600 * 1000),
        completedAt: new Date()
      }
    });
    console.log(`  -> Created COMPLETED PQC Transfer with ML-DSA Signed Manifest from ${cityCare.name} to ${apollo.name}`);
  }

  // Transfer 2: In-Progress Transfer Request (Sneha Sharma -> Sunrise Hospital)
  const pendingTransfer = await prisma.interHospitalTransfer.findFirst({
    where: { patientId: snehaProfile.id, destinationHospitalId: sunrise.id }
  });
  if (!pendingTransfer) {
    await prisma.interHospitalTransfer.create({
      data: {
        sourceHospitalId: cityCare.id,
        destinationHospitalId: sunrise.id,
        patientId: snehaProfile.id,
        initiatedBy: 'PATIENT',
        clinicalReason: 'Chronic allergy and pulmonology consultation',
        transferType: 'SIMULTANEOUS_CARE',
        transferStatus: 'REQUESTED',
        requestedAt: new Date()
      }
    });
    console.log(`  -> Created REQUESTED Transfer for Sneha Sharma -> Sunrise Hospital`);
  }

  console.log('\n=== Multi-Hospital Database Seeding Finished Successfully ===\n');
}

main()
  .catch((e) => {
    console.error('[SEED ERROR]', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
