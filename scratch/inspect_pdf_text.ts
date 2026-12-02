import { PrismaClient } from '@hms/database';
import zlib from 'zlib';

const prisma = new PrismaClient();

async function inspectPdf() {
  const report = await prisma.medicalReport.findUnique({
    where: { id: '47b2f1f7-913b-421b-9833-fb23d1584b15' }
  });

  if (!report || !report.pdfUrl) {
    console.log('No report found');
    return;
  }

  const pdfBuf = Buffer.from(report.pdfUrl, 'base64');
  console.log('PDF total size:', pdfBuf.length);

  // In PDF, streams are between stream\r\n and \r\nendstream
  const pdfStr = pdfBuf.toString('binary');
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match;
  let streamIndex = 0;
  while ((match = streamRegex.exec(pdfStr)) !== null) {
    streamIndex++;
    const streamData = Buffer.from(match[1], 'binary');
    try {
      const decompressed = zlib.inflateSync(streamData);
      console.log(`\n=== Stream #${streamIndex} (decompressed ${decompressed.length} bytes) ===`);
      console.log(decompressed.toString('utf8'));
    } catch (e) {
      // not compressed or different format
      console.log(`\n=== Stream #${streamIndex} (raw text) ===`);
      console.log(streamData.toString('utf8').substring(0, 300));
    }
  }
}

inspectPdf().catch(console.error).finally(() => prisma.$disconnect());
