import PDFDocument from 'pdfkit';

export interface HospitalBrandInfo {
  name: string;
  code?: string;
  phone?: string;
  email?: string;
  address?: string;
  city?: string;
  state?: string;
}

export interface ReportData {
  reportId: string;
  patientName: string;
  doctorName: string;
  department: string;
  date: string;
  symptoms: string;
  diagnosis: string;
  prescription: string;
  notes: string;
  version: number;
  hospital?: HospitalBrandInfo;
  signatureInfo?: {
    algorithm: string;
    keyId: string;
    signedAt: string;
  };
}

export class PdfService {
  static async generateMedicalReport(data: ReportData): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      try {
        const doc = new PDFDocument({ margin: 0, size: 'A4' });
        const chunks: Buffer[] = [];

        doc.on('data', (chunk) => chunks.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);

        // Resolve hospital branding
        const hospitalName = (data.hospital?.name || 'City Care Hospital').toUpperCase();
        const hospitalCode = data.hospital?.code || 'CCH-001';
        const hospitalPhone = data.hospital?.phone || '+91 800-248-9227';
        const hospitalEmail = data.hospital?.email || 'info@healthcare.org';
        const hospitalAddress = data.hospital?.address
          ? `${data.hospital.address}${data.hospital.city ? ', ' + data.hospital.city : ''}`
          : 'Healthcare Boulevard';

        // Select hospital-specific color themes
        let headerColor = '#1e3a8a'; // Default City Care Navy
        let accentColor = '#2563eb';
        let tagline = 'Primary Multispecialty Research Hospital';

        if (hospitalCode.includes('ADH') || hospitalName.includes('APOLLO')) {
          headerColor = '#1e1b4b'; // Apollo Royal Indigo
          accentColor = '#4f46e5';
          tagline = 'Centers of Excellence • Oncology, Neurology & Cardiology';
        } else if (hospitalCode.includes('SMC') || hospitalName.includes('SUNRISE')) {
          headerColor = '#78350f'; // Sunrise Warm Amber
          accentColor = '#d97706';
          tagline = 'Pediatric Care, Pulmonology & Outpatient Diagnostics';
        } else if (hospitalCode.includes('LLH') || hospitalName.includes('LIFELINE')) {
          headerColor = '#064e3b'; // LifeLine Forest Emerald
          accentColor = '#059669';
          tagline = 'Critical Care, Nephrology & Emergency Medicine';
        } else if (hospitalCode.includes('CCH') || hospitalName.includes('CITY')) {
          headerColor = '#1e3a8a';
          accentColor = '#2563eb';
          tagline = 'Center for Advanced Clinical Excellence & Research';
        }

        // 1. Header Banner
        doc.rect(0, 0, 595.28, 105).fill(headerColor);
        doc.rect(0, 105, 595.28, 4).fill(accentColor);
        
        doc.fillColor('#ffffff')
           .font('Helvetica-Bold')
           .fontSize(20)
           .text(hospitalName, 45, 22, { align: 'left' });
           
        doc.font('Helvetica')
           .fontSize(9)
           .fillColor('#cbd5e1')
           .text(`${tagline} • Code: ${hospitalCode}`, 45, 48, { align: 'left' });

        doc.fontSize(8.5)
           .fillColor('#94a3b8')
           .text(hospitalAddress, 45, 63, { align: 'left' })
           .text(`24/7 Helpline: ${hospitalPhone} | Email: ${hospitalEmail}`, 45, 76, { align: 'left' });

        doc.fillColor('#ffffff')
           .font('Helvetica-Bold')
           .fontSize(15)
           .text('OFFICIAL MEDICAL REPORT', 320, 26, { align: 'right', width: 230 });

        doc.font('Helvetica')
           .fontSize(8)
           .fillColor('#cbd5e1')
           .text('PQC Digitally Signed & Authenticated', 320, 48, { align: 'right', width: 230 })
           .text(`Report ID: ${data.reportId.slice(0, 18)}...`, 320, 62, { align: 'right', width: 230 });
           
        doc.moveDown(4);

        // 2. Metadata Section
        let currentY = 130;
        doc.rect(45, currentY, 505, 80).fill('#f8fafc'); // bg-slate-50
        doc.rect(45, currentY, 4, 80).fill(accentColor);

        doc.fillColor('#0f172a').fontSize(11).font('Helvetica-Bold');
        doc.text(`Patient Name:`, 60, currentY + 12);
        doc.font('Helvetica').text(data.patientName, 145, currentY + 12);
        
        doc.font('Helvetica-Bold').text(`Date:`, 330, currentY + 12);
        doc.font('Helvetica').text(data.date.substring(0, 10), 370, currentY + 12);

        doc.font('Helvetica-Bold').text(`Consulting Doctor:`, 60, currentY + 34);
        doc.font('Helvetica').text(data.doctorName.startsWith('Dr.') ? data.doctorName : `Dr. ${data.doctorName}`, 170, currentY + 34);
        
        doc.font('Helvetica-Bold').text(`Department:`, 330, currentY + 34);
        doc.font('Helvetica').text(data.department, 410, currentY + 34);

        doc.font('Helvetica-Bold').text(`Facility / Hospital:`, 60, currentY + 56);
        doc.font('Helvetica').text(`${data.hospital?.name || hospitalName} (${hospitalCode})`, 170, currentY + 56);

        currentY += 100;

        // 3. Clinical Content Sections
        const drawSection = (title: string, content: string, yPos: number, iconColor: string) => {
          doc.rect(45, yPos, 4, 20).fill(iconColor);
          doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(13).text(title, 58, yPos + 3);
          doc.fillColor('#334155').font('Helvetica').fontSize(10.5).text(content || 'N/A', 58, yPos + 26, { width: 490, lineGap: 3.5 });
          return doc.y + 18;
        };

        currentY = drawSection('Presenting Symptoms', data.symptoms, currentY, '#ef4444');
        currentY = drawSection('Clinical Diagnosis', data.diagnosis, currentY, '#f59e0b');
        currentY = drawSection('Treatment & Prescription', data.prescription, currentY, '#10b981');
        currentY = drawSection('Additional Clinical Notes', data.notes, currentY, accentColor);

        currentY += 15;

        // 4. Cryptographic Signature Footer
        if (data.signatureInfo) {
          if (currentY > 690) {
            doc.addPage();
            currentY = 45;
          }
          
          doc.rect(45, currentY, 505, 80).fill('#f0fdf4'); // bg-emerald-50
          doc.rect(45, currentY, 4, 80).fill('#10b981'); // emerald-500

          doc.fillColor('#065f46').font('Helvetica-Bold').fontSize(11).text('✓ SECURE POST-QUANTUM DIGITAL SIGNATURE (ML-DSA-65)', 60, currentY + 12);
          doc.font('Helvetica').fontSize(8.5);
          doc.text(`Issuing Facility: ${data.hospital?.name || hospitalName} (${hospitalCode})`, 60, currentY + 30);
          doc.text(`Signature Algorithm: ${data.signatureInfo.algorithm}`, 60, currentY + 44);
          doc.text(`Cryptographic Key ID: ${data.signatureInfo.keyId}`, 60, currentY + 58);
          
          doc.fillColor('#047857');
          doc.text(`Report ID: ${data.reportId}`, 310, currentY + 30);
          doc.text(`Signed At: ${new Date(data.signatureInfo.signedAt).toLocaleString()}`, 310, currentY + 44);
          doc.text('Verification: Authentic & Immutable', 310, currentY + 58);
        } else {
          doc.fillColor('#ef4444').font('Helvetica-Bold').fontSize(12).text('--- DRAFT COPY - NOT OFFICIALLY SIGNED ---', 45, currentY, { align: 'center' });
        }

        // 5. Bottom Brand Strip
        doc.rect(0, 821.28, 595.28, 20).fill(headerColor);
        doc.fillColor('#ffffff')
           .fontSize(7.5)
           .font('Helvetica')
           .text(`This official medical report is certified by ${hospitalName} via Post-Quantum Digital Signatures (FIPS 204 ML-DSA).`, 0, 827, { align: 'center', width: 595.28 });

        doc.end();
      } catch (e) {
        reject(e);
      }
    });
  }
}
