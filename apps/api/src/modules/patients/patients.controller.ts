import { Router } from 'express';
import { PrismaClient } from '@hms/database';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { NoblePQCProvider, HybridEncryptionService } from '@hms/crypto';
import { KeyManagerService } from '../../services/keyManager.service.js';
import { validateRequest } from '../../middleware/validate.js';
import { autoCancelExpiredAppointments } from '../../services/appointmentLifecycle.service.js';
import { z } from 'zod';

const router = Router();
const prisma = new PrismaClient();
const pqc = new NoblePQCProvider();
const encService = new HybridEncryptionService(pqc);
const keyManager = new KeyManagerService(prisma, pqc);

const bookAppointmentSchema = {
  body: z.object({
    doctorId: z.string().min(1, 'doctorId is required'),
    scheduledAt: z.string().min(1, 'scheduledAt ISO date is required'),
    reasonForVisit: z.string().min(1, 'reasonForVisit is required').transform(v => v.trim())
  })
};

// 1. Get current Patient Profile with Multi-Hospital Details (Finding 13)
router.get('/me', requireAuth, requireRole(['PATIENT']), async (req, res) => {
  try {
    const patient = await prisma.patientProfile.findUnique({
      where: { userId: req.user!.id },
      include: {
        user: { select: { email: true, createdAt: true, isActive: true } },
        hospitalProfiles: {
          include: {
            hospital: { select: { id: true, name: true, hospitalCode: true, city: true } }
          }
        }
      }
    });
    if (!patient) return res.status(404).json({ error: 'Patient profile not found' });

    // Decrypt fields safely using KeyManagerService key lookup by keyId (Finding 6)
    let decryptedName = 'Unknown';
    let decryptedDob: string | null = null;
    let decryptedPhone: string | null = null;

    try {
      if (patient.encryptedFullName) {
        if (patient.encryptedFullName.startsWith('{')) {
          const payload = JSON.parse(patient.encryptedFullName);
          const key = await keyManager.getEncryptionKeyById(payload.keyId);
          decryptedName = await encService.decrypt(payload, key.privateKeyBytes);
        } else {
          decryptedName = Buffer.from(patient.encryptedFullName, 'base64').toString('utf8');
        }
      }

      if (patient.encryptedDateOfBirth) {
        if (patient.encryptedDateOfBirth.startsWith('{')) {
          const payload = JSON.parse(patient.encryptedDateOfBirth);
          const key = await keyManager.getEncryptionKeyById(payload.keyId);
          decryptedDob = await encService.decrypt(payload, key.privateKeyBytes);
        } else {
          decryptedDob = Buffer.from(patient.encryptedDateOfBirth, 'base64').toString('utf8');
        }
      }

      if (patient.encryptedPhoneNumber) {
        if (patient.encryptedPhoneNumber.startsWith('{')) {
          const payload = JSON.parse(patient.encryptedPhoneNumber);
          const key = await keyManager.getEncryptionKeyById(payload.keyId);
          decryptedPhone = await encService.decrypt(payload, key.privateKeyBytes);
        } else {
          decryptedPhone = Buffer.from(patient.encryptedPhoneNumber, 'base64').toString('utf8');
        }
      }
    } catch (e) {
      console.error('[PROFILE_DECRYPTION_ERROR]', e);
    }

    // Return sanitized profile with enrolled hospital profiles
    res.json({
      id: patient.id,
      email: patient.user.email,
      fullName: decryptedName,
      name: decryptedName, // for frontend compatibility
      dateOfBirth: decryptedDob,
      phoneNumber: decryptedPhone,
      createdAt: patient.user.createdAt,
      hospitals: patient.hospitalProfiles.map(hp => ({
        hospitalId: hp.hospital.id,
        hospitalName: hp.hospital.name,
        hospitalCode: hp.hospital.hospitalCode,
        hospitalPatientId: hp.hospitalPatientId,
        city: hp.hospital.city,
        status: hp.patientStatus
      }))
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve profile: ' + err.message });
  }
});

// 2. Get Patient Appointments (Scoped to hospital if requested; auto-cancels expired slots)
router.get('/me/appointments', requireAuth, requireRole(['PATIENT']), async (req, res) => {
  try {
    const profile = await prisma.patientProfile.findUnique({ where: { userId: req.user!.id } });
    if (!profile) return res.status(404).json({ error: 'Profile not found' });

    // Clean up expired appointments for this patient before fetching
    await autoCancelExpiredAppointments(prisma, { patientId: profile.id });

    const { hospitalId } = req.query;
    const where: any = { patientId: profile.id };
    if (hospitalId && typeof hospitalId === 'string') {
      where.hospitalId = hospitalId;
    }

    const appointments = await prisma.appointment.findMany({
      where,
      include: {
        hospital: { select: { id: true, name: true, hospitalCode: true } },
        doctor: {
          include: {
            user: { select: { email: true } },
            department: true,
            hospital: { select: { id: true, name: true, hospitalCode: true } }
          }
        }
      },
      orderBy: { scheduledAt: 'desc' }
    });
    res.json(appointments);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 3. Get Patient Approved Reports
router.get('/me/reports', requireAuth, requireRole(['PATIENT']), async (req, res) => {
  try {
    const profile = await prisma.patientProfile.findUnique({ where: { userId: req.user!.id } });
    if (!profile) return res.status(404).json({ error: 'Profile not found' });

    const { hospitalId } = req.query;
    const where: any = {
      appointment: { patientId: profile.id },
      status: 'APPROVED'
    };
    if (hospitalId && typeof hospitalId === 'string') {
      where.hospitalId = hospitalId;
    }

    const reports = await prisma.medicalReport.findMany({
      where,
      include: {
        signature: true,
        hospital: { select: { id: true, name: true, hospitalCode: true } },
        doctor: {
          include: {
            department: true,
            hospital: { select: { id: true, name: true, hospitalCode: true } }
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json(reports);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 4. Book Appointment with Concurrency-Safe Validation & Hospital Context (Finding 11)
router.post('/me/appointments', requireAuth, requireRole(['PATIENT']), validateRequest(bookAppointmentSchema), async (req, res) => {
  try {
    const { doctorId, scheduledAt, reasonForVisit } = req.body;

    const { DateTime } = await import('luxon');
    const kolkataNow = DateTime.now().setZone('Asia/Kolkata');
    const scheduledKolkata = DateTime.fromISO(scheduledAt, { zone: 'Asia/Kolkata' });

    if (!scheduledKolkata.isValid) {
      return res.status(400).json({ error: 'Invalid appointment date format. Please provide a valid ISO timestamp.' });
    }

    // 1. Enforce strict future date and time in Asia/Kolkata
    if (scheduledKolkata <= kolkataNow) {
      const isToday = scheduledKolkata.hasSame(kolkataNow, 'day');
      const errorMsg = isToday
        ? `Appointment time must be in the future. The requested slot (${scheduledKolkata.toFormat('hh:mm a')} IST) has already passed today (${kolkataNow.toFormat('hh:mm a')} IST). Please select an open upcoming time.`
        : 'Appointment date and time must be in the future.';
      return res.status(400).json({ error: errorMsg });
    }

    // 2. Consistent Slot Duration & Working Hours Check (08:00 to 20:00)
    const hour = scheduledKolkata.hour;
    if (hour < 8 || hour >= 20) {
      return res.status(400).json({
        error: `Hospital consultation hours are from 08:00 AM to 08:00 PM IST. Selected time (${scheduledKolkata.toFormat('hh:mm a')} IST) is outside working hours.`
      });
    }

    // Must be on 30-minute slot boundaries (:00 or :30)
    if (scheduledKolkata.minute !== 0 && scheduledKolkata.minute !== 30) {
      return res.status(400).json({
        error: 'Appointments must be booked in 30-minute increments (e.g., at :00 or :30 past the hour).'
      });
    }

    const patientProfile = await prisma.patientProfile.findUnique({
      where: { userId: req.user!.id }
    });
    if (!patientProfile) return res.status(404).json({ error: 'Patient profile not found' });

    // 3. Database-backed Doctor Availability Check with Hospital Association
    const doctor = await prisma.doctorProfile.findUnique({
      where: { id: doctorId },
      include: {
        user: true,
        hospital: true
      }
    });

    if (!doctor || !doctor.user.isActive) {
      return res.status(400).json({ error: 'The selected doctor is currently inactive or unavailable for appointments.' });
    }

    const targetHospitalId = doctor.hospitalId;
    const slotStart = scheduledKolkata.toJSDate();
    const slotEnd = scheduledKolkata.plus({ minutes: 30 }).toJSDate();

    // 4. Concurrency-safe conflict prevention & enrollment in transaction
    const appointment = await prisma.$transaction(async (tx) => {
      // Check for overlapping booked appointments for this doctor
      const conflict = await tx.appointment.findFirst({
        where: {
          doctorId,
          status: { in: ['PENDING', 'CONFIRMED'] },
          scheduledAt: {
            gte: scheduledKolkata.minus({ minutes: 29 }).toJSDate(),
            lt: slotEnd
          }
        }
      });

      if (conflict) {
        throw new Error('CONFLICT: The selected time slot has just been booked by another patient. Please choose another open slot.');
      }

      // Check if patient already has an appointment in this slot
      const patientConflict = await tx.appointment.findFirst({
        where: {
          patientId: patientProfile.id,
          status: { in: ['PENDING', 'CONFIRMED'] },
          scheduledAt: {
            gte: scheduledKolkata.minus({ minutes: 29 }).toJSDate(),
            lt: slotEnd
          }
        }
      });

      if (patientConflict) {
        throw new Error('You already have another appointment scheduled during this time slot.');
      }

      // Ensure patient is enrolled in the doctor's hospital
      if (targetHospitalId) {
        const existingHP = await tx.hospitalPatientProfile.findFirst({
          where: { hospitalId: targetHospitalId, patientId: patientProfile.id }
        });

        if (!existingHP) {
          const count = await tx.hospitalPatientProfile.count({ where: { hospitalId: targetHospitalId } });
          const hospitalCode = doctor.hospital?.hospitalCode || 'HSP';
          const hospitalPatientId = `${hospitalCode}-P-${1001 + count}`;

          await tx.hospitalPatientProfile.create({
            data: {
              hospitalId: targetHospitalId,
              patientId: patientProfile.id,
              hospitalPatientId,
              patientStatus: 'ACTIVE'
            }
          });

          await tx.hospitalMembership.upsert({
            where: {
              userId_hospitalId: {
                userId: req.user!.id,
                hospitalId: targetHospitalId
              }
            },
            create: {
              userId: req.user!.id,
              hospitalId: targetHospitalId,
              role: 'PATIENT',
              status: 'ACTIVE'
            },
            update: { status: 'ACTIVE' }
          });
        }
      }

      return await tx.appointment.create({
        data: {
          hospitalId: targetHospitalId,
          patientId: patientProfile.id,
          doctorId,
          scheduledAt: slotStart,
          durationMinutes: 30,
          status: 'PENDING',
          reasonForVisit
        },
        include: {
          hospital: { select: { id: true, name: true, hospitalCode: true } },
          doctor: {
            include: {
              user: { select: { email: true } },
              department: true
            }
          }
        }
      });
    });

    await prisma.auditLog.create({
      data: {
        hospitalId: targetHospitalId,
        userId: req.user!.id,
        role: req.user!.role,
        action: 'BOOK_APPOINTMENT',
        resourceType: 'Appointment',
        resourceId: appointment.id,
        success: true,
        ipAddress: req.ip || 'unknown'
      }
    });

    res.status(201).json(appointment);
  } catch (err: any) {
    if (err.message?.startsWith('CONFLICT:')) {
      return res.status(409).json({ error: err.message.replace('CONFLICT: ', '') });
    }
    res.status(400).json({ error: err.message || 'Failed to book appointment' });
  }
});

// 5. Get All Clinical Records & Transferred Records
router.get('/me/records', requireAuth, requireRole(['PATIENT']), async (req, res) => {
  try {
    const profile = await prisma.patientProfile.findUnique({ where: { userId: req.user!.id } });
    if (!profile) return res.status(404).json({ error: 'Profile not found' });

    const records = await prisma.medicalRecord.findMany({
      where: { patientId: profile.id },
      include: {
        hospital: { select: { id: true, name: true, hospitalCode: true, city: true } },
        doctor: { select: { firstName: true, lastName: true } }
      },
      orderBy: { createdAt: 'desc' }
    });

    res.json(records);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve records: ' + err.message });
  }
});

export default router;
