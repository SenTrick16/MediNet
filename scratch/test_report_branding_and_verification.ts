import { PrismaClient } from '@hms/database';

const prisma = new PrismaClient();

async function test() {
  console.log('--- TESTING REPORT BRANDING AND VERIFICATION ---');

  // 1. Check reports in database
  const apolloReport = await prisma.medicalReport.findUnique({
    where: { id: 'e3e2fdcd-5f33-4b14-bf50-01a206ae49f6' },
    include: { hospital: true, signature: true }
  });

  if (!apolloReport) {
    throw new Error('Apollo report not found');
  }

  console.log(`Apollo Report ID: ${apolloReport.id}`);
  console.log(`Hospital: ${apolloReport.hospital?.name} (${apolloReport.hospital?.hospitalCode})`);
  console.log(`Has pdfUrl: ${!!apolloReport.pdfUrl}, length: ${apolloReport.pdfUrl?.length}`);
  console.log(`Signature: Algorithm=${apolloReport.signature?.algorithm}, KeyId=${apolloReport.signature?.keyId}`);

  // Test Verification endpoint for Apollo Report
  const apolloVerifyRes = await fetch(`http://localhost:4000/api/reports/${apolloReport.id}/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ documentBase64: apolloReport.pdfUrl })
  });

  const apolloVerifyData = await apolloVerifyRes.json();
  console.log('\n--- APOLLO VERIFICATION RESULT ---');
  console.log(JSON.stringify(apolloVerifyData, null, 2));

  if (!apolloVerifyData.valid) {
    throw new Error(`Apollo verification failed: ${apolloVerifyData.message}`);
  }

  // 2. Check City Care Report
  const cityReport = await prisma.medicalReport.findUnique({
    where: { id: '9ef614dc-c803-4576-aab6-88642fa184e8' },
    include: { hospital: true, signature: true }
  });

  if (!cityReport) {
    throw new Error('City Care report not found');
  }

  console.log(`\nCity Care Report ID: ${cityReport.id}`);
  console.log(`Hospital: ${cityReport.hospital?.name} (${cityReport.hospital?.hospitalCode})`);

  const cityVerifyRes = await fetch(`http://localhost:4000/api/reports/${cityReport.id}/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ documentBase64: cityReport.pdfUrl })
  });

  const cityVerifyData = await cityVerifyRes.json();
  console.log('\n--- CITY CARE VERIFICATION RESULT ---');
  console.log(JSON.stringify(cityVerifyData, null, 2));

  if (!cityVerifyData.valid) {
    throw new Error(`City Care verification failed: ${cityVerifyData.message}`);
  }

  console.log('\n>>> ALL HOSPITAL REPORT TEMPLATES AND SIGNATURE VERIFICATIONS PASSED 100%! <<<');
}

test().catch(console.error).finally(() => prisma.$disconnect());
