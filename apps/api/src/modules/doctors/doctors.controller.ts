import { Router } from 'express';
import { PrismaClient } from '@hms/database';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { autoCancelExpiredAppointments } from '../../services/appointmentLifecycle.service.js';
import { z } from 'zod';

const router = Router();
const prisma = new PrismaClient();

const statusSchema = {
  body: z.object({
    status: z.enum(['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'REJECTED'])
  })
};

// Defined state machine for appointment lifecycle (Finding 11)
const VALID_TRANSITIONS: Record<string, string[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED', 'REJECTED'],
  CONFIRMED: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [], // Terminal
  CANCELLED: [], // Terminal
  REJECTED: []   // Terminal
};

// 1. Get doctor's appointments (Automatically updates expired slots to CANCELLED)
router.get('/me/appointments', requireAuth, requireRole(['DOCTOR']), async (req, res) => {
  try {
    const profile = await prisma.doctorProfile.findUnique({
      where: { userId: req.user!.id }
    });
    if (!profile) return res.status(404).json({ error: 'Doctor profile not found' });

    // Clean up expired appointments for this doctor before fetching
    await autoCancelExpiredAppointments(prisma, { doctorId: profile.id });

    const appointments = await prisma.appointment.findMany({
      where: { doctorId: profile.id },
      include: {
        hospital: { select: { id: true, name: true, hospitalCode: true } },
        patient: {
          include: {
            user: { select: { email: true } },
            hospitalProfiles: {
              where: profile.hospitalId ? { hospitalId: profile.hospitalId } : undefined
            }
          }
        },
        report: true
      },
      orderBy: { scheduledAt: 'asc' }
    });
    res.json(appointments);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Get active doctors for patient booking (supports optional ?hospitalId= filter)
router.get('/', requireAuth, async (req, res) => {
  try {
    const { hospitalId } = req.query;
    const where: any = { user: { isActive: true } };

    if (hospitalId && typeof hospitalId === 'string') {
      where.hospitalId = hospitalId;
    }

    const doctors = await prisma.doctorProfile.findMany({
      where,
      include: {
        department: true,
        hospital: { select: { id: true, name: true, hospitalCode: true, city: true } },
        user: { select: { email: true, isActive: true } }
      },
      orderBy: { firstName: 'asc' }
    });
    res.json(doctors);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 3. Update appointment status with strict State Machine validation (Finding 11)
router.put('/me/appointments/:id/status', requireAuth, requireRole(['DOCTOR']), validateRequest(statusSchema), async (req, res) => {
  try {
    const { status: targetStatus } = req.body;
    const profile = await prisma.doctorProfile.findUnique({
      where: { userId: req.user!.id }
    });
    if (!profile) return res.status(404).json({ error: 'Doctor profile not found' });

    const appointmentId = req.params.id as string;
    const existingAppointment = await prisma.appointment.findUnique({
      where: { id: appointmentId }
    });

    if (!existingAppointment) {
      return res.status(404).json({ error: 'Appointment not found' });
    }

    // Verify doctor ownership
    if (existingAppointment.doctorId !== profile.id) {
      return res.status(403).json({ error: 'Forbidden: You are not the attending doctor for this appointment.' });
    }

    // Check if appointment is expired (past date/time) - auto cancel & prevent confirmation
    const now = new Date();
    const isPendingExpired = existingAppointment.status === 'PENDING' && new Date(existingAppointment.scheduledAt) <= now;
    const isConfirmedExpired = existingAppointment.status === 'CONFIRMED' && new Date(new Date(existingAppointment.scheduledAt).getTime() + (existingAppointment.durationMinutes || 30) * 60000) <= now;

    if (isPendingExpired || isConfirmedExpired) {
      if (existingAppointment.status !== 'CANCELLED') {
        await prisma.appointment.update({
          where: { id: appointmentId },
          data: {
            status: 'CANCELLED',
            notes: 'Not Eligible Now - Appointment date/time has passed'
          }
        });
      }
      return res.status(400).json({
        error: 'Appointment is Not Eligible Now: The scheduled date and time has passed. Status has been automatically updated to CANCELLED.'
      });
    }

    const currentStatus = existingAppointment.status;
    const allowedTransitions = VALID_TRANSITIONS[currentStatus] || [];

    if (!allowedTransitions.includes(targetStatus)) {
      return res.status(400).json({
        error: `Invalid status transition: Appointment in "${currentStatus}" status cannot be transitioned to "${targetStatus}". Allowed next states: [${allowedTransitions.join(', ') || 'None (Terminal state)'}].`
      });
    }

    const updated = await prisma.appointment.update({
      where: { id: appointmentId },
      data: { status: targetStatus }
    });

    await prisma.auditLog.create({
      data: {
        hospitalId: existingAppointment.hospitalId || profile.hospitalId,
        userId: req.user!.id,
        role: req.user!.role,
        action: 'UPDATE_APPOINTMENT_STATUS',
        resourceType: 'Appointment',
        resourceId: updated.id,
        success: true,
        ipAddress: req.ip || 'unknown'
      }
    });

    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 4. Get all departments (supports optional ?hospitalId= filter)
router.get('/departments', requireAuth, async (req, res) => {
  try {
    const { hospitalId } = req.query;
    const where: any = {};
    if (hospitalId && typeof hospitalId === 'string') {
      where.hospitalId = hospitalId;
    }

    const departments = await prisma.department.findMany({
      where,
      include: {
        hospital: { select: { id: true, name: true, hospitalCode: true } }
      },
      orderBy: { name: 'asc' }
    });
    res.json(departments);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 5. Get booked appointment slots for a doctor on a specific date (Finding 11)
router.get('/:id/booked-slots', requireAuth, async (req, res) => {
  try {
    const doctorId = req.params.id as string;
    const { date } = req.query; // format: YYYY-MM-DD
    if (!date || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ error: 'date query parameter is required in YYYY-MM-DD format' });
    }

    const { DateTime } = await import('luxon');
    const startOfDay = DateTime.fromISO(date, { zone: 'Asia/Kolkata' }).startOf('day').toJSDate();
    const endOfDay = DateTime.fromISO(date, { zone: 'Asia/Kolkata' }).endOf('day').toJSDate();

    const appointments = await prisma.appointment.findMany({
      where: {
        doctorId,
        status: { in: ['PENDING', 'CONFIRMED'] },
        scheduledAt: {
          gte: startOfDay,
          lte: endOfDay
        }
      },
      select: { scheduledAt: true }
    });

    const bookedTimes = appointments.map(a => {
      return DateTime.fromJSDate(a.scheduledAt).setZone('Asia/Kolkata').toFormat('HH:mm');
    });

    res.json({ bookedSlots: bookedTimes });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 6. Get Transferred External Records Review (Doctor clinical view of incoming records)
router.get('/me/external-records', requireAuth, requireRole(['DOCTOR']), async (req, res) => {
  try {
    const profile = await prisma.doctorProfile.findUnique({
      where: { userId: req.user!.id }
    });
    if (!profile || !profile.hospitalId) {
      return res.status(404).json({ error: 'Doctor profile or hospital association not found' });
    }

    const records = await prisma.medicalRecord.findMany({
      where: {
        hospitalId: profile.hospitalId,
        recordType: 'EXTERNAL_TRANSFER'
      },
      include: {
        patient: {
          include: {
            user: { select: { email: true } },
            hospitalProfiles: { where: { hospitalId: profile.hospitalId } }
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    res.json(records);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
