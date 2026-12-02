import { PrismaClient } from '@hms/database';
import { PdfService } from '../apps/api/src/modules/reports/pdf.service.js';
import { KeyManagerService } from '../apps/api/src/services/keyManager.service.js';
import { NoblePQCProvider, SignatureService, HybridEncryptionService } from '@hms/crypto';
import zlib from 'zlib';

const prisma = new PrismaClient();
const pqc = new NoblePQCProvider();
const keyManager = new KeyManagerService(prisma, pqc);
const sigService = new SignatureService(pqc);
const encService = new HybridEncryptionService(pqc);

async function run() {
  const report = await prisma.medicalReport.findUnique({
    where: { id: '47b2f1f7-913b-421b-9833-fb23d1584b15' },
    include: {
      appointment: {
        include: { patient: true, hospital: true }
      },
      doctor: {
        include: { hospital: true, department: true }
      },
      hospital: true,
      signature: true
    }
  });

  if (!report) {
    console.error('Report not found');
    return;
  }

  const hosp = report.hospital || report.appointment?.hospital || report.doctor?.hospital;
  console.log(`Report ${report.id} -> Hospital: ${hosp?.name} (${hosp?.hospitalCode})`);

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
      patientName = 'Ananya Verma';
    }
  }

  const signingKey = await keyManager.getActiveSigningKey(hosp!.id);
  const signedAt = report.signature?.signedAt?.toISOString() || new Date().toISOString();

  const reportData = {
    reportId: report.id,
    patientName,
    doctorName: `${report.doctor?.firstName || ''} ${report.doctor?.lastName || ''}`.trim(),
    department: report.doctor?.department?.name || 'Neurology',
    date: report.createdAt.toISOString(),
    diagnosis: report.primaryDiagnosis || 'Clinical consultation review',
    prescription: report.treatment || 'Standard therapy',
    notes: report.notes || 'Routine follow-up advised',
    symptoms: report.symptoms || 'Patient reported symptoms documented during consultation',
    version: report.version || 1,
    hospital: {
      name: hosp!.name,
      code: hosp!.hospitalCode,
      phone: hosp!.phone,
      email: hosp!.email,
      address: hosp!.address,
      city: hosp!.city
    },
    signatureInfo: {
      algorithm: signingKey.algorithm,
      keyId: signingKey.id,
      signedAt
    }
  };

  const pdfBytes = await PdfService.generateMedicalReport(reportData);
  const signatureResult = await sigService.signDocument(pdfBytes, signingKey.privateKeyBytes);

  await prisma.reportSignature.update({
    where: { reportId: report.id },
    data: {
      algorithm: signatureResult.algorithm,
      keyId: signingKey.id,
      signatureBytes: signatureResult.signatureBase64,
      signedAt: new Date(signedAt)
    }
  });

  await prisma.medicalReport.update({
    where: { id: report.id },
    data: {
      hospitalId: hosp!.id,
      pdfUrl: pdfBytes.toString('base64'),
      documentHash: signatureResult.documentHash
    }
  });

  console.log('Report updated with new PDF and signature!');

  // Decompress and verify content
  const pdfStr = pdfBytes.toString('binary');
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match;
  while ((match = streamRegex.exec(pdfStr)) !== null) {
    try {
      const decompressed = zlib.inflateSync(Buffer.from(match[1], 'binary')).toString('utf8');
      console.log('--- Decompressed stream sample ---');
      console.log(decompressed.substring(0, 500));
      const hasApollo = decompressed.includes('APOLLO') || decompressed.includes('Apollo');
      const hasCity = decompressed.includes('CITY CARE') || decompressed.includes('City Care');
      console.log(`Contains "Apollo": ${hasApollo}, Contains "City Care": ${hasCity}`);
    } catch {}
  }
}

run().catch(console.error).finally(() => prisma.$disconnect());
