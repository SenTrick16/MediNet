import { Router } from 'express';
import { PrismaClient } from '@hms/database';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { SignatureService, NoblePQCProvider, HybridEncryptionService } from '@hms/crypto';
import { PdfService } from './pdf.service.js';
import { KeyManagerService } from '../../services/keyManager.service.js';
import { verifyRateLimiter } from '../../middleware/rateLimiters.js';
import { validateRequest } from '../../middleware/validate.js';
import { ENV } from '../../config/env.js';
import { z } from 'zod';

const router = Router();
const prisma = new PrismaClient();
const pqcProvider = new NoblePQCProvider();
const signatureService = new SignatureService(pqcProvider);
const encryptionService = new HybridEncryptionService(pqcProvider);
const keyManager = new KeyManagerService(prisma, pqcProvider);

const verifySchema = {
  body: z.object({
    documentBase64: z.string().min(1, 'documentBase64 is required')
  })
};

// 1. Verify Report
router.post('/:id/verify', verifyRateLimiter, validateRequest(verifySchema), async (req, res) => {
  try {
    const reportId = req.params.id as string;
    const report: any = await prisma.medicalReport.findUnique({
      where: { id: reportId },
      include: { signature: true, hospital: true }
    });

    if (!report || !report.signature) {
      return res.status(404).json({ valid: false, message: 'Report or cryptographic signature not found' });
    }

    const { documentBase64 } = req.body;
    let documentBytes: Buffer;
    try {
      documentBytes = Buffer.from(documentBase64, 'base64');
    } catch {
      return res.status(400).json({ error: 'Invalid Base64 document encoding' });
    }

    // Retrieve the exact public key using the signature's stored keyId (Finding 2)
    const signingKey = await keyManager.getSigningKeyById(report.signature.keyId);
    if (!signingKey) {
      return res.status(404).json({
        valid: false,
        status: 'UNKNOWN_SIGNING_KEY',
        message: `Signing key (${report.signature.keyId}) not found in the trust store.`
      });
    }

    // Check key revocation status
    if (signingKey.status === 'REVOKED') {
      const signedAtDate = new Date(report.signature.signedAt);
      const revokedAtDate = signingKey.revokedAt ? new Date(signingKey.revokedAt) : new Date();

      if (signedAtDate >= revokedAtDate) {
        return res.status(400).json({
          valid: false,
          status: 'KEY_REVOKED_PRIOR_TO_SIGNING',
          message: 'Verification failed: The signing key was revoked prior to the signature date.'
        });
      }
    }

    const isValid = await signatureService.verifyDocument(
      documentBytes,
      report.signature.signatureBytes,
      signingKey.publicKeyBytes
    );

    await prisma.auditLog.create({
      data: {
        hospitalId: report.hospitalId,
        action: 'VERIFY_REPORT',
        resourceType: 'MedicalReport',
        resourceId: report.id,
        success: isValid,
        ipAddress: req.ip || 'unknown'
      }
    });

    if (!isValid) {
      return res.json({
        valid: false,
        status: 'TAMPERED_OR_INVALID',
        message: 'The document signature could not be verified. The document may have been altered or tampered with.'
      });
    }

    // Valid signature response
    const isRevokedPostSigning = signingKey.status === 'REVOKED';
    res.json({
      valid: true,
      status: isRevokedPostSigning ? 'KEY_REVOKED_POST_SIGNING' : 'AUTHENTIC',
      algorithm: report.signature.algorithm,
      documentHash: report.documentHash,
      signedAt: report.signature.signedAt,
      keyId: report.signature.keyId,
      hospitalName: report.hospital?.name,
      message: isRevokedPostSigning
        ? 'The document signature is mathematically valid, but the hospital signing key was revoked after signing.'
        : 'The document is authentic and has not been modified since signing.'
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Verification failed: ' + err.message });
  }
});

// 2. Admin Sign Report (Multi-Hospital aware, Finding 3, Finding 4)
router.post('/:id/sign', requireAuth, requireRole(['ADMIN', 'HOSPITAL_ADMIN', 'SUPER_ADMIN']), async (req, res) => {
  try {
    const reportId = req.params.id as string;
    const report: any = await prisma.medicalReport.findUnique({
      where: { id: reportId },
      include: {
        appointment: {
          include: {
            patient: {
              include: { user: true }
            }
          }
        },
        doctor: {
          include: { department: true }
        },
        signature: true
      }
    });

    if (!report) return res.status(404).json({ error: 'Report not found' });

    // Determine target hospital
    const targetHospitalId = report.hospitalId || report.appointment?.hospitalId || report.doctor?.hospitalId || undefined;

    // Enforce tenant isolation: Hospital Admin can only sign reports from their own hospital
    if (!req.user!.isSuperAdmin && req.user!.hospitalId && targetHospitalId && req.user!.hospitalId !== targetHospitalId) {
      return res.status(403).json({ error: 'Forbidden: You can only approve and sign reports for your assigned hospital.' });
    }

    // Enforce valid report state: only reports in PENDING_ADMIN_REVIEW can be signed
    if (report.status !== 'PENDING_ADMIN_REVIEW') {
      return res.status(400).json({
        error: `Invalid report status. Only reports in PENDING_ADMIN_REVIEW can be approved and signed (current status: ${report.status}).`
      });
    }

    // Decrypt patient name properly using hybrid encryption and protected key (Finding 4)
    let patientName = 'Patient';
    const encryptedNameData = report.appointment.patient.encryptedFullName;

    if (encryptedNameData) {
      try {
        if (encryptedNameData.startsWith('{')) {
          const payload = JSON.parse(encryptedNameData);
          const encKey = await keyManager.getEncryptionKeyById(payload.keyId);
          patientName = await encryptionService.decrypt(payload, encKey.privateKeyBytes);
        } else {
          patientName = Buffer.from(encryptedNameData, 'base64').toString('utf8');
        }
      } catch (decErr) {
        console.error('[REPORT_SIGN_DECRYPT_ERROR] Could not decrypt patient name:', decErr);
        patientName = 'Confidential Patient';
      }
    }

    // Use hospital-specific signing key
    const signingKey = await keyManager.getActiveSigningKey(targetHospitalId);
    const hospital = targetHospitalId ? await prisma.hospital.findUnique({ where: { id: targetHospitalId } }) : null;
    const signedAt = new Date().toISOString();

    const reportDataWithSignature = {
      reportId: report.id,
      patientName,
      doctorName: `Dr. ${report.doctor.firstName} ${report.doctor.lastName}`,
      department: report.doctor.department?.name || 'General Medicine',
      date: new Date().toISOString(),
      diagnosis: report.primaryDiagnosis || 'N/A',
      prescription: report.treatment || 'N/A',
      notes: report.notes || 'N/A',
      symptoms: report.symptoms || 'N/A',
      version: report.version,
      hospital: hospital ? {
        name: hospital.name,
        code: hospital.hospitalCode,
        phone: hospital.phone,
        email: hospital.email,
        address: hospital.address,
        city: hospital.city
      } : undefined,
      signatureInfo: {
        algorithm: signingKey.algorithm,
        keyId: signingKey.id,
        signedAt
      }
    };

    const finalPdfBytes = await PdfService.generateMedicalReport(reportDataWithSignature);
    const signatureInfo = await signatureService.signDocument(finalPdfBytes, signingKey.privateKeyBytes);

    const adminProfile = await prisma.adminProfile.findUnique({ where: { userId: req.user!.id } });

    // Clean up previous signature if re-signing an updated version
    if (report.signature) {
      await prisma.reportSignature.delete({ where: { reportId: report.id } });
    }

    const updated = await prisma.medicalReport.update({
      where: { id: report.id },
      data: {
        hospitalId: targetHospitalId,
        status: 'APPROVED',
        documentHash: signatureInfo.documentHash,
        pdfUrl: finalPdfBytes.toString('base64'),
        adminId: adminProfile?.id,
        signature: {
          create: {
            algorithm: signatureInfo.algorithm,
            keyId: signingKey.id,
            signatureBytes: signatureInfo.signatureBase64,
            signedAt: new Date(signedAt)
          }
        }
      },
      include: { signature: true }
    });

    await prisma.auditLog.create({
      data: {
        hospitalId: targetHospitalId,
        userId: req.user!.id,
        role: req.user!.role,
        action: 'SIGN_REPORT',
        resourceType: 'MedicalReport',
        resourceId: report.id,
        success: true,
        ipAddress: req.ip || 'unknown'
      }
    });

    res.json({ report: updated, documentBase64: finalPdfBytes.toString('base64') });
  } catch (err: any) {
    console.error('[SIGN_ERROR]', err);
    res.status(500).json({ error: 'Failed to sign report: ' + err.message });
  }
});

// 3. Admin Request Correction (Finding 3)
router.post('/:id/correction', requireAuth, requireRole(['ADMIN', 'HOSPITAL_ADMIN', 'SUPER_ADMIN']), async (req, res) => {
  try {
    const reportId = req.params.id as string;
    const { comment } = req.body;
    const report = await prisma.medicalReport.findUnique({ where: { id: reportId } });
    if (!report) return res.status(404).json({ error: 'Report not found' });

    if (!req.user!.isSuperAdmin && req.user!.hospitalId && report.hospitalId && req.user!.hospitalId !== report.hospitalId) {
      return res.status(403).json({ error: 'Forbidden: You can only review reports for your assigned hospital.' });
    }

    if (report.status !== 'PENDING_ADMIN_REVIEW') {
      return res.status(400).json({
        error: `Only reports in PENDING_ADMIN_REVIEW status can be sent for correction (current: ${report.status})`
      });
    }

    const updated = await prisma.medicalReport.update({
      where: { id: reportId },
      data: {
        status: 'CORRECTION_REQUESTED',
        correctionComment: comment || 'Correction requested by administrator'
      }
    });

    await prisma.auditLog.create({
      data: {
        hospitalId: report.hospitalId,
        userId: req.user!.id,
        role: req.user!.role,
        action: 'REQUEST_REPORT_CORRECTION',
        resourceType: 'MedicalReport',
        resourceId: report.id,
        success: true,
        ipAddress: req.ip || 'unknown'
      }
    });

    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 4. Admin Reject Report (Finding 3)
router.post('/:id/reject', requireAuth, requireRole(['ADMIN', 'HOSPITAL_ADMIN', 'SUPER_ADMIN']), async (req, res) => {
  try {
    const reportId = req.params.id as string;
    const { comment } = req.body;
    const report = await prisma.medicalReport.findUnique({ where: { id: reportId } });
    if (!report) return res.status(404).json({ error: 'Report not found' });

    if (!req.user!.isSuperAdmin && req.user!.hospitalId && report.hospitalId && req.user!.hospitalId !== report.hospitalId) {
      return res.status(403).json({ error: 'Forbidden: You can only review reports for your assigned hospital.' });
    }

    if (report.status !== 'PENDING_ADMIN_REVIEW') {
      return res.status(400).json({
        error: `Only reports in PENDING_ADMIN_REVIEW status can be rejected (current: ${report.status})`
      });
    }

    const updated = await prisma.medicalReport.update({
      where: { id: reportId },
      data: {
        status: 'REJECTED',
        correctionComment: comment || 'Rejected by administrator'
      }
    });

    await prisma.auditLog.create({
      data: {
        hospitalId: report.hospitalId,
        userId: req.user!.id,
        role: req.user!.role,
        action: 'REJECT_REPORT',
        resourceType: 'MedicalReport',
        resourceId: report.id,
        success: true,
        ipAddress: req.ip || 'unknown'
      }
    });

    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 5. Download Report PDF with strict Ownership Authorization (Finding 3)
router.get('/:id/download', requireAuth, async (req, res) => {
  try {
    const reportId = req.params.id as string;
    const report: any = await prisma.medicalReport.findUnique({
      where: { id: reportId },
      include: {
        appointment: {
          include: { patient: true }
        },
        doctor: true
      }
    });

    if (!report || !report.pdfUrl) {
      return res.status(404).json({ error: 'Report PDF not found or not yet approved' });
    }

    // Role-based authorization:
    // Patients can only download their own reports
    if (req.user!.role === 'PATIENT') {
      const patientProfile = await prisma.patientProfile.findUnique({
        where: { userId: req.user!.id }
      });
      if (!patientProfile || report.appointment.patientId !== patientProfile.id) {
        return res.status(403).json({ error: 'Forbidden: You are not authorized to download this medical report.' });
      }
    } else if (req.user!.role === 'DOCTOR') {
      // Doctors can only download reports they authored
      const doctorProfile = await prisma.doctorProfile.findUnique({
        where: { userId: req.user!.id }
      });
      if (!doctorProfile || report.doctorId !== doctorProfile.id) {
        return res.status(403).json({ error: 'Forbidden: You are not the attending doctor for this report.' });
      }
    } else if (['ADMIN', 'HOSPITAL_ADMIN', 'SUPER_ADMIN'].includes(req.user!.role)) {
      if (!req.user!.isSuperAdmin && req.user!.hospitalId && report.hospitalId && req.user!.hospitalId !== report.hospitalId) {
        return res.status(403).json({ error: 'Forbidden: You can only download reports from your assigned hospital.' });
      }
    } else {
      return res.status(403).json({ error: 'Forbidden: Unauthorized role.' });
    }

    res.json({ documentBase64: report.pdfUrl });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 6. Doctor Create Report Draft (Finding 3)
router.post('/draft', requireAuth, requireRole(['DOCTOR']), async (req, res) => {
  try {
    const doctorProfile = await prisma.doctorProfile.findUnique({
      where: { userId: req.user!.id }
    });
    if (!doctorProfile) return res.status(403).json({ error: 'Doctor profile not found' });

    const { appointmentId } = req.body || {};
    if (!appointmentId) return res.status(400).json({ error: 'appointmentId is required' });

    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId }
    });

    if (!appointment) return res.status(404).json({ error: 'Appointment not found' });

    // Doctor can only create draft for an appointment assigned to them
    if (appointment.doctorId !== doctorProfile.id) {
      return res.status(403).json({ error: 'Forbidden: You are not assigned to this appointment.' });
    }

    await prisma.appointment.update({
      where: { id: appointmentId },
      data: { status: 'COMPLETED' }
    });

    let report = await prisma.medicalReport.findUnique({ where: { appointmentId } });
    if (!report) {
      report = await prisma.medicalReport.create({
        data: {
          hospitalId: appointment.hospitalId || doctorProfile.hospitalId,
          appointmentId,
          doctorId: doctorProfile.id,
          status: 'DRAFT',
          reasonForVisit: appointment.reasonForVisit
        }
      });
    }

    res.json(report);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 7. Doctor Update Report Draft with Ownership & Status Checks (Finding 3)
router.put('/:id', requireAuth, requireRole(['DOCTOR']), async (req, res) => {
  try {
    const reportId = req.params.id as string;
    const doctorProfile = await prisma.doctorProfile.findUnique({
      where: { userId: req.user!.id }
    });
    if (!doctorProfile) return res.status(403).json({ error: 'Doctor profile not found' });

    const report = await prisma.medicalReport.findUnique({ where: { id: reportId } });
    if (!report) return res.status(404).json({ error: 'Report not found' });

    // Enforce doctor ownership: doctors can only edit reports they own
    if (report.doctorId !== doctorProfile.id) {
      return res.status(403).json({ error: 'Forbidden: You are not the assigned doctor for this report.' });
    }

    // Enforce state machine: cannot edit if already submitted or approved
    if (report.status !== 'DRAFT' && report.status !== 'CORRECTION_REQUESTED') {
      return res.status(400).json({
        error: `Cannot modify report in ${report.status} status. Only DRAFT or CORRECTION_REQUESTED reports can be edited.`
      });
    }

    let newVersion = report.version;
    if (report.status === 'CORRECTION_REQUESTED') {
      newVersion += 1;
    }

    const { submit, ...updateFields } = req.body;

    const updated = await prisma.medicalReport.update({
      where: { id: reportId },
      data: {
        ...updateFields,
        status: submit ? 'PENDING_ADMIN_REVIEW' : 'DRAFT',
        version: newVersion
      }
    });

    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 8. Restricted Report-Tampering Demo Endpoint (Finding 9)
router.post('/:id/tamper', requireAuth, requireRole(['ADMIN', 'HOSPITAL_ADMIN', 'SUPER_ADMIN']), async (req, res) => {
  try {
    const reportId = req.params.id as string;
    if (!ENV.ENABLE_DEMO_ENDPOINTS) {
      return res.status(403).json({
        error: 'Security restriction: Tamper simulation is disabled in this environment.'
      });
    }

    const report = await prisma.medicalReport.findUnique({ where: { id: reportId } });
    if (!report || !report.pdfUrl) {
      return res.status(404).json({ error: 'Report PDF not found' });
    }

    // Alter byte in middle of base64
    let tampered = report.pdfUrl;
    const mid = Math.floor(tampered.length / 2);
    const charToChange = tampered[mid] === 'A' ? 'B' : 'A';
    tampered = tampered.substring(0, mid) + charToChange + tampered.substring(mid + 1);

    await prisma.medicalReport.update({
      where: { id: report.id },
      data: { pdfUrl: tampered }
    });

    res.json({
      success: true,
      message: 'Report data tampered successfully in database for cryptographic demonstration.'
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
