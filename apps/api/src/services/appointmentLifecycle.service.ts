import { PrismaClient } from '@hms/database';

/**
 * Automatically transitions past uncompleted appointments (PENDING or CONFIRMED)
 * to 'CANCELLED' status with notes 'Not Eligible Now'.
 * 
 * Rules:
 * 1. PENDING appointments whose scheduled start time has arrived/passed (scheduledAt <= now)
 *    are expired because the doctor did not approve them in advance.
 * 2. CONFIRMED appointments whose 30-minute consultation window has elapsed (scheduledAt + 30m <= now)
 *    are expired because the slot has concluded without being marked COMPLETED.
 */
export async function autoCancelExpiredAppointments(
  prisma: PrismaClient,
  filter?: { doctorId?: string; patientId?: string; hospitalId?: string }
): Promise<{ pendingCancelled: number; confirmedCancelled: number }> {
  const now = new Date();
  const thirtyMinutesAgo = new Date(now.getTime() - 30 * 60 * 1000);

  const baseWhere: any = {};
  if (filter?.doctorId) baseWhere.doctorId = filter.doctorId;
  if (filter?.patientId) baseWhere.patientId = filter.patientId;
  if (filter?.hospitalId) baseWhere.hospitalId = filter.hospitalId;

  // 1. Auto-cancel PENDING appointments whose scheduled start time has passed
  const pendingResult = await prisma.appointment.updateMany({
    where: {
      ...baseWhere,
      status: 'PENDING',
      scheduledAt: { lte: now }
    },
    data: {
      status: 'CANCELLED',
      notes: 'Not Eligible Now - Appointment date/time has passed'
    }
  });

  // 2. Auto-cancel CONFIRMED appointments whose consultation slot has expired
  const confirmedResult = await prisma.appointment.updateMany({
    where: {
      ...baseWhere,
      status: 'CONFIRMED',
      scheduledAt: { lte: thirtyMinutesAgo }
    },
    data: {
      status: 'CANCELLED',
      notes: 'Not Eligible Now - Consultation slot has expired'
    }
  });

  return {
    pendingCancelled: pendingResult.count,
    confirmedCancelled: confirmedResult.count
  };
}
