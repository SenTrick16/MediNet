import { PrismaClient } from '@hms/database';

const prisma = new PrismaClient();

async function main() {
  const reports = await prisma.medicalReport.findMany({
    orderBy: { updatedAt: 'desc' },
    include: {
      hospital: true,
      appointment: {
        include: { hospital: true, patient: true, doctor: true }
      },
      doctor: {
        include: { hospital: true }
      },
      signature: true
    }
  });

  console.log(`=== FOUND ${reports.length} REPORTS IN DB ===`);
  for (const r of reports) {
    console.log(`\n-----------------------------------------`);
    console.log(`Report ID: ${r.id}`);
    console.log(`Status: ${r.status}`);
    console.log(`Created: ${r.createdAt.toISOString()}`);
    console.log(`Updated: ${r.updatedAt.toISOString()}`);
    console.log(`Report hospitalId: ${r.hospitalId} (${r.hospital?.name})`);
    console.log(`Appointment hospitalId: ${r.appointment?.hospitalId} (${r.appointment?.hospital?.name})`);
    console.log(`Doctor: Dr. ${r.doctor?.firstName} ${r.doctor?.lastName} (${r.doctor?.hospital?.name})`);
    console.log(`Has PDF: ${!!r.pdfUrl}, length: ${r.pdfUrl?.length}`);
    if (r.pdfUrl) {
      // Decode the PDF text or check if it contains Apollo or City Care
      const pdfBuffer = Buffer.from(r.pdfUrl, 'base64');
      const pdfString = pdfBuffer.toString('latin1');
      const hasCity = pdfString.includes('CITY CARE') || pdfString.includes('City Care');
      const hasApollo = pdfString.includes('APOLLO') || pdfString.includes('Apollo');
      console.log(`PDF Content search: Has "City Care": ${hasCity}, Has "Apollo": ${hasApollo}`);
    }
  }

  const appointments = await prisma.appointment.findMany({
    orderBy: { createdAt: 'desc' },
    take: 5,
    include: {
      hospital: true,
      doctor: { include: { hospital: true } },
      patient: true
    }
  });

  console.log(`\n=== LAST 5 APPOINTMENTS ===`);
  for (const a of appointments) {
    console.log(`Appt ID: ${a.id}, Status: ${a.status}, Hospital: ${a.hospital?.name}, Doctor: Dr. ${a.doctor?.firstName} ${a.doctor?.lastName} (${a.doctor?.hospital?.name}), Scheduled: ${a.scheduledAt}`);
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
