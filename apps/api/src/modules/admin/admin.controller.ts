import { Router } from 'express';
import { PrismaClient } from '@hms/database';
import { requireAuth, requireHospitalAdmin } from '../../middleware/auth.js';
import argon2 from 'argon2';
import { validateRequest } from '../../middleware/validate.js';
import { z } from 'zod';

const router = Router();
const prisma = new PrismaClient();

const passwordRegex = /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d@$!%*#?&_\-.]{8,}$/;

const createDoctorSchema = {
  body: z.object({
    email: z.string().email('Invalid email address').transform(v => v.toLowerCase().trim()),
    password: z.string().regex(passwordRegex, 'Password must be at least 8 characters and contain at least one letter and one number'),
    firstName: z.string().min(1, 'First name is required').transform(v => v.trim()),
    lastName: z.string().min(1, 'Last name is required').transform(v => v.trim()),
    specialization: z.string().optional().nullable(),
    qualification: z.string().optional().nullable(),
    departmentId: z.string().optional().nullable()
  })
};

const doctorStatusSchema = {
  body: z.object({
    isActive: z.boolean()
  })
};

const createDepartmentSchema = {
  body: z.object({
    name: z.string().min(2, 'Department name is required').transform(v => v.trim()),
    description: z.string().optional().nullable()
  })
};

// Enforce authentication and hospital-admin privileges
router.use(requireAuth, requireHospitalAdmin);

// Helper to get active hospitalId from request
function getHospitalId(req: any): string {
  const hospitalId = (req.headers['x-hospital-id'] as string) || req.user?.hospitalId || req.hospitalId;
  if (!hospitalId) {
    throw new Error('Tenant context missing: No assigned hospital for this administrator');
  }
  return hospitalId;
}

// 1. Get current Hospital Admin profile with hospital info
router.get('/me', async (req, res) => {
  try {
    const hospitalId = getHospitalId(req);
    let profile = await prisma.adminProfile.findUnique({
      where: { userId: req.user!.id },
      include: {
        hospital: true,
        user: { select: { email: true, role: true, isActive: true } }
      }
    });

    // If Super Admin is viewing a specific hospital
    if (!profile || req.user!.role === 'SUPER_ADMIN') {
      const hospital = await prisma.hospital.findUnique({ where: { id: hospitalId } });
      if (hospital) {
        return res.json({
          id: req.user!.id,
          firstName: profile?.firstName || 'Platform',
          lastName: profile?.lastName || 'Super Admin',
          hospital,
          user: { email: req.user!.email, role: req.user!.role, isActive: true }
        });
      }
    }

    if (!profile) return res.status(404).json({ error: 'Hospital Admin profile not found' });
    res.json(profile);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Hospital Stats (Strictly Tenant-Scoped)
router.get('/stats', async (req, res) => {
  try {
    const hospitalId = getHospitalId(req);

    const [
      totalPatients,
      totalDoctors,
      pendingAppointments,
      pendingReports,
      approvedReports,
      incomingTransfers,
      outgoingTransfers
    ] = await Promise.all([
      prisma.hospitalPatientProfile.count({ where: { hospitalId } }),
      prisma.doctorProfile.count({ where: { hospitalId } }),
      prisma.appointment.count({ where: { hospitalId, status: 'PENDING' } }),
      prisma.medicalReport.count({ where: { hospitalId, status: 'PENDING_ADMIN_REVIEW' } }),
      prisma.medicalReport.count({ where: { hospitalId, status: 'APPROVED' } }),
      prisma.interHospitalTransfer.count({ where: { destinationHospitalId: hospitalId } }),
      prisma.interHospitalTransfer.count({ where: { sourceHospitalId: hospitalId } })
    ]);

    res.json({
      totalPatients,
      totalDoctors,
      pendingAppointments,
      pendingReports,
      approvedReports,
      incomingTransfers,
      outgoingTransfers
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 3. Get pending medical reports for review (Scoped to hospital)
router.get('/reports/pending', async (req, res) => {
  try {
    const hospitalId = getHospitalId(req);
    const reports = await prisma.medicalReport.findMany({
      where: {
        hospitalId,
        status: 'PENDING_ADMIN_REVIEW'
      },
      include: {
        doctor: { include: { department: true } },
        appointment: { include: { patient: true } }
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json(reports);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 4. Get Doctors for this Hospital
router.get('/doctors', async (req, res) => {
  try {
    const hospitalId = getHospitalId(req);
    const doctors = await prisma.doctorProfile.findMany({
      where: { hospitalId },
      include: {
        user: { select: { email: true, isActive: true, createdAt: true } },
        department: true
      },
      orderBy: { firstName: 'asc' }
    });
    res.json(doctors);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Helper to determine hospital email domain
function getHospitalDomain(hosp?: any): string {
  if (!hosp) return 'hospital.org';

  if (hosp.email && typeof hosp.email === 'string' && hosp.email.includes('@')) {
    const parts = hosp.email.split('@');
    if (parts[1] && parts[1].includes('.')) {
      return parts[1].toLowerCase().trim();
    }
  }

  const name = (hosp.name || '').toLowerCase();
  const code = (hosp.hospitalCode || '').toUpperCase();
  if (name.includes('city care') || code === 'CCH-001') return 'citycare.org';
  if (name.includes('apollo') || code === 'ADH-002') return 'apollo.org';
  if (name.includes('sunrise') || code === 'SMC-003') return 'sunrise.org';
  if (name.includes('lifeline') || code === 'LLH-004') return 'lifeline.org';

  const cleanName = name
    .replace(/\s*(hospital|healthcare|medical center|centre|clinic|health|care|institute|foundation)\s*/gi, '')
    .replace(/[^a-z0-9]/g, '');

  return `${cleanName || 'hospital'}.org`;
}

// Progressive Doctor Email Resolution & Collision Detector
async function generateUniqueDoctorEmail(
  firstName: string,
  lastName: string,
  domain: string,
  prismaClient: any
): Promise<{ email: string; collisionOccurred: boolean; takenBaseEmail?: string }> {
  const cleanFirst = (firstName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const cleanLast = (lastName || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  if (!cleanFirst) {
    return { email: '', collisionOccurred: false };
  }

  const baseEmail = `dr.${cleanFirst}@${domain}`;
  const baseExists = await prismaClient.user.findUnique({ where: { email: baseEmail } });
  if (!baseExists) {
    return { email: baseEmail, collisionOccurred: false };
  }

  // Base email is already taken! Progressive surname characters:
  let candidate = baseEmail;
  let found = false;

  if (cleanLast) {
    for (let i = 1; i <= cleanLast.length; i++) {
      candidate = `dr.${cleanFirst}.${cleanLast.slice(0, i)}@${domain}`;
      const exists = await prismaClient.user.findUnique({ where: { email: candidate } });
      if (!exists) {
        found = true;
        break;
      }
    }
  }

  if (!found) {
    const prefix = cleanLast ? `dr.${cleanFirst}.${cleanLast}` : `dr.${cleanFirst}`;
    let counter = 1;
    while (!found) {
      candidate = `${prefix}${counter}@${domain}`;
      const exists = await prismaClient.user.findUnique({ where: { email: candidate } });
      if (!exists) {
        found = true;
        break;
      }
      counter++;
    }
  }

  return { email: candidate, collisionOccurred: true, takenBaseEmail: baseEmail };
}

// 4b. Resolve Doctor Email & Detect Collisions with Progressive Unique Handle
router.get('/doctors/resolve-email', async (req, res) => {
  try {
    const hospitalId = getHospitalId(req);
    const hospital = await prisma.hospital.findUnique({ where: { id: hospitalId } });
    const domain = getHospitalDomain(hospital);

    const firstName = ((req.query.firstName as string) || '').trim();
    const lastName = ((req.query.lastName as string) || '').trim();

    if (!firstName) {
      return res.json({ email: '', domain, collisionOccurred: false });
    }

    const resolution = await generateUniqueDoctorEmail(firstName, lastName, domain, prisma);
    res.json({
      domain,
      ...resolution
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 5. Create new Doctor in this Hospital
router.post('/doctors', validateRequest(createDoctorSchema), async (req, res) => {
  try {
    const hospitalId = getHospitalId(req);
    const { email, password, firstName, lastName, specialization, qualification, departmentId } = req.body;

    // Validate that department exists within this hospital or is a legacy global department
    if (departmentId) {
      const department = await prisma.department.findFirst({
        where: {
          id: departmentId,
          OR: [
            { hospitalId },
            { hospitalId: null }
          ]
        }
      });
      if (!department) {
        return res.status(400).json({ error: `Invalid department: Specified department does not exist.` });
      }
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      const hospital = await prisma.hospital.findUnique({ where: { id: hospitalId } });
      const domain = getHospitalDomain(hospital);
      const resolution = await generateUniqueDoctorEmail(firstName, lastName, domain, prisma);
      return res.status(400).json({
        error: `A staff member or user with email '${email}' already exists. Suggested unique handle: '${resolution.email}'`,
        suggestedEmail: resolution.email,
        collision: true
      });
    }

    const passwordHash = await argon2.hash(password);

    const user = await prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          email,
          passwordHash,
          role: 'DOCTOR',
          isActive: true,
          doctorProfile: {
            create: {
              hospitalId,
              firstName,
              lastName,
              specialization: specialization || null,
              qualification: qualification || null,
              departmentId: departmentId || null
            }
          }
        },
        include: { doctorProfile: true }
      });

      await tx.hospitalMembership.create({
        data: {
          userId: newUser.id,
          hospitalId,
          role: 'DOCTOR',
          status: 'ACTIVE'
        }
      });

      return newUser;
    });

    await prisma.auditLog.create({
      data: {
        hospitalId,
        userId: req.user!.id,
        role: req.user!.role,
        action: 'CREATE_DOCTOR',
        resourceType: 'User',
        resourceId: user.id,
        success: true,
        ipAddress: req.ip || 'unknown'
      }
    });

    res.status(201).json({
      success: true,
      message: 'Doctor account created successfully for your hospital',
      doctor: {
        id: user.doctorProfile!.id,
        firstName,
        lastName,
        email: user.email,
        specialization,
        departmentId
      }
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 6. Update Doctor Status (Scoped to this Hospital)
router.put('/doctors/:id/status', validateRequest(doctorStatusSchema), async (req, res) => {
  try {
    const hospitalId = getHospitalId(req);
    const { isActive } = req.body;

    const doctorProfile = await prisma.doctorProfile.findFirst({
      where: {
        id: req.params.id as string,
        OR: [
          { hospitalId },
          { hospitalId: null }
        ]
      },
      include: { user: true }
    });
    if (!doctorProfile) return res.status(404).json({ error: 'Doctor not found in your hospital' });

    await prisma.user.update({
      where: { id: doctorProfile.userId },
      data: { isActive: !!isActive }
    });

    await prisma.auditLog.create({
      data: {
        hospitalId,
        userId: req.user!.id,
        role: req.user!.role,
        action: isActive ? 'ACTIVATE_DOCTOR' : 'DEACTIVATE_DOCTOR',
        resourceType: 'User',
        resourceId: doctorProfile.userId,
        success: true,
        ipAddress: req.ip || 'unknown'
      }
    });

    res.json({
      success: true,
      doctorId: doctorProfile.id,
      isActive: !!isActive,
      message: `Doctor account has been ${isActive ? 'activated' : 'deactivated'}. Historical appointments and records are preserved.`
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 7. Get Departments in this Hospital
router.get('/departments', async (req, res) => {
  try {
    const hospitalId = getHospitalId(req);
    const departments = await prisma.department.findMany({
      where: { hospitalId },
      include: {
        _count: { select: { doctors: true } }
      },
      orderBy: { name: 'asc' }
    });
    res.json(departments);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 8. Create Department in this Hospital
router.post('/departments', validateRequest(createDepartmentSchema), async (req, res) => {
  try {
    const hospitalId = getHospitalId(req);
    const { name, description } = req.body;

    const existing = await prisma.department.findFirst({
      where: { hospitalId, name }
    });
    if (existing) {
      return res.status(400).json({ error: 'A department with this name already exists in your hospital.' });
    }

    const dept = await prisma.department.create({
      data: {
        hospitalId,
        name,
        description: description || null
      }
    });

    res.status(201).json({
      success: true,
      message: 'Department created successfully',
      department: dept
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

function formatTransferWithPatient(t: any, hospitalId: string) {
  let patientName = t.patient?.user?.email || 'Registered Patient';
  if (t.patient?.encryptedFullName) {
    try {
      if (t.patient.encryptedFullName.startsWith('{')) {
        const parsed = JSON.parse(t.patient.encryptedFullName);
        patientName = parsed.plaintext || t.patient.user?.email || 'Registered Patient';
      } else {
        patientName = Buffer.from(t.patient.encryptedFullName, 'base64').toString('utf8');
      }
    } catch {
      patientName = t.patient.user?.email || 'Registered Patient';
    }
  }

  const patientHospitalId = t.patient?.hospitalProfiles?.find(
    (hp: any) => hp.hospitalId === hospitalId
  )?.hospitalPatientId || t.patient?.hospitalProfiles?.[0]?.hospitalPatientId || 'PATIENT';

  return {
    ...t,
    patientName,
    patientEmail: t.patient?.user?.email,
    patientHospitalId
  };
}

// 9. Incoming Inter-Hospital Transfers to this Hospital
router.get('/transfers/incoming', async (req, res) => {
  try {
    const hospitalId = getHospitalId(req);
    const transfers = await prisma.interHospitalTransfer.findMany({
      where: { destinationHospitalId: hospitalId },
      include: {
        sourceHospital: { select: { id: true, name: true, hospitalCode: true, city: true } },
        destinationHospital: { select: { id: true, name: true, hospitalCode: true, city: true } },
        patient: {
          select: {
            id: true,
            encryptedFullName: true,
            emailHash: true,
            user: { select: { email: true } },
            hospitalProfiles: { select: { hospitalId: true, hospitalPatientId: true } }
          }
        },
        consent: true
      },
      orderBy: { createdAt: 'desc' }
    });

    const formatted = transfers.map(t => formatTransferWithPatient(t, hospitalId));
    res.json(formatted);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 10. Outgoing Inter-Hospital Transfers from this Hospital
router.get('/transfers/outgoing', async (req, res) => {
  try {
    const hospitalId = getHospitalId(req);
    const transfers = await prisma.interHospitalTransfer.findMany({
      where: { sourceHospitalId: hospitalId },
      include: {
        sourceHospital: { select: { id: true, name: true, hospitalCode: true, city: true } },
        destinationHospital: { select: { id: true, name: true, hospitalCode: true, city: true } },
        patient: {
          select: {
            id: true,
            encryptedFullName: true,
            emailHash: true,
            user: { select: { email: true } },
            hospitalProfiles: { select: { hospitalId: true, hospitalPatientId: true } }
          }
        },
        consent: true
      },
      orderBy: { createdAt: 'desc' }
    });

    const formatted = transfers.map(t => formatTransferWithPatient(t, hospitalId));
    res.json(formatted);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 10b. Active Patient Consents routed through this Hospital
router.get('/transfers/consents', async (req, res) => {
  try {
    const hospitalId = getHospitalId(req);
    const consents = await prisma.patientConsent.findMany({
      where: {
        OR: [
          { sourceHospitalId: hospitalId },
          { destinationHospitalId: hospitalId }
        ]
      },
      include: {
        sourceHospital: { select: { id: true, name: true, hospitalCode: true, city: true } },
        destinationHospital: { select: { id: true, name: true, hospitalCode: true, city: true } },
        patient: {
          select: {
            id: true,
            encryptedFullName: true,
            user: { select: { email: true } },
            hospitalProfiles: { select: { hospitalId: true, hospitalPatientId: true } }
          }
        },
        transfers: {
          select: { id: true, transferStatus: true, transferType: true, clinicalReason: true, dispatchedAt: true, receivedAt: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    const formatted = consents.map(c => {
      let patientName = c.patient?.user?.email || 'Registered Patient';
      if (c.patient?.encryptedFullName) {
        try {
          if (c.patient.encryptedFullName.startsWith('{')) {
            const parsed = JSON.parse(c.patient.encryptedFullName);
            patientName = parsed.plaintext || c.patient.user?.email || 'Registered Patient';
          } else {
            patientName = Buffer.from(c.patient.encryptedFullName, 'base64').toString('utf8');
          }
        } catch {
          patientName = c.patient.user?.email || 'Registered Patient';
        }
      }
      return {
        ...c,
        patientName,
        patientEmail: c.patient?.user?.email
      };
    });

    res.json(formatted);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 11. Hospital Audit Logs (Tenant-isolated strictly to hospital staff; excludes Super Admin entries)
router.get('/audit-logs', async (req, res) => {
  try {
    const hospitalId = getHospitalId(req);
    const logs = await prisma.auditLog.findMany({
      where: {
        hospitalId,
        NOT: [
          { role: 'SUPER_ADMIN' },
          { user: { role: 'SUPER_ADMIN' } },
          { user: { email: { contains: 'superadmin' } } }
        ]
      },
      include: {
        user: { select: { email: true, role: true } }
      },
      orderBy: { timestamp: 'desc' },
      take: 50
    });
    res.json(logs);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
