import { PrismaClient } from '@hms/database';
import zlib from 'zlib';

const prisma = new PrismaClient();

async function test() {
  console.log('--- 1. TESTING DOWNLOAD OF REPORT 47b2f1f7-913b-421b-9833-fb23d1584b15 ---');
  const report = await prisma.medicalReport.findUnique({
    where: { id: '47b2f1f7-913b-421b-9833-fb23d1584b15' },
    include: { hospital: true }
  });

  if (!report || !report.pdfUrl) {
    throw new Error('Report not found or has no PDF');
  }

  const pdfBuf = Buffer.from(report.pdfUrl, 'base64');
  const pdfStr = pdfBuf.toString('binary');
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match;
  let foundApollo = false;
  let foundCityCare = false;
  while ((match = streamRegex.exec(pdfStr)) !== null) {
    try {
      const decompressed = zlib.inflateSync(Buffer.from(match[1], 'binary')).toString('utf8');
      // Look for hex or direct string
      if (decompressed.includes('41504f4c4c4f20484f53504954') || decompressed.includes('APOLLO HOSPITAL')) {
        foundApollo = true;
      }
      if (decompressed.includes('4349545943415245') || decompressed.includes('CITYCARE')) {
        foundCityCare = true;
      }
    } catch {}
  }

  console.log(`Report 47b2f1f7-913b-421b-9833-fb23d1584b15:`);
  console.log(`- Has Apollo branding: ${foundApollo}`);
  console.log(`- Has City Care branding: ${foundCityCare}`);

  if (!foundApollo || foundCityCare) {
    throw new Error('PDF does not have correct Apollo Hospital branding!');
  }

  console.log('\n--- 2. TESTING SIGN & VERIFY ENDPOINT ON RUNNING BACKEND ---');
  const verifyRes = await fetch(`http://localhost:4000/api/reports/${report.id}/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ documentBase64: report.pdfUrl })
  });

  const verifyData = await verifyRes.json();
  console.log('Verification response:', verifyData);

  if (!verifyData.valid || verifyData.hospitalName !== 'Apollo Hospital') {
    throw new Error(`Verification failed or wrong hospital: ${JSON.stringify(verifyData)}`);
  }

  console.log('\n>>> SUCCESS: Report downloaded from Apollo Hospital is confirmed 100% Apollo Hospital! <<<');
}

test().catch(console.error).finally(() => prisma.$disconnect());
