import { Router } from 'express';
import { PrismaClient } from '@hms/database';
import { requireAuth, requireSuperAdmin } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { NoblePQCProvider } from '@hms/crypto';
import { KeyManagerService } from '../../services/keyManager.service.js';
import argon2 from 'argon2';
import { z } from 'zod';

const router = Router();
const prisma = new PrismaClient();
const pqc = new NoblePQCProvider();
const keyManager = new KeyManagerService(prisma, pqc);

const passwordRegex = /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d@$!%*#?&_\-.]{8,}$/;

const createHospitalSchema = {
  body: z.object({
    name: z.string().min(2, 'Hospital name is required').transform(v => v.trim()),
    hospitalCode: z.string().min(2, 'Hospital code is required').transform(v => v.toUpperCase().trim()),
    address: z.string().min(3, 'Address is required').transform(v => v.trim()),
    city: z.string().min(2, 'City is required').transform(v => v.trim()),
    state: z.string().min(2, 'State is required').transform(v => v.trim()),
    phone: z.string().min(5, 'Phone is required').transform(v => v.trim()),
    email: z.string().email('Invalid email address').transform(v => v.toLowerCase().trim()),
    description: z.string().optional().nullable(),
    logo: z.string().optional().nullable()
  })
};

const updateHospitalSchema = {
  body: z.object({
    name: z.string().min(2).optional(),
    address: z.string().min(3).optional(),
    city: z.string().min(2).optional(),
    state: z.string().min(2).optional(),
    phone: z.string().min(5).optional(),
    email: z.string().email().optional(),
    description: z.string().optional().nullable(),
    logo: z.string().optional().nullable(),
    isActive: z.boolean().optional()
  })
};

const createAdminSchema = {
  body: z.object({
    email: z.string().email('Invalid email address').transform(v => v.toLowerCase().trim()),
    password: z.string().regex(passwordRegex, 'Password must be at least 8 characters and contain at least one letter and one number'),
    firstName: z.string().min(1, 'First name is required').transform(v => v.trim()),
    lastName: z.string().min(1, 'Last name is required').transform(v => v.trim()),
    hospitalId: z.string().min(1, 'hospitalId is required')
  })
};

const rotateKeySchema = {
  body: z.object({
    hospitalId: z.string().min(1, 'hospitalId is required')
  })
};

// All endpoints in this router require authentication and SUPER_ADMIN privilege
router.use(requireAuth, requireSuperAdmin);

// 1. Global Platform Metrics & Cross-Hospital Statistics
router.get('/stats', async (req, res) => {
  try {
    const [
      totalHospitals,
      activeHospitals,
      totalPatients,
      totalDoctors,
      totalAdmins,
      totalAppointments,
      totalReports,
      totalTransfers,
      activeConsents,
      totalKeys
    ] = await Promise.all([
      prisma.hospital.count(),
      prisma.hospital.count({ where: { isActive: true } }),
      prisma.patientProfile.count(),
      prisma.doctorProfile.count(),
      prisma.adminProfile.count({ where: { isSuperAdmin: false } }),
      prisma.appointment.count(),
      prisma.medicalReport.count(),
      prisma.interHospitalTransfer.count(),
      prisma.patientConsent.count({ where: { consentStatus: 'APPROVED' } }),
      prisma.cryptographicKey.count({ where: { status: 'ACTIVE' } })
    ]);

    res.json({
      totalHospitals,
      activeHospitals,
      totalPatients,
      totalDoctors,
      totalAdmins,
      totalAppointments,
      totalReports,
      totalTransfers,
      activeConsents,
      totalKeys
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve platform stats: ' + err.message });
  }
});

// 2. Hospital Directory with Detailed Tenant Statistics
router.get('/hospitals', async (req, res) => {
  try {
    const hospitals = await prisma.hospital.findMany({
      include: {
        adminProfiles: {
          include: {
            user: { select: { email: true, isActive: true } }
          }
        },
        _count: {
          select: {
            doctors: true,
            departments: true,
            appointments: true,
            hospitalPatients: true,
            medicalReports: true,
            cryptographicKeys: true,
            outgoingTransfers: true,
            incomingTransfers: true
          }
        }
      },
      orderBy: { createdAt: 'asc' }
    });

    res.json(hospitals);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve hospitals: ' + err.message });
  }
});

// 3. Hospital Onboarding with Automated PQC Key Provisioning
router.post('/hospitals', validateRequest(createHospitalSchema), async (req, res) => {
  try {
    const { name, hospitalCode, address, city, state, phone, email, description, logo } = req.body;

    const existingCode = await prisma.hospital.findFirst({
      where: {
        OR: [
          { hospitalCode },
          { email }
        ]
      }
    });

    if (existingCode) {
      return res.status(400).json({ error: 'A hospital with this hospital code or email already exists.' });
    }

    const slug = hospitalCode.toLowerCase().replace(/[^a-z0-9]/g, '-');

    const hospital = await prisma.hospital.create({
      data: {
        name,
        slug,
        hospitalCode,
        address,
        city,
        state,
        phone,
        email,
        description: description || null,
        logo: logo || null,
        isActive: true
      }
    });

    // Automatically provision post-quantum cryptographic key pairs for the new tenant
    await keyManager.rotateKeys(hospital.id);

    // Create comprehensive baseline clinical departments
    const defaultDepartments = [
      { name: 'Cardiology', description: 'Comprehensive heart, coronary, and cardiovascular care' },
      { name: 'Neurology & Neurosurgery', description: 'Brain, spine, stroke, and central nervous system disorders' },
      { name: 'Oncology & Cancer Care', description: 'Medical, surgical, and radiation therapies for all cancers' },
      { name: 'Orthopedics & Joint Replacement', description: 'Bone, joint, spine surgery, and sports medicine' },
      { name: 'Pediatrics & Neonatology (NICU)', description: 'Infant, child, and adolescent healthcare and intensive care' },
      { name: 'Gastroenterology & Hepatology', description: 'Digestive tract, liver disease, and advanced endoscopy' },
      { name: 'Pulmonology & Respiratory Care', description: 'Lungs, asthma, COPD, and sleep apnea management' },
      { name: 'Nephrology & Dialysis', description: 'Kidney health, dialysis services, and renal transplantation' },
      { name: 'Endocrinology & Diabetology', description: 'Diabetes, thyroid disorders, and metabolic health' },
      { name: 'Obstetrics & Gynecology (OB-GYN)', description: 'Women health, maternal care, and prenatal diagnostics' },
      { name: 'Dermatology & Cosmetology', description: 'Skin, hair, nail disorders, and aesthetic dermatology' },
      { name: 'Ophthalmology (Eye Care)', description: 'Comprehensive vision care, cataracts, and retinal surgeries' },
      { name: 'ENT (Otolaryngology)', description: 'Ear, nose, throat, head and neck surgery' },
      { name: 'General & Laparoscopic Surgery', description: 'Minimally invasive, hernia, and acute surgical procedures' },
      { name: 'Internal Medicine & Primary Care', description: 'Adult primary care, preventive checkups, and diagnostics' },
      { name: 'Emergency & Level-1 Trauma Care', description: '24/7 urgent resuscitation, acute cardiac care, and trauma management' },
      { name: 'Anesthesiology & Critical Care (ICU)', description: 'Intensive care, surgical anesthesia, and pain management' },
      { name: 'Urology & Andrology', description: 'Kidney stones, prostate health, and urinary tract disorders' },
      { name: 'Psychiatry & Behavioral Health', description: 'Mental health, psychotherapy, and clinical counseling' },
      { name: 'Radiology & Advanced Imaging', description: 'MRI, CT scan, digital X-Ray, ultrasound, and mammography' },
      { name: 'Pathology & Diagnostic Laboratory', description: 'Clinical biochemistry, hematology, and molecular diagnostics' },
      { name: 'Physical Medicine & Rehabilitation', description: 'Physiotherapy, sports injury recovery, and post-op rehabilitation' }
    ];

    for (const dept of defaultDepartments) {
      await prisma.department.create({
        data: {
          hospitalId: hospital.id,
          name: dept.name,
          description: dept.description
        }
      });
    }

    await prisma.auditLog.create({
      data: {
        hospitalId: hospital.id,
        userId: req.user!.id,
        role: req.user!.role,
        action: 'ONBOARD_HOSPITAL',
        resourceType: 'Hospital',
        resourceId: hospital.id,
        success: true,
        ipAddress: req.ip || 'unknown'
      }
    });

    res.status(201).json({
      success: true,
      message: `Hospital "${hospital.name}" (${hospital.hospitalCode}) successfully onboarded with active PQC key pairs and initial departments.`,
      hospital
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to onboard hospital: ' + err.message });
  }
});

// 4. Get Hospital by ID
router.get('/hospitals/:id', async (req, res) => {
  try {
    const hospital = await prisma.hospital.findUnique({
      where: { id: req.params.id },
      include: {
        departments: true,
        doctors: {
          include: {
            user: { select: { email: true, isActive: true } },
            department: true
          }
        },
        adminProfiles: {
          include: {
            user: { select: { email: true, isActive: true } }
          }
        },
        cryptographicKeys: {
          select: {
            id: true,
            keyId: true,
            algorithm: true,
            status: true,
            version: true,
            createdAt: true,
            expiresAt: true
          }
        },
        _count: {
          select: {
            hospitalPatients: true,
            appointments: true,
            medicalReports: true,
            outgoingTransfers: true,
            incomingTransfers: true
          }
        }
      }
    });

    if (!hospital) return res.status(404).json({ error: 'Hospital not found' });
    res.json(hospital);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve hospital: ' + err.message });
  }
});

// 5. Update Hospital Details
router.put('/hospitals/:id', validateRequest(updateHospitalSchema), async (req, res) => {
  try {
    const hospitalId = req.params.id as string;
    const hospital = await prisma.hospital.findUnique({ where: { id: hospitalId } });
    if (!hospital) return res.status(404).json({ error: 'Hospital not found' });

    const updated = await prisma.hospital.update({
      where: { id: hospitalId },
      data: req.body
    });

    await prisma.auditLog.create({
      data: {
        hospitalId: updated.id,
        userId: req.user!.id,
        role: req.user!.role,
        action: 'UPDATE_HOSPITAL',
        resourceType: 'Hospital',
        resourceId: updated.id,
        success: true,
        ipAddress: req.ip || 'unknown'
      }
    });

    res.json({
      success: true,
      message: 'Hospital details updated successfully',
      hospital: updated
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to update hospital: ' + err.message });
  }
});

// 6. List All Hospital Admins Across Tenants
router.get('/admins', async (req, res) => {
  try {
    const admins = await prisma.adminProfile.findMany({
      where: { isSuperAdmin: false },
      include: {
        hospital: { select: { id: true, name: true, hospitalCode: true } },
        user: { select: { id: true, email: true, isActive: true, createdAt: true } }
      },
      orderBy: { id: 'desc' }
    });

    res.json(admins);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve hospital admins: ' + err.message });
  }
});

// 7. Create Hospital Admin Bound to a Specific Tenant
router.post('/admins', validateRequest(createAdminSchema), async (req, res) => {
  try {
    const { email, password, firstName, lastName, hospitalId } = req.body;

    const hospital = await prisma.hospital.findUnique({ where: { id: hospitalId } });
    if (!hospital || !hospital.isActive) {
      return res.status(400).json({ error: 'Specified hospital does not exist or is inactive' });
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return res.status(400).json({ error: 'A user with this email address already exists' });
    }

    const passwordHash = await argon2.hash(password);

    const user = await prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          email,
          passwordHash,
          role: 'HOSPITAL_ADMIN',
          isActive: true,
          adminProfile: {
            create: {
              firstName,
              lastName,
              isSuperAdmin: false,
              hospitalId: hospital.id
            }
          }
        },
        include: { adminProfile: true }
      });

      await tx.hospitalMembership.create({
        data: {
          userId: newUser.id,
          hospitalId: hospital.id,
          role: 'HOSPITAL_ADMIN',
          status: 'ACTIVE'
        }
      });

      return newUser;
    });

    await prisma.auditLog.create({
      data: {
        hospitalId: hospital.id,
        userId: req.user!.id,
        role: req.user!.role,
        action: 'CREATE_HOSPITAL_ADMIN',
        resourceType: 'User',
        resourceId: user.id,
        success: true,
        ipAddress: req.ip || 'unknown'
      }
    });

    res.status(201).json({
      success: true,
      message: `Hospital Admin created for ${hospital.name}`,
      admin: {
        id: user.adminProfile!.id,
        email: user.email,
        firstName,
        lastName,
        hospital: { id: hospital.id, name: hospital.name, code: hospital.hospitalCode }
      }
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to create hospital admin: ' + err.message });
  }
});

// 8. Activate / Deactivate Hospital Admin
router.put('/admins/:id/status', async (req, res) => {
  try {
    const adminId = req.params.id as string;
    const { isActive } = req.body;
    const admin = await prisma.adminProfile.findUnique({
      where: { id: adminId },
      include: { user: true }
    });

    if (!admin) return res.status(404).json({ error: 'Admin profile not found' });
    if (admin.isSuperAdmin) {
      return res.status(403).json({ error: 'Cannot deactivate Super Administrator accounts via this endpoint' });
    }

    await prisma.user.update({
      where: { id: admin.userId },
      data: { isActive: !!isActive }
    });

    await prisma.auditLog.create({
      data: {
        hospitalId: admin.hospitalId,
        userId: req.user!.id,
        role: req.user!.role,
        action: isActive ? 'ACTIVATE_ADMIN' : 'DEACTIVATE_ADMIN',
        resourceType: 'User',
        resourceId: admin.userId,
        success: true,
        ipAddress: req.ip || 'unknown'
      }
    });

    res.json({
      success: true,
      message: `Hospital admin has been ${isActive ? 'activated' : 'deactivated'}`
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to update admin status: ' + err.message });
  }
});

// 9. Platform-wide Cryptographic Keys Overview
router.get('/keys', async (req, res) => {
  try {
    const keys = await prisma.cryptographicKey.findMany({
      select: {
        id: true,
        hospitalId: true,
        algorithm: true,
        purpose: true,
        status: true,
        version: true,
        createdAt: true,
        expiresAt: true,
        revokedAt: true,
        hospital: {
          select: { id: true, name: true, hospitalCode: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    const formatted = keys.map(k => ({
      ...k,
      keyId: k.id
    }));

    res.json(formatted);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve keys: ' + err.message });
  }
});

// 10. Rotate Cryptographic Key for a Tenant
router.post('/keys/rotate', validateRequest(rotateKeySchema), async (req, res) => {
  try {
    const { hospitalId } = req.body;

    const hospital = await prisma.hospital.findUnique({ where: { id: hospitalId } });
    if (!hospital) return res.status(404).json({ error: 'Hospital not found' });

    const rotated = await keyManager.rotateKeys(hospitalId);

    await prisma.auditLog.create({
      data: {
        hospitalId,
        userId: req.user!.id,
        role: req.user!.role,
        action: 'ROTATE_PQC_KEY',
        resourceType: 'CryptographicKey',
        resourceId: rotated.signingKeyId,
        success: true,
        ipAddress: req.ip || 'unknown'
      }
    });

    res.json({
      success: true,
      message: `Successfully rotated post-quantum cryptographic key pairs for ${hospital.name}. Previous keys archived for historical decryption/verification.`,
      signingKeyId: rotated.signingKeyId,
      encryptionKeyId: rotated.encryptionKeyId
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to rotate keys: ' + err.message });
  }
});

// 11. Platform-wide Security Audit Logs with Hospital Filter
router.get('/audit-logs', async (req, res) => {
  try {
    const { hospitalId, action, limit = '50', offset = '0' } = req.query;

    const where: any = {};
    if (hospitalId && typeof hospitalId === 'string') {
      where.hospitalId = hospitalId;
    }
    if (action && typeof action === 'string') {
      where.action = action;
    }

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: {
          hospital: { select: { id: true, name: true, hospitalCode: true } },
          user: { select: { id: true, email: true, role: true } }
        },
        orderBy: { timestamp: 'desc' },
        take: parseInt(limit as string, 10),
        skip: parseInt(offset as string, 10)
      }),
      prisma.auditLog.count({ where })
    ]);

    res.json({ logs, total });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve audit logs: ' + err.message });
  }
});

export default router;
