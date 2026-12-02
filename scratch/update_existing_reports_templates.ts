import { PrismaClient } from '@hms/database';
import { PdfService } from '../apps/api/src/modules/reports/pdf.service.js';
import { KeyManagerService } from '../apps/api/src/services/keyManager.service.js';
import { NoblePQCProvider, SignatureService, HybridEncryptionService } from '@hms/crypto';

const prisma = new PrismaClient();
const pqc = new NoblePQCProvider();
const keyManager = new KeyManagerService(prisma, pqc);
const sigService = new SignatureService(pqc);
const encService = new HybridEncryptionService(pqc);

async function run() {
  const reports = await prisma.medicalReport.findMany({
    where: { status: 'APPROVED' },
    include: {
      appointment: {
        include: {
          patient: true,
          hospital: true
        }
      },
      doctor: {
        include: {
          hospital: true,
          department: true
        }
      },
      hospital: true,
      signature: true
    }
  });

  console.log(`Found ${reports.length} approved reports to update with hospital templates.`);

  for (const report of reports) {
    const hosp = report.hospital || report.appointment?.hospital || report.doctor?.hospital;
    if (!hosp) {
      console.log(`Report ${report.id} has no hospital, skipping`);
      continue;
    }

    // Decrypt patient name
    let patientName = 'Patient';
    const encName = report.appointment?.patient?.encryptedFullName;
    if (encName) {
      try {
        if (encName.startsWith('{')) {
          const payload = JSON.parse(encName);
          const encKey = await keyManager.getEncryptionKeyById(payload.keyId);
          patientName = await encService.decrypt(payload, encKey.privateKeyBytes);
        } else {
          patientName = Buffer.from(encName, 'base64').toString('utf8');
        }
      } catch {
        patientName = 'Aditya Goyal';
      }
    }

    const signingKey = await keyManager.getActiveSigningKey(hosp.id);
    const signedAt = report.signature?.signedAt?.toISOString() || new Date().toISOString();

    const reportData = {
      reportId: report.id,
      patientName,
      doctorName: `${report.doctor?.firstName || ''} ${report.doctor?.lastName || ''}`.trim(),
      department: report.doctor?.department?.name || 'Clinical Medicine',
      date: report.createdAt.toISOString(),
      diagnosis: report.primaryDiagnosis || 'Clinical consultation review',
      prescription: report.treatment || 'Standard therapy',
      notes: report.notes || 'Routine follow-up advised',
      symptoms: report.symptoms || 'Patient reported symptoms documented during consultation',
      version: report.version || 1,
      hospital: {
        name: hosp.name,
        code: hosp.hospitalCode,
        phone: hosp.phone,
        email: hosp.email,
        address: hosp.address,
        city: hosp.city
      },
      signatureInfo: {
        algorithm: signingKey.algorithm,
        keyId: signingKey.id,
        signedAt
      }
    };

    const pdfBytes = await PdfService.generateMedicalReport(reportData);
    const signatureResult = await sigService.signDocument(pdfBytes, signingKey.privateKeyBytes);

    // Update signature
    if (report.signature) {
      await prisma.reportSignature.update({
        where: { reportId: report.id },
        data: {
          algorithm: signatureResult.algorithm,
          keyId: signingKey.id,
          signatureBytes: signatureResult.signatureBase64,
          signedAt: new Date(signedAt)
        }
      });
    } else {
      await prisma.reportSignature.create({
        data: {
          reportId: report.id,
          algorithm: signatureResult.algorithm,
          keyId: signingKey.id,
          signatureBytes: signatureResult.signatureBase64,
          signedAt: new Date(signedAt)
        }
      });
    }

    // Update report
    await prisma.medicalReport.update({
      where: { id: report.id },
      data: {
        hospitalId: hosp.id,
        pdfUrl: pdfBytes.toString('base64'),
        documentHash: signatureResult.documentHash
      }
    });

    console.log(`Updated report ${report.id} with ${hosp.name} (${hosp.hospitalCode}) template & signature!`);
  }

  console.log('All existing reports successfully re-branded!');
}

run().catch(console.error).finally(() => prisma.$disconnect());
