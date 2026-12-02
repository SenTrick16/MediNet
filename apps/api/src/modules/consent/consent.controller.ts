import { Router } from 'express';
import { PrismaClient } from '@hms/database';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { z } from 'zod';

const router = Router();
const prisma = new PrismaClient();

const createConsentSchema = {
  body: z.object({
    sourceHospitalId: z.string().min(1, 'sourceHospitalId is required'),
    destinationHospitalId: z.string().min(1, 'destinationHospitalId is required'),
    purpose: z.enum(['SECOND_OPINION', 'TRANSFER_OF_CARE', 'CONTINUING_TREATMENT', 'EMERGENCY']),
    consentScope: z.enum(['ALL_RECORDS', 'SELECTED_RECORDS']).default('ALL_RECORDS'),
    selectedRecordIds: z.array(z.string()).default([]),
    recipientDoctorId: z.string().optional().nullable(),
    validDays: z.number().int().min(1).max(365).default(30),
    clinicalReason: z.string().optional().nullable(),
    autoInitiateTransfer: z.boolean().default(true)
  })
};

// All consent endpoints require authentication
router.use(requireAuth);

// 1. Get Consents for Current Patient
router.get('/me', requireRole(['PATIENT']), async (req, res) => {
  try {
    const patient = await prisma.patientProfile.findUnique({
      where: { userId: req.user!.id }
    });
    if (!patient) return res.status(404).json({ error: 'Patient profile not found' });

    const consents = await prisma.patientConsent.findMany({
      where: { patientId: patient.id },
      include: {
        sourceHospital: { select: { id: true, name: true, hospitalCode: true, city: true } },
        destinationHospital: { select: { id: true, name: true, hospitalCode: true, city: true } },
        transfers: { select: { id: true, transferStatus: true, createdAt: true } }
      },
      orderBy: { createdAt: 'desc' }
    });

    res.json(consents);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve consents: ' + err.message });
  }
});

// 2. Patient Grants Inter-Hospital Consent & Automatically Initiates Transfer Request
router.post('/', requireRole(['PATIENT']), validateRequest(createConsentSchema), async (req, res) => {
  try {
    const {
      sourceHospitalId,
      destinationHospitalId,
      purpose,
      consentScope,
      selectedRecordIds,
      recipientDoctorId,
      validDays,
      clinicalReason,
      autoInitiateTransfer
    } = req.body;

    if (sourceHospitalId === destinationHospitalId) {
      return res.status(400).json({ error: 'Source and destination hospitals must be distinct entities.' });
    }

    const [sourceHospital, destHospital] = await Promise.all([
      prisma.hospital.findUnique({ where: { id: sourceHospitalId } }),
      prisma.hospital.findUnique({ where: { id: destinationHospitalId } })
    ]);

    if (!sourceHospital || !sourceHospital.isActive) {
      return res.status(404).json({ error: 'Source hospital not found or is currently inactive' });
    }
    if (!destHospital || !destHospital.isActive) {
      return res.status(404).json({ error: 'Destination hospital not found or is currently inactive' });
    }

    const patient = await prisma.patientProfile.findUnique({
      where: { userId: req.user!.id }
    });
    if (!patient) return res.status(404).json({ error: 'Patient profile not found' });

    // Calculate validity period
    const grantedAt = new Date();
    const expiresAt = new Date(Date.now() + validDays * 24 * 60 * 60 * 1000);

    const consent = await prisma.patientConsent.create({
      data: {
        patientId: patient.id,
        sourceHospitalId,
        destinationHospitalId,
        recipientDoctorId: recipientDoctorId || null,
        purpose,
        consentScope,
        selectedRecordIds: JSON.stringify(selectedRecordIds || []),
        consentStatus: 'APPROVED',
        grantedAt,
        expiresAt
      },
      include: {
        sourceHospital: { select: { id: true, name: true, hospitalCode: true } },
        destinationHospital: { select: { id: true, name: true, hospitalCode: true } }
      }
    });

    await prisma.auditLog.create({
      data: {
        hospitalId: sourceHospitalId,
        userId: req.user!.id,
        role: 'PATIENT',
        action: 'GRANT_CONSENT',
        resourceType: 'PatientConsent',
        resourceId: consent.id,
        success: true,
        ipAddress: req.ip || 'unknown'
      }
    });

    let transfer: any = null;
    if (autoInitiateTransfer !== false) {
      const transferReason = clinicalReason || (
        purpose === 'EMERGENCY'
          ? 'Emergency medical care record transfer'
          : purpose === 'SECOND_OPINION'
          ? 'Second opinion clinical record transfer'
          : purpose === 'CONTINUING_TREATMENT'
          ? 'Continuing treatment record transfer'
          : 'Transfer of care under patient consent directive'
      );

      transfer = await prisma.interHospitalTransfer.create({
        data: {
          sourceHospitalId,
          destinationHospitalId,
          patientId: patient.id,
          initiatedBy: 'PATIENT',
          clinicalReason: transferReason,
          transferType: purpose === 'EMERGENCY' ? 'EMERGENCY' : (purpose === 'SECOND_OPINION' ? 'SECOND_OPINION' : 'PERMANENT_TRANSFER'),
          consentId: consent.id,
          recipientDoctorId: recipientDoctorId || null,
          transferStatus: 'REQUESTED'
        },
        include: {
          sourceHospital: { select: { id: true, name: true, hospitalCode: true } },
          destinationHospital: { select: { id: true, name: true, hospitalCode: true } }
        }
      });

      await prisma.auditLog.create({
        data: {
          hospitalId: sourceHospitalId,
          userId: req.user!.id,
          role: 'PATIENT',
          action: 'INITIATE_TRANSFER_REQUEST',
          resourceType: 'InterHospitalTransfer',
          resourceId: transfer.id,
          success: true,
          ipAddress: req.ip || 'unknown'
        }
      });
    }

    res.status(201).json({
      success: true,
      message: `Consent granted and transfer request submitted from ${sourceHospital.name} to ${destHospital.name}.`,
      consent,
      transfer
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to grant consent: ' + err.message });
  }
});

// 3. Patient Revokes Consent
router.put('/:id/revoke', requireRole(['PATIENT']), async (req, res) => {
  try {
    const patient = await prisma.patientProfile.findUnique({
      where: { userId: req.user!.id }
    });
    if (!patient) return res.status(404).json({ error: 'Patient profile not found' });

    const consent = await prisma.patientConsent.findFirst({
      where: { id: req.params.id as string, patientId: patient.id }
    });

    if (!consent) {
      return res.status(404).json({ error: 'Consent directive not found or does not belong to you' });
    }

    if (consent.consentStatus === 'REVOKED') {
      return res.status(400).json({ error: 'This consent has already been revoked.' });
    }

    const updated = await prisma.patientConsent.update({
      where: { id: consent.id },
      data: {
        consentStatus: 'REVOKED',
        revokedAt: new Date()
      }
    });

    await prisma.auditLog.create({
      data: {
        hospitalId: consent.sourceHospitalId,
        userId: req.user!.id,
        role: 'PATIENT',
        action: 'REVOKE_CONSENT',
        resourceType: 'PatientConsent',
        resourceId: consent.id,
        success: true,
        ipAddress: req.ip || 'unknown'
      }
    });

    res.json({
      success: true,
      message: 'Consent directive has been immediately revoked. Subsequent transfers are blocked.',
      consent: updated
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to revoke consent: ' + err.message });
  }
});

// 4. View Consent Details
router.get('/:id', async (req, res) => {
  try {
    const consent = await prisma.patientConsent.findUnique({
      where: { id: req.params.id as string },
      include: {
        sourceHospital: true,
        destinationHospital: true,
        transfers: true
      }
    });

    if (!consent) return res.status(404).json({ error: 'Consent directive not found' });
    res.json(consent);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve consent: ' + err.message });
  }
});

export default router;
