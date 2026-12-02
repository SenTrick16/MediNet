import { Router } from 'express';
import { PrismaClient } from '@hms/database';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { NoblePQCProvider, HybridEncryptionService, SignatureService } from '@hms/crypto';
import { KeyManagerService } from '../../services/keyManager.service.js';
import { createHash } from 'crypto';
import { z } from 'zod';

const router = Router();
const prisma = new PrismaClient();
const pqc = new NoblePQCProvider();
const encService = new HybridEncryptionService(pqc);
const sigService = new SignatureService(pqc);
const keyManager = new KeyManagerService(prisma, pqc);

const requestTransferSchema = {
  body: z.object({
    sourceHospitalId: z.string().min(1, 'sourceHospitalId is required'),
    destinationHospitalId: z.string().min(1, 'destinationHospitalId is required'),
    clinicalReason: z.string().min(3, 'clinicalReason is required').transform(v => v.trim()),
    transferType: z.enum([
      'PERMANENT_TRANSFER',
      'SECOND_OPINION',
      'SIMULTANEOUS_CARE',
      'EMERGENCY',
      'TRANSFER_OF_CARE',
      'CONTINUING_TREATMENT'
    ]).default('PERMANENT_TRANSFER'),
    consentId: z.string().min(1, 'consentId is required'),
    recipientDoctorId: z.string().optional().nullable(),
    patientId: z.string().optional().nullable() // required if initiated by staff
  })
};

// All transfer endpoints require authentication
router.use(requireAuth);

// 1. Get current Patient's Transfers
router.get('/me', requireRole(['PATIENT']), async (req, res) => {
  try {
    const patient = await prisma.patientProfile.findUnique({
      where: { userId: req.user!.id }
    });
    if (!patient) return res.status(404).json({ error: 'Patient profile not found' });

    const transfers = await prisma.interHospitalTransfer.findMany({
      where: { patientId: patient.id },
      include: {
        sourceHospital: { select: { id: true, name: true, hospitalCode: true, city: true } },
        destinationHospital: { select: { id: true, name: true, hospitalCode: true, city: true } },
        consent: true
      },
      orderBy: { createdAt: 'desc' }
    });

    res.json(transfers);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve transfers: ' + err.message });
  }
});

// 2. Request Inter-Hospital Medical Record Transfer
router.post('/request', validateRequest(requestTransferSchema), async (req, res) => {
  try {
    const {
      sourceHospitalId,
      destinationHospitalId,
      clinicalReason,
      transferType,
      consentId,
      recipientDoctorId,
      patientId: requestedPatientId
    } = req.body;

    if (sourceHospitalId === destinationHospitalId) {
      return res.status(400).json({ error: 'Source and destination hospitals cannot be the same.' });
    }

    // Resolve patientId
    let patientId = requestedPatientId;
    if (req.user!.role === 'PATIENT') {
      const patient = await prisma.patientProfile.findUnique({ where: { userId: req.user!.id } });
      if (!patient) return res.status(404).json({ error: 'Patient profile not found' });
      patientId = patient.id;
    } else {
      if (!patientId) {
        return res.status(400).json({ error: 'patientId is required when transfer is initiated by clinical staff.' });
      }
    }

    // Validate consent
    const consent = await prisma.patientConsent.findUnique({
      where: { id: consentId }
    });

    if (!consent) {
      return res.status(404).json({ error: 'Specified consent directive was not found.' });
    }

    if (consent.patientId !== patientId) {
      return res.status(403).json({ error: 'Consent directive does not belong to this patient.' });
    }

    if (consent.sourceHospitalId !== sourceHospitalId || consent.destinationHospitalId !== destinationHospitalId) {
      return res.status(400).json({ error: 'Consent directive hospital routing does not match transfer route.' });
    }

    if (consent.consentStatus !== 'APPROVED') {
      return res.status(400).json({ error: `Consent directive is ${consent.consentStatus}. Active consent is required.` });
    }

    if (consent.expiresAt && new Date(consent.expiresAt) < new Date()) {
      return res.status(400).json({ error: 'Consent directive has expired.' });
    }

    const transfer = await prisma.interHospitalTransfer.create({
      data: {
        sourceHospitalId,
        destinationHospitalId,
        patientId,
        initiatedBy: req.user!.role,
        clinicalReason,
        transferType,
        consentId,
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
        role: req.user!.role,
        action: 'INITIATE_TRANSFER_REQUEST',
        resourceType: 'InterHospitalTransfer',
        resourceId: transfer.id,
        success: true,
        ipAddress: req.ip || 'unknown'
      }
    });

    res.status(201).json({
      success: true,
      message: `Medical record transfer requested from ${transfer.sourceHospital.name} to ${transfer.destinationHospital.name}.`,
      transfer
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to request transfer: ' + err.message });
  }
});

// 3. PQC Dispatch of Records (Source Hospital Signs via ML-DSA-65 & Encrypts via ML-KEM-768)
router.post('/:id/dispatch', async (req, res) => {
  try {
    const transferId = req.params.id;
    const transfer = await prisma.interHospitalTransfer.findUnique({
      where: { id: transferId },
      include: {
        sourceHospital: true,
        destinationHospital: true,
        consent: true
      }
    });

    if (!transfer) return res.status(404).json({ error: 'Transfer record not found' });

    // Authorization: User must belong to source hospital (Admin or Doctor) or be Super Admin
    const userHospitalId = (req.headers['x-hospital-id'] as string) || req.user!.hospitalId || (req as any).hospitalId;
    const isSourceStaff = req.user!.isSuperAdmin ||
      (userHospitalId === transfer.sourceHospitalId && ['HOSPITAL_ADMIN', 'DOCTOR', 'ADMIN'].includes(req.user!.role));

    if (!isSourceStaff) {
      return res.status(403).json({ error: 'Forbidden: Only authorized personnel at the source hospital can dispatch records.' });
    }

    if (transfer.transferStatus !== 'REQUESTED' && transfer.transferStatus !== 'APPROVED') {
      return res.status(400).json({ error: `Cannot dispatch transfer in "${transfer.transferStatus}" status.` });
    }

    // Verify consent still active
    if (!transfer.consent || transfer.consent.consentStatus !== 'APPROVED') {
      return res.status(400).json({ error: 'Patient consent directive is no longer valid or has been revoked.' });
    }

    // 1. Gather clinical records to transfer from source hospital
    let reportIds: string[] = [];
    if (transfer.consent.consentScope === 'SELECTED_RECORDS' && transfer.consent.selectedRecordIds) {
      try {
        reportIds = JSON.parse(transfer.consent.selectedRecordIds);
      } catch {
        reportIds = [];
      }
    }

    const isEmergency = transfer.transferType === 'EMERGENCY' || transfer.consent.purpose === 'EMERGENCY';
    const reportWhere: any = {
      OR: [
        { hospitalId: transfer.sourceHospitalId },
        { appointment: { hospitalId: transfer.sourceHospitalId } }
      ],
      appointment: { patientId: transfer.patientId }
    };
    if (reportIds.length > 0) {
      reportWhere.id = { in: reportIds };
    } else if (!isEmergency) {
      reportWhere.status = 'APPROVED';
    }

    const reports = await prisma.medicalReport.findMany({
      where: reportWhere,
      include: {
        doctor: {
          select: { firstName: true, lastName: true, department: { select: { name: true } } }
        }
      }
    });

    const clinicalRecordsPayload = reports.map(r => ({
      reportId: r.id,
      appointmentId: r.appointmentId,
      primaryDiagnosis: r.primaryDiagnosis,
      secondaryDiagnosis: r.secondaryDiagnosis,
      clinicalObservations: r.clinicalObservations,
      symptoms: r.symptoms,
      treatment: r.treatment,
      recommendations: r.recommendations,
      notes: r.notes,
      doctorName: r.doctor ? `Dr. ${r.doctor.firstName} ${r.doctor.lastName}` : 'Attending Physician',
      department: r.doctor?.department?.name || 'General Medicine',
      createdAt: r.createdAt.toISOString()
    }));

    // Calculate individual SHA-256 hashes for each clinical document
    const recordHashes = clinicalRecordsPayload.map(rec => ({
      reportId: rec.reportId,
      sha256: createHash('sha256').update(JSON.stringify(rec)).digest('hex')
    }));

    // 2. Build Transfer Manifest
    const manifest = {
      transferId: transfer.id,
      patientId: transfer.patientId,
      sourceHospital: {
        id: transfer.sourceHospital.id,
        code: transfer.sourceHospital.hospitalCode,
        name: transfer.sourceHospital.name
      },
      destinationHospital: {
        id: transfer.destinationHospital.id,
        code: transfer.destinationHospital.hospitalCode,
        name: transfer.destinationHospital.name
      },
      clinicalReason: transfer.clinicalReason,
      transferType: transfer.transferType,
      recordCount: clinicalRecordsPayload.length,
      recordHashes,
      dispatchedAt: new Date().toISOString()
    };

    const manifestBytes = Buffer.from(JSON.stringify(manifest), 'utf8');

    // 3. Post-Quantum Digital Signature (ML-DSA-65) by Source Hospital
    const sourceSigningKey = await keyManager.getActiveSigningKey(transfer.sourceHospitalId);
    const signatureResult = await sigService.signDocument(manifestBytes, sourceSigningKey.privateKeyBytes);

    // 4. Post-Quantum Hybrid Encryption (ML-KEM-768 + HKDF-SHA-256 + AES-256-GCM) for Destination Hospital
    const destEncryptionKey = await keyManager.getActiveEncryptionKey(transfer.destinationHospitalId);
    const rawPayloadJson = JSON.stringify(clinicalRecordsPayload);
    const encryptedResult = await encService.encrypt(rawPayloadJson, destEncryptionKey.publicKeyBytes, destEncryptionKey.id);

    // 5. Update transfer with dispatched cryptographic package
    const updatedTransfer = await prisma.interHospitalTransfer.update({
      where: { id: transfer.id },
      data: {
        transferStatus: 'DISPATCHED',
        transferManifest: JSON.stringify(manifest),
        manifestSignature: signatureResult.signatureBase64,
        signingKeyId: sourceSigningKey.id,
        encryptedPackage: encryptedResult.ciphertextBase64,
        kemCiphertext: encryptedResult.kemCiphertextBase64,
        nonce: encryptedResult.nonceBase64,
        authTag: encryptedResult.authTagBase64,
        dispatchedAt: new Date()
      }
    });

    await prisma.auditLog.create({
      data: {
        hospitalId: transfer.sourceHospitalId,
        userId: req.user!.id,
        role: req.user!.role,
        action: 'DISPATCH_PQC_TRANSFER',
        resourceType: 'InterHospitalTransfer',
        resourceId: transfer.id,
        success: true,
        ipAddress: req.ip || 'unknown'
      }
    });

    res.json({
      success: true,
      message: `Records successfully packaged, signed with ML-DSA-65, and encrypted with ML-KEM-768 for ${transfer.destinationHospital.name}.`,
      transfer: {
        id: updatedTransfer.id,
        status: updatedTransfer.transferStatus,
        dispatchedAt: updatedTransfer.dispatchedAt,
        recordCount: clinicalRecordsPayload.length,
        pqc: {
          signingAlgorithm: signatureResult.algorithm,
          signingKeyId: sourceSigningKey.id,
          encryptionAlgorithm: encryptedResult.algorithm,
          encryptionKeyId: destEncryptionKey.id,
          manifestHash: signatureResult.documentHash
        }
      }
    });
  } catch (err: any) {
    console.error('[TRANSFER_DISPATCH_ERROR]', err);
    res.status(500).json({ error: 'Failed to dispatch transfer: ' + err.message });
  }
});

// 4. PQC Receive & Cryptographic Verification by Destination Hospital
router.post('/:id/receive', async (req, res) => {
  try {
    const transferId = req.params.id;
    const transfer = await prisma.interHospitalTransfer.findUnique({
      where: { id: transferId },
      include: {
        sourceHospital: true,
        destinationHospital: true,
        patient: { include: { user: true } }
      }
    });

    if (!transfer) return res.status(404).json({ error: 'Transfer record not found' });

    // Authorization: User must belong to destination hospital (Admin or Doctor) or be Super Admin
    const userHospitalId = (req.headers['x-hospital-id'] as string) || req.user!.hospitalId || (req as any).hospitalId;
    const isDestStaff = req.user!.isSuperAdmin ||
      (userHospitalId === transfer.destinationHospitalId && ['HOSPITAL_ADMIN', 'DOCTOR', 'ADMIN'].includes(req.user!.role));

    if (!isDestStaff) {
      return res.status(403).json({ error: 'Forbidden: Only authorized personnel at the destination hospital can receive and ingest records.' });
    }

    if (transfer.transferStatus !== 'DISPATCHED') {
      return res.status(400).json({ error: `Cannot receive transfer in "${transfer.transferStatus}" status. Must be "DISPATCHED".` });
    }

    if (!transfer.encryptedPackage || !transfer.kemCiphertext || !transfer.nonce || !transfer.authTag || !transfer.manifestSignature || !transfer.signingKeyId) {
      return res.status(400).json({ error: 'Incomplete cryptographic package in transfer record.' });
    }

    // Step 1: Recover Destination Hospital's Private Key & Decrypt via ML-KEM-768 + AES-256-GCM
    const destKey = await keyManager.getActiveEncryptionKey(transfer.destinationHospitalId);
    const encPayload = {
      algorithm: 'ML-KEM-768+HKDF-SHA256+AES-256-GCM',
      kemCiphertextBase64: transfer.kemCiphertext,
      nonceBase64: transfer.nonce,
      authTagBase64: transfer.authTag,
      ciphertextBase64: transfer.encryptedPackage
    };

    let decryptedJson: string;
    try {
      decryptedJson = await encService.decrypt(encPayload, destKey.privateKeyBytes);
    } catch (e: any) {
      return res.status(400).json({
        valid: false,
        error: 'PQC Decryption Failed: Unable to decapsulate shared secret or authenticate AES-GCM ciphertext.',
        details: e.message
      });
    }

    const decryptedRecords = JSON.parse(decryptedJson);

    // Step 2: Cryptographic Signature Verification (ML-DSA-65) of Manifest by Source Hospital
    const sourceSigningKey = await keyManager.getSigningKeyById(transfer.signingKeyId);
    if (!sourceSigningKey) {
      return res.status(400).json({
        valid: false,
        error: `Unknown signing key: Key (${transfer.signingKeyId}) not found in the trust store.`
      });
    }

    const manifestBytes = Buffer.from(transfer.transferManifest!, 'utf8');
    const isSignatureValid = await sigService.verifyDocument(
      manifestBytes,
      transfer.manifestSignature,
      sourceSigningKey.publicKeyBytes
    );

    if (!isSignatureValid) {
      return res.status(400).json({
        valid: false,
        error: 'PQC Signature Verification Failed: Manifest signature does not match source hospital credentials. Package may have been tampered with in transit.'
      });
    }

    // Step 3: Document Integrity Check (SHA-256) for each record
    const manifest = JSON.parse(transfer.transferManifest!);
    for (const rec of decryptedRecords) {
      const calculatedHash = createHash('sha256').update(JSON.stringify(rec)).digest('hex');
      const expectedHash = manifest.recordHashes?.find((h: any) => h.reportId === rec.reportId)?.sha256;
      if (!expectedHash || expectedHash !== calculatedHash) {
        return res.status(400).json({
          valid: false,
          error: `Integrity check failed: Record ${rec.reportId} hash mismatch. Expected ${expectedHash}, computed ${calculatedHash}.`
        });
      }
    }

    // Step 4: Atomic Ingestion & Profile Synchronization
    await prisma.$transaction(async (tx) => {
      // 4a. Check if patient is enrolled at destination hospital
      const existingProfile = await tx.hospitalPatientProfile.findFirst({
        where: {
          hospitalId: transfer.destinationHospitalId,
          patientId: transfer.patientId
        }
      });

      if (!existingProfile) {
        const count = await tx.hospitalPatientProfile.count({ where: { hospitalId: transfer.destinationHospitalId } });
        const hospitalPatientId = `${transfer.destinationHospital.hospitalCode}-P-${1001 + count}`;

        await tx.hospitalPatientProfile.create({
          data: {
            hospitalId: transfer.destinationHospitalId,
            patientId: transfer.patientId,
            hospitalPatientId,
            patientStatus: 'ACTIVE'
          }
        });

        await tx.hospitalMembership.upsert({
          where: {
            userId_hospitalId: {
              userId: transfer.patient.userId,
              hospitalId: transfer.destinationHospitalId
            }
          },
          create: {
            userId: transfer.patient.userId,
            hospitalId: transfer.destinationHospitalId,
            role: 'PATIENT',
            status: 'ACTIVE'
          },
          update: { status: 'ACTIVE' }
        });
      }

      // 4b. Ingest clinical records into destination hospital's MedicalRecord table
      for (const rec of decryptedRecords) {
        await tx.medicalRecord.create({
          data: {
            hospitalId: transfer.destinationHospitalId,
            patientId: transfer.patientId,
            recordType: 'EXTERNAL_TRANSFER',
            title: `Transferred Record: ${rec.primaryDiagnosis || 'Clinical Report'} (${transfer.sourceHospital.name})`,
            documentReference: `Transfer-${transfer.id}`,
            encryptedPayload: JSON.stringify({
              sourceHospital: transfer.sourceHospital.name,
              sourceHospitalCode: transfer.sourceHospital.hospitalCode,
              transferredAt: new Date().toISOString(),
              ...rec
            })
          }
        });
      }

      // 4c. Mark transfer as received and completed
      await tx.interHospitalTransfer.update({
        where: { id: transfer.id },
        data: {
          transferStatus: 'RECEIVED',
          receivedAt: new Date(),
          completedAt: new Date()
        }
      });

      await tx.auditLog.create({
        data: {
          hospitalId: transfer.destinationHospitalId,
          userId: req.user!.id,
          role: req.user!.role,
          action: 'RECEIVE_PQC_TRANSFER',
          resourceType: 'InterHospitalTransfer',
          resourceId: transfer.id,
          success: true,
          ipAddress: req.ip || 'unknown'
        }
      });
    });

    res.json({
      success: true,
      message: `Transfer verified and successfully ingested into ${transfer.destinationHospital.name}. All records verified against ML-DSA-65 signature and SHA-256 hashes.`,
      recordsIngested: decryptedRecords.length,
      records: decryptedRecords
    });
  } catch (err: any) {
    console.error('[TRANSFER_RECEIVE_ERROR]', err);
    res.status(500).json({ error: 'Failed to receive and verify transfer: ' + err.message });
  }
});

// 5. Inspect Transfer Manifest & Verification Details
router.get('/:id', async (req, res) => {
  try {
    const transfer = await prisma.interHospitalTransfer.findUnique({
      where: { id: req.params.id },
      include: {
        sourceHospital: true,
        destinationHospital: true,
        consent: true
      }
    });

    if (!transfer) return res.status(404).json({ error: 'Transfer not found' });
    res.json(transfer);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve transfer: ' + err.message });
  }
});

export default router;
